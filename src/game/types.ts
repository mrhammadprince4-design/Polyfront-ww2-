export type Team = 'allies' | 'axis';
export type FlagOwner = 'neutral' | Team;
export type GameMode = 'simple' | 'tank' | 'dogfight' | 'airstrike';
export type AircraftId = 'fighter' | 'attacker' | 'bomber';
export type PlaneViewMode = 'chase' | 'cockpit' | 'sight';
export type MapId =
  | 'green-valley'
  | 'desert-dunes'
  | 'snow-front'
  | 'jungle-ridge'
  | 'ruined-city'
  | 'alpine-pass'
  | 'autumn-woods'
  | 'rail-yard';
export type Stance = 'stand' | 'crouch' | 'prone';
export type TankViewMode = 'outside' | 'inside' | 'scope';
export type TimeOfDay = 'dawn' | 'noon' | 'afternoon' | 'dusk';
export type WeatherKind = 'clear' | 'snow' | 'dust' | 'rain' | 'leaves' | 'ash';
export type QualityLevel = 'low' | 'medium' | 'high';
export type GamePhase = 'title' | 'deploy' | 'playing' | 'paused' | 'gameover' | 'editor';
export type WeaponClass = 'assault' | 'rifleman' | 'mg' | 'sniper' | 'tank';
export type WeaponSlotKind = 'primary' | 'secondary' | 'bazooka';

export type EditorObjectType =
  | 'flag-a'
  | 'flag-b'
  | 'flag-c'
  | 'flag-d'
  | 'flag-e'
  | 'hq-allies'
  | 'hq-axis'
  | 'tank-allies'
  | 'tank-axis'
  | 'bunker'
  | 'house'
  | 'sandbag'
  | 'trench'
  | 'crate'
  | 'tree';

export interface EditorObject {
  id: string;
  type: EditorObjectType;
  x: number;
  z: number;
  rotY: number;
}

export interface CustomMapData {
  id: string;
  name: string;
  baseMapId: MapId;
  timeOfDay: TimeOfDay;
  objects: EditorObject[];
  updatedAt: number;
}

export type WeaponId =
  | 'thompson'
  | 'mp40'
  | 'ppsh41'
  | 'm1garand'
  | 'kar98k'
  | 'leeenfield'
  | 'mg42'
  | 'm1919'
  | 'bren'
  | 'springfield'
  | 'mosin'
  | 'm1911'
  | 'bazooka';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  category: 'smg' | 'rifle' | 'mg' | 'sniper' | 'pistol' | 'bazooka';
  damage: number;
  tankDamage: number;
  rpm: number;
  magSize: number;
  reserveAmmo: number;
  reloadTime: number;
  spreadHip: number;
  spreadAds: number;
  recoilPitch: number;
  recoilYaw: number;
  range: number;
  adsFov: number;
  isAuto: boolean;
  isScoped: boolean;
  isProjectile: boolean;
  projectileSpeed: number;
  splashRadius: number;
  moveSpeedMult: number;
  muzzleColor: number;
  tracerColor: number;
  roleHint: string;
}

export interface LoadoutOption {
  id: WeaponClass;
  label: string;
  summary: string;
  variants: WeaponId[];
  hasBazooka: boolean;
  isTank?: boolean;
}

export interface MapConfig {
  id: MapId;
  name: string;
  theater: string;
  description: string;
  skyTop: number;
  skyHorizon: number;
  skyBottom: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  groundLow: number;
  groundMid: number;
  groundHigh: number;
  groundSlope: number;
  roadColor: number;
  foliagePrimary: number;
  foliageSecondary: number;
  structureColor: number;
  accentColor: number;
  swatchHex: string;
  skySwatchHex: string;
  alliedHQ: { x: number; z: number };
  axisHQ: { x: number; z: number };
  flags: Array<{ id: 'A' | 'B' | 'C' | 'D' | 'E'; label: string; x: number; z: number }>;
  laneWidth: number;
  weather: WeatherKind;
  defaultTimeOfDay: TimeOfDay;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isTankWreck?: boolean;
  tag?: string;
}

export interface GameSettings {
  sensitivity: number;
  invertY: boolean;
  fov: number;
  volume: number;
  muted: boolean;
  quality: QualityLevel;
  showTouchControls: boolean;
  timeOfDay: TimeOfDay;
  dynamicCycle: boolean;
  weatherEnabled: boolean;
}

export interface FlagHudState {
  id: 'A' | 'B' | 'C' | 'D' | 'E';
  owner: FlagOwner;
  progress: number; // -1 axis .. 0 neutral .. +1 allies
  x: number;
  z: number;
  contested: boolean;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  killerTeam: Team;
  victim: string;
  victimTeam: Team;
  weapon: string;
  isHeadshot?: boolean;
  age: number;
}

