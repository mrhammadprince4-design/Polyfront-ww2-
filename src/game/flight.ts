import { GameMode, PlaneViewMode, RadarBlip } from './types';

export function isAirMode(mode: GameMode): boolean {
  return mode === 'dogfight' || mode === 'airstrike';
}

export function nextPlaneViewMode(current: PlaneViewMode): PlaneViewMode {
  if (current === 'chase') return 'cockpit';
  if (current === 'cockpit') return 'sight';
  return 'chase';
}

export function getPlaneViewParams(
  view: PlaneViewMode,
  baseFov: number,
): {
  camBack: number;
  camUp: number;
  fov: number;
  sensMult: number;
  label: string;
} {
  switch (view) {
    case 'cockpit':
      return {
        camBack: -0.15,
        camUp: 1.38,
        fov: Math.min(78, baseFov),
        sensMult: 0.78,
        label: 'COCKPIT',
      };
    case 'sight':
      return {
        camBack: -2.2,
        camUp: 0.45,
        fov: 32,
        sensMult: 0.42,
        label: 'SIGHT',
      };
    default:
      return {
        camBack: 15.8,
        camUp: 4.5,
        fov: Math.min(82, baseFov + 4),
        sensMult: 1.0,
        label: 'CHASE',
      };
  }
}

/**
 * Smooth auto-leveling bank calculation so arcade planes bank naturally into turns
 * and glide back to wings-level when steering input is released.
 */
export function computeAutoLevelRoll(
  currentRoll: number,
  turnInput: number, // -1 (right) .. +1 (left)
  dt: number,
): number {
  const maxBank = 0.88; // ~50 deg max bank — never flips upside down
  const targetBank = Math.max(-maxBank, Math.min(maxBank, turnInput * maxBank));
  const rate = Math.abs(turnInput) > 0.05 ? 5.2 : 3.6;
  return currentRoll + (targetBank - currentRoll) * Math.min(1, rate * dt);
}

/**
 * Clamp pitch safely so planes dive/climb dynamically without inverting upside down.
 */
export function clampPlanePitch(pitch: number): number {
  return Math.max(-0.95, Math.min(0.85, pitch));
}

/**
 * Predict target lead position for gun sight based on projectile travel time.
 */
export function computeLeadPoint(
  shooterX: number,
  shooterY: number,
  shooterZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  targetVx: number,
  targetVy: number,
  targetVz: number,
  bulletSpeed: number,
): { x: number; y: number; z: number; dist: number } {
  const dx = targetX - shooterX;
  const dy = targetY - shooterY;
  const dz = targetZ - shooterZ;
  const dist = Math.hypot(dx, dy, dz);
  const t = Math.min(1.6, dist / Math.max(40, bulletSpeed));
  return {
    x: targetX + targetVx * t,
    y: targetY + targetVy * t,
    z: targetZ + targetVz * t,
    dist,
  };
}

/**
 * Heading-up circular radar projection.
 * Player faces along (-sin(playerYaw), -cos(playerYaw)) in XZ world space.
 * Coordinates map to rx (+right), ry (+up on screen / forward).
 */
export function projectRadarBlip(
  playerX: number,
  playerY: number,
  playerZ: number,
  playerYaw: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  targetYaw: number,
  radarRange: number,
  kind: RadarBlip['kind'],
  clampToEdge: boolean,
  alpha = 1,
): RadarBlip | null {
  const wx = targetX - playerX;
  const wz = targetZ - playerZ;

  // Player forward unit = (-sin(yaw), -cos(yaw)); right unit = (cos(yaw), -sin(yaw))
  const sinY = Math.sin(playerYaw);
  const cosY = Math.cos(playerYaw);
  const rightDist = wx * cosY - wz * sinY;
  const fwdDist = -wx * sinY - wz * cosY;

  let nx = rightDist / Math.max(1, radarRange);
  let ny = fwdDist / Math.max(1, radarRange);
  const r = Math.hypot(nx, ny);
  let clamped = false;

  if (r > 0.94) {
    if (!clampToEdge) return null;
    nx = (nx / r) * 0.94;
    ny = (ny / r) * 0.94;
    clamped = true;
  }

  const dy = targetY - playerY;
  const altState: RadarBlip['altState'] = dy > 18 ? 'above' : dy < -18 ? 'below' : 'level';

  // Relative heading so blip triangle points where target is flying on heading-up screen
  const heading = -(targetYaw - playerYaw);

  return { rx: nx, ry: ny, heading, kind, altState, clamped, alpha };
}
