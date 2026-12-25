import { ColliderBox, MapId, MAPS, PLAYABLE_HALF, WORLD_HALF } from './types';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes a gentle flattening factor around key landmarks (HQs and Flags A-E)
 * so bunkers, village buildings, and tank spawn lanes sit on reliable footing.
 */
function landmarkFlatFactor(mapId: MapId, x: number, z: number): number {
  const cfg = MAPS[mapId];
  let factor = 1.0;

  const hqRadius = 38;
  const dA = Math.hypot(x - cfg.alliedHQ.x, z - cfg.alliedHQ.z);
  const dX = Math.hypot(x - cfg.axisHQ.x, z - cfg.axisHQ.z);
  factor = Math.min(factor, smoothstep(hqRadius * 0.45, hqRadius, dA));
  factor = Math.min(factor, smoothstep(hqRadius * 0.45, hqRadius, dX));

  for (const f of cfg.flags) {
    const df = Math.hypot(x - f.x, z - f.z);
    factor = Math.min(factor, smoothstep(14, 30, df));
  }

  return factor;
}

/**
 * Gentle depression/smoothing along the main east-west combat lane
 * so tanks and infantry move cleanly between HQs and central objectives.
 */
function mainRoadFactor(x: number, z: number): number {
  const curve = Math.sin(x * 0.011) * 18;
  const dist = Math.abs(z - curve);
  return smoothstep(10, 26, dist);
}

/**
 * Single mathematical height function used by EVERYTHING:
 * terrain mesh, bunkers, buildings, trees, rocks, sandbags, flags, tanks, bots, and player.
 */
