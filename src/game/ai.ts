import { FlagOwner, MapId, Team } from './types';

export type BotRole = 'capturer' | 'flanker' | 'marksman' | 'antitank';

export interface BotFlagInfo {
  idx: number;
  x: number;
  z: number;
  owner: FlagOwner;
}

export interface BotTankInfo {
  id: number;
  x: number;
  z: number;
  team: Team;
  alive: boolean;
  hasDriver: boolean;
}

/**
 * Pure AI Bot Management System helpers.
 * Selects balanced squad roles, picks tactical flags with distance/ownership weighting,
 * checks slope feasibility using getTerrainHeight, and decides when bots mount tanks.
 */
export function assignBotRole(index: number, isTankMode: boolean): BotRole {
  const pool: BotRole[] = isTankMode
    ? ['antitank', 'capturer', 'flanker', 'antitank', 'marksman', 'capturer', 'flanker', 'capturer', 'antitank', 'flanker']
    : ['capturer', 'flanker', 'marksman', 'capturer', 'flanker', 'capturer', 'marksman', 'flanker', 'capturer', 'flanker'];
  return pool[index % pool.length];
}

export function chooseBestFlagForBot(
  botX: number,
  botZ: number,
  botTeam: Team,
  role: BotRole,
  flags: BotFlagInfo[],
): number {
  if (flags.length === 0) return 0;

  let bestIdx = 0;
  let bestScore = -Infinity;

  for (const f of flags) {
    const dist = Math.hypot(f.x - botX, f.z - botZ);
    const ownedByEnemy = f.owner !== 'neutral' && f.owner !== botTeam;
    const isNeutral = f.owner === 'neutral';
    const isOwned = f.owner === botTeam;

    let score = 0;
    if (isNeutral) score += 110;
    else if (ownedByEnemy) score += role === 'capturer' ? 125 : 95;
    else if (isOwned) score += role === 'marksman' ? 42 : 12;

    // Role preference for central vs flank objectives
    if (role === 'flanker' && (f.idx === 1 || f.idx === 3)) score += 18;
    if (role === 'capturer' && f.idx === 2) score += 16;

    // Prefer closer achievable flags
    score -= dist * 0.28;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = f.idx;
    }
  }

  return bestIdx;
}

/**
 * Computes a gentle steering adjustment around steep terrain slopes so bots
 * follow natural valley lanes and ridges smoothly without getting stuck.
 */
export function computeTerrainSteer(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  mapId: MapId,
  sampleHeight: (id: MapId, px: number, pz: number) => number,
): { vx: number; vz: number } {
  const probe = 3.2;
  const hHere = sampleHeight(mapId, x, z);
  const hAhead = sampleHeight(mapId, x + dirX * probe, z + dirZ * probe);
  const slopeAhead = (hAhead - hHere) / probe;

  // Mild hill: keep direct line
  if (slopeAhead < 0.62) {
    return { vx: dirX, vz: dirZ };
  }

  // Steep uphill: bias slightly left or right toward gentler ground
  const leftX = -dirZ;
  const leftZ = dirX;
  const hLeft = sampleHeight(mapId, x + (dirX * 0.5 + leftX * 0.85) * probe, z + (dirZ * 0.5 + leftZ * 0.85) * probe);
  const hRight = sampleHeight(mapId, x + (dirX * 0.5 - leftX * 0.85) * probe, z + (dirZ * 0.5 - leftZ * 0.85) * probe);

  const side = hLeft <= hRight ? 1 : -1;
  const outX = dirX * 0.45 + leftX * side * 0.9;
  const outZ = dirZ * 0.45 + leftZ * side * 0.9;
  const len = Math.hypot(outX, outZ) || 1;
  return { vx: outX / len, vz: outZ / len };
}

/**
 * Returns an open friendly tank within boarding range when a bot decides to crew it.
 */
export function findTankToBoard(
  botX: number,
  botZ: number,
  botTeam: Team,
  tanks: BotTankInfo[],
  maxRange = 22,
): BotTankInfo | null {
  let best: BotTankInfo | null = null;
  let bestDist = maxRange;
  for (const t of tanks) {
    if (!t.alive || t.team !== botTeam || t.hasDriver) continue;
    const d = Math.hypot(t.x - botX, t.z - botZ);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

export function getBotEngageDistance(role: BotRole): number {
  switch (role) {
    case 'marksman':
      return 155;
    case 'antitank':
      return 125;
    case 'flanker':
      return 92;
    default:
      return 105;
  }
}
