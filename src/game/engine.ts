import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  assignBotRole,
  chooseBestFlagForBot,
  computeTerrainSteer,
  findTankToBoard,
  getBotEngageDistance,
} from './ai';
import {
  AircraftRig,
  buildAircraftModel,
  buildEditorPropMesh,
  buildFlagPole,
  buildFlakTurretModel,
  buildMapEnvironment,
  buildSoldierModel,
  buildTankModel,
  buildViewmodel,
  FlagRig,
  FlakRig,
  snapObjectToTerrain,
  SoldierRig,
  TankRig,
} from './models';
import {
  clampPlanePitch,
  computeAutoLevelRoll,
  computeLeadPoint,
  getPlaneViewParams,
  isAirMode,
  nextPlaneViewMode,
  projectRadarBlip,
} from './flight';
import {
  clampTankPitch,
  computeBulletDamage,
  computeSplashDamage,
  getStanceParams,
  getTankViewParams,
  getTimeOfDayPreset,
  nextStance,
  nextTankViewMode,
  resetTankCooldown,
  stepFlagCapture,
  stepGrenadeMotion,
  stepTankCooldown,
  stepTicketBleed,
} from './rules';
import {
  getSupportHeight,
  getTerrainHeight,
  getTerrainNormal,
  getTerrainSlope,
  isOnFrozenIce,
  isOnRoad,
  mulberry32,
  rayIntersectAABB,
  resolveHorizontalCollisions,
} from './terrain';
import {
  createProceduralTextures,
  createSkyGradientTexture,
  ProceduralTextures,
} from './textures';
import {
  AIRCRAFT_SPECS,
  AircraftId,
  ColliderBox,
  CustomMapData,
  DEFAULT_SETTINGS,
  EditorObject,
  EditorObjectType,
  FLAG_CAPTURE_RADIUS,
  FlagHudState,
  FlagOwner,
  GameMode,
  GamePhase,
  GameSettings,
  HudSnapshot,
  INFANTRY_MAX_HP,
  KillFeedEntry,
  LOADOUT_CLASSES,
  MapConfig,
  MapId,
  MAPS,
  MatchStats,
  MAX_GRENADES,
  MAX_TICKETS,
  PlaneViewMode,
  PLAYABLE_HALF,
  RadarBlip,
  ScreenMarker,
  Stance,
  TANK_MAX_HP,
  TankViewMode,
  Team,
  TimeOfDay,
  WeaponClass,
  WeaponId,
  WEAPONS,
  WeaponSlotKind,
  WeaponSpec,
  WeatherKind,
} from './types';

interface BotActor {
  id: number;
  name: string;
  team: Team;
  role: 'capturer' | 'flanker' | 'marksman' | 'antitank';
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  fireCooldown: number;
  targetFlagIdx: number;
  strafeDir: number;
  strafeTimer: number;
  walkPhase: number;
  flashTimer: number;
  koTimer: number;
  inTankId: number;
  rig: SoldierRig;
}

interface TankActor {
  id: number;
  team: Team;
  x: number;
  y: number;
  z: number;
  hullYaw: number;
  turretYaw: number;
  barrelPitch: number;
  barrelRecoil: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  isPlayerDriven: boolean;
  driverBotId: number;
  cannonCooldown: number;
  mgCooldown: number;
  mgHeat: number;
  aiFireCooldown: number;
  aiTargetFlag: number;
  flashTimer: number;
  wreckCollider: ColliderBox | null;
  rig: TankRig;
}

interface FlagState {
  id: 'A' | 'B' | 'C' | 'D' | 'E';
  label: string;
  x: number;
  z: number;
  owner: FlagOwner;
  progress: number;
  contested: boolean;
  rig: FlagRig;
}

interface PlaneActor {
  id: number;
  name: string;
  team: Team;
  aircraftId: AircraftId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  throttle: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  crashing: boolean;
  crashTimer: number;
  respawnTimer: number;
  isPlayer: boolean;
  mgCooldown: number;
  ordnanceLeft: number;
  ordnanceReloadTimer: number;
  smokeTimer: number;
  contrailTimer: number;
  aiPhase: number;
  aiDecisionTimer: number;
  aiTargetPlaneId: number;
  aiTargetGroundId: number;
  rig: AircraftRig;
}

interface GroundTargetActor {
  id: number;
  kind: 'tank' | 'bunker' | 'flak';
  team: Team;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  flakCooldown: number;
  group: THREE.Group;
  flakRig?: FlakRig;
}

interface FlakAlert {
  x: number;
  y: number;
  z: number;
  age: number;
  maxAge: number;
}

interface Projectile {
  active: boolean;
  kind: 'rocket' | 'shell' | 'grenade' | 'air-bomb' | 'air-rocket';
  team: Team;
  ownerIsPlayer: boolean;
  ownerName: string;
  weaponLabel: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  damage: number;
  tankDamage: number;
  splashRadius: number;
  mesh: THREE.Mesh;
}

interface Tracer {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  color: THREE.Color;
}

const ALLIED_NAMES = ['Miller', 'Brooks', 'Carter', 'Dawson', 'Hayes', 'Grant', 'Shaw', 'Owen', 'Cole', 'Bennett', 'Price', 'Keller'];
const AXIS_NAMES = ['Bauer', 'Keller', 'Weber', 'Hoffmann', 'Krause', 'Vogel', 'Richter', 'Schulz', 'Frank', 'Becker', 'Wolf', 'Berg'];

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const _col = new THREE.Color();
const _euler = new THREE.Euler();

