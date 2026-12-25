import * as THREE from 'three';
import { getTerrainHeight } from './terrain';
import { ProceduralTextures } from './textures';
import { AircraftId, ColliderBox, EditorObjectType, MapConfig, MapId, Team, WeaponSpec } from './types';

function flatMat(
  color: number,
  roughness = 0.85,
  metalness = 0.05,
  bumpMap?: THREE.Texture,
  bumpScale = 0.15,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
    bumpMap: bumpMap ?? null,
    bumpScale: bumpMap ? bumpScale : 0,
  });
}

/**
 * Computes the object's world-space Box3 bottom and strictly snaps it to
 * `getTerrainHeight(mapId, x, z) - sink` so nothing ever floats on slopes or hills.
 */
export function snapObjectToTerrain(
  obj: THREE.Object3D,
  mapId: MapId,
  x: number,
  z: number,
  sink = 0.4,
): number {
  obj.position.set(x, 0, z);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const minCorner = Math.min(
    getTerrainHeight(mapId, x, z),
    getTerrainHeight(mapId, box.min.x, box.min.z),
    getTerrainHeight(mapId, box.max.x, box.min.z),
    getTerrainHeight(mapId, box.min.x, box.max.z),
    getTerrainHeight(mapId, box.max.x, box.max.z),
  );
  const groundY = Number.isFinite(minCorner) ? minCorner : getTerrainHeight(mapId, x, z);
  const shift = Number.isFinite(box.min.y) ? -box.min.y : 0;
  obj.position.y = groundY + shift - sink;
  obj.updateMatrixWorld(true);
  return obj.position.y;
}

export interface TankRig {
  root: THREE.Group;
  hull: THREE.Group;
  turret: THREE.Group;
  barrelPivot: THREE.Group;
  barrelRecoil: THREE.Group;
  muzzlePoint: THREE.Object3D;
  coaxPoint: THREE.Object3D;
  bodyMeshes: THREE.Mesh[];
  materials: THREE.MeshStandardMaterial[];
}

/**
 * Builds a composite low-poly WW2 tank (Allied olive Sherman-style or Axis dark grey Tiger-style).
 * Bottom-center pivoted strictly at y = 0 so tracks sit flush on terrain.
 */
export function buildTankModel(team: Team, textures: ProceduralTextures): TankRig {
  const isAllies = team === 'allies';
  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  const primaryColor = isAllies ? 0x5c6d42 : 0x4b5056;
  const trimColor = isAllies ? 0x424e31 : 0x35393e;
  const trackColor = 0x262624;
  const steelColor = 0x323438;

  const primaryMat = flatMat(primaryColor, 0.78, 0.18);
  const trimMat = flatMat(trimColor, 0.62, 0.28);
  const trackMat = flatMat(trackColor, 0.92, 0.12);
  const steelMat = flatMat(steelColor, 0.36, 0.78);
  const woodMat = flatMat(0x6e4e2e, 0.88, 0.02);
  const materials = [primaryMat, trimMat, trackMat, steelMat, woodMat];
  const bodyMeshes: THREE.Mesh[] = [];

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    cast = true,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    if (mat === primaryMat || mat === trimMat) bodyMeshes.push(m);
    return m;
  };

  // Contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(4.4, 20);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.06;
  root.add(shadowDisc);

  // Left and right tracks (bottom at y = 0)
  const trackLen = isAllies ? 6.0 : 6.4;
  const trackW = isAllies ? 0.82 : 1.02;
  const trackH = 1.05;
  const trackOffsetX = isAllies ? 1.55 : 1.75;

  const trackGeo = new THREE.BoxGeometry(trackW, trackH, trackLen);
  addMesh(hull, trackGeo, trackMat, -trackOffsetX, trackH * 0.5, 0);
  addMesh(hull, trackGeo, trackMat, trackOffsetX, trackH * 0.5, 0);

  // Roadwheels on both sides
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, trackW + 0.08, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (let i = -2; i <= 2; i++) {
    addMesh(hull, wheelGeo, trimMat, -trackOffsetX, 0.46, i * 1.12);
    addMesh(hull, wheelGeo, trimMat, trackOffsetX, 0.46, i * 1.12);
  }

  // Main chassis hull (forward = -Z so yaw matches camera)
  const hullW = isAllies ? 2.85 : 3.25;
  const hullH = isAllies ? 1.08 : 0.96;
  const hullL = isAllies ? 5.6 : 6.0;
  addMesh(hull, new THREE.BoxGeometry(hullW, hullH, hullL), primaryMat, 0, 1.25, 0);

  // Fenders over tracks
  const fenderGeo = new THREE.BoxGeometry(trackW + 0.14, 0.14, trackLen + 0.2);
  addMesh(hull, fenderGeo, trimMat, -trackOffsetX, 1.14, 0);
  addMesh(hull, fenderGeo, trimMat, trackOffsetX, 1.14, 0);

  // Sloped front glacis plate (facing -Z forward)
  const glacis = addMesh(
    hull,
    new THREE.BoxGeometry(hullW - 0.12, 0.34, 1.45),
    trimMat,
    0,
    1.18,
    -(hullL * 0.5) - 0.05,
    isAllies ? 0.55 : 0.24,
  );
  glacis.receiveShadow = true;

  // Engine deck & exhaust mufflers at rear (+Z)
  addMesh(hull, new THREE.BoxGeometry(hullW - 0.45, 0.24, 1.65), trimMat, 0, 1.85, hullL * 0.28);
  const exhaustGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.05, 8);
  exhaustGeo.rotateX(Math.PI / 2);
  addMesh(hull, exhaustGeo, steelMat, -0.75, 1.55, hullL * 0.5 + 0.16);
  addMesh(hull, exhaustGeo, steelMat, 0.75, 1.55, hullL * 0.5 + 0.16);

  // Headlight + stowed shovel accent
  addMesh(hull, new THREE.CylinderGeometry(0.14, 0.14, 0.18, 8).rotateX(Math.PI / 2), steelMat, -1.0, 1.58, -(hullL * 0.44));
  addMesh(hull, new THREE.BoxGeometry(0.12, 0.08, 1.3), woodMat, 1.52, 1.26, -0.2);

  // Side decal emblems (star / iron cross)
  const decalMat = new THREE.MeshBasicMaterial({
    map: isAllies ? textures.alliedStar : textures.axisCross,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const decalGeo = new THREE.PlaneGeometry(0.95, 0.95);
  const leftDecal = new THREE.Mesh(decalGeo, decalMat);
  leftDecal.position.set(-hullW * 0.5 - 0.02, 1.36, -0.35);
  leftDecal.rotation.y = -Math.PI / 2;
  hull.add(leftDecal);

  const rightDecal = new THREE.Mesh(decalGeo, decalMat);
  rightDecal.position.set(hullW * 0.5 + 0.02, 1.36, -0.35);
  rightDecal.rotation.y = Math.PI / 2;
  hull.add(rightDecal);

  // Turret assembly (rotates independently around Y)
  const turret = new THREE.Group();
  turret.position.set(0, 1.82, isAllies ? -0.15 : -0.1);
  hull.add(turret);

  if (isAllies) {
    // Rounded Sherman-like cast turret
    addMesh(turret, new THREE.CylinderGeometry(1.06, 1.26, 0.92, 8), primaryMat, 0, 0.46, 0);
    // Rear bustle
    addMesh(turret, new THREE.BoxGeometry(1.36, 0.7, 0.95), primaryMat, 0, 0.48, 0.85);
  } else {
    // Boxy Tiger-like armored turret
    addMesh(turret, new THREE.BoxGeometry(2.15, 0.96, 2.35), primaryMat, 0, 0.48, 0.12);
    // Side storage bin
    addMesh(turret, new THREE.BoxGeometry(1.55, 0.52, 0.56), trimMat, 0, 0.56, 1.48);
  }

  // Commander cupola hatch on top
  addMesh(turret, new THREE.CylinderGeometry(0.42, 0.46, 0.24, 8), trimMat, isAllies ? 0.32 : -0.45, 1.04, 0.2);

  // Elevating barrel pivot
  const barrelPivot = new THREE.Group();
  barrelPivot.position.set(0, 0.48, isAllies ? -1.05 : -1.12);
  turret.add(barrelPivot);

  // Gun mantlet (stays fixed on pivot while barrel recoils)
  addMesh(barrelPivot, new THREE.BoxGeometry(isAllies ? 1.05 : 1.45, 0.54, 0.45), trimMat, 0, 0, -0.05);

  // Recoil group slides back (+Z) when main cannon fires
  const barrelRecoil = new THREE.Group();
  barrelPivot.add(barrelRecoil);

  // Main cannon barrel pointing forward (-Z)
  const barrelLen = isAllies ? 3.5 : 4.25;
  const barrelGeo = new THREE.CylinderGeometry(isAllies ? 0.12 : 0.15, isAllies ? 0.17 : 0.19, barrelLen, 8);
  barrelGeo.rotateX(Math.PI / 2);
  addMesh(barrelRecoil, barrelGeo, steelMat, 0, 0.02, -barrelLen * 0.5 - 0.15);

  // Muzzle brake on Axis Tiger
  if (!isAllies) {
    addMesh(barrelRecoil, new THREE.CylinderGeometry(0.24, 0.24, 0.42, 8).rotateX(Math.PI / 2), trimMat, 0, 0.02, -barrelLen - 0.24);
  }

  // Coaxial MG barrel
  const coaxGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.1, 6);
  coaxGeo.rotateX(Math.PI / 2);
  addMesh(barrelPivot, coaxGeo, steelMat, 0.38, -0.04, -0.68);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.02, -barrelLen - 0.55);
  barrelRecoil.add(muzzlePoint);

  const coaxPoint = new THREE.Object3D();
  coaxPoint.position.set(0.38, -0.04, -1.25);
  barrelPivot.add(coaxPoint);

  return { root, hull, turret, barrelPivot, barrelRecoil, muzzlePoint, coaxPoint, bodyMeshes, materials };
}

