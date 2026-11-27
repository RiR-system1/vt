import * as THREE from 'three';
import { ProceduralTextures } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  helmetMesh: THREE.Mesh;
  vestMesh: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponAnchor: THREE.Group;
  muzzleFlash: THREE.Mesh;
  parachuteGroup: THREE.Group;
  contactShadow: THREE.Mesh;
  shieldAura: THREE.Mesh;
}

export function createCharacterModel(
  primaryColor: string,
  accentColor: string,
  textures: ProceduralTextures,
  isEnemy = false
): CharacterRig {
  const root = new THREE.Group();

  // Contact shadow at ground y = 0.02
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.5,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const clothMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.78,
    metalness: 0.08,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x2b303a : 0x1e293b,
    roughness: 0.85,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9a077,
    roughness: 0.65,
    metalness: 0.02,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    roughness: 0.5,
    metalness: 0.25,
  });
  const metalTrimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.28,
    metalness: 0.75,
  });

  // Legs (pivoted at hip y = 0.85)
  const makeLeg = (xOffset: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOffset, 0.85, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.24), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    legGroup.add(thigh);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.34, 0.21), pantsMat);
    shin.position.y = -0.58;
    shin.castShadow = true;
    legGroup.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.3), bootMat);
    boot.position.set(0, -0.78, 0.04);
    boot.castShadow = true;
    legGroup.add(boot);

    return legGroup;
  };

  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyGroup.add(leftLeg, rightLeg);

  // Torso (y = 0.85 to 1.48)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.3), clothMat);
  torso.position.y = 1.16;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Tactical Vest (visible armor plate)
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.45,
  });
  const vestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.34), vestMat);
  vestMesh.position.y = 1.19;
  vestMesh.visible = false;
  bodyGroup.add(vestMesh);

  // Tactical Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.18), bootMat);
  pack.position.set(0, 1.18, -0.22);
  pack.castShadow = true;
  bodyGroup.add(pack);

  const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.19), metalTrimMat);
  packTrim.position.set(0, 1.32, -0.23);
  bodyGroup.add(packTrim);

  // Head group (neck at y = 1.50)
  const head = new THREE.Group();
  head.position.set(0, 1.5, 0);
  bodyGroup.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat);
  skull.position.y = 0.17;
  skull.castShadow = true;
  head.add(skull);

  // Visor / Sunglasses
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.33, 0.09, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.9 })
  );
  visor.position.set(0, 0.21, 0.12);
  head.add(visor);

  // Tactical Helmet (toggled when equipped)
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0x3f4a59,
    roughness: 0.35,
    metalness: 0.55,
  });
  const helmetMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), helmetMat);
  helmetMesh.position.y = 0.22;
  helmetMesh.visible = false;
  head.add(helmetMesh);

  // Arms
  const makeArm = (xOffset: number) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(xOffset, 1.4, 0);

    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.18), clothMat);
    shoulder.position.y = -0.1;
    shoulder.castShadow = true;
    armGroup.add(shoulder);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.32, 0.15), skinMat);
    forearm.position.set(0, -0.35, 0.08);
    forearm.rotation.x = -0.5;
    forearm.castShadow = true;
    armGroup.add(forearm);

    return armGroup;
  };

  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);
  bodyGroup.add(leftArm, rightArm);

  // Weapon anchor attached to rightArm / chest forward
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.22, 1.15, 0.32);
  bodyGroup.add(weaponAnchor);

  // Detailed composite rifle visual (6 parts)
  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.85 });
  const gunGrip = new THREE.MeshStandardMaterial({ color: 0x452c1e, roughness: 0.82, metalness: 0.05 });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.48), gunMetal);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), gunMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, 0.4);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.24), gunGrip);
  stock.position.set(0, -0.02, -0.32);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.2, 0.09), metalTrimMat);
  mag.position.set(0, -0.14, 0.08);
  mag.rotation.x = 0.2;
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.16, 8), gunMetal);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.095, -0.02);

  weaponAnchor.add(receiver, barrel, stock, mag, scope);

  // Muzzle flash
  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
  );
  muzzleFlash.position.set(0, 0.02, 0.64);
  muzzleFlash.visible = false;
  weaponAnchor.add(muzzleFlash);

  // Parachute Canopy (hidden unless skydiving)
  const parachuteGroup = new THREE.Group();
  parachuteGroup.position.set(0, 2.6, 0);
  parachuteGroup.visible = false;
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.7,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.9, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
    canopyMat
  );
  canopy.position.y = 0.8;
  parachuteGroup.add(canopy);
  const cordMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0 });
  const cordOffsets = [
    [-1.4, 1.1, 0.8],
    [1.4, 1.1, 0.8],
    [-1.4, 1.1, -0.8],
    [1.4, 1.1, -0.8],
  ];
  cordOffsets.forEach(([cx, cy, cz]) => {
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.2, 0),
      new THREE.Vector3(cx, cy, cz),
    ]);
    parachuteGroup.add(new THREE.Line(lineGeo, cordMat));
  });
  root.add(parachuteGroup);

  // Shield / Skill aura ring
  const shieldAura = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 1.8, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shieldAura.position.y = 0.95;
  shieldAura.visible = false;
  root.add(shieldAura);

  return {
    root,
    bodyGroup,
    head,
    helmetMesh,
    vestMesh,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponAnchor,
    muzzleFlash,
    parachuteGroup,
    contactShadow,
    shieldAura,
  };
}