export function getTerrainHeight(mapId: MapId, x: number, z: number): number {
  let h = 0;

  if (mapId === 'green-valley') {
    // Rolling Normandy hills with shallow central valley and subtle trench lines
    h =
      Math.sin(x * 0.014) * Math.cos(z * 0.012) * 7.5 +
      Math.sin(x * 0.028 + 1.2) * Math.sin(z * 0.025 + 0.6) * 3.4 +
      Math.cos((x + z) * 0.0085) * 4.2 +
      Math.sin(x * 0.065) * Math.cos(z * 0.055) * 0.9;
    const flat = landmarkFlatFactor(mapId, x, z);
    const road = mainRoadFactor(x, z);
    h = h * (0.28 + 0.72 * flat) * (0.55 + 0.45 * road);

    // Subtle dugout trenches near north/south flanks
    const t1 = Math.exp(-Math.pow((z - 62) / 5.5, 2)) * Math.exp(-Math.pow((x + 30) / 58, 2));
    const t2 = Math.exp(-Math.pow((z + 62) / 5.5, 2)) * Math.exp(-Math.pow((x - 30) / 58, 2));
    h -= (t1 + t2) * 1.9;
  } else if (mapId === 'desert-dunes') {
    // Sweeping North African sand dunes + twin rocky outer ridges
    const warp = Math.sin(z * 0.012) * 32;
    const duneA = Math.sin((x + warp) * 0.022) * 5.8;
    const duneB = Math.abs(Math.sin((z * 0.017 - x * 0.009) + 0.7)) * 6.5 - 3.2;
    const ripple = Math.sin(x * 0.055 + z * 0.04) * 1.1;
    const northRidge = smoothstep(115, 210, -z) * 16;
    const southRidge = smoothstep(125, 220, z) * 14;
    h = duneA + duneB + ripple + northRidge + southRidge;

    const flat = landmarkFlatFactor(mapId, x, z);
    const road = mainRoadFactor(x, z);
    h *= (0.22 + 0.78 * flat) * (0.45 + 0.55 * road);

    // Shallow oasis basin at center
    const oasis = Math.exp(-(x * x + z * z) / (36 * 36));
    h = h * (1 - oasis * 0.85) - oasis * 0.8;
  } else if (mapId === 'snow-front') {
    // Rolling winter hills with a completely flat frozen ice patch on the north-west basin
    h =
      Math.sin(x * 0.015 + 0.5) * Math.cos(z * 0.014 - 0.3) * 8.2 +
      Math.cos(x * 0.031 - z * 0.024) * 3.2 +
      Math.sin(z * 0.05) * 0.85;

    const flat = landmarkFlatFactor(mapId, x, z);
    const road = mainRoadFactor(x, z);
    h *= (0.25 + 0.75 * flat) * (0.5 + 0.5 * road);

    // Flat frozen lake centered around (-50, -96)
    const iceDist = Math.hypot((x + 48) / 68, (z + 96) / 54);
    const iceBlend = smoothstep(0.65, 1.15, iceDist);
    h = -0.6 * (1 - iceBlend) + h * iceBlend;
  } else if (mapId === 'jungle-ridge') {
    // Jungle Ridge: dramatic stepped tropical hills, elevated watchtower center & dirt trenches
    const ridge = Math.cos(z * 0.015) * 6.0 + Math.sin(x * 0.013 + 0.4) * 6.5;
    const hill = Math.exp(-(x * x + z * z) / (56 * 56)) * 8.5;
    const micro = Math.sin(x * 0.048) * Math.sin(z * 0.048) * 1.8;
    h = ridge + hill + micro;

    const flat = landmarkFlatFactor(mapId, x, z);
    const centerKeep = Math.exp(-(x * x + z * z) / (28 * 28));
    h = h * (0.3 + 0.7 * flat) + centerKeep * 6.0;

    const tr =
      Math.exp(-Math.pow((x + 70) / 5.5, 2)) * Math.exp(-Math.pow((z - 15) / 52, 2)) +
      Math.exp(-Math.pow((x - 70) / 5.5, 2)) * Math.exp(-Math.pow((z + 15) / 52, 2));
    h -= tr * 1.7;
  } else if (mapId === 'ruined-city') {
    // Urban CQB: mostly flat cobblestone grid with subtle crater dips & rubble mounds
    const crater1 = Math.exp(-((x + 65) * (x + 65) + (z - 28) * (z - 28)) / (18 * 18)) * 1.4;
    const crater2 = Math.exp(-((x - 72) * (x - 72) + (z + 34) * (z + 34)) / (20 * 20)) * 1.6;
    const gentle = Math.sin(x * 0.016) * Math.cos(z * 0.018) * 0.85;
    h = gentle - crater1 - crater2;
    h *= 0.2 + 0.8 * landmarkFlatFactor(mapId, x, z);
  } else if (mapId === 'alpine-pass') {
    // Steep mountain walls flanking a winding central valley trench
    const valleyCenter = Math.sin(x * 0.012) * 26;
    const distFromValley = Math.abs(z - valleyCenter);
    const cliff = smoothstep(34, 155, distFromValley) * 28;
    const crags = Math.abs(Math.sin(x * 0.032 + z * 0.025)) * 4.8 * smoothstep(28, 95, distFromValley);
    const rolling = Math.sin(x * 0.018) * 2.4;
    h = cliff + crags + rolling;
    const flat = landmarkFlatFactor(mapId, x, z);
    h = h * (0.28 + 0.72 * flat);
  } else if (mapId === 'autumn-woods') {
    // Rolling golden Ardennes forest hills & gentle creek dip
    h =
      Math.sin(x * 0.015 - 0.3) * Math.cos(z * 0.013 + 0.4) * 6.8 +
      Math.cos(x * 0.027 + z * 0.021) * 2.8 +
      Math.sin(x * 0.06) * 0.7;
    const creek = Math.exp(-Math.pow((x + 125 - Math.sin(z * 0.02) * 18) / 14, 2)) * 2.1;
    h = h * (0.28 + 0.72 * landmarkFlatFactor(mapId, x, z)) - creek;
  } else {
    // Industrial Rail Yard: flat concrete yard with very subtle embankment ramps at north/south
    const northBank = smoothstep(140, 230, -z) * 5.2;
    const southBank = smoothstep(140, 230, z) * 4.8;
    h = northBank + southBank;
  }

  // Natural outer mountain/ridge perimeter beyond the 600x600 playable battlefield
  // so outdoor maps never end at an artificial rectangular wall in a void.
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  if (edgeDist > PLAYABLE_HALF) {
    const t = smoothstep(PLAYABLE_HALF, WORLD_HALF + 80, edgeDist);
    const ridgeNoise =
      1 + 0.25 * Math.sin(x * 0.045) * Math.cos(z * 0.045) + 0.15 * Math.cos((x - z) * 0.03);
    h += t * t * 34 * ridgeNoise;
  }

  return h;
}