export interface SoldierRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  gunPivot: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
}

/**
 * Builds an articulated low-poly WW2 infantry soldier.
 * Distinct Allied (olive uniform, round M1 helmet, canvas backpack) vs.
 * Axis (dark grey uniform, flared Stahlhelm, belt & gas-mask canister).
 * Bottom-center pivoted strictly at y = 0.
 */
export function buildSoldierModel(
  team: Team,
  textures: ProceduralTextures,
  isBazooka = false,
): SoldierRig {
  const isAllies = team === 'allies';
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const uniformColor = isAllies ? 0x67774a : 0x4b5359;
  const pantsColor = isAllies ? 0x5c6844 : 0x42494f;
  const helmetColor = isAllies ? 0x465632 : 0x32373c;
  const gearColor = isAllies ? 0x8d7550 : 0x2b2926;
  const bootColor = isAllies ? 0x493522 : 0x242220;
  const skinColor = 0xd6ad87;
  const steelColor = 0x2d3034;

  const uniformMat = flatMat(uniformColor, 0.9, 0.02);
  const pantsMat = flatMat(pantsColor, 0.92, 0.01);
  const helmetMat = flatMat(helmetColor, 0.42, 0.28);
  const gearMat = flatMat(gearColor, 0.85, 0.05);
  const bootMat = flatMat(bootColor, 0.82, 0.08);
  const skinMat = flatMat(skinColor, 0.78, 0.02);
  const steelMat = flatMat(steelColor, 0.34, 0.72);
  const materials = [uniformMat, pantsMat, helmetMat, gearMat, bootMat, skinMat, steelMat];

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 12),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  root.add(shadow);

  // Articulated legs with boots & puttees/gaiters
  const makeLeg = (sideX: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(sideX, 0.88, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.26), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    legGroup.add(thigh);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.42, 0.22), isAllies ? gearMat : bootMat);
    shin.position.y = -0.58;
    shin.castShadow = true;
    legGroup.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.36), bootMat);
    boot.position.set(0, -0.8, -0.06);
    boot.castShadow = true;
    legGroup.add(boot);
    body.add(legGroup);
    return legGroup;
  };
  const leftLeg = makeLeg(-0.16);
  const rightLeg = makeLeg(0.16);

  // Torso jacket with subtle tunic skirt below belt
  const tunicSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 0.38), uniformMat);
  tunicSkirt.position.set(0, 0.92, 0);
  body.add(tunicSkirt);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.64, 0.38), uniformMat);
  torso.position.set(0, 1.32, 0);
  torso.castShadow = true;
  body.add(torso);

  // Webbing harness & front ammo pouches
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.11, 0.42), gearMat);
  belt.position.set(0, 0.98, 0);
  body.add(belt);
  const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.1), gearMat);
  pouchL.position.set(-0.2, 1.04, -0.22);
  body.add(pouchL);
  const pouchR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.1), gearMat);
  pouchR.position.set(0.2, 1.04, -0.22);
  body.add(pouchR);
  // Crossed shoulder straps
  const strapGeo = new THREE.BoxGeometry(0.08, 0.62, 0.42);
  const strapL = new THREE.Mesh(strapGeo, gearMat);
  strapL.position.set(-0.18, 1.32, 0);
  body.add(strapL);
  const strapR = new THREE.Mesh(strapGeo, gearMat);
  strapR.position.set(0.18, 1.32, 0);
  body.add(strapR);

  // Back gear: Allied canvas backpack vs Axis cylindrical gas-mask canister + bedroll
  if (isAllies) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.24), gearMat);
    pack.position.set(0, 1.34, 0.29);
    pack.castShadow = true;
    body.add(pack);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.48, 6).rotateZ(Math.PI / 2), pantsMat);
    roll.position.set(0, 1.62, 0.29);
    body.add(roll);
  } else {
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.42, 8).rotateZ(Math.PI * 0.42), helmetMat);
    canister.position.set(0, 1.05, 0.27);
    canister.castShadow = true;
    body.add(canister);
    const zeltbahn = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.18), gearMat);
    zeltbahn.position.set(0, 1.34, 0.26);
    zeltbahn.castShadow = true;
    body.add(zeltbahn);
  }

  // Neck + Head + nose ridge
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 6), skinMat);
  neck.position.set(0, 1.68, 0);
  body.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skinMat);
  head.position.set(0, 1.88, -0.02);
  head.castShadow = true;
  body.add(head);

  // Distinct WW2 helmets
  if (isAllies) {
    // Round M1 dome helmet
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.255, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), helmetMat);
    dome.position.set(0, 1.98, 0);
    dome.castShadow = true;
    body.add(dome);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.285, 0.06, 10), helmetMat);
    rim.position.set(0, 1.96, 0.01);
    body.add(rim);
  } else {
    // Flared Axis Stahlhelm with distinctive deeper rear/side skirt
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.245, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.56), helmetMat);
    dome.position.set(0, 2.0, -0.01);
    dome.castShadow = true;
    body.add(dome);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.33, 0.16, 9), helmetMat);
    skirt.position.set(0, 1.93, 0.04);
    skirt.castShadow = true;
    body.add(skirt);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.14), helmetMat);
    visor.position.set(0, 1.98, -0.2);
    body.add(visor);
  }

  // Subtle team shoulder armband for crisp readability at range
  const stripeMat = new THREE.MeshStandardMaterial({
    color: isAllies ? 0x4a90d9 : 0xd9534f,
    roughness: 0.6,
    emissive: isAllies ? 0x16385e : 0x5c1816,
    emissiveIntensity: 0.32,
  });
  materials.push(stripeMat);
  const armband = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.26), stripeMat);
  armband.position.set(0, 1.5, 0);
  body.add(armband);

  // Articulated arms & weapon rig (pointing forward -Z)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.38, 1.5, 0);
  const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.54, 0.19), uniformMat);
  lSleeve.position.set(0.08, -0.18, -0.22);
  lSleeve.rotation.set(1.05, 0.32, 0);
  lSleeve.castShadow = true;
  leftArm.add(lSleeve);
  const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), skinMat);
  lHand.position.set(0.22, -0.12, -0.46);
  leftArm.add(lHand);
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.38, 1.5, 0);
  const rSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.52, 0.19), uniformMat);
  rSleeve.position.set(-0.04, -0.16, -0.2);
  rSleeve.rotation.set(1.18, -0.14, 0);
  rSleeve.castShadow = true;
  rightArm.add(rSleeve);
  const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), skinMat);
  rHand.position.set(-0.08, -0.1, -0.42);
  rightArm.add(rHand);
  body.add(rightArm);

  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.28, 1.38, -0.24);
  body.add(gunPivot);

  if (isBazooka) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.82, 8).rotateX(Math.PI / 2), helmetMat);
    tube.position.set(0.05, 0.18, -0.25);
    tube.castShadow = true;
    gunPivot.add(tube);
    const flared = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.16, 8).rotateX(Math.PI / 2), steelMat);
    flared.position.set(0.05, 0.18, -1.12);
    gunPivot.add(flared);
  } else {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.64), gearMat);
    stock.position.set(-0.04, -0.02, -0.24);
    stock.castShadow = true;
    gunPivot.add(stock);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.08, 0.34), steelMat);
    receiver.position.set(-0.04, 0.03, -0.34);
    gunPivot.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.78, 6).rotateX(Math.PI / 2), steelMat);
    barrel.position.set(-0.04, 0.03, -0.68);
    gunPivot.add(barrel);
  }

  return { root, body, leftLeg, rightLeg, leftArm, rightArm, gunPivot, materials };
}

/**
 * First-person composite weapon viewmodel attached to camera.
 */
