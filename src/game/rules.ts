import {
  FlagOwner,
  Stance,
  TANK_RESPAWN_COOLDOWN,
  Team,
  WeaponSpec,
} from './types';

export function nextStance(current: Stance): Stance {
  if (current === 'stand') return 'crouch';
  if (current === 'crouch') return 'prone';
  return 'stand';
}

export function getStanceParams(stance: Stance): {
  eyeHeight: number;
  bodyHeight: number;
  speedMult: number;
  spreadMult: number;
  recoilMult: number;
  label: string;
} {
  switch (stance) {
    case 'crouch':
      return {
        eyeHeight: 1.38,
        bodyHeight: 1.65,
        speedMult: 0.62,
        spreadMult: 0.65,
        recoilMult: 0.72,
        label: 'CROUCH',
      };
    case 'prone':
      return {
        eyeHeight: 0.62,
        bodyHeight: 0.9,
        speedMult: 0.34,
        spreadMult: 0.4,
        recoilMult: 0.45,
        label: 'PRONE',
      };
    default:
      return {
        eyeHeight: 2.05,
        bodyHeight: 2.4,
        speedMult: 1.0,
        spreadMult: 1.0,
        recoilMult: 1.0,
        label: 'STAND',
      };
  }
}

export function computeBulletDamage(
  weapon: WeaponSpec,
  distance: number,
  isHeadshot: boolean,
  targetIsTank: boolean,
): number {
  const base = targetIsTank ? weapon.tankDamage : weapon.damage;
  if (weapon.isProjectile) return base;
  const falloffStart = weapon.range * 0.45;
  let falloff = 1.0;
  if (distance > falloffStart) {
    const t = Math.min(1, (distance - falloffStart) / (weapon.range - falloffStart));
    falloff = 1 - t * 0.42;
  }
  const headshotMult = !targetIsTank && isHeadshot ? 1.65 : 1.0;
  return Math.max(1, Math.round(base * falloff * headshotMult));
}

export function computeSplashDamage(
  maxDamage: number,
  distance: number,
  radius: number,
): number {
  if (distance >= radius) return 0;
  const falloff = 1 - distance / radius;
  return Math.max(1, Math.round(maxDamage * (0.28 + 0.72 * falloff * falloff)));
}

/**
 * Updates flag capture state.
 * progress: -1 (full axis) .. 0 (neutral) .. +1 (full allies)
 */
export function stepFlagCapture(
  currentOwner: FlagOwner,
  currentProgress: number,
  alliesInZone: number,
  axisInZone: number,
  dt: number,
): { owner: FlagOwner; progress: number; contested: boolean; flippedTo: Team | null } {
  const contested = alliesInZone > 0 && axisInZone > 0;
  if (contested || (alliesInZone === 0 && axisInZone === 0)) {
    return { owner: currentOwner, progress: currentProgress, contested, flippedTo: null };
  }

  const diff = alliesInZone - axisInZone;
  const rate = Math.sign(diff) * Math.min(3, Math.abs(diff)) * 0.14;
  let nextProgress = currentProgress + rate * dt;
  if (nextProgress > 1) nextProgress = 1;
  if (nextProgress < -1) nextProgress = -1;

  let nextOwner: FlagOwner = currentOwner;
  let flippedTo: Team | null = null;

  if (nextProgress >= 0.99 && currentOwner !== 'allies') {
    nextOwner = 'allies';
    flippedTo = 'allies';
  } else if (nextProgress <= -0.99 && currentOwner !== 'axis') {
    nextOwner = 'axis';
    flippedTo = 'axis';
  } else if (currentOwner === 'allies' && nextProgress <= 0.1) {
    nextOwner = 'neutral';
  } else if (currentOwner === 'axis' && nextProgress >= -0.1) {
    nextOwner = 'neutral';
  }

  return { owner: nextOwner, progress: nextProgress, contested: false, flippedTo };
}

/**
 * Bleeds tickets for the team holding fewer flags.
 */
