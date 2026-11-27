export type Language = 'bn' | 'en';

export type GamePhase =
  | 'LOBBY'
  | 'PLANE'
  | 'PARACHUTE'
  | 'PLAYING'
  | 'PAUSED'
  | 'VICTORY'
  | 'GAME_OVER';

export type Stance = 'stand' | 'crouch' | 'prone';

export type Rarity = 'common' | 'rare' | 'epic' | 'airdrop';

export type AmmoType = 'Light' | 'Rifle' | 'Shell' | 'None';

export type WeaponCategory =
  | 'Pistol'
  | 'SMG'
  | 'Assault'
  | 'Shotgun'
  | 'DMR'
  | 'Sniper'
  | 'LMG'
  | 'Melee'
  | 'Burst';

export interface WeaponSpec {
  id: string;
  name: string;
  category: WeaponCategory;
  bodyDamage: number;
  pellets: number;
  headshotMult: number;
  rpm: number;
  magSize: number;
  range: number;
  reloadTime: number;
  ammoType: AmmoType;
  spreadStand: number;
  spreadCrouch: number;
  spreadProne: number;
  spreadMove: number;
  spreadJump: number;
  recoilV: number;
  recoilH: number;
  adsTime: number;
  movePenalty: number; // e.g. 0.05 means -5%
  soundRange: number;
  rarity: Rarity;
  spawnWeight: number;
  burstCount?: number;
  defaultScopeMax?: number;
  color: string;
}

export type ConsumableId =
  | 'bandage'
  | 'first_aid'
  | 'medkit'
  | 'energy_drink'
  | 'adrenaline'
  | 'shield_cell'
  | 'shield_battery'
  | 'gloo_wall'
  | 'frag_grenade'
  | 'smoke_grenade'
  | 'flashbang'
  | 'molotov';

export interface ConsumableSpec {
  id: ConsumableId;
  nameBn: string;
  nameEn: string;
  category: 'heal' | 'boost' | 'shield' | 'throw' | 'defense';
  useTime: number;
  maxStack: number;
  maxHpLimit?: number;
  healAmount?: number;
  shieldAmount?: number;
  spawnWeight: number;
  color: string;
}

export type CharacterId =
  | 'medic'
  | 'tank'
  | 'marksman'
  | 'scout'
  | 'trapper'
  | 'sentinel'
  | 'ghost'
  | 'breacher';

export interface CharacterSpec {
  id: CharacterId;
  name: string;
  nameBn: string;
  roleBn: string;
  roleEn: string;
  passiveBn: string;
  passiveEn: string;
  skillName: string;
  activeBn: string;
  activeEn: string;
  cooldown: number;
  duration: number;
  unlockCost: number;
  primaryColor: string;
  accentColor: string;
}

export interface MapLocation {
  id: string;
  name: string;
  nameBn: string;
  typeBn: string;
  typeEn: string;
  x: number;
  z: number;
  radius: number;
  lootDensity: 'low' | 'medium' | 'high' | 'extreme';
  buildingCount: number;
  riskLevel: number;
}

export interface WeaponSlotState {
  weaponId: string;
  ammoInMag: number;
  scopeLevel: 1 | 2 | 4 | 8;
  hasSilencer: boolean;
  hasExtendedMag: boolean;
}

export interface KillFeedItem {
  id: string;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  isPlayerKiller: boolean;
  isPlayerVictim: boolean;
  timestamp: number;
}

export interface DamageNumberItem {
  id: string;
  amount: number;
  headshot: boolean;
  screenX: number;
  screenY: number;
  timestamp: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  type: 'enemy' | 'airdrop' | 'vehicle' | 'loot_epic' | 'mine';
  label?: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  vestLevel: 0 | 1 | 2 | 3;
  vestDurability: number;
  helmetLevel: 0 | 1 | 2 | 3;
  helmetDurability: number;
  stance: Stance;
  isSprinting: boolean;
  isSwimming: boolean;
  isScoped: boolean;
  scopeZoom: number;
  isReloading: boolean;
  reloadProgress: number;
  activeSlot: 0 | 1 | 2;
  slots: [WeaponSlotState | null, WeaponSlotState | null, WeaponSlotState | null];
  ammoReserve: {
    Light: number;
    Rifle: number;
    Shell: number;
  };
  inventory: Record<ConsumableId, number>;
  selectedThrowable: 'frag_grenade' | 'smoke_grenade' | 'flashbang' | 'molotov';
  glooCooldown: number;
  healingState: {
    itemId: ConsumableId;
    progress: number;
    totalTime: number;
  } | null;
  skillCooldown: number;
  skillMaxCooldown: number;
  skillActiveRemaining: number;
  aliveCount: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  headshots: number;
  surviveSeconds: number;
  placement: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  altitude: number;
  canJumpFromPlane: boolean;
  inVehicle: 'bike' | 'jeep' | 'boat' | null;
  vehicleHp: number;
  vehicleMaxHp: number;
  zonePhase: number;
  zoneTimer: number;
  zoneShrinking: boolean;
  zoneCenterX: number;
  zoneCenterZ: number;
  zoneRadius: number;
  nextZoneCenterX: number;
  nextZoneCenterZ: number;
  nextZoneRadius: number;
  outsideZone: boolean;
  outsideZoneDamage: number;
  flashAlpha: number;
  damageDirectionAngle: number | null;
  damageDirectionAlpha: number;
  interactPrompt: string | null;
  crosshairSpread: number;
  aimingAtEnemy: boolean;
  airdropAlert: string | null;
  minimapEntities: MinimapEntity[];
  planePos: { x: number; z: number; yaw: number } | null;
  speedBoostActive: boolean;
  worldSize: number;
}

export interface PlayerSettings {
  language: Language;
  sensitivity: number;
  soundMuted: boolean;
  touchControls: 'auto' | 'always' | 'off';
  autoPickup: boolean;
  botCount: number;
  botDifficulty: 'easy' | 'medium' | 'hard';
}

export interface PlayerProfile {
  username: string;
  level: number;
  xp: number;
  coins: number;
  rankPoints: number;
  unlockedCharacters: CharacterId[];
  selectedCharacter: CharacterId;
  stats: {
    matches: number;
    wins: number;
    kills: number;
    headshots: number;
    damage: number;
  };
}

export interface MatchSummary {
  victory: boolean;
  placement: number;
  totalPlayers: number;
  kills: number;
  headshots: number;
  damageDealt: number;
  surviveSeconds: number;
  coinsEarned: number;
  xpEarned: number;
  rankPointsDelta: number;
  killedBy?: string;
}