export function createBuildingGroup(
  width: number,
  height: number,
  depth: number,
  style: 'city' | 'factory' | 'hut' | 'hospital' | 'hangar',
  textures: ProceduralTextures
): THREE.Group {
  const group = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({
    map: style === 'factory' || style === 'hangar' ? textures.metalCorrugated : textures.concrete,
    color:
      style === 'hospital'
        ? 0xf1f5f9
        : style === 'hut'
        ? 0xd6b58d
        : style === 'factory'
        ? 0x64748b
        : 0xd6cfc2,
    roughness: style === 'factory' ? 0.5 : 0.88,
    metalness: style === 'factory' ? 0.45 : 0.04,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color:
      style === 'hut'
        ? 0x993d2b
        : style === 'hospital'
        ? 0xdc2626
        : style === 'factory'
        ? 0x334155
        : 0x475569,
    roughness: 0.6,
    metalness: 0.25,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.55,
  });

  // Main structure walls (with recessed door facade on front/back)
  const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  mainBlock.position.y = height / 2;
  mainBlock.castShadow = true;
  mainBlock.receiveShadow = true;
  group.add(mainBlock);

  // Overhanging roof slab
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 0.45, depth + 0.8), roofMat);
  roof.position.y = height + 0.22;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Roof parapet / AC unit detail
  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.1), trimMat);
  acUnit.position.set(width * 0.25, height + 0.78, depth * 0.2);
  group.add(acUnit);

  // Door frame accent on front (+Z)
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.22), trimMat);
  doorFrame.position.set(0, 1.2, depth / 2 + 0.04);
  group.add(doorFrame);

  // Windows along sides
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.85,
  });
  const winCount = Math.max(1, Math.floor(width / 3.5));
  for (let i = 0; i < winCount; i++) {
    const wx = -width / 2 + (i + 1) * (width / (winCount + 1));
    const winF = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 0.14), windowMat);
    winF.position.set(wx, height * 0.62, depth / 2 + 0.03);
    const winB = winF.clone();
    winB.position.z = -depth / 2 - 0.03;
    group.add(winF, winB);
  }

  return group;
}

export function createGlooWallGroup(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const gelMat = new THREE.MeshPhysicalMaterial({
    map: textures.glooHex,
    color: 0x38bdf8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.1,
    clearcoat: 0.8,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.35,
    metalness: 0.6,
  });

  // 3-panel angled shield wall (3.2m wide x 2.1m tall)
  const centerPanel = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.05, 0.22), gelMat);
  centerPanel.position.y = 1.02;
  centerPanel.castShadow = true;
  centerPanel.receiveShadow = true;

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.95, 0.2), gelMat);
  leftWing.position.set(-1.28, 0.98, 0.22);
  leftWing.rotation.y = 0.45;
  leftWing.castShadow = true;

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.95, 0.2), gelMat);
  rightWing.position.set(1.28, 0.98, 0.22);
  rightWing.rotation.y = -0.45;
  rightWing.castShadow = true;

  const topRim = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 0.26), frameMat);
  topRim.position.y = 2.06;

  const baseAnchor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.34), frameMat);
  baseAnchor.position.y = 0.08;

  group.add(centerPanel, leftWing, rightWing, topRim, baseAnchor);
  return group;
}