export interface MatchStats {
  winner: Team;
  alliedTickets: number;
  axisTickets: number;
  kills: number;
  deaths: number;
  tankKills: number;
  captures: number;
  score: number;
  elapsedSeconds: number;
  mapName: string;
  mode: GameMode;
}

export interface MinimapEntity {
  x: number;
  z: number;
  team: Team;
  isTank: boolean;
  isPlayer?: boolean;
  yaw?: number;
}

export interface AircraftSpec {
  id: AircraftId;
  name: string;
  alliedName: string;
  axisName: string;
  summary: string;
  maxHp: number;
  cruiseSpeed: number;
  boostSpeed: number;
  minSpeed: number;
  turnRate: number;
  pitchRate: number;
  mgRpm: number;
  mgDamage: number;
  mgCount: number; // 2 twin wing MGs or 4 cannons
  ordnanceKind: 'bomb' | 'rocket' | 'heavy-bomb';
  ordnanceCount: number;
  ordnanceReload: number;
  ordnanceDamage: number;
  ordnanceSplash: number;
  respawnCooldown: number;
  hasDiveSiren: boolean;
}

export const AIRCRAFT_SPECS: Record<AircraftId, AircraftSpec> = {
  fighter: {
    id: 'fighter',
    name: 'Fighter',
    alliedName: 'Spitfire Mk IX',
    axisName: 'Bf 109 G',
    summary: 'Fast & agile · Twin wing MGs · Light bombs',
    maxHp: 300,
    cruiseSpeed: 58,
    boostSpeed: 92,
    minSpeed: 34,
    turnRate: 1.55,
    pitchRate: 1.25,
    mgRpm: 680,
    mgDamage: 24,
    mgCount: 2,
    ordnanceKind: 'bomb',
    ordnanceCount: 2,
    ordnanceReload: 7.5,
    ordnanceDamage: 180,
    ordnanceSplash: 16,
    respawnCooldown: 0,
    hasDiveSiren: false,
  },
  attacker: {
    id: 'attacker',
    name: 'Heavy Attacker',
    alliedName: 'P-47 Thunderbolt',
    axisName: 'Fw 190 A',
    summary: '450 HP armor · Rapid cannons · 6 wing rockets',
    maxHp: 450,
    cruiseSpeed: 50,
    boostSpeed: 78,
    minSpeed: 30,
    turnRate: 1.15,
    pitchRate: 1.0,
    mgRpm: 860,
    mgDamage: 30,
    mgCount: 4,
    ordnanceKind: 'rocket',
    ordnanceCount: 6,
    ordnanceReload: 2.2,
    ordnanceDamage: 230,
    ordnanceSplash: 14,
    respawnCooldown: 15,
    hasDiveSiren: false,
  },
  bomber: {
    id: 'bomber',
    name: 'Dive Bomber',
    alliedName: 'SBD Dauntless',
    axisName: 'Ju 87 Stuka',
    summary: '380 HP · Heavy bombs · Big splash · Dive siren',
    maxHp: 380,
    cruiseSpeed: 44,
    boostSpeed: 68,
    minSpeed: 28,
    turnRate: 1.05,
    pitchRate: 1.05,
    mgRpm: 460,
    mgDamage: 20,
    mgCount: 2,
    ordnanceKind: 'heavy-bomb',
    ordnanceCount: 4,
    ordnanceReload: 6.5,
    ordnanceDamage: 380,
    ordnanceSplash: 28,
    respawnCooldown: 15,
    hasDiveSiren: true,
  },
};

export const AIRCRAFT_ORDER: AircraftId[] = ['fighter', 'attacker', 'bomber'];

export interface RadarBlip {
  rx: number; // -1..1 heading-up (x right, y up)
  ry: number; // -1..1
  heading: number; // radians relative to player heading
  kind: 'ally-plane' | 'enemy-plane' | 'ground-target' | 'flak-alert';
  altState: 'above' | 'level' | 'below';
  clamped: boolean;
  alpha: number;
}

