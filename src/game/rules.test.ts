import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getTerrainHeight,
  getTerrainSlope,
  isOnFrozenIce,
  resolveHorizontalCollisions,
  rayIntersectAABB,
} from './terrain';
import {
  computeBulletDamage,
  computeSplashDamage,
  getStanceParams,
  nextStance,
  resetTankCooldown,
  stepFlagCapture,
  stepGrenadeMotion,
  stepTankCooldown,
  stepTicketBleed,
} from './rules';
import { ColliderBox, MAP_ORDER, WEAPONS } from './types';

test('all 4 maps return finite, distinct terrain heights', () => {
  const samplePoints: Array<[number, number]> = [
    [0, 0],
    [80, 60],
    [-110, -80],
    [160, -120],
  ];

  const signatures = new Set<string>();
  for (const mapId of MAP_ORDER) {
    const heights = samplePoints.map(([x, z]) => {
      const h = getTerrainHeight(mapId, x, z);
      assert.ok(Number.isFinite(h), `${mapId} height at (${x},${z}) must be finite`);
      const slope = getTerrainSlope(mapId, x, z);
      assert.ok(Number.isFinite(slope) && slope >= 0);
      return h.toFixed(2);
    });
    signatures.add(heights.join('|'));
    // Outer ridge rises naturally beyond playable area
    const inner = getTerrainHeight(mapId, 240, 0);
    const outer = getTerrainHeight(mapId, 340, 0);
    assert.ok(outer > inner, `${mapId} perimeter must rise naturally`);
  }
  assert.equal(signatures.size, 8, 'all 8 maps must have distinct terrain geometry');
});

test('snow front has flat frozen ice patch', () => {
  assert.equal(isOnFrozenIce('snow-front', -48, -96), true);
  assert.equal(isOnFrozenIce('green-valley', -48, -96), false);
  const h1 = getTerrainHeight('snow-front', -48, -96);
  const h2 = getTerrainHeight('snow-front', -36, -86);
  assert.ok(Math.abs(h1 - h2) < 0.05, 'frozen ice patch should be flat');
});

test('horizontal AABB collision push-out prevents clipping through bunkers', () => {
  const bunker: ColliderBox = {
    minX: -5,
    maxX: 5,
    minY: 0,
    maxY: 4,
    minZ: -5,
    maxZ: 5,
  };
  const inside = resolveHorizontalCollisions(0, 0, 4.2, 0.7, 2.2, [bunker]);
  assert.equal(inside.hit, true);
  assert.ok(inside.z >= 5.69, `expected push out past +Z face, got ${inside.z}`);

  // Entity clearly above bunker roof does not get pushed sideways
  const onRoof = resolveHorizontalCollisions(0, 4.2, 0, 0.7, 2.2, [bunker]);
  assert.equal(onRoof.hit, false);
});

test('rayIntersectAABB hits front face and misses off-axis ray', () => {
  const box: ColliderBox = { minX: -2, maxX: 2, minY: 0, maxY: 3, minZ: 10, maxZ: 12 };
  const tHit = rayIntersectAABB(0, 1.5, 0, 0, 0, 1, box, 50);
  assert.ok(Math.abs(tHit - 10) < 0.01);
  const tMiss = rayIntersectAABB(5, 1.5, 0, 0, 0, 1, box, 50);
  assert.equal(tMiss, -1);
});

test('stance cycling follows Stand -> Crouch -> Prone -> Stand with descending eye height', () => {
  assert.equal(nextStance('stand'), 'crouch');
  assert.equal(nextStance('crouch'), 'prone');
  assert.equal(nextStance('prone'), 'stand');
  const s = getStanceParams('stand');
  const c = getStanceParams('crouch');
  const p = getStanceParams('prone');
  assert.ok(s.eyeHeight > c.eyeHeight && c.eyeHeight > p.eyeHeight);
  assert.ok(s.speedMult > c.speedMult && c.speedMult > p.speedMult);
});

test('flag capture progresses, contests, and flips ownership', () => {
  const contested = stepFlagCapture('neutral', 0, 2, 2, 1);
  assert.equal(contested.contested, true);
  assert.equal(contested.progress, 0);

  let state = { owner: 'neutral' as 'neutral' | 'allies' | 'axis', progress: 0 };
  let flipped: string | null = null;
  for (let i = 0; i < 40; i++) {
    const r = stepFlagCapture(state.owner, state.progress, 2, 0, 0.15);
    state = { owner: r.owner, progress: r.progress };
    if (r.flippedTo) flipped = r.flippedTo;
  }
  assert.equal(state.owner, 'allies');
  assert.equal(flipped, 'allies');
});

test('ticket bleed depletes losing team and declares winner', () => {
  const r = stepTicketBleed(10, 1, ['allies', 'allies', 'allies', 'axis', 'neutral'], 2);
  assert.ok(r.axisTickets < 1);
  assert.equal(r.alliedTickets, 10);
  assert.equal(r.winner, 'allies');
});

test('weapon damage, bazooka anti-tank damage, and tank respawn cooldown work', () => {
  const rifleDmg = computeBulletDamage(WEAPONS.m1garand, 40, false, false);
  const headDmg = computeBulletDamage(WEAPONS.m1garand, 40, true, false);
  assert.ok(headDmg > rifleDmg);
  assert.ok(WEAPONS.bazooka.tankDamage > WEAPONS.thompson.tankDamage * 20);
  assert.ok(computeSplashDamage(165, 2, 9) > computeSplashDamage(165, 7, 9));
  assert.equal(computeSplashDamage(165, 10, 9), 0);

  assert.equal(resetTankCooldown(), 15);
  assert.equal(stepTankCooldown(15, 4), 11);
  assert.equal(stepTankCooldown(2, 5), 0);
});