export function stepTicketBleed(
  alliedTickets: number,
  axisTickets: number,
  flagOwners: FlagOwner[],
  dt: number,
): { alliedTickets: number; axisTickets: number; winner: Team | null } {
  let alliedFlags = 0;
  let axisFlags = 0;
  for (const owner of flagOwners) {
    if (owner === 'allies') alliedFlags++;
    else if (owner === 'axis') axisFlags++;
  }

  let nextAllied = alliedTickets;
  let nextAxis = axisTickets;

  if (alliedFlags > axisFlags) {
    nextAxis = Math.max(0, nextAxis - (alliedFlags - axisFlags) * 0.65 * dt);
  } else if (axisFlags > alliedFlags) {
    nextAllied = Math.max(0, nextAllied - (axisFlags - alliedFlags) * 0.65 * dt);
  }

  let winner: Team | null = null;
  if (nextAxis <= 0) winner = 'allies';
  else if (nextAllied <= 0) winner = 'axis';

  return { alliedTickets: nextAllied, axisTickets: nextAxis, winner };
}

export function stepTankCooldown(current: number, dt: number): number {
  return Math.max(0, current - dt);
}

export function resetTankCooldown(): number {
  return TANK_RESPAWN_COOLDOWN;
}

/**
 * Simple parabolic grenade bounce step against ground height.
 */
export function stepGrenadeMotion(
  pos: { x: number; y: number; z: number },
  vel: { x: number; y: number; z: number },
  groundY: number,
  dt: number,
): { bounced: boolean } {
  const gravity = 24;
  vel.y -= gravity * dt;
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;

  let bounced = false;
  const minY = groundY + 0.16;
  if (pos.y < minY) {
    pos.y = minY;
    if (Math.abs(vel.y) > 1.8) {
      vel.y = -vel.y * 0.36;
      vel.x *= 0.62;
      vel.z *= 0.62;
      bounced = true;
    } else {
      vel.y = 0;
      vel.x *= 0.78;
      vel.z *= 0.78;
    }
  }
  return { bounced };
}

export type TankView = 'outside' | 'inside' | 'scope';

export function nextTankViewMode(current: TankView): TankView {
  if (current === 'outside') return 'inside';
  if (current === 'inside') return 'scope';
  return 'outside';
}

export function getTankViewParams(view: TankView, baseFov: number): {
  camDist: number;
  camHeight: number;
  fov: number;
  sensMult: number;
  pitchOffset: number;
  label: string;
} {
  switch (view) {
    case 'inside':
      return {
        camDist: 0.45,
        camHeight: 2.82,
        fov: 62,
        sensMult: 0.82,
        pitchOffset: 0,
        label: 'INSIDE',
      };
    case 'scope':
      return {
        camDist: -1.45,
        camHeight: 2.38,
        fov: 26,
        sensMult: 0.36,
        pitchOffset: 0,
        label: 'SCOPE',
      };
    default:
      return {
        camDist: 10.6,
        camHeight: 4.8,
        fov: baseFov,
        sensMult: 1.0,
        pitchOffset: -0.18,
        label: 'OUTSIDE',
      };
  }
}

export function clampTankPitch(pitch: number): number {
  const minPitch = (-8 * Math.PI) / 180; // -8 deg depression
  const maxPitch = (22 * Math.PI) / 180; // +22 deg elevation
  return Math.max(minPitch, Math.min(maxPitch, pitch));
}

export function getTimeOfDayPreset(tod: 'dawn' | 'noon' | 'afternoon' | 'dusk'): {
  sunElev: number;
  sunAzim: number;
  sunTintHex: number;
  sunMult: number;
  skyMixColor: number;
  skyMixAmt: number;
  fogMult: number;
} {
  switch (tod) {
    case 'dawn':
      return {
        sunElev: 0.28,
        sunAzim: -1.1,
        sunTintHex: 0xffb98a,
        sunMult: 0.85,
        skyMixColor: 0xd99b7c,
        skyMixAmt: 0.36,
        fogMult: 0.84,
      };
    case 'afternoon':
      return {
        sunElev: 0.56,
        sunAzim: 0.95,
        sunTintHex: 0xffe2ad,
        sunMult: 1.0,
        skyMixColor: 0xe6c79a,
        skyMixAmt: 0.18,
        fogMult: 0.95,
      };
    case 'dusk':
      return {
        sunElev: 0.2,
        sunAzim: 1.35,
        sunTintHex: 0xff8c5a,
        sunMult: 0.72,
        skyMixColor: 0x5c475a,
        skyMixAmt: 0.45,
        fogMult: 0.78,
      };
    default:
      return {
        sunElev: 0.95,
        sunAzim: 0.45,
        sunTintHex: 0xffffff,
        sunMult: 1.08,
        skyMixColor: 0xffffff,
        skyMixAmt: 0,
        fogMult: 1.05,
      };
  }
}