export function createVehicleGroup(kind: 'jeep' | 'bike', textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(kind === 'jeep' ? 3.4 : 1.6, kind === 'jeep' ? 4.8 : 2.6),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });

  if (kind === 'jeep') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.45, metalness: 0.35 });
    const cageMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.7 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.1, metalness: 0.9 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 4.0), bodyMat);
    chassis.position.y = 0.82;
    chassis.castShadow = true;
    group.add(chassis);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.28, 1.3), bodyMat);
    hood.position.set(0, 1.24, 1.15);
    group.add(hood);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.68, 0.12), glassMat);
    windshield.position.set(0, 1.56, 0.45);
    windshield.rotation.x = -0.25;
    group.add(windshield);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 2.1), cageMat);
    roof.position.set(0, 1.95, -0.55);
    group.add(roof);

    // 4 wheels
    const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    [
      [-1.08, 0.46, 1.3],
      [1.08, 0.46, 1.3],
      [-1.08, 0.46, -1.3],
      [1.08, 0.46, -1.3],
    ].forEach(([wx, wy, wz]) => {
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.position.set(wx, wy, wz);
      tire.castShadow = true;
      group.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.38, 10).rotateZ(Math.PI / 2), rimMat);
      hub.position.set(wx, wy, wz);
      group.add(hub);
    });

    // Headlights
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    [-0.68, 0.68].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.1), lampMat);
      lamp.position.set(lx, 0.96, 2.02);
      group.add(lamp);
    });
  } else {
    // Tactical Bike
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.32, metalness: 0.6 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 1.55), frameMat);
    frame.position.y = 0.68;
    frame.castShadow = true;
    group.add(frame);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.72), tireMat);
    seat.position.set(0, 0.96, -0.22);
    group.add(seat);

    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.12), rimMat);
    handlebar.position.set(0, 1.08, 0.56);
    group.add(handlebar);

    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.2, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    [0.72, -0.72].forEach((wz) => {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(0, 0.36, wz);
      w.castShadow = true;
      group.add(w);
    });
  }

  return group;
}

export function createPlaneGroup(): { group: THREE.Group; propL: THREE.Mesh; propR: THREE.Mesh } {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.65 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.9 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.8, 20, 12), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.2, 12), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 12.1;
  group.add(nose);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 2.2), glassMat);
  cockpit.position.set(0, 1.2, 9.2);
  group.add(cockpit);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 4.2), hullMat);
  wing.position.set(0, 1.2, 1.5);
  group.add(wing);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(24.1, 0.5, 1.0), stripeMat);
  stripe.position.set(0, 1.22, 1.5);
  group.add(stripe);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.5, 3.2), stripeMat);
  tailFin.position.set(0, 3.0, -8.5);
  group.add(tailFin);

  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.35, 2.2), hullMat);
  tailWing.position.set(0, 1.4, -8.8);
  group.add(tailWing);

  const propMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.8 });
  const propL = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.25, 0.15), propMat);
  propL.position.set(-5.8, 0.9, 3.8);
  const propR = propL.clone();
  propR.position.x = 5.8;
  group.add(propL, propR);

  return { group, propL, propR };
}

export function createAirdropGroup(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.crateWood,
    color: 0xdc2626,
    roughness: 0.5,
    metalness: 0.4,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.25,
    metalness: 0.85,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), crateMat);
  box.position.y = 0.9;
  box.castShadow = true;
  group.add(box);

  const band = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.28, 1.88), trimMat);
  band.position.y = 0.9;
  group.add(band);

  // Red smoke beacon column
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.45, 26, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beacon.position.y = 14;
  group.add(beacon);

  return group;
}