export function getTerrainSlope(mapId: MapId, x: number, z: number): number {
  const e = 1.5;
  const hx1 = getTerrainHeight(mapId, x + e, z);
  const hx0 = getTerrainHeight(mapId, x - e, z);
  const hz1 = getTerrainHeight(mapId, x, z + e);
  const hz0 = getTerrainHeight(mapId, x, z - e);
  const dx = (hx1 - hx0) / (2 * e);
  const dz = (hz1 - hz0) / (2 * e);
  return Math.hypot(dx, dz);
}

export function getTerrainNormal(
  mapId: MapId,
  x: number,
  z: number,
): { nx: number; ny: number; nz: number } {
  const e = 1.5;
  const dx = (getTerrainHeight(mapId, x + e, z) - getTerrainHeight(mapId, x - e, z)) / (2 * e);
  const dz = (getTerrainHeight(mapId, x, z + e) - getTerrainHeight(mapId, x, z - e)) / (2 * e);
  const len = Math.hypot(-dx, 1, -dz) || 1;
  return { nx: -dx / len, ny: 1 / len, nz: -dz / len };
}

export function isOnFrozenIce(mapId: MapId, x: number, z: number): boolean {
  if (mapId !== 'snow-front') return false;
  return Math.hypot((x + 48) / 62, (z + 96) / 48) < 0.85;
}

export function isOnRoad(x: number, z: number): boolean {
  const curve = Math.sin(x * 0.011) * 18;
  return Math.abs(z - curve) < 12 && Math.abs(x) < 250;
}

/**
 * Horizontal circle-vs-AABB push-out collision solver.
 * Respects vertical overlap so jumping cleanly onto a crate or low wall works
 * while blocking walking through solid bunkers, buildings, walls, and tank wrecks.
 */
export function resolveHorizontalCollisions(
  x: number,
  feetY: number,
  z: number,
  radius: number,
  height: number,
  colliders: ColliderBox[],
): { x: number; z: number; hit: boolean } {
  let outX = clamp(x, -PLAYABLE_HALF + radius, PLAYABLE_HALF - radius);
  let outZ = clamp(z, -PLAYABLE_HALF + radius, PLAYABLE_HALF - radius);
  let hit = outX !== x || outZ !== z;

  const topY = feetY + height;
  const stepTolerance = 0.72;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      // Vertical overlap check: ignore if clearly above or below the box
      if (topY <= b.minY + 0.05 || feetY >= b.maxY - stepTolerance) {
        continue;
      }

      const closestX = clamp(outX, b.minX, b.maxX);
      const closestZ = clamp(outZ, b.minZ, b.maxZ);
      const dx = outX - closestX;
      const dz = outZ - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        hit = true;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          outX += (dx / dist) * push;
          outZ += (dz / dist) * push;
        } else {
          // Center is inside the box; push out along shallowest axis
          const penLeft = outX - b.minX;
          const penRight = b.maxX - outX;
          const penBack = outZ - b.minZ;
          const penFront = b.maxZ - outZ;
          const minPen = Math.min(penLeft, penRight, penBack, penFront);
          if (minPen === penLeft) outX = b.minX - radius;
          else if (minPen === penRight) outX = b.maxX + radius;
          else if (minPen === penBack) outZ = b.minZ - radius;
          else outZ = b.maxZ + radius;
        }
      }
    }
  }

  return { x: outX, z: outZ, hit };
}

/**
 * Finds the highest walkable solid surface directly beneath (x, z)
 * if the entity is above it within step/fall bounds.
 */
export function getSupportHeight(
  mapId: MapId,
  x: number,
  feetY: number,
  z: number,
  radius: number,
  colliders: ColliderBox[],
): number {
  let support = getTerrainHeight(mapId, x, z);
  const footReach = feetY + 0.72;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (
      x + radius * 0.6 > b.minX &&
      x - radius * 0.6 < b.maxX &&
      z + radius * 0.6 > b.minZ &&
      z - radius * 0.6 < b.maxZ &&
      b.maxY <= footReach &&
      b.maxY > support
    ) {
      support = b.maxY;
    }
  }
  return support;
}

/**
 * Slab-method ray-vs-AABB intersection returning distance `t` in [0, maxDist], or -1.
 */
export function rayIntersectAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  box: ColliderBox,
  maxDist: number,
): number {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < box.minX || ox > box.maxX) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ox) * inv;
    let t2 = (box.maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < box.minY || oy > box.maxY) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (box.minY - oy) * inv;
    let t2 = (box.maxY - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < box.minZ || oz > box.maxZ) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - oz) * inv;
    let t2 = (box.maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : -1;
}
