import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CharacterId,
  ConsumableId,
  DamageNumberItem,
  GamePhase,
  HudSnapshot,
  KillFeedItem,
  MatchSummary,
  MinimapEntity,
  PlayerProfile,
  PlayerSettings,
  Stance,
  WeaponSlotState,
} from '../types/game';
import { PRIMARY_WEAPON_IDS, WEAPONS } from '../data/weapons';
import {
  CONSUMABLES,
  HELMET_HEADSHOT_REDUCTION,
  HELMET_MAX_DURABILITY,
  SAFE_ZONE_PHASES,
  VEST_MAX_DURABILITY,
} from '../data/items';
import { CHARACTERS } from '../data/characters';
import { BOT_NAMES, MAP_LOCATIONS, WORLD_HALF_SIZE } from '../data/mapLocations';
import { soundEngine } from '../audio/soundEngine';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { clampToIsland, groundHeightAt, isWaterAt, ObstacleBox } from './terrain';
import {
  CharacterRig,
  createAirdropGroup,
  createBuildingGroup,
  createCharacterModel,
  createGlooWallGroup,
  createPlaneGroup,
  createVehicleGroup,
} from './models';

// Pre-allocated math helpers (Zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _color = new THREE.Color();

interface LootItem {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: 'weapon' | 'ammo' | 'consumable' | 'vest' | 'helmet' | 'attachment';
  refId: string;
  amount: number;
  level?: 1 | 2 | 3;
  rarityColor: number;
  mesh: THREE.Group;
  collected: boolean;
}

interface GlooWallEntity {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  life: number;
  mesh: THREE.Group;
  box: ObstacleBox;
}

interface ProjectileGrenade {
  type: 'frag_grenade' | 'smoke_grenade' | 'flashbang' | 'molotov';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  ownerIsPlayer: boolean;
  ownerName: string;
  mesh: THREE.Mesh;
}

interface ActiveAreaEffect {
  type: 'smoke' | 'fire';
  pos: THREE.Vector3;
  radius: number;
  life: number;
  ownerIsPlayer: boolean;
  ownerName: string;
  mesh: THREE.Mesh;
  tickTimer: number;
}

interface ShockMineEntity {
  pos: THREE.Vector3;
  mesh: THREE.Mesh;
  ownerIsPlayer: boolean;
}

interface VehicleEntity {
  id: string;
  kind: 'jeep' | 'bike';
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  hp: number;
  maxHp: number;
  mesh: THREE.Group;
  occupiedByPlayer: boolean;
}

interface AirdropEntity {
  id: string;
  x: number;
  y: number;
  z: number;
  targetY: number;
  landed: boolean;
  opened: boolean;
  mesh: THREE.Group;
}