export interface ScreenMarker {
  id: string;
  sx: number; // 0..1 viewport fraction
  sy: number;
  kind: 'ally-plane' | 'enemy-plane' | 'ground-tank' | 'ground-bunker' | 'ground-flak';
  dist: number;
  hpFrac: number;
  label?: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  mapId: MapId;
  alliedTickets: number;
  axisTickets: number;
  maxTickets: number;
  hp: number;
  maxHp: number;
  inTank: boolean;
  tankViewMode: TankViewMode;
  tankCooldown: number; // seconds until next tank spawn
  tankShellReady: number; // 0..1 progress
  tankMgHeat: number; // 0..1
  inPlane: boolean;
  planeViewMode: PlaneViewMode;
  selectedAircraft: AircraftId;
  aircraftCooldowns: Record<AircraftId, number>;
  planeSpeed: number;
  planeThrottle: number; // 0..1
  planeAltitude: number;
  planeOrdnance: number;
  planeMaxOrdnance: number;
  planeOrdnanceReady: number; // 0..1
  planeBoostActive: boolean;
  radarBlips: RadarBlip[];
  radarSweepAngle: number;
  skyMarkers: ScreenMarker[];
  leadIndicator: { sx: number; sy: number; dist: number } | null;
  groundTargetsAlive: number;
  timeOfDay: TimeOfDay;
  weather: WeatherKind;
  customMapName: string | null;
  stance: Stance;
  isAds: boolean;
  isReloading: boolean;
  reloadProgress: number; // 0..1
  isScoped: boolean;
  activeSlot: WeaponSlotKind;
  activeWeaponId: WeaponId;
  activeWeaponName: string;
  activeWeaponCategory: WeaponSpec['category'];
  ammoInMag: number;
  magSize: number;
  reserveAmmo: number;
  hasBazooka: boolean;
  bazookaAmmo: number;
  grenades: number;
  maxGrenades: number;
  flags: FlagHudState[];
  capturingFlag: { id: string; progress: number; owner: FlagOwner } | null;
  killFeed: KillFeedEntry[];
  playerKills: number;
  playerDeaths: number;
  playerCaptures: number;
  playerScore: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  isPointerLocked: boolean;
  nearbyTankPrompt: boolean;
  selectedClass: WeaponClass;
  selectedVariant: WeaponId;
  selectedSpawn: 'HQ' | 'A' | 'B' | 'C' | 'D' | 'E';
  damageFlash: number; // 0..1
  hitmarker: number; // 0..1
  hitmarkerKill: boolean;
  deadCountdown: number;
  matchStats: MatchStats | null;
  entities: MinimapEntity[];
  aliveAllies: number;
  aliveAxis: number;
  editorSelectedId: string | null;
  editorObjectCount: number;
}