const MAX_PARTICLES = 240;
const MAX_TRACERS = 40;
const MAX_PROJECTILES = 28;

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyMesh: THREE.Mesh;
  private worldGroup: THREE.Group;
  private textures: ProceduralTextures;
  private sound = new SoundEngine();
  private isSoftwareGl: boolean;

  private phase: GamePhase = 'title';
  private mode: GameMode = 'simple';
  private mapId: MapId = 'green-valley';
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private activeCustomMap: CustomMapData | null = null;

  // Dynamic Weather & Time-of-Day state
  private activeTimeOfDay: TimeOfDay = 'noon';
  private cycleClock = 0;
  private weatherPoints: THREE.Points | null = null;
  private weatherVelocities: Float32Array | null = null;
  private weatherKind: WeatherKind = 'clear';
  private curSunIntensity = 2.35;
  private curSunColor = new THREE.Color(0xfff0cf);
  private curFogColor = new THREE.Color(0xb5cde0);
  private curFogNear = 120;
  private curFogFar = 460;

  // 3D Map Editor state
  private editorGroup = new THREE.Group();
  private editorDraft: CustomMapData | null = null;
  private editorMeshes = new Map<string, { group: THREE.Group; disposables: Array<{ dispose: () => void }> }>();
  private editorTool: EditorObjectType | 'select' = 'bunker';
  private editorSelectedId: string | null = null;
  private editorCamTarget = new THREE.Vector3(0, 0, 0);
  private editorZoom = 210;
  private editorDraggingPan = false;
  private editorDraggingObj = false;
  private editorRaycaster = new THREE.Raycaster();
  private editorSelectRing: THREE.Mesh;
  private editorGrid: THREE.LineSegments | null = null;
  private editorOnDraftChange: ((draft: CustomMapData) => void) | null = null;

  // World runtime data
  private colliders: ColliderBox[] = [];
  private worldDisposables: Array<{ dispose: () => void }> = [];
  private flags: FlagState[] = [];
  private bots: BotActor[] = [];
  private tanks: TankActor[] = [];
  private planes: PlaneActor[] = [];
  private groundTargets: GroundTargetActor[] = [];
  private flakAlerts: FlakAlert[] = [];
  private radarSweepAngle = 0;
  private terrainMesh: THREE.Mesh | null = null;
  private skyTex: THREE.CanvasTexture | null = null;
  private activeAlliedHQ = { x: -235, z: 0 };
  private activeAxisHQ = { x: 235, z: 0 };

  // Match state
  private alliedTickets = MAX_TICKETS;
  private axisTickets = MAX_TICKETS;
  private matchTime = 0;
  private hitstopTimer = 0;
  private cameraShake = 0;
  private killFeed: KillFeedEntry[] = [];
  private killFeedSeq = 1;
  private matchStats: MatchStats | null = null;

  // Player state
  private player = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    yaw: -Math.PI / 2,
    pitch: 0,
    hp: INFANTRY_MAX_HP,
    maxHp: INFANTRY_MAX_HP,
    alive: false,
    grounded: true,
    coyoteTimer: 0,
    jumpBuffer: 0,
    stance: 'stand' as Stance,
    eyeHeight: 2.05,
    isAds: false,
    selectedClass: 'assault' as WeaponClass,
    selectedVariant: 'thompson' as WeaponId,
    selectedSpawn: 'HQ' as 'HQ' | 'A' | 'B' | 'C' | 'D' | 'E',
    activeSlot: 'primary' as WeaponSlotKind,
    primaryId: 'thompson' as WeaponId,
    hasBazooka: true,
    ammo: {
      primary: 30,
      primaryReserve: 150,
      secondary: 8,
      secondaryReserve: 48,
      bazooka: 1,
      bazookaReserve: 4,
    },
    grenades: MAX_GRENADES,
    fireCooldown: 0,
    reloadTimer: 0,
    reloadDuration: 0,
    outOfCombatTimer: 0,
    stepDist: 0,
    walkBob: 0,
    swayX: 0,
    swayY: 0,
    recoilPitch: 0,
    recoilYaw: 0,
    viewRecoil: 0,
    damageFlash: 0,
    hitmarker: 0,
    hitmarkerKill: false,
    kills: 0,
    deaths: 0,
    tankKills: 0,
    captures: 0,
    score: 0,
    deadCountdown: 0,
    tankId: -1,
    tankViewMode: 'outside' as TankViewMode,
    alliedTankRespawnCd: 0,
    nearbyTankPrompt: false,
    planeId: -1,
    planeViewMode: 'chase' as PlaneViewMode,
    selectedAircraft: 'fighter' as AircraftId,
    aircraftCooldowns: { fighter: 0, attacker: 0, bomber: 0 } as Record<AircraftId, number>,
  };

  // Viewmodel attached to camera
  private viewmodelRoot = new THREE.Group();
  private viewmodelCurrent: { group: THREE.Group; muzzleOffset: THREE.Vector3; dispose: () => void } | null = null;
  private viewmodelCategory: WeaponSpec['category'] | null = null;
  private muzzleLight = new THREE.PointLight(0xffcf77, 0, 12, 2);
  private muzzleLightTimer = 0;

  // Pooled particles, tracers, projectiles
  private particles: Particle[] = [];
  private particleInst!: THREE.InstancedMesh;
  private particleCursor = 0;
  private tracers: Tracer[] = [];
  private projectiles: Projectile[] = [];

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private rightMouseDown = false;
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFireHeld = false;
  private touchBoostHeld = false;
  private fireJustPressed = false;
  private adsToggled = false;

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
  private hudEmitAccum = 0;
  private tourAngle = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Detect software WebGL by renderer string (never UA)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    const w = this.container.clientWidth || window.innerWidth || 1280;
    const h = this.container.clientHeight || window.innerHeight || 720;
    this.renderer.setSize(w, h, false);

    this.scene = new THREE.Scene();

    // Procedural RoomEnvironment reflections for metals/optics
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(this.settings.fov, w / h, 0.15, 950);
    this.camera.rotation.order = 'YXZ';
    this.camera.add(this.viewmodelRoot);
    this.camera.add(this.muzzleLight);
    this.muzzleLight.position.set(0.3, -0.1, -1.2);
    this.scene.add(this.camera);

    this.hemiLight = new THREE.HemisphereLight(0x8fc0ee, 0x4b5c37, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0cf, 2.35);
    this.sunLight.position.set(110, 145, 70);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 380;
    const d = 115;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(680, 20, 14);
    const skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyMesh);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.scene.add(this.editorGroup);
    this.editorGroup.visible = false;
    this.editorSelectRing = new THREE.Mesh(
      new THREE.RingGeometry(4.6, 5.4, 28),
      new THREE.MeshBasicMaterial({ color: 0xf4c44e, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    this.editorSelectRing.rotation.x = -Math.PI / 2;
    this.editorSelectRing.visible = false;
    this.editorGroup.add(this.editorSelectRing);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    this.initPools();
    this.initWeatherPool();
    this.loadWorld(this.mapId, this.mode);
    this.updateViewmodel('smg');
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTs = performance.now();
    this.emitHud();
    this.startLoop();
  }

  private initPools(): void {
    // Pooled low-poly cubic particles (dirt, sparks, smoke, debris, explosions)
    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleInst = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleInst.frustumCulled = false;
    this.particleInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    _mat4.makeScale(0, 0, 0);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0.2,
        gravity: 12,
        color: new THREE.Color(0xffffff),
      });
      this.particleInst.setMatrixAt(i, _mat4);
      this.particleInst.setColorAt(i, _col.setHex(0xffffff));
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    this.scene.add(this.particleInst);

    // Pooled bullet tracers
    const tGeo = new THREE.BoxGeometry(0.06, 0.06, 1.0);
    for (let i = 0; i < MAX_TRACERS; i++) {
      const tMat = new THREE.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.85 });
      const mesh = new THREE.Mesh(tGeo, tMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracers.push({ active: false, life: 0, maxLife: 0.08, mesh });
    }

    // Pooled projectiles (rockets, tank shells, grenades)
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 0.6),
        new THREE.MeshStandardMaterial({ color: 0x3b4730, roughness: 0.55, metalness: 0.35 }),
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({
        active: false,
        kind: 'grenade',
        team: 'allies',
        ownerIsPlayer: false,
        ownerName: '',
        weaponLabel: '',
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 2,
        damage: 0,
        tankDamage: 0,
        splashRadius: 0,
        mesh,
      });
    }
  }

  private clearWorld(): void {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.worldDisposables.forEach((d) => d.dispose());
    this.worldDisposables = [];
    this.colliders = [];
    this.flags = [];
    this.bots = [];
    this.tanks = [];
    this.planes = [];
    this.groundTargets = [];
    this.flakAlerts = [];
    this.terrainMesh = null;
    if (this.skyTex) {
      this.skyTex.dispose();
      this.skyTex = null;
    }
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const t of this.tracers) {
      t.active = false;
      t.mesh.visible = false;
    }
    for (const pt of this.particles) {
      pt.active = false;
    }
  }

  private initWeatherPool(): void {
    const count = this.isSoftwareGl ? 160 : 380;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 34;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      vel[i * 3] = (Math.random() - 0.5) * 2;
      vel[i * 3 + 1] = -3 - Math.random() * 3;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 2;
    }
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 32;
    pCanvas.height = 32;
    const pCtx = pCanvas.getContext('2d');
    if (pCtx) {
      const grad = pCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      pCtx.fillStyle = grad;
      pCtx.fillRect(0, 0, 32, 32);
    }
    const pTex = new THREE.CanvasTexture(pCanvas);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: pTex,
      size: 0.28,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      fog: true,
    });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.weatherPoints.frustumCulled = false;
    this.weatherPoints.visible = false;
    this.weatherVelocities = vel;
    this.scene.add(this.weatherPoints);
  }

  private configureWeather(kind: WeatherKind): void {
    this.weatherKind = kind;
    if (!this.weatherPoints || !this.weatherVelocities) return;
    const mat = this.weatherPoints.material as THREE.PointsMaterial;
    const active = this.settings.weatherEnabled && kind !== 'clear';
    this.weatherPoints.visible = active;
    if (!active) return;

    const vel = this.weatherVelocities;
    const count = vel.length / 3;
    if (kind === 'snow') {
      mat.color.setHex(0xf2f7fc);
      mat.size = 0.36;
      mat.opacity = 0.8;
      for (let i = 0; i < count; i++) {
        vel[i * 3] = (Math.random() - 0.5) * 2.2;
        vel[i * 3 + 1] = -2.4 - Math.random() * 2.2;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
      }
    } else if (kind === 'dust') {
      mat.color.setHex(0xdcb981);
      mat.size = 0.34;
      mat.opacity = 0.48;
      for (let i = 0; i < count; i++) {
        vel[i * 3] = 8.5 + Math.random() * 5.0;
        vel[i * 3 + 1] = -0.6 + Math.random() * 1.1;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 2.5;
      }
    } else if (kind === 'rain') {
      mat.color.setHex(0xb8d4dc);
      mat.size = 0.2;
      mat.opacity = 0.52;
      for (let i = 0; i < count; i++) {
        vel[i * 3] = 1.2;
        vel[i * 3 + 1] = -22 - Math.random() * 8;
        vel[i * 3 + 2] = 0.8;
      }
    } else if (kind === 'leaves') {
      mat.color.setHex(this.mapId === 'autumn-woods' ? 0xd97d28 : 0x7ea64e);
      mat.size = 0.42;
      mat.opacity = 0.78;
      for (let i = 0; i < count; i++) {
        vel[i * 3] = 2.4 + Math.random() * 2.2;
        vel[i * 3 + 1] = -1.6 - Math.random() * 1.2;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 2.0;
      }
    } else {
      // ash / embers
      mat.color.setHex(0x8a827a);
      mat.size = 0.3;
      mat.opacity = 0.55;
      for (let i = 0; i < count; i++) {
        vel[i * 3] = 1.8 + Math.random() * 2.0;
        vel[i * 3 + 1] = -0.9 + Math.random() * 1.6;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 1.5;
      }
    }
  }

  private applyAtmosphereImmediate(tod: TimeOfDay): void {
    const cfg = MAPS[this.mapId];
    const preset = getTimeOfDayPreset(tod);
    this.activeTimeOfDay = tod;

    const skyMix = new THREE.Color(preset.skyMixColor);
    const topC = new THREE.Color(cfg.skyTop).lerp(skyMix, preset.skyMixAmt);
    const horC = new THREE.Color(cfg.skyHorizon).lerp(skyMix, preset.skyMixAmt);
    const botC = new THREE.Color(cfg.skyBottom).lerp(skyMix, preset.skyMixAmt * 0.6);

    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyGradientTexture(topC.getHex(), horC.getHex(), botC.getHex());
    const skyMat = this.skyMesh.material as THREE.MeshBasicMaterial;
    skyMat.map = this.skyTex;
    skyMat.needsUpdate = true;

    this.curSunColor.setHex(cfg.sunColor).multiply(new THREE.Color(preset.sunTintHex));
    this.curSunIntensity = cfg.sunIntensity * preset.sunMult;
    this.curFogColor.setHex(cfg.fogColor).lerp(skyMix, preset.skyMixAmt * 0.8);
    this.curFogNear = cfg.fogNear * preset.fogMult;
    this.curFogFar = cfg.fogFar * preset.fogMult;

    this.sunLight.color.copy(this.curSunColor);
    this.sunLight.intensity = this.curSunIntensity;
    this.scene.background = this.curFogColor.clone();
    this.scene.fog = new THREE.Fog(this.curFogColor.getHex(), this.curFogNear, this.curFogFar);
    this.hemiLight.color.setHex(cfg.hemiSky).lerp(skyMix, preset.skyMixAmt * 0.45);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity * (0.85 + 0.15 * preset.sunMult);
  }

  private getMapSeed(mapId: MapId): number {
    const seeds: Record<MapId, number> = {
      'green-valley': 194406,
      'desert-dunes': 194210,
      'snow-front': 194412,
      'jungle-ridge': 194502,
      'ruined-city': 194504,
      'alpine-pass': 194401,
      'autumn-woods': 194409,
      'rail-yard': 194307,
    };
    return seeds[mapId] ?? 194406;
  }

  private loadWorld(mapId: MapId, mode: GameMode, customMap: CustomMapData | null = null): void {
    this.clearWorld();
    this.mapId = mapId;
    this.mode = mode;
    this.activeCustomMap = customMap;
    const cfg = MAPS[mapId];
    const rand = mulberry32(this.getMapSeed(mapId));

    // Apply time-of-day lighting & weather particles
    const initialTod = customMap?.timeOfDay ?? this.settings.timeOfDay ?? cfg.defaultTimeOfDay;
    this.applyAtmosphereImmediate(initialTod);
    this.configureWeather(cfg.weather);

    // Build terrain mesh from the exact getTerrainHeight() source of truth
    const terrainSize = 780;
    const segs = this.settings.quality === 'low' ? 68 : this.settings.quality === 'high' ? 112 : 88;
    const tGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cLow = new THREE.Color(cfg.groundLow);
    const cMid = new THREE.Color(cfg.groundMid);
    const cHigh = new THREE.Color(cfg.groundHigh);
    const cSlope = new THREE.Color(cfg.groundSlope);
    const cRoad = new THREE.Color(cfg.roadColor);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const vy = getTerrainHeight(mapId, vx, vz);
      pos.setY(i, vy);

      const slope = getTerrainSlope(mapId, vx, vz);
      if (isOnFrozenIce(mapId, vx, vz)) {
        tmp.setHex(0xb3d6eb);
      } else if (isOnRoad(vx, vz) && slope < 0.45 && mapId !== 'ruined-city' && mapId !== 'rail-yard') {
        tmp.copy(cRoad).offsetHSL(0, 0, Math.sin(vx * 0.2) * 0.02);
      } else if (mapId === 'ruined-city' && (Math.abs(vx) % 52 < 11 || Math.abs(vz) % 52 < 11)) {
        tmp.copy(cRoad);
      } else if (slope > 0.36) {
        tmp.copy(cSlope);
      } else if (vy < -0.5) {
        tmp.copy(cLow);
      } else if (vy > 6.5) {
        tmp.copy(cHigh);
      } else {
        const t = THREE.MathUtils.clamp((vy + 1) / 8, 0, 1);
        tmp.copy(cLow).lerp(cMid, t);
      }
      tmp.offsetHSL(0, 0, Math.sin(vx * 0.085) * Math.cos(vz * 0.085) * 0.045);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tGeo.computeVertexNormals();

    const tMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
      bumpMap: this.textures.terrainBump,
      bumpScale: 0.24,
    });
    this.terrainMesh = new THREE.Mesh(tGeo, tMat);
    this.terrainMesh.receiveShadow = true;
    this.worldGroup.add(this.terrainMesh);
    this.worldDisposables.push(tGeo, tMat);

    // Resolve HQs, Flags, Tanks & Props (either default map environment or user's custom map!)
    this.activeAlliedHQ = { ...cfg.alliedHQ };
    this.activeAxisHQ = { ...cfg.axisHQ };
    let flagDefs = [...cfg.flags];
    let tankSpawns: Array<{ team: Team; x: number; z: number; yaw: number }> = [
      { team: 'allies', x: cfg.alliedHQ.x + 22, z: cfg.alliedHQ.z + 18, yaw: -Math.PI / 2 },
      { team: 'allies', x: cfg.alliedHQ.x + 30, z: cfg.alliedHQ.z - 28, yaw: -Math.PI / 2 },
      { team: 'axis', x: cfg.axisHQ.x - 22, z: cfg.axisHQ.z - 18, yaw: Math.PI / 2 },
      { team: 'axis', x: cfg.axisHQ.x - 30, z: cfg.axisHQ.z + 28, yaw: Math.PI / 2 },
    ];

    if (customMap && customMap.objects.length > 0) {
      const customFlags: Array<{ id: 'A' | 'B' | 'C' | 'D' | 'E'; label: string; x: number; z: number }> = [];
      const customTanks: Array<{ team: Team; x: number; z: number; yaw: number }> = [];
      for (const obj of customMap.objects) {
        if (obj.type === 'hq-allies') {
          this.activeAlliedHQ = { x: obj.x, z: obj.z };
        } else if (obj.type === 'hq-axis') {
          this.activeAxisHQ = { x: obj.x, z: obj.z };
        } else if (obj.type.startsWith('flag-')) {
          const id = obj.type.slice(-1).toUpperCase() as 'A' | 'B' | 'C' | 'D' | 'E';
          customFlags.push({ id, label: `Point ${id}`, x: obj.x, z: obj.z });
        } else if (obj.type === 'tank-allies' || obj.type === 'tank-axis') {
          customTanks.push({
            team: obj.type === 'tank-allies' ? 'allies' : 'axis',
            x: obj.x,
            z: obj.z,
            yaw: obj.rotY,
          });
        } else {
          const built = buildEditorPropMesh(obj.type, cfg, this.textures);
          built.group.rotation.y = obj.rotY;
          const baseY = snapObjectToTerrain(built.group, mapId, obj.x, obj.z, 0.4);
          this.worldGroup.add(built.group);
          this.worldDisposables.push(...built.disposables);
          if (built.colliderSize) {
            const c = Math.abs(Math.cos(obj.rotY));
            const s = Math.abs(Math.sin(obj.rotY));
            const effW = built.colliderSize.w * c + built.colliderSize.d * s;
            const effD = built.colliderSize.w * s + built.colliderSize.d * c;
            this.colliders.push({
              minX: obj.x - effW * 0.5,
              maxX: obj.x + effW * 0.5,
              minY: baseY,
              maxY: baseY + built.colliderSize.h,
              minZ: obj.z - effD * 0.5,
              maxZ: obj.z + effD * 0.5,
              tag: obj.type,
            });
          }
        }
      }
      if (customFlags.length > 0) flagDefs = customFlags;
      if (customTanks.length > 0) tankSpawns = customTanks;
    } else if (this.phase !== 'editor') {
      const env = buildMapEnvironment(cfg, this.textures, rand);
      this.worldGroup.add(env.group);
      this.colliders.push(...env.colliders);
      this.worldDisposables.push(...env.disposables);
    }

    // Flags A-E (skip spawning gameplay flags in editor and air modes)
    this.flags = this.phase === 'editor' || isAirMode(mode)
      ? []
      : flagDefs.map((f, idx) => {
          const owner: FlagOwner = idx === 0 ? 'allies' : idx === flagDefs.length - 1 ? 'axis' : 'neutral';
          const progress = owner === 'allies' ? 1 : owner === 'axis' ? -1 : 0;
          const rig = buildFlagPole(f.x, f.z, mapId);
          this.worldGroup.add(rig.group);
          this.applyFlagColor(rig, owner);
          return {
            id: f.id,
            label: f.label,
            x: f.x,
            z: f.z,
            owner,
            progress,
            contested: false,
            rig,
          };
        });

    // Reset tickets & stats
    this.alliedTickets = MAX_TICKETS;
    this.axisTickets = MAX_TICKETS;
    this.matchTime = 0;
    this.killFeed = [];
    this.matchStats = null;
    this.player.alliedTankRespawnCd = 0;
    this.player.tankId = -1;
    this.player.tankViewMode = 'outside';
    this.player.planeId = -1;
    this.player.planeViewMode = 'chase';
    this.player.aircraftCooldowns = { fighter: 0, attacker: 0, bomber: 0 };
    this.sound.updatePropHum(false, 0, 0);

    if (this.phase === 'editor') return;

    if (isAirMode(mode)) {
      this.spawnAirWorld(cfg, mode, rand);
      return;
    }

    // Spawn Tanks in Tank Battle mode
    if (mode === 'tank') {
      tankSpawns.forEach((sp, i) => {
        const rig = buildTankModel(sp.team, this.textures);
        const gy = getTerrainHeight(mapId, sp.x, sp.z);
        rig.root.position.set(sp.x, gy, sp.z);
        rig.root.rotation.y = sp.yaw;
        this.worldGroup.add(rig.root);
        this.worldDisposables.push(...rig.materials);
        this.tanks.push({
          id: i + 1,
          team: sp.team,
          x: sp.x,
          y: gy,
          z: sp.z,
          hullYaw: sp.yaw,
          turretYaw: 0,
          barrelPitch: 0,
          barrelRecoil: 0,
          hp: TANK_MAX_HP,
          maxHp: TANK_MAX_HP,
          alive: true,
          respawnTimer: 0,
          isPlayerDriven: false,
          driverBotId: -1,
          cannonCooldown: 0,
          mgCooldown: 0,
          mgHeat: 0,
          aiFireCooldown: 1.5 + rand() * 2,
          aiTargetFlag: Math.min(flagDefs.length - 1, sp.team === 'allies' ? 1 : Math.max(0, flagDefs.length - 2)),
          flashTimer: 0,
          wreckCollider: null,
          rig,
        });
      });
    }

    // Spawn balanced Infantry Bots using ai.ts role management
    const createTeam = (team: Team, count: number) => {
      const names = team === 'allies' ? ALLIED_NAMES : AXIS_NAMES;
      for (let i = 0; i < count; i++) {
        const role = assignBotRole(i, mode === 'tank');
        const weaponId: WeaponId =
          role === 'antitank'
            ? 'bazooka'
            : role === 'marksman'
              ? team === 'allies' ? 'm1garand' : 'kar98k'
              : role === 'flanker'
                ? team === 'allies' ? 'thompson' : 'mp40'
                : team === 'allies' ? 'm1919' : 'mg42';

        const rig = buildSoldierModel(team, this.textures, role === 'antitank');
        this.worldGroup.add(rig.root);
        this.worldDisposables.push(...rig.materials);
        const bot: BotActor = {
          id: this.bots.length + 1,
          name: names[i % names.length],
          team,
          role,
          weaponId,
          x: 0,
          y: 0,
          z: 0,
          vy: 0,
          yaw: team === 'allies' ? -Math.PI / 2 : Math.PI / 2,
          hp: INFANTRY_MAX_HP,
          maxHp: INFANTRY_MAX_HP,
          alive: true,
          respawnTimer: 0,
          fireCooldown: 0.6 + rand() * 1.4,
          targetFlagIdx: Math.floor(rand() * Math.max(1, this.flags.length)),
          strafeDir: rand() < 0.5 ? -1 : 1,
          strafeTimer: 1.5 + rand() * 2,
          walkPhase: rand() * Math.PI * 2,
          flashTimer: 0,
          koTimer: 0,
          inTankId: -1,
          rig,
        };
        this.respawnBot(bot, cfg, rand);
        this.bots.push(bot);
      }
    };

    createTeam('allies', 9);
    createTeam('axis', 10);

    // Position player preview cleanly facing center landmark
    this.player.x = this.activeAlliedHQ.x + 8;
    this.player.z = this.activeAlliedHQ.z;
    this.player.y = getTerrainHeight(mapId, this.player.x, this.player.z);
    this.player.yaw = -Math.PI / 2;
    this.player.pitch = 0;
  }

  private respawnBot(bot: BotActor, _cfg: MapConfig, rand = Math.random): void {
    const owned = this.flags.filter((f) => f.owner === bot.team);
    const anchor =
      owned.length > 0 && rand() < 0.55
        ? owned[Math.floor(rand() * owned.length)]
        : bot.team === 'allies'
          ? this.activeAlliedHQ
          : this.activeAxisHQ;
    let rawX = anchor.x + (rand() - 0.5) * 20;
    let rawZ = anchor.z + (rand() - 0.5) * 20;
    if (this.player.alive && Math.hypot(rawX - this.player.x, rawZ - this.player.z) < 8) {
      rawX += (rawX >= this.player.x ? 1 : -1) * 10;
      rawZ += (rawZ >= this.player.z ? 1 : -1) * 8;
    }
    const ground = getTerrainHeight(this.mapId, rawX, rawZ);
    const resolved = resolveHorizontalCollisions(rawX, ground, rawZ, 0.75, 2.2, this.colliders);
    bot.x = resolved.x;
    bot.z = resolved.z;
    bot.y = getTerrainHeight(this.mapId, bot.x, bot.z);
    bot.vy = 0;
    bot.hp = bot.maxHp;
    bot.alive = true;
    bot.inTankId = -1;
    bot.koTimer = 0;
    bot.flashTimer = 0;
    bot.rig.root.visible = true;
    bot.rig.body.rotation.set(0, 0, 0);
    bot.rig.root.position.set(bot.x, bot.y, bot.z);
    bot.targetFlagIdx = chooseBestFlagForBot(
      bot.x,
      bot.z,
      bot.team,
      bot.role,
      this.flags.map((f, idx) => ({ idx, x: f.x, z: f.z, owner: f.owner })),
    );
  }

  private applyFlagColor(rig: FlagRig, owner: FlagOwner): void {
    const hex = owner === 'allies' ? 0x4a90d9 : owner === 'axis' ? 0xd9534f : 0xe6e0cf;
    rig.clothMat.color.setHex(hex);
    (rig.poleRing.material as THREE.MeshBasicMaterial).color.setHex(hex);
  }

  private updateViewmodel(category: WeaponSpec['category']): void {
    if (this.viewmodelCategory === category && this.viewmodelCurrent) return;
    if (this.viewmodelCurrent) {
      this.viewmodelRoot.remove(this.viewmodelCurrent.group);
      this.viewmodelCurrent.dispose();
    }
    this.viewmodelCategory = category;
    this.viewmodelCurrent = buildViewmodel(category);
    this.viewmodelRoot.add(this.viewmodelCurrent.group);
  }

  // ===== Public Control API called by React UI =====

  public setModeAndMap(mode: GameMode, mapId: MapId): void {
    const changed = mode !== this.mode || mapId !== this.mapId || this.activeCustomMap !== null;
    this.mode = mode;
    this.mapId = mapId;
    this.activeCustomMap = null;
    if (changed) {
      this.loadWorld(mapId, mode, null);
    }
    if (mode === 'simple' && this.player.selectedClass === 'tank') {
      this.player.selectedClass = 'assault';
      this.player.selectedVariant = 'thompson';
    }
    this.emitHud();
  }

  public openDeployScreen(): void {
    this.sound.unlock();
    this.sound.updatePropHum(false, 0, 0);
    this.phase = 'deploy';
    document.body.dataset.state = 'deploy';
    this.exitPointerLock();
    this.clearInputs();
    this.emitHud();
  }

  public setAircraft(id: AircraftId): void {
    this.player.selectedAircraft = id;
    this.emitHud();
  }

  public cyclePlaneView(): void {
    if (this.phase !== 'playing' || !this.player.alive || this.player.planeId === -1) return;
    this.player.planeViewMode = nextPlaneViewMode(this.player.planeViewMode);
    this.player.isAds = this.player.planeViewMode === 'sight';
    this.emitHud();
  }

  public setTouchBoost(held: boolean): void {
    this.touchBoostHeld = held;
  }

  public setLoadout(weaponClass: WeaponClass, variant?: WeaponId): void {
    const opt = LOADOUT_CLASSES.find((c) => c.id === weaponClass) ?? LOADOUT_CLASSES[0];
    this.player.selectedClass = opt.id;
    if (variant && opt.variants.includes(variant)) {
      this.player.selectedVariant = variant;
    } else if (!opt.variants.includes(this.player.selectedVariant)) {
      this.player.selectedVariant = opt.variants[0];
    }
    this.emitHud();
  }

  public setSpawnPoint(spawn: 'HQ' | 'A' | 'B' | 'C' | 'D' | 'E'): void {
    this.player.selectedSpawn = spawn;
    this.emitHud();
  }

  public loadCustomMap(customMap: CustomMapData, mode: GameMode): void {
    this.mode = mode;
    this.mapId = customMap.baseMapId;
    this.activeCustomMap = customMap;
    this.phase = 'deploy';
    document.body.dataset.state = 'deploy';
    this.editorGroup.visible = false;
    this.loadWorld(customMap.baseMapId, mode, customMap);
    this.openDeployScreen();
  }

  public enterEditor(draft: CustomMapData): void {
    this.sound.unlock();
    this.exitPointerLock();
    this.clearInputs();
    this.phase = 'editor';
    document.body.dataset.state = 'editor';
    this.editorDraft = {
      ...draft,
      objects: draft.objects.map((o) => ({ ...o })),
    };
    this.editorSelectedId = null;
    this.editorCamTarget.set(0, 0, 0);
    this.editorZoom = 210;
    this.editorGroup.visible = true;
    this.viewmodelRoot.visible = false;
    if (this.weatherPoints) this.weatherPoints.visible = false;
    this.loadWorld(draft.baseMapId, this.mode, null);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = 750;
      this.scene.fog.far = 1850;
    }
    if (this.weatherPoints) this.weatherPoints.visible = false;
    this.camera.position.set(0, this.editorZoom * 0.92, this.editorZoom * 0.78);
    this.camera.lookAt(0, 0, 0);
    this.rebuildEditorMeshes();
    this.emitHud();
  }

  public exitEditor(): void {
    this.clearEditorMeshes();
    this.editorGroup.visible = false;
    this.editorSelectedId = null;
    this.editorDraft = null;
    this.applyAtmosphereImmediate(this.settings.timeOfDay);
    this.configureWeather(MAPS[this.mapId].weather);
    this.returnToTitle();
  }

  public setEditorTool(tool: EditorObjectType | 'select'): void {
    this.editorTool = tool;
  }

  public setEditorDraftChangeCallback(cb: ((draft: CustomMapData) => void) | null): void {
    this.editorOnDraftChange = cb;
  }

  public setEditorDraftMeta(baseMapId: MapId, timeOfDay: TimeOfDay, name?: string): void {
    if (!this.editorDraft) return;
    const mapChanged = this.editorDraft.baseMapId !== baseMapId;
    this.editorDraft.baseMapId = baseMapId;
    this.editorDraft.timeOfDay = timeOfDay;
    if (name !== undefined) this.editorDraft.name = name;
    this.editorDraft.updatedAt = Date.now();
    if (mapChanged) {
      this.loadWorld(baseMapId, this.mode, null);
      this.rebuildEditorMeshes();
    } else {
      this.applyAtmosphereImmediate(timeOfDay);
    }
    this.notifyEditorChange();
  }

  public setEditorObjects(objects: EditorObject[]): void {
    if (!this.editorDraft) return;
    this.editorDraft.objects = objects.map((o) => ({ ...o }));
    this.editorDraft.updatedAt = Date.now();
    this.editorSelectedId = null;
    this.rebuildEditorMeshes();
    this.notifyEditorChange();
  }

  public rotateSelectedEditorObject(deltaRad: number): void {
    if (!this.editorDraft || !this.editorSelectedId) return;
    const obj = this.editorDraft.objects.find((o) => o.id === this.editorSelectedId);
    if (!obj) return;
    obj.rotY += deltaRad;
    const entry = this.editorMeshes.get(obj.id);
    if (entry) {
      entry.group.rotation.y = obj.rotY;
      snapObjectToTerrain(entry.group, this.editorDraft.baseMapId, obj.x, obj.z, 0.4);
    }
    this.editorDraft.updatedAt = Date.now();
    this.notifyEditorChange();
  }

  public deleteSelectedEditorObject(): void {
    if (!this.editorDraft || !this.editorSelectedId) return;
    this.editorDraft.objects = this.editorDraft.objects.filter((o) => o.id !== this.editorSelectedId);
    this.removeEditorMesh(this.editorSelectedId);
    this.editorSelectedId = null;
    this.editorSelectRing.visible = false;
    this.editorDraft.updatedAt = Date.now();
    this.notifyEditorChange();
  }

  public zoomEditor(delta: number): void {
    this.editorZoom = THREE.MathUtils.clamp(this.editorZoom + delta, 55, 380);
  }

  public getEditorDraft(): CustomMapData | null {
    if (!this.editorDraft) return null;
    return {
      ...this.editorDraft,
      objects: this.editorDraft.objects.map((o) => ({ ...o })),
    };
  }

  private notifyEditorChange(): void {
    if (this.editorDraft && this.editorOnDraftChange) {
      this.editorOnDraftChange(this.getEditorDraft()!);
    }
    this.emitHud();
  }

  private clearEditorMeshes(): void {
    this.editorMeshes.forEach((m) => {
      this.editorGroup.remove(m.group);
      m.disposables.forEach((d) => d.dispose());
    });
    this.editorMeshes.clear();
    if (this.editorGrid) {
      this.editorGroup.remove(this.editorGrid);
      this.editorGrid.geometry.dispose();
      (this.editorGrid.material as THREE.Material).dispose();
      this.editorGrid = null;
    }
    this.editorSelectRing.visible = false;
  }

  private rebuildEditorGrid(mapId: MapId): void {
    if (this.editorGrid) {
      this.editorGroup.remove(this.editorGrid);
      this.editorGrid.geometry.dispose();
      (this.editorGrid.material as THREE.Material).dispose();
      this.editorGrid = null;
    }
    const verts: number[] = [];
    const half = 280;
    const step = 40;
    const seg = 10;
    for (let x = -half; x <= half; x += step) {
      for (let z = -half; z < half; z += seg) {
        const y0 = getTerrainHeight(mapId, x, z) + 0.45;
        const y1 = getTerrainHeight(mapId, x, z + seg) + 0.45;
        verts.push(x, y0, z, x, y1, z + seg);
      }
    }
    for (let z = -half; z <= half; z += step) {
      for (let x = -half; x < half; x += seg) {
        const y0 = getTerrainHeight(mapId, x, z) + 0.45;
        const y1 = getTerrainHeight(mapId, x + seg, z) + 0.45;
        verts.push(x, y0, z, x + seg, y1, z);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xf4ecd0,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.editorGrid = new THREE.LineSegments(geo, mat);
    this.editorGroup.add(this.editorGrid);
  }

  private removeEditorMesh(id: string): void {
    const entry = this.editorMeshes.get(id);
    if (!entry) return;
    this.editorGroup.remove(entry.group);
    entry.disposables.forEach((d) => d.dispose());
    this.editorMeshes.delete(id);
  }

  private rebuildEditorMeshes(): void {
    this.clearEditorMeshes();
    if (!this.editorDraft) return;
    this.rebuildEditorGrid(this.editorDraft.baseMapId);
    const cfg = MAPS[this.editorDraft.baseMapId];
    for (const obj of this.editorDraft.objects) {
      const built = buildEditorPropMesh(obj.type, cfg, this.textures);
      built.group.userData.editorId = obj.id;
      built.group.rotation.y = obj.rotY;
      snapObjectToTerrain(built.group, this.editorDraft.baseMapId, obj.x, obj.z, 0.4);
      this.editorGroup.add(built.group);
      this.editorMeshes.set(obj.id, { group: built.group, disposables: built.disposables });
    }
    this.syncEditorSelectRing();
  }

  private syncEditorSelectRing(): void {
    if (!this.editorDraft || !this.editorSelectedId) {
      this.editorSelectRing.visible = false;
      return;
    }
    const obj = this.editorDraft.objects.find((o) => o.id === this.editorSelectedId);
    if (!obj) {
      this.editorSelectRing.visible = false;
      return;
    }
    this.editorSelectRing.visible = true;
    this.editorSelectRing.position.set(obj.x, getTerrainHeight(this.editorDraft.baseMapId, obj.x, obj.z) + 0.35, obj.z);
  }

  private getEditorHitPoint(clientX: number, clientY: number): THREE.Vector3 | null {
    if (!this.terrainMesh) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.editorRaycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hits = this.editorRaycaster.intersectObject(this.terrainMesh);
    return hits.length > 0 ? hits[0].point : null;
  }

  private pickEditorObject(clientX: number, clientY: number): string | null {
    const hit = this.getEditorHitPoint(clientX, clientY);
    if (!hit || !this.editorDraft) return null;
    let bestId: string | null = null;
    let bestDist = 7.5;
    for (const o of this.editorDraft.objects) {
      const d = Math.hypot(o.x - hit.x, o.z - hit.z);
      if (d < bestDist) {
        bestDist = d;
        bestId = o.id;
      }
    }
    return bestId;
  }

  public deployPlayer(requestLock = true, fromUserGesture = true): void {
    if (fromUserGesture) this.sound.unlock();
    if (isAirMode(this.mode)) {
      this.deployPlayerInPlane(requestLock);
      return;
    }
    const opt = LOADOUT_CLASSES.find((c) => c.id === this.player.selectedClass) ?? LOADOUT_CLASSES[0];

    this.player.primaryId = this.player.selectedVariant;
    const primarySpec = WEAPONS[this.player.primaryId];
    this.player.hasBazooka = opt.hasBazooka;
    this.player.activeSlot = 'primary';
    this.player.ammo = {
      primary: primarySpec.magSize,
      primaryReserve: primarySpec.reserveAmmo,
      secondary: WEAPONS.m1911.magSize,
      secondaryReserve: WEAPONS.m1911.reserveAmmo,
      bazooka: WEAPONS.bazooka.magSize,
      bazookaReserve: WEAPONS.bazooka.reserveAmmo,
    };
    this.player.grenades = MAX_GRENADES;
    this.player.reloadTimer = 0;
    this.player.fireCooldown = 0;
    this.player.stance = 'stand';
    this.player.eyeHeight = getStanceParams('stand').eyeHeight;
    this.player.isAds = false;
    this.adsToggled = false;
    this.player.damageFlash = 0;
    this.player.hitmarker = 0;
    this.player.deadCountdown = 0;
    this.player.alive = true;
    this.player.hp = INFANTRY_MAX_HP;
    this.player.maxHp = INFANTRY_MAX_HP;
    this.player.tankId = -1;
    this.player.tankViewMode = 'outside';
    this.player.vx = 0;
    this.player.vz = 0;

    let anchor = { x: this.activeAlliedHQ.x - 10, z: this.activeAlliedHQ.z };
    if (this.player.selectedSpawn !== 'HQ') {
      const f = this.flags.find((fl) => fl.id === this.player.selectedSpawn && fl.owner === 'allies');
      if (f) anchor = { x: f.x - 10, z: f.z + 6 };
    }
    const rawX = anchor.x + (Math.random() - 0.5) * 4;
    const rawZ = anchor.z + (Math.random() - 0.5) * 4;
    const gy = getTerrainHeight(this.mapId, rawX, rawZ);
    const col = resolveHorizontalCollisions(rawX, gy, rawZ, 0.72, 2.3, this.colliders);
    this.player.x = col.x;
    this.player.z = col.z;
    this.player.y = getTerrainHeight(this.mapId, col.x, col.z);
    this.player.vy = 0;
    this.player.grounded = true;
    this.player.yaw = Math.atan2(-(0 - this.player.x), -(0 - this.player.z));
    this.player.pitch = 0;

    if (opt.isTank && this.mode === 'tank' && this.player.alliedTankRespawnCd <= 0) {
      let tank = this.tanks.find((t) => t.team === 'allies' && t.alive && !t.isPlayerDriven);
      if (!tank) {
        tank = this.tanks.find((t) => t.team === 'allies');
        if (tank) {
          this.respawnTank(tank, this.activeAlliedHQ.x + 20, this.activeAlliedHQ.z);
        }
      }
      if (tank) {
        if (tank.driverBotId !== -1) {
          const prevBot = this.bots.find((b) => b.id === tank!.driverBotId);
          if (prevBot) {
            prevBot.inTankId = -1;
            prevBot.rig.root.visible = true;
          }
          tank.driverBotId = -1;
        }
        tank.isPlayerDriven = true;
        tank.rig.root.visible = true;
        this.player.tankId = tank.id;
        this.player.tankViewMode = 'outside';
        this.player.hp = tank.hp;
        this.player.maxHp = tank.maxHp;
        this.player.x = tank.x;
        this.player.y = tank.y;
        this.player.z = tank.z;
        this.player.yaw = tank.hullYaw + tank.turretYaw;
        const vp = getTankViewParams('outside', this.settings.fov);
        const snapX = tank.x + Math.sin(this.player.yaw) * vp.camDist;
        const snapZ = tank.z + Math.cos(this.player.yaw) * vp.camDist;
        const snapY = Math.max(tank.y + vp.camHeight, getTerrainHeight(this.mapId, snapX, snapZ) + 1.5);
        this.camera.position.set(snapX, snapY, snapZ);
        this.camera.rotation.set(this.player.pitch + vp.pitchOffset, this.player.yaw, 0, 'YXZ');
        this.camera.fov = vp.fov;
        this.camera.updateProjectionMatrix();
      }
    }

    this.updateViewmodel(primarySpec.category);
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.clearInputs();
    if (requestLock && !this.settings.showTouchControls) {
      this.requestPointerLock();
    }
    this.emitHud();
  }

  public startQuickMatch(autostart = false): void {
    if (autostart) {
      this.deployPlayer(false, false);
    } else {
      this.sound.unlock();
      this.openDeployScreen();
    }
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.clearInputs();
    if (!this.settings.showTouchControls) {
      this.requestPointerLock();
    }
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    document.body.dataset.state = 'paused';
    this.sound.updatePropHum(false, 0, 0);
    this.exitPointerLock();
    this.clearInputs();
    this.emitHud();
  }

  public returnToTitle(): void {
    this.phase = 'title';
    document.body.dataset.state = 'title';
    this.sound.updatePropHum(false, 0, 0);
    this.editorGroup.visible = false;
    this.exitPointerLock();
    this.clearInputs();
    this.player.alive = false;
    this.player.tankId = -1;
    this.player.planeId = -1;
    this.activeCustomMap = null;
    this.loadWorld(this.mapId, this.mode, null);
    this.emitHud();
  }

  public restartMatch(): void {
    this.player.kills = 0;
    this.player.deaths = 0;
    this.player.tankKills = 0;
    this.player.captures = 0;
    this.player.score = 0;
    this.loadWorld(this.mapId, this.mode, this.activeCustomMap);
    this.openDeployScreen();
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    const prevQuality = this.settings.quality;
    const prevTod = this.settings.timeOfDay;
    const prevWeather = this.settings.weatherEnabled;
    this.settings = { ...this.settings, ...partial };
    this.sound.setVolume(this.settings.volume, this.settings.muted);
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = this.settings.quality !== 'low';
      const dprCap = this.settings.quality === 'high' ? 2 : this.settings.quality === 'medium' ? 1.5 : 1;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    }
    if (prevTod !== this.settings.timeOfDay) {
      this.applyAtmosphereImmediate(this.settings.timeOfDay);
    }
    if (prevWeather !== this.settings.weatherEnabled) {
      this.configureWeather(MAPS[this.mapId].weather);
    }
    if (prevQuality !== this.settings.quality && this.phase === 'title') {
      this.loadWorld(this.mapId, this.mode, this.activeCustomMap);
    }
    this.emitHud();
  }

  // ===== Actions triggered by keyboard or mobile buttons =====

  public toggleStance(): void {
    if (this.phase !== 'playing' || !this.player.alive || this.player.tankId !== -1) return;
    this.player.stance = nextStance(this.player.stance);
    this.emitHud();
  }

  public cycleTankView(): void {
    if (this.phase !== 'playing' || !this.player.alive || this.player.tankId === -1) return;
    this.player.tankViewMode = nextTankViewMode(this.player.tankViewMode);
    this.player.isAds = this.player.tankViewMode === 'scope';
    this.emitHud();
  }

  public triggerJump(): void {
    if (this.phase !== 'playing' || !this.player.alive || this.player.tankId !== -1) return;
    if (this.player.stance !== 'stand') {
      this.player.stance = 'stand';
    }
    this.player.jumpBuffer = 0.14;
  }

  public triggerReload(): void {
    if (this.phase !== 'playing' || !this.player.alive || this.player.tankId !== -1) return;
    if (this.player.reloadTimer > 0) return;
    const spec = this.getActiveWeaponSpec();
    const { mag, reserve } = this.getActiveAmmo();
    if (mag >= spec.magSize || reserve <= 0) return;
    this.player.reloadTimer = spec.reloadTime;
    this.player.reloadDuration = spec.reloadTime;
    this.sound.playReload();
    this.emitHud();
  }

  public triggerGrenade(): void {
    if (this.phase !== 'playing' || !this.player.alive || this.player.tankId !== -1) return;
    if (this.player.grenades <= 0) return;
    this.player.grenades--;
    this.sound.unlock();
    const dir = _v1.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const speed = 26;
    this.spawnProjectile({
      kind: 'grenade',
      team: 'allies',
      ownerIsPlayer: true,
      ownerName: 'You',
      weaponLabel: 'Grenade',
      x: this.camera.position.x + dir.x * 1.1,
      y: this.camera.position.y + dir.y * 0.7 + 0.1,
      z: this.camera.position.z + dir.z * 1.1,
      vx: dir.x * speed,
      vy: dir.y * speed + 7.2,
      vz: dir.z * speed,
      maxLife: 2.3,
      damage: 180,
      tankDamage: 120,
      splashRadius: 11.5,
    });
    this.emitHud();
  }

  public switchSlot(slot: WeaponSlotKind): void {
    if (this.phase !== 'playing' || !this.player.alive || this.player.tankId !== -1) return;
    if (slot === 'bazooka' && !this.player.hasBazooka) return;
    if (this.player.activeSlot === slot) return;
    this.player.activeSlot = slot;
    this.player.reloadTimer = 0;
    this.player.isAds = false;
    this.adsToggled = false;
    this.updateViewmodel(this.getActiveWeaponSpec().category);
    this.emitHud();
  }

  public toggleAds(): void {
    if (this.phase !== 'playing' || !this.player.alive) return;
    if (this.player.tankId !== -1) {
      this.cycleTankView();
      return;
    }
    this.adsToggled = !this.adsToggled;
    this.player.isAds = this.adsToggled;
    this.emitHud();
  }

  public toggleTankEntry(): void {
    if (this.phase !== 'playing' || !this.player.alive || this.mode !== 'tank') return;
    if (this.player.tankId !== -1) {
      const tank = this.tanks.find((t) => t.id === this.player.tankId);
      if (tank) {
        tank.isPlayerDriven = false;
        const exitX = tank.x + Math.cos(tank.hullYaw) * 4.2;
        const exitZ = tank.z - Math.sin(tank.hullYaw) * 4.2;
        const gy = getTerrainHeight(this.mapId, exitX, exitZ);
        const col = resolveHorizontalCollisions(exitX, gy, exitZ, 0.72, 2.2, this.colliders);
        this.player.x = col.x;
        this.player.z = col.z;
        this.player.y = getTerrainHeight(this.mapId, col.x, col.z);
        this.player.hp = INFANTRY_MAX_HP;
        this.player.maxHp = INFANTRY_MAX_HP;
      }
      this.player.tankId = -1;
      this.player.tankViewMode = 'outside';
      this.player.isAds = false;
      this.viewmodelRoot.visible = true;
      this.emitHud();
      return;
    }

    const near = this.tanks.find(
      (t) =>
        t.team === 'allies' &&
        t.alive &&
        !t.isPlayerDriven &&
        Math.hypot(t.x - this.player.x, t.z - this.player.z) < 9,
    );
    if (near) {
      if (near.driverBotId !== -1) {
        const bot = this.bots.find((b) => b.id === near.driverBotId);
        if (bot) {
          bot.inTankId = -1;
          bot.rig.root.visible = true;
        }
        near.driverBotId = -1;
      }
      near.isPlayerDriven = true;
      this.player.tankId = near.id;
      this.player.tankViewMode = 'outside';
      this.player.isAds = false;
      this.player.hp = near.hp;
      this.player.maxHp = near.maxHp;
      this.player.yaw = near.hullYaw + near.turretYaw;
      this.viewmodelRoot.visible = false;
      const vp = getTankViewParams('outside', this.settings.fov);
      const snapX = near.x + Math.sin(this.player.yaw) * vp.camDist;
      const snapZ = near.z + Math.cos(this.player.yaw) * vp.camDist;
      const snapY = Math.max(near.y + vp.camHeight, getTerrainHeight(this.mapId, snapX, snapZ) + 1.5);
      this.camera.position.set(snapX, snapY, snapZ);
      this.camera.rotation.set(this.player.pitch + vp.pitchOffset, this.player.yaw, 0, 'YXZ');
      this.camera.fov = vp.fov;
      this.camera.updateProjectionMatrix();
      this.emitHud();
    }
  }

  public setTouchMove(dx: number, dy: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(dx, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(dy, -1, 1);
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing' || !this.player.alive) return;
    if (this.player.planeId !== -1) {
      const plane = this.planes.find((p) => p.id === this.player.planeId && p.alive && !p.crashing);
      if (plane) {
        const vp = getPlaneViewParams(this.player.planeViewMode, this.settings.fov);
        const sens = 0.0022 * this.settings.sensitivity * vp.sensMult;
        const ySign = this.settings.invertY ? -1 : 1;
        plane.yaw -= dx * sens;
        plane.pitch = clampPlanePitch(plane.pitch - dy * sens * ySign);
        plane.roll = computeAutoLevelRoll(plane.roll, THREE.MathUtils.clamp(-dx * 0.08, -1, 1), 0.045);
        this.player.yaw = plane.yaw;
        this.player.pitch = plane.pitch;
      }
      return;
    }
    const inTank = this.player.tankId !== -1;
    const viewMult = inTank ? getTankViewParams(this.player.tankViewMode, this.settings.fov).sensMult : (this.player.isAds ? 0.58 : 1.0);
    const sens = 0.0024 * this.settings.sensitivity * viewMult;
    const ySign = this.settings.invertY ? -1 : 1;
    this.player.yaw -= dx * sens;
    const nextPitch = this.player.pitch - dy * sens * ySign;
    this.player.pitch = inTank
      ? clampTankPitch(nextPitch)
      : THREE.MathUtils.clamp(nextPitch, -1.42, 1.42);
    // Smooth weapon sway accumulation
    this.player.swayX = THREE.MathUtils.clamp(this.player.swayX - dx * 0.0005, -0.055, 0.055);
    this.player.swayY = THREE.MathUtils.clamp(this.player.swayY + dy * 0.0005, -0.04, 0.04);
  }

  public setTouchFire(held: boolean): void {
    if (held && !this.touchFireHeld) {
      this.sound.unlock();
      this.fireJustPressed = true;
    }
    this.touchFireHeld = held;
  }

  public requestPointerLock(): void {
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock && document.pointerLockElement !== el) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // Ignore pointer lock refusal in iframes/mobile
    }
  }

  private exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  private clearInputs(): void {
    this.keys.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.touchFireHeld = false;
    this.touchBoostHeld = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.isDraggingLook = false;
    this.editorDraggingPan = false;
    this.editorDraggingObj = false;
  }

  // ===== Event Listeners =====

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.openDeployScreen();
      }
      return;
    }
    if (this.phase === 'editor') {
      if (code === 'Delete' || code === 'Backspace') this.deleteSelectedEditorObject();
      else if (code === 'KeyQ') this.rotateSelectedEditorObject(Math.PI / 4);
      else if (code === 'KeyE') this.rotateSelectedEditorObject(-Math.PI / 4);
      else if (code === 'Equal' || code === 'NumpadAdd') this.zoomEditor(-18);
      else if (code === 'Minus' || code === 'NumpadSubtract') this.zoomEditor(18);
      this.keys.add(code);
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }
    if (code === 'KeyM') {
      this.updateSettings({ muted: !this.settings.muted });
      return;
    }
    if (this.phase !== 'playing') return;

    if (!e.repeat) {
      if (this.player.planeId !== -1) {
        if (code === 'KeyV') this.cyclePlaneView();
        else if (code === 'Space' || code === 'KeyG') this.triggerPlaneOrdnance();
      } else {
        if (code === 'KeyC') this.toggleStance();
        else if (code === 'KeyV') this.cycleTankView();
        else if (code === 'Space') this.triggerJump();
        else if (code === 'KeyR') this.triggerReload();
        else if (code === 'KeyG') this.triggerGrenade();
        else if (code === 'KeyF') this.toggleTankEntry();
        else if (code === 'Digit1') this.switchSlot('primary');
        else if (code === 'Digit2') this.switchSlot('secondary');
        else if (code === 'Digit3') this.switchSlot('bazooka');
        else if (code === 'KeyQ') this.toggleAds();
      }
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.target !== this.renderer.domElement) return;
    if (this.phase === 'editor' && this.editorDraft) {
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      if (e.button === 2 || e.button === 1) {
        this.editorDraggingPan = true;
        return;
      }
      if (this.editorTool === 'select') {
        const picked = this.pickEditorObject(e.clientX, e.clientY);
        this.editorSelectedId = picked;
        this.syncEditorSelectRing();
        if (picked) this.editorDraggingObj = true;
        else this.editorDraggingPan = true;
        this.emitHud();
      } else {
        const pt = this.getEditorHitPoint(e.clientX, e.clientY);
        if (pt) {
          const cx = THREE.MathUtils.clamp(pt.x, -275, 275);
          const cz = THREE.MathUtils.clamp(pt.z, -275, 275);
          // Replace unique HQs or named Flags if placed again
          const unique = this.editorTool === 'hq-allies' || this.editorTool === 'hq-axis' || this.editorTool.startsWith('flag-');
          if (unique) {
            const existing = this.editorDraft.objects.find((o) => o.type === this.editorTool);
            if (existing) {
              existing.x = cx;
              existing.z = cz;
              const m = this.editorMeshes.get(existing.id);
              if (m) snapObjectToTerrain(m.group, this.editorDraft.baseMapId, cx, cz, 0.4);
              this.editorSelectedId = existing.id;
              this.syncEditorSelectRing();
              this.notifyEditorChange();
              return;
            }
          }
          const newObj: EditorObject = {
            id: `obj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            type: this.editorTool,
            x: cx,
            z: cz,
            rotY: 0,
          };
          this.editorDraft.objects.push(newObj);
          const built = buildEditorPropMesh(newObj.type, MAPS[this.editorDraft.baseMapId], this.textures);
          built.group.userData.editorId = newObj.id;
          snapObjectToTerrain(built.group, this.editorDraft.baseMapId, cx, cz, 0.4);
          this.editorGroup.add(built.group);
          this.editorMeshes.set(newObj.id, { group: built.group, disposables: built.disposables });
          this.editorSelectedId = newObj.id;
          this.syncEditorSelectRing();
          this.notifyEditorChange();
        }
      }
      return;
    }

    if (this.phase !== 'playing') return;
    this.sound.unlock();
    if (!this.pointerLocked && !this.settings.showTouchControls) {
      this.requestPointerLock();
      this.isDraggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }
    if (e.button === 0) {
      this.mouseDown = true;
      this.fireJustPressed = true;
    } else if (e.button === 2) {
      if (this.player.tankId !== -1) {
        this.cycleTankView();
      } else {
        this.rightMouseDown = true;
        this.player.isAds = true;
        this.emitHud();
      }
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (this.phase === 'editor') {
      if (this.editorDraggingObj) this.notifyEditorChange();
      this.editorDraggingPan = false;
      this.editorDraggingObj = false;
      return;
    }
    if (e.button === 0) this.mouseDown = false;
    else if (e.button === 2) {
      this.rightMouseDown = false;
      if (this.player.tankId === -1) {
        this.player.isAds = this.adsToggled;
        this.emitHud();
      }
    }
    this.isDraggingLook = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase === 'editor' && this.editorDraft) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      if (this.editorDraggingPan) {
        const scale = this.editorZoom * 0.0022;
        this.editorCamTarget.x = THREE.MathUtils.clamp(this.editorCamTarget.x - dx * scale, -260, 260);
        this.editorCamTarget.z = THREE.MathUtils.clamp(this.editorCamTarget.z - dy * scale, -260, 260);
      } else if (this.editorDraggingObj && this.editorSelectedId) {
        const pt = this.getEditorHitPoint(e.clientX, e.clientY);
        if (pt) {
          const obj = this.editorDraft.objects.find((o) => o.id === this.editorSelectedId);
          if (obj) {
            obj.x = THREE.MathUtils.clamp(pt.x, -275, 275);
            obj.z = THREE.MathUtils.clamp(pt.z, -275, 275);
            const m = this.editorMeshes.get(obj.id);
            if (m) snapObjectToTerrain(m.group, this.editorDraft.baseMapId, obj.x, obj.z, 0.4);
            this.syncEditorSelectRing();
          }
        }
      }
      return;
    }
    if (this.phase !== 'playing') return;
    if (this.pointerLocked) {
      this.addLookDelta(e.movementX, e.movementY);
    } else if (this.isDraggingLook) {
      this.addLookDelta(e.clientX - this.lastDragX, e.clientY - this.lastDragY);
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase === 'editor') {
      e.preventDefault();
      this.zoomEditor(e.deltaY * 0.14);
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing' || this.phase === 'editor') e.preventDefault();
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onBlur = () => {
    this.clearInputs();
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth || 1280;
    const h = this.container.clientHeight || window.innerHeight || 720;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(this.container);
    }
  }

  // ===== Simulation Helpers =====

  private getActiveWeaponSpec(): WeaponSpec {
    if (this.player.activeSlot === 'secondary') return WEAPONS.m1911;
    if (this.player.activeSlot === 'bazooka') return WEAPONS.bazooka;
    return WEAPONS[this.player.primaryId];
  }

  private getActiveAmmo(): { mag: number; reserve: number } {
    if (this.player.activeSlot === 'secondary') {
      return { mag: this.player.ammo.secondary, reserve: this.player.ammo.secondaryReserve };
    }
    if (this.player.activeSlot === 'bazooka') {
      return { mag: this.player.ammo.bazooka, reserve: this.player.ammo.bazookaReserve };
    }
    return { mag: this.player.ammo.primary, reserve: this.player.ammo.primaryReserve };
  }

  private setActiveAmmo(mag: number, reserve: number): void {
    if (this.player.activeSlot === 'secondary') {
      this.player.ammo.secondary = mag;
      this.player.ammo.secondaryReserve = reserve;
    } else if (this.player.activeSlot === 'bazooka') {
      this.player.ammo.bazooka = mag;
      this.player.ammo.bazookaReserve = reserve;
    } else {
      this.player.ammo.primary = mag;
      this.player.ammo.primaryReserve = reserve;
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 6,
    scale = 0.25,
    gravity = 16,
    life = 0.55,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = (Math.random() - 0.5) * 2 * speed;
      p.vy = (0.35 + Math.random() * 0.9) * speed;
      p.vz = (Math.random() - 0.5) * 2 * speed;
      p.life = life * (0.6 + Math.random() * 0.7);
      p.maxLife = p.life;
      p.scale = scale * (0.65 + Math.random() * 0.85);
      p.gravity = gravity;
      p.color.setHex(colorHex);
    }
  }

  private spawnTracer(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    colorHex: number,
  ): void {
    const slot = this.tracers.find((t) => !t.active);
    if (!slot) return;
    _v1.set(x1, y1, z1);
    _v2.set(x2, y2, z2);
    const len = _v1.distanceTo(_v2);
    if (len < 0.5) return;
    slot.active = true;
    slot.life = 0.075;
    slot.maxLife = 0.075;
    slot.mesh.visible = true;
    slot.mesh.position.copy(_v1).lerp(_v2, 0.5);
    slot.mesh.scale.set(1, 1, Math.min(len, 180));
    slot.mesh.lookAt(_v2);
    (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
  }

  private spawnProjectile(opts: Omit<Projectile, 'active' | 'life' | 'mesh'>): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.kind = opts.kind;
    slot.team = opts.team;
    slot.ownerIsPlayer = opts.ownerIsPlayer;
    slot.ownerName = opts.ownerName;
    slot.weaponLabel = opts.weaponLabel;
    slot.x = opts.x;
    slot.y = opts.y;
    slot.z = opts.z;
    slot.vx = opts.vx;
    slot.vy = opts.vy;
    slot.vz = opts.vz;
    slot.life = opts.maxLife;
    slot.maxLife = opts.maxLife;
    slot.damage = opts.damage;
    slot.tankDamage = opts.tankDamage;
    slot.splashRadius = opts.splashRadius;
    slot.mesh.visible = true;
    slot.mesh.position.set(opts.x, opts.y, opts.z);
    const mat = slot.mesh.material as THREE.MeshStandardMaterial;
    if (opts.kind === 'grenade') {
      slot.mesh.scale.set(1.05, 1.35, 0.45);
      mat.color.setHex(0x4b5c34);
    } else if (opts.kind === 'shell') {
      slot.mesh.scale.set(0.95, 0.95, 1.7);
      mat.color.setHex(0xffbe55);
    } else if (opts.kind === 'air-bomb') {
      slot.mesh.scale.set(1.35, 1.35, 2.8);
      mat.color.setHex(0x2d322c);
    } else if (opts.kind === 'air-rocket') {
      slot.mesh.scale.set(0.85, 0.85, 2.6);
      mat.color.setHex(0xf2a644);
    } else {
      slot.mesh.scale.set(0.8, 0.8, 1.5);
      mat.color.setHex(0xd47832);
    }
  }

  private addKillFeed(
    killer: string,
    killerTeam: Team,
    victim: string,
    victimTeam: Team,
    weapon: string,
    isHeadshot = false,
  ): void {
    this.killFeed.unshift({
      id: this.killFeedSeq++,
      killer,
      killerTeam,
      victim,
      victimTeam,
      weapon,
      isHeadshot,
      age: 0,
    });
    if (this.killFeed.length > 5) this.killFeed.length = 5;
  }

  private triggerExplosion(p: Projectile): void {
    const distToPlayer = Math.hypot(p.x - this.player.x, p.z - this.player.z);
    const atten = THREE.MathUtils.clamp(1 - distToPlayer / 160, 0.08, 1);
    this.sound.playExplosion(atten);

    this.spawnParticles(p.x, p.y + 0.5, p.z, 22, 0xff9238, 12, 0.55, 6, 0.6);
    this.spawnParticles(p.x, p.y + 0.8, p.z, 18, 0x3b3833, 8.5, 0.95, -2.5, 1.15);
    this.spawnParticles(p.x, p.y + 0.2, p.z, 12, MAPS[this.mapId].groundSlope, 11, 0.32, 22, 0.8);

    if (distToPlayer < 45) {
      this.cameraShake = Math.min(1, this.cameraShake + (1 - distToPlayer / 45) * 0.72);
    }

    // Splash damage vs Infantry Bots
    for (const bot of this.bots) {
      if (!bot.alive || bot.team === p.team) continue;
      const d = Math.hypot(bot.x - p.x, bot.y + 1.0 - p.y, bot.z - p.z);
      const dmg = computeSplashDamage(p.damage, d, p.splashRadius);
      if (dmg > 0) {
        this.damageBot(bot, dmg, p.ownerIsPlayer, p.ownerName, p.team, p.weaponLabel, false);
      }
    }

    // Splash damage vs Air Strike Ground Targets
    for (const gt of this.groundTargets) {
      if (!gt.alive || gt.team === p.team) continue;
      const d = Math.hypot(gt.x - p.x, gt.y + 1.8 - p.y, gt.z - p.z);
      const dmg = computeSplashDamage(p.tankDamage, d, p.splashRadius + 5.5);
      if (dmg > 0) {
        this.damageGroundTarget(gt, dmg, p.ownerIsPlayer, p.ownerName, p.team, p.weaponLabel);
      }
    }

    // Splash damage vs Tanks
    for (const tank of this.tanks) {
      if (!tank.alive || tank.team === p.team) continue;
      const d = Math.hypot(tank.x - p.x, tank.y + 1.4 - p.y, tank.z - p.z);
      const dmg = computeSplashDamage(p.tankDamage, d, p.splashRadius + 2.4);
      if (dmg > 0) {
        this.damageTank(tank, dmg, p.ownerIsPlayer, p.ownerName, p.team, p.weaponLabel);
      }
    }

    // Splash damage vs Player
    if (this.player.alive && (p.team !== 'allies' || p.kind === 'grenade')) {
      const d = Math.hypot(this.player.x - p.x, this.player.y + 1.0 - p.y, this.player.z - p.z);
      // Reduced self-grenade damage so accidental bounces don't insta-frustrate
      const mult = p.ownerIsPlayer ? 0.35 : 1.0;
      const maxD = this.player.tankId !== -1 ? p.tankDamage : p.damage;
      const dmg = Math.round(computeSplashDamage(maxD, d, p.splashRadius) * mult);
      if (dmg > 0) {
        this.damagePlayer(dmg, p.ownerName, p.weaponLabel);
      }
    }
  }

  private damageBot(
    bot: BotActor,
    dmg: number,
    byPlayer: boolean,
    killerName: string,
    killerTeam: Team,
    weaponLabel: string,
    isHeadshot: boolean,
  ): void {
    if (!bot.alive) return;
    bot.hp -= dmg;
    bot.flashTimer = 0.08;
    if (byPlayer) {
      this.player.hitmarker = 1;
      this.player.hitmarkerKill = bot.hp <= 0;
      this.sound.playHitmarker(bot.hp <= 0);
    }
    if (bot.hp <= 0) {
      bot.alive = false;
      bot.hp = 0;
      bot.koTimer = 0.45;
      bot.respawnTimer = 6.5;
      if (bot.team === 'allies') this.alliedTickets = Math.max(0, this.alliedTickets - 1);
      else this.axisTickets = Math.max(0, this.axisTickets - 1);
      if (byPlayer) {
        this.player.kills++;
        this.player.score += isHeadshot ? 125 : 100;
        this.hitstopTimer = 0.04;
      }
      this.addKillFeed(killerName, killerTeam, bot.name, bot.team, weaponLabel, isHeadshot);
      this.spawnParticles(bot.x, bot.y + 1.2, bot.z, 10, bot.team === 'allies' ? 0x6c7c4e : 0x525c61, 4.5, 0.2, 16, 0.55);
    }
  }

  private damageTank(
    tank: TankActor,
    dmg: number,
    byPlayer: boolean,
    killerName: string,
    killerTeam: Team,
    weaponLabel: string,
  ): void {
    if (!tank.alive) return;
    tank.hp -= dmg;
    tank.flashTimer = 0.09;
    if (byPlayer) {
      this.player.hitmarker = 1;
      this.player.hitmarkerKill = tank.hp <= 0;
      this.sound.playHitmarker(tank.hp <= 0);
    }
    if (tank.isPlayerDriven) {
      this.player.hp = Math.max(0, tank.hp);
      this.player.damageFlash = Math.min(1, this.player.damageFlash + 0.35);
      this.cameraShake = Math.min(1, this.cameraShake + 0.32);
    }
    if (tank.hp <= 0) {
      tank.alive = false;
      tank.hp = 0;
      tank.respawnTimer = resetTankCooldown();
      if (tank.team === 'allies') {
        this.player.alliedTankRespawnCd = resetTankCooldown();
        this.alliedTickets = Math.max(0, this.alliedTickets - 5);
      } else {
        this.axisTickets = Math.max(0, this.axisTickets - 5);
      }
      // Big tank explosion + wreck collider
      this.sound.playExplosion(1);
      this.spawnParticles(tank.x, tank.y + 2.0, tank.z, 28, 0xff8c2b, 14, 0.65, 6, 0.75);
      this.spawnParticles(tank.x, tank.y + 2.2, tank.z, 22, 0x262626, 7.5, 1.1, -2.5, 1.3);
      tank.rig.root.visible = false;
      if (tank.wreckCollider) {
        const idx = this.colliders.indexOf(tank.wreckCollider);
        if (idx >= 0) this.colliders.splice(idx, 1);
      }
      tank.wreckCollider = {
        minX: tank.x - 2.3,
        maxX: tank.x + 2.3,
        minY: tank.y,
        maxY: tank.y + 2.6,
        minZ: tank.z - 3.0,
        maxZ: tank.z + 3.0,
        isTankWreck: true,
        tag: 'wreck',
      };
      this.colliders.push(tank.wreckCollider);

      if (byPlayer) {
        this.player.kills++;
        this.player.tankKills++;
        this.player.score += 350;
        this.hitstopTimer = 0.065;
      }
      this.addKillFeed(
        killerName,
        killerTeam,
        tank.team === 'allies' ? 'Sherman Tank' : 'Tiger Tank',
        tank.team,
        weaponLabel,
      );
      if (tank.isPlayerDriven) {
        tank.isPlayerDriven = false;
        this.player.tankId = -1;
        this.killPlayer(killerName, weaponLabel);
      }
    }
  }

  private damagePlayer(dmg: number, attackerName: string, weaponLabel: string): void {
    if (!this.player.alive || this.phase !== 'playing') return;
    if (this.player.tankId !== -1) {
      const tank = this.tanks.find((t) => t.id === this.player.tankId);
      if (tank) {
        this.damageTank(tank, dmg, false, attackerName, 'axis', weaponLabel);
      }
      return;
    }
    this.player.hp -= dmg;
    this.player.outOfCombatTimer = 0;
    this.player.damageFlash = Math.min(1, this.player.damageFlash + Math.min(0.65, dmg / 90));
    this.cameraShake = Math.min(1, this.cameraShake + Math.min(0.45, dmg / 120));
    if (this.player.hp <= 0) {
      this.killPlayer(attackerName, weaponLabel);
    }
  }

  private killPlayer(killerName: string, weaponLabel: string): void {
    this.player.alive = false;
    this.player.hp = 0;
    this.player.deaths++;
    this.alliedTickets = Math.max(0, this.alliedTickets - 1);
    this.player.deadCountdown = 2.0;
    this.player.isAds = false;
    this.adsToggled = false;
    this.exitPointerLock();
    this.addKillFeed(killerName, 'axis', 'You', 'allies', weaponLabel);
    this.emitHud();
  }

  private respawnTank(tank: TankActor, x: number, z: number): void {
    if (tank.wreckCollider) {
      const idx = this.colliders.indexOf(tank.wreckCollider);
      if (idx >= 0) this.colliders.splice(idx, 1);
      tank.wreckCollider = null;
    }
    const gy = getTerrainHeight(this.mapId, x, z);
    tank.x = x;
    tank.z = z;
    tank.y = gy;
    tank.hullYaw = tank.team === 'allies' ? -Math.PI / 2 : Math.PI / 2;
    tank.turretYaw = 0;
    tank.barrelPitch = 0;
    tank.hp = TANK_MAX_HP;
    tank.alive = true;
    tank.respawnTimer = 0;
    tank.rig.root.visible = true;
    tank.rig.root.position.set(x, gy, z);
    tank.rig.root.rotation.y = tank.hullYaw;
  }

  // ===== Firing Hitscan / Projectiles =====

  private firePlayerWeapon(): void {
    if (this.player.tankId !== -1) {
      const tank = this.tanks.find((t) => t.id === this.player.tankId);
      if (tank && tank.cannonCooldown <= 0) {
        tank.cannonCooldown = 2.4;
        tank.barrelRecoil = 0.78;
        tank.rig.muzzlePoint.getWorldPosition(_v1);
        _v2.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
        this.sound.playTankCannon(1);
        this.cameraShake = Math.min(1, this.cameraShake + 0.55);
        this.spawnParticles(_v1.x, _v1.y, _v1.z, 14, 0xffd07a, 8, 0.42, 4, 0.35);
        this.spawnProjectile({
          kind: 'shell',
          team: 'allies',
          ownerIsPlayer: true,
          ownerName: 'You',
          weaponLabel: '75mm Cannon',
          x: _v1.x,
          y: _v1.y,
          z: _v1.z,
          vx: _v2.x * 135,
          vy: _v2.y * 135 + 3.2,
          vz: _v2.z * 135,
          maxLife: 3.5,
          damage: 210,
          tankDamage: 280,
          splashRadius: 9.5,
        });
      }
      return;
    }

    if (this.player.reloadTimer > 0 || this.player.fireCooldown > 0) return;
    const spec = this.getActiveWeaponSpec();
    const ammo = this.getActiveAmmo();
    if (ammo.mag <= 0) {
      this.triggerReload();
      return;
    }
    this.setActiveAmmo(ammo.mag - 1, ammo.reserve);
    this.player.fireCooldown = 60 / spec.rpm;
    this.sound.playGunshot(spec.category, 1);

    const stance = getStanceParams(this.player.stance);
    const spread = (this.player.isAds ? spec.spreadAds : spec.spreadHip) * stance.spreadMult;
    const rx = (Math.random() - 0.5) * 2 * spread;
    const ry = (Math.random() - 0.5) * 2 * spread;

    const dir = _v2.set(rx, ry, -1).applyQuaternion(this.camera.quaternion).normalize();
    const origin = _v1.copy(this.camera.position);

    // Recoil kick
    this.player.recoilPitch += spec.recoilPitch * stance.recoilMult;
    this.player.recoilYaw += (Math.random() - 0.5) * 2 * spec.recoilYaw * stance.recoilMult;
    this.player.viewRecoil = Math.min(1, this.player.viewRecoil + 0.55);
    this.muzzleLight.intensity = 6;
    this.muzzleLight.color.setHex(spec.muzzleColor);
    this.muzzleLightTimer = 0.045;

    if (spec.isProjectile) {
      this.spawnProjectile({
        kind: 'rocket',
        team: 'allies',
        ownerIsPlayer: true,
        ownerName: 'You',
        weaponLabel: spec.name,
        x: origin.x + dir.x * 1.4,
        y: origin.y + dir.y * 1.4 - 0.1,
        z: origin.z + dir.z * 1.4,
        vx: dir.x * spec.projectileSpeed,
        vy: dir.y * spec.projectileSpeed + 1.2,
        vz: dir.z * spec.projectileSpeed,
        maxLife: 4.0,
        damage: spec.damage,
        tankDamage: spec.tankDamage,
        splashRadius: spec.splashRadius,
      });
      if (ammo.mag - 1 === 0 && ammo.reserve > 0) this.triggerReload();
      return;
    }

    // Raycast against colliders, bots, tanks, and terrain
    let closestDist = spec.range;
    let hitType: 'none' | 'world' | 'bot' | 'tank' = 'none';
    let hitBot: BotActor | null = null;
    let hitTank: TankActor | null = null;
    let hitHead = false;

    for (let i = 0; i < this.colliders.length; i++) {
      const t = rayIntersectAABB(
        origin.x,
        origin.y,
        origin.z,
        dir.x,
        dir.y,
        dir.z,
        this.colliders[i],
        closestDist,
      );
      if (t >= 0 && t < closestDist) {
        closestDist = t;
        hitType = 'world';
      }
    }

    for (const bot of this.bots) {
      if (!bot.alive || bot.team === 'allies') continue;
      const bodyBox: ColliderBox = {
        minX: bot.x - 0.6,
        maxX: bot.x + 0.6,
        minY: bot.y,
        maxY: bot.y + 2.25,
        minZ: bot.z - 0.6,
        maxZ: bot.z + 0.6,
      };
      const t = rayIntersectAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bodyBox, closestDist);
      if (t >= 0 && t < closestDist) {
        closestDist = t;
        hitType = 'bot';
        hitBot = bot;
        const hy = origin.y + dir.y * t;
        hitHead = hy > bot.y + 1.65;
      }
    }

    for (const tank of this.tanks) {
      if (!tank.alive || tank.team === 'allies') continue;
      const tBox: ColliderBox = {
        minX: tank.x - 2.4,
        maxX: tank.x + 2.4,
        minY: tank.y,
        maxY: tank.y + 2.9,
        minZ: tank.z - 3.1,
        maxZ: tank.z + 3.1,
      };
      const t = rayIntersectAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, tBox, closestDist);
      if (t >= 0 && t < closestDist) {
        closestDist = t;
        hitType = 'tank';
        hitTank = tank;
      }
    }

    // Check ground intersection along ray step
    const step = 4.0;
    for (let d = step; d < closestDist; d += step) {
      const gx = origin.x + dir.x * d;
      const gy = origin.y + dir.y * d;
      const gz = origin.z + dir.z * d;
      if (gy <= getTerrainHeight(this.mapId, gx, gz)) {
        closestDist = d;
        hitType = 'world';
        break;
      }
    }

    const endX = origin.x + dir.x * closestDist;
    const endY = origin.y + dir.y * closestDist;
    const endZ = origin.z + dir.z * closestDist;

    // World muzzle offset for tracer origin
    if (this.viewmodelCurrent) {
      _v3.copy(this.viewmodelCurrent.muzzleOffset);
      this.camera.localToWorld(_v3);
      this.spawnTracer(_v3.x, _v3.y, _v3.z, endX, endY, endZ, spec.tracerColor);
    }

    if (hitType === 'bot' && hitBot) {
      const dmg = computeBulletDamage(spec, closestDist, hitHead, false);
      this.damageBot(hitBot, dmg, true, 'You', 'allies', spec.name, hitHead);
      this.spawnParticles(endX, endY, endZ, 6, 0xe84d3c, 4.2, 0.14, 15, 0.3);
    } else if (hitType === 'tank' && hitTank) {
      const dmg = computeBulletDamage(spec, closestDist, false, true);
      this.damageTank(hitTank, dmg, true, 'You', 'allies', spec.name);
      this.spawnParticles(endX, endY, endZ, 5, 0xffd06e, 6, 0.12, 18, 0.25);
    } else if (hitType === 'world') {
      this.spawnParticles(endX, endY, endZ, 5, MAPS[this.mapId].groundSlope, 4.5, 0.16, 18, 0.38);
    }

    if (ammo.mag - 1 === 0 && ammo.reserve > 0) {
      this.triggerReload();
    }
  }

  // ===== Per-Frame Simulation Update =====

  private stepSimulation(dt: number): void {
    const cfg = MAPS[this.mapId];
    this.matchTime += dt;

    // Cooldowns & timers
    if (this.player.alliedTankRespawnCd > 0) {
      this.player.alliedTankRespawnCd = stepTankCooldown(this.player.alliedTankRespawnCd, dt);
    }
    (['fighter', 'attacker', 'bomber'] as AircraftId[]).forEach((id) => {
      if (this.player.aircraftCooldowns[id] > 0) {
        this.player.aircraftCooldowns[id] = Math.max(0, this.player.aircraftCooldowns[id] - dt);
      }
    });
    for (let i = this.flakAlerts.length - 1; i >= 0; i--) {
      this.flakAlerts[i].age += dt;
      if (this.flakAlerts[i].age >= this.flakAlerts[i].maxAge) {
        this.flakAlerts.splice(i, 1);
      }
    }
    this.radarSweepAngle = (this.radarSweepAngle + dt * 2.1) % (Math.PI * 2);
    this.player.damageFlash = Math.max(0, this.player.damageFlash - dt * 1.9);
    this.player.hitmarker = Math.max(0, this.player.hitmarker - dt * 3.8);
    this.player.viewRecoil = Math.max(0, this.player.viewRecoil - dt * 5.2);
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      if (this.muzzleLightTimer <= 0) this.muzzleLight.intensity = 0;
    }

    // Age kill feed
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].age += dt;
      if (this.killFeed[i].age > 6.5) this.killFeed.splice(i, 1);
    }

    const airMode = isAirMode(this.mode);

    // Update Player (when alive and playing)
    if (this.phase === 'playing') {
      if (this.player.alive) {
        if (airMode && this.player.planeId !== -1) this.updatePlayerPlane(dt);
        else if (this.player.tankId !== -1) this.updatePlayerTank(dt);
        else this.updatePlayerInfantry(dt);
      } else {
        this.sound.updatePropHum(false, 0, 0);
        this.player.deadCountdown = Math.max(0, this.player.deadCountdown - dt);
        if (this.player.deadCountdown === 0) {
          this.openDeployScreen();
        }
      }
    }

    if (airMode) {
      this.updateAiPlanes(dt);
      this.updateGroundTargetsAndFlak(dt);
      this.updateProjectiles(dt);
      if (this.phase === 'playing' && (this.alliedTickets <= 0 || this.axisTickets <= 0)) {
        this.finishMatch(this.axisTickets <= 0 ? 'allies' : 'axis');
      }
    } else {
      // Update Bots (also run lightly during title tour for live battlefield feel!)
      this.updateBots(dt);

      // Update Tanks
      this.updateTanks(dt);

      // Update Projectiles (grenades, rockets, tank shells)
      this.updateProjectiles(dt);

      // Update Flags & Tickets during active match
      if (this.phase === 'playing' || this.phase === 'deploy') {
        this.updateFlagsAndTickets(dt);
      } else {
        // Just animate flag cloth during title screen
        for (const f of this.flags) {
          f.rig.cloth.rotation.y = Math.sin(this.matchTime * 3.2 + f.x * 0.05) * 0.16;
        }
      }
    }

    // Update Tracers & Pooled Particles
    this.updateTracersAndParticles(dt);

    // Keep shadow frustum centered near camera for crisp local shadows
    if (this.sunLight.castShadow) {
      this.sunLight.target.position.set(this.camera.position.x, 0, this.camera.position.z);
      this.sunLight.position.set(
        this.camera.position.x + 95,
        135,
        this.camera.position.z + 65,
      );
    }

    // Update sky dome to follow camera horizon
    this.skyMesh.position.copy(this.camera.position);

    // Dynamic weather particles around camera
    if (this.weatherPoints && this.weatherVelocities && this.weatherPoints.visible) {
      const posAttr = this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
      const vel = this.weatherVelocities;
      const cx = this.camera.position.x;
      const cy = this.camera.position.y;
      const cz = this.camera.position.z;
      const count = posAttr.count;
      for (let i = 0; i < count; i++) {
        let px = posAttr.getX(i) + vel[i * 3] * dt;
        let py = posAttr.getY(i) + vel[i * 3 + 1] * dt;
        let pz = posAttr.getZ(i) + vel[i * 3 + 2] * dt;
        if (this.weatherKind === 'leaves') {
          px += Math.sin(this.matchTime * 1.8 + i) * 1.2 * dt;
        }
        if (px - cx > 45) px -= 90;
        else if (px - cx < -45) px += 90;
        if (pz - cz > 45) pz -= 90;
        else if (pz - cz < -45) pz += 90;
        if (py < cy - 10) py += 38;
        else if (py > cy + 28) py -= 38;
        posAttr.setXYZ(i, px, py, pz);
      }
      posAttr.needsUpdate = true;
    }

    // Optional smooth dynamic Time-of-Day cycle
    if (this.settings.dynamicCycle && this.phase === 'playing') {
      this.cycleClock += dt;
      if (this.cycleClock >= 28) {
        this.cycleClock = 0;
        const order: TimeOfDay[] = ['dawn', 'noon', 'afternoon', 'dusk'];
        const nextIdx = (order.indexOf(this.activeTimeOfDay) + 1) % order.length;
        this.activeTimeOfDay = order[nextIdx];
        const preset = getTimeOfDayPreset(this.activeTimeOfDay);
        const skyMix = new THREE.Color(preset.skyMixColor);
        this.curSunColor.setHex(cfg.sunColor).multiply(new THREE.Color(preset.sunTintHex));
        this.curSunIntensity = cfg.sunIntensity * preset.sunMult;
        this.curFogColor.setHex(cfg.fogColor).lerp(skyMix, preset.skyMixAmt * 0.8);
        this.curFogNear = cfg.fogNear * preset.fogMult;
        this.curFogFar = cfg.fogFar * preset.fogMult;
        const topC = new THREE.Color(cfg.skyTop).lerp(skyMix, preset.skyMixAmt);
        const horC = new THREE.Color(cfg.skyHorizon).lerp(skyMix, preset.skyMixAmt);
        const botC = new THREE.Color(cfg.skyBottom).lerp(skyMix, preset.skyMixAmt * 0.6);
        if (this.skyTex) this.skyTex.dispose();
        this.skyTex = createSkyGradientTexture(topC.getHex(), horC.getHex(), botC.getHex());
        const skyMat = this.skyMesh.material as THREE.MeshBasicMaterial;
        skyMat.map = this.skyTex;
        skyMat.needsUpdate = true;
      }
      this.sunLight.color.lerp(this.curSunColor, Math.min(1, dt * 0.45));
      this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, this.curSunIntensity, 0.6, dt);
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.lerp(this.curFogColor, Math.min(1, dt * 0.45));
        this.scene.fog.near = THREE.MathUtils.damp(this.scene.fog.near, this.curFogNear, 0.6, dt);
        this.scene.fog.far = THREE.MathUtils.damp(this.scene.fog.far, this.curFogFar, 0.6, dt);
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.copy(this.scene.fog.color);
        }
      }
    }
  }

  private updatePlayerInfantry(dt: number): void {
    const stance = getStanceParams(this.player.stance);
    const spec = this.getActiveWeaponSpec();

    // Smooth camera recoil recovery
    if (this.player.recoilPitch > 0) {
      const apply = this.player.recoilPitch * Math.min(1, dt * 18);
      this.player.pitch = THREE.MathUtils.clamp(this.player.pitch + apply, -1.42, 1.42);
      this.player.recoilPitch -= apply;
    }
    if (Math.abs(this.player.recoilYaw) > 1e-4) {
      const apply = this.player.recoilYaw * Math.min(1, dt * 18);
      this.player.yaw += apply;
      this.player.recoilYaw -= apply;
    }

    // Reload tick
    if (this.player.reloadTimer > 0) {
      this.player.reloadTimer -= dt;
      if (this.player.reloadTimer <= 0) {
        this.player.reloadTimer = 0;
        const ammo = this.getActiveAmmo();
        const needed = spec.magSize - ammo.mag;
        const take = Math.min(needed, ammo.reserve);
        this.setActiveAmmo(ammo.mag + take, ammo.reserve - take);
      }
    }

    // Out-of-combat health regen (after 4.5s without taking damage)
    this.player.outOfCombatTimer += dt;
    if (this.player.outOfCombatTimer > 4.5 && this.player.hp < this.player.maxHp) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 14 * dt);
    }

    // Movement input (keyboard + mobile joystick)
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveY; // joystick up = negative -> forward
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && moveZ < -0.1 && this.player.stance === 'stand' && !this.player.isAds;
    const baseSpeed = 12.2 * stance.speedMult * spec.moveSpeedMult * (sprinting ? 1.32 : 1.0) * (this.player.isAds ? 0.72 : 1.0);
    const sinY = Math.sin(this.player.yaw);
    const cosY = Math.cos(this.player.yaw);
    // Smooth acceleration & deceleration (no jerky starts/stops)
    const targetVx = (moveX * cosY + moveZ * sinY) * baseSpeed;
    const targetVz = (-moveX * sinY + moveZ * cosY) * baseSpeed;
    const accel = len > 0.01 ? 13 : 10;
    this.player.vx = THREE.MathUtils.damp(this.player.vx, targetVx, accel, dt);
    this.player.vz = THREE.MathUtils.damp(this.player.vz, targetVz, accel, dt);

    const nextX = this.player.x + this.player.vx * dt;
    const nextZ = this.player.z + this.player.vz * dt;
    const col = resolveHorizontalCollisions(nextX, this.player.y, nextZ, 0.72, stance.bodyHeight, this.colliders);
    this.player.x = col.x;
    this.player.z = col.z;

    // Coyote time & jump buffer
    if (this.player.grounded) this.player.coyoteTimer = 0.1;
    else this.player.coyoteTimer = Math.max(0, this.player.coyoteTimer - dt);
    if (this.player.jumpBuffer > 0) {
      this.player.jumpBuffer = Math.max(0, this.player.jumpBuffer - dt);
      if (this.player.coyoteTimer > 0) {
        this.player.vy = 10.6;
        this.player.grounded = false;
        this.player.coyoteTimer = 0;
        this.player.jumpBuffer = 0;
      }
    }

    // Vertical gravity strictly clamped above terrain / solid cover
    this.player.vy -= 26 * dt;
    this.player.y += this.player.vy * dt;
    const supportY = getSupportHeight(this.mapId, this.player.x, this.player.y, this.player.z, 0.65, this.colliders);
    if (this.player.y <= supportY) {
      this.player.y = supportY;
      this.player.vy = 0;
      this.player.grounded = true;
    } else {
      this.player.grounded = false;
    }

    // Footstep cadence synced to distance traveled
    const moved = Math.hypot(this.player.vx, this.player.vz) * dt;
    if (this.player.grounded && moved > 0.015) {
      this.player.stepDist += moved;
      this.player.walkBob += moved * 1.45;
      const strideLen = this.player.stance === 'stand' ? 3.2 : 2.1;
      if (this.player.stepDist > strideLen) {
        this.player.stepDist = 0;
        this.sound.playFootstep(isOnFrozenIce(this.mapId, this.player.x, this.player.z));
      }
    }

    // Smooth stance eye-height glide (Stand -> Crouch -> Prone)
    this.player.eyeHeight = THREE.MathUtils.damp(this.player.eyeHeight, stance.eyeHeight, 10, dt);

    // Decay weapon sway smoothly
    this.player.swayX = THREE.MathUtils.damp(this.player.swayX, 0, 9, dt);
    this.player.swayY = THREE.MathUtils.damp(this.player.swayY, 0, 9, dt);

    // Camera position + subtle bob + shake
    const bobAmp = this.player.isAds ? 0.022 : sprinting ? 0.095 : 0.062;
    const bobY = this.player.grounded && moved > 0.01 ? Math.sin(this.player.walkBob) * bobAmp : 0;
    const bobX = this.player.grounded && moved > 0.01 ? Math.cos(this.player.walkBob * 0.5) * bobAmp * 0.45 : 0;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.2);
    const shakeAmt = this.cameraShake * this.cameraShake * 0.25;
    this.camera.position.set(
      this.player.x + (Math.random() - 0.5) * shakeAmt,
      this.player.y + this.player.eyeHeight + bobY + (Math.random() - 0.5) * shakeAmt,
      this.player.z + (Math.random() - 0.5) * shakeAmt,
    );
    this.camera.rotation.set(
      this.player.pitch + (Math.random() - 0.5) * shakeAmt * 0.3,
      this.player.yaw + (Math.random() - 0.5) * shakeAmt * 0.3,
      0,
      'YXZ',
    );

    // Smooth ADS FOV damping
    const targetFov = this.player.isAds ? spec.adsFov : this.settings.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    // Position weapon viewmodel with smooth sway & walk bob
    const showVm = !(this.player.isAds && spec.isScoped);
    this.viewmodelRoot.visible = showVm;
    if (showVm) {
      const adsX = this.player.isAds ? -0.23 : 0;
      const adsY = this.player.isAds ? 0.08 : 0;
      const adsZ = this.player.isAds ? 0.08 : 0;
      const reloadDrop = this.player.reloadTimer > 0 ? Math.sin((this.player.reloadTimer / Math.max(0.1, this.player.reloadDuration)) * Math.PI) * -0.24 : 0;
      this.viewmodelRoot.position.x = THREE.MathUtils.damp(this.viewmodelRoot.position.x, adsX + this.player.swayX + bobX * 0.35, 14, dt);
      this.viewmodelRoot.position.y = THREE.MathUtils.damp(this.viewmodelRoot.position.y, adsY + reloadDrop + this.player.swayY + bobY * 0.35, 14, dt);
      this.viewmodelRoot.position.z = THREE.MathUtils.damp(this.viewmodelRoot.position.z, adsZ + this.player.viewRecoil * 0.075, 22, dt);
      this.viewmodelRoot.rotation.x = this.player.viewRecoil * 0.06;
      this.viewmodelRoot.rotation.y = this.player.swayX * 0.8;
    }

    // Firing input
    this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);
    const triggerHeld = this.mouseDown || this.touchFireHeld;
    if (this.fireJustPressed || (triggerHeld && spec.isAuto)) {
      this.firePlayerWeapon();
    }
    this.fireJustPressed = false;

    // Nearby tank prompt check
    this.player.nearbyTankPrompt =
      this.mode === 'tank' &&
      this.tanks.some(
        (t) =>
          t.team === 'allies' &&
          t.alive &&
          !t.isPlayerDriven &&
          Math.hypot(t.x - this.player.x, t.z - this.player.z) < 9,
      );
  }

  private updatePlayerTank(dt: number): void {
    const tank = this.tanks.find((t) => t.id === this.player.tankId);
    if (!tank || !tank.alive) {
      this.player.tankId = -1;
      this.viewmodelRoot.visible = true;
      return;
    }

    let throttle = -this.touchMoveY;
    let steer = -this.touchMoveX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;

    tank.hullYaw += steer * 1.15 * dt;
    const speed = throttle * (throttle > 0 ? 15.5 : 9.0);
    const nx = tank.x - Math.sin(tank.hullYaw) * speed * dt;
    const nz = tank.z - Math.cos(tank.hullYaw) * speed * dt;
    const col = resolveHorizontalCollisions(nx, tank.y, nz, 2.5, 2.8, this.colliders);
    tank.x = col.x;
    tank.z = col.z;
    tank.y = getTerrainHeight(this.mapId, tank.x, tank.z);

    // Align tank turret independently from hull & realistic cannon pitch (-8°..+22°)
    tank.turretYaw = this.player.yaw - tank.hullYaw;
    tank.barrelPitch = clampTankPitch(this.player.pitch);

    this.player.x = tank.x;
    this.player.y = tank.y;
    this.player.z = tank.z;
    this.player.hp = tank.hp;
    this.player.maxHp = tank.maxHp;

    // 3-Stage Tank Camera: Outside (3rd-Person), Inside (Commander Hatch), Barrel Scope (FOV 26)
    const vp = getTankViewParams(this.player.tankViewMode, this.settings.fov);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.2);
    const shakeAmt = this.cameraShake * this.cameraShake * 0.25;
    const lookYaw = this.player.yaw;

    // Hide tank turret meshes briefly in Scope view so barrel interior never occludes the lens
    tank.rig.turret.visible = this.player.tankViewMode !== 'scope';

    const targetCamX = tank.x + Math.sin(lookYaw) * vp.camDist + (Math.random() - 0.5) * shakeAmt;
    const rawCamY = tank.y + vp.camHeight + (Math.random() - 0.5) * shakeAmt;
    const targetCamZ = tank.z + Math.cos(lookYaw) * vp.camDist + (Math.random() - 0.5) * shakeAmt;
    const targetCamY =
      this.player.tankViewMode === 'outside'
        ? Math.max(rawCamY, getTerrainHeight(this.mapId, targetCamX, targetCamZ) + 1.5)
        : rawCamY;

    if (this.player.tankViewMode === 'scope' || this.player.tankViewMode === 'inside') {
      this.camera.position.set(targetCamX, targetCamY, targetCamZ);
    } else {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 18, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 18, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 18, dt);
    }
    this.camera.rotation.set(this.player.pitch + vp.pitchOffset, lookYaw, 0, 'YXZ');

    if (Math.abs(this.camera.fov - vp.fov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, vp.fov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    // Main cannon fire
    if (this.fireJustPressed) {
      this.firePlayerWeapon();
    }
    this.fireJustPressed = false;

    // Coaxial MG on right-hold/shift or Space
    if (this.keys.has('Space') && tank.mgCooldown <= 0 && tank.mgHeat < 1) {
      tank.mgCooldown = 0.095;
      tank.mgHeat = Math.min(1, tank.mgHeat + 0.055);
      tank.rig.coaxPoint.getWorldPosition(_v1);
      _v2.set((Math.random() - 0.5) * 0.025, (Math.random() - 0.5) * 0.025, -1).applyQuaternion(this.camera.quaternion).normalize();
      this.sound.playGunshot('mg', 0.85);
      this.spawnTracer(_v1.x, _v1.y, _v1.z, _v1.x + _v2.x * 110, _v1.y + _v2.y * 110, _v1.z + _v2.z * 110, 0xffe49e);
      for (const bot of this.bots) {
        if (!bot.alive || bot.team === 'allies') continue;
        const box: ColliderBox = { minX: bot.x - 0.7, maxX: bot.x + 0.7, minY: bot.y, maxY: bot.y + 2.3, minZ: bot.z - 0.7, maxZ: bot.z + 0.7 };
        const t = rayIntersectAABB(_v1.x, _v1.y, _v1.z, _v2.x, _v2.y, _v2.z, box, 190);
        if (t >= 0) {
          this.damageBot(bot, 32, true, 'You', 'allies', 'Coax MG', false);
          break;
        }
      }
    }
  }

  private updateBots(dt: number): void {
    const cfg = MAPS[this.mapId];
    for (const bot of this.bots) {
      if (!bot.alive) {
        if (bot.koTimer > 0) {
          bot.koTimer -= dt;
          bot.rig.body.rotation.x = THREE.MathUtils.damp(bot.rig.body.rotation.x, Math.PI * 0.48, 12, dt);
          if (bot.koTimer <= 0) bot.rig.root.visible = false;
        } else {
          bot.respawnTimer -= dt;
          if (bot.respawnTimer <= 0) this.respawnBot(bot, cfg);
        }
        continue;
      }

      // Skip infantry update while bot is crewing an active tank
      if (bot.inTankId !== -1) {
        const tank = this.tanks.find((t) => t.id === bot.inTankId);
        if (!tank || !tank.alive || tank.isPlayerDriven) {
          bot.inTankId = -1;
          bot.rig.root.visible = true;
        } else {
          bot.x = tank.x;
          bot.y = tank.y;
          bot.z = tank.z;
          bot.rig.root.visible = false;
          continue;
        }
      }

      if (bot.flashTimer > 0) {
        bot.flashTimer -= dt;
        bot.rig.materials[0].emissive.setHex(bot.flashTimer > 0 ? 0xffffff : 0x000000);
        bot.rig.materials[0].emissiveIntensity = bot.flashTimer > 0 ? 0.85 : 0;
      }

      // Occasionally board an open friendly tank in Tank Battle mode
      if (this.mode === 'tank' && bot.role === 'capturer' && Math.random() < dt * 0.45) {
        const openTank = findTankToBoard(
          bot.x,
          bot.z,
          bot.team,
          this.tanks.map((t) => ({
            id: t.id,
            x: t.x,
            z: t.z,
            team: t.team,
            alive: t.alive,
            hasDriver: t.isPlayerDriven || t.driverBotId !== -1,
          })),
        );
        if (openTank) {
          const tObj = this.tanks.find((t) => t.id === openTank.id);
          if (tObj) {
            tObj.driverBotId = bot.id;
            bot.inTankId = tObj.id;
            bot.rig.root.visible = false;
            continue;
          }
        }
      }

      // Find nearest enemy target (infantry, tank if anti-tank, or player)
      let targetX = 0;
      let targetY = 0;
      let targetZ = 0;
      let targetDist = Infinity;
      let targetKind: 'none' | 'bot' | 'tank' | 'player' = 'none';
      let targetBot: BotActor | null = null;
      let targetTank: TankActor | null = null;

      const sightRange = getBotEngageDistance(bot.role);

      if (bot.team === 'axis' && this.player.alive && this.phase === 'playing') {
        const d = Math.hypot(this.player.x - bot.x, this.player.z - bot.z);
        if (d < sightRange && d < targetDist) {
          targetDist = d;
          targetX = this.player.x;
          targetY = this.player.y + (this.player.tankId !== -1 ? 1.5 : 1.3);
          targetZ = this.player.z;
          targetKind = 'player';
        }
      }

      if (this.mode === 'tank' && bot.role === 'antitank') {
        for (const t of this.tanks) {
          if (!t.alive || t.team === bot.team) continue;
          const d = Math.hypot(t.x - bot.x, t.z - bot.z);
          if (d < 130 && d < targetDist) {
            targetDist = d;
            targetX = t.x;
            targetY = t.y + 1.5;
            targetZ = t.z;
            targetKind = 'tank';
            targetTank = t;
          }
        }
      }

      for (const other of this.bots) {
        if (!other.alive || other.inTankId !== -1 || other.team === bot.team) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < sightRange && d < targetDist) {
          targetDist = d;
          targetX = other.x;
          targetY = other.y + 1.3;
          targetZ = other.z;
          targetKind = 'bot';
          targetBot = other;
        }
      }

      // Movement decision using ai.ts flag selection & terrain slope steering
      if (this.flags.length > 0 && this.flags[bot.targetFlagIdx]?.owner === bot.team) {
        bot.targetFlagIdx = chooseBestFlagForBot(
          bot.x,
          bot.z,
          bot.team,
          bot.role,
          this.flags.map((f, idx) => ({ idx, x: f.x, z: f.z, owner: f.owner })),
        );
      }
      const desiredX = this.flags[bot.targetFlagIdx]?.x ?? 0;
      const desiredZ = this.flags[bot.targetFlagIdx]?.z ?? 0;

      const moveSpeed = bot.role === 'flanker' ? 7.8 : bot.role === 'marksman' ? 5.2 : 6.6;
      const distToGoal = Math.hypot(desiredX - bot.x, desiredZ - bot.z);

      let vx = 0;
      let vz = 0;

      if (targetKind !== 'none' && targetDist < (bot.role === 'marksman' ? 68 : 42)) {
        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeDir = -bot.strafeDir;
          bot.strafeTimer = 1.4 + Math.random() * 1.8;
        }
        const toX = (targetX - bot.x) / Math.max(0.1, targetDist);
        const toZ = (targetZ - bot.z) / Math.max(0.1, targetDist);
        bot.yaw = Math.atan2(-toX, -toZ);

        if (bot.role === 'flanker') {
          vx = (-toZ * bot.strafeDir + toX * 0.25) * moveSpeed * 0.72;
          vz = (toX * bot.strafeDir + toZ * 0.25) * moveSpeed * 0.72;
        } else if (bot.role === 'capturer' && distToGoal > 12) {
          vx = ((desiredX - bot.x) / distToGoal) * moveSpeed * 0.75;
          vz = ((desiredZ - bot.z) / distToGoal) * moveSpeed * 0.75;
        } else {
          vx = -toZ * bot.strafeDir * 1.8;
          vz = toX * bot.strafeDir * 1.8;
        }
      } else if (distToGoal > 6) {
        const dx = (desiredX - bot.x) / distToGoal;
        const dz = (desiredZ - bot.z) / distToGoal;
        const steer = computeTerrainSteer(bot.x, bot.z, dx, dz, this.mapId, getTerrainHeight);
        vx = steer.vx * moveSpeed;
        vz = steer.vz * moveSpeed;
        bot.yaw = Math.atan2(-steer.vx, -steer.vz);
      }

      const col = resolveHorizontalCollisions(bot.x + vx * dt, bot.y, bot.z + vz * dt, 0.72, 2.2, this.colliders);
      if (col.hit) {
        bot.strafeDir = -bot.strafeDir;
      }
      bot.x = col.x;
      bot.z = col.z;
      bot.y = getTerrainHeight(this.mapId, bot.x, bot.z);

      // Smooth leg-swing & subtle arm-sway walk cycle
      const moved = Math.hypot(vx, vz) * dt;
      if (moved > 0.02) {
        bot.walkPhase += moved * 1.75;
        const swing = Math.sin(bot.walkPhase) * 0.56;
        bot.rig.leftLeg.rotation.x = swing;
        bot.rig.rightLeg.rotation.x = -swing;
        bot.rig.leftArm.rotation.x = -swing * 0.22;
        bot.rig.rightArm.rotation.x = swing * 0.16;
        bot.rig.gunPivot.position.y = 1.38 + Math.abs(Math.sin(bot.walkPhase)) * 0.035;
      } else {
        bot.rig.leftLeg.rotation.x *= 0.85;
        bot.rig.rightLeg.rotation.x *= 0.85;
        bot.rig.leftArm.rotation.x *= 0.85;
        bot.rig.rightArm.rotation.x *= 0.85;
      }

      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      bot.rig.root.rotation.y = bot.yaw;
      if (this.phase === 'playing' && this.player.alive && this.player.tankId === -1 && bot.team === 'allies') {
        const camDist = Math.hypot(bot.x - this.player.x, bot.z - this.player.z);
        bot.rig.root.visible = camDist > 2.2;
      } else {
        bot.rig.root.visible = true;
      }

      // Bot combat firing
      bot.fireCooldown -= dt;
      if (targetKind !== 'none' && bot.fireCooldown <= 0 && targetDist < sightRange) {
        const spec = WEAPONS[bot.weaponId];
        bot.fireCooldown =
          bot.role === 'antitank'
            ? 3.8 + Math.random() * 1.6
            : bot.role === 'marksman'
              ? 1.9 + Math.random() * 1.0
              : 0.42 + Math.random() * 0.45;

        const ox = bot.x;
        const oy = bot.y + 1.55;
        const oz = bot.z;
        const dx = targetX - ox;
        const dy = targetY - oy;
        const dz = targetZ - oz;
        const dlen = Math.hypot(dx, dy, dz) || 1;
        const ndx = dx / dlen;
        const ndy = dy / dlen;
        const ndz = dz / dlen;

        // Simple cover check so bots don't shoot through solid bunkers
        let blocked = false;
        for (let i = 0; i < this.colliders.length; i++) {
          const hit = rayIntersectAABB(ox, oy, oz, ndx, ndy, ndz, this.colliders[i], targetDist - 1.0);
          if (hit >= 0) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        const distToPlayer = Math.hypot(bot.x - this.player.x, bot.z - this.player.z);
        const atten = THREE.MathUtils.clamp(1 - distToPlayer / 115, 0, 0.55);

        if (spec.isProjectile) {
          this.sound.playGunshot('bazooka', atten);
          this.spawnProjectile({
            kind: 'rocket',
            team: bot.team,
            ownerIsPlayer: false,
            ownerName: bot.name,
            weaponLabel: 'Bazooka',
            x: ox + ndx * 1.4,
            y: oy + ndy * 1.4,
            z: oz + ndz * 1.4,
            vx: ndx * 58,
            vy: ndy * 58 + 2.2,
            vz: ndz * 58,
            maxLife: 3.2,
            damage: 95,
            tankDamage: 185,
            splashRadius: 7.5,
          });
        } else {
          this.sound.playGunshot(spec.category, atten);
          const inaccuracy = 0.08 + (targetDist / 120) * 0.08;
          this.spawnTracer(
            ox + ndx * 0.8,
            oy,
            oz + ndz * 0.8,
            targetX + (Math.random() - 0.5) * targetDist * inaccuracy,
            targetY + (Math.random() - 0.5) * 1.1,
            targetZ + (Math.random() - 0.5) * targetDist * inaccuracy,
            bot.team === 'allies' ? 0x99d1ff : 0xff9b7d,
          );
          const hitChance = Math.max(0.18, 0.56 - targetDist / 240);
          if (Math.random() < hitChance) {
            const botDmg = Math.max(6, Math.round(spec.damage * (targetKind === 'player' ? 0.38 : 0.68)));
            if (targetKind === 'bot' && targetBot) {
              this.damageBot(targetBot, botDmg, false, bot.name, bot.team, spec.shortName, false);
            } else if (targetKind === 'player') {
              this.damagePlayer(botDmg, bot.name, spec.shortName);
            } else if (targetKind === 'tank' && targetTank) {
              this.damageTank(targetTank, 6, false, bot.name, bot.team, spec.shortName);
            }
          }
        }
      }
    }
  }

  private updateTanks(dt: number): void {
    const cfg = MAPS[this.mapId];
    for (const tank of this.tanks) {
      if (!tank.alive) {
        tank.respawnTimer -= dt;
        if (tank.respawnTimer <= 0) {
          const hq = tank.team === 'allies' ? cfg.alliedHQ : cfg.axisHQ;
          this.respawnTank(tank, hq.x + (tank.team === 'allies' ? 24 : -24), hq.z + (Math.random() - 0.5) * 26);
        }
        continue;
      }

      tank.cannonCooldown = Math.max(0, tank.cannonCooldown - dt);
      tank.mgCooldown = Math.max(0, tank.mgCooldown - dt);
      tank.mgHeat = Math.max(0, tank.mgHeat - dt * 0.24);
      tank.barrelRecoil = THREE.MathUtils.damp(tank.barrelRecoil, 0, 8.5, dt);

      if (tank.flashTimer > 0) {
        tank.flashTimer -= dt;
        tank.rig.materials[0].emissive.setHex(tank.flashTimer > 0 ? 0xffffff : 0x000000);
        tank.rig.materials[0].emissiveIntensity = tank.flashTimer > 0 ? 0.6 : 0;
      }

      // Align tank hull pitch/roll to terrain normal smoothly + barrel recoil kick
      const n = getTerrainNormal(this.mapId, tank.x, tank.z);
      tank.rig.root.position.set(tank.x, tank.y, tank.z);
      tank.rig.root.rotation.y = tank.hullYaw;
      tank.rig.turret.rotation.y = tank.turretYaw;
      tank.rig.barrelPivot.rotation.x = tank.barrelPitch;
      tank.rig.barrelRecoil.position.z = tank.barrelRecoil;
      if (!tank.isPlayerDriven) tank.rig.turret.visible = true;

      const sinH = Math.sin(tank.hullYaw);
      const cosH = Math.cos(tank.hullYaw);
      const localNx = n.nx * cosH - n.nz * sinH;
      const localNz = n.nx * sinH + n.nz * cosH;
      tank.rig.hull.rotation.z = THREE.MathUtils.damp(tank.rig.hull.rotation.z, -localNx * 0.65, 8, dt);
      tank.rig.hull.rotation.x = THREE.MathUtils.damp(tank.rig.hull.rotation.x, localNz * 0.65, 8, dt);

      if (tank.isPlayerDriven) continue;

      // AI Tank lane navigation & turret targeting
      const flag = this.flags[tank.aiTargetFlag] ?? this.flags[2];
      const dGoal = Math.hypot(flag.x - tank.x, flag.z - tank.z);
      if (dGoal < 18 && flag.owner === tank.team) {
        const nextIdx = this.flags.findIndex((f) => f.owner !== tank.team);
        if (nextIdx >= 0) tank.aiTargetFlag = nextIdx;
      }

      if (dGoal > 24) {
        const desiredYaw = Math.atan2(-(flag.x - tank.x), -(flag.z - tank.z));
        let delta = desiredYaw - tank.hullYaw;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        tank.hullYaw += THREE.MathUtils.clamp(delta, -0.75 * dt, 0.75 * dt);

        if (Math.abs(delta) < 0.7) {
          const speed = 7.4;
          const col = resolveHorizontalCollisions(
            tank.x - Math.sin(tank.hullYaw) * speed * dt,
            tank.y,
            tank.z - Math.cos(tank.hullYaw) * speed * dt,
            2.6,
            2.8,
            this.colliders,
          );
          tank.x = col.x;
          tank.z = col.z;
          tank.y = getTerrainHeight(this.mapId, tank.x, tank.z);
        }
      }

      // Find nearest enemy tank or infantry for turret
      let tx = 0;
      let ty = 0;
      let tz = 0;
      let bestDist = 140;
      let hasTarget = false;

      for (const other of this.tanks) {
        if (!other.alive || other.team === tank.team) continue;
        const d = Math.hypot(other.x - tank.x, other.z - tank.z);
        if (d < bestDist) {
          bestDist = d;
          tx = other.x;
          ty = other.y + 1.5;
          tz = other.z;
          hasTarget = true;
        }
      }
      if (!hasTarget) {
        for (const bot of this.bots) {
          if (!bot.alive || bot.team === tank.team) continue;
          const d = Math.hypot(bot.x - tank.x, bot.z - tank.z);
          if (d < bestDist) {
            bestDist = d;
            tx = bot.x;
            ty = bot.y + 1.2;
            tz = bot.z;
            hasTarget = true;
          }
        }
      }
      if (tank.team === 'axis' && this.player.alive && this.phase === 'playing') {
        const d = Math.hypot(this.player.x - tank.x, this.player.z - tank.z);
        if (d < bestDist) {
          bestDist = d;
          tx = this.player.x;
          ty = this.player.y + 1.4;
          tz = this.player.z;
          hasTarget = true;
        }
      }

      if (hasTarget) {
        const targetWorldYaw = Math.atan2(-(tx - tank.x), -(tz - tank.z));
        let delta = targetWorldYaw - tank.hullYaw - tank.turretYaw;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        tank.turretYaw += THREE.MathUtils.clamp(delta, -1.2 * dt, 1.2 * dt);

        tank.aiFireCooldown -= dt;
        if (Math.abs(delta) < 0.22 && tank.aiFireCooldown <= 0 && tank.cannonCooldown <= 0) {
          tank.cannonCooldown = 4.2;
          tank.aiFireCooldown = 2.8 + Math.random() * 2.0;
          tank.rig.muzzlePoint.getWorldPosition(_v1);
          const dx = tx - _v1.x;
          const dy = ty - _v1.y;
          const dz = tz - _v1.z;
          const len = Math.hypot(dx, dy, dz) || 1;
          const distToPlayer = Math.hypot(tank.x - this.player.x, tank.z - this.player.z);
          this.sound.playTankCannon(THREE.MathUtils.clamp(1 - distToPlayer / 160, 0.06, 0.72));
          this.spawnParticles(_v1.x, _v1.y, _v1.z, 10, 0xffd07a, 6, 0.35, 4, 0.3);
          this.spawnProjectile({
            kind: 'shell',
            team: tank.team,
            ownerIsPlayer: false,
            ownerName: tank.team === 'allies' ? 'Sherman Crew' : 'Tiger Crew',
            weaponLabel: 'Tank Cannon',
            x: _v1.x,
            y: _v1.y,
            z: _v1.z,
            vx: (dx / len) * 95,
            vy: (dy / len) * 95 + 3.8,
            vz: (dz / len) * 95,
            maxLife: 3.2,
            damage: 110,
            tankDamage: 165,
            splashRadius: 8.5,
          });
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;

      if (p.kind === 'grenade') {
        const gy = getTerrainHeight(this.mapId, p.x, p.z);
        const pos = { x: p.x, y: p.y, z: p.z };
        const vel = { x: p.vx, y: p.vy, z: p.vz };
        const res = stepGrenadeMotion(pos, vel, gy, dt);
        // Bounce off solid walls
        const col = resolveHorizontalCollisions(pos.x, pos.y, pos.z, 0.25, 0.3, this.colliders);
        if (col.hit) {
          vel.x *= -0.45;
          vel.z *= -0.45;
          pos.x = col.x;
          pos.z = col.z;
          this.sound.playGrenadeBounce();
        } else if (res.bounced) {
          this.sound.playGrenadeBounce();
        }
        p.x = pos.x;
        p.y = pos.y;
        p.z = pos.z;
        p.vx = vel.x;
        p.vy = vel.y;
        p.vz = vel.z;
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.z += dt * 5;
        if (p.life <= 0) {
          p.active = false;
          p.mesh.visible = false;
          this.triggerExplosion(p);
        }
      } else {
        // Rocket, Air Rocket, Air Bomb, or Tank Shell
        const grav = p.kind === 'air-bomb' ? 28 : p.kind === 'air-rocket' ? 3.2 : p.kind === 'shell' ? 9.8 : 2.6;
        p.vy -= grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);

        // Smoke trail puff
        if (Math.random() < (p.kind === 'air-bomb' ? 0.4 : 0.65)) {
          const trailColor = p.kind === 'rocket' || p.kind === 'air-rocket' ? 0xd8d3c5 : p.kind === 'air-bomb' ? 0x555555 : 0xffcc66;
          this.spawnParticles(p.x, p.y, p.z, 1, trailColor, 0.6, 0.22, -1.2, 0.35);
        }

        let exploded = p.life <= 0 || p.y <= getTerrainHeight(this.mapId, p.x, p.z) + 0.15;
        if (!exploded && p.kind !== 'air-bomb') {
          // Check wall hit
          for (let i = 0; i < this.colliders.length; i++) {
            const b = this.colliders[i];
            if (p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY && p.z >= b.minZ && p.z <= b.maxZ) {
              exploded = true;
              break;
            }
          }
        }
        if (!exploded) {
          for (const gt of this.groundTargets) {
            if (!gt.alive || gt.team === p.team) continue;
            if (Math.hypot(gt.x - p.x, gt.y + 2.2 - p.y, gt.z - p.z) < 6.5) {
              exploded = true;
              break;
            }
          }
        }
        if (!exploded && p.kind === 'air-rocket') {
          for (const pl of this.planes) {
            if (!pl.alive || pl.crashing || pl.team === p.team) continue;
            if (Math.hypot(pl.x - p.x, pl.y - p.y, pl.z - p.z) < 6.8) {
              this.damagePlane(pl, p.damage, p.ownerIsPlayer, p.ownerName, p.team, p.weaponLabel);
              exploded = true;
              break;
            }
          }
        }
        if (!exploded) {
          for (const t of this.tanks) {
            if (!t.alive || t.team === p.team) continue;
            if (Math.hypot(t.x - p.x, t.y + 1.5 - p.y, t.z - p.z) < 3.1) {
              exploded = true;
              break;
            }
          }
        }
        if (!exploded) {
          for (const b of this.bots) {
            if (!b.alive || b.team === p.team) continue;
            if (Math.hypot(b.x - p.x, b.y + 1.1 - p.y, b.z - p.z) < 1.3) {
              exploded = true;
              break;
            }
          }
        }
        if (exploded) {
          p.active = false;
          p.mesh.visible = false;
          this.triggerExplosion(p);
        }
      }
    }
  }

  // ===== Air Modes: Dogfight & Air Strike =====

  private spawnAirWorld(cfg: MapConfig, mode: GameMode, rand: () => number): void {
    const planeTypes: AircraftId[] = ['fighter', 'fighter', 'attacker', 'bomber'];
    const alliedCount = mode === 'airstrike' ? 4 : 5;
    const axisCount = mode === 'airstrike' ? 5 : 6;
    let nextId = 1;

    const addPlane = (team: Team, idx: number, isPlayerSlot: boolean) => {
      const aircraftId: AircraftId = isPlayerSlot
        ? this.player.selectedAircraft
        : planeTypes[(idx + (team === 'axis' ? 1 : 0)) % planeTypes.length];
      const spec = AIRCRAFT_SPECS[aircraftId];
      const rig = buildAircraftModel(aircraftId, team);
      const side = team === 'allies' ? -1 : 1;
      const spreadZ = (idx - 2) * 58 + (rand() - 0.5) * 28;
      const spawnX = side * (165 + rand() * 55);
      const spawnZ = THREE.MathUtils.clamp(spreadZ, -200, 200);
      const gy = getTerrainHeight(this.mapId, spawnX, spawnZ);
      const spawnY = Math.max(gy + 58, 86 + (idx % 3) * 18);
      const yaw = team === 'allies' ? -Math.PI / 2 : Math.PI / 2;
      rig.root.position.set(spawnX, spawnY, spawnZ);
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.set(0, yaw, 0);
      this.worldGroup.add(rig.root);
      this.worldDisposables.push(...rig.disposables);
      const names = team === 'allies' ? ALLIED_NAMES : AXIS_NAMES;
      this.planes.push({
        id: nextId++,
        name: isPlayerSlot ? 'You' : `${team === 'allies' ? 'Eagle' : 'Hawk'}-${names[idx % names.length]}`,
        team,
        aircraftId,
        x: spawnX,
        y: spawnY,
        z: spawnZ,
        vx: -Math.sin(yaw) * spec.cruiseSpeed,
        vy: 0,
        vz: -Math.cos(yaw) * spec.cruiseSpeed,
        yaw,
        pitch: 0,
        roll: 0,
        speed: spec.cruiseSpeed,
        throttle: 0.72,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        alive: true,
        crashing: false,
        crashTimer: 0,
        respawnTimer: 0,
        isPlayer: isPlayerSlot,
        mgCooldown: 0,
        ordnanceLeft: spec.ordnanceCount,
        ordnanceReloadTimer: 0,
        smokeTimer: 0,
        contrailTimer: 0,
        aiPhase: rand() * Math.PI * 2,
        aiDecisionTimer: 1.5 + rand() * 2,
        aiTargetPlaneId: -1,
        aiTargetGroundId: -1,
        rig,
      });
    };

    for (let i = 0; i < alliedCount; i++) addPlane('allies', i, false);
    for (let i = 0; i < axisCount; i++) addPlane('axis', i, false);

    if (mode === 'airstrike') {
      let gtId = 1;
      const addTarget = (kind: GroundTargetActor['kind'], team: Team, tx: number, tz: number) => {
        const gy = getTerrainHeight(this.mapId, tx, tz);
        const group = new THREE.Group();
        let flakRig: FlakRig | undefined;
        let maxHp = 260;

        if (kind === 'tank') {
          const tRig = buildTankModel(team, this.textures);
          group.add(tRig.root);
          group.rotation.y = team === 'allies' ? -Math.PI / 2 : Math.PI / 2;
          this.worldDisposables.push(...tRig.materials);
          maxHp = 280;
        } else if (kind === 'bunker') {
          const bMesh = buildEditorPropMesh('bunker', cfg, this.textures);
          group.add(bMesh.group);
          group.rotation.y = team === 'allies' ? Math.PI / 2 : -Math.PI / 2;
          this.worldDisposables.push(...bMesh.disposables);
          maxHp = 420;
        } else {
          flakRig = buildFlakTurretModel(team, this.textures);
          group.add(flakRig.root);
          this.worldDisposables.push(...flakRig.disposables);
          maxHp = 220;
        }

        group.position.set(tx, gy, tz);
        this.worldGroup.add(group);
        snapObjectToTerrain(group, this.mapId, tx, tz, 0.4);

        this.groundTargets.push({
          id: gtId++,
          kind,
          team,
          x: tx,
          y: gy,
          z: tz,
          hp: maxHp,
          maxHp,
          alive: true,
          flakCooldown: 1.5 + rand() * 2.5,
          group,
          flakRig,
        });
      };

      // Axis Ground Targets
      addTarget('tank', 'axis', 95, -52);
      addTarget('tank', 'axis', 128, 38);
      addTarget('tank', 'axis', 56, 86);
      addTarget('bunker', 'axis', 168, -18);
      addTarget('bunker', 'axis', 164, 92);
      addTarget('flak', 'axis', 84, -108);
      addTarget('flak', 'axis', 142, 6);
      addTarget('flak', 'axis', 112, 118);

      // Allied Ground Defenses
      addTarget('tank', 'allies', -115, -45);
      addTarget('tank', 'allies', -118, 62);
      addTarget('flak', 'allies', -92, -96);
      addTarget('flak', 'allies', -145, 22);
    }
  }

  private deployPlayerInPlane(requestLock: boolean): void {
    let pick: AircraftId = this.player.selectedAircraft;
    if (this.player.aircraftCooldowns[pick] > 0) {
      pick = 'fighter';
      this.player.selectedAircraft = 'fighter';
    }
    const spec = AIRCRAFT_SPECS[pick];

    // Remove previous player plane rig if any
    const prevIdx = this.planes.findIndex((p) => p.isPlayer);
    if (prevIdx !== -1) {
      const prev = this.planes[prevIdx];
      this.worldGroup.remove(prev.rig.root);
      this.planes.splice(prevIdx, 1);
    }

    const rig = buildAircraftModel(pick, 'allies');
    const spawnX = -225;
    const spawnZ = 0;
    const gy = getTerrainHeight(this.mapId, spawnX, spawnZ);
    const spawnY = Math.max(gy + 74, 108);
    const yaw = -Math.PI / 2;
    rig.root.position.set(spawnX, spawnY, spawnZ);
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.set(0, yaw, 0);
    this.worldGroup.add(rig.root);
    this.worldDisposables.push(...rig.disposables);

    const planeId = 1000 + Math.floor(Math.random() * 9000);
    const plane: PlaneActor = {
      id: planeId,
      name: 'You',
      team: 'allies',
      aircraftId: pick,
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      vx: -Math.sin(yaw) * spec.cruiseSpeed,
      vy: 0,
      vz: -Math.cos(yaw) * spec.cruiseSpeed,
      yaw,
      pitch: 0,
      roll: 0,
      speed: spec.cruiseSpeed,
      throttle: 0.78,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      alive: true,
      crashing: false,
      crashTimer: 0,
      respawnTimer: 0,
      isPlayer: true,
      mgCooldown: 0,
      ordnanceLeft: spec.ordnanceCount,
      ordnanceReloadTimer: 0,
      smokeTimer: 0,
      contrailTimer: 0,
      aiPhase: 0,
      aiDecisionTimer: 0,
      aiTargetPlaneId: -1,
      aiTargetGroundId: -1,
      rig,
    };
    this.planes.push(plane);

    this.player.planeId = planeId;
    this.player.planeViewMode = 'chase';
    this.player.tankId = -1;
    this.player.isAds = false;
    this.player.alive = true;
    this.player.hp = spec.maxHp;
    this.player.maxHp = spec.maxHp;
    this.player.x = spawnX;
    this.player.y = spawnY;
    this.player.z = spawnZ;
    this.player.yaw = yaw;
    this.player.pitch = 0;
    this.player.damageFlash = 0;
    this.player.hitmarker = 0;
    this.player.deadCountdown = 0;
    this.viewmodelRoot.visible = false;

    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.clearInputs();

    // Snap camera immediately to chase view behind the spawned plane
    const vp = getPlaneViewParams('chase', this.settings.fov);
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    this.camera.position.set(spawnX - fx * vp.camBack, spawnY + vp.camUp, spawnZ - fz * vp.camBack);
    this.camera.lookAt(spawnX + fx * 30, spawnY + 1.2, spawnZ + fz * 30);
    this.camera.fov = vp.fov;
    this.camera.updateProjectionMatrix();

    if (requestLock && !this.settings.showTouchControls) {
      this.requestPointerLock();
    }
    this.emitHud();
  }

  public triggerPlaneOrdnance(): void {
    if (this.phase !== 'playing' || !this.player.alive || this.player.planeId === -1) return;
    const plane = this.planes.find((p) => p.id === this.player.planeId && p.alive && !p.crashing);
    if (!plane || plane.ordnanceLeft <= 0) return;

    const spec = AIRCRAFT_SPECS[plane.aircraftId];
    const cosP = Math.cos(plane.pitch);
    const fx = -Math.sin(plane.yaw) * cosP;
    const fy = Math.sin(plane.pitch);
    const fz = -Math.cos(plane.yaw) * cosP;

    plane.ordnanceLeft--;
    if (plane.ordnanceLeft <= 0) {
      plane.ordnanceReloadTimer = spec.ordnanceKind === 'rocket' ? 5.5 : 6.5;
    }

    if (spec.ordnanceKind === 'rocket') {
      this.sound.playRocketWhoosh();
      const side = (plane.ordnanceLeft % 2 === 0 ? -1 : 1) * 2.8;
      const rx = Math.cos(plane.yaw) * side;
      const rz = -Math.sin(plane.yaw) * side;
      const rSpeed = plane.speed + 85;
      this.spawnProjectile({
        kind: 'air-rocket',
        team: 'allies',
        ownerIsPlayer: true,
        ownerName: 'You',
        weaponLabel: 'Wing Rocket',
        x: plane.x + rx + fx * 2.2,
        y: plane.y - 0.6 + fy * 2.2,
        z: plane.z + rz + fz * 2.2,
        vx: fx * rSpeed,
        vy: fy * rSpeed,
        vz: fz * rSpeed,
        maxLife: 4.5,
        damage: 165,
        tankDamage: 220,
        splashRadius: 15,
      });
    } else {
      this.sound.playBombWhistle();
      const isHeavy = spec.ordnanceKind === 'heavy-bomb';
      this.spawnProjectile({
        kind: 'air-bomb',
        team: 'allies',
        ownerIsPlayer: true,
        ownerName: 'You',
        weaponLabel: isHeavy ? 'Heavy Bomb' : 'Light Bomb',
        x: plane.x,
        y: plane.y - 1.6,
        z: plane.z,
        vx: plane.vx * 0.92,
        vy: plane.vy - 6,
        vz: plane.vz * 0.92,
        maxLife: 7.5,
        damage: isHeavy ? 320 : 190,
        tankDamage: isHeavy ? 420 : 210,
        splashRadius: isHeavy ? 28 : 16,
      });
    }
    this.emitHud();
  }

  private updatePlayerPlane(dt: number): void {
    const plane = this.planes.find((p) => p.id === this.player.planeId);
    if (!plane || !plane.alive) return;

    const spec = AIRCRAFT_SPECS[plane.aircraftId];

    if (plane.crashing) {
      this.stepCrashingPlane(plane, dt);
      this.syncPlaneCamera(plane);
      this.player.x = plane.x;
      this.player.y = plane.y;
      this.player.z = plane.z;
      this.sound.updatePropHum(true, 0.25, 0.7);
      return;
    }

    // Reload ordnance once spent
    if (plane.ordnanceReloadTimer > 0) {
      plane.ordnanceReloadTimer -= dt;
      if (plane.ordnanceReloadTimer <= 0) {
        plane.ordnanceReloadTimer = 0;
        plane.ordnanceLeft = spec.ordnanceCount;
      }
    }

    // Arcade steering: keyboard + mobile left joystick
    let turnInput = this.touchMoveX * -1; // right stick => negative turnInput
    let pitchInput = this.touchMoveY * -1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) turnInput += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) turnInput -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) pitchInput -= 0.72;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) pitchInput += 0.72;
    turnInput = THREE.MathUtils.clamp(turnInput, -1, 1);
    pitchInput = THREE.MathUtils.clamp(pitchInput, -1, 1);

    const boosting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoostHeld;
    const braking = this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    const targetThrottle = boosting ? 1.0 : braking ? 0.42 : 0.74;
    plane.throttle += (targetThrottle - plane.throttle) * Math.min(1, dt * 3.5);

    const targetSpeed = boosting
      ? spec.boostSpeed
      : braking
        ? spec.cruiseSpeed * 0.68
        : spec.cruiseSpeed;
    plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 3.2);

    plane.yaw += turnInput * spec.turnRate * dt;
    plane.pitch = clampPlanePitch(plane.pitch + pitchInput * spec.turnRate * 0.85 * dt);
    plane.roll = computeAutoLevelRoll(plane.roll, turnInput, dt);

    // Gentle auto-return toward center if leaving airspace edge
    const distFromCenter = Math.hypot(plane.x, plane.z);
    if (distFromCenter > 295) {
      const toCenterYaw = Math.atan2(-plane.x, -plane.z);
      const diff = Math.atan2(Math.sin(toCenterYaw - plane.yaw), Math.cos(toCenterYaw - plane.yaw));
      plane.yaw += diff * Math.min(1, dt * 1.9);
    }

    const cosP = Math.cos(plane.pitch);
    const fx = -Math.sin(plane.yaw) * cosP;
    const fy = Math.sin(plane.pitch);
    const fz = -Math.cos(plane.yaw) * cosP;
    plane.vx = fx * plane.speed;
    plane.vy = fy * plane.speed;
    plane.vz = fz * plane.speed;

    plane.x += plane.vx * dt;
    plane.y += plane.vy * dt;
    plane.z += plane.vz * dt;

    // Ceiling & terrain floor safety cushion
    if (plane.y > 220) {
      plane.y = 220;
      plane.pitch = Math.min(plane.pitch, -0.08);
    }
    const gy = getTerrainHeight(this.mapId, plane.x, plane.z);
    if (plane.y < gy + 12) {
      plane.y = gy + 12;
      plane.pitch = Math.max(plane.pitch, 0.14);
    }

    this.applyPlaneRigVisuals(plane, dt);
    this.syncPlaneCamera(plane);

    // Sync player coordinates for HUD/sound/radar
    this.player.x = plane.x;
    this.player.y = plane.y;
    this.player.z = plane.z;
    this.player.yaw = plane.yaw;
    this.player.pitch = plane.pitch;
    this.player.hp = Math.round(plane.hp);
    this.player.maxHp = plane.maxHp;

    const diveSiren = plane.aircraftId === 'bomber' && plane.pitch < -0.32 ? Math.min(1, (-plane.pitch - 0.3) * 1.8) : 0;
    this.sound.updatePropHum(true, plane.throttle, diveSiren);

    // Wing machine guns
    if (plane.mgCooldown > 0) plane.mgCooldown -= dt;
    if ((this.mouseDown || this.touchFireHeld) && plane.mgCooldown <= 0) {
      plane.mgCooldown = 60 / spec.mgRpm;
      this.firePlaneMgs(plane, fx, fy, fz);
    }
  }

  private syncPlaneCamera(plane: PlaneActor): void {
    const vp = getPlaneViewParams(this.player.planeViewMode, this.settings.fov);
    this.camera.fov = vp.fov;
    this.camera.updateProjectionMatrix();

    // Hide player plane in tight gunsight zoom; keep nose visible in cockpit and full plane in chase
    plane.rig.root.visible = this.player.planeViewMode !== 'sight';

    _euler.set(plane.pitch, plane.yaw, plane.roll * (this.player.planeViewMode === 'chase' ? 0.25 : 0.6), 'YXZ');
    _q1.setFromEuler(_euler);
    const back = _v1.set(0, vp.camUp, vp.camBack).applyQuaternion(_q1);
    const cx = plane.x + back.x;
    const cy = Math.max(plane.y + back.y, getTerrainHeight(this.mapId, cx, plane.z + back.z) + 4);
    const cz = plane.z + back.z;
    this.camera.position.set(cx, cy, cz);

    const lookFwd = _v2.set(0, this.player.planeViewMode === 'chase' ? 1.1 : 0.35, -75).applyQuaternion(_q1);
    this.camera.lookAt(plane.x + lookFwd.x, plane.y + lookFwd.y, plane.z + lookFwd.z);
    if (this.cameraShake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake * 0.8;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.8;
    }
  }

  private firePlaneMgs(plane: PlaneActor, fx: number, fy: number, fz: number): void {
    const spec = AIRCRAFT_SPECS[plane.aircraftId];
    this.sound.playGunshot(plane.aircraftId === 'attacker' ? 'mg' : 'smg', plane.isPlayer ? 1 : 0.32);

    const ml = new THREE.Vector3();
    const mr = new THREE.Vector3();
    plane.rig.muzzleLeft.getWorldPosition(ml);
    plane.rig.muzzleRight.getWorldPosition(mr);

    const range = 260;
    const endX = plane.x + fx * range + (Math.random() - 0.5) * 4;
    const endY = plane.y + fy * range + (Math.random() - 0.5) * 4;
    const endZ = plane.z + fz * range + (Math.random() - 0.5) * 4;
    const color = plane.team === 'allies' ? 0xffe484 : 0xff775c;
    this.spawnTracer(ml.x, ml.y, ml.z, endX, endY, endZ, color);
    this.spawnTracer(mr.x, mr.y, mr.z, endX, endY, endZ, color);

    // Hit check against enemy planes (generous arcade hit cylinder)
    for (const target of this.planes) {
      if (!target.alive || target.crashing || target.team === plane.team) continue;
      const dx = target.x - plane.x;
      const dy = target.y - plane.y;
      const dz = target.z - plane.z;
      const proj = dx * fx + dy * fy + dz * fz;
      if (proj < 6 || proj > range) continue;
      const px = plane.x + fx * proj;
      const py = plane.y + fy * proj;
      const pz = plane.z + fz * proj;
      const off = Math.hypot(target.x - px, target.y - py, target.z - pz);
      if (off < (plane.isPlayer ? 10.5 : 8.0)) {
        this.damagePlane(target, spec.mgDamage, plane.isPlayer, plane.name, plane.team, spec.name);
        this.spawnParticles(px, py, pz, 4, 0xffaa44, 6, 0.25, 2, 0.45);
        return;
      }
    }

    // Check ground target strafing in Air Strike mode
    for (const gt of this.groundTargets) {
      if (!gt.alive || gt.team === plane.team) continue;
      const dx = gt.x - plane.x;
      const dy = gt.y + 2 - plane.y;
      const dz = gt.z - plane.z;
      const proj = dx * fx + dy * fy + dz * fz;
      if (proj < 10 || proj > range) continue;
      const off = Math.hypot(gt.x - (plane.x + fx * proj), gt.y + 2 - (plane.y + fy * proj), gt.z - (plane.z + fz * proj));
      if (off < 8.5) {
        this.damageGroundTarget(gt, spec.mgDamage * 0.65, plane.isPlayer, plane.name, plane.team, spec.name);
        this.spawnParticles(gt.x, gt.y + 2.5, gt.z, 4, 0xffbb55, 6, 0.3, 8, 0.5);
        return;
      }
    }
  }

  private applyPlaneRigVisuals(plane: PlaneActor, dt: number): void {
    plane.rig.root.position.set(plane.x, plane.y, plane.z);
    plane.rig.root.rotation.order = 'YXZ';
    plane.rig.root.rotation.set(plane.pitch, plane.yaw, plane.roll);
    plane.rig.prop.rotation.z += dt * (28 + plane.throttle * 42);
    const blurMat = plane.rig.propBlur.material as THREE.MeshBasicMaterial;
    blurMat.opacity = 0.2 + plane.throttle * 0.35;

    // Wingtip contrails on hard turns
    plane.contrailTimer -= dt;
    if (Math.abs(plane.roll) > 0.34 && plane.contrailTimer <= 0) {
      plane.contrailTimer = 0.06;
      const lp = _v1;
      const rp = _v2;
      plane.rig.leftTip.getWorldPosition(lp);
      plane.rig.rightTip.getWorldPosition(rp);
      this.spawnParticles(lp.x, lp.y, lp.z, 1, 0xffffff, 0.8, 0.38, -0.4, 0.7);
      this.spawnParticles(rp.x, rp.y, rp.z, 1, 0xffffff, 0.8, 0.38, -0.4, 0.7);
    }

    // Dark smoke trail when damaged below 50% HP
    plane.smokeTimer -= dt;
    if (plane.hp < plane.maxHp * 0.5 && plane.smokeTimer <= 0) {
      plane.smokeTimer = plane.crashing ? 0.05 : 0.1;
      this.spawnParticles(plane.x, plane.y, plane.z, 1, plane.crashing ? 0xff6b2c : 0x2c2c2c, 1.5, 0.9, -2.5, 0.9);
    }
  }

  private stepCrashingPlane(plane: PlaneActor, dt: number): void {
    plane.crashTimer += dt;
    plane.roll += dt * 4.2;
    plane.pitch = Math.max(-1.1, plane.pitch - dt * 0.65);
    const fx = -Math.sin(plane.yaw) * Math.cos(plane.pitch);
    const fz = -Math.cos(plane.yaw) * Math.cos(plane.pitch);
    plane.x += fx * 42 * dt;
    plane.z += fz * 42 * dt;
    plane.y -= (24 + plane.crashTimer * 16) * dt;
    this.applyPlaneRigVisuals(plane, dt);

    const gy = getTerrainHeight(this.mapId, plane.x, plane.z);
    if (plane.y <= gy + 1.5 || plane.crashTimer > 3.2) {
      plane.crashing = false;
      plane.alive = false;
      plane.rig.root.visible = false;
      plane.respawnTimer = 10;
      const atten = THREE.MathUtils.clamp(1 - Math.hypot(plane.x - this.player.x, plane.z - this.player.z) / 240, 0.1, 1);
      this.sound.playExplosion(atten);
      this.spawnParticles(plane.x, Math.max(gy + 1, plane.y), plane.z, 26, 0xff822e, 16, 0.9, 6, 0.9);
      this.spawnParticles(plane.x, Math.max(gy + 2, plane.y + 1), plane.z, 18, 0x2b2926, 12, 1.4, -3, 1.4);
      if (plane.isPlayer) {
        this.player.alive = false;
        this.player.deadCountdown = 1.6;
        this.player.deaths++;
        this.sound.updatePropHum(false, 0, 0);
      }
    }
  }

  private updateAiPlanes(dt: number): void {
    for (const plane of this.planes) {
      if (plane.isPlayer) continue;
      if (!plane.alive) {
        plane.respawnTimer -= dt;
        if (plane.respawnTimer <= 0) {
          const spec = AIRCRAFT_SPECS[plane.aircraftId];
          const side = plane.team === 'allies' ? -1 : 1;
          plane.x = side * (175 + Math.random() * 55);
          plane.z = (Math.random() - 0.5) * 240;
          plane.y = Math.max(getTerrainHeight(this.mapId, plane.x, plane.z) + 65, 92 + Math.random() * 35);
          plane.yaw = plane.team === 'allies' ? -Math.PI / 2 : Math.PI / 2;
          plane.pitch = 0;
          plane.roll = 0;
          plane.hp = spec.maxHp;
          plane.alive = true;
          plane.crashing = false;
          plane.rig.root.visible = true;
        }
        continue;
      }

      if (plane.crashing) {
        this.stepCrashingPlane(plane, dt);
        continue;
      }

      const spec = AIRCRAFT_SPECS[plane.aircraftId];
      plane.aiPhase += dt * 0.55;
      plane.aiDecisionTimer -= dt;

      // Pick nearest enemy plane (or ground target in Air Strike for bombers/attackers)
      let targetX = Math.cos(plane.aiPhase) * 145;
      let targetY = 95 + Math.sin(plane.aiPhase * 1.4) * 22;
      let targetZ = Math.sin(plane.aiPhase) * 145;
      let hasEnemyTarget = false;

      if (this.mode === 'airstrike' && (plane.aircraftId === 'bomber' || plane.aircraftId === 'attacker')) {
        const gt = this.groundTargets.find((g) => g.alive && g.team !== plane.team);
        if (gt) {
          targetX = gt.x;
          targetY = gt.y + 42;
          targetZ = gt.z;
          hasEnemyTarget = true;
          if (Math.hypot(gt.x - plane.x, gt.z - plane.z) < 95 && plane.mgCooldown <= 0 && this.phase === 'playing') {
            plane.mgCooldown = 2.8;
            this.spawnProjectile({
              kind: 'air-bomb',
              team: plane.team,
              ownerIsPlayer: false,
              ownerName: plane.name,
              weaponLabel: 'Bomb',
              x: plane.x,
              y: plane.y - 1.5,
              z: plane.z,
              vx: plane.vx * 0.85,
              vy: -12,
              vz: plane.vz * 0.85,
              maxLife: 6,
              damage: 160,
              tankDamage: 120,
              splashRadius: 18,
            });
          }
        }
      }

      let nearestEnemy: PlaneActor | null = null;
      let bestDist = 360;
      for (const other of this.planes) {
        if (!other.alive || other.crashing || other.team === plane.team) continue;
        const d = Math.hypot(other.x - plane.x, other.y - plane.y, other.z - plane.z);
        if (d < bestDist) {
          bestDist = d;
          nearestEnemy = other;
        }
      }
      if (!hasEnemyTarget && nearestEnemy) {
        targetX = nearestEnemy.x;
        targetY = nearestEnemy.y;
        targetZ = nearestEnemy.z;
        hasEnemyTarget = true;
      }

      const toX = targetX - plane.x;
      const toY = targetY - plane.y;
      const toZ = targetZ - plane.z;
      const desiredYaw = Math.atan2(-toX, -toZ);
      const yawDiff = Math.atan2(Math.sin(desiredYaw - plane.yaw), Math.cos(desiredYaw - plane.yaw));
      const turnInput = THREE.MathUtils.clamp(yawDiff * 1.6, -1, 1);
      plane.yaw += turnInput * spec.turnRate * 0.68 * dt;
      plane.roll = computeAutoLevelRoll(plane.roll, turnInput, dt);

      const hDist = Math.max(1, Math.hypot(toX, toZ));
      const desiredPitch = clampPlanePitch(Math.atan2(toY, hDist));
      plane.pitch += (desiredPitch - plane.pitch) * Math.min(1, dt * 2.2);

      const cosP = Math.cos(plane.pitch);
      const fx = -Math.sin(plane.yaw) * cosP;
      const fy = Math.sin(plane.pitch);
      const fz = -Math.cos(plane.yaw) * cosP;
      plane.vx = fx * spec.cruiseSpeed * 0.88;
      plane.vy = fy * spec.cruiseSpeed * 0.88;
      plane.vz = fz * spec.cruiseSpeed * 0.88;

      plane.x += plane.vx * dt;
      plane.y += plane.vy * dt;
      plane.z += plane.vz * dt;

      const gy = getTerrainHeight(this.mapId, plane.x, plane.z);
      if (plane.y < gy + 26) {
        plane.y = gy + 26;
        plane.pitch = Math.max(plane.pitch, 0.2);
      }

      this.applyPlaneRigVisuals(plane, dt);

      // AI dogfight MG bursts during active play
      if (plane.mgCooldown > 0) plane.mgCooldown -= dt;
      if (this.phase === 'playing' && nearestEnemy && bestDist < 180 && Math.abs(yawDiff) < 0.24 && plane.mgCooldown <= 0) {
        plane.mgCooldown = 0.24 + Math.random() * 0.2;
        this.firePlaneMgs(plane, fx, fy, fz);
      }
    }
  }

  private updateGroundTargetsAndFlak(dt: number): void {
    for (const gt of this.groundTargets) {
      if (!gt.alive || gt.kind !== 'flak' || !gt.flakRig) continue;

      let target: PlaneActor | null = null;
      let bestDist = 250;
      for (const pl of this.planes) {
        if (!pl.alive || pl.crashing || pl.team === gt.team) continue;
        const d = Math.hypot(pl.x - gt.x, pl.y - gt.y, pl.z - gt.z);
        if (d < bestDist) {
          bestDist = d;
          target = pl;
        }
      }
      if (!target) continue;

      const aimYaw = Math.atan2(-(target.x - gt.x), -(target.z - gt.z));
      gt.flakRig.turret.rotation.y = aimYaw;
      const hDist = Math.max(1, Math.hypot(target.x - gt.x, target.z - gt.z));
      const aimPitch = THREE.MathUtils.clamp(Math.atan2(target.y - (gt.y + 2), hDist), 0.12, 1.32);
      gt.flakRig.barrels.rotation.x = aimPitch;

      if (this.phase !== 'playing') continue;
      gt.flakCooldown -= dt;
      if (gt.flakCooldown <= 0) {
        gt.flakCooldown = 2.4 + Math.random() * 1.6;
        const bx = target.x + (Math.random() - 0.5) * 28;
        const by = target.y + (Math.random() - 0.5) * 16;
        const bz = target.z + (Math.random() - 0.5) * 28;
        this.spawnParticles(bx, by, bz, 8, 0x262626, 5, 0.95, -0.5, 1.15);
        this.spawnParticles(bx, by, bz, 4, 0xff9a38, 3.5, 0.35, 0, 0.45);
        this.flakAlerts.push({ x: bx, y: by, z: bz, age: 0, maxAge: 1.6 });

        const atten = THREE.MathUtils.clamp(1 - Math.hypot(bx - this.player.x, bz - this.player.z) / 210, 0.1, 1);
        this.sound.playFlakBurst(atten);

        // Splash flak damage against nearby enemy planes
        for (const pl of this.planes) {
          if (!pl.alive || pl.crashing || pl.team === gt.team) continue;
          const d = Math.hypot(pl.x - bx, pl.y - by, pl.z - bz);
          if (d < 20) {
            const dmg = Math.round((1 - d / 20) * 28);
            if (dmg > 0) this.damagePlane(pl, dmg, false, 'AA Flak', gt.team, 'Flak 88');
          }
        }
      }
    }
  }

  private damagePlane(
    plane: PlaneActor,
    dmg: number,
    byPlayer: boolean,
    killerName: string,
    killerTeam: Team,
    weaponLabel: string,
  ): void {
    if (!plane.alive || plane.crashing) return;
    plane.hp -= dmg;

    if (byPlayer && plane.team !== 'allies') {
      this.player.hitmarker = 1;
      this.player.hitmarkerKill = plane.hp <= 0;
      this.sound.playHitmarker(plane.hp <= 0);
    }
    if (plane.isPlayer) {
      this.player.damageFlash = Math.min(1, this.player.damageFlash + 0.42);
      this.cameraShake = Math.min(1, this.cameraShake + 0.35);
      this.player.hp = Math.max(0, Math.round(plane.hp));
    }

    if (plane.hp <= 0) {
      plane.hp = 0;
      plane.crashing = true;
      plane.crashTimer = 0;
      if (plane.isPlayer) {
        const spec = AIRCRAFT_SPECS[plane.aircraftId];
        if (spec.respawnCooldown > 0) {
          this.player.aircraftCooldowns[plane.aircraftId] = spec.respawnCooldown;
        }
      }
      if (plane.team === 'allies') this.alliedTickets = Math.max(0, this.alliedTickets - 12);
      else this.axisTickets = Math.max(0, this.axisTickets - 12);
      if (byPlayer && plane.team !== 'allies') {
        this.player.kills++;
        this.player.score += 300;
        this.hitstopTimer = 0.04;
      }
      this.addKillFeed(killerName, killerTeam, plane.name, plane.team, weaponLabel, false);
      this.spawnParticles(plane.x, plane.y, plane.z, 18, 0xff822e, 14, 0.7, 4, 0.85);
    }
  }

  private damageGroundTarget(
    gt: GroundTargetActor,
    dmg: number,
    byPlayer: boolean,
    killerName: string,
    killerTeam: Team,
    weaponLabel: string,
  ): void {
    if (!gt.alive) return;
    gt.hp -= dmg;
    if (byPlayer && gt.team !== 'allies') {
      this.player.hitmarker = 1;
      this.player.hitmarkerKill = gt.hp <= 0;
      this.sound.playHitmarker(gt.hp <= 0);
    }
    if (gt.hp <= 0) {
      gt.alive = false;
      gt.hp = 0;
      gt.group.visible = false;
      if (gt.team === 'allies') this.alliedTickets = Math.max(0, this.alliedTickets - 18);
      else this.axisTickets = Math.max(0, this.axisTickets - 18);
      if (byPlayer && gt.team !== 'allies') {
        this.player.tankKills++;
        this.player.score += 350;
      }
      const label = gt.kind === 'flak' ? 'AA Flak' : gt.kind === 'bunker' ? 'Bunker' : 'Ground Tank';
      this.addKillFeed(killerName, killerTeam, label, gt.team, weaponLabel, false);
      this.spawnParticles(gt.x, gt.y + 2, gt.z, 24, 0xff8a30, 16, 0.85, 6, 0.9);
      this.spawnParticles(gt.x, gt.y + 3, gt.z, 18, 0x2e2b28, 12, 1.3, -2, 1.2);
      const atten = THREE.MathUtils.clamp(1 - Math.hypot(gt.x - this.player.x, gt.z - this.player.z) / 260, 0.12, 1);
      this.sound.playExplosion(atten);
    }
  }

  private updateFlagsAndTickets(dt: number): void {
    const owners: FlagOwner[] = [];
    for (const f of this.flags) {
      let allies = 0;
      let axis = 0;
      if (this.player.alive && Math.hypot(this.player.x - f.x, this.player.z - f.z) <= FLAG_CAPTURE_RADIUS) {
        allies++;
      }
      for (const b of this.bots) {
        if (!b.alive) continue;
        if (Math.hypot(b.x - f.x, b.z - f.z) <= FLAG_CAPTURE_RADIUS) {
          if (b.team === 'allies') allies++;
          else axis++;
        }
      }
      for (const t of this.tanks) {
        if (!t.alive) continue;
        if (Math.hypot(t.x - f.x, t.z - f.z) <= FLAG_CAPTURE_RADIUS) {
          if (t.team === 'allies') allies += 2;
          else axis += 2;
        }
      }
      const prevOwner = f.owner;
      const res = stepFlagCapture(f.owner, f.progress, allies, axis, dt);
      f.owner = res.owner;
      f.progress = res.progress;
      f.contested = res.contested;
      if (f.owner !== prevOwner) {
        this.applyFlagColor(f.rig, f.owner);
      }
      if (res.flippedTo) {
        this.sound.playFlagCaptured(res.flippedTo === 'allies');
        if (
          res.flippedTo === 'allies' &&
          this.player.alive &&
          Math.hypot(this.player.x - f.x, this.player.z - f.z) <= FLAG_CAPTURE_RADIUS
        ) {
          this.player.captures++;
          this.player.score += 250;
        }
      }
      // Flag raise height reflects capture progress
      f.rig.cloth.position.y = 4.6 + Math.abs(f.progress) * 5.0;
      f.rig.cloth.rotation.y = Math.sin(this.matchTime * 3.4 + f.x * 0.05) * 0.18;
      owners.push(f.owner);
    }

    if (this.phase === 'playing') {
      const bleed = stepTicketBleed(this.alliedTickets, this.axisTickets, owners, dt);
      this.alliedTickets = bleed.alliedTickets;
      this.axisTickets = bleed.axisTickets;
      if (bleed.winner || this.alliedTickets <= 0 || this.axisTickets <= 0) {
        const winner: Team = bleed.winner ?? (this.axisTickets <= 0 ? 'allies' : 'axis');
        this.finishMatch(winner);
      }
    }
  }

  private finishMatch(winner: Team): void {
    this.phase = 'gameover';
    document.body.dataset.state = 'gameover';
    this.exitPointerLock();
    this.clearInputs();
    this.sound.playMatchEnd(winner === 'allies');
    this.matchStats = {
      winner,
      alliedTickets: Math.round(this.alliedTickets),
      axisTickets: Math.round(this.axisTickets),
      kills: this.player.kills,
      deaths: this.player.deaths,
      tankKills: this.player.tankKills,
      captures: this.player.captures,
      score: this.player.score,
      elapsedSeconds: Math.round(this.matchTime),
      mapName: MAPS[this.mapId].name,
      mode: this.mode,
    };
    this.emitHud();
  }

  private updateTracersAndParticles(dt: number): void {
    for (const t of this.tracers) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.mesh.visible = false;
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }

    let anyDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleInst.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const gy = getTerrainHeight(this.mapId, p.x, p.z);
      if (p.y < gy + 0.08) {
        p.y = gy + 0.08;
        p.vy *= -0.35;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      const s = p.scale * (p.life / p.maxLife);
      _euler.set(p.life * 4, p.life * 3, 0);
      _q1.setFromEuler(_euler);
      _v1.set(p.x, p.y, p.z);
      _scale.set(s, s, s);
      _mat4.compose(_v1, _q1, _scale);
      this.particleInst.setMatrixAt(i, _mat4);
      this.particleInst.setColorAt(i, p.color);
    }
    if (anyDirty) {
      this.particleInst.instanceMatrix.needsUpdate = true;
      if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    }
  }

  private updateCameraTour(dt: number): void {
    this.tourAngle += dt * 0.085;
    const airMode = isAirMode(this.mode);
    const radius = airMode ? 175 : this.phase === 'deploy' ? 128 : 82;
    const height = airMode ? 112 : this.phase === 'deploy' ? 78 : 34;
    const cx = Math.cos(this.tourAngle) * radius;
    const cz = Math.sin(this.tourAngle) * radius;
    const minY = getTerrainHeight(this.mapId, cx, cz) + (airMode ? 55 : 14);
    this.camera.position.set(cx, Math.max(minY, height), cz);
    this.camera.lookAt(0, airMode ? 88 : getTerrainHeight(this.mapId, 0, 0) + 3.5, 0);
    this.viewmodelRoot.visible = false;
  }

  private emitHud(): void {
    const spec = this.getActiveWeaponSpec();
    const ammo = this.getActiveAmmo();
    const flagStates: FlagHudState[] = this.flags.map((f) => ({
      id: f.id,
      owner: f.owner,
      progress: f.progress,
      x: f.x,
      z: f.z,
      contested: f.contested,
    }));
    const capFlag = this.player.alive
      ? this.flags.find((f) => Math.hypot(this.player.x - f.x, this.player.z - f.z) <= FLAG_CAPTURE_RADIUS) ?? null
      : null;

    const entities = [
      ...this.bots
        .filter((b) => b.alive)
        .map((b) => ({ x: b.x, z: b.z, team: b.team, isTank: false })),
      ...this.tanks
        .filter((t) => t.alive && !t.isPlayerDriven)
        .map((t) => ({ x: t.x, z: t.z, team: t.team, isTank: true })),
    ];

    const tank = this.player.tankId !== -1 ? this.tanks.find((t) => t.id === this.player.tankId) : undefined;
    const plane = this.player.planeId !== -1 ? this.planes.find((p) => p.id === this.player.planeId && p.alive) : undefined;
    const pSpec = plane ? AIRCRAFT_SPECS[plane.aircraftId] : AIRCRAFT_SPECS[this.player.selectedAircraft];

    // Radar blips, sky diamond markers & lead target indicator for air modes
    const radarBlips: RadarBlip[] = [];
    const skyMarkers: ScreenMarker[] = [];
    let leadIndicator: { sx: number; sy: number; dist: number } | null = null;
    const airMode = isAirMode(this.mode);
    const groundTargetsAlive = this.groundTargets.filter((g) => g.alive && g.team === 'axis').length;

    if (airMode && plane && this.phase === 'playing') {
      const radarRange = 280;
      const proj = new THREE.Vector3();
      const cosP = Math.cos(plane.pitch);
      const fwdX = -Math.sin(plane.yaw) * cosP;
      const fwdY = Math.sin(plane.pitch);
      const fwdZ = -Math.cos(plane.yaw) * cosP;

      let bestLeadDist = Infinity;
      let bestLeadTarget: PlaneActor | null = null;

      for (const other of this.planes) {
        if (other.id === plane.id || !other.alive || other.crashing) continue;
        const blip = projectRadarBlip(
          plane.x,
          plane.y,
          plane.z,
          plane.yaw,
          other.x,
          other.y,
          other.z,
          other.yaw,
          radarRange,
          other.team === 'allies' ? 'ally-plane' : 'enemy-plane',
          other.team === 'axis',
        );
        if (blip) radarBlips.push(blip);

        proj.set(other.x, other.y, other.z).project(this.camera);
        if (proj.z >= -1 && proj.z <= 1 && Math.abs(proj.x) <= 1.0 && Math.abs(proj.y) <= 1.0) {
          skyMarkers.push({
            id: `pl_${other.id}`,
            sx: proj.x * 0.5 + 0.5,
            sy: -proj.y * 0.5 + 0.5,
            kind: other.team === 'allies' ? 'ally-plane' : 'enemy-plane',
            dist: Math.round(Math.hypot(other.x - plane.x, other.y - plane.y, other.z - plane.z)),
            hpFrac: THREE.MathUtils.clamp(other.hp / Math.max(1, other.maxHp), 0, 1),
          });
        }

        if (other.team === 'axis') {
          const dx = other.x - plane.x;
          const dy = other.y - plane.y;
          const dz = other.z - plane.z;
          const d = Math.hypot(dx, dy, dz);
          const dot = (dx * fwdX + dy * fwdY + dz * fwdZ) / Math.max(1, d);
          if (dot > 0.45 && d < 280 && d < bestLeadDist) {
            bestLeadDist = d;
            bestLeadTarget = other;
          }
        }
      }

      if (bestLeadTarget) {
        const lead = computeLeadPoint(
          plane.x,
          plane.y,
          plane.z,
          bestLeadTarget.x,
          bestLeadTarget.y,
          bestLeadTarget.z,
          bestLeadTarget.vx,
          bestLeadTarget.vy,
          bestLeadTarget.vz,
          290,
        );
        proj.set(lead.x, lead.y, lead.z).project(this.camera);
        if (proj.z >= -1 && proj.z <= 1 && Math.abs(proj.x) <= 0.98 && Math.abs(proj.y) <= 0.98) {
          leadIndicator = {
            sx: proj.x * 0.5 + 0.5,
            sy: -proj.y * 0.5 + 0.5,
            dist: Math.round(lead.dist),
          };
        }
      }

      for (const gt of this.groundTargets) {
        if (!gt.alive || gt.team === 'allies') continue;
        const gBlip = projectRadarBlip(
          plane.x,
          plane.y,
          plane.z,
          plane.yaw,
          gt.x,
          gt.y,
          gt.z,
          0,
          radarRange,
          'ground-target',
          false,
        );
        if (gBlip) radarBlips.push(gBlip);

        proj.set(gt.x, gt.y + 3, gt.z).project(this.camera);
        if (proj.z >= -1 && proj.z <= 1 && Math.abs(proj.x) <= 0.98 && Math.abs(proj.y) <= 0.98) {
          skyMarkers.push({
            id: `gt_${gt.id}`,
            sx: proj.x * 0.5 + 0.5,
            sy: -proj.y * 0.5 + 0.5,
            kind: gt.kind === 'flak' ? 'ground-flak' : gt.kind === 'bunker' ? 'ground-bunker' : 'ground-tank',
            dist: Math.round(Math.hypot(gt.x - plane.x, gt.z - plane.z)),
            hpFrac: THREE.MathUtils.clamp(gt.hp / Math.max(1, gt.maxHp), 0, 1),
            label: gt.kind === 'flak' ? 'AA' : gt.kind === 'bunker' ? 'BNK' : 'TNK',
          });
        }
      }

      for (const fa of this.flakAlerts) {
        const fBlip = projectRadarBlip(
          plane.x,
          plane.y,
          plane.z,
          plane.yaw,
          fa.x,
          fa.y,
          fa.z,
          0,
          radarRange,
          'flak-alert',
          false,
          Math.max(0, 1 - fa.age / fa.maxAge),
        );
        if (fBlip) radarBlips.push(fBlip);
      }
    }

    const boostActive = Boolean(
      plane && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoostHeld),
    );

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      mapId: this.mapId,
      alliedTickets: Math.round(this.alliedTickets),
      axisTickets: Math.round(this.axisTickets),
      maxTickets: MAX_TICKETS,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      inTank: Boolean(tank),
      tankViewMode: this.player.tankViewMode,
      tankCooldown: this.player.alliedTankRespawnCd,
      tankShellReady: tank ? THREE.MathUtils.clamp(1 - tank.cannonCooldown / 2.4, 0, 1) : 1,
      tankMgHeat: tank ? tank.mgHeat : 0,
      inPlane: Boolean(plane),
      planeViewMode: this.player.planeViewMode,
      selectedAircraft: this.player.selectedAircraft,
      aircraftCooldowns: { ...this.player.aircraftCooldowns },
      planeSpeed: plane ? Math.round(plane.speed * 3.1) : 0,
      planeThrottle: plane ? plane.throttle : 0,
      planeAltitude: plane ? Math.round(Math.max(0, plane.y - getTerrainHeight(this.mapId, plane.x, plane.z))) : 0,
      planeOrdnance: plane ? plane.ordnanceLeft : 0,
      planeMaxOrdnance: pSpec.ordnanceCount,
      planeOrdnanceReady: plane
        ? plane.ordnanceReloadTimer > 0
          ? THREE.MathUtils.clamp(1 - plane.ordnanceReloadTimer / (pSpec.ordnanceKind === 'rocket' ? 5.5 : 6.5), 0, 1)
          : 1
        : 1,
      planeBoostActive: boostActive,
      radarBlips,
      radarSweepAngle: this.radarSweepAngle,
      skyMarkers,
      leadIndicator,
      groundTargetsAlive,
      timeOfDay: this.activeTimeOfDay,
      weather: this.weatherKind,
      customMapName: this.activeCustomMap?.name ?? null,
      stance: this.player.stance,
      isAds: this.player.isAds,
      isReloading: this.player.reloadTimer > 0,
      reloadProgress:
        this.player.reloadTimer > 0 && this.player.reloadDuration > 0
          ? 1 - this.player.reloadTimer / this.player.reloadDuration
          : 0,
      isScoped: spec.isScoped && this.player.isAds && !tank && !plane,
      activeSlot: this.player.activeSlot,
      activeWeaponId: spec.id,
      activeWeaponName: plane ? pSpec.alliedName : tank ? '75mm Sherman Cannon' : spec.name,
      activeWeaponCategory: spec.category,
      ammoInMag: ammo.mag,
      magSize: spec.magSize,
      reserveAmmo: ammo.reserve,
      hasBazooka: this.player.hasBazooka,
      bazookaAmmo: this.player.ammo.bazooka + this.player.ammo.bazookaReserve,
      grenades: this.player.grenades,
      maxGrenades: MAX_GRENADES,
      flags: flagStates,
      capturingFlag: capFlag
        ? { id: capFlag.id, progress: capFlag.progress, owner: capFlag.owner }
        : null,
      killFeed: [...this.killFeed],
      playerKills: this.player.kills,
      playerDeaths: this.player.deaths,
      playerCaptures: this.player.captures,
      playerScore: this.player.score,
      playerX: this.player.x,
      playerZ: this.player.z,
      playerYaw: this.player.yaw,
      isPointerLocked: this.pointerLocked,
      nearbyTankPrompt: this.player.nearbyTankPrompt,
      selectedClass: this.player.selectedClass,
      selectedVariant: this.player.selectedVariant,
      selectedSpawn: this.player.selectedSpawn,
      damageFlash: this.player.damageFlash,
      hitmarker: this.player.hitmarker,
      hitmarkerKill: this.player.hitmarkerKill,
      deadCountdown: this.player.deadCountdown,
      matchStats: this.matchStats,
      entities,
      aliveAllies: airMode
        ? this.planes.filter((p) => p.alive && p.team === 'allies').length
        : this.bots.filter((b) => b.alive && b.team === 'allies').length + (this.player.alive ? 1 : 0),
      aliveAxis: airMode
        ? this.planes.filter((p) => p.alive && p.team === 'axis').length
        : this.bots.filter((b) => b.alive && b.team === 'axis').length,
      editorSelectedId: this.editorSelectedId,
      editorObjectCount: this.editorDraft?.objects.length ?? 0,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTs) / 1000);
    this.lastTs = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.phase === 'editor') {
      const panSpeed = this.editorZoom * 0.95;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.editorCamTarget.z -= panSpeed * dt;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.editorCamTarget.z += panSpeed * dt;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.editorCamTarget.x -= panSpeed * dt;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.editorCamTarget.x += panSpeed * dt;
      this.editorCamTarget.x = THREE.MathUtils.clamp(this.editorCamTarget.x, -260, 260);
      this.editorCamTarget.z = THREE.MathUtils.clamp(this.editorCamTarget.z, -260, 260);
      this.camera.position.set(
        this.editorCamTarget.x,
        this.editorZoom * 0.92,
        this.editorCamTarget.z + this.editorZoom * 0.78,
      );
      this.camera.lookAt(this.editorCamTarget.x, 0, this.editorCamTarget.z);
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.near = 750;
        this.scene.fog.far = 1850;
      }
      this.skyMesh.position.copy(this.camera.position);
      if (this.camera.fov !== 55) {
        this.camera.fov = 55;
        this.camera.updateProjectionMatrix();
      }
    } else if (this.phase !== 'paused') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.stepSimulation(dt);
      }
      if (this.phase === 'title' || this.phase === 'deploy' || this.phase === 'gameover') {
        this.updateCameraTour(dt);
      }
    }

    this.renderer.render(this.scene, this.camera);

    // Throttle React HUD snapshots to ~11Hz so 60Hz loop stays silky
    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.09) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private startLoop(): void {
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(this.tick, 16);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('resize', this.onResize);
    this.resizeObserver?.disconnect();
    this.clearEditorMeshes();
    this.clearWorld();
    if (this.weatherPoints) {
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
    }
    if (this.viewmodelCurrent) this.viewmodelCurrent.dispose();
    this.textures.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { PLAYABLE_HALF };