interface TracerLine {
  line: THREE.Line;
  life: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface BotActor {
  id: string;
  name: string;
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  hp: number;
  maxHp: number;
  shield: number;
  vestLevel: 0 | 1 | 2 | 3;
  vestDurability: number;
  helmetLevel: 0 | 1 | 2 | 3;
  helmetDurability: number;
  weaponId: string;
  magAmmo: number;
  reloadTimer: number;
  fireTimer: number;
  medkits: number;
  glooWalls: number;
  glooCooldown: number;
  healTimer: number;
  state: 'PARACHUTE' | 'LOOT' | 'MOVE_ZONE' | 'ENGAGE' | 'HEAL';
  targetX: number;
  targetZ: number;
  aiThinkTimer: number;
  strafeDir: number;
  reactionDelay: number;
  slowTimer: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  rig: CharacterRig;
  walkCycle: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onKillFeed: (item: KillFeedItem) => void;
  onDamageNumber: (item: DamageNumberItem) => void;
  onHitMarker: (headshot: boolean) => void;
  onMatchEnd: (summary: MatchSummary) => void;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextures;
  private isSoftwareGl = false;

  private frameId = 0;
  private lastTime = 0;
  private hudSyncTimer = 0;
  private disposed = false;

  // World groups
  private matchGroup = new THREE.Group();
  private zoneWallMesh!: THREE.Mesh;
  private sunLight!: THREE.DirectionalLight;

  // Colliders
  private buildingBoxes: ObstacleBox[] = [];
  private glooWalls: GlooWallEntity[] = [];
  private lootItems: LootItem[] = [];
  private grenades: ProjectileGrenade[] = [];
  private areaEffects: ActiveAreaEffect[] = [];
  private shockMines: ShockMineEntity[] = [];
  private vehicles: VehicleEntity[] = [];
  private airdrops: AirdropEntity[] = [];
  private tracers: TracerLine[] = [];
  private particles: ParticleBurst[] = [];

  // Plane
  private planeRig: { group: THREE.Group; propL: THREE.Mesh; propR: THREE.Mesh } | null = null;
  private planePos = new THREE.Vector3();
  private planeDir = new THREE.Vector3();
  private planeYaw = 0;
  private planeProgress = 0;

  // Player state
  private profile: PlayerProfile;
  private settings: PlayerSettings;
  private phase: GamePhase = 'LOBBY';
  private playerRig!: CharacterRig;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 0;
  private playerVy = 0;
  private playerYaw = 0;
  private playerPitch = -0.12;
  private playerGrounded = true;
  private stance: Stance = 'stand';
  private hp = 100;
  private maxHp = 100;
  private shield = 0;
  private maxShield = 100;
  private vestLevel: 0 | 1 | 2 | 3 = 0;
  private vestDurability = 0;
  private helmetLevel: 0 | 1 | 2 | 3 = 0;
  private helmetDurability = 0;

  private activeSlot: 0 | 1 | 2 = 2;
  private slots: [WeaponSlotState | null, WeaponSlotState | null, WeaponSlotState | null] = [
    null,
    null,
    null,
  ];
  private ammoReserve = { Light: 36, Rifle: 0, Shell: 0 };
  private inventory: Record<ConsumableId, number> = {
    bandage: 2,
    first_aid: 0,
    medkit: 0,
    energy_drink: 0,
    adrenaline: 0,
    shield_cell: 0,
    shield_battery: 0,
    gloo_wall: 1,
    frag_grenade: 1,
    smoke_grenade: 0,
    flashbang: 0,
    molotov: 0,
  };
  private selectedThrowable: 'frag_grenade' | 'smoke_grenade' | 'flashbang' | 'molotov' = 'frag_grenade';

  private fireCooldown = 0;
  private burstRemaining = 0;
  private burstTimer = 0;
  private recoilPitchOffset = 0;
  private recoilYawOffset = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1;
  private isScoped = false;
  private currentFov = 64;
  private glooCooldown = 0;
  private healingState: { itemId: ConsumableId; elapsed: number; total: number } | null = null;
  private speedBoostTimer = 0;
  private energyHotTimer = 0;
  private skillCooldown = 0;
  private skillActiveRemaining = 0;
  private footstepTimer = 0;
  private walkCycle = 0;
  private muzzleFlashTimer = 0;
  private cameraShake = 0;
  private flashAlpha = 0;
  private damageDirectionAngle: number | null = null;
  private damageDirectionAlpha = 0;

  // Vehicle
  private currentVehicle: VehicleEntity | null = null;

  // Match stats
  private bots: BotActor[] = [];
  private totalPlayers = 20;
  private kills = 0;
  private headshots = 0;
  private damageDealt = 0;
  private surviveSeconds = 0;
  private airdropTimer = 0;
  private airdropCount = 0;
  private airdropAlert: string | null = null;
  private airdropAlertTimer = 0;

  // Safe Zone
  private zonePhase = 0;
  private zoneTimer = SAFE_ZONE_PHASES[0].wait;
  private zoneShrinking = false;
  private zoneCenterX = 0;
  private zoneCenterZ = 0;
  private zoneRadius = 270;
  private startZoneCenterX = 0;
  private startZoneCenterZ = 0;
  private startZoneRadius = 270;
  private nextZoneCenterX = 0;
  private nextZoneCenterZ = 0;
  private nextZoneRadius = 195;
  private zoneDamageAccum = 0;

  // Inputs
  private keys: Record<string, boolean> = {};
  private pointerLocked = false;
  private isFiringHeld = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprinting = false;
  private lobbyAngle = 0;

  // Raycaster
  private raycaster = new THREE.Raycaster();
  private worldMeshesForRay: THREE.Object3D[] = [];

  constructor(
    container: HTMLElement,
    profile: PlayerProfile,
    settings: PlayerSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.profile = profile;
    this.settings = settings;
    this.callbacks = callbacks;

    this.initThree();
    this.buildStaticIsland();
    this.setupLobbyScene();
    this.bindEvents();
    this.startLoop();
  }

  private initThree() {
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x9bc5e8);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0x9bc5e8, 0.0028);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.2, 650);

    // 3-point outdoor lighting (warm sun + cool hemisphere)
    const hemi = new THREE.HemisphereLight(0xcce6ff, 0x4b5d3b, 0.72);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.sunLight.position.set(120, 160, 90);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 110;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.textures = createProceduralTextures(this.renderer);
    this.scene.add(this.matchGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildStaticIsland() {
    // 1. Island Terrain with vertex colors
    const size = 660;
    const segs = 96;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const vy = groundHeightAt(vx, vz);
      pos.setY(i, vy);

      if (vy < -0.25) {
        _color.setHex(0xc2b280); // wet river/coast sand
      } else if (vy < 0.3) {
        _color.setHex(0xdcc794); // beach sand
      } else if (vy > 7.5) {
        _color.setHex(0x6e7366); // rocky highland
      } else if (Math.hypot(vx - -25, vz - -35) < 52) {
        _color.setHex(0x6d695f); // urban plaza
      } else {
        _color.setHex(0x568243); // tropical grass
      }
      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.textures.grass,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);
    this.worldMeshesForRay.push(terrainMesh);

    // 2. Surrounding Ocean & Padma River Water Plane
    const oceanGeo = new THREE.PlaneGeometry(1600, 1600);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      roughness: 0.16,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.y = -0.65;
    oceanMesh.receiveShadow = true;
    this.scene.add(oceanMesh);

    // 3. Paved Road Strips (Airfield Runway + Cross Roads)
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.roadAsphalt,
      roughness: 0.82,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(14, 92), roadMat);
    runway.rotation.x = -Math.PI / 2;
    runway.rotation.z = 0.2;
    runway.position.set(135, groundHeightAt(135, -155) + 0.08, -155);
    runway.receiveShadow = true;
    this.scene.add(runway);

    // 4. Buildings at POIs
    this.buildingBoxes = [];
    const buildLayout = (
      cx: number,
      cz: number,
      count: number,
      spread: number,
      style: 'city' | 'factory' | 'hut' | 'hospital' | 'hangar'
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + (cx + cz) * 0.01;
        const dist = spread * (0.35 + ((i * 37) % 10) / 16);
        const bx = cx + Math.cos(angle) * dist;
        const bz = cz + Math.sin(angle) * dist;
        if (isWaterAt(bx, bz)) continue;
        const by = groundHeightAt(bx, bz);
        const bw = style === 'hangar' ? 14 : style === 'factory' ? 11 : style === 'hospital' ? 13 : style === 'hut' ? 5.5 : 8;
        const bd = style === 'hangar' ? 10 : style === 'factory' ? 9 : style === 'hut' ? 5.5 : 7.5;
        const bh = style === 'hospital' ? 8.5 : style === 'city' ? 5 + (i % 2) * 3 : style === 'factory' ? 6.5 : 3.6;

        const bMesh = createBuildingGroup(bw, bh, bd, style, this.textures);
        bMesh.position.set(bx, by - 0.15, bz);
        this.scene.add(bMesh);
        this.worldMeshesForRay.push(bMesh);

        this.buildingBoxes.push({
          minX: bx - bw / 2,
          maxX: bx + bw / 2,
          minZ: bz - bd / 2,
          maxZ: bz + bd / 2,
          minY: by - 0.5,
          maxY: by + bh + 0.5,
        });
      }
    };

    buildLayout(-25, -35, 8, 40, 'city'); // Dhaka Bazar
    buildLayout(95, -70, 5, 36, 'factory'); // Old Factory
    buildLayout(135, -155, 3, 32, 'hangar'); // Airfield
    buildLayout(-150, -15, 3, 24, 'hospital'); // Hospital
    buildLayout(20, 135, 5, 30, 'hut'); // Village Market
    buildLayout(-115, 65, 4, 28, 'factory'); // Padma Ghat
    buildLayout(35, -165, 4, 28, 'factory'); // Mill Town
    buildLayout(-120, -120, 3, 24, 'hut'); // Hill Top
    buildLayout(120, 95, 4, 34, 'hut'); // Sundarban Camp
    buildLayout(-45, 185, 3, 20, 'city'); // Island Fort
    buildLayout(-185, 155, 2, 16, 'city'); // Lighthouse

    // 5. Instanced Trees & Rocks (high density, single draw call per part)
    const treeCount = 190;
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 3.8, 7);
    trunkGeo.translate(0, 1.9, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    trunkInst.castShadow = !this.isSoftwareGl;

    const crownGeo = new THREE.ConeGeometry(2.3, 4.8, 7);
    crownGeo.translate(0, 5.2, 0);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2e6f34, roughness: 0.85 });
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    crownInst.castShadow = !this.isSoftwareGl;

    let placedTrees = 0;
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 450 && placedTrees < treeCount; i++) {
      const tx = (nextRand() - 0.5) * 440;
      const tz = (nextRand() - 0.5) * 440;
      if (isWaterAt(tx, tz)) continue;
      if (Math.hypot(tx - 135, tz - -155) < 42) continue; // keep runway clear
      if (this.isInsideBuilding(tx, tz, 2.2)) continue;
      const ty = groundHeightAt(tx, tz);
      const scale = 0.85 + nextRand() * 0.45;
      _vec3A.set(tx, ty - 0.1, tz);
      _quat.setFromAxisAngle(_vec3B.set(0, 1, 0), nextRand() * Math.PI * 2);
      _vec3C.set(scale, scale, scale);
      _mat4.compose(_vec3A, _quat, _vec3C);
      trunkInst.setMatrixAt(placedTrees, _mat4);
      crownInst.setMatrixAt(placedTrees, _mat4);
      _color.setHSL(0.31 + (nextRand() - 0.5) * 0.05, 0.48, 0.28 + nextRand() * 0.1);
      crownInst.setColorAt(placedTrees, _color);
      placedTrees++;
    }
    trunkInst.count = placedTrees;
    crownInst.count = placedTrees;
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    crownInst.computeBoundingSphere();
    this.scene.add(trunkInst, crownInst);

    // Instanced Rocks
    const rockCount = 110;
    const rockGeo = new THREE.DodecahedronGeometry(1.3, 0);
    rockGeo.translate(0, 0.7, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.88, metalness: 0.06 });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.castShadow = !this.isSoftwareGl;
    let placedRocks = 0;
    for (let i = 0; i < 250 && placedRocks < rockCount; i++) {
      const rx = (nextRand() - 0.5) * 440;
      const rz = (nextRand() - 0.5) * 440;
      if (isWaterAt(rx, rz) || this.isInsideBuilding(rx, rz, 2.0)) continue;
      const ry = groundHeightAt(rx, rz);
      const s = 0.7 + nextRand() * 0.9;
      _vec3A.set(rx, ry - 0.2, rz);
      _quat.setFromAxisAngle(_vec3B.set(0, 1, 0), nextRand() * Math.PI * 2);
      _vec3C.set(s * 1.2, s * 0.75, s);
      _mat4.compose(_vec3A, _quat, _vec3C);
      rockInst.setMatrixAt(placedRocks, _mat4);
      _color.setScalar(0.75 + nextRand() * 0.35);
      rockInst.setColorAt(placedRocks, _color);
      placedRocks++;
    }
    rockInst.count = placedRocks;
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    this.scene.add(rockInst);

    // 6. Safe Zone Glowing Barrier Cylinder
    const zoneGeo = new THREE.CylinderGeometry(1, 1, 140, 48, 1, true);
    const zoneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.zoneWallMesh = new THREE.Mesh(zoneGeo, zoneMat);
    this.zoneWallMesh.visible = false;
    this.scene.add(this.zoneWallMesh);
  }

  private isInsideBuilding(x: number, z: number, margin = 0): boolean {
    for (let i = 0; i < this.buildingBoxes.length; i++) {
      const b = this.buildingBoxes[i];
      if (
        x >= b.minX - margin &&
        x <= b.maxX + margin &&
        z >= b.minZ - margin &&
        z <= b.maxZ + margin
      ) {
        return true;
      }
    }
    return false;
  }

  private setupLobbyScene() {
    this.clearMatchObjects();
    this.phase = 'LOBBY';
    this.zoneWallMesh.visible = false;

    const charSpec = CHARACTERS[this.profile.selectedCharacter];
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    this.playerRig = createCharacterModel(charSpec.primaryColor, charSpec.accentColor, this.textures, false);
    this.playerX = -112;
    this.playerZ = -108;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.vestMesh.visible = true;
    this.playerRig.helmetMesh.visible = true;
    this.scene.add(this.playerRig.root);
    this.emitHud();
  }

  public updateProfileAndSettings(profile: PlayerProfile, settings: PlayerSettings) {
    const charChanged = this.profile.selectedCharacter !== profile.selectedCharacter;
    this.profile = profile;
    this.settings = settings;
    soundEngine.setMuted(settings.soundMuted);
    if (charChanged && this.phase === 'LOBBY') {
      this.setupLobbyScene();
    }
  }

  private clearMatchObjects() {
    while (this.matchGroup.children.length > 0) {
      const child = this.matchGroup.children[0];
      this.matchGroup.remove(child);
    }
    this.glooWalls = [];
    this.lootItems = [];
    this.grenades = [];
    this.areaEffects = [];
    this.shockMines = [];
    this.vehicles = [];
    this.airdrops = [];
    this.tracers = [];
    this.particles = [];
    this.bots = [];
    this.planeRig = null;
    this.currentVehicle = null;
  }

  public startNewMatch() {
    this.clearMatchObjects();
    const charSpec = CHARACTERS[this.profile.selectedCharacter];

    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    this.playerRig = createCharacterModel(charSpec.primaryColor, charSpec.accentColor, this.textures, false);
    this.scene.add(this.playerRig.root);

    // Reset player stats
    this.hp = 100;
    this.maxHp = 100;
    this.shield = charSpec.id === 'tank' ? 20 : 0;
    this.maxShield = 100;
    this.vestLevel = 0;
    this.vestDurability = 0;
    this.helmetLevel = 0;
    this.helmetDurability = 0;
    this.stance = 'stand';
    this.isScoped = false;
    this.isReloading = false;
    this.healingState = null;
    this.glooCooldown = 0;
    this.skillCooldown = 0;
    this.skillActiveRemaining = 0;
    this.speedBoostTimer = 0;
    this.energyHotTimer = 0;
    this.flashAlpha = 0;
    this.damageDirectionAlpha = 0;

    // Starting gear: Falcon 45 + Machete + 1 Gloo Wall + 1 Frag + 2 Bandages
    this.slots = [
      null,
      null,
      { weaponId: 'wpn_01', ammoInMag: 12, scopeLevel: 1, hasSilencer: false, hasExtendedMag: false },
    ];
    this.activeSlot = 2;
    this.ammoReserve = { Light: 36, Rifle: 0, Shell: 0 };
    this.inventory = {
      bandage: 2,
      first_aid: 0,
      medkit: 0,
      energy_drink: 0,
      adrenaline: 0,
      shield_cell: 0,
      shield_battery: 0,
      gloo_wall: 1,
      frag_grenade: 1,
      smoke_grenade: 0,
      flashbang: 0,
      molotov: 0,
    };

    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.surviveSeconds = 0;
    this.airdropTimer = 42;
    this.airdropCount = 0;
    this.airdropAlert = null;
    this.totalPlayers = Math.max(8, Math.min(30, this.settings.botCount));

    // Safe Zone init
    this.zonePhase = 0;
    this.zoneTimer = SAFE_ZONE_PHASES[0].wait;
    this.zoneShrinking = false;
    this.zoneCenterX = 0;
    this.zoneCenterZ = 0;
    this.zoneRadius = 265;
    this.startZoneCenterX = 0;
    this.startZoneCenterZ = 0;
    this.startZoneRadius = 265;
    this.pickNextZone(0);
    this.zoneWallMesh.visible = true;

    // Spawn Loot, Vehicles, and Bots
    this.spawnWorldLoot();
    this.spawnVehicles();
    this.spawnBots(this.totalPlayers - 1);

    // Setup Transport Plane flight across island
    const startAngle = Math.random() * Math.PI * 2;
    const sx = Math.cos(startAngle) * 240;
    const sz = Math.sin(startAngle) * 240;
    const ex = -sx;
    const ez = -sz;
    this.planePos.set(sx, 95, sz);
    this.planeDir.set(ex - sx, 0, ez - sz).normalize();
    this.planeYaw = Math.atan2(this.planeDir.x, this.planeDir.z);
    this.planeProgress = 0;

    this.planeRig = createPlaneGroup();
    this.planeRig.group.position.copy(this.planePos);
    this.planeRig.group.rotation.y = this.planeYaw;
    this.matchGroup.add(this.planeRig.group);

    this.playerX = this.planePos.x;
    this.playerY = this.planePos.y;
    this.playerZ = this.planePos.z;
    this.playerRig.root.visible = false;

    this.phase = 'PLANE';
    this.emitHud();
  }

  private pickNextZone(phaseIdx: number) {
    const spec = SAFE_ZONE_PHASES[Math.min(phaseIdx, SAFE_ZONE_PHASES.length - 1)];
    const targetR = 265 * spec.radiusRatio;
    const maxShift = Math.max(0, this.zoneRadius - targetR) * 0.65;
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * maxShift;
    this.nextZoneCenterX = this.zoneCenterX + Math.cos(a) * r;
    this.nextZoneCenterZ = this.zoneCenterZ + Math.sin(a) * r;
    this.nextZoneRadius = targetR;
  }

  private spawnWorldLoot() {
    const createLootMesh = (colorHex: number, isBox: boolean) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        isBox ? new THREE.BoxGeometry(0.75, 0.36, 0.52) : new THREE.BoxGeometry(0.55, 0.28, 0.45),
        new THREE.MeshStandardMaterial({
          map: this.textures.crateWood,
          color: colorHex,
          roughness: 0.55,
          metalness: 0.25,
        })
      );
      base.position.y = 0.22;
      g.add(base);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.55, 16),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.75,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(ring);
      return g;
    };

    const spawnAt = (
      x: number,
      z: number,
      kind: LootItem['kind'],
      refId: string,
      amount: number,
      colorHex: number,
      level?: 1 | 2 | 3
    ) => {
      if (isWaterAt(x, z)) return;
      const y = groundHeightAt(x, z);
      const mesh = createLootMesh(colorHex, kind === 'weapon' || kind === 'vest' || kind === 'helmet');
      mesh.position.set(x, y, z);
      this.matchGroup.add(mesh);
      this.lootItems.push({
        id: `loot_${this.lootItems.length}`,
        x,
        y,
        z,
        kind,
        refId,
        amount,
        level,
        rarityColor: colorHex,
        mesh,
        collected: false,
      });
    };

    // Spawn around each POI
    MAP_LOCATIONS.forEach((loc) => {
      const count = loc.lootDensity === 'extreme' ? 16 : loc.lootDensity === 'high' ? 12 : loc.lootDensity === 'medium' ? 8 : 6;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 4 + Math.random() * (loc.radius * 0.85);
        const lx = loc.x + Math.cos(ang) * dist;
        const lz = loc.z + Math.sin(ang) * dist;
        if (this.isInsideBuilding(lx, lz, 0.5)) continue;

        const roll = Math.random();
        if (roll < 0.34) {
          const wId = PRIMARY_WEAPON_IDS[Math.floor(Math.random() * PRIMARY_WEAPON_IDS.length)];
          const spec = WEAPONS[wId];
          const col = spec.rarity === 'airdrop' ? 0xfacc15 : spec.rarity === 'epic' ? 0xc084fc : spec.rarity === 'rare' ? 0x38bdf8 : 0xe2e8f0;
          spawnAt(lx, lz, 'weapon', wId, spec.magSize, col);
        } else if (roll < 0.54) {
          const ammoType = Math.random() < 0.5 ? 'Rifle' : Math.random() < 0.7 ? 'Light' : 'Shell';
          spawnAt(lx, lz, 'ammo', ammoType, ammoType === 'Shell' ? 10 : 30, 0xfbbf24);
        } else if (roll < 0.72) {
          const lv: 1 | 2 | 3 = Math.random() < 0.18 && loc.lootDensity !== 'low' ? 3 : Math.random() < 0.5 ? 2 : 1;
          const isVest = Math.random() < 0.55;
          spawnAt(lx, lz, isVest ? 'vest' : 'helmet', isVest ? 'vest' : 'helmet', 1, lv === 3 ? 0xc084fc : lv === 2 ? 0x38bdf8 : 0x94a3b8, lv);
        } else {
          const cKeys: ConsumableId[] = [
            'bandage',
            'first_aid',
            'medkit',
            'energy_drink',
            'shield_cell',
            'gloo_wall',
            'frag_grenade',
            'smoke_grenade',
            'molotov',
          ];
          const cid = cKeys[Math.floor(Math.random() * cKeys.length)];
          spawnAt(lx, lz, 'consumable', cid, cid === 'bandage' ? 2 : 1, parseInt(CONSUMABLES[cid].color.replace('#', ''), 16));
        }
      }
    });
  }

  private spawnVehicles() {
    const spots: Array<{ x: number; z: number; kind: 'jeep' | 'bike' }> = [
      { x: -12, z: -15, kind: 'jeep' },
      { x: 112, z: -135, kind: 'jeep' },
      { x: 75, z: -55, kind: 'bike' },
      { x: -95, z: 45, kind: 'bike' },
      { x: 32, z: 120, kind: 'jeep' },
      { x: -135, z: -30, kind: 'bike' },
    ];
    spots.forEach((s, idx) => {
      if (isWaterAt(s.x, s.z)) return;
      const y = groundHeightAt(s.x, s.z);
      const mesh = createVehicleGroup(s.kind, this.textures);
      mesh.position.set(s.x, y, s.z);
      const yaw = Math.random() * Math.PI * 2;
      mesh.rotation.y = yaw;
      this.matchGroup.add(mesh);
      this.vehicles.push({
        id: `veh_${idx}`,
        kind: s.kind,
        x: s.x,
        y,
        z: s.z,
        yaw,
        speed: 0,
        hp: s.kind === 'jeep' ? 400 : 200,
        maxHp: s.kind === 'jeep' ? 400 : 200,
        mesh,
        occupiedByPlayer: false,
      });
    });
  }

  private spawnBots(count: number) {
    const shuffledNames = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const botWeaponPool = ['wpn_02', 'wpn_03', 'wpn_04', 'wpn_05', 'wpn_11', 'wpn_12'];
    for (let i = 0; i < count; i++) {
      const loc = MAP_LOCATIONS[Math.floor(Math.random() * MAP_LOCATIONS.length)];
      const ang = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * (loc.radius * 0.8);
      let bx = loc.x + Math.cos(ang) * r;
      let bz = loc.z + Math.sin(ang) * r;
      if (isWaterAt(bx, bz)) {
        bx = -25 + (Math.random() - 0.5) * 40;
        bz = -35 + (Math.random() - 0.5) * 40;
      }
      const startAlt = 65 + Math.random() * 35;
      const rig = createCharacterModel('#991b1b', '#fca5a5', this.textures, true);
      rig.root.position.set(bx, groundHeightAt(bx, bz) + startAlt, bz);
      rig.parachuteGroup.visible = true;
      this.matchGroup.add(rig.root);

      const wId = botWeaponPool[Math.floor(Math.random() * botWeaponPool.length)];
      this.bots.push({
        id: `bot_${i}`,
        name: shuffledNames[i % shuffledNames.length],
        alive: true,
        x: bx,
        y: groundHeightAt(bx, bz) + startAlt,
        z: bz,
        vy: -10,
        yaw: Math.random() * Math.PI * 2,
        hp: 100,
        maxHp: 100,
        shield: 0,
        vestLevel: Math.random() < 0.35 ? 1 : 0,
        vestDurability: 40,
        helmetLevel: Math.random() < 0.3 ? 1 : 0,
        helmetDurability: 35,
        weaponId: wId,
        magAmmo: WEAPONS[wId].magSize,
        reloadTimer: 0,
        fireTimer: 0,
        medkits: 2,
        glooWalls: this.settings.botDifficulty === 'hard' ? 2 : this.settings.botDifficulty === 'medium' ? 1 : 0,
        glooCooldown: 0,
        healTimer: 0,
        state: 'PARACHUTE',
        targetX: bx,
        targetZ: bz,
        aiThinkTimer: Math.random() * 0.4,
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        reactionDelay: 0,
        slowTimer: 0,
        stuckTimer: 0,
        lastCheckX: bx,
        lastCheckZ: bz,
        rig,
        walkCycle: Math.random() * 6,
      });
    }
  }

  public jumpFromPlane() {
    if (this.phase !== 'PLANE') return;
    this.phase = 'PARACHUTE';
    this.playerX = this.planePos.x;
    this.playerY = this.planePos.y - 3;
    this.playerZ = this.planePos.z;
    this.playerVy = -14;
    this.playerRig.root.visible = true;
    this.playerRig.parachuteGroup.visible = false;
    soundEngine.playSkill();
    this.emitHud();
  }

  public setTouchMove(nx: number, ny: number) {
    this.touchMoveX = nx;
    this.touchMoveY = ny;
    this.touchSprinting = Math.hypot(nx, ny) > 0.82;
  }

  public addTouchLook(dx: number, dy: number) {
    const sens = 0.0042 * this.settings.sensitivity * (this.isScoped ? 0.45 : 1);
    this.playerYaw -= dx * sens;
    this.playerPitch = Math.max(-1.05, Math.min(0.85, this.playerPitch - dy * sens));
  }

  public setFiring(firing: boolean) {
    this.isFiringHeld = firing;
  }

  public triggerJump() {
    if (this.phase === 'PLANE') {
      this.jumpFromPlane();
      return;
    }
    if (this.phase === 'PLAYING' && this.playerGrounded && !this.currentVehicle) {
      if (this.stance !== 'stand') {
        this.stance = 'stand';
      } else {
        this.playerVy = 6.8;
        this.playerGrounded = false;
      }
    }
  }

  public toggleCrouch() {
    if (this.phase !== 'PLAYING' || this.currentVehicle) return;
    this.stance = this.stance === 'crouch' ? 'stand' : 'crouch';
  }

  public toggleProne() {
    if (this.phase !== 'PLAYING' || this.currentVehicle) return;
    this.stance = this.stance === 'prone' ? 'stand' : 'prone';
  }

  public toggleScope() {
    if (this.phase !== 'PLAYING' || this.currentVehicle) return;
    const slot = this.slots[this.activeSlot];
    if (!slot || WEAPONS[slot.weaponId].category === 'Melee') {
      this.isScoped = false;
      return;
    }
    this.isScoped = !this.isScoped;
  }

  public switchWeaponSlot(slotIdx: 0 | 1 | 2) {
    if (this.phase !== 'PLAYING') return;
    if (!this.slots[slotIdx]) return;
    if (this.activeSlot !== slotIdx) {
      this.activeSlot = slotIdx;
      this.isReloading = false;
      this.isScoped = false;
      this.burstRemaining = 0;
    }
  }

  public triggerReload() {
    if (this.phase !== 'PLAYING' || this.isReloading || this.currentVehicle) return;
    const slot = this.slots[this.activeSlot];
    if (!slot) return;
    const spec = WEAPONS[slot.weaponId];
    if (spec.ammoType === 'None') return;
    const maxMag = spec.magSize + (slot.hasExtendedMag ? (spec.category === 'Shotgun' ? 2 : 10) : 0);
    if (slot.ammoInMag >= maxMag) return;
    const reserve = this.ammoReserve[spec.ammoType];
    if (reserve <= 0) return;

    this.isReloading = true;
    this.reloadDuration = spec.reloadTime;
    this.reloadTimer = spec.reloadTime;
    this.healingState = null;
    soundEngine.playReload();
  }

  public deployGlooWall() {
    if (this.phase !== 'PLAYING' || this.currentVehicle) return;
    if (this.inventory.gloo_wall <= 0 || this.glooCooldown > 0) return;

    const charId = this.profile.selectedCharacter;
    const dist = 3.0;
    const gx = this.playerX - Math.sin(this.playerYaw) * dist;
    const gz = this.playerZ - Math.cos(this.playerYaw) * dist;
    this.spawnGlooWallAt(gx, gz, this.playerYaw);

    this.inventory.gloo_wall -= 1;
    this.glooCooldown = charId === 'sentinel' ? 1.4 : 2.0;
    soundEngine.playGlooWall();
  }

  private spawnGlooWallAt(gx: number, gz: number, yaw: number) {
    const gy = groundHeightAt(gx, gz);
    const mesh = createGlooWallGroup(this.textures);
    mesh.position.set(gx, gy, gz);
    mesh.rotation.y = yaw;
    this.matchGroup.add(mesh);

    const halfW = Math.abs(Math.cos(yaw)) * 1.65 + Math.abs(Math.sin(yaw)) * 0.45;
    const halfD = Math.abs(Math.sin(yaw)) * 1.65 + Math.abs(Math.cos(yaw)) * 0.45;
    this.glooWalls.push({
      id: `gloo_${Date.now()}_${Math.random()}`,
      x: gx,
      y: gy,
      z: gz,
      yaw,
      hp: 300,
      maxHp: 300,
      life: 15,
      mesh,
      box: {
        minX: gx - halfW,
        maxX: gx + halfW,
        minZ: gz - halfD,
        maxZ: gz + halfD,
        minY: gy,
        maxY: gy + 2.15,
        isWall: true,
      },
    });
  }

  public cycleThrowable() {
    const order: Array<'frag_grenade' | 'smoke_grenade' | 'flashbang' | 'molotov'> = [
      'frag_grenade',
      'smoke_grenade',
      'flashbang',
      'molotov',
    ];
    const idx = order.indexOf(this.selectedThrowable);
    for (let i = 1; i <= order.length; i++) {
      const candidate = order[(idx + i) % order.length];
      if (this.inventory[candidate] > 0) {
        this.selectedThrowable = candidate;
        return;
      }
    }
    this.selectedThrowable = order[(idx + 1) % order.length];
  }

  public throwGrenade() {
    if (this.phase !== 'PLAYING' || this.currentVehicle) return;
    const type = this.selectedThrowable;
    if (this.inventory[type] <= 0) {
      this.cycleThrowable();
      if (this.inventory[this.selectedThrowable] <= 0) return;
    }
    const activeType = this.selectedThrowable;
    this.inventory[activeType] -= 1;

    const dirX = -Math.sin(this.playerYaw) * Math.cos(this.playerPitch);
    const dirY = Math.sin(this.playerPitch) + 0.35;
    const dirZ = -Math.cos(this.playerYaw) * Math.cos(this.playerPitch);
    const speed = 18;

    const gColor = parseInt(CONSUMABLES[activeType].color.replace('#', ''), 16);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshStandardMaterial({ color: gColor, roughness: 0.4, metalness: 0.6 })
    );
    mesh.position.set(this.playerX, this.playerY + 1.45, this.playerZ);
    this.matchGroup.add(mesh);

    this.grenades.push({
      type: activeType,
      pos: mesh.position.clone(),
      vel: new THREE.Vector3(dirX * speed, dirY * speed, dirZ * speed),
      fuse: activeType === 'frag_grenade' ? 2.6 : activeType === 'smoke_grenade' ? 1.8 : activeType === 'flashbang' ? 1.5 : 4.0,
      ownerIsPlayer: true,
      ownerName: this.profile.username,
      mesh,
    });
    soundEngine.playSwing();
  }

  public useQuickHeal(specificId?: ConsumableId) {
    if (this.phase !== 'PLAYING' || this.healingState) return;
    const candidates: ConsumableId[] = specificId
      ? [specificId]
      : this.hp < 45 && this.inventory.medkit > 0
      ? ['medkit', 'first_aid', 'bandage', 'energy_drink']
      : ['first_aid', 'bandage', 'medkit', 'energy_drink', 'shield_cell', 'shield_battery'];

    for (const cid of candidates) {
      if (this.inventory[cid] <= 0) continue;
      const spec = CONSUMABLES[cid];
      if (spec.category === 'heal' && spec.maxHpLimit && this.hp >= spec.maxHpLimit) continue;
      if (spec.category === 'shield' && this.shield >= this.maxShield) continue;
      const mult = this.profile.selectedCharacter === 'medic' ? 0.85 : 1.0;
      this.healingState = {
        itemId: cid,
        elapsed: 0,
        total: spec.useTime * mult,
      };
      this.isReloading = false;
      return;
    }
  }

  public activateCharacterSkill() {
    if (this.phase !== 'PLAYING') return;
    if (this.skillCooldown > 0) return;

    const spec = CHARACTERS[this.profile.selectedCharacter];
    this.skillCooldown = spec.cooldown;
    this.skillActiveRemaining = spec.duration;
    soundEngine.playSkill();

    if (spec.id === 'trapper') {
      const mx = this.playerX - Math.sin(this.playerYaw) * 1.4;
      const mz = this.playerZ - Math.cos(this.playerYaw) * 1.4;
      const my = groundHeightAt(mx, mz);
      const mineMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.14, 12),
        new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.7 })
      );
      mineMesh.position.set(mx, my + 0.08, mz);
      this.matchGroup.add(mineMesh);
      this.shockMines.push({ pos: mineMesh.position.clone(), mesh: mineMesh, ownerIsPlayer: true });
    } else if (spec.id === 'sentinel') {
      [-0.45, 0, 0.45].forEach((offsetAngle) => {
        const a = this.playerYaw + offsetAngle;
        const gx = this.playerX - Math.sin(a) * 3.2;
        const gz = this.playerZ - Math.cos(a) * 3.2;
        this.spawnGlooWallAt(gx, gz, a);
      });
      soundEngine.playGlooWall();
    } else if (spec.id === 'breacher') {
      // Shatter gloo walls in front and blast nearby bots
      const fx = this.playerX - Math.sin(this.playerYaw) * 4.5;
      const fz = this.playerZ - Math.cos(this.playerYaw) * 4.5;
      for (let i = this.glooWalls.length - 1; i >= 0; i--) {
        const gw = this.glooWalls[i];
        if (Math.hypot(gw.x - fx, gw.z - fz) < 8) {
          this.matchGroup.remove(gw.mesh);
          this.glooWalls.splice(i, 1);
        }
      }
      this.triggerExplosion(new THREE.Vector3(fx, groundHeightAt(fx, fz) + 0.5, fz), 6.5, 55, true, this.profile.username);
    }
  }

  public triggerInteract() {
    if (this.phase !== 'PLAYING') return;

    // Exit vehicle if currently driving
    if (this.currentVehicle) {
      this.currentVehicle.occupiedByPlayer = false;
      this.currentVehicle = null;
      this.playerRig.root.visible = true;
      this.playerX += 2.2;
      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      return;
    }

    // Check nearby vehicle
    for (const v of this.vehicles) {
      if (v.hp > 0 && Math.hypot(v.x - this.playerX, v.z - this.playerZ) < 4.0) {
        this.currentVehicle = v;
        v.occupiedByPlayer = true;
        this.playerRig.root.visible = false;
        this.isScoped = false;
        this.healingState = null;
        return;
      }
    }

    // Check nearby airdrop
    for (const ad of this.airdrops) {
      if (ad.landed && !ad.opened && Math.hypot(ad.x - this.playerX, ad.z - this.playerZ) < 4.2) {
        ad.opened = true;
        this.equipOrGiveWeapon('wpn_07', 5); // Sniper X!
        this.ammoReserve.Rifle = Math.min(120, this.ammoReserve.Rifle + 30);
        this.vestLevel = 3;
        this.vestDurability = VEST_MAX_DURABILITY[3];
        this.helmetLevel = 3;
        this.helmetDurability = HELMET_MAX_DURABILITY[3];
        this.inventory.medkit = Math.min(2, this.inventory.medkit + 1);
        this.inventory.gloo_wall = Math.min(4, this.inventory.gloo_wall + 2);
        soundEngine.playPickup();
        return;
      }
    }

    // Check closest loot item
    const nearest = this.findNearestLoot(3.4);
    if (nearest) {
      this.collectLoot(nearest);
    }
  }

  private findNearestLoot(maxDist: number): LootItem | null {
    let best: LootItem | null = null;
    let bestDist = maxDist;
    for (const item of this.lootItems) {
      if (item.collected) continue;
      const d = Math.hypot(item.x - this.playerX, item.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  private collectLoot(item: LootItem) {
    if (item.collected) return;
    let picked = false;

    if (item.kind === 'weapon') {
      picked = this.equipOrGiveWeapon(item.refId, item.amount);
    } else if (item.kind === 'ammo') {
      const k = item.refId as 'Light' | 'Rifle' | 'Shell';
      if (this.ammoReserve[k] < 120) {
        this.ammoReserve[k] = Math.min(120, this.ammoReserve[k] + item.amount);
        picked = true;
      }
    } else if (item.kind === 'vest' && item.level) {
      if (item.level > this.vestLevel || (item.level === this.vestLevel && this.vestDurability < VEST_MAX_DURABILITY[item.level])) {
        this.vestLevel = item.level;
        this.vestDurability = VEST_MAX_DURABILITY[item.level];
        picked = true;
      }
    } else if (item.kind === 'helmet' && item.level) {
      if (item.level > this.helmetLevel || (item.level === this.helmetLevel && this.helmetDurability < HELMET_MAX_DURABILITY[item.level])) {
        this.helmetLevel = item.level;
        this.helmetDurability = HELMET_MAX_DURABILITY[item.level];
        picked = true;
      }
    } else if (item.kind === 'consumable') {
      const cid = item.refId as ConsumableId;
      const spec = CONSUMABLES[cid];
      if (this.inventory[cid] < spec.maxStack) {
        this.inventory[cid] = Math.min(spec.maxStack, this.inventory[cid] + item.amount);
        picked = true;
      }
    }

    if (picked) {
      item.collected = true;
      this.matchGroup.remove(item.mesh);
      soundEngine.playPickup();
    }
  }

  private equipOrGiveWeapon(weaponId: string, ammo: number): boolean {
    const spec = WEAPONS[weaponId];
    if (!spec) return false;
    const newState: WeaponSlotState = {
      weaponId,
      ammoInMag: ammo,
      scopeLevel: spec.category === 'Sniper' ? 8 : spec.category === 'DMR' ? 4 : spec.category === 'Assault' || spec.category === 'Burst' ? 2 : 1,
      hasSilencer: false,
      hasExtendedMag: false,
    };

    if (!this.slots[0]) {
      this.slots[0] = newState;
      this.activeSlot = 0;
      if (spec.ammoType !== 'None') {
        this.ammoReserve[spec.ammoType] = Math.min(120, this.ammoReserve[spec.ammoType] + spec.magSize);
      }
      return true;
    }
    if (!this.slots[1]) {
      this.slots[1] = newState;
      this.activeSlot = 1;
      if (spec.ammoType !== 'None') {
        this.ammoReserve[spec.ammoType] = Math.min(120, this.ammoReserve[spec.ammoType] + spec.magSize);
      }
      return true;
    }

    // Replace active primary slot if manually interacting
    if (this.activeSlot === 0 || this.activeSlot === 1) {
      this.slots[this.activeSlot] = newState;
      if (spec.ammoType !== 'None') {
        this.ammoReserve[spec.ammoType] = Math.min(120, this.ammoReserve[spec.ammoType] + spec.magSize);
      }
      return true;
    }
    return false;
  }

  public setPaused(paused: boolean) {
    if (paused && (this.phase === 'PLAYING' || this.phase === 'PARACHUTE' || this.phase === 'PLANE')) {
      this.phase = 'PAUSED';
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (!paused && this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
    }
    this.emitHud();
  }

  public returnToLobby() {
    if (document.pointerLockElement) document.exitPointerLock();
    this.setupLobbyScene();
  }

  public requestPointerLock() {
    if (this.phase === 'PLAYING' || this.phase === 'PARACHUTE' || this.phase === 'PLANE') {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  private bindEvents() {
    const onKeyDown = (e: KeyboardEvent) => {
      this.keys[e.code] = true;
      if (e.code === 'Space') {
        if (this.phase === 'PLANE' || this.phase === 'PLAYING') {
          e.preventDefault();
          this.triggerJump();
        }
      } else if (e.code === 'KeyC') {
        this.toggleCrouch();
      } else if (e.code === 'KeyZ') {
        this.toggleProne();
      } else if (e.code === 'KeyR') {
        this.triggerReload();
      } else if (e.code === 'Digit1') {
        this.switchWeaponSlot(0);
      } else if (e.code === 'Digit2') {
        this.switchWeaponSlot(1);
      } else if (e.code === 'Digit3') {
        this.switchWeaponSlot(2);
      } else if (e.code === 'KeyG') {
        this.deployGlooWall();
      } else if (e.code === 'KeyQ') {
        this.throwGrenade();
      } else if (e.code === 'KeyT') {
        this.cycleThrowable();
      } else if (e.code === 'KeyH') {
        this.useQuickHeal();
      } else if (e.code === 'KeyE') {
        this.activateCharacterSkill();
      } else if (e.code === 'KeyF') {
        this.triggerInteract();
      } else if (e.code === 'Escape') {
        if (this.phase === 'PLAYING') {
          this.setPaused(true);
        } else if (this.phase === 'PAUSED') {
          this.setPaused(false);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys[e.code] = false;
    };

    const onBlur = () => {
      this.keys = {};
      this.isFiringHeld = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!this.pointerLocked) return;
      if (this.phase !== 'PLAYING' && this.phase !== 'PARACHUTE' && this.phase !== 'PLANE') return;
      const sens = 0.0022 * this.settings.sensitivity * (this.isScoped ? 0.45 : 1);
      this.playerYaw -= e.movementX * sens;
      this.playerPitch = Math.max(-1.05, Math.min(0.85, this.playerPitch - e.movementY * sens));
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.target !== this.renderer.domElement) return;
      if (this.phase === 'PLAYING' || this.phase === 'PARACHUTE' || this.phase === 'PLANE') {
        if (!this.pointerLocked && this.settings.touchControls !== 'always') {
          this.renderer.domElement.requestPointerLock?.();
        }
        if (e.button === 0 && this.phase === 'PLAYING') {
          this.isFiringHeld = true;
        } else if (e.button === 2 && this.phase === 'PLAYING') {
          this.toggleScope();
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) this.isFiringHeld = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    };

    const onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('mousemove', onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    this.renderer.domElement.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('resize', onResize);

    this.cleanupListeners = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousemove', onMouseMove);
      this.renderer.domElement.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      this.renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('resize', onResize);
    };
  }

  private cleanupListeners = () => {};

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    this.lastTime = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private update(dt: number) {
    if (this.phase === 'LOBBY') {
      this.lobbyAngle += dt * 0.25;
      const camX = this.playerX + Math.sin(this.lobbyAngle) * 4.5;
      const camZ = this.playerZ + Math.cos(this.lobbyAngle) * 4.5;
      this.camera.position.set(camX, this.playerY + 2.2, camZ);
      this.camera.lookAt(this.playerX, this.playerY + 1.25, this.playerZ);
      this.playerRig.root.rotation.y = this.lobbyAngle * 0.4;
      return;
    }

    if (this.phase === 'PAUSED') return;

    if (this.phase === 'VICTORY' || this.phase === 'GAME_OVER') {
      this.lobbyAngle += dt * 0.4;
      this.camera.position.set(
        this.playerX + Math.sin(this.lobbyAngle) * 5.2,
        this.playerY + 2.6,
        this.playerZ + Math.cos(this.lobbyAngle) * 5.2
      );
      this.camera.lookAt(this.playerX, this.playerY + 1.1, this.playerZ);
      return;
    }

    this.surviveSeconds += dt;

    // Update Plane
    if (this.planeRig) {
      this.planeProgress += dt * 36;
      this.planePos.addScaledVector(this.planeDir, dt * 36);
      this.planeRig.group.position.copy(this.planePos);
      this.planeRig.propL.rotation.z += dt * 28;
      this.planeRig.propR.rotation.z += dt * 28;

      if (this.phase === 'PLANE') {
        this.playerX = this.planePos.x;
        this.playerY = this.planePos.y;
        this.playerZ = this.planePos.z;
        if (this.planeProgress > 420) {
          this.jumpFromPlane();
        }
      } else if (this.planeProgress > 640) {
        this.matchGroup.remove(this.planeRig.group);
        this.planeRig = null;
      }
    }

    // Update Parachute
    if (this.phase === 'PARACHUTE') {
      this.updateParachute(dt);
    }

    // Update Active Playing State
    if (this.phase === 'PLAYING') {
      this.updatePlayer(dt);
      this.updateShooting(dt);
    }

    this.updateBots(dt);
    this.updateSafeZone(dt);
    this.updateAirdrops(dt);
    this.updateGrenadesAndEffects(dt);
    this.updateGlooWalls(dt);
    this.updateTracersAndParticles(dt);
    this.updateCamera(dt);

    // Sun shadow follows player
    this.sunLight.position.set(this.playerX + 80, this.playerY + 120, this.playerZ + 60);
    this.sunLight.target.position.set(this.playerX, this.playerY, this.playerZ);

    // Throttled HUD sync (~20Hz)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.05) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }
  }

  private updateParachute(dt: number) {
    const groundY = groundHeightAt(this.playerX, this.playerZ);
    const altitude = this.playerY - groundY;
    const chuteOpen = altitude <= 24;
    this.playerRig.parachuteGroup.visible = chuteOpen;

    let moveForward = 0;
    let moveRight = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveForward += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveForward -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveRight += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveRight -= 1;
    moveForward -= this.touchMoveY;
    moveRight += this.touchMoveX;

    const fallSpeed = chuteOpen ? 6.5 : moveForward > 0.2 ? 22 : 14;
    const glideSpeed = chuteOpen ? 12.5 : 15;

    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    const dx = (-sinY * moveForward + cosY * moveRight) * glideSpeed;
    const dz = (-cosY * moveForward - sinY * moveRight) * glideSpeed;

    this.playerX += dx * dt;
    this.playerZ += dz * dt;
    const clamped = clampToIsland(this.playerX, this.playerZ);
    this.playerX = clamped.x;
    this.playerZ = clamped.z;

    this.playerY -= fallSpeed * dt;
    if (this.playerY <= groundHeightAt(this.playerX, this.playerZ)) {
      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      this.playerRig.parachuteGroup.visible = false;
      this.playerGrounded = true;
      this.phase = 'PLAYING';
      soundEngine.playFootstep(true);
    }

    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw + Math.PI;
  }

  private updatePlayer(dt: number) {
    // Cooldowns & buffs
    if (this.glooCooldown > 0) this.glooCooldown = Math.max(0, this.glooCooldown - dt);
    if (this.skillCooldown > 0) this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    if (this.skillActiveRemaining > 0) {
      this.skillActiveRemaining = Math.max(0, this.skillActiveRemaining - dt);
      if (this.profile.selectedCharacter === 'medic') {
        this.hp = Math.min(this.maxHp, this.hp + 4 * dt);
      }
    }
    if (this.speedBoostTimer > 0) this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    if (this.energyHotTimer > 0) {
      this.energyHotTimer = Math.max(0, this.energyHotTimer - dt);
      this.hp = Math.min(this.maxHp, this.hp + 3.4 * dt);
    }
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.45);
    if (this.damageDirectionAlpha > 0) this.damageDirectionAlpha = Math.max(0, this.damageDirectionAlpha - dt * 0.8);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 3.5);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.playerRig.muzzleFlash.visible = false;
    }

    // Vehicle driving
    if (this.currentVehicle) {
      const v = this.currentVehicle;
      let throttle = 0;
      let steer = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) throttle += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) throttle -= 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) steer += 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) steer -= 1;
      throttle -= this.touchMoveY;
      steer -= this.touchMoveX;

      const maxSpd = v.kind === 'bike' ? 24 : 20;
      const targetSpd = throttle * maxSpd;
      v.speed = THREE.MathUtils.damp(v.speed, targetSpd, 4.5, dt);
      if (Math.abs(v.speed) > 0.5) {
        v.yaw += steer * dt * 2.2 * Math.sign(v.speed);
      }
      const nx = v.x + Math.sin(v.yaw) * v.speed * dt;
      const nz = v.z + Math.cos(v.yaw) * v.speed * dt;
      const clamped = clampToIsland(nx, nz);
      if (!this.checkActorCollision(clamped.x, clamped.z, 1.4)) {
        v.x = clamped.x;
        v.z = clamped.z;
      } else {
        v.speed *= -0.3;
      }
      v.y = groundHeightAt(v.x, v.z);
      v.mesh.position.set(v.x, v.y, v.z);
      v.mesh.rotation.y = v.yaw;

      // Ramming bots with vehicle
      if (Math.abs(v.speed) > 8) {
        for (const bot of this.bots) {
          if (!bot.alive) continue;
          if (Math.hypot(bot.x - v.x, bot.z - v.z) < 2.1) {
            this.applyDamageToBot(bot, Math.abs(v.speed) * 3.5, false, true, 'Vehicle');
          }
        }
      }

      this.playerX = v.x;
      this.playerY = v.y + 0.8;
      this.playerZ = v.z;
      this.playerYaw = -v.yaw + Math.PI;
      return;
    }

    // Foot movement
    let moveF = 0;
    let moveR = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveF += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveF -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveR += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveR -= 1;
    moveF -= this.touchMoveY;
    moveR += this.touchMoveX;

    const len = Math.hypot(moveF, moveR);
    if (len > 1) {
      moveF /= len;
      moveR /= len;
    }
    const isMoving = len > 0.08;
    const isSprinting =
      isMoving &&
      this.stance === 'stand' &&
      !this.isScoped &&
      (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchSprinting || moveF > 0.7);

    // Cancel healing if moving fast
    if (this.healingState) {
      if (len > 0.45) {
        this.healingState = null;
      } else {
        this.healingState.elapsed += dt;
        if (this.healingState.elapsed >= this.healingState.total) {
          this.completeHealing(this.healingState.itemId);
          this.healingState = null;
        }
      }
    }

    // Reload timer
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.finishReload();
      }
    }

    const swimming = isWaterAt(this.playerX, this.playerZ);
    let baseSpeed =
      swimming
        ? 2.8
        : this.stance === 'prone'
        ? 1.5
        : this.stance === 'crouch'
        ? 2.8
        : isSprinting
        ? 6.9
        : 4.3;

    if (this.profile.selectedCharacter === 'scout' && isSprinting) baseSpeed *= 1.08;
    if (this.profile.selectedCharacter === 'ghost' && this.skillActiveRemaining > 0) baseSpeed *= 1.12;
    if (this.speedBoostTimer > 0) baseSpeed *= 1.1;
    const activeWep = this.slots[this.activeSlot];
    if (activeWep) baseSpeed *= 1 - WEAPONS[activeWep.weaponId].movePenalty;
    if (this.healingState) baseSpeed *= 0.45;

    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    const vx = (-sinY * moveF + cosY * moveR) * baseSpeed;
    const vz = (-cosY * moveF - sinY * moveR) * baseSpeed;

    // Slide along X and Z independently
    const nextX = clampToIsland(this.playerX + vx * dt, this.playerZ);
    if (!this.checkActorCollision(nextX.x, this.playerZ, 0.45)) {
      this.playerX = nextX.x;
    }
    const nextZ = clampToIsland(this.playerX, this.playerZ + vz * dt);
    if (!this.checkActorCollision(this.playerX, nextZ.z, 0.45)) {
      this.playerZ = nextZ.z;
    }

    // Gravity & Grounding
    const groundY = Math.max(-0.55, groundHeightAt(this.playerX, this.playerZ));
    if (!this.playerGrounded) {
      this.playerVy -= 18 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= groundY) {
        this.playerY = groundY;
        this.playerVy = 0;
        this.playerGrounded = true;
      }
    } else {
      this.playerY = THREE.MathUtils.damp(this.playerY, groundY, 18, dt);
    }

    // Footstep SFX
    if (isMoving && this.playerGrounded && !swimming) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = isSprinting ? 0.32 : 0.48;
        if (this.profile.selectedCharacter !== 'ghost' || Math.random() < 0.45) {
          soundEngine.playFootstep(isSprinting);
        }
      }
    }

    // Auto-Pickup Loot
    if (this.settings.autoPickup) {
      const loot = this.findNearestLoot(2.4);
      if (loot && loot.kind !== 'weapon') {
        this.collectLoot(loot);
      } else if (loot && loot.kind === 'weapon' && (!this.slots[0] || !this.slots[1])) {
        this.collectLoot(loot);
      }
    }

    // Animate Player 3D Rig
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw + Math.PI;
    this.playerRig.vestMesh.visible = this.vestLevel > 0;
    this.playerRig.helmetMesh.visible = this.helmetLevel > 0;
    this.playerRig.shieldAura.visible =
      this.skillActiveRemaining > 0 &&
      (this.profile.selectedCharacter === 'tank' || this.profile.selectedCharacter === 'medic');

    if (this.stance === 'prone') {
      this.playerRig.bodyGroup.rotation.x = THREE.MathUtils.damp(this.playerRig.bodyGroup.rotation.x, Math.PI / 2 - 0.1, 14, dt);
      this.playerRig.bodyGroup.position.y = THREE.MathUtils.damp(this.playerRig.bodyGroup.position.y, 0.3, 14, dt);
    } else if (this.stance === 'crouch') {
      this.playerRig.bodyGroup.rotation.x = THREE.MathUtils.damp(this.playerRig.bodyGroup.rotation.x, 0.18, 14, dt);
      this.playerRig.bodyGroup.position.y = THREE.MathUtils.damp(this.playerRig.bodyGroup.position.y, -0.35, 14, dt);
    } else {
      this.playerRig.bodyGroup.rotation.x = THREE.MathUtils.damp(this.playerRig.bodyGroup.rotation.x, 0, 14, dt);
      this.playerRig.bodyGroup.position.y = THREE.MathUtils.damp(this.playerRig.bodyGroup.position.y, 0, 14, dt);
    }

    if (isMoving) {
      this.walkCycle += dt * (isSprinting ? 14 : 9);
      const swing = Math.sin(this.walkCycle) * 0.65;
      this.playerRig.leftLeg.rotation.x = swing;
      this.playerRig.rightLeg.rotation.x = -swing;
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0, 12, dt);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0, 12, dt);
    }
  }

  private completeHealing(cid: ConsumableId) {
    if (this.inventory[cid] <= 0) return;
    this.inventory[cid] -= 1;
    const spec = CONSUMABLES[cid];
    if (spec.category === 'heal' && spec.healAmount) {
      const cap = spec.maxHpLimit ?? 100;
      this.hp = Math.min(cap, this.hp + spec.healAmount);
    } else if (cid === 'energy_drink') {
      this.energyHotTimer = 6;
    } else if (cid === 'adrenaline') {
      this.speedBoostTimer = 30;
    } else if (spec.category === 'shield' && spec.shieldAmount) {
      this.shield = Math.min(this.maxShield, this.shield + spec.shieldAmount);
    }
    soundEngine.playHealComplete();
  }

  private finishReload() {
    this.isReloading = false;
    const slot = this.slots[this.activeSlot];
    if (!slot) return;
    const spec = WEAPONS[slot.weaponId];
    if (spec.ammoType === 'None') return;
    const maxMag = spec.magSize + (slot.hasExtendedMag ? (spec.category === 'Shotgun' ? 2 : 10) : 0);
    const needed = maxMag - slot.ammoInMag;
    const avail = this.ammoReserve[spec.ammoType];
    const take = Math.min(needed, avail);
    slot.ammoInMag += take;
    this.ammoReserve[spec.ammoType] -= take;
  }

  private updateShooting(dt: number) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 10, dt);
    this.recoilYawOffset = THREE.MathUtils.damp(this.recoilYawOffset, 0, 10, dt);

    if (this.burstRemaining > 0) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.burstRemaining--;
        this.burstTimer = 0.07;
        this.fireSingleShot();
      }
    }

    if (!this.isFiringHeld || this.isReloading || this.healingState) return;
    const slot = this.slots[this.activeSlot];
    if (!slot) return;
    const spec = WEAPONS[slot.weaponId];
    if (this.fireCooldown > 0) return;

    if (spec.ammoType !== 'None' && slot.ammoInMag <= 0) {
      this.triggerReload();
      return;
    }

    if (spec.burstCount && spec.burstCount > 1) {
      this.fireSingleShot();
      this.burstRemaining = spec.burstCount - 1;
      this.burstTimer = 0.07;
      this.fireCooldown = (60 / spec.rpm) * spec.burstCount + 0.14;
    } else {
      this.fireSingleShot();
      this.fireCooldown = 60 / spec.rpm;
    }
  }

  private fireSingleShot() {
    const slot = this.slots[this.activeSlot];
    if (!slot) return;
    const spec = WEAPONS[slot.weaponId];
    if (spec.ammoType !== 'None') {
      if (slot.ammoInMag <= 0) return;
      slot.ammoInMag -= 1;
    }

    soundEngine.playGunshot(spec.category, 1, slot.hasSilencer);
    if (spec.category !== 'Melee') {
      this.playerRig.muzzleFlash.visible = true;
      this.muzzleFlashTimer = 0.045;
      this.cameraShake = Math.min(0.35, this.cameraShake + (spec.category === 'Sniper' ? 0.22 : 0.05));
    }

    // Recoil (Marksman Focus = zero recoil)
    const zeroRecoil = this.profile.selectedCharacter === 'marksman' && this.skillActiveRemaining > 0;
    if (!zeroRecoil) {
      this.recoilPitchOffset += THREE.MathUtils.degToRad(spec.recoilV * 0.55);
      this.recoilYawOffset += THREE.MathUtils.degToRad((Math.random() - 0.5) * spec.recoilH);
    }

    // Calculate spread
    let spreadDeg =
      this.stance === 'prone'
        ? spec.spreadProne
        : this.stance === 'crouch'
        ? spec.spreadCrouch
        : !this.playerGrounded
        ? spec.spreadJump
        : spec.spreadStand;
    if (this.isScoped) spreadDeg *= 0.35;
    if (this.profile.selectedCharacter === 'marksman') spreadDeg *= 0.9;
    const spreadRad = THREE.MathUtils.degToRad(spreadDeg);

    // Muzzle start point for tracer
    const muzzleWorld = _vec3A.set(this.playerX, this.playerY + 1.32, this.playerZ);

    for (let p = 0; p < spec.pellets; p++) {
      // Ray from camera center
      _rayOrigin.copy(this.camera.position);
      this.camera.getWorldDirection(_rayDir);
      _rayDir.x += (Math.random() - 0.5) * spreadRad;
      _rayDir.y += (Math.random() - 0.5) * spreadRad;
      _rayDir.z += (Math.random() - 0.5) * spreadRad;
      _rayDir.normalize();

      // Check closest hit: Terrain/Buildings, Gloo Walls, Vehicles, Bots
      let bestDist = spec.range;
      let hitType: 'none' | 'world' | 'gloo' | 'bot' | 'vehicle' = 'none';
      let hitBot: BotActor | null = null;
      let hitHead = false;
      let hitGloo: GlooWallEntity | null = null;
      let hitVeh: VehicleEntity | null = null;

      // 1. Building AABB ray check
      for (const b of this.buildingBoxes) {
        const d = this.rayIntersectBox(_rayOrigin, _rayDir, b, bestDist);
        if (d !== null && d < bestDist) {
          bestDist = d;
          hitType = 'world';
        }
      }

      // 2. Gloo walls
      for (const gw of this.glooWalls) {
        const d = this.rayIntersectBox(_rayOrigin, _rayDir, gw.box, bestDist);
        if (d !== null && d < bestDist) {
          bestDist = d;
          hitType = 'gloo';
          hitGloo = gw;
        }
      }

      // 3. Bots (body sphere + head sphere)
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        // Head check
        const headCenter = _vec3B.set(bot.x, bot.y + 1.62, bot.z);
        const dh = this.rayIntersectSphere(_rayOrigin, _rayDir, headCenter, 0.34, bestDist);
        if (dh !== null && dh < bestDist) {
          bestDist = dh;
          hitType = 'bot';
          hitBot = bot;
          hitHead = true;
          continue;
        }
        // Body check
        const bodyCenter = _vec3B.set(bot.x, bot.y + 0.92, bot.z);
        const db = this.rayIntersectSphere(_rayOrigin, _rayDir, bodyCenter, 0.52, bestDist);
        if (db !== null && db < bestDist) {
          bestDist = db;
          hitType = 'bot';
          hitBot = bot;
          hitHead = false;
        }
      }

      // 4. Vehicles
      for (const v of this.vehicles) {
        if (v.hp <= 0) continue;
        const vc = _vec3B.set(v.x, v.y + 0.9, v.z);
        const dv = this.rayIntersectSphere(_rayOrigin, _rayDir, vc, 1.5, bestDist);
        if (dv !== null && dv < bestDist) {
          bestDist = dv;
          hitType = 'vehicle';
          hitVeh = v;
        }
      }

      const endPoint = _vec3C.copy(_rayOrigin).addScaledVector(_rayDir, bestDist);
      if (spec.category !== 'Melee') {
        this.spawnTracer(muzzleWorld, endPoint, hitType === 'bot' ? 0xfacc15 : 0xfef08a);
      }

      if (hitType === 'bot' && hitBot) {
        const falloff = bestDist <= spec.range * 0.3 ? 1 : Math.max(0.6, 1 - ((bestDist - spec.range * 0.3) / (spec.range * 0.7)) * 0.4);
        const rawDmg = spec.bodyDamage * falloff;
        const dealt = this.applyDamageToBot(hitBot, rawDmg, hitHead, true, spec.name);
        this.callbacks.onHitMarker(hitHead);
        soundEngine.playHitMarker(hitHead);
        this.spawnImpactParticles(endPoint, hitHead ? 0xef4444 : 0xf97316, 6);

        // Project damage number
        _projVec.copy(endPoint).project(this.camera);
        if (_projVec.z < 1) {
          const sx = ((_projVec.x + 1) / 2) * window.innerWidth;
          const sy = (-(_projVec.y - 1) / 2) * window.innerHeight;
          this.callbacks.onDamageNumber({
            id: `dmg_${Date.now()}_${Math.random()}`,
            amount: Math.round(dealt),
            headshot: hitHead,
            screenX: sx,
            screenY: sy,
            timestamp: performance.now(),
          });
        }
      } else if (hitType === 'gloo' && hitGloo) {
        const gDmg = spec.category === 'Shotgun' ? spec.bodyDamage * 2.4 : spec.bodyDamage;
        hitGloo.hp -= gDmg;
        this.spawnImpactParticles(endPoint, 0x38bdf8, 5);
        if (hitGloo.hp <= 0) {
          this.matchGroup.remove(hitGloo.mesh);
          this.glooWalls = this.glooWalls.filter((g) => g !== hitGloo);
        }
      } else if (hitType === 'vehicle' && hitVeh) {
        hitVeh.hp -= spec.bodyDamage;
        this.spawnImpactParticles(endPoint, 0xfbbf24, 5);
        if (hitVeh.hp <= 0) {
          this.triggerExplosion(new THREE.Vector3(hitVeh.x, hitVeh.y + 0.6, hitVeh.z), 6, 45, true, this.profile.username);
          this.matchGroup.remove(hitVeh.mesh);
        }
      } else if (hitType === 'world') {
        this.spawnImpactParticles(endPoint, 0xe2e8f0, 4);
      }
    }
  }

  private applyDamageToBot(
    bot: BotActor,
    rawDmg: number,
    headshot: boolean,
    fromPlayer: boolean,
    weaponName: string
  ): number {
    if (!bot.alive) return 0;
    let dmg = rawDmg;
    if (headshot) {
      const wepMult = 2.0;
      const helmetRed = HELMET_HEADSHOT_REDUCTION[bot.helmetLevel];
      dmg = rawDmg * wepMult * (1 - helmetRed);
      if (bot.helmetLevel > 0) {
        bot.helmetDurability -= rawDmg * 0.4;
        if (bot.helmetDurability <= 0) bot.helmetLevel = 0;
      }
    } else if (bot.vestLevel > 0) {
      const absorbed = dmg * 0.4;
      dmg -= absorbed;
      bot.vestDurability -= absorbed;
      if (bot.vestDurability <= 0) bot.vestLevel = 0;
    }

    if (fromPlayer) this.damageDealt += dmg;

    if (bot.shield > 0) {
      const sTake = Math.min(bot.shield, dmg);
      bot.shield -= sTake;
      dmg -= sTake;
    }
    bot.hp -= dmg;

    // Bot reactive Gloo Wall when hit
    if (bot.alive && bot.hp > 0 && bot.glooWalls > 0 && bot.glooCooldown <= 0 && this.settings.botDifficulty !== 'easy') {
      if (Math.random() < (this.settings.botDifficulty === 'hard' ? 0.55 : 0.25)) {
        const ang = Math.atan2(this.playerX - bot.x, this.playerZ - bot.z);
        this.spawnGlooWallAt(bot.x + Math.sin(ang) * 2.5, bot.z + Math.cos(ang) * 2.5, ang);
        bot.glooWalls -= 1;
        bot.glooCooldown = 5;
      }
    }

    if (bot.hp <= 0) {
      this.eliminateBot(bot, fromPlayer ? this.profile.username : 'Battlefield', weaponName, headshot, fromPlayer);
    }
    return dmg;
  }

  private eliminateBot(
    bot: BotActor,
    killerName: string,
    weaponName: string,
    headshot: boolean,
    isPlayerKiller: boolean
  ) {
    bot.alive = false;
    this.matchGroup.remove(bot.rig.root);

    // Drop Death Box
    const boxMesh = new THREE.Group();
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.48, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45, metalness: 0.3 })
    );
    crate.position.y = 0.24;
    boxMesh.add(crate);
    boxMesh.position.set(bot.x, groundHeightAt(bot.x, bot.z), bot.z);
    this.matchGroup.add(boxMesh);
    this.lootItems.push({
      id: `dbox_${bot.id}`,
      x: bot.x,
      y: groundHeightAt(bot.x, bot.z),
      z: bot.z,
      kind: 'consumable',
      refId: 'medkit',
      amount: 1,
      rarityColor: 0xef4444,
      mesh: boxMesh,
      collected: false,
    });

    if (isPlayerKiller) {
      this.kills += 1;
      if (headshot) this.headshots += 1;
    }

    this.callbacks.onKillFeed({
      id: `kf_${Date.now()}_${Math.random()}`,
      killer: killerName,
      victim: bot.name,
      weapon: weaponName,
      headshot,
      isPlayerKiller,
      isPlayerVictim: false,
      timestamp: performance.now(),
    });

    // Check Booyah victory!
    const aliveBots = this.bots.filter((b) => b.alive).length;
    if (aliveBots === 0 && this.hp > 0) {
      this.finishMatch(true);
    }
  }

  private applyDamageToPlayer(rawDmg: number, sourceX: number, sourceZ: number, attackerName: string, weaponName: string, isZone = false) {
    if (this.phase !== 'PLAYING' && this.phase !== 'PARACHUTE') return;
    let dmg = rawDmg;
    if (!isZone) {
      if (this.profile.selectedCharacter === 'tank' && this.skillActiveRemaining > 0) {
        dmg *= 0.85;
      }
      if (this.vestLevel > 0) {
        const abs = dmg * 0.4;
        dmg -= abs;
        this.vestDurability -= abs;
        if (this.vestDurability <= 0) this.vestLevel = 0;
      }
      this.healingState = null; // damage cancels heal
      this.damageDirectionAngle = Math.atan2(sourceX - this.playerX, sourceZ - this.playerZ) - this.playerYaw;
      this.damageDirectionAlpha = 1.0;
      this.cameraShake = Math.min(0.4, this.cameraShake + 0.16);
    }

    if (this.shield > 0 && !isZone) {
      const sTake = Math.min(this.shield, dmg);
      this.shield -= sTake;
      dmg -= sTake;
    }

    this.hp -= dmg;
    if (this.hp <= 0) {
      this.hp = 0;
      this.callbacks.onKillFeed({
        id: `kf_p_${Date.now()}`,
        killer: attackerName,
        victim: this.profile.username,
        weapon: weaponName,
        headshot: false,
        isPlayerKiller: false,
        isPlayerVictim: true,
        timestamp: performance.now(),
      });
      this.finishMatch(false, attackerName);
    }
  }

  private finishMatch(victory: boolean, killedBy?: string) {
    if (document.pointerLockElement) document.exitPointerLock();
    const aliveBots = this.bots.filter((b) => b.alive).length;
    const placement = victory ? 1 : aliveBots + 1;
    this.phase = victory ? 'VICTORY' : 'GAME_OVER';
    if (victory) soundEngine.playBooyah();

    const coinsEarned = Math.round(
      (victory ? 180 : placement <= 5 ? 90 : 35) + this.kills * 25 + this.surviveSeconds * 0.4
    );
    const xpEarned = Math.round((victory ? 220 : 75) + this.kills * 35 + this.damageDealt * 0.15);
    const rankPointsDelta = victory ? 50 + this.kills * 3 : placement <= 5 ? 20 + this.kills * 3 : placement <= 10 ? 10 + this.kills * 3 : Math.max(-10, this.kills * 3 - 8);

    this.emitHud();
    this.callbacks.onMatchEnd({
      victory,
      placement,
      totalPlayers: this.totalPlayers,
      kills: this.kills,
      headshots: this.headshots,
      damageDealt: this.damageDealt,
      surviveSeconds: Math.round(this.surviveSeconds),
      coinsEarned,
      xpEarned,
      rankPointsDelta,
      killedBy,
    });
  }

  private updateBots(dt: number) {
    const diff = this.settings.botDifficulty;
    const hitChance = diff === 'hard' ? 0.52 : diff === 'medium' ? 0.34 : 0.18;
    const botViewRange = diff === 'hard' ? 68 : diff === 'medium' ? 52 : 36;
    const playerStealth = this.profile.selectedCharacter === 'ghost' && this.skillActiveRemaining > 0;

    for (const bot of this.bots) {
      if (!bot.alive) continue;

      if (bot.glooCooldown > 0) bot.glooCooldown -= dt;
      if (bot.fireTimer > 0) bot.fireTimer -= dt;
      if (bot.slowTimer > 0) bot.slowTimer -= dt;

      // Shock Mine trigger check
      for (let m = this.shockMines.length - 1; m >= 0; m--) {
        const mine = this.shockMines[m];
        if (Math.hypot(bot.x - mine.pos.x, bot.z - mine.pos.z) < 2.1) {
          bot.slowTimer = 3.0;
          this.applyDamageToBot(bot, 25, false, mine.ownerIsPlayer, 'Shock Mine');
          this.spawnImpactParticles(mine.pos, 0xa855f7, 10);
          this.matchGroup.remove(mine.mesh);
          this.shockMines.splice(m, 1);
          soundEngine.playExplosion(0.5);
          break;
        }
      }
      if (!bot.alive) continue;

      // Parachute descent
      if (bot.state === 'PARACHUTE') {
        bot.y -= 10 * dt;
        const gy = groundHeightAt(bot.x, bot.z);
        if (bot.y <= gy) {
          bot.y = gy;
          bot.state = 'LOOT';
          bot.rig.parachuteGroup.visible = false;
        }
        bot.rig.root.position.set(bot.x, bot.y, bot.z);
        continue;
      }

      // Safe zone damage for bots
      const distFromZone = Math.hypot(bot.x - this.zoneCenterX, bot.z - this.zoneCenterZ);
      const outsideZone = distFromZone > this.zoneRadius;
      if (outsideZone) {
        const zDps = SAFE_ZONE_PHASES[Math.min(this.zonePhase, SAFE_ZONE_PHASES.length - 1)].dps;
        bot.hp -= zDps * dt;
        if (bot.hp <= 0) {
          this.eliminateBot(bot, 'Safe Zone', 'Zone', false, false);
          continue;
        }
      }

      // AI Decision Tick
      bot.aiThinkTimer -= dt;
      const distToPlayer = Math.hypot(bot.x - this.playerX, bot.z - this.playerZ);
      const canSeePlayer =
        this.phase === 'PLAYING' &&
        !playerStealth &&
        distToPlayer < botViewRange &&
        this.hasLineOfSight(bot.x, bot.y + 1.4, bot.z, this.playerX, this.playerY + 1.2, this.playerZ);

      if (bot.aiThinkTimer <= 0) {
        bot.aiThinkTimer = 0.35 + Math.random() * 0.25;
        if (outsideZone || distFromZone > this.zoneRadius * 0.88) {
          bot.state = 'MOVE_ZONE';
          bot.targetX = this.zoneCenterX + (Math.random() - 0.5) * this.zoneRadius * 0.4;
          bot.targetZ = this.zoneCenterZ + (Math.random() - 0.5) * this.zoneRadius * 0.4;
        } else if (bot.hp < 38 && bot.medkits > 0 && !canSeePlayer) {
          bot.state = 'HEAL';
          bot.healTimer = 3.0;
        } else if (canSeePlayer) {
          bot.state = 'ENGAGE';
          if (Math.random() < 0.35) bot.strafeDir *= -1;
        } else {
          bot.state = 'LOOT';
          if (Math.hypot(bot.x - bot.targetX, bot.z - bot.targetZ) < 4) {
            const ang = Math.random() * Math.PI * 2;
            const d = 15 + Math.random() * 30;
            bot.targetX = bot.x + Math.cos(ang) * d;
            bot.targetZ = bot.z + Math.sin(ang) * d;
          }
        }

        // Occasional bot-vs-bot skirmish simulation when far from player
        if (!canSeePlayer && Math.random() < 0.035) {
          const other = this.bots.find((o) => o !== bot && o.alive && Math.hypot(o.x - bot.x, o.z - bot.z) < 45);
          if (other) {
            this.applyDamageToBot(other, 24, Math.random() < 0.2, false, WEAPONS[bot.weaponId].name);
          }
        }
      }

      // Execute AI state
      let moveSpeed = bot.slowTimer > 0 ? 2.2 : 4.6;
      if (bot.state === 'HEAL') {
        bot.healTimer -= dt;
        if (bot.healTimer <= 0) {
          bot.hp = Math.min(100, bot.hp + 55);
          bot.medkits -= 1;
          bot.state = 'LOOT';
        }
        moveSpeed = 0;
      } else if (bot.state === 'ENGAGE') {
        const angToPlayer = Math.atan2(this.playerX - bot.x, this.playerZ - bot.z);
        bot.yaw = angToPlayer;
        // Strafe & approach
        const strafeAng = angToPlayer + (Math.PI / 2) * bot.strafeDir;
        const approach = distToPlayer > 28 ? 0.6 : distToPlayer < 12 ? -0.4 : 0;
        const mx = (Math.sin(strafeAng) * 0.7 + Math.sin(angToPlayer) * approach) * moveSpeed * dt;
        const mz = (Math.cos(strafeAng) * 0.7 + Math.cos(angToPlayer) * approach) * moveSpeed * dt;
        const cl = clampToIsland(bot.x + mx, bot.z + mz);
        if (!this.checkActorCollision(cl.x, cl.z, 0.45)) {
          bot.x = cl.x;
          bot.z = cl.z;
        }

        // Fire weapon at player
        if (bot.fireTimer <= 0 && canSeePlayer) {
          const wep = WEAPONS[bot.weaponId];
          bot.fireTimer = Math.max(0.28, (60 / wep.rpm) * (diff === 'hard' ? 1.8 : 2.8));
          const distFactor = Math.max(0.1, 1 - distToPlayer / 90);
          soundEngine.playGunshot(wep.category, distFactor * 0.55, false);
          bot.rig.muzzleFlash.visible = true;
          setTimeout(() => {
            if (!this.disposed) bot.rig.muzzleFlash.visible = false;
          }, 50);

          const startPos = _vec3A.set(bot.x, bot.y + 1.35, bot.z);
          const targetPos = _vec3B.set(
            this.playerX + (Math.random() - 0.5) * 1.4,
            this.playerY + 1.15 + (Math.random() - 0.5) * 0.8,
            this.playerZ + (Math.random() - 0.5) * 1.4
          );
          this.spawnTracer(startPos, targetPos, 0xf87171);

          if (Math.random() < hitChance) {
            this.applyDamageToPlayer(wep.bodyDamage * 0.55, bot.x, bot.z, bot.name, wep.name);
          }
        }
      } else {
        // Move toward targetX, targetZ
        const dx = bot.targetX - bot.x;
        const dz = bot.targetZ - bot.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.2) {
          bot.yaw = Math.atan2(dx, dz);
          const nx = bot.x + (dx / dist) * moveSpeed * dt;
          const nz = bot.z + (dz / dist) * moveSpeed * dt;
          const cl = clampToIsland(nx, nz);
          if (!this.checkActorCollision(cl.x, cl.z, 0.45) && !isWaterAt(cl.x, cl.z)) {
            bot.x = cl.x;
            bot.z = cl.z;
          } else {
            // Pick detour angle
            const altAng = bot.yaw + (Math.random() < 0.5 ? 1.2 : -1.2);
            bot.targetX = bot.x + Math.sin(altAng) * 20;
            bot.targetZ = bot.z + Math.cos(altAng) * 20;
          }
        }
      }

      bot.y = groundHeightAt(bot.x, bot.z);
      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      bot.rig.root.rotation.y = bot.yaw;
      bot.rig.vestMesh.visible = bot.vestLevel > 0;
      bot.rig.helmetMesh.visible = bot.helmetLevel > 0;

      if (moveSpeed > 0) {
        bot.walkCycle += dt * 9;
        const sw = Math.sin(bot.walkCycle) * 0.55;
        bot.rig.leftLeg.rotation.x = sw;
        bot.rig.rightLeg.rotation.x = -sw;
      } else {
        bot.rig.leftLeg.rotation.x = 0;
        bot.rig.rightLeg.rotation.x = 0;
      }
    }
  }

  private hasLineOfSight(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): boolean {
    _rayOrigin.set(x1, y1, z1);
    _rayDir.set(x2 - x1, y2 - y1, z2 - z1);
    const dist = _rayDir.length();
    if (dist < 0.1) return true;
    _rayDir.divideScalar(dist);

    for (const b of this.buildingBoxes) {
      if (this.rayIntersectBox(_rayOrigin, _rayDir, b, dist) !== null) return false;
    }
    for (const gw of this.glooWalls) {
      if (this.rayIntersectBox(_rayOrigin, _rayDir, gw.box, dist) !== null) return false;
    }
    return true;
  }

  private updateSafeZone(dt: number) {
    const phaseSpec = SAFE_ZONE_PHASES[Math.min(this.zonePhase, SAFE_ZONE_PHASES.length - 1)];
    this.zoneTimer -= dt;

    if (!this.zoneShrinking) {
      if (this.zoneTimer <= 0) {
        this.zoneShrinking = true;
        this.zoneTimer = phaseSpec.shrink;
        this.startZoneCenterX = this.zoneCenterX;
        this.startZoneCenterZ = this.zoneCenterZ;
        this.startZoneRadius = this.zoneRadius;
      }
    } else {
      const t = 1 - Math.max(0, this.zoneTimer) / phaseSpec.shrink;
      this.zoneCenterX = THREE.MathUtils.lerp(this.startZoneCenterX, this.nextZoneCenterX, t);
      this.zoneCenterZ = THREE.MathUtils.lerp(this.startZoneCenterZ, this.nextZoneCenterZ, t);
      this.zoneRadius = THREE.MathUtils.lerp(this.startZoneRadius, this.nextZoneRadius, t);

      if (this.zoneTimer <= 0) {
        this.zoneShrinking = false;
        this.zonePhase = Math.min(this.zonePhase + 1, SAFE_ZONE_PHASES.length - 1);
        this.zoneTimer = SAFE_ZONE_PHASES[this.zonePhase].wait;
        this.pickNextZone(this.zonePhase);
      }
    }

    // Update 3D Zone Barrier
    this.zoneWallMesh.position.set(this.zoneCenterX, 35, this.zoneCenterZ);
    this.zoneWallMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);

    // Player outside zone damage
    if (this.phase === 'PLAYING') {
      const d = Math.hypot(this.playerX - this.zoneCenterX, this.playerZ - this.zoneCenterZ);
      if (d > this.zoneRadius) {
        this.zoneDamageAccum += phaseSpec.dps * dt;
        if (this.zoneDamageAccum >= 1) {
          const tickDmg = Math.floor(this.zoneDamageAccum);
          this.zoneDamageAccum -= tickDmg;
          this.applyDamageToPlayer(tickDmg, this.zoneCenterX, this.zoneCenterZ, 'Safe Zone', 'Zone', true);
        }
      }
    }
  }

  private updateAirdrops(dt: number) {
    if (this.airdropAlertTimer > 0) {
      this.airdropAlertTimer -= dt;
      if (this.airdropAlertTimer <= 0) this.airdropAlert = null;
    }

    this.airdropTimer -= dt;
    if (this.airdropTimer <= 0 && this.airdropCount < 3) {
      this.airdropCount++;
      this.airdropTimer = 65;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * this.zoneRadius * 0.55;
      const ax = this.zoneCenterX + Math.cos(a) * r;
      const az = this.zoneCenterZ + Math.sin(a) * r;
      const targetY = groundHeightAt(ax, az);
      const mesh = createAirdropGroup(this.textures);
      mesh.position.set(ax, targetY + 85, az);
      this.matchGroup.add(mesh);
      this.airdrops.push({
        id: `ad_${this.airdropCount}`,
        x: ax,
        y: targetY + 85,
        z: az,
        targetY,
        landed: false,
        opened: false,
        mesh,
      });
      this.airdropAlert = this.settings.language === 'bn' ? 'এয়ারড্রপ আসছে! ম্যাপে লাল মার্কার দেখো' : 'AIRDROP INCOMING! CHECK RED MARKER';
      this.airdropAlertTimer = 5.5;
    }

    for (const ad of this.airdrops) {
      if (!ad.landed) {
        ad.y -= 7.5 * dt;
        if (ad.y <= ad.targetY) {
          ad.y = ad.targetY;
          ad.landed = true;
        }
        ad.mesh.position.y = ad.y;
      }
    }
  }

  private updateGrenadesAndEffects(dt: number) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 18 * dt;
      g.pos.addScaledVector(g.vel, dt);
      const gy = groundHeightAt(g.pos.x, g.pos.z);
      if (g.pos.y <= gy + 0.18) {
        g.pos.y = gy + 0.18;
        g.vel.y *= -0.35;
        g.vel.x *= 0.6;
        g.vel.z *= 0.6;
        if (g.type === 'molotov') g.fuse = 0;
      }
      g.mesh.position.copy(g.pos);

      if (g.fuse <= 0) {
        this.matchGroup.remove(g.mesh);
        if (g.type === 'frag_grenade') {
          const bonus = this.profile.selectedCharacter === 'breacher' ? 1.15 : 1.0;
          this.triggerExplosion(g.pos, 7.5, 75 * bonus, g.ownerIsPlayer, g.ownerName);
        } else if (g.type === 'smoke_grenade') {
          const sm = new THREE.Mesh(
            new THREE.SphereGeometry(5.5, 14, 12),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.72, roughness: 1, depthWrite: false })
          );
          sm.position.copy(g.pos).setY(g.pos.y + 1.6);
          this.matchGroup.add(sm);
          this.areaEffects.push({ type: 'smoke', pos: g.pos.clone(), radius: 6, life: 10, ownerIsPlayer: g.ownerIsPlayer, ownerName: g.ownerName, mesh: sm, tickTimer: 0 });
        } else if (g.type === 'flashbang') {
          soundEngine.playExplosion(0.6);
          this.spawnImpactParticles(g.pos, 0xfef08a, 14);
          if (Math.hypot(this.playerX - g.pos.x, this.playerZ - g.pos.z) < 12) {
            this.flashAlpha = 0.9;
          }
        } else if (g.type === 'molotov') {
          soundEngine.playExplosion(0.45);
          const fm = new THREE.Mesh(
            new THREE.CylinderGeometry(4.0, 4.2, 0.35, 16),
            new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.6 })
          );
          fm.position.set(g.pos.x, gy + 0.2, g.pos.z);
          this.matchGroup.add(fm);
          this.areaEffects.push({ type: 'fire', pos: g.pos.clone(), radius: 4.2, life: 8, ownerIsPlayer: g.ownerIsPlayer, ownerName: g.ownerName, mesh: fm, tickTimer: 0.5 });
        }
        this.grenades.splice(i, 1);
      }
    }

    for (let i = this.areaEffects.length - 1; i >= 0; i--) {
      const ef = this.areaEffects[i];
      ef.life -= dt;
      if (ef.type === 'fire') {
        ef.tickTimer -= dt;
        if (ef.tickTimer <= 0) {
          ef.tickTimer = 0.5;
          for (const bot of this.bots) {
            if (bot.alive && Math.hypot(bot.x - ef.pos.x, bot.z - ef.pos.z) < ef.radius) {
              this.applyDamageToBot(bot, 7, false, ef.ownerIsPlayer, 'Molotov');
            }
          }
          if (Math.hypot(this.playerX - ef.pos.x, this.playerZ - ef.pos.z) < ef.radius) {
            this.applyDamageToPlayer(5, ef.pos.x, ef.pos.z, ef.ownerName, 'Molotov');
          }
        }
      }
      if (ef.life <= 0) {
        this.matchGroup.remove(ef.mesh);
        this.areaEffects.splice(i, 1);
      }
    }
  }

  private triggerExplosion(pos: THREE.Vector3, radius: number, maxDmg: number, ownerIsPlayer: boolean, ownerName: string) {
    const distToPlayer = Math.hypot(this.playerX - pos.x, this.playerZ - pos.z);
    soundEngine.playExplosion(Math.max(0.15, 1 - distToPlayer / 70));
    this.spawnImpactParticles(pos, 0xf97316, 18);
    if (distToPlayer < 22) {
      this.cameraShake = Math.min(0.5, this.cameraShake + 0.3);
    }

    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const d = Math.hypot(bot.x - pos.x, bot.z - pos.z);
      if (d < radius) {
        const dmg = maxDmg * (1 - d / radius);
        this.applyDamageToBot(bot, dmg, false, ownerIsPlayer, 'Frag Grenade');
      }
    }
    if (distToPlayer < radius) {
      const selfDmg = maxDmg * (1 - distToPlayer / radius) * 0.5;
      this.applyDamageToPlayer(selfDmg, pos.x, pos.z, ownerName, 'Explosion');
    }
    for (let i = this.glooWalls.length - 1; i >= 0; i--) {
      const gw = this.glooWalls[i];
      if (Math.hypot(gw.x - pos.x, gw.z - pos.z) < radius) {
        gw.hp -= maxDmg * 2.2;
        if (gw.hp <= 0) {
          this.matchGroup.remove(gw.mesh);
          this.glooWalls.splice(i, 1);
        }
      }
    }
  }

  private updateGlooWalls(dt: number) {
    for (let i = this.glooWalls.length - 1; i >= 0; i--) {
      const gw = this.glooWalls[i];
      gw.life -= dt;
      if (gw.life <= 0) {
        this.matchGroup.remove(gw.mesh);
        this.glooWalls.splice(i, 1);
      }
    }
  }

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3, colorHex: number) {
    const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.matchGroup.add(line);
    this.tracers.push({ line, life: 0.07 });
  }

  private spawnImpactParticles(pos: THREE.Vector3, colorHex: number, count: number) {
    const geo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.matchGroup.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 7, Math.random() * 6, (Math.random() - 0.5) * 7),
        life: 0.35,
        maxLife: 0.35,
      });
    }
  }

  private updateTracersAndParticles(dt: number) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.matchGroup.remove(t.line);
        t.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 15 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
      if (p.life <= 0) {
        this.matchGroup.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number) {
    if (this.phase === 'PLANE') {
      const backX = this.planePos.x - this.planeDir.x * 26;
      const backZ = this.planePos.z - this.planeDir.z * 26;
      this.camera.position.set(backX, this.planePos.y + 8, backZ);
      this.camera.lookAt(this.planePos.x, this.planePos.y - 2, this.planePos.z);
      return;
    }

    if (this.phase === 'PARACHUTE') {
      const dist = 7.2;
      const camX = this.playerX + Math.sin(this.playerYaw) * dist;
      const camZ = this.playerZ + Math.cos(this.playerYaw) * dist;
      this.camera.position.set(camX, this.playerY + 3.6, camZ);
      this.camera.lookAt(this.playerX, this.playerY + 0.8, this.playerZ);
      return;
    }

    // Over-the-shoulder Third-Person Shooter Camera
    const activeSlot = this.slots[this.activeSlot];
    const wepSpec = activeSlot ? WEAPONS[activeSlot.weaponId] : null;
    const scopeLevel = this.isScoped && wepSpec ? Math.min(wepSpec.defaultScopeMax ?? 2, activeSlot!.scopeLevel) : 1;
    const targetFov = this.isScoped ? (scopeLevel >= 8 ? 16 : scopeLevel >= 4 ? 26 : scopeLevel >= 2 ? 40 : 48) : this.currentVehicle ? 72 : 64;

    if (Math.abs(this.currentFov - targetFov) > 0.1) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 14, dt);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const totalYaw = this.playerYaw + this.recoilYawOffset;
    const totalPitch = Math.max(-1.1, Math.min(0.9, this.playerPitch + this.recoilPitchOffset));

    const pivotY = this.currentVehicle ? this.playerY + 1.4 : this.stance === 'prone' ? this.playerY + 0.65 : this.stance === 'crouch' ? this.playerY + 1.1 : this.playerY + 1.48;
    const camDist = this.currentVehicle ? 6.5 : this.isScoped ? 0.4 : 3.2;
    const rightShoulder = this.currentVehicle || this.isScoped ? 0 : 0.62;

    const sinY = Math.sin(totalYaw);
    const cosY = Math.cos(totalYaw);
    const cosP = Math.cos(totalPitch);
    const sinP = Math.sin(totalPitch);

    let desiredX = this.playerX + sinY * cosP * camDist + cosY * rightShoulder;
    let desiredY = pivotY - sinP * camDist;
    let desiredZ = this.playerZ + cosY * cosP * camDist - sinY * rightShoulder;

    const minGround = groundHeightAt(desiredX, desiredZ) + 0.45;
    if (desiredY < minGround) desiredY = minGround;

    if (this.cameraShake > 0) {
      desiredX += (Math.random() - 0.5) * this.cameraShake;
      desiredY += (Math.random() - 0.5) * this.cameraShake;
    }

    this.camera.position.set(desiredX, desiredY, desiredZ);

    const lookDist = 30;
    const lookX = this.playerX - sinY * cosP * lookDist + cosY * rightShoulder;
    const lookY = pivotY + sinP * lookDist;
    const lookZ = this.playerZ - cosY * cosP * lookDist - sinY * rightShoulder;
    this.camera.lookAt(lookX, lookY, lookZ);
  }

  private checkActorCollision(x: number, z: number, radius: number): boolean {
    for (let i = 0; i < this.buildingBoxes.length; i++) {
      const b = this.buildingBoxes[i];
      if (x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) {
        return true;
      }
    }
    for (let i = 0; i < this.glooWalls.length; i++) {
      const b = this.glooWalls[i].box;
      if (x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) {
        return true;
      }
    }
    return false;
  }

  private rayIntersectBox(origin: THREE.Vector3, dir: THREE.Vector3, box: ObstacleBox, maxDist: number): number | null {
    let tmin = -Infinity;
    let tmax = Infinity;

    const axes: Array<[number, number, number, number]> = [
      [origin.x, dir.x, box.minX, box.maxX],
      [origin.y, dir.y, box.minY, box.maxY],
      [origin.z, dir.z, box.minZ, box.maxZ],
    ];

    for (const [o, d, minB, maxB] of axes) {
      if (Math.abs(d) < 1e-6) {
        if (o < minB || o > maxB) return null;
      } else {
        let t1 = (minB - o) / d;
        let t2 = (maxB - o) / d;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }
    if (tmin > 0 && tmin <= maxDist) return tmin;
    return null;
  }

  private rayIntersectSphere(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    center: THREE.Vector3,
    radius: number,
    maxDist: number
  ): number | null {
    const ocX = origin.x - center.x;
    const ocY = origin.y - center.y;
    const ocZ = origin.z - center.z;
    const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
    const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    if (t > 0 && t <= maxDist) return t;
    return null;
  }

  private computeInteractPrompt(): string | null {
    if (this.phase !== 'PLAYING') return null;
    const isBn = this.settings.language === 'bn';
    if (this.currentVehicle) {
      return isBn ? '[F] গাড়ি থেকে নামো' : '[F] Exit Vehicle';
    }
    for (const v of this.vehicles) {
      if (v.hp > 0 && Math.hypot(v.x - this.playerX, v.z - this.playerZ) < 4.0) {
        return isBn
          ? `[F] ${v.kind === 'jeep' ? 'জিপ' : 'বাইক'} চালাও`
          : `[F] Drive ${v.kind === 'jeep' ? 'Jeep' : 'Bike'}`;
      }
    }
    for (const ad of this.airdrops) {
      if (ad.landed && !ad.opened && Math.hypot(ad.x - this.playerX, ad.z - this.playerZ) < 4.2) {
        return isBn ? '[F] এয়ারড্রপ খোলো (Sniper X)' : '[F] Open Airdrop (Sniper X)';
      }
    }
    const nearest = this.findNearestLoot(3.4);
    if (nearest) {
      const label =
        nearest.kind === 'weapon'
          ? WEAPONS[nearest.refId].name
          : nearest.kind === 'consumable'
          ? isBn
            ? CONSUMABLES[nearest.refId as ConsumableId].nameBn
            : CONSUMABLES[nearest.refId as ConsumableId].nameEn
          : nearest.kind === 'vest'
          ? `Vest Lv.${nearest.level}`
          : nearest.kind === 'helmet'
          ? `Helmet Lv.${nearest.level}`
          : `${nearest.refId} Ammo`;
      return isBn ? `[F] নাও: ${label}` : `[F] Pick up ${label}`;
    }
    return null;
  }

  private emitHud() {
    const aliveBots = this.bots.filter((b) => b.alive).length;
    const minimapEntities: MinimapEntity[] = [];

    const radarActive = this.profile.selectedCharacter === 'scout' && this.skillActiveRemaining > 0;
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (radarActive && Math.hypot(bot.x - this.playerX, bot.z - this.playerZ) < 85) {
        minimapEntities.push({ x: bot.x, z: bot.z, type: 'enemy' });
      }
    }
    for (const ad of this.airdrops) {
      if (!ad.opened) minimapEntities.push({ x: ad.x, z: ad.z, type: 'airdrop' });
    }
    for (const v of this.vehicles) {
      if (v.hp > 0 && !v.occupiedByPlayer) minimapEntities.push({ x: v.x, z: v.z, type: 'vehicle' });
    }

    // Aiming at enemy check
    let aimingAtEnemy = false;
    if (this.phase === 'PLAYING') {
      _rayOrigin.copy(this.camera.position);
      this.camera.getWorldDirection(_rayDir);
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (this.rayIntersectSphere(_rayOrigin, _rayDir, _vec3B.set(bot.x, bot.y + 1.0, bot.z), 0.75, 130) !== null) {
          aimingAtEnemy = true;
          break;
        }
      }
    }

    const activeWep = this.slots[this.activeSlot];
    const spec = activeWep ? WEAPONS[activeWep.weaponId] : null;
    const spread = spec
      ? (this.stance === 'prone' ? spec.spreadProne : this.stance === 'crouch' ? spec.spreadCrouch : spec.spreadStand) *
        (this.isScoped ? 0.35 : 1)
      : 1.5;

    const charSpec = CHARACTERS[this.profile.selectedCharacter];
    const groundY = groundHeightAt(this.playerX, this.playerZ);

    this.callbacks.onHudUpdate({
      phase: this.phase,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      shield: Math.ceil(this.shield),
      maxShield: this.maxShield,
      vestLevel: this.vestLevel,
      vestDurability: Math.ceil(this.vestDurability),
      helmetLevel: this.helmetLevel,
      helmetDurability: Math.ceil(this.helmetDurability),
      stance: this.stance,
      isSprinting: Boolean(this.keys['ShiftLeft'] || this.touchSprinting),
      isSwimming: isWaterAt(this.playerX, this.playerZ),
      isScoped: this.isScoped,
      scopeZoom: activeWep ? activeWep.scopeLevel : 1,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - this.reloadTimer / this.reloadDuration : 0,
      activeSlot: this.activeSlot,
      slots: [
        this.slots[0] ? { ...this.slots[0] } : null,
        this.slots[1] ? { ...this.slots[1] } : null,
        this.slots[2] ? { ...this.slots[2] } : null,
      ],
      ammoReserve: { ...this.ammoReserve },
      inventory: { ...this.inventory },
      selectedThrowable: this.selectedThrowable,
      glooCooldown: this.glooCooldown,
      healingState: this.healingState
        ? {
            itemId: this.healingState.itemId,
            progress: this.healingState.elapsed / this.healingState.total,
            totalTime: this.healingState.total,
          }
        : null,
      skillCooldown: this.skillCooldown,
      skillMaxCooldown: charSpec.cooldown,
      skillActiveRemaining: this.skillActiveRemaining,
      aliveCount: aliveBots + (this.hp > 0 ? 1 : 0),
      totalPlayers: this.totalPlayers,
      kills: this.kills,
      damageDealt: Math.round(this.damageDealt),
      headshots: this.headshots,
      surviveSeconds: Math.round(this.surviveSeconds),
      placement: aliveBots + 1,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      altitude: Math.max(0, Math.round(this.playerY - groundY)),
      canJumpFromPlane: this.phase === 'PLANE',
      inVehicle: this.currentVehicle ? this.currentVehicle.kind : null,
      vehicleHp: this.currentVehicle ? Math.ceil(this.currentVehicle.hp) : 0,
      vehicleMaxHp: this.currentVehicle ? this.currentVehicle.maxHp : 1,
      zonePhase: this.zonePhase + 1,
      zoneTimer: Math.max(0, Math.ceil(this.zoneTimer)),
      zoneShrinking: this.zoneShrinking,
      zoneCenterX: this.zoneCenterX,
      zoneCenterZ: this.zoneCenterZ,
      zoneRadius: this.zoneRadius,
      nextZoneCenterX: this.nextZoneCenterX,
      nextZoneCenterZ: this.nextZoneCenterZ,
      nextZoneRadius: this.nextZoneRadius,
      outsideZone: Math.hypot(this.playerX - this.zoneCenterX, this.playerZ - this.zoneCenterZ) > this.zoneRadius,
      outsideZoneDamage: SAFE_ZONE_PHASES[Math.min(this.zonePhase, SAFE_ZONE_PHASES.length - 1)].dps,
      flashAlpha: this.flashAlpha,
      damageDirectionAngle: this.damageDirectionAngle,
      damageDirectionAlpha: this.damageDirectionAlpha,
      interactPrompt: this.computeInteractPrompt(),
      crosshairSpread: spread,
      aimingAtEnemy,
      airdropAlert: this.airdropAlert,
      minimapEntities,
      planePos: this.planeRig ? { x: this.planePos.x, z: this.planePos.z, yaw: this.planeYaw } : null,
      speedBoostActive: this.speedBoostTimer > 0,
      worldSize: WORLD_HALF_SIZE,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    Object.values(this.textures).forEach((t) => t.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