export function buildViewmodel(category: WeaponSpec['category']): {
  group: THREE.Group;
  muzzleOffset: THREE.Vector3;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const woodMat = flatMat(0x704a2b, 0.78, 0.04);
  const darkWoodMat = flatMat(0x52341d, 0.82, 0.02);
  const steelMat = flatMat(0x2c3035, 0.34, 0.78);
  const oliveMat = flatMat(0x4b5839, 0.65, 0.25);
  const sleeveMat = flatMat(0x6c7c4e, 0.9, 0.02);
  const skinMat = flatMat(0xd6ad87, 0.78, 0.02);

  const geos: THREE.BufferGeometry[] = [];
  const mats = [woodMat, darkWoodMat, steelMat, oliveMat, sleeveMat, skinMat];

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
  };

  let muzzleOffset = new THREE.Vector3(0.24, -0.14, -1.0);

  if (category === 'bazooka') {
    add(new THREE.CylinderGeometry(0.068, 0.068, 1.38, 10).rotateX(Math.PI / 2), oliveMat, 0.28, -0.12, -0.45);
    add(new THREE.CylinderGeometry(0.088, 0.072, 0.14, 10).rotateX(Math.PI / 2), steelMat, 0.28, -0.12, -1.12);
    add(new THREE.BoxGeometry(0.04, 0.11, 0.04), steelMat, 0.22, -0.02, -0.78);
    add(new THREE.BoxGeometry(0.05, 0.14, 0.06), woodMat, 0.28, -0.22, -0.58);
    muzzleOffset = new THREE.Vector3(0.28, -0.12, -1.2);
  } else if (category === 'pistol') {
    add(new THREE.BoxGeometry(0.048, 0.068, 0.28), steelMat, 0.22, -0.18, -0.42);
    add(new THREE.BoxGeometry(0.046, 0.14, 0.072), darkWoodMat, 0.22, -0.25, -0.32, 0.25);
    add(new THREE.BoxGeometry(0.09, 0.085, 0.28), skinMat, 0.22, -0.25, -0.22);
    muzzleOffset = new THREE.Vector3(0.22, -0.16, -0.58);
  } else if (category === 'smg') {
    add(new THREE.BoxGeometry(0.065, 0.082, 0.44), steelMat, 0.24, -0.18, -0.48);
    add(new THREE.CylinderGeometry(0.018, 0.02, 0.34, 8).rotateX(Math.PI / 2), steelMat, 0.24, -0.165, -0.8);
    add(new THREE.BoxGeometry(0.055, 0.065, 0.24), woodMat, 0.24, -0.22, -0.62);
    add(new THREE.BoxGeometry(0.032, 0.22, 0.055), steelMat, 0.24, -0.31, -0.52);
    add(new THREE.BoxGeometry(0.055, 0.09, 0.22), darkWoodMat, 0.24, -0.21, -0.2);
    add(new THREE.BoxGeometry(0.08, 0.07, 0.3), sleeveMat, 0.12, -0.26, -0.52, 0, -0.45);
    muzzleOffset = new THREE.Vector3(0.24, -0.16, -0.98);
  } else if (category === 'mg') {
    add(new THREE.BoxGeometry(0.082, 0.095, 0.56), steelMat, 0.26, -0.2, -0.52);
    add(new THREE.CylinderGeometry(0.028, 0.032, 0.52, 8).rotateX(Math.PI / 2), steelMat, 0.26, -0.185, -0.96);
    add(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 10).rotateZ(Math.PI / 2), steelMat, 0.17, -0.2, -0.56);
    add(new THREE.BoxGeometry(0.062, 0.11, 0.24), darkWoodMat, 0.26, -0.22, -0.18);
    add(new THREE.BoxGeometry(0.018, 0.18, 0.018), steelMat, 0.22, -0.29, -0.84, 0, 0, 0.35);
    add(new THREE.BoxGeometry(0.018, 0.18, 0.018), steelMat, 0.3, -0.29, -0.84, 0, 0, -0.35);
    muzzleOffset = new THREE.Vector3(0.26, -0.18, -1.24);
  } else if (category === 'sniper') {
    add(new THREE.BoxGeometry(0.06, 0.085, 0.86), woodMat, 0.24, -0.21, -0.56);
    add(new THREE.CylinderGeometry(0.016, 0.02, 0.58, 8).rotateX(Math.PI / 2), steelMat, 0.24, -0.16, -1.04);
    add(new THREE.CylinderGeometry(0.028, 0.024, 0.36, 10).rotateX(Math.PI / 2), steelMat, 0.24, -0.105, -0.56);
    add(new THREE.BoxGeometry(0.025, 0.045, 0.04), steelMat, 0.24, -0.14, -0.46);
    add(new THREE.BoxGeometry(0.025, 0.045, 0.04), steelMat, 0.24, -0.14, -0.66);
    muzzleOffset = new THREE.Vector3(0.24, -0.16, -1.35);
  } else {
    add(new THREE.BoxGeometry(0.062, 0.085, 0.78), woodMat, 0.24, -0.2, -0.54);
    add(new THREE.CylinderGeometry(0.018, 0.022, 0.44, 8).rotateX(Math.PI / 2), steelMat, 0.24, -0.158, -0.98);
    add(new THREE.BoxGeometry(0.055, 0.052, 0.34), steelMat, 0.24, -0.15, -0.48);
    add(new THREE.BoxGeometry(0.02, 0.035, 0.02), steelMat, 0.24, -0.13, -1.16);
    add(new THREE.BoxGeometry(0.085, 0.072, 0.28), sleeveMat, 0.13, -0.26, -0.56, 0, -0.4);
    muzzleOffset = new THREE.Vector3(0.24, -0.155, -1.22);
  }

  return {
    group,
    muzzleOffset,
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

export interface FlagRig {
  group: THREE.Group;
  cloth: THREE.Mesh;
  clothMat: THREE.MeshStandardMaterial;
  poleRing: THREE.Mesh;
  baseY: number;
}

export function buildFlagPole(x: number, z: number, mapId: MapId): FlagRig {
  const groundY = getTerrainHeight(mapId, x, z);
  const group = new THREE.Group();

  // Concrete pedestal
  const baseMat = flatMat(0x7c7a72, 0.9, 0.04);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 0.95, 8), baseMat);
  base.position.y = 0.47;
  base.receiveShadow = true;
  group.add(base);

  // Steel flagpole
  const poleMat = flatMat(0x464a4f, 0.35, 0.78);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 11.4, 8), poleMat);
  pole.position.y = 5.7;
  pole.castShadow = true;
  group.add(pole);

  // Finial sphere
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), flatMat(0xd4a843, 0.3, 0.8));
  finial.position.y = 11.45;
  group.add(finial);

  // Snap pole strictly to terrain - 0.4
  const snappedY = snapObjectToTerrain(group, mapId, x, z, 0.4);

  // Team capture ring on the ground
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xd9d4c4,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const poleRing = new THREE.Mesh(new THREE.RingGeometry(15.2, 16.0, 32), ringMat);
  poleRing.rotation.x = -Math.PI / 2;
  poleRing.position.y = 0.72;
  group.add(poleRing);

  // Waving flag cloth
  const clothGeo = new THREE.PlaneGeometry(4.4, 2.5, 6, 1);
  clothGeo.translate(2.2, 0, 0);
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0xd9d4c4,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const cloth = new THREE.Mesh(clothGeo, clothMat);
  cloth.position.set(0.1, 9.8, 0);
  cloth.castShadow = true;
  group.add(cloth);

  return { group, cloth, clothMat, poleRing, baseY: snappedY };
}

/**
 * Reusable single-object builder for BOTH the 3D Map Editor and Custom Map loading.
 * Every built object has its local bottom near y = 0 so `snapObjectToTerrain(..., 0.4)` grounds it tightly.
 */