export const WORLD_SIZE = 600;
export const WORLD_HALF = WORLD_SIZE / 2;
export const PLAYABLE_HALF = 285;
export const MAX_TICKETS = 300;
export const INFANTRY_MAX_HP = 200;
export const TANK_MAX_HP = 750;
export const TANK_RESPAWN_COOLDOWN = 15;
export const MAX_GRENADES = 3;
export const FLAG_CAPTURE_RADIUS = 16;

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  thompson: {
    id: 'thompson',
    name: 'Thompson M1A1',
    shortName: 'M1A1',
    category: 'smg',
    damage: 24,
    tankDamage: 2,
    rpm: 680,
    magSize: 30,
    reserveAmmo: 150,
    reloadTime: 1.9,
    spreadHip: 0.032,
    spreadAds: 0.011,
    recoilPitch: 0.008,
    recoilYaw: 0.006,
    range: 140,
    adsFov: 58,
    isAuto: true,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 280,
    splashRadius: 0,
    moveSpeedMult: 1.04,
    muzzleColor: 0xffd27a,
    tracerColor: 0xffe49e,
    roleHint: 'Rapid close-range SMG',
  },
  mp40: {
    id: 'mp40',
    name: 'MP40',
    shortName: 'MP40',
    category: 'smg',
    damage: 26,
    tankDamage: 2,
    rpm: 560,
    magSize: 32,
    reserveAmmo: 160,
    reloadTime: 2.0,
    spreadHip: 0.026,
    spreadAds: 0.009,
    recoilPitch: 0.007,
    recoilYaw: 0.004,
    range: 155,
    adsFov: 56,
    isAuto: true,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 280,
    splashRadius: 0,
    moveSpeedMult: 1.05,
    muzzleColor: 0xffcc6e,
    tracerColor: 0xffdf90,
    roleHint: 'Steady controlled SMG',
  },
  ppsh41: {
    id: 'ppsh41',
    name: 'PPSh-41',
    shortName: 'PPSh',
    category: 'smg',
    damage: 20,
    tankDamage: 1,
    rpm: 860,
    magSize: 50,
    reserveAmmo: 200,
    reloadTime: 2.4,
    spreadHip: 0.038,
    spreadAds: 0.014,
    recoilPitch: 0.007,
    recoilYaw: 0.007,
    range: 130,
    adsFov: 58,
    isAuto: true,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 270,
    splashRadius: 0,
    moveSpeedMult: 1.02,
    muzzleColor: 0xffd078,
    tracerColor: 0xffe29a,
    roleHint: 'High-rate drum SMG',
  },
  m1garand: {
    id: 'm1garand',
    name: 'M1 Garand',
    shortName: 'Garand',
    category: 'rifle',
    damage: 56,
    tankDamage: 4,
    rpm: 220,
    magSize: 8,
    reserveAmmo: 64,
    reloadTime: 1.85,
    spreadHip: 0.022,
    spreadAds: 0.003,
    recoilPitch: 0.019,
    recoilYaw: 0.005,
    range: 280,
    adsFov: 48,
    isAuto: false,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 360,
    splashRadius: 0,
    moveSpeedMult: 1.0,
    muzzleColor: 0xffda88,
    tracerColor: 0xfff0b8,
    roleHint: 'Semi-auto battle rifle',
  },
  kar98k: {
    id: 'kar98k',
    name: 'Kar98k',
    shortName: 'Kar98k',
    category: 'rifle',
    damage: 88,
    tankDamage: 5,
    rpm: 75,
    magSize: 5,
    reserveAmmo: 45,
    reloadTime: 2.2,
    spreadHip: 0.024,
    spreadAds: 0.002,
    recoilPitch: 0.028,
    recoilYaw: 0.004,
    range: 340,
    adsFov: 42,
    isAuto: false,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 400,
    splashRadius: 0,
    moveSpeedMult: 1.0,
    muzzleColor: 0xffd578,
    tracerColor: 0xffeab0,
    roleHint: 'Hard-hitting bolt rifle',
  },
  leeenfield: {
    id: 'leeenfield',
    name: 'Lee-Enfield',
    shortName: 'Enfield',
    category: 'rifle',
    damage: 74,
    tankDamage: 4,
    rpm: 95,
    magSize: 10,
    reserveAmmo: 60,
    reloadTime: 2.1,
    spreadHip: 0.022,
    spreadAds: 0.0025,
    recoilPitch: 0.023,
    recoilYaw: 0.004,
    range: 310,
    adsFov: 44,
    isAuto: false,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 380,
    splashRadius: 0,
    moveSpeedMult: 1.01,
    muzzleColor: 0xffd880,
    tracerColor: 0xfff0bc,
    roleHint: '10-round bolt rifle',
  },
  mg42: {
    id: 'mg42',
    name: 'MG42',
    shortName: 'MG42',
    category: 'mg',
    damage: 28,
    tankDamage: 3,
    rpm: 900,
    magSize: 60,
    reserveAmmo: 180,
    reloadTime: 3.1,
    spreadHip: 0.044,
    spreadAds: 0.012,
    recoilPitch: 0.011,
    recoilYaw: 0.007,
    range: 240,
    adsFov: 52,
    isAuto: true,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 320,
    splashRadius: 0,
    moveSpeedMult: 0.88,
    muzzleColor: 0xffc864,
    tracerColor: 0xffde88,
    roleHint: 'Blistering suppressive MG',
  },
  m1919: {
    id: 'm1919',
    name: 'Browning M1919',
    shortName: 'M1919',
    category: 'mg',
    damage: 34,
    tankDamage: 4,
    rpm: 560,
    magSize: 50,
    reserveAmmo: 150,
    reloadTime: 2.9,
    spreadHip: 0.036,
    spreadAds: 0.009,
    recoilPitch: 0.012,
    recoilYaw: 0.005,
    range: 260,
    adsFov: 50,
    isAuto: true,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 330,
    splashRadius: 0,
    moveSpeedMult: 0.87,
    muzzleColor: 0xffcc6a,
    tracerColor: 0xffe296,
    roleHint: 'Heavy accurate MG',
  },
  bren: {
    id: 'bren',
    name: 'Bren LMG',
    shortName: 'Bren',
    category: 'mg',
    damage: 38,
    tankDamage: 3,
    rpm: 480,
    magSize: 30,
    reserveAmmo: 150,
    reloadTime: 2.35,
    spreadHip: 0.031,
    spreadAds: 0.007,
    recoilPitch: 0.012,
    recoilYaw: 0.004,
    range: 250,
    adsFov: 49,
    isAuto: true,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 330,
    splashRadius: 0,
    moveSpeedMult: 0.92,
    muzzleColor: 0xffd272,
    tracerColor: 0xffe69c,
    roleHint: 'Mobile precision LMG',
  },
  springfield: {
    id: 'springfield',
    name: 'Springfield M1903',
    shortName: 'M1903',
    category: 'sniper',
    damage: 145,
    tankDamage: 6,
    rpm: 52,
    magSize: 5,
    reserveAmmo: 35,
    reloadTime: 2.45,
    spreadHip: 0.042,
    spreadAds: 0.0006,
    recoilPitch: 0.036,
    recoilYaw: 0.004,
    range: 460,
    adsFov: 20,
    isAuto: false,
    isScoped: true,
    isProjectile: false,
    projectileSpeed: 480,
    splashRadius: 0,
    moveSpeedMult: 0.95,
    muzzleColor: 0xffe096,
    tracerColor: 0xfff4cc,
    roleHint: 'High-zoom scoped sniper',
  },
  mosin: {
    id: 'mosin',
    name: 'Mosin-Nagant',
    shortName: 'Mosin',
    category: 'sniper',
    damage: 138,
    tankDamage: 6,
    rpm: 58,
    magSize: 5,
    reserveAmmo: 40,
    reloadTime: 2.35,
    spreadHip: 0.04,
    spreadAds: 0.0007,
    recoilPitch: 0.034,
    recoilYaw: 0.004,
    range: 450,
    adsFov: 22,
    isAuto: false,
    isScoped: true,
    isProjectile: false,
    projectileSpeed: 470,
    splashRadius: 0,
    moveSpeedMult: 0.96,
    muzzleColor: 0xffde8e,
    tracerColor: 0xfff2c2,
    roleHint: 'Scoped marksman rifle',
  },
  m1911: {
    id: 'm1911',
    name: 'Colt M1911',
    shortName: 'M1911',
    category: 'pistol',
    damage: 34,
    tankDamage: 1,
    rpm: 310,
    magSize: 8,
    reserveAmmo: 48,
    reloadTime: 1.45,
    spreadHip: 0.02,
    spreadAds: 0.007,
    recoilPitch: 0.015,
    recoilYaw: 0.004,
    range: 100,
    adsFov: 62,
    isAuto: false,
    isScoped: false,
    isProjectile: false,
    projectileSpeed: 240,
    splashRadius: 0,
    moveSpeedMult: 1.08,
    muzzleColor: 0xffd27a,
    tracerColor: 0xffe49c,
    roleHint: 'Backup sidearm',
  },
  bazooka: {
    id: 'bazooka',
    name: 'M1 Bazooka',
    shortName: 'Bazooka',
    category: 'bazooka',
    damage: 165,
    tankDamage: 265,
    rpm: 30,
    magSize: 1,
    reserveAmmo: 4,
    reloadTime: 2.8,
    spreadHip: 0.009,
    spreadAds: 0.002,
    recoilPitch: 0.045,
    recoilYaw: 0.008,
    range: 260,
    adsFov: 52,
    isAuto: false,
    isScoped: false,
    isProjectile: true,
    projectileSpeed: 68,
    splashRadius: 9,
    moveSpeedMult: 0.9,
    muzzleColor: 0xff9b3a,
    tracerColor: 0xffae4d,
    roleHint: 'Anti-tank rocket launcher',
  },
};