test('grenade bounces cleanly off terrain height', () => {
  const pos = { x: 0, y: 0.25, z: 0 };
  const vel = { x: 8, y: -6, z: 0 };
  const res = stepGrenadeMotion(pos, vel, 0, 0.05);
  assert.equal(res.bounced, true);
  assert.ok(pos.y >= 0.16);
  assert.ok(vel.y > 0);
});

test('tank 3-stage views cycle Outside -> Inside -> Scope -> Outside with FOV 26 barrel zoom', async () => {
  const { nextTankViewMode, getTankViewParams, clampTankPitch } = await import('./rules');
  assert.equal(nextTankViewMode('outside'), 'inside');
  assert.equal(nextTankViewMode('inside'), 'scope');
  assert.equal(nextTankViewMode('scope'), 'outside');
  assert.equal(getTankViewParams('scope', 72).fov, 26);
  assert.ok(getTankViewParams('scope', 72).sensMult < 0.5);
  assert.ok(clampTankPitch(-1) > -0.2);
  assert.ok(clampTankPitch(1) < 0.5);
});

test('AI bot management picks unowned flags, steers around slopes, and finds open tanks', async () => {
  const { chooseBestFlagForBot, computeTerrainSteer, findTankToBoard } = await import('./ai');
  const idx = chooseBestFlagForBot(0, 0, 'allies', 'capturer', [
    { idx: 0, x: -120, z: 0, owner: 'allies' },
    { idx: 1, x: 10, z: 0, owner: 'axis' },
  ]);
  assert.equal(idx, 1);

  const steer = computeTerrainSteer(0, 0, 0, -1, 'alpine-pass', getTerrainHeight);
  assert.ok(Number.isFinite(steer.vx) && Number.isFinite(steer.vz));

  const tank = findTankToBoard(0, 0, 'allies', [
    { id: 1, x: 8, z: 0, team: 'allies', alive: true, hasDriver: false },
    { id: 2, x: 3, z: 0, team: 'axis', alive: true, hasDriver: false },
  ]);
  assert.equal(tank?.id, 1);
});

test('custom map validator sanitizes names, base maps, and clamps editor coordinates', async () => {
  const { validateCustomMapData } = await import('./storage');
  assert.equal(validateCustomMapData(null), null);
  const valid = validateCustomMapData({
    name: '  Ridge Assault  ',
    baseMapId: 'alpine-pass',
    timeOfDay: 'dusk',
    objects: [
      { id: '1', type: 'bunker', x: 999, z: -50, rotY: 0.5 },
      { id: '2', type: 'invalid-prop', x: 0, z: 0, rotY: 0 },
    ],
  });
  assert.ok(valid);
  assert.equal(valid.name, 'Ridge Assault');
  assert.equal(valid.baseMapId, 'alpine-pass');
  assert.equal(valid.timeOfDay, 'dusk');
  assert.equal(valid.objects.length, 1);
  assert.equal(valid.objects[0].x, 280);
});

test('plane 3-stage views cycle Chase -> Cockpit -> Sight -> Chase with zoomed gunsight FOV', async () => {
  const { nextPlaneViewMode, getPlaneViewParams, isAirMode } = await import('./flight');
  assert.equal(isAirMode('dogfight'), true);
  assert.equal(isAirMode('airstrike'), true);
  assert.equal(isAirMode('tank'), false);
  assert.equal(nextPlaneViewMode('chase'), 'cockpit');
  assert.equal(nextPlaneViewMode('cockpit'), 'sight');
  assert.equal(nextPlaneViewMode('sight'), 'chase');
  assert.equal(getPlaneViewParams('sight', 72).fov, 32);
  assert.ok(getPlaneViewParams('sight', 72).sensMult < 0.5);
});

test('auto-leveling roll banks cleanly during turns and returns toward wings-level when released', async () => {
  const { computeAutoLevelRoll, clampPlanePitch } = await import('./flight');
  const banking = computeAutoLevelRoll(0, 1, 0.2);
  assert.ok(banking > 0.3 && banking < 0.9);
  const leveled = computeAutoLevelRoll(banking, 0, 0.3);
  assert.ok(Math.abs(leveled) < Math.abs(banking));
  assert.ok(clampPlanePitch(2) <= 0.85);
  assert.ok(clampPlanePitch(-2) >= -0.95);
});

test('lead target prediction and heading-up circular air radar clamping work accurately', async () => {
  const { computeLeadPoint, projectRadarBlip } = await import('./flight');
  const lead = computeLeadPoint(0, 100, 0, 0, 100, -100, 40, 0, 0, 200);
  assert.ok(lead.x > 15 && lead.x < 25, `expected lead ahead on +X, got ${lead.x}`);

  // Player facing -Z (yaw=0): target directly behind at +Z should map to ry < 0, and far enemy clamped to edge
  const behind = projectRadarBlip(0, 100, 0, 0, 0, 130, 500, 0, 260, 'enemy-plane', true);
  assert.ok(behind);
  assert.equal(behind.clamped, true);
  assert.ok(behind.ry < -0.9);
  assert.equal(behind.altState, 'above');

  // Target right of player (+X) at yaw=0 maps to rx > 0
  const right = projectRadarBlip(0, 100, 0, 0, 100, 70, 0, Math.PI, 260, 'enemy-plane', true);
  assert.ok(right);
  assert.equal(right.clamped, false);
  assert.ok(right.rx > 0.3 && Math.abs(right.ry) < 0.05);
  assert.equal(right.altState, 'below');
});