export function buildEditorPropMesh(
  type: EditorObjectType,
  mapCfg: MapConfig,
  textures: ProceduralTextures,
): {
  group: THREE.Group;
  colliderSize: { w: number; h: number; d: number } | null;
  disposables: Array<{ dispose: () => void }>;
} {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const structMat = flatMat(mapCfg.structureColor, 0.9, 0.04, textures.masonryBump, 0.2);
  const accentMat = flatMat(mapCfg.accentColor, 0.88, 0.04);
  const sandbagMat = flatMat(0xb6a17a, 0.94, 0.01);
  const crateMat = flatMat(0x7c5c34, 0.86, 0.04);
  const trunkMat = flatMat(mapCfg.id === 'desert-dunes' ? 0x7a5c3a : 0x543c28, 0.92, 0.01);
  const f1 = flatMat(mapCfg.foliagePrimary, 0.88, 0.01);
  const f2 = flatMat(mapCfg.foliageSecondary, 0.86, 0.01);
  disposables.push(structMat, accentMat, sandbagMat, crateMat, trunkMat, f1, f2);

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  let colliderSize: { w: number; h: number; d: number } | null = null;

  if (type.startsWith('flag-')) {
    const labelColor = 0xe6e0cf;
    add(new THREE.CylinderGeometry(1.15, 1.4, 0.8, 8), structMat, 0, 0.4, 0);
    add(new THREE.CylinderGeometry(0.12, 0.15, 10.8, 8), flatMat(0x464a4f, 0.35, 0.78), 0, 5.4, 0);
    const cMat = flatMat(labelColor, 0.8, 0.05);
    disposables.push(cMat);
    const cloth = add(new THREE.BoxGeometry(4.0, 2.2, 0.12), cMat, 2.0, 9.2, 0);
    cloth.castShadow = true;
    const ringGeo = new THREE.RingGeometry(15.2, 16.0, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xe6e0cf, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    disposables.push(ringGeo, ringMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.55;
    group.add(ring);
  } else if (type === 'hq-allies' || type === 'hq-axis') {
    const isA = type === 'hq-allies';
    const mat = flatMat(isA ? 0x4a90d9 : 0xd9534f, 0.55, 0.25);
    disposables.push(mat);
    add(new THREE.CylinderGeometry(3.8, 4.2, 0.55, 12), structMat, 0, 0.27, 0);
    add(new THREE.CylinderGeometry(0.14, 0.18, 9.5, 8), mat, 0, 4.75, 0);
    add(new THREE.BoxGeometry(3.8, 2.0, 0.18), mat, 1.9, 8.2, 0);
  } else if (type === 'tank-allies' || type === 'tank-axis') {
    const rig = buildTankModel(type === 'tank-allies' ? 'allies' : 'axis', textures);
    disposables.push(...rig.materials);
    group.add(rig.root);
  } else if (type === 'bunker') {
    add(new THREE.BoxGeometry(10.6, 0.8, 8.4), structMat, 0, 0.4, 0);
    add(new THREE.BoxGeometry(10.2, 4.0, 1.0), structMat, 0, 2.4, -3.6);
    add(new THREE.BoxGeometry(10.2, 4.0, 1.0), structMat, 0, 2.4, 3.6);
    add(new THREE.BoxGeometry(1.0, 1.8, 6.2), structMat, 4.6, 1.3, 0);
    add(new THREE.BoxGeometry(1.0, 1.1, 6.2), structMat, 4.6, 3.85, 0);
    add(new THREE.BoxGeometry(11.4, 0.85, 9.4), structMat, 0, 4.6, 0);
    colliderSize = { w: 10.6, h: 4.8, d: 8.4 };
  } else if (type === 'house') {
    add(new THREE.BoxGeometry(9.6, 5.0, 0.85), structMat, 0, 2.5, -4.0);
    add(new THREE.BoxGeometry(0.85, 4.2, 8.0), structMat, -4.35, 2.1, -0.3);
    add(new THREE.BoxGeometry(0.85, 3.4, 7.2), structMat, 4.35, 1.7, 0.1);
    add(new THREE.BoxGeometry(4.2, 2.6, 0.85), structMat, -2.4, 1.3, 3.9);
    add(new THREE.BoxGeometry(8.8, 0.3, 0.36), accentMat, 0, 4.2, -2.4, 0, 0, -0.14);
    colliderSize = { w: 9.6, h: 4.8, d: 8.4 };
  } else if (type === 'sandbag') {
    add(new THREE.BoxGeometry(6.8, 1.3, 1.3), sandbagMat, 0, 0.65, 0);
    for (let i = -2; i <= 2; i++) {
      add(new THREE.BoxGeometry(1.2, 0.36, 1.15), sandbagMat, i * 1.32, 1.38, 0);
    }
    colliderSize = { w: 6.8, h: 1.5, d: 1.3 };
  } else if (type === 'trench') {
    add(new THREE.BoxGeometry(8.2, 1.25, 1.1), accentMat, 0, 0.62, -2.2);
    add(new THREE.BoxGeometry(8.2, 1.25, 1.1), accentMat, 0, 0.62, 2.2);
    add(new THREE.BoxGeometry(8.2, 0.25, 3.4), crateMat, 0, 0.12, 0);
    add(new THREE.BoxGeometry(7.6, 0.35, 0.9), sandbagMat, 0, 1.35, -2.2);
    colliderSize = { w: 8.2, h: 1.3, d: 1.0 };
  } else if (type === 'crate') {
    add(new THREE.BoxGeometry(2.0, 1.7, 2.0), crateMat, 0, 0.85, 0);
    add(new THREE.BoxGeometry(1.4, 1.2, 1.4), crateMat, 1.4, 0.6, 0.6);
    colliderSize = { w: 2.8, h: 1.7, d: 2.4 };
  } else {
    // Tree (matches map theme: palm vs pine vs autumn rounded tree)
    if (mapCfg.id === 'desert-dunes' || mapCfg.id === 'jungle-ridge') {
      add(new THREE.CylinderGeometry(0.28, 0.46, 8.2, 6), trunkMat, 0, 4.1, 0);
      add(new THREE.ConeGeometry(3.4, 2.2, 6), f1, 0, 8.1, 0);
      add(new THREE.ConeGeometry(2.4, 1.8, 5), f2, 0, 9.2, 0);
    } else if (mapCfg.id === 'autumn-woods') {
      add(new THREE.CylinderGeometry(0.35, 0.54, 4.6, 6), trunkMat, 0, 2.3, 0);
      add(new THREE.DodecahedronGeometry(3.1, 0), f1, 0, 6.2, 0);
      add(new THREE.DodecahedronGeometry(2.2, 0), f2, 0.9, 7.6, 0.4);
    } else {
      add(new THREE.CylinderGeometry(0.32, 0.52, 4.0, 6), trunkMat, 0, 2.0, 0);
      add(new THREE.ConeGeometry(3.2, 5.2, 7), f1, 0, 5.0, 0);
      add(new THREE.ConeGeometry(2.4, 4.6, 7), f2, 0, 7.6, 0);
      add(new THREE.ConeGeometry(1.5, 3.8, 6), mapCfg.id === 'snow-front' ? flatMat(0xe5edf2, 0.92, 0) : f1, 0, 10.0, 0);
    }
    colliderSize = { w: 1.0, h: 4.0, d: 1.0 };
  }

  return { group, colliderSize, disposables };
}

/**
 * Helper to snap any structure/prop tightly to terrain with slight -0.4 sink.
 */
function snapY(mapId: MapId, x: number, z: number, sink = 0.4): number {
  return getTerrainHeight(mapId, x, z) - sink;
}

export interface WorldPropsResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Generates all grounded map structures, sandbags, crates, ruins, bunkers,
 * trenches, rail lines/boxcars, farmhouses, trees (via InstancedMesh), rocks, and frozen ice.
 */
export function buildMapEnvironment(
  mapCfg: MapConfig,
  textures: ProceduralTextures,
  rand: () => number,
): WorldPropsResult {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const structMat = flatMat(mapCfg.structureColor, 0.9, 0.04, textures.masonryBump, 0.22);
  const accentMat = flatMat(mapCfg.accentColor, 0.88, 0.04);
  const sandbagMat = flatMat(0xb6a17a, 0.94, 0.01);
  const crateMat = flatMat(0x7c5c34, 0.86, 0.04);
  const darkMetalMat = flatMat(0x3a3e42, 0.42, 0.72);
  const railSteelMat = flatMat(0x52575e, 0.34, 0.82);
  const trunkMat = flatMat(mapCfg.id === 'desert-dunes' ? 0x7a5c3a : 0x543c28, 0.92, 0.01);
  const foliageMat1 = flatMat(mapCfg.foliagePrimary, 0.88, 0.01);
  const foliageMat2 = flatMat(mapCfg.foliageSecondary, 0.86, 0.01);
  const rockMat = flatMat(mapCfg.groundSlope, 0.93, 0.02);

  disposables.push(
    structMat,
    accentMat,
    sandbagMat,
    crateMat,
    darkMetalMat,
    railSteelMat,
    trunkMat,
    foliageMat1,
    foliageMat2,
    rockMat,
  );

  const addBoxCollider = (
    cx: number,
    baseY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    tag?: string,
  ) => {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minY: baseY,
      maxY: baseY + h,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      tag,
    });
  };

  const addSolidWall = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    baseY?: number,
    tag = 'wall',
  ) => {
    const gy = baseY !== undefined ? baseY : snapY(mapCfg.id, x, z, 0.4);
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, gy + h * 0.5, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    addBoxCollider(x, gy, z, w, h, d, tag);
    return gy;
  };

  // Composite WW2 Concrete Bunker with open rear entrance, roof, embrasure slit & sandbag apron
  const buildBunker = (x: number, z: number, facingRight: boolean) => {
    const minGround = Math.min(
      getTerrainHeight(mapCfg.id, x - 5, z - 4),
      getTerrainHeight(mapCfg.id, x + 5, z - 4),
      getTerrainHeight(mapCfg.id, x - 5, z + 4),
      getTerrainHeight(mapCfg.id, x + 5, z + 4),
      getTerrainHeight(mapCfg.id, x, z),
    );
    const baseY = minGround - 0.55;
    const h = 4.5;
    const w = 10.6;
    const d = 8.4;
    const wallT = 1.1;

    addSolidWall(x, z, w + 0.6, 1.0, d + 0.6, structMat, baseY - 0.35, 'floor');
    addSolidWall(x, z - d * 0.5 + wallT * 0.5, w, h, wallT, structMat, baseY, 'bunker');
    addSolidWall(x, z + d * 0.5 - wallT * 0.5, w, h, wallT, structMat, baseY, 'bunker');
    const fx = facingRight ? x + w * 0.5 - wallT * 0.5 : x - w * 0.5 + wallT * 0.5;
    addSolidWall(fx, z, wallT, 2.0, d - wallT * 2, structMat, baseY, 'bunker');
    const lintelGeo = new THREE.BoxGeometry(wallT, 1.4, d - wallT * 2);
    disposables.push(lintelGeo);
    const lintel = new THREE.Mesh(lintelGeo, structMat);
    lintel.position.set(fx, baseY + h - 0.7, z);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    group.add(lintel);

    const roofGeo = new THREE.BoxGeometry(w + 1.2, 0.9, d + 1.2);
    disposables.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, structMat);
    roof.position.set(x, baseY + h + 0.35, z);
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    const bx = facingRight ? x - w * 0.5 + wallT * 0.5 : x + w * 0.5 - wallT * 0.5;
    addSolidWall(bx, z - 2.4, wallT, h, 2.4, structMat, baseY, 'bunker');
    addSolidWall(bx, z + 2.4, wallT, h, 2.4, structMat, baseY, 'bunker');

    const apronX = facingRight ? x + w * 0.5 + 2.1 : x - w * 0.5 - 2.1;
    addSandbagWall(apronX, z, 1.2, 1.25, 6.4);
  };

  const addSandbagWall = (x: number, z: number, w: number, h: number, d: number) => {
    const gy = snapY(mapCfg.id, x, z, 0.4);
    addSolidWall(x, z, w, h, d, sandbagMat, gy, 'sandbag');
    const capCount = Math.max(2, Math.round(Math.max(w, d) / 1.4));
    const bagGeo = new THREE.BoxGeometry(w > d ? 1.15 : w * 0.95, 0.38, d > w ? 1.15 : d * 0.95);
    disposables.push(bagGeo);
    for (let i = 0; i < capCount; i++) {
      const t = (i + 0.5) / capCount - 0.5;
      const bag = new THREE.Mesh(bagGeo, sandbagMat);
      bag.position.set(
        x + (w > d ? t * w * 0.9 : 0),
        gy + h + 0.14,
        z + (d > w ? t * d * 0.9 : 0),
      );
      bag.castShadow = true;
      bag.receiveShadow = true;
      group.add(bag);
    }
  };

  const buildRuinedHouse = (x: number, z: number, w: number, d: number, h: number, mat: THREE.Material = structMat) => {
    const minY = Math.min(
      getTerrainHeight(mapCfg.id, x - w * 0.5, z - d * 0.5),
      getTerrainHeight(mapCfg.id, x + w * 0.5, z - d * 0.5),
      getTerrainHeight(mapCfg.id, x - w * 0.5, z + d * 0.5),
      getTerrainHeight(mapCfg.id, x + w * 0.5, z + d * 0.5),
    );
    const baseY = minY - 0.48;
    const t = 0.85;
    addSolidWall(x, z - d * 0.5 + t * 0.5, w, h, t, mat, baseY, 'ruin');
    addSolidWall(x - w * 0.5 + t * 0.5, z - d * 0.12, t, h * 0.82, d * 0.68, mat, baseY, 'ruin');
    addSolidWall(x + w * 0.5 - t * 0.5, z + d * 0.12, t, h * 0.65, d * 0.68, mat, baseY, 'ruin');
    addSolidWall(x - w * 0.28, z + d * 0.5 - t * 0.5, w * 0.42, h * 0.45, t, mat, baseY, 'ruin');

    const beamGeo = new THREE.BoxGeometry(w * 0.9, 0.28, 0.34);
    disposables.push(beamGeo);
    const beam1 = new THREE.Mesh(beamGeo, accentMat);
    beam1.position.set(x - 0.2, baseY + h * 0.86, z - d * 0.3);
    beam1.rotation.z = -0.14;
    beam1.castShadow = true;
    group.add(beam1);
    const beam2 = new THREE.Mesh(beamGeo, accentMat);
    beam2.position.set(x + 0.4, baseY + h * 0.72, z - d * 0.1);
    beam2.rotation.z = 0.22;
    beam2.rotation.y = 0.12;
    beam2.castShadow = true;
    group.add(beam2);

    addSolidWall(x - w * 0.28, z - d * 0.28, 1.5, 1.4, 1.5, crateMat, baseY, 'crate');
  };

  const buildFarmhouse = (x: number, z: number) => {
    const baseY = snapY(mapCfg.id, x, z, 0.5);
    const w = 11.2;
    const d = 8.4;
    const h = 4.6;
    const roofMat = flatMat(0x5c3626, 0.9, 0.02);
    disposables.push(roofMat);
    addSolidWall(x, z - d * 0.5 + 0.45, w, h, 0.9, structMat, baseY, 'house');
    addSolidWall(x, z + d * 0.5 - 0.45, w * 0.35, h, 0.9, structMat, baseY, 'house');
    addSolidWall(x - w * 0.5 + 0.45, z, 0.9, h, d, structMat, baseY, 'house');
    addSolidWall(x + w * 0.5 - 0.45, z, 0.9, h, d, structMat, baseY, 'house');
    const roofGeo = new THREE.ConeGeometry(8.2, 3.6, 4);
    disposables.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(x, baseY + h + 1.8, z);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.05, 1, 0.78);
    roof.castShadow = true;
    group.add(roof);
  };

  const buildBoxcar = (x: number, z: number, colorHex: number, len = 13.5) => {
    const baseY = snapY(mapCfg.id, x, z, 0.4);
    const carMat = flatMat(colorHex, 0.86, 0.2);
    disposables.push(carMat);
    // Undercarriage + body
    addSolidWall(x, z, len, 0.7, 3.3, darkMetalMat, baseY, 'boxcar');
    addSolidWall(x, z, len, 3.2, 3.4, carMat, baseY + 0.7, 'boxcar');
    const roofGeo = new THREE.BoxGeometry(len + 0.25, 0.28, 3.65);
    disposables.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, darkMetalMat);
    roof.position.set(x, baseY + 4.04, z);
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);
  };

  const buildGuardhouse = (x: number, z: number) => {
    const gy = snapY(mapCfg.id, x, z, 0.45);
    const postGeo = new THREE.BoxGeometry(0.45, 5.8, 0.45);
    disposables.push(postGeo);
    for (const sx of [-2.2, 2.2]) {
      for (const sz of [-2.2, 2.2]) {
        const post = new THREE.Mesh(postGeo, accentMat);
        post.position.set(x + sx, gy + 2.9, z + sz);
        post.castShadow = true;
        group.add(post);
      }
    }
    addSolidWall(x, z - 2.3, 4.8, 1.55, 0.55, structMat, gy, 'guardhouse');
    addSolidWall(x, z + 2.3, 4.8, 1.55, 0.55, structMat, gy, 'guardhouse');
    addSolidWall(x - 2.3, z, 0.55, 1.55, 4.8, structMat, gy, 'guardhouse');
    const roofGeo = new THREE.ConeGeometry(4.4, 2.2, 4);
    disposables.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, accentMat);
    roof.position.set(x, gy + 6.7, z);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    group.add(roof);
    addSolidWall(x + 1.4, z, 1.4, 1.35, 1.4, crateMat, gy, 'crate');
  };

  // Map-specific ground surface landmarks
  if (mapCfg.id === 'snow-front') {
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xaed4ec,
      roughness: 0.14,
      metalness: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    disposables.push(iceMat);
    const iceGeo = new THREE.CircleGeometry(52, 28);
    disposables.push(iceGeo);
    const ice = new THREE.Mesh(iceGeo, iceMat);
    ice.rotation.x = -Math.PI / 2;
    ice.scale.set(1.25, 1.0, 1);
    ice.position.set(-48, -0.52, -96);
    ice.receiveShadow = true;
    group.add(ice);
  }

  if (mapCfg.id === 'rail-yard') {
    // Parallel steel rail lines running east-west with wooden sleepers
    const tieGeo = new THREE.BoxGeometry(0.42, 0.16, 3.6);
    const railGeo = new THREE.BoxGeometry(520, 0.22, 0.22);
    disposables.push(tieGeo, railGeo);
    const lineZs = [-88, -42, 0, 42, 88];
    for (const lz of lineZs) {
      const y = getTerrainHeight(mapCfg.id, 0, lz) + 0.08;
      const r1 = new THREE.Mesh(railGeo, railSteelMat);
      r1.position.set(0, y + 0.1, lz - 1.15);
      r1.receiveShadow = true;
      group.add(r1);
      const r2 = new THREE.Mesh(railGeo, railSteelMat);
      r2.position.set(0, y + 0.1, lz + 1.15);
      r2.receiveShadow = true;
      group.add(r2);
    }
    const tieCount = lineZs.length * 70;
    const ties = new THREE.InstancedMesh(tieGeo, accentMat, tieCount);
    const td = new THREE.Object3D();
    let idx = 0;
    for (const lz of lineZs) {
      for (let x = -245; x <= 245; x += 7) {
        if (idx >= tieCount) break;
        const ty = getTerrainHeight(mapCfg.id, x, lz) - 0.04;
        td.position.set(x, ty + 0.08, lz);
        td.updateMatrix();
        ties.setMatrixAt(idx++, td.matrix);
      }
    }
    ties.count = idx;
    ties.instanceMatrix.needsUpdate = true;
    ties.receiveShadow = true;
    ties.computeBoundingSphere();
    group.add(ties);
  }

  // HQ bunkers on every map
  buildBunker(mapCfg.alliedHQ.x + 18, mapCfg.alliedHQ.z - 16, true);
  buildBunker(mapCfg.axisHQ.x - 18, mapCfg.axisHQ.z + 16, false);

  // Per-map flag & landmark architecture
  for (const f of mapCfg.flags) {
    if (mapCfg.id === 'green-valley') {
      if (f.id === 'C') {
        buildRuinedHouse(f.x - 13, f.z - 12, 10, 9, 5.4);
        buildRuinedHouse(f.x + 14, f.z + 11, 9, 8.5, 4.8);
      } else if (f.id === 'A' || f.id === 'E') {
        buildBunker(f.x + (f.id === 'A' ? -13 : 13), f.z + 10, f.id === 'A');
      } else {
        addSandbagWall(f.x - 10, f.z, 1.3, 1.35, 7.2);
        addSandbagWall(f.x + 10, f.z, 1.3, 1.35, 7.2);
      }
    } else if (mapCfg.id === 'desert-dunes') {
      if (f.id === 'C') {
        const waterGeo = new THREE.CircleGeometry(10.5, 22);
        const waterMat = new THREE.MeshStandardMaterial({ color: 0x3b8ea5, roughness: 0.16, metalness: 0.12 });
        disposables.push(waterGeo, waterMat);
        const water = new THREE.Mesh(waterGeo, waterMat);
        water.rotation.x = -Math.PI / 2;
        water.position.set(f.x + 8, getTerrainHeight(mapCfg.id, f.x, f.z) - 0.15, f.z - 8);
        group.add(water);
      }
      buildRuinedHouse(f.x - 14, f.z + (f.id === 'B' ? -10 : 12), 9.5, 8.5, 4.6);
      addSandbagWall(f.x + 11, f.z, 1.4, 1.35, 7.0);
    } else if (mapCfg.id === 'snow-front') {
      if (f.id === 'C') {
        addSolidWall(f.x - 15, f.z - 12, 16, 7.5, 1.3, structMat, undefined, 'factory');
        addSolidWall(f.x + 15, f.z + 12, 16, 6.2, 1.3, structMat, undefined, 'factory');
        const stackY = snapY(mapCfg.id, f.x - 20, f.z - 14, 0.6);
        const stackGeo = new THREE.CylinderGeometry(1.4, 2.0, 22, 8);
        disposables.push(stackGeo);
        const stack = new THREE.Mesh(stackGeo, accentMat);
        stack.position.set(f.x - 20, stackY + 11, f.z - 14);
        stack.castShadow = true;
        group.add(stack);
        addBoxCollider(f.x - 20, stackY, f.z - 14, 3.6, 22, 3.6, 'smokestack');
      } else {
        buildRuinedHouse(f.x + 12, f.z - 10, 9.5, 8.5, 4.8);
      }
      addSandbagWall(f.x - 9, f.z + 8, 7.5, 1.35, 1.3);
    } else if (mapCfg.id === 'jungle-ridge') {
      buildGuardhouse(f.x + (f.id === 'C' ? 12 : -12), f.z + (f.id === 'C' ? -10 : 10));
      addSandbagWall(f.x + 10, f.z + 6, 1.3, 1.35, 6.8);
      addSandbagWall(f.x - 10, f.z - 6, 6.8, 1.35, 1.3);
    } else if (mapCfg.id === 'ruined-city') {
      // Dense bombed brick buildings & rubble barricades forming Urban CQB streets
      buildRuinedHouse(f.x - 15, f.z - 13, 13, 11, f.id === 'C' ? 8.8 : 7.2);
      buildRuinedHouse(f.x + 15, f.z + 13, 12, 10, 6.4);
      addSandbagWall(f.x - 8, f.z + 11, 7.4, 1.45, 1.5);
      addSandbagWall(f.x + 9, f.z - 10, 1.5, 1.45, 7.2);
    } else if (mapCfg.id === 'alpine-pass') {
      if (f.id === 'C' || f.id === 'A' || f.id === 'E') {
        buildBunker(f.x + (f.id === 'E' ? 13 : -13), f.z + 11, f.id !== 'E');
      } else {
        buildRuinedHouse(f.x + 11, f.z - 9, 9.5, 8.0, 4.6);
      }
      addSandbagWall(f.x + 10, f.z, 1.35, 1.35, 7.2);
      addSandbagWall(f.x - 10, f.z, 1.35, 1.35, 7.2);
    } else if (mapCfg.id === 'autumn-woods') {
      if (f.id === 'C' || f.id === 'A' || f.id === 'E') {
        buildFarmhouse(f.x + (f.id === 'A' ? -13 : 13), f.z - 11);
      } else {
        addSandbagWall(f.x - 9, f.z + 8, 6.8, 1.3, 1.3);
      }
      // Fallen log cover
      const logGeo = new THREE.CylinderGeometry(0.45, 0.52, 7.8, 7).rotateZ(Math.PI / 2);
      disposables.push(logGeo);
      const logY = snapY(mapCfg.id, f.x, f.z + 11, 0.2);
      const log = new THREE.Mesh(logGeo, trunkMat);
      log.position.set(f.x, logY + 0.45, f.z + 11);
      log.castShadow = true;
      group.add(log);
      addBoxCollider(f.x, logY, f.z + 11, 7.8, 0.95, 1.1, 'log');
    } else {
      // Industrial Rail Yard: boxcars + warehouse walls
      if (f.id === 'C') {
        buildBoxcar(f.x - 16, f.z - 42, 0x7a3b30, 15);
        buildBoxcar(f.x + 14, f.z + 42, 0x4b5c49, 15);
      } else if (f.id === 'B' || f.id === 'D') {
        buildBoxcar(f.x + 10, f.z, 0x5c6066, 14);
        buildBoxcar(f.x - 14, f.z, 0x785c3f, 12);
      } else {
        buildRuinedHouse(f.x + (f.id === 'A' ? -14 : 14), f.z - 12, 14, 10, 7.4);
      }
      addSandbagWall(f.x + 8, f.z + 8, 6.8, 1.35, 1.3);
    }

    addSolidWall(f.x + 5.5, f.z - 5.2, 1.6, 1.45, 1.6, crateMat, undefined, 'crate');
    addSolidWall(f.x + 7.2, f.z - 4.4, 1.4, 1.15, 1.4, crateMat, undefined, 'crate');
  }

  // Extra scattered tactical cover walls & map-specific street props
  const extraCount = mapCfg.id === 'ruined-city' ? 32 : mapCfg.id === 'rail-yard' ? 14 : 22;
  for (let i = 0; i < extraCount; i++) {
    const x = (rand() - 0.5) * 420;
    const z = (rand() - 0.5) * 340;
    if (Math.hypot(x - mapCfg.alliedHQ.x, z - mapCfg.alliedHQ.z) < 34) continue;
    if (Math.hypot(x - mapCfg.axisHQ.x, z - mapCfg.axisHQ.z) < 34) continue;
    if (mapCfg.flags.some((f) => Math.hypot(x - f.x, z - f.z) < 22)) continue;
    const curve = Math.sin(x * 0.011) * 18;
    if (Math.abs(z - curve) < 16) continue;

    if (mapCfg.id === 'ruined-city' && i % 3 === 0) {
      buildRuinedHouse(x, z, 9 + rand() * 5, 8 + rand() * 4, 5 + rand() * 3.5);
    } else if (mapCfg.id === 'rail-yard' && i % 2 === 0) {
      buildBoxcar(x, z > 0 ? 42 : -42, i % 4 === 0 ? 0x733a30 : 0x565b62, 13);
    } else if (rand() < 0.55) {
      const alongX = rand() < 0.5;
      addSandbagWall(x, z, alongX ? 6.4 : 1.3, 1.32, alongX ? 1.3 : 6.4);
    } else {
      addSolidWall(x, z, 2.0, 1.7, 2.0, crateMat, undefined, 'crate');
    }
  }

  // Instanced foliage — ALWAYS use white base material when calling setColorAt!
  const isPalmMap = mapCfg.id === 'desert-dunes' || mapCfg.id === 'jungle-ridge';
  const isAutumnMap = mapCfg.id === 'autumn-woods';
  const treeCount =
    mapCfg.id === 'desert-dunes'
      ? 55
      : mapCfg.id === 'ruined-city'
        ? 26
        : mapCfg.id === 'rail-yard'
          ? 28
          : mapCfg.id === 'jungle-ridge'
            ? 185
            : mapCfg.id === 'autumn-woods'
              ? 175
              : mapCfg.id === 'snow-front'
                ? 125
                : mapCfg.id === 'alpine-pass'
                  ? 145
                  : 155;

  const treePositions: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
  let attempts = 0;
  while (treePositions.length < treeCount && attempts < treeCount * 8) {
    attempts++;
    const x = (rand() - 0.5) * 560;
    const z = (rand() - 0.5) * 560;

    if (mapCfg.id === 'desert-dunes') {
      const nearCenter = Math.hypot(x, z) < 58;
      if (!nearCenter && rand() < 0.72) continue;
    }
    if (mapCfg.id === 'snow-front' && Math.hypot((x + 48) / 68, (z + 96) / 52) < 0.95) continue;
    if (mapCfg.id === 'rail-yard' && Math.abs(z) < 120) continue;

    if (Math.hypot(x - mapCfg.alliedHQ.x, z - mapCfg.alliedHQ.z) < 30) continue;
    if (Math.hypot(x - mapCfg.axisHQ.x, z - mapCfg.axisHQ.z) < 30) continue;
    if (mapCfg.flags.some((f) => Math.hypot(x - f.x, z - f.z) < 19)) continue;
    const curve = Math.sin(x * 0.011) * 18;
    if (Math.abs(z - curve) < 18) continue;

    // Sample lowest nearby point so tree trunks on steep slopes never float
    const y =
      Math.min(
        getTerrainHeight(mapCfg.id, x, z),
        getTerrainHeight(mapCfg.id, x - 0.6, z - 0.6),
        getTerrainHeight(mapCfg.id, x + 0.6, z + 0.6),
      ) - 0.45;
    const s = 0.85 + rand() * 0.65;
    treePositions.push({ x, y, z, s, rot: rand() * Math.PI * 2 });
  }

  if (treePositions.length > 0) {
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    if (isPalmMap) {
      const trunkGeo = new THREE.CylinderGeometry(0.28, 0.46, 8.2, 6);
      trunkGeo.translate(0, 4.1, 0);
      const frondGeo = new THREE.ConeGeometry(3.4, 2.2, 6);
      frondGeo.translate(0, 8.1, 0);
      const topFrondGeo = new THREE.ConeGeometry(2.4, 1.8, 5);
      topFrondGeo.translate(0, 9.2, 0);
      disposables.push(trunkGeo, frondGeo, topFrondGeo);

      const frondsMatInst = flatMat(0xffffff, 0.86, 0.01);
      disposables.push(frondsMatInst);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
      const fronds = new THREE.InstancedMesh(frondGeo, frondsMatInst, treePositions.length);
      const tops = new THREE.InstancedMesh(topFrondGeo, foliageMat2, treePositions.length);
      trunks.castShadow = true;
      fronds.castShadow = true;
      trunks.receiveShadow = true;
      fronds.receiveShadow = true;

      treePositions.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set((rand() - 0.5) * 0.14, p.rot, (rand() - 0.5) * 0.14);
        dummy.scale.set(p.s, p.s * (0.9 + rand() * 0.25), p.s);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        fronds.setMatrixAt(i, dummy.matrix);
        tops.setMatrixAt(i, dummy.matrix);
        tint.setHex(mapCfg.foliagePrimary).offsetHSL(0, 0, (rand() - 0.5) * 0.08);
        fronds.setColorAt(i, tint);
      });
      trunks.instanceMatrix.needsUpdate = true;
      fronds.instanceMatrix.needsUpdate = true;
      tops.instanceMatrix.needsUpdate = true;
      if (fronds.instanceColor) fronds.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      fronds.computeBoundingSphere();
      tops.computeBoundingSphere();
      group.add(trunks, fronds, tops);
    } else if (isAutumnMap) {
      // Broad rounded golden-orange Ardennes autumn trees
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.54, 4.8, 6);
      trunkGeo.translate(0, 2.4, 0);
      const crownGeo = new THREE.DodecahedronGeometry(3.2, 0);
      crownGeo.translate(0, 6.2, 0);
      const crownTopGeo = new THREE.DodecahedronGeometry(2.2, 0);
      crownTopGeo.translate(0.7, 7.6, 0.3);
      disposables.push(trunkGeo, crownGeo, crownTopGeo);

      const cMatInst = flatMat(0xffffff, 0.86, 0.01);
      disposables.push(cMatInst);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
      const c1 = new THREE.InstancedMesh(crownGeo, cMatInst, treePositions.length);
      const c2 = new THREE.InstancedMesh(crownTopGeo, foliageMat2, treePositions.length);
      trunks.castShadow = true;
      c1.castShadow = true;
      c1.receiveShadow = true;

      const palette = [0xc25427, 0xd47b26, 0xd9a12b, 0xa84323, 0xb86d2a];
      treePositions.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.set(p.s, p.s * (0.85 + rand() * 0.3), p.s);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        c1.setMatrixAt(i, dummy.matrix);
        c2.setMatrixAt(i, dummy.matrix);
        tint.setHex(palette[Math.floor(rand() * palette.length)]).offsetHSL(0, 0, (rand() - 0.5) * 0.05);
        c1.setColorAt(i, tint);
      });
      trunks.instanceMatrix.needsUpdate = true;
      c1.instanceMatrix.needsUpdate = true;
      c2.instanceMatrix.needsUpdate = true;
      if (c1.instanceColor) c1.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      c1.computeBoundingSphere();
      c2.computeBoundingSphere();
      group.add(trunks, c1, c2);
    } else {
      // Composite 3-tier low-poly pine tree (trunk + lower + mid + top cone)
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 4.0, 6);
      trunkGeo.translate(0, 2.0, 0);
      const c1Geo = new THREE.ConeGeometry(3.2, 5.2, 7);
      c1Geo.translate(0, 5.0, 0);
      const c2Geo = new THREE.ConeGeometry(2.4, 4.6, 7);
      c2Geo.translate(0, 7.6, 0);
      const c3Geo = new THREE.ConeGeometry(1.5, 3.8, 6);
      c3Geo.translate(0, 10.0, 0);
      disposables.push(trunkGeo, c1Geo, c2Geo, c3Geo);

      const c1MatInst = flatMat(0xffffff, 0.86, 0.01);
      disposables.push(c1MatInst);
      const topMat = mapCfg.id === 'snow-front' || mapCfg.id === 'alpine-pass'
        ? flatMat(0xe5edf2, 0.92, 0.0)
        : foliageMat1;
      if (mapCfg.id === 'snow-front' || mapCfg.id === 'alpine-pass') disposables.push(topMat);

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
      const c1 = new THREE.InstancedMesh(c1Geo, c1MatInst, treePositions.length);
      const c2 = new THREE.InstancedMesh(c2Geo, foliageMat2, treePositions.length);
      const c3 = new THREE.InstancedMesh(c3Geo, topMat, treePositions.length);
      trunks.castShadow = true;
      c1.castShadow = true;
      c2.castShadow = true;
      c1.receiveShadow = true;
      c2.receiveShadow = true;
      c3.receiveShadow = true;

      treePositions.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.set(p.s, p.s * (0.9 + rand() * 0.25), p.s);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        c1.setMatrixAt(i, dummy.matrix);
        c2.setMatrixAt(i, dummy.matrix);
        c3.setMatrixAt(i, dummy.matrix);
        tint.setHex(mapCfg.foliagePrimary).offsetHSL(0, 0, (rand() - 0.5) * 0.06);
        c1.setColorAt(i, tint);
      });
      trunks.instanceMatrix.needsUpdate = true;
      c1.instanceMatrix.needsUpdate = true;
      c2.instanceMatrix.needsUpdate = true;
      c3.instanceMatrix.needsUpdate = true;
      if (c1.instanceColor) c1.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      c1.computeBoundingSphere();
      c2.computeBoundingSphere();
      c3.computeBoundingSphere();
      group.add(trunks, c1, c2, c3);
    }

    for (const p of treePositions) {
      if (Math.abs(p.x) < 260 && Math.abs(p.z) < 260) {
        addBoxCollider(p.x, p.y, p.z, 0.85 * p.s, 4.0 * p.s, 0.85 * p.s, 'tree');
      }
    }
  }

  // Instanced rocks & rubble grounded cleanly on slopes
  const rockCount =
    mapCfg.id === 'desert-dunes' || mapCfg.id === 'alpine-pass'
      ? 95
      : mapCfg.id === 'ruined-city'
        ? 75
        : 65;
  const rockGeo = new THREE.DodecahedronGeometry(1.8, 0);
  const rockMatInst = flatMat(0xffffff, 0.92, 0.02);
  disposables.push(rockGeo, rockMatInst);
  const rocks = new THREE.InstancedMesh(rockGeo, rockMatInst, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const rColor = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < rockCount * 4 && placed < rockCount; i++) {
    const x = (rand() - 0.5) * 560;
    const z = (rand() - 0.5) * 560;
    if (Math.hypot(x - mapCfg.alliedHQ.x, z - mapCfg.alliedHQ.z) < 32) continue;
    if (Math.hypot(x - mapCfg.axisHQ.x, z - mapCfg.axisHQ.z) < 32) continue;
    if (mapCfg.flags.some((f) => Math.hypot(x - f.x, z - f.z) < 20)) continue;
    const curve = Math.sin(x * 0.011) * 18;
    if (Math.abs(z - curve) < 17) continue;

    const sx = 0.8 + rand() * 1.45;
    const sy = 0.55 + rand() * 1.05;
    const sz = 0.8 + rand() * 1.45;
    const y = getTerrainHeight(mapCfg.id, x, z) - 0.4 + sy * 0.6;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(placed, dummy.matrix);
    rColor.setHex(mapCfg.groundSlope).offsetHSL(0, 0, (rand() - 0.5) * 0.08);
    rocks.setColorAt(placed, rColor);

    if (sx > 1.2 && Math.abs(x) < 250 && Math.abs(z) < 250) {
      addBoxCollider(x, y - sy * 1.2, z, sx * 2.3, sy * 2.4, sz * 2.3, 'rock');
    }
    placed++;
  }
  rocks.count = placed;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();
  group.add(rocks);

  return { group, colliders, disposables };
}