export const LOADOUT_CLASSES: LoadoutOption[] = [
  {
    id: 'assault',
    label: 'Assault / AT',
    summary: 'SMG + Pistol + Bazooka',
    variants: ['thompson', 'mp40', 'ppsh41'],
    hasBazooka: true,
  },
  {
    id: 'rifleman',
    label: 'Rifleman',
    summary: 'Battle Rifle + Pistol',
    variants: ['m1garand', 'kar98k', 'leeenfield'],
    hasBazooka: false,
  },
  {
    id: 'mg',
    label: 'Machine Gunner',
    summary: 'Heavy MG + Pistol',
    variants: ['mg42', 'm1919', 'bren'],
    hasBazooka: false,
  },
  {
    id: 'sniper',
    label: 'Sniper',
    summary: 'Scoped Rifle + Pistol + Bazooka',
    variants: ['springfield', 'mosin'],
    hasBazooka: true,
  },
  {
    id: 'tank',
    label: 'Tank Crew',
    summary: '750 HP Sherman Tank (Cannon + Coax MG)',
    variants: ['thompson'],
    hasBazooka: true,
    isTank: true,
  },
];

export const MAPS: Record<MapId, MapConfig> = {
  'green-valley': {
    id: 'green-valley',
    name: 'Green Valley',
    theater: 'Normandy',
    description: 'Rolling green hills, concrete bunkers, ruined village houses, trenches & pines.',
    skyTop: 0x3b76b0,
    skyHorizon: 0xb9d3e8,
    skyBottom: 0x6f845e,
    fogColor: 0xb5cde0,
    fogNear: 120,
    fogFar: 460,
    sunColor: 0xfff0cf,
    sunIntensity: 2.35,
    hemiSky: 0x8fc0ee,
    hemiGround: 0x4b5c37,
    hemiIntensity: 1.05,
    groundLow: 0x4c6b36,
    groundMid: 0x5d7d40,
    groundHigh: 0x6e854d,
    groundSlope: 0x6e6a59,
    roadColor: 0x8d7b5c,
    foliagePrimary: 0x305832,
    foliageSecondary: 0x3f6e3a,
    structureColor: 0x8f8c83,
    accentColor: 0x7a654a,
    swatchHex: '#5d7d40',
    skySwatchHex: '#7daed4',
    alliedHQ: { x: -235, z: 0 },
    axisHQ: { x: 235, z: 0 },
    flags: [
      { id: 'A', label: 'West Bunker', x: -135, z: -28 },
      { id: 'B', label: 'Orchard Ridge', x: -48, z: -115 },
      { id: 'C', label: 'Stone Village', x: 0, z: 0 },
      { id: 'D', label: 'Trench Cross', x: 48, z: 112 },
      { id: 'E', label: 'East Bastion', x: 135, z: 26 },
    ],
    laneWidth: 26,
    weather: 'leaves',
    defaultTimeOfDay: 'noon',
  },
  'desert-dunes': {
    id: 'desert-dunes',
    name: 'Desert Dunes',
    theater: 'North Africa',
    description: 'Golden sand dunes, oasis palms, mud-brick ruins & wide rocky ridges.',
    skyTop: 0x3c7ab8,
    skyHorizon: 0xead2a8,
    skyBottom: 0xb9935a,
    fogColor: 0xe6cda2,
    fogNear: 125,
    fogFar: 460,
    sunColor: 0xffe4ad,
    sunIntensity: 2.55,
    hemiSky: 0xbad9f5,
    hemiGround: 0x9b7a49,
    hemiIntensity: 1.0,
    groundLow: 0xc29e67,
    groundMid: 0xd4b074,
    groundHigh: 0x9c7b52,
    groundSlope: 0x8c6d4a,
    roadColor: 0xaa895b,
    foliagePrimary: 0x456e35,
    foliageSecondary: 0x5c8541,
    structureColor: 0xc7aa7d,
    accentColor: 0x8c6f4a,
    swatchHex: '#d4b074',
    skySwatchHex: '#e2c598',
    alliedHQ: { x: -235, z: 18 },
    axisHQ: { x: 235, z: -18 },
    flags: [
      { id: 'A', label: 'West Outpost', x: -138, z: 44 },
      { id: 'B', label: 'North Ridge', x: -30, z: -116 },
      { id: 'C', label: 'Palm Oasis', x: 0, z: 0 },
      { id: 'D', label: 'Kasbah Ruins', x: 35, z: 112 },
      { id: 'E', label: 'East Pass', x: 138, z: -38 },
    ],
    laneWidth: 32,
    weather: 'dust',
    defaultTimeOfDay: 'afternoon',
  },
  'snow-front': {
    id: 'snow-front',
    name: 'Snow Front',
    theater: 'Winter',
    description: 'White snow hills, frozen flat ice lake, dark snowy pines & ruined factory walls.',
    skyTop: 0x526e8c,
    skyHorizon: 0xd7e1e9,
    skyBottom: 0x8f9ea8,
    fogColor: 0xd4dfe8,
    fogNear: 110,
    fogFar: 420,
    sunColor: 0xeff5ff,
    sunIntensity: 2.15,
    hemiSky: 0xc6ddf2,
    hemiGround: 0x768591,
    hemiIntensity: 1.15,
    groundLow: 0xc6d2dc,
    groundMid: 0xe3ebf0,
    groundHigh: 0x9aa6b2,
    groundSlope: 0x626b73,
    roadColor: 0x7e8790,
    foliagePrimary: 0x264037,
    foliageSecondary: 0x355147,
    structureColor: 0x6f757c,
    accentColor: 0x50565c,
    swatchHex: '#d9e3ea',
    skySwatchHex: '#9cb5ca',
    alliedHQ: { x: -235, z: -12 },
    axisHQ: { x: 235, z: 12 },
    flags: [
      { id: 'A', label: 'Timber Mill', x: -136, z: 32 },
      { id: 'B', label: 'Frozen Basin', x: -45, z: -102 },
      { id: 'C', label: 'Ruined Factory', x: 0, z: 0 },
      { id: 'D', label: 'Rail Yard', x: 48, z: 108 },
      { id: 'E', label: 'East Foundry', x: 136, z: -32 },
    ],
    laneWidth: 28,
    weather: 'snow',
    defaultTimeOfDay: 'noon',
  },
  'jungle-ridge': {
    id: 'jungle-ridge',
    name: 'Jungle Ridge',
    theater: 'Pacific',
    description: 'Deep green ridges, dense tropical palms, wooden guardhouses & dirt trenches.',
    skyTop: 0x2f6c78,
    skyHorizon: 0xaad0c8,
    skyBottom: 0x3e5c36,
    fogColor: 0x9fc4bc,
    fogNear: 95,
    fogFar: 400,
    sunColor: 0xffe8c2,
    sunIntensity: 2.3,
    hemiSky: 0x9cd1c8,
    hemiGround: 0x374c28,
    hemiIntensity: 1.05,
    groundLow: 0x2e4e2a,
    groundMid: 0x3b6132,
    groundHigh: 0x53663e,
    groundSlope: 0x5a4c36,
    roadColor: 0x6e5538,
    foliagePrimary: 0x1f5228,
    foliageSecondary: 0x2f7031,
    structureColor: 0x7c5d3b,
    accentColor: 0x58422a,
    swatchHex: '#3b6132',
    skySwatchHex: '#7eb3ac',
    alliedHQ: { x: -235, z: 10 },
    axisHQ: { x: 235, z: -10 },
    flags: [
      { id: 'A', label: 'West Trench', x: -130, z: -38 },
      { id: 'B', label: 'Palm Bluff', x: -34, z: 112 },
      { id: 'C', label: 'Watchtower Hill', x: 0, z: 0 },
      { id: 'D', label: 'Supply Trail', x: 40, z: -110 },
      { id: 'E', label: 'East Post', x: 132, z: 36 },
    ],
    laneWidth: 24,
    weather: 'rain',
    defaultTimeOfDay: 'afternoon',
  },
  'ruined-city': {
    id: 'ruined-city',
    name: 'Ruined City',
    theater: 'Urban CQB',
    description: 'Cobblestone streets, bombed brick buildings, rubble barricades & overcast gray sky.',
    skyTop: 0x575d66,
    skyHorizon: 0xb1b7be,
    skyBottom: 0x606266,
    fogColor: 0xaab0b7,
    fogNear: 95,
    fogFar: 380,
    sunColor: 0xe6e6e8,
    sunIntensity: 1.9,
    hemiSky: 0xc2c8d1,
    hemiGround: 0x54524f,
    hemiIntensity: 1.15,
    groundLow: 0x5a5c5e,
    groundMid: 0x6c6e70,
    groundHigh: 0x7c756d,
    groundSlope: 0x524c48,
    roadColor: 0x4b4e52,
    foliagePrimary: 0x4d593e,
    foliageSecondary: 0x5d6949,
    structureColor: 0x8f5d4b,
    accentColor: 0x57534e,
    swatchHex: '#7d5f52',
    skySwatchHex: '#9aa0a8',
    alliedHQ: { x: -232, z: 0 },
    axisHQ: { x: 232, z: 0 },
    flags: [
      { id: 'A', label: 'West Square', x: -135, z: -18 },
      { id: 'B', label: 'North Arcade', x: -24, z: -102 },
      { id: 'C', label: 'Town Plaza', x: 0, z: 0 },
      { id: 'D', label: 'South Quarter', x: 24, z: 102 },
      { id: 'E', label: 'East Gate', x: 135, z: 18 },
    ],
    laneWidth: 22,
    weather: 'ash',
    defaultTimeOfDay: 'dawn',
  },
  'alpine-pass': {
    id: 'alpine-pass',
    name: 'Alpine Pass',
    theater: 'Mountains',
    description: 'Steep rocky cliffs, pine ridges, winding valley lanes, bunkers & cool blue haze.',
    skyTop: 0x3b6796,
    skyHorizon: 0xb6d0ea,
    skyBottom: 0x6a7c8f,
    fogColor: 0xafc8e0,
    fogNear: 110,
    fogFar: 430,
    sunColor: 0xf0f6ff,
    sunIntensity: 2.35,
    hemiSky: 0xaad0f5,
    hemiGround: 0x566470,
    hemiIntensity: 1.1,
    groundLow: 0x5f7450,
    groundMid: 0x76856c,
    groundHigh: 0xd8e2ea,
    groundSlope: 0x6a7178,
    roadColor: 0x877e6f,
    foliagePrimary: 0x264833,
    foliageSecondary: 0x355c42,
    structureColor: 0x868a8e,
    accentColor: 0x555a60,
    swatchHex: '#6c7e8c',
    skySwatchHex: '#8eb4d6',
    alliedHQ: { x: -235, z: 16 },
    axisHQ: { x: 235, z: -16 },
    flags: [
      { id: 'A', label: 'Lower Tunnel', x: -136, z: 18 },
      { id: 'B', label: 'Eagle Ridge', x: -42, z: -96 },
      { id: 'C', label: 'Pass Chokepoint', x: 0, z: 0 },
      { id: 'D', label: 'South Ledge', x: 42, z: 96 },
      { id: 'E', label: 'Summit Post', x: 136, z: -18 },
    ],
    laneWidth: 26,
    weather: 'snow',
    defaultTimeOfDay: 'dawn',
  },
  'autumn-woods': {
    id: 'autumn-woods',
    name: 'Autumn Woods',
    theater: 'Ardennes',
    description: 'Golden-orange trees, misty dirt roads, wooden farmhouses & fallen log cover.',
    skyTop: 0x4f688a,
    skyHorizon: 0xe3c398,
    skyBottom: 0x7c5c3a,
    fogColor: 0xdab98f,
    fogNear: 95,
    fogFar: 390,
    sunColor: 0xffd28c,
    sunIntensity: 2.35,
    hemiSky: 0xd4b692,
    hemiGround: 0x5e4a2d,
    hemiIntensity: 1.05,
    groundLow: 0x6b5c34,
    groundMid: 0x876c3a,
    groundHigh: 0x99703c,
    groundSlope: 0x66513a,
    roadColor: 0x876846,
    foliagePrimary: 0xc26c27,
    foliageSecondary: 0xd99b29,
    structureColor: 0x7d5d3d,
    accentColor: 0x543c24,
    swatchHex: '#c27a2d',
    skySwatchHex: '#d9ae79',
    alliedHQ: { x: -232, z: -8 },
    axisHQ: { x: 232, z: 8 },
    flags: [
      { id: 'A', label: 'Mill Creek', x: -132, z: -26 },
      { id: 'B', label: 'Maple Clearing', x: -38, z: -108 },
      { id: 'C', label: 'Old Farmhouse', x: 0, z: 0 },
      { id: 'D', label: 'Logging Trail', x: 38, z: 108 },
      { id: 'E', label: 'East Crossroads', x: 132, z: 26 },
    ],
    laneWidth: 26,
    weather: 'leaves',
    defaultTimeOfDay: 'afternoon',
  },
  'rail-yard': {
    id: 'rail-yard',
    name: 'Industrial Rail Yard',
    theater: 'Eastern Front',
    description: 'Flat concrete depot, parallel steel rail lines, boxcars, warehouses & smoky dusk sky.',
    skyTop: 0x3b4052,
    skyHorizon: 0xc78968,
    skyBottom: 0x4b4744,
    fogColor: 0xa67f6b,
    fogNear: 120,
    fogFar: 440,
    sunColor: 0xffb882,
    sunIntensity: 2.05,
    hemiSky: 0xbd9582,
    hemiGround: 0x4a4a4c,
    hemiIntensity: 1.0,
    groundLow: 0x626466,
    groundMid: 0x747678,
    groundHigh: 0x5c5b59,
    groundSlope: 0x4c4d50,
    roadColor: 0x525558,
    foliagePrimary: 0x3e4d34,
    foliageSecondary: 0x4f5f40,
    structureColor: 0x6a6e74,
    accentColor: 0x753e31,
    swatchHex: '#6a6e74',
    skySwatchHex: '#b37a5e',
    alliedHQ: { x: -238, z: 0 },
    axisHQ: { x: 238, z: 0 },
    flags: [
      { id: 'A', label: 'West Depot', x: -136, z: -32 },
      { id: 'B', label: 'Freight Line N', x: -20, z: -88 },
      { id: 'C', label: 'Switch Yard', x: 0, z: 0 },
      { id: 'D', label: 'Freight Line S', x: 20, z: 88 },
      { id: 'E', label: 'East Warehouse', x: 136, z: 32 },
    ],
    laneWidth: 28,
    weather: 'ash',
    defaultTimeOfDay: 'dusk',
  },
};

export const MAP_ORDER: MapId[] = [
  'green-valley',
  'desert-dunes',
  'snow-front',
  'jungle-ridge',
  'ruined-city',
  'alpine-pass',
  'autumn-woods',
  'rail-yard',
];

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1.0,
  invertY: false,
  fov: 72,
  volume: 0.75,
  muted: false,
  quality: 'medium',
  showTouchControls: false,
  timeOfDay: 'noon',
  dynamicCycle: false,
  weatherEnabled: true,
};