export interface AircraftRig {
  root: THREE.Group;
  prop: THREE.Group;
  propBlur: THREE.Mesh;
  leftTip: THREE.Object3D;
  rightTip: THREE.Object3D;
  muzzleLeft: THREE.Object3D;
  muzzleRight: THREE.Object3D;
  bellyDrop: THREE.Object3D;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Composite low-poly WW2 aircraft facing -Z (matches camera/world yaw convention).
 */
export function buildAircraftModel(type: AircraftId, team: Team): AircraftRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const isAllies = team === 'allies';
  const hullColor = isAllies
    ? type === 'attacker' ? 0x4f6142 : type === 'bomber' ? 0x46584a : 0x526341
    : type === 'attacker' ? 0x4c5258 : type === 'bomber' ? 0x3e4449 : 0x555c62;
  const bellyColor = isAllies ? 0x9aa99e : 0x8e99a0;
  const accentColor = isAllies ? 0x3b7dd4 : 0xc43c32;
  const stripeColor = isAllies ? 0xf0e9d2 : 0xe3b83d;

  const hullMat = flatMat(hullColor, 0.72, 0.14);
  const bellyMat = flatMat(bellyColor, 0.78, 0.08);
  const accentMat = flatMat(accentColor, 0.65, 0.1);
  const stripeMat = flatMat(stripeColor, 0.6, 0.05);
  const darkMetal = flatMat(0x282b2e, 0.45, 0.55);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x8ac0d8,
    roughness: 0.18,
    metalness: 0.35,
    transparent: true,
    opacity: 0.72,
    flatShading: true,
  });
  const blurMat = new THREE.MeshBasicMaterial({
    color: 0xd8d6ce,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(hullMat, bellyMat, accentMat, stripeMat, darkMetal, canopyMat, blurMat);

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // Fuselage proportions differ visibly between Fighter, Heavy Attacker, and Dive Bomber
  const fuseLen = type === 'bomber' ? 9.6 : type === 'attacker' ? 8.8 : 8.2;
  const fuseW = type === 'attacker' ? 1.65 : type === 'bomber' ? 1.38 : 1.18;
  const fuseH = type === 'attacker' ? 1.55 : type === 'bomber' ? 1.32 : 1.15;
  const wingspan = type === 'bomber' ? 13.6 : type === 'attacker' ? 11.8 : 10.6;
  const wingChord = type === 'bomber' ? 2.15 : type === 'attacker' ? 2.25 : 1.95;

  // Main fuselage
  const fuse = new THREE.Mesh(track(new THREE.BoxGeometry(fuseW, fuseH, fuseLen * 0.62)), hullMat);
  fuse.position.set(0, 0, -0.2);
  fuse.castShadow = true;
  root.add(fuse);

  // Tapered tail cone (+Z rear)
  const tailGeo = track(new THREE.CylinderGeometry(fuseW * 0.24, fuseW * 0.56, fuseLen * 0.48, 6));
  tailGeo.rotateX(Math.PI / 2);
  const tailCone = new THREE.Mesh(tailGeo, hullMat);
  tailCone.position.set(0, 0.08, fuseLen * 0.46);
  tailCone.castShadow = true;
  root.add(tailCone);

  // Distinct nose / engine cowling (-Z front)
  const noseLen = type === 'attacker' ? 2.0 : 2.35;
  const noseGeo = type === 'attacker'
    ? track(new THREE.CylinderGeometry(fuseW * 0.48, fuseW * 0.54, noseLen, 10))
    : track(new THREE.CylinderGeometry(fuseW * 0.26, fuseW * 0.52, noseLen, 8));
  noseGeo.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, type === 'attacker' ? accentMat : hullMat);
  nose.position.set(0, -0.02, -fuseLen * 0.4);
  nose.castShadow = true;
  root.add(nose);

  // Spinner nose cone stripe
  const spinnerGeo = track(new THREE.ConeGeometry(fuseW * 0.28, 0.9, 8));
  spinnerGeo.rotateX(-Math.PI / 2);
  const spinner = new THREE.Mesh(spinnerGeo, stripeMat);
  spinner.position.set(0, -0.02, -fuseLen * 0.54);
  root.add(spinner);

  // Spinning propeller blades + translucent blur disk
  const prop = new THREE.Group();
  prop.position.set(0, -0.02, -fuseLen * 0.51);
  const bladeCount = type === 'attacker' ? 4 : 3;
  const bladeGeo = track(new THREE.BoxGeometry(0.18, 2.75, 0.06));
  for (let i = 0; i < bladeCount; i++) {
    const blade = new THREE.Mesh(bladeGeo, darkMetal);
    blade.rotation.z = (i * Math.PI * 2) / bladeCount;
    prop.add(blade);
  }
  root.add(prop);

  const propBlur = new THREE.Mesh(track(new THREE.CircleGeometry(1.42, 16)), blurMat);
  propBlur.position.set(0, -0.02, -fuseLen * 0.51);
  root.add(propBlur);

  // Belly radiator / underside plate
  const belly = new THREE.Mesh(track(new THREE.BoxGeometry(fuseW * 0.85, 0.26, fuseLen * 0.52)), bellyMat);
  belly.position.set(0, -fuseH * 0.5, -0.2);
  root.add(belly);

  // Wings (gull-winged cranked silhouette on Axis Stuka bomber!)
  if (type === 'bomber' && !isAllies) {
    for (const side of [-1, 1]) {
      const inner = new THREE.Mesh(track(new THREE.BoxGeometry(wingspan * 0.22, 0.24, wingChord)), hullMat);
      inner.position.set(side * (wingspan * 0.14), -0.45, -0.65);
      inner.rotation.z = -side * 0.22;
      root.add(inner);
      const outer = new THREE.Mesh(track(new THREE.BoxGeometry(wingspan * 0.3, 0.2, wingChord * 0.84)), hullMat);
      outer.position.set(side * (wingspan * 0.37), -0.4, -0.55);
      outer.rotation.z = side * 0.1;
      root.add(outer);
    }
  } else {
    const wing = new THREE.Mesh(track(new THREE.BoxGeometry(wingspan, 0.24, wingChord)), hullMat);
    wing.position.set(0, -0.22, -0.75);
    wing.castShadow = true;
    root.add(wing);
  }

  // Team insignia wing bands
  for (const side of [-1, 1]) {
    const band = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.28, wingChord * 0.72)), accentMat);
    band.position.set(side * (wingspan * 0.34), -0.2, -0.75);
    root.add(band);
    const tipBand = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.27, wingChord * 0.62)), stripeMat);
    tipBand.position.set(side * (wingspan * 0.46), -0.2, -0.75);
    root.add(tipBand);
  }

  // Wing guns / cannon barrels + rockets
  const gunOffsetX = type === 'attacker' ? 2.85 : 2.35;
  for (const side of [-1, 1]) {
    const gun = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 6)), darkMetal);
    gun.rotation.x = Math.PI / 2;
    gun.position.set(side * gunOffsetX, -0.24, -1.75);
    root.add(gun);
    if (type === 'attacker') {
      const gun2 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.08, 1.25, 6)), darkMetal);
      gun2.rotation.x = Math.PI / 2;
      gun2.position.set(side * (gunOffsetX + 0.8), -0.24, -1.7);
      root.add(gun2);
      const pod = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.28, 1.5)), darkMetal);
      pod.position.set(side * 3.3, -0.52, -0.7);
      root.add(pod);
    }
  }

  // Fixed spatted landing gear for Dive Bomber silhouette
  if (type === 'bomber') {
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 1.15, 0.42)), darkMetal);
      strut.position.set(side * 1.9, -1.0, -1.2);
      root.add(strut);
      const spat = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.52, 1.15)), hullMat);
      spat.position.set(side * 1.9, -1.5, -1.25);
      root.add(spat);
    }
    const bomb = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 2.0, 8)), darkMetal);
    bomb.rotation.x = Math.PI / 2;
    bomb.position.set(0, -1.12, -0.35);
    root.add(bomb);
  }

  // Canopy (longer tandem glasshouse on bomber)
  const canopyLen = type === 'bomber' ? 3.55 : type === 'attacker' ? 2.4 : 2.15;
  const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(fuseW * 0.72, 0.78, canopyLen)), canopyMat);
  canopy.position.set(0, fuseH * 0.55 + 0.14, type === 'bomber' ? 0.35 : 0.05);
  root.add(canopy);

  // Horizontal & vertical tail stabilizers
  const hStab = new THREE.Mesh(track(new THREE.BoxGeometry(wingspan * 0.36, 0.18, 1.28)), hullMat);
  hStab.position.set(0, 0.22, fuseLen * 0.58);
  root.add(hStab);

  const vFin = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, type === 'bomber' ? 2.1 : 1.75, 1.45)), hullMat);
  vFin.position.set(0, 1.05, fuseLen * 0.58);
  root.add(vFin);
  const finStripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.55, 1.2)), accentMat);
  finStripe.position.set(0, 1.15, fuseLen * 0.62);
  root.add(finStripe);

  // Helper markers for contrails, wing MGs, and bombs
  const leftTip = new THREE.Object3D();
  leftTip.position.set(-wingspan * 0.5, -0.2, -0.2);
  const rightTip = new THREE.Object3D();
  rightTip.position.set(wingspan * 0.5, -0.2, -0.2);
  const muzzleLeft = new THREE.Object3D();
  muzzleLeft.position.set(-gunOffsetX, -0.24, -2.5);
  const muzzleRight = new THREE.Object3D();
  muzzleRight.position.set(gunOffsetX, -0.24, -2.5);
  const bellyDrop = new THREE.Object3D();
  bellyDrop.position.set(0, -1.2, -0.4);
  root.add(leftTip, rightTip, muzzleLeft, muzzleRight, bellyDrop);

  return { root, prop, propBlur, leftTip, rightTip, muzzleLeft, muzzleRight, bellyDrop, disposables };
}

export interface FlakRig {
  root: THREE.Group;
  turret: THREE.Group;
  barrels: THREE.Group;
  muzzle: THREE.Object3D;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Grounded AA Flak gun emplacement for Air Strike mode.
 */
export function buildFlakTurretModel(team: Team, textures: ProceduralTextures): FlakRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const concreteMat = flatMat(0x7c7a72, 0.96, 0.03, textures.masonryBump, 0.22);
  const steelMat = flatMat(team === 'allies' ? 0x4b5642 : 0x45494e, 0.55, 0.45);
  const barrelMat = flatMat(0x272a2e, 0.4, 0.65);
  const sandMat = flatMat(0xa8926d, 0.96, 0.02, textures.terrainBump, 0.25);
  disposables.push(concreteMat, steelMat, barrelMat, sandMat);

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // Sandbagged circular pit base
  const pit = new THREE.Mesh(track(new THREE.CylinderGeometry(4.4, 4.9, 1.35, 10)), sandMat);
  pit.position.y = 0.65;
  root.add(pit);
  const pad = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.3, 0.4, 8)), concreteMat);
  pad.position.y = 1.25;
  root.add(pad);

  // Rotating turret mount
  const turret = new THREE.Group();
  turret.position.y = 1.45;
  const ped = new THREE.Mesh(track(new THREE.CylinderGeometry(1.1, 1.35, 1.4, 8)), steelMat);
  ped.position.y = 0.7;
  turret.add(ped);
  const shield = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 1.8, 0.22)), steelMat);
  shield.position.set(0, 1.55, -0.8);
  turret.add(shield);

  // Twin elevated flak barrels
  const barrels = new THREE.Group();
  barrels.position.set(0, 1.65, 0);
  for (const ox of [-0.42, 0.42]) {
    const b = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.17, 4.8, 6)), barrelMat);
    b.rotation.x = Math.PI / 2;
    b.position.set(ox, 0, -2.2);
    barrels.add(b);
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -4.7);
  barrels.add(muzzle);

  turret.add(barrels);
  root.add(turret);

  return { root, turret, barrels, muzzle, disposables };
}

