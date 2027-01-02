import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { AnimationClip, Bone, Group, QuaternionKeyframeTrack, Vector3 } from 'three';

// Resolve the same extensionless TypeScript imports as Vite.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && (specifier.startsWith('./') || specifier.startsWith('../')) && !specifier.endsWith('.ts')) {
        return next(specifier + '.ts', context);
      }
      throw error;
    }
  },
});

const { fixedWingStep } = await import('../src/game/flight.ts');
const { GRAND_PRIX_LENGTH, crossesRaceGate, grandPrixGates, nearestRaceProgress, sampleGrandPrix } =
  await import('../src/game/grandPrix.ts');
const { shoreReturn, surfaceStep, suspensionStep, launchTumble, stepTumble } = await import('../src/game/motion.ts');
const {
  NORTH_BAY_BRIDGE, coastBeachWidth, coastConnectorEnd, coastRoadHeight, coastRoadOffset,
  coastRoadRadius, getBridgeHeight, getTerrainHeight, getTravelHeight, isConstructionClosed,
} = await import('../src/game/worldMath.ts');
const { pedestrianContact } = await import('../src/game/vehicleContact.ts');
const { blastWorld, damageWorld, getWorldIntegrity, registerWorldSection, traceGround, traceWorld } =
  await import('../src/game/worldDamage.ts');

test('the continuous coastal road clears the runway and meets every inland connector', () => {
  const period = Math.PI * 2;
  assert.ok(Math.abs(coastRoadRadius(0) - coastRoadRadius(period)) < 0.0001);
  assert.ok(Math.abs(coastRoadRadius(Math.PI) + NORTH_BAY_BRIDGE.approach) < 0.001);
  for (let index = 0; index < 720; index++) {
    const angle = period * index / 720;
    const radius = coastRoadRadius(angle);
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    assert.ok(Math.abs(getTravelHeight(x, z) - coastRoadHeight(x, z)) < 0.12, [x, z].join(','));
    assert.ok(!(x > -212 && x < -43 && z > 134 && z < 176), 'Runway overlap');
    const shore = radius + coastBeachWidth(angle);
    const sample = (r) => getTerrainHeight(Math.sin(angle) * r, Math.cos(angle) * r);
    if (!(x > 0 && Math.abs(z + 95) < 24)) {
      assert.ok(sample(radius + 15) > 1.9, 'Dry upper beach');
      assert.ok(sample(shore + 18) < -0.7, 'Continuous underwater shelf');
    }
  }
  for (const z of [-120, 0, 80]) for (const side of [-1, 1]) {
    const end = coastConnectorEnd(z, side);
    assert.ok(Math.abs(coastRoadOffset(end, z)) < 0.003);
    assert.ok(Math.abs(getTravelHeight(end, z) - coastRoadHeight(end, z)) < 0.001);
  }
});

test('both bridges keep clear water under the deck and the Wonder Ocean Pier extends Island II into the ocean', async () => {
  const { OCEAN_AMUSEMENT_PIER, isOnOceanAmusementPier, sampleAmusementRidePose, sampleCoasterTrack } =
    await import('../src/game/worldMath.ts');
  const bayWater = getTerrainHeight(0, -293);
  assert.ok(bayWater < -2 && getTravelHeight(0, -293, 0.3) === bayWater);
  assert.equal(getTravelHeight(0, -293, 12), getBridgeHeight(-293));
  const east = coastConnectorEnd(-95, 1);
  assert.ok(getTravelHeight(east, -95, 0) < -2.5);
  assert.ok(getTravelHeight(east, -95, 9) > 6.6);
  assert.equal(isConstructionClosed(0, NORTH_BAY_BRIDGE.gate + 0.8), false);
  assert.equal(isConstructionClosed(0, NORTH_BAY_BRIDGE.gate - 1), false);
  // Wonder Ocean Pier deck extends over deep ocean water at z = -620 while keeping water underneath
  assert.ok(isOnOceanAmusementPier(0, -620));
  assert.ok(getTerrainHeight(0, -620) < -2.0);
  assert.equal(getTravelHeight(0, -620, 6), OCEAN_AMUSEMENT_PIER.deckY);
  // Ridable Ferris Wheel, Roller Coaster, Carousel & Drop Tower return finite elevated poses on the pier
  for (const rideId of ['FERRIS', 'COASTER', 'CAROUSEL', 'DROP_TOWER']) {
    const pose = sampleAmusementRidePose(rideId, 4.2);
    assert.ok(Number.isFinite(pose.pos.x) && Number.isFinite(pose.pos.y) && Number.isFinite(pose.pos.z));
    assert.ok(pose.pos.y >= OCEAN_AMUSEMENT_PIER.deckY);
  }
  const track = sampleCoasterTrack(0.25);
  assert.ok(track.pos.y > OCEAN_AMUSEMENT_PIER.deckY + 4 && Math.abs(track.bank) <= 0.6);
});

test('the racing line stays on pavement and rejects backward checkpoint crossings', () => {
  const position = new Vector3();
  assert.ok(GRAND_PRIX_LENGTH > 1450);
  for (let distance = 0; distance < GRAND_PRIX_LENGTH; distance += 0.75) {
    sampleGrandPrix(distance, position);
    const { x, z, y } = position;
    const city = Math.abs(z - 80) <= 10 || Math.abs(x) <= 16;
    const apron = z >= 216 && z <= 225 && x >= -32 && x <= 20;
    assert.ok(city || apron || Math.abs(coastRoadOffset(x, z)) <= 9, [distance, x, z].join(','));
    assert.ok(y >= 3.28, 'No dips below the race surface');
  }
  sampleGrandPrix(100, position);
  assert.ok(Math.abs(nearestRaceProgress(position, 0, 0) - 100) < 3.2);
  for (const gate of grandPrixGates) {
    const center = new Vector3(...gate.position);
    const forward = new Vector3(Math.sin(gate.yaw), 0, Math.cos(gate.yaw));
    const from = center.clone().addScaledVector(forward, -4);
    const to = center.clone().addScaledVector(forward, 8);
    assert.ok(crossesRaceGate(gate, from, to));
    assert.ok(!crossesRaceGate(gate, to, from));
    assert.ok(!crossesRaceGate(gate, from, to.clone().setY(to.y + 9)));
  }
});

test('a fast ramp exit retains upward momentum, lands, and rebounds on the springs', () => {
  const dt = 1 / 60;
  let car = { y: 0, velocity: 0 };
  let lastSupport = 0;
  let apex = 0;
  let airborne = 0;
  let impulse = 0;
  for (let n = 0; n < 125; n++) {
    const x = n * 22 * dt;
    const support = x < 14 ? 2.7 * (x / 14) ** 1.6 : 0;
    const next = surfaceStep(car.y, car.velocity, support, lastSupport, dt);
    lastSupport = support;
    car = next;
    if (!next.grounded) airborne += dt;
    impulse = Math.max(impulse, next.impact);
    apex = Math.max(apex, next.y);
  }
  assert.ok(apex > 3.6 && airborne > 0.8 && impulse > 9);
  assert.equal(car.y, 0);
  let spring = { offset: 0, velocity: -3.5 };
  let rebound = 0;
  for (let n = 0; n < 90; n++) {
    spring = suspensionStep(spring.offset, spring.velocity, dt);
    rebound = Math.max(rebound, spring.offset);
  }
  assert.ok(rebound > 0.022 && Math.abs(spring.offset) < 0.003);
});

const airplane = {
  dt: 1 / 60, speed: 0, pitch: 0, bank: 0, verticalSpeed: 0, throttle: 0.56,
  pitchCommand: 0, bankCommand: 0, takeoffPower: 1, grounded: true, brake: false,
  boost: false, autoLevel: true, integrity: 100, wingHealth: 1,
  thrustSensitivity: 1, steeringSensitivity: 1, failing: false,
};

function simulateFlight(initial, altitude, seconds, controls) {
  let frame = { ...airplane, ...initial };
  let y = altitude;
  let runway = 0;
  let heading = 0;
  let minVertical = 0;
  for (let n = 0; n < seconds / airplane.dt; n++) {
    const input = {
      ...frame, grounded: y <= 0.10 && frame.verticalSpeed <= 0.45, ...controls(n * airplane.dt),
    };
    frame = { ...input, ...fixedWingStep(input) };
    y = Math.max(0, y + frame.verticalSpeed * airplane.dt);
    if (y < 1) runway += frame.speed * airplane.dt;
    minVertical = Math.min(minVertical, frame.verticalSpeed);
    heading += frame.yawRate * airplane.dt;
  }
  return { ...frame, y, runway, heading, minVertical };
}

test('fixed-wing flight rotates from the runway, banks through a turn, and recovers from a stall', () => {
  const cruise = simulateFlight({}, 0, 12, (time) => ({
    pitchCommand: time < 3.6 ? 1 : 0, bankCommand: time > 7 && time < 10 ? 0.85 : 0,
  }));
  assert.ok(cruise.runway > 15 && cruise.runway < 65);
  assert.ok(cruise.y > 18 && cruise.speed > 43 && Math.abs(cruise.verticalSpeed) < 0.4);
  assert.ok(cruise.heading > 1.15 && Math.abs(cruise.bank) < 0.025);
  const recovered = simulateFlight({ speed: 11 }, 95, 8, (time) => ({ throttle: time < 2 ? 0 : 1 }));
  assert.ok(recovered.minVertical < -12 && recovered.y > 30 && recovered.y < 85);
  assert.ok(recovered.speed > 60 && Math.abs(recovered.verticalSpeed) < 0.7);
});

test('the world-edge steering and current blend without moving an in-bounds vehicle', () => {
  assert.deepEqual(shoreReturn(450, 120, 0, 640, 945), { turn: 0, x: 0, z: 0 });
  const flow = shoreReturn(920, 0, Math.PI / 2, 640, 945);
  assert.ok(flow.x < -0.9 && Math.abs(flow.turn) > 2.8);
});

test('swept pedestrian contact scales impulse with speed and rejects a vehicle above the actor', () => {
  const sweep = { start: new Vector3(0, 3.3, 0), end: new Vector3(0, 3.35, 1.2),
    speed: 32, yaw: 0, travel: 1.2, tick: 1 };
  const contact = pedestrianContact(sweep, 0.5, 3.2, 2.6);
  assert.ok(contact && contact.severity > 0.92 && contact.travelZ > 5.8);
  assert.equal(pedestrianContact(sweep, 0.5, 6.3, 2.6), null);
  const fall = launchTumble(contact.travelX, contact.travelZ, contact.severity, contact.side);
  let y = 3.2;
  let highest = 0;
  for (let i = 0; i < 180; i++) {
    y = stepTumble(fall, y, 3.2, 1 / 60).y;
    highest = Math.max(highest, y);
  }
  assert.ok(highest > 4.1 && fall.grounded && fall.bounces >= 2);
  assert.ok(Math.abs(fall.pitch + Math.PI / 2) < 0.03);
});

test('world hits scar and breach only the sections reached by the hit or blast', () => {
  function wall(x, owner) {
    return { owner, label: 'Glass section', material: 'glass', center: new Vector3(x, 5, 16),
      halfSize: new Vector3(0.8, 2, 0.2), hp: 60, maxHp: 60 };
  }
  const first = wall(0, 'test façade');
  const adjacent = wall(2, 'test façade');
  const remote = wall(18, 'remote façade');
  const unregister = [first, adjacent, remote].map(registerWorldSection);
  try {
    const hit = traceWorld(new Vector3(0, 5, 11), new Vector3(0, 0, 1), 8);
    assert.ok(hit && hit.section === first);
    damageWorld(hit, 25);
    assert.equal(first.hp, 35);
    assert.equal(adjacent.hp, 60);
    assert.equal(getWorldIntegrity(first.owner).stage, 'damaged');
    damageWorld(hit, 45);
    blastWorld(hit.point, 4.5, 48, first);
    assert.equal(first.hp, 0);
    assert.ok(adjacent.hp < 60 && remote.hp === 60);
    assert.ok(!traceWorld(new Vector3(0, 5, 11), new Vector3(0, 0, 1), 8));
    const groundHit = traceGround(new Vector3(0, 16, -290), new Vector3(0, -1, 0), 20);
    assert.ok(groundHit && Math.abs(groundHit.point.y - getBridgeHeight(-290)) < 0.06);
  } finally {
    unregister.forEach((remove) => remove());
  }
});

test('screen-center rays hit only actors that overlap the actual aim direction', async () => {
  const { PerspectiveCamera, Raycaster, Vector2 } = await import('three');
  const { targetDistance } = await import('../src/game/aim.ts');
  const camera = new PerspectiveCamera(65, 16 / 9, 0.04, 500);
  camera.position.set(0, 1.25, -4);
  camera.lookAt(0, 1.25, 8);
  camera.updateMatrixWorld();
  const aim = new Raycaster();
  aim.setFromCamera(new Vector2(), camera);
  assert.ok(Math.abs(targetDistance(aim.ray.origin, aim.ray.direction, 0, 0, 8) - 11.66) < 0.04);
  assert.equal(targetDistance(aim.ray.origin, aim.ray.direction, 0.68, 0, 8), Infinity);
  assert.equal(targetDistance(aim.ray.origin, aim.ray.direction, 0, 0, -8), Infinity);
});

test('placed structures share live travel support, rotated collisions, and destructibility', async () => {
  const { construction, planBuild, placeBuild, placedPieces, BUILD_COST } = await import('../src/game/building.ts');
  const old = { type: construction.type, turn: construction.turn, Wood: construction.resources.Wood };
  construction.type = 'Ramp';
  construction.turn = 0;
  const player = new Vector3(34, 3.25, 23);
  const aim = new Vector3(36, 3.2, 28);
  const plan = planBuild(aim, player);
  assert.ok(plan.valid);
  assert.equal(plan.origin.x % 4, 0);
  assert.ok(placeBuild(aim, player));
  try {
    assert.equal(construction.resources.Wood, old.Wood - BUILD_COST);
    assert.equal(placedPieces().length, 1);
    assert.equal(planBuild(aim, player).valid, false);
    const high = getTravelHeight(36, 29.2, 5.9);
    const low = getTravelHeight(36, 26.6, 3.8);
    assert.ok(high - low > 1.2);
    assert.equal(getTravelHeight(36, 29.2, 3.25), getTerrainHeight(36, 29.2));
    const hit = traceWorld(new Vector3(36, 8, 28), new Vector3(0, -1, 0), 8);
    assert.ok(hit?.section && hit.normal.y > 0.8 && hit.normal.z < -0.35);
    damageWorld(hit, 500);
    assert.equal(placedPieces().length, 0);
    assert.equal(getTravelHeight(36, 29.2, 5.9), getTerrainHeight(36, 29.2));
  } finally {
    construction.type = old.type;
    construction.turn = old.turn;
    construction.resources.Wood = old.Wood;
  }
});

test('handbrake retains rear slip and counter-steer settles it progressively', async () => {
  const { rearSlip } = await import('../src/game/motion.ts');
  let grip = { lateral: 0, angle: 0 };
  let drift = { lateral: 0, angle: 0 };
  for (let i = 0; i < 56; i++) {
    grip = rearSlip(24, grip.lateral, 0.83, false, 1, true, 1 / 60);
    drift = rearSlip(24, drift.lateral, 0.83, true, 1, true, 1 / 60);
  }
  assert.ok(drift.angle < -0.29 && Math.abs(grip.angle) < 0.14);
  const before = Math.abs(drift.angle);
  for (let i = 0; i < 18; i++) drift = rearSlip(24, drift.lateral, -0.45, false, 1, true, 1 / 60);
  assert.ok(Math.abs(drift.angle) < before * 0.19);
});

test('both sourced characters contain binary GLB geometry, materials, skeletons, and usable motion clips', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const file of ['quaternius-man.glb', 'quaternius-woman-casual.glb']) {
    const buffer = await readFile(new URL('../public/models/characters/' + file, import.meta.url));
    assert.equal(buffer.toString('ascii', 0, 4), 'glTF');
    assert.equal(buffer.readUInt32LE(4), 2);
    assert.equal(buffer.readUInt32LE(8), buffer.length);
    const end = 20 + buffer.readUInt32LE(12);
    const gltf = JSON.parse(buffer.toString('utf8', 20, end));
    assert.equal(gltf.skins[0].joints.length, 31);
    assert.ok(gltf.materials.every((material) => material.name && material.pbrMetallicRoughness));
    for (const motion of ['Idle', 'Walk', 'Run', 'Death', 'Jump']) {
      const clip = gltf.animations.find((animation) => animation.name.endsWith('_' + motion));
      const skeletonChannels = clip.channels.filter((channel) => gltf.skins[0].joints.includes(channel.target.node));
      assert.ok(skeletonChannels.length >= (motion === 'Idle' ? 8 : 16));
      assert.ok(clip.samplers.some(({ input }) => gltf.accessors[input].count > 4));
    }
    assert.ok(gltf.meshes.some((mesh) => mesh.primitives.some((primitive) =>
      primitive.attributes.JOINTS_0 !== undefined && primitive.attributes.WEIGHTS_0 !== undefined)));
  }
});

test('LOBBY_THEMES and resolveActiveThemeId cover all 4 coastal themes cleanly', async () => {
  const { LOBBY_THEMES, LOBBY_THEME_ORDER, resolveActiveThemeId } =
    await import('../src/game/lobbyThemes.ts');
  assert.deepEqual(LOBBY_THEME_ORDER, [
    'SUNLIT_RIVIERA',
    'SUNSET_BOARDWALK',
    'TACTICAL_OVERLOOK',
    'MIDNIGHT_HARBOR',
  ]);
  for (const id of LOBBY_THEME_ORDER) {
    const theme = LOBBY_THEMES[id];
    assert.ok(theme, `Missing theme ${id}`);
    assert.equal(theme.id, id);
    assert.ok(theme.label.length > 0 && theme.subtitle.length > 0);
    assert.ok(theme.thumbUrl.startsWith('/images/lobby/'));
    assert.match(theme.accentHex, /^#[0-9a-f]{6}$/i);
    assert.equal(theme.sunDir.length, 3);
    assert.ok(theme.fogNear > 0 && theme.fogFar > theme.fogNear);
    assert.ok(theme.exposure >= 0.8 && theme.exposure <= 1.5);
    for (const triplet of [theme.oceanShallow, theme.oceanDeep, theme.oceanFoam]) {
      assert.equal(triplet.length, 3);
      assert.ok(triplet.every((c) => c >= 0 && c <= 1));
    }
  }
  assert.equal(resolveActiveThemeId(true, 'SUNSET_BOARDWALK', 'MIDNIGHT_HARBOR'), 'SUNSET_BOARDWALK');
  assert.equal(resolveActiveThemeId(true, 'TACTICAL_OVERLOOK', 'AUTO'), 'TACTICAL_OVERLOOK');
  assert.equal(resolveActiveThemeId(false, 'SUNLIT_RIVIERA', 'AUTO'), 'SUNLIT_RIVIERA');
  assert.equal(resolveActiveThemeId(false, 'SUNLIT_RIVIERA', 'MIDNIGHT_HARBOR'), 'MIDNIGHT_HARBOR');
});

test('Grand Prix final-sector progress stays bounded and humanoid emote blends smoothly', async () => {
  const finishPoint = new Vector3();
  sampleGrandPrix(GRAND_PRIX_LENGTH * 0.96, finishPoint);
  const progress = nearestRaceProgress(finishPoint, 0, grandPrixGates.length - 1);
  assert.ok(Number.isFinite(progress) && progress > GRAND_PRIX_LENGTH * 0.8 && progress <= GRAND_PRIX_LENGTH);

  const { Bone, Group } = await import('three');
  const { createHumanoidRig, animateHumanoid } = await import('../src/game/humanoid.ts');
  const wrapper = new Group();
  const model = new Group();
  const hips = new Bone(); hips.name = 'Hips';
  const spine = new Bone(); spine.name = 'Spine';
  const spine1 = new Bone(); spine1.name = 'Spine1';
  const head = new Bone(); head.name = 'Head';
  const rightArm = new Bone(); rightArm.name = 'RightArm'; rightArm.position.set(-0.2, 0.2, 0);
  const rightForeArm = new Bone(); rightForeArm.name = 'RightForeArm'; rightForeArm.position.set(0, -0.28, 0);
  const leftArm = new Bone(); leftArm.name = 'LeftArm'; leftArm.position.set(0.2, 0.2, 0);
  const leftForeArm = new Bone(); leftForeArm.name = 'LeftForeArm'; leftForeArm.position.set(0, -0.28, 0);
  hips.add(spine);
  spine.add(spine1);
  spine1.add(head, rightArm, leftArm);
  rightArm.add(rightForeArm);
  leftArm.add(leftForeArm);
  model.add(hips);
  wrapper.add(model);

  const rig = createHumanoidRig(wrapper, model);
  const restRight = rig.joints.RightArm.rest.clone();
  for (let i = 0; i < 20; i++) {
    animateHumanoid(rig, { dt: 1 / 60, time: i / 60, phase: 0, speed: 0, emote: 2.0 - i / 60 });
  }
  assert.ok(rig.emoteBlend > 0.5);
  assert.ok(rig.joints.RightArm.bone.quaternion.angleTo(restRight) > 0.4);
  const phaseAtRelease = rig.emoteElapsed;
  for (let i = 0; i < 45; i++) {
    animateHumanoid(rig, { dt: 1 / 60, time: 1 + i / 60, phase: 0, speed: 0, emote: 0 });
    if (i === 0) assert.ok(rig.emoteElapsed > phaseAtRelease);
  }
  assert.ok(rig.emoteBlend < 0.02);
});

test('pedestrian gait settles into a full walk and ignores stationary jitter at different frame rates', async () => {
  const { Group } = await import('three');
  const { createHumanoidRig, animateHumanoid } = await import('../src/game/humanoid.ts');
  for (const fps of [30, 60, 120]) {
    const wrapper = new Group();
    const model = new Group();
    wrapper.add(model);
    const rig = createHumanoidRig(wrapper, model);
    for (let i = 0; i < fps * 2; i++) {
      animateHumanoid(rig, { dt: 1 / fps, time: i / fps, phase: i * 5 / fps, speed: i < fps ? 1.35 : 0.035 });
      if (i === fps - 1) assert.ok(rig.gait > 0.98);
    }
    assert.ok(rig.gait < 0.001);
  }
});

test('4-point hull buoyancy, chassis weight transfer, and welded character normals behave physically', async () => {
  const { sampleHullBuoyancy, getWaveHeight } = await import('../src/game/worldMath.ts');
  const { computeChassisWeightTransfer } = await import('../src/game/motion.ts');
  const { weldSmoothNormals } = await import('../src/game/humanoid.ts');
  const { BoxGeometry, Mesh } = await import('three');

  // 1. 4-point Archimedes hull buoyancy tracks wave heave and wave slope pitch/roll
  const b0 = sampleHullBuoyancy(240, -180, 0, 3.2, 1.15, 2.5);
  const centerWave = getWaveHeight(240, -180, 2.5);
  assert.ok(Number.isFinite(b0.heave) && Math.abs(b0.heave - centerWave) < 0.35);
  assert.ok(Number.isFinite(b0.pitch) && Math.abs(b0.pitch) < 0.45);
  assert.ok(Number.isFinite(b0.roll) && Math.abs(b0.roll) < 0.45);

  // 2. Chassis weight transfer squats under acceleration, dives under braking, and gains aero downforce
  const accelTransfer = computeChassisWeightTransfer(18, 0.4, 38, -0.18, true);
  const brakeTransfer = computeChassisWeightTransfer(-24, 0, 38, 0, true);
  assert.ok(accelTransfer.squatPitch < 0 && brakeTransfer.squatPitch > 0);
  assert.ok(accelTransfer.aeroDownforce > 1.1 && accelTransfer.aeroDrop < -0.02);
  assert.ok(Math.abs(accelTransfer.cornerRoll) > 0.01);

  // 3. Position-welded normals smooth split hard-edge vertices without mutating vertex count
  const box = new BoxGeometry(1, 1, 1).toNonIndexed();
  const mesh = new Mesh(box);
  const beforeCount = box.attributes.position.count;
  weldSmoothNormals(mesh);
  assert.equal(box.attributes.position.count, beforeCount);
  assert.equal(box.userData.smoothWelded, true);
  const n0 = [box.attributes.normal.getX(0), box.attributes.normal.getY(0), box.attributes.normal.getZ(0)];
  // A welded corner normal on a cube has non-zero components on all 3 axes (~0.577 each)
  assert.ok(Math.abs(n0[0]) > 0.4 && Math.abs(n0[1]) > 0.4 && Math.abs(n0[2]) > 0.4);

  // 4. Native SambaDance / agree emote clip binds to HumanoidRig without altering rest pose
  const { AnimationClip, Bone, Group, QuaternionKeyframeTrack } = await import('three');
  const { createHumanoidRig } = await import('../src/game/humanoid.ts');
  const makeClip = (name) =>
    new AnimationClip(name, 1.0, [
      new QuaternionKeyframeTrack('mixamorigHips.quaternion', [0, 1], [0, 0, 0, 1, 0, 0.1, 0, 0.995]),
      new QuaternionKeyframeTrack('mixamorigSpine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0.1, 0.995]),
    ]);
  const wrapper = new Group();
  const model = new Group();
  const hips = new Bone();
  hips.name = 'mixamorigHips';
  const spine = new Bone();
  spine.name = 'mixamorigSpine';
  hips.add(spine);
  model.add(hips);
  wrapper.add(model);
  const rig = createHumanoidRig(wrapper, model, [makeClip('idle'), makeClip('walk'), makeClip('run'), makeClip('agree')]);
  assert.ok(rig.mixer && rig.clips.idle && rig.clips.walk && rig.clips.run && rig.clips.emote);
});

test('All 5 EMOTE_STYLES animate distinct poses and all Tripo characters are rigged GLBs', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { Bone, Group } = await import('three');
  const { COASTAL_CHARACTERS, EMOTE_STYLES, HERO_ROSTER, KIT_COLORWAYS } = await import('../src/game/store.ts');
  const { createHumanoidRig, animateHumanoid, weldSmoothNormals } = await import('../src/game/humanoid.ts');

  // Verify HERO_ROSTER groups Chloe Reed & Lola Quinn without duplicate personas and includes v3.1 male heroes
  const chloe = HERO_ROSTER.find((h) => h.heroId === 'CHLOE_REED');
  const lola = HERO_ROSTER.find((h) => h.heroId === 'LOLA_QUINN');
  assert.ok(chloe && chloe.costumes.length >= 5, 'Chloe Reed must group 5+ costumes');
  assert.ok(lola && lola.costumes.length >= 4, 'Lola Quinn must group 4+ costumes');
  assert.ok(HERO_ROSTER.some((h) => h.heroId === 'MARCUS_VANCE' && h.gender === 'male'));
  assert.ok(HERO_ROSTER.some((h) => h.heroId === 'LIAM_STERLING' && h.gender === 'male'));
  assert.ok(KIT_COLORWAYS.length >= 5);

  // Verify weldSmoothNormals skips recalculating normals when a normalMap is present
  const { BoxGeometry, Mesh, MeshStandardMaterial, Texture } = await import('three');
  const nmGeo = new BoxGeometry(1, 1, 1).toNonIndexed();
  const customNormalX = 0.1234;
  nmGeo.attributes.normal.setX(0, customNormalX);
  const nmMesh = new Mesh(nmGeo, new MeshStandardMaterial({ normalMap: new Texture() }));
  weldSmoothNormals(nmMesh);
  assert.ok(Math.abs(nmGeo.attributes.normal.getX(0) - customNormalX) < 1e-5, 'normalMap normals must be preserved');

  assert.equal(EMOTE_STYLES.length, 5);
  const makeRig = () => {
    const wrapper = new Group();
    const model = new Group();
    const hips = new Bone(); hips.name = 'Hips';
    const spine = new Bone(); spine.name = 'Spine';
    const spine1 = new Bone(); spine1.name = 'Spine1';
    const head = new Bone(); head.name = 'Head';
    const rightArm = new Bone(); rightArm.name = 'RightArm';
    const rightForeArm = new Bone(); rightForeArm.name = 'RightForeArm';
    const leftArm = new Bone(); leftArm.name = 'LeftArm';
    const leftForeArm = new Bone(); leftForeArm.name = 'LeftForeArm';
    hips.add(spine);
    spine.add(spine1);
    spine1.add(head, rightArm, leftArm);
    rightArm.add(rightForeArm);
    leftArm.add(leftForeArm);
    model.add(hips);
    wrapper.add(model);
    return createHumanoidRig(wrapper, model);
  };

  for (const style of EMOTE_STYLES) {
    const rig = makeRig();
    const restRight = rig.joints.RightArm.rest.clone();
    for (let i = 0; i < 20; i++) {
      animateHumanoid(rig, {
        dt: 1 / 60,
        time: i / 60,
        phase: 0,
        speed: 0,
        emote: 2.0 - i / 60,
        emoteStyle: style.id,
      });
    }
    assert.ok(rig.emoteBlend > 0.5, `Expected emoteBlend > 0.5 for ${style.id}`);
    assert.ok(rig.joints.RightArm.bone.quaternion.angleTo(restRight) > 0.25, `Expected arm pose change for ${style.id}`);
  }

  const tripoEntries = Object.entries(COASTAL_CHARACTERS).filter(([id]) => id.startsWith('TRIPO_'));
  assert.equal(tripoEntries.length, 14);
  for (const [id, spec] of tripoEntries) {
    const filePath = path.resolve(process.cwd(), 'public', spec.url.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing rigged GLB for ${id}: ${filePath}`);
    const buffer = fs.readFileSync(filePath);
    assert.equal(buffer.toString('utf8', 0, 4), 'glTF');
    const jsonLen = buffer.readUInt32LE(12);
    const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + jsonLen));
    assert.ok(Array.isArray(gltf.skins) && gltf.skins.length >= 1, `Expected skin in ${id}`);
    assert.ok(gltf.skins[0].joints.length >= 20, `Expected >=20 joints in ${id}`);
  }

  const v31Entries = Object.entries(COASTAL_CHARACTERS).filter(([, s]) => s.url.includes('-v31'));
  assert.equal(v31Entries.length, 6);
  for (const [id, spec] of v31Entries) {
    const filePath = path.resolve(process.cwd(), 'public', spec.url.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing v3.1 rigged GLB for ${id}: ${filePath}`);
    const buffer = fs.readFileSync(filePath);
    assert.equal(buffer.toString('utf8', 0, 4), 'glTF');
    const jsonLen = buffer.readUInt32LE(12);
    const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + jsonLen));
    assert.ok(Array.isArray(gltf.skins) && gltf.skins.length >= 1, `Expected skin in ${id}`);
    assert.ok(gltf.skins[0].joints.length >= 20, `Expected >=20 joints in ${id}`);
  }

  // Verify Mixamo clip retargeting onto a rotated A-pose skeleton with leg normalization produces valid finite clips
  const { AnimationClip, QuaternionKeyframeTrack } = await import('three');
  const { retargetMixamoClips } = await import('../src/game/humanoid.ts');
  const srcRig = makeRig();
  const tgtWrapper = new Group();
  const tgtModel = new Group();
  tgtModel.rotation.y = -Math.PI / 2;
  const tgtHips = new Bone(); tgtHips.name = 'mixamorig:Hips';
  const tgtSpine = new Bone(); tgtSpine.name = 'mixamorig:Spine';
  const tgtRightArm = new Bone(); tgtRightArm.name = 'mixamorig:RightArm';
  const tgtRightFore = new Bone(); tgtRightFore.name = 'mixamorig:RightForeArm'; tgtRightFore.position.set(0, -0.25, 0);
  const tgtUpLeg = new Bone(); tgtUpLeg.name = 'mixamorig:LeftUpLeg';
  const tgtKnee = new Bone(); tgtKnee.name = 'mixamorig:LeftLeg'; tgtKnee.position.set(0.06, -0.4, 0);
  tgtHips.add(tgtSpine, tgtUpLeg);
  tgtUpLeg.add(tgtKnee);
  tgtSpine.add(tgtRightArm);
  tgtRightArm.add(tgtRightFore);
  tgtModel.add(tgtHips);
  tgtWrapper.add(tgtModel);
  const tgtRig = createHumanoidRig(tgtWrapper, tgtModel, [], 'feminine');
  const srcClip = new AnimationClip('idle', 1, [
    new QuaternionKeyframeTrack('mixamorigRightArm.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, -0.5, 0.866]),
  ]);
  retargetMixamoClips(tgtRig, srcRig, [srcClip], ['idle']);
  assert.ok(tgtRig.mixer && tgtRig.clips.idle, 'Expected retargeted idle clip');
  animateHumanoid(tgtRig, { dt: 1 / 60, time: 0.5, phase: 0, speed: 0 });
  assert.ok(Number.isFinite(tgtRig.joints.RightArm.bone.quaternion.x));
});

test('on-foot strafe matches true Three.js screen-right (D right, A left) and coaster FPV Frenet frame is orthonormal', async () => {
  const { computeFootWishVelocity } = await import('../src/game/motion.ts');
  const { sampleCoasterU, sampleAmusementRidePose, OCEAN_AMUSEMENT_PIER } = await import('../src/game/worldMath.ts');

  // 1. Verify screen-right D (+1) and screen-left A (-1) across 4 cardinal headings
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const fwd = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const expectedRight = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize();
    const rightMove = computeFootWishVelocity(yaw, 0, 1, 5);
    const leftMove = computeFootWishVelocity(yaw, 0, -1, 5);
    assert.ok(Math.abs(rightMove.vx - expectedRight.x * 5) < 1e-6);
    assert.ok(Math.abs(rightMove.vz - expectedRight.z * 5) < 1e-6);
    assert.ok(Math.abs(leftMove.vx + expectedRight.x * 5) < 1e-6);
    assert.ok(Math.abs(leftMove.vz + expectedRight.z * 5) < 1e-6);
  }

  // 2. Verify coaster energy-conserving progress and orthonormal FPV Frenet frame
  const speeds = [];
  for (let t = 0; t < 20; t += 0.8) {
    const u = sampleCoasterU(t);
    assert.ok(u >= 0 && u < 1);
    const pose = sampleAmusementRidePose('COASTER', t);
    assert.ok(pose.pos.y >= OCEAN_AMUSEMENT_PIER.deckY);
    assert.ok(pose.tangent && pose.bankedRight && pose.bankedUp);
    assert.ok(Math.abs(pose.tangent.length() - 1) < 1e-3);
    assert.ok(Math.abs(pose.bankedRight.length() - 1) < 1e-3);
    assert.ok(Math.abs(pose.bankedUp.length() - 1) < 1e-3);
    assert.ok(Math.abs(pose.tangent.dot(pose.bankedRight)) < 1e-3);
    assert.ok(Math.abs(pose.tangent.dot(pose.bankedUp)) < 1e-3);
    assert.ok(typeof pose.speedKmh === 'number' && pose.speedKmh >= 38 && pose.speedKmh <= 132);
    speeds.push(pose.speedKmh);
  }
  assert.ok(Math.max(...speeds) - Math.min(...speeds) >= 25, 'Coaster speed should accelerate strongly on drops');
});

test('expanded main island bounds, coastal headlands, and overlook invariants hold', async () => {
  const {
    MAIN_ISLAND_BOUNDS,
    COASTAL_OVERLOOKS,
    STUNT_RAMPS,
    coastRoadRadius: roadR,
    coastBeachWidth: beachW,
    getTerrainHeight: terrainH,
    getTravelHeight: travelH,
  } = await import('../src/game/worldMath.ts');

  assert.ok(MAIN_ISLAND_BOUNDS.maxRoadRadius >= 300, 'Expected expanded road radius >= 300m');
  assert.ok(MAIN_ISLAND_BOUNDS.maxShoreRadius >= 350, 'Expected expanded shore radius >= 350m');
  assert.ok(MAIN_ISLAND_BOUNDS.terrainCutoffRadius >= 450, 'Expected cutoff radius >= 450m');

  const steps = 360;
  const dTheta = (Math.PI * 2) / steps;
  let plateauArea = 0;
  let dryFootprintArea = 0;
  let measuredMaxRoad = 0;
  let measuredMaxShore = 0;
  for (let i = 0; i < steps; i++) {
    const a = i * dTheta;
    const r = roadR(a);
    const shore = r + beachW(a);
    plateauArea += 0.5 * r * r * dTheta;
    dryFootprintArea += 0.5 * shore * shore * dTheta;
    measuredMaxRoad = Math.max(measuredMaxRoad, r);
    measuredMaxShore = Math.max(measuredMaxShore, shore);
  }
  assert.ok(plateauArea > 215000, `Expected expanded plateau area > 215k m^2, got ${Math.round(plateauArea)}`);
  assert.ok(dryFootprintArea > 305000, `Expected expanded dry footprint > 305k m^2, got ${Math.round(dryFootprintArea)}`);
  assert.ok(measuredMaxRoad <= MAIN_ISLAND_BOUNDS.maxRoadRadius + 1);
  assert.ok(measuredMaxShore <= MAIN_ISLAND_BOUNDS.maxShoreRadius + 1);

  assert.ok(COASTAL_OVERLOOKS.length >= 4);
  for (const overlook of COASTAL_OVERLOOKS) {
    const r = roadR(overlook.angle) + overlook.offset;
    const x = Math.sin(overlook.angle) * r;
    const z = Math.cos(overlook.angle) * r;
    const h = terrainH(x, z);
    assert.ok(Number.isFinite(h) && h > 1.5, `Overlook ${overlook.id} should sit on dry headland (got y=${h})`);
  }

  for (const ramp of STUNT_RAMPS) {
    const baseH = terrainH(ramp.x, ramp.z);
    assert.ok(baseH > 2.5, `Stunt ramp at (${ramp.x},${ramp.z}) should sit on dry land`);
    const topX = ramp.x + Math.sin(ramp.yaw) * (ramp.length * 0.9);
    const topZ = ramp.z + Math.cos(ramp.yaw) * (ramp.length * 0.9);
    assert.ok(travelH(topX, topZ, baseH + ramp.height) > baseH + 1.5);
  }

  // Deep ocean shelf outside expanded terrain cutoff
  for (const [ox, oz] of [[470, 0], [-470, 0], [0, 470]]) {
    assert.equal(terrainH(ox, oz), -6.5);
  }
});

function buildFullRig(createHumanoidRig, withClips = false) {
  const wrapper = new Group();
  const model = new Group();
  const hips = new Bone(); hips.name = 'Hips';
  const spine = new Bone(); spine.name = 'Spine';
  const spine1 = new Bone(); spine1.name = 'Spine1';
  const spine2 = new Bone(); spine2.name = 'Spine2';
  const neck = new Bone(); neck.name = 'Neck';
  const head = new Bone(); head.name = 'Head';
  hips.add(spine);
  spine.add(spine1);
  spine1.add(spine2);
  spine2.add(neck);
  neck.add(head);

  for (const [side, sx] of [['Left', 1], ['Right', -1]]) {
    const shoulder = new Bone(); shoulder.name = `${side}Shoulder`; shoulder.position.set(sx * 0.08, 0.2, 0);
    const arm = new Bone(); arm.name = `${side}Arm`; arm.position.set(sx * 0.14, 0, 0);
    const foreArm = new Bone(); foreArm.name = `${side}ForeArm`; foreArm.position.set(0, -0.28, 0);
    const hand = new Bone(); hand.name = `${side}Hand`; hand.position.set(0, -0.24, 0);
    spine2.add(shoulder);
    shoulder.add(arm);
    arm.add(foreArm);
    foreArm.add(hand);

    const upLeg = new Bone(); upLeg.name = `${side}UpLeg`; upLeg.position.set(sx * 0.11, -0.08, 0);
    const leg = new Bone(); leg.name = `${side}Leg`; leg.position.set(0, -0.42, 0);
    const foot = new Bone(); foot.name = `${side}Foot`; foot.position.set(0, -0.40, 0);
    const toe = new Bone(); toe.name = `${side}ToeBase`; toe.position.set(0, -0.05, 0.12);
    hips.add(upLeg);
    upLeg.add(leg);
    leg.add(foot);
    foot.add(toe);
  }
  model.add(hips);
  wrapper.add(model);

  const clips = withClips
    ? ['idle', 'walk', 'run'].map((name) => new AnimationClip(name, 1.0, [
        new QuaternionKeyframeTrack('Hips.quaternion', [0, 1], [0, 0, 0, 1, 0, 0.05, 0, 0.998]),
        new QuaternionKeyframeTrack('RightArm.quaternion', [0, 1], [0, 0, 0, 1, 0.1, 0, 0, 0.995]),
      ]))
    : [];
  return createHumanoidRig(wrapper, model, clips);
}

test('two-state swimming animation produces distinct finite treading and freestyle poses and fades clips', async () => {
  const { createHumanoidRig, animateHumanoid } = await import('../src/game/humanoid.ts');

  const assertAllJointsFinite = (rig) => {
    for (const [name, joint] of Object.entries(rig.joints)) {
      const q = joint.bone.quaternion;
      assert.ok(
        Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w),
        `Non-finite quaternion on ${name}`
      );
    }
    assert.ok(Number.isFinite(rig.wrapper.rotation.x) && Number.isFinite(rig.wrapper.rotation.z));
    assert.ok(Number.isFinite(rig.wrapper.position.y) && Number.isFinite(rig.wrapper.position.z));
  };

  // 1. Idle treading water (upright sculling & cycling legs)
  const treadRig = buildFullRig(createHumanoidRig, true);
  const restArm = treadRig.joints.RightArm.rest.clone();
  const restLeg = treadRig.joints.LeftUpLeg.rest.clone();
  for (let i = 0; i < 60; i++) {
    animateHumanoid(treadRig, { dt: 1 / 60, time: i / 60, phase: 0, speed: 0, swimming: true, swimSpeed: 0.05 });
  }
  assertAllJointsFinite(treadRig);
  assert.ok(treadRig.swim > 0.9, `Expected rig.swim > 0.9, got ${treadRig.swim}`);
  assert.ok(treadRig.freestyle < 0.05, `Expected rig.freestyle < 0.05 while treading, got ${treadRig.freestyle}`);
  assert.ok(treadRig.wrapper.rotation.x < 0.35, `Treading should remain upright, got pitch ${treadRig.wrapper.rotation.x}`);
  assert.ok(treadRig.joints.RightArm.bone.quaternion.angleTo(restArm) > 0.35, 'Treading arm should scull away from rest');
  assert.ok(treadRig.joints.LeftUpLeg.bone.quaternion.angleTo(restLeg) > 0.15, 'Treading leg should cycle');
  assert.ok(treadRig.clips.idle.getEffectiveWeight() < 0.1, 'Mixamo idle clip should fade out during swim');

  const treadArmSnap = treadRig.joints.RightArm.bone.quaternion.clone();
  const treadLegSnap = treadRig.joints.LeftUpLeg.bone.quaternion.clone();
  const treadTorsoSnap = treadRig.joints.Spine.bone.quaternion.clone();

  // 2. Active freestyle front-crawl (prone horizontal pitch, alternating arms, opposing flutter kick)
  const freeRig = buildFullRig(createHumanoidRig, true);
  for (let i = 0; i < 60; i++) {
    animateHumanoid(freeRig, { dt: 1 / 60, time: i / 60, phase: i * 0.12, speed: 3.6, swimming: true, swimSpeed: 3.6 });
  }
  assertAllJointsFinite(freeRig);
  assert.ok(freeRig.swim > 0.9 && freeRig.freestyle > 0.9);
  assert.ok(freeRig.wrapper.rotation.x > 1.1, `Freestyle should pitch prone > 1.1 rad, got ${freeRig.wrapper.rotation.x}`);
  assert.ok(freeRig.joints.RightArm.bone.quaternion.angleTo(treadArmSnap) > 0.4, 'Freestyle arm must differ from treading');
  assert.ok(freeRig.joints.LeftUpLeg.bone.quaternion.angleTo(treadLegSnap) > 0.25, 'Freestyle leg must differ from treading');
  assert.ok(freeRig.joints.Spine.bone.quaternion.angleTo(treadTorsoSnap) > 0.1, 'Freestyle torso must roll/extend differently from treading');
  assert.ok(
    freeRig.joints.LeftArm.bone.quaternion.angleTo(freeRig.joints.RightArm.bone.quaternion) > 0.5,
    'Freestyle left and right arms should alternate'
  );

  // 3. Sprint freestyle increases stroke cadence
  const normalStrokeBefore = freeRig.stroke;
  animateHumanoid(freeRig, { dt: 1 / 60, time: 1.05, phase: 7, speed: 3.6, swimming: true, swimSpeed: 3.6, sprinting: false });
  const normalDelta = ((freeRig.stroke - normalStrokeBefore) + Math.PI * 2) % (Math.PI * 2);
  const sprintStrokeBefore = freeRig.stroke;
  animateHumanoid(freeRig, { dt: 1 / 60, time: 1.07, phase: 7, speed: 5.0, swimming: true, swimSpeed: 5.0, sprinting: true });
  const sprintDelta = ((freeRig.stroke - sprintStrokeBefore) + Math.PI * 2) % (Math.PI * 2);
  assert.ok(sprintDelta > normalDelta * 1.25, 'Sprint swimming must increase stroke cadence');
});

test('Solis and Azurea rise from sloped shores without extending the main island shelf', async () => {
  const { COASTAL_ATOLLS, MAIN_ISLAND_BOUNDS, atollDistance } = await import('../src/game/worldMath.ts');

  assert.deepEqual([COASTAL_ATOLLS.solis.x, COASTAL_ATOLLS.solis.z], [430, 340]);
  assert.deepEqual([COASTAL_ATOLLS.azurea.x, COASTAL_ATOLLS.azurea.z], [-430, -290]);
  assert.deepEqual(MAIN_ISLAND_BOUNDS, {
    maxRoadRadius: 312,
    maxShoreRadius: 368,
    maxShelfRadius: 435,
    terrainCutoffRadius: 460,
    recommendedTerrainWidth: 1360,
    recommendedTerrainDepth: 1460,
    recommendedTerrainCenterZ: -140,
  });
  for (const [x, z] of [[470, 0], [-470, 0], [0, 470]]) {
    assert.equal(getTerrainHeight(x, z), -6.5, `Expected deep ocean at (${x}, ${z})`);
  }

  for (const [name, atoll] of Object.entries(COASTAL_ATOLLS)) {
    const { x, z, radius } = atoll;
    assert.ok(getTerrainHeight(x, z) > 2.5, `${name} center must be dry`);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const shoreRadius = radius / atollDistance(x + dx * radius, z + dz * radius, atoll);
      const sample = (fraction) => getTerrainHeight(x + dx * shoreRadius * fraction, z + dz * shoreRadius * fraction);
      const heights = [0.84, 0.92, 1, 1.08, 1.16, 1.24, 1.34].map(sample);
      assert.ok(heights[0] > 0 && heights[2] < 0, `${name} should meet sea level along (${dx}, ${dz})`);
      assert.equal(heights.at(-1), -6.5);
      for (let i = 1; i < heights.length; i++) {
        const drop = heights[i - 1] - heights[i];
        assert.ok(drop > 0 && drop < 2.5, `${name} shoreline drop from sample ${i - 1} to ${i} was ${drop}`);
      }
    }
  }
});

test('both Azurea marine ramps rise continuously and preserve the water outside their footprint', async () => {
  const { AZUREA_RAMPS, marineRampHeight } = await import('../src/game/worldMath.ts');
  assert.equal(AZUREA_RAMPS.length, 2);
  for (const { x, z, length, width, rise } of AZUREA_RAMPS) {
    const start = marineRampHeight(x, z);
    assert.ok(start > 0 && start < 0.5);
    let previous = start;
    for (let i = 1; i <= 20; i++) {
      const sampleZ = z + length * i / 20;
      const height = marineRampHeight(x, sampleZ);
      assert.ok(height > previous && height - previous < 1, `Abrupt ramp rise at (${x}, ${sampleZ})`);
      assert.equal(marineRampHeight(x + width / 2, sampleZ), height);
      assert.equal(marineRampHeight(x + width / 2 + 0.1, sampleZ), undefined);
      previous = height;
    }
    assert.ok(Math.abs(previous - start - rise) < 1e-9);
    assert.equal(getTravelHeight(x, z + length, previous), previous);
    assert.equal(marineRampHeight(x, z - 0.1), undefined);
    assert.equal(marineRampHeight(x, z + length + 0.1), undefined);
  }
});

function assertValidJointRotation(joint, label) {
  assert.ok(joint, `Missing ${label}`);
  const { quaternion, rotation } = joint.bone;
  assert.ok([rotation.x, rotation.y, rotation.z, ...quaternion.toArray()].every(Number.isFinite), label);
  assert.ok(Math.abs(quaternion.lengthSq() - 1) < 1e-6, `${label} rotation must be normalized`);
  return quaternion;
}

test('all four amusement rides animate distinct, finite seated joint poses', async () => {
  const { createHumanoidRig, animateHumanoid } = await import('../src/game/humanoid.ts');
  const rides = ['FERRIS', 'COASTER', 'CAROUSEL', 'DROP_TOWER'];
  const keyJoints = ['Spine', 'LeftUpLeg', 'LeftLeg', 'RightArm', 'RightForeArm'];
  for (const time of [0, 0.65, 10.6, 12.2]) {
    const poses = rides.map((ridePose) => {
      const rig = buildFullRig(createHumanoidRig);
      animateHumanoid(rig, { dt: 1 / 60, time, phase: 0, speed: 0, ridePose, lookPitch: 0.2, lookYaw: -0.3 });
      assert.ok(Number.isFinite(rig.wrapper.position.y) && rig.wrapper.position.y < 0, `${ridePose} seat height`);
      for (const [name, joint] of Object.entries(rig.joints)) {
        assertValidJointRotation(joint, `${ridePose} ${name} at ${time}s`);
      }
      for (const name of ['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg']) {
        const joint = rig.joints[name];
        assert.ok(joint.bone.quaternion.angleTo(joint.rest) > 0.65, `${ridePose} must bend ${name}`);
      }
      return keyJoints.map((name) => rig.joints[name].bone.quaternion);
    });
    for (let a = 0; a < rides.length; a++) {
      for (let b = a + 1; b < rides.length; b++) {
        assert.ok(poses[a].some((joint, i) => joint.angleTo(poses[b][i]) > 0.12),
          `${rides[a]} and ${rides[b]} should pose differently at ${time}s`);
      }
    }
  }
});

test('wave emote gives the left arm and forearm finite, articulated motion', async () => {
  const { createHumanoidRig, animateHumanoid } = await import('../src/game/humanoid.ts');
  const rig = buildFullRig(createHumanoidRig);
  const joints = [rig.joints.LeftArm, rig.joints.LeftForeArm];
  let blendedPose;
  let changed = [false, false];
  for (let frame = 0; frame < 90; frame++) {
    const time = frame / 60;
    animateHumanoid(rig, { dt: 1 / 60, time, phase: 0, speed: 0, emote: 2.6 - time, emoteStyle: 'WAVE' });
    const rotations = joints.map((joint) => assertValidJointRotation(joint, joint.bone.name));
    if (frame === 28) {
      assert.ok(rig.emoteBlend > 0.85);
      blendedPose = rotations.map((rotation, i) => {
        assert.ok(rotation.angleTo(joints[i].rest) > 0.2, `${joints[i].bone.name} should leave its rest pose`);
        return rotation.clone();
      });
    } else if (blendedPose) {
      changed = changed.map((moved, i) => moved || rotations[i].angleTo(blendedPose[i]) > 0.04);
    }
  }
  assert.deepEqual(changed, [true, true]);
});

const {
  HYDRO_RINGS, POSTCARDS, capturePostcard, crossesHydroRing, kickBeachBall,
  spinPrizeWheel, stepBeachBall, trampolineLaunchSpeed,
} = await import('../src/game/quirky.ts');

test('trampoline launch speed reaches the requested height and clamps invalid negatives', () => {
  const gravity = 21.5;
  const height = 16;
  const defaults = trampolineLaunchSpeed();
  assert.ok(Math.abs(defaults ** 2 / (2 * gravity) - height) < 1e-9);
  assert.ok(Math.abs(trampolineLaunchSpeed(height * 4, gravity) - 2 * defaults) < 1e-9);
  assert.ok(trampolineLaunchSpeed(height, gravity * 2) > defaults);
  assert.equal(trampolineLaunchSpeed(0, gravity), 0);
  assert.equal(trampolineLaunchSpeed(-1, gravity), 0);
  assert.equal(trampolineLaunchSpeed(height, 0), 0);
  assert.equal(trampolineLaunchSpeed(height, -1), 0);
});

test('beach ball kicks normalize direction, retain momentum and cap the upward impulse', () => {
  const ball = Object.freeze({ x: 4, y: 2, z: -3, vx: 5, vy: -1, vz: -2, radius: 0.5 });
  const kicked = kickBeachBall(ball, 3, 4, 10);
  assert.deepEqual(kicked, kickBeachBall(ball, 30, 40, 10));
  assert.deepEqual([kicked.x, kicked.y, kicked.z, kicked.radius], [4, 2, -3, 0.5]);
  assert.ok(Math.abs(kicked.vx - 7.8) < 1e-9);
  assert.ok(Math.abs(kicked.vz - 7.28) < 1e-9);
  assert.equal(kicked.vy, 5);
  assert.equal(kickBeachBall(ball, 1, 0, 100).vy, 9);
  assert.equal(kickBeachBall({ ...ball, vy: 12 }, 1, 0, 100).vy, 12);
  const noDirection = kickBeachBall(ball, 0, 0, 10);
  assert.equal(noDirection.vx, ball.vx * 0.36);
  assert.equal(noDirection.vz, ball.vz * 0.36);
});

test('beach ball physics moves, drags, bounces, and settles on the surface', () => {
  const floor = 1.5;
  const ball = { x: 0, y: 3, z: 0, vx: 4, vy: 5, vz: -2, radius: 0.5 };
  assert.deepEqual(stepBeachBall(ball, floor, 0), ball);
  const airborne = stepBeachBall(ball, floor, 0.1);
  assert.equal(airborne.x, 0.4);
  assert.equal(airborne.z, -0.2);
  assert.ok(Math.abs(airborne.y - 3.415) < 1e-9);
  assert.ok(Math.abs(airborne.vy - 3.3) < 1e-9);
  assert.ok(airborne.vx > 0 && airborne.vx < ball.vx);
  assert.ok(airborne.vz < 0 && airborne.vz > ball.vz);

  const bounced = stepBeachBall({ ...ball, y: 2.1, vy: -6 }, floor, 0.1);
  assert.equal(bounced.y, floor + ball.radius);
  assert.ok(bounced.vy > 0 && bounced.vy < 6);
  const rolling = stepBeachBall({ ...ball, y: floor + ball.radius, vy: 0 }, floor, 1 / 60);
  assert.equal(rolling.y, floor + ball.radius);
  assert.equal(rolling.vy, 0);
  assert.ok(rolling.vx < stepBeachBall(ball, floor, 1 / 60).vx, 'Ground drag should exceed air drag');
});

test('postcards award chips only on the first capture and complete on the fourth unique card', () => {
  assert.equal(POSTCARDS.length, 4);
  let collection = Object.freeze([]);
  for (const [i, { id }] of POSTCARDS.entries()) {
    const captured = capturePostcard(collection, id);
    assert.equal(collection.length, i, 'Capturing a card must leave the prior collection intact');
    assert.equal(captured.captured, true);
    assert.equal(captured.chips, 350);
    assert.equal(captured.count, i + 1);
    assert.equal(captured.complete, i === 3);
    collection = Object.freeze(captured.collected);
    const duplicate = capturePostcard(collection, id);
    assert.deepEqual(duplicate, { captured: false, chips: 0, count: i + 1, complete: i === 3, collected: collection });
  }
  assert.deepEqual(collection, POSTCARDS.map(({ id }) => id));
});

test('hydro rings detect swept crossings through the aperture at any yaw and height', () => {
  for (const ring of [HYDRO_RINGS[0], HYDRO_RINGS.find(({ y }) => y > 10)]) {
    const point = (depth, lateral = 0, vertical = 0) => ({
      x: ring.x + Math.sin(ring.yaw) * depth + Math.cos(ring.yaw) * lateral,
      y: ring.y + vertical,
      z: ring.z + Math.cos(ring.yaw) * depth - Math.sin(ring.yaw) * lateral,
    });
    assert.equal(crossesHydroRing(ring, point(-16, -10), point(16, 10)), true, 'Fast diagonal crossing');
    assert.equal(crossesHydroRing(ring, point(8), point(-8)), true, 'Reverse crossing');
    assert.equal(crossesHydroRing(ring, point(-8), point(0)), true, 'Segment ends at the ring');
    assert.equal(crossesHydroRing(ring, point(-8), point(-2)), false, 'Same side of the ring');
    assert.equal(crossesHydroRing(ring, point(0), point(0)), false, 'Stationary at the ring');
    assert.equal(crossesHydroRing(ring, point(-8, 5.6), point(8, 5.6)), false, 'Lateral miss');
    assert.equal(crossesHydroRing(ring, point(-8, 0, 5.6), point(8, 0, 5.6)), false, 'Vertical miss');
    assert.equal(crossesHydroRing(ring, point(-8, 4), point(8, 4)), true, 'Inside default radius');
    assert.equal(crossesHydroRing(ring, point(-8, 4), point(8, 4), 3), false, 'Outside custom radius');
  }
});

test('prize wheel resolves each reward at the exact random roll thresholds', () => {
  for (const [roll, result] of [
    [0, 'jackpot'], [0.219999, 'jackpot'], [0.22, 'speed'],
    [0.629999, 'speed'], [0.63, 'neon'], [0.999999, 'neon'],
  ]) {
    let calls = 0;
    assert.equal(spinPrizeWheel(() => { calls++; return roll; }), result, `Reward for a roll of ${roll}`);
    assert.equal(calls, 1);
  }
});

const {
  ZIPLINES, ZIPLINE_HANG_HEIGHT, ziplineProgress, sampleZipline, SUNBURST_RELICS, collectRelic, SKY_HOOPS, crossesSkyHoop,
  advanceSkyCombo, SKY_COMBO_SECONDS, TURBO_PADS, crossesTurboPad, applyTurboPad, TURBO_COOLDOWN,
  FINALE_SHELLS, FINALE_DURATION, FINALE_COOLDOWN, launchFinale, finaleIsActive,
} = await import('../src/game/worldActivities.ts');

test('all three catenary ziplines sample exact endpoints and clamp ride progress', () => {
  assert.equal(ZIPLINES.length, 3);
  for (const line of ZIPLINES) {
    assert.equal(ziplineProgress(-8, line.seconds), 0);
    assert.equal(ziplineProgress(line.seconds / 2, line.seconds), 0.5);
    assert.equal(ziplineProgress(line.seconds * 2, line.seconds), 1);
    assert.deepEqual(sampleZipline(line, -1), line.start);
    assert.deepEqual(sampleZipline(line, 2), line.end);
    const middle = sampleZipline(line, 0.5);
    assert.ok(Math.abs(middle.y - ((line.start.y + line.end.y) / 2 - line.sag)) < 1e-9);
    assert.ok(sampleZipline(line, 0.25).y < line.start.y * 0.75 + line.end.y * 0.25);
    for (let i = 1; i <= 20; i++) {
      const point = sampleZipline(line, i / 20);
      assert.ok(point.y < sampleZipline(line, (i - 1) / 20).y);
      assert.ok(point.y - ZIPLINE_HANG_HEIGHT - getTravelHeight(point.x, point.z) > 0.1);
    }
  }
});

test('ten sunbursts award each pickup once and pay the grand bonus exactly once', () => {
  assert.equal(SUNBURST_RELICS.length, 10);
  assert.equal(new Set(SUNBURST_RELICS.map(({ id }) => id)).size, 10);
  let collected = [];
  let chips = 0;
  for (const [i, relic] of SUNBURST_RELICS.entries()) {
    const result = collectRelic(collected, relic.id);
    assert.equal(result.pickedUp, true);
    assert.equal(result.complete, i === 9);
    assert.equal(result.bonus, i === 9 ? 5000 : 0);
    assert.equal(result.chips, i === 9 ? 5500 : 500);
    assert.equal(collected.length, i);
    collected = result.collected;
    chips += result.chips;
    const duplicate = collectRelic(collected, relic.id);
    assert.equal(duplicate.collected, collected);
    assert.equal(duplicate.pickedUp, false);
    assert.equal(duplicate.chips, 0);
  }
  assert.equal(chips, 10000);
});

test('sky hoops detect swept crossings and reward distinct gates from ×1 through ×6', () => {
  assert.equal(SKY_HOOPS.length, 6);
  let combo = { visited: [], until: 0 };
  for (const [i, hoop] of SKY_HOOPS.entries()) {
    const longitudinal = (distance, altitude = 0) =>
      ({ x: hoop.x + Math.sin(hoop.yaw) * distance, y: hoop.y + altitude, z: hoop.z + Math.cos(hoop.yaw) * distance });
    const enter = longitudinal(-48), leave = longitudinal(48);
    assert.equal(crossesSkyHoop(hoop, enter, leave), true);
    assert.equal(crossesSkyHoop(hoop, leave, enter), true);
    assert.equal(crossesSkyHoop(hoop, enter, longitudinal(0)), true);
    assert.equal(crossesSkyHoop(hoop, longitudinal(0), leave), false);
    assert.equal(crossesSkyHoop(hoop, enter, longitudinal(-15)), false);
    assert.equal(crossesSkyHoop(hoop, longitudinal(-48, hoop.radius + 1), longitudinal(48, hoop.radius + 1)), false);
    const result = advanceSkyCombo(combo, i, 1 + i * 12);
    combo = result.state;
    assert.equal(result.multiplier, i + 1);
    assert.equal(result.chips, 300 * (i + 1));
    assert.equal(advanceSkyCombo(combo, i, 2 + i * 12).chips, 0);
    if (i > 0 && i < 5) assert.equal(advanceSkyCombo(combo, 0, 2 + i * 12).chips, 0);
  }
  assert.equal(advanceSkyCombo(combo, 4, 61 + SKY_COMBO_SECONDS).multiplier, 1);
});

test('turbo pads reject reverse, wide and airborne sweeps and grant a cooldown-limited 16 m/s surge', () => {
  const pad = TURBO_PADS.find(({ id }) => id === 'airport');
  const approach = { x: pad.x + 10, y: pad.y, z: pad.z };
  const exit = { x: pad.x - 10, y: pad.y, z: pad.z };
  assert.equal(crossesTurboPad(pad, approach, exit), true);
  assert.equal(crossesTurboPad(pad, exit, approach), false);
  assert.equal(crossesTurboPad(pad, { ...approach, z: pad.z + 10 }, { ...exit, z: pad.z + 10 }), false);
  assert.equal(crossesTurboPad(pad, { ...approach, y: pad.y + 8 }, { ...exit, y: pad.y + 8 }), false);
  assert.equal(applyTurboPad(0, 5, 0).triggered, false);
  const boost = applyTurboPad(0, 5, 22);
  assert.deepEqual(boost, { triggered: true, readyAt: 5 + TURBO_COOLDOWN, speed: 38 });
  assert.equal(applyTurboPad(boost.readyAt, boost.readyAt - 0.01, 38).speed, 38);
  assert.equal(applyTurboPad(boost.readyAt, boost.readyAt, 38).speed, 54);
});

test('Grand Finale has eighteen scheduled shells, a twelve-second active window and a separate console cooldown', () => {
  assert.equal(FINALE_SHELLS.length, 18);
  assert.equal(FINALE_DURATION, 12);
  assert.ok(FINALE_SHELLS.every((at, i) => at >= 0 && at < FINALE_DURATION && (!i || at > FINALE_SHELLS[i - 1])));
  const idle = { startedAt: 0, activeUntil: 0, readyAt: 0 };
  assert.equal(finaleIsActive(idle, 0), false);
  const finale = launchFinale(idle, 40);
  assert.equal(finaleIsActive(finale, 39.99), false);
  assert.equal(finaleIsActive(finale, 40), true);
  assert.equal(finaleIsActive(finale, 51.999), true);
  assert.equal(finaleIsActive(finale, 52), false);
  assert.equal(launchFinale(finale, 40 + FINALE_COOLDOWN - 0.001), finale);
  assert.equal(launchFinale(finale, 40 + FINALE_COOLDOWN).activeUntil, 52 + FINALE_COOLDOWN);
});

test('Grand Central paving supports both approaches and stays clear at the crossing', () => {
  for (const x of [-17.5, 17.5]) {
    assert.ok(Math.abs(getTravelHeight(x,26) - (getTerrainHeight(0,40.5)+.18)) < .001);
    assert.equal(getTravelHeight(x,0),getTerrainHeight(x,0));
  }
});

test('Marina arrival is on the dock with the rental berth in reach', async () => {
  const { arriveAtMarina, arriveDowntown, downtown } = await import('../src/game/arrival.ts');
  const { simState } = await import('../src/game/store.ts');
  const { nearRental, onMarinaDock, JET_SKI } = await import('../src/game/marina.ts');
  arriveAtMarina();
  assert.ok(onMarinaDock(simState.playerPos.x,simState.playerPos.z));
  assert.ok(nearRental(simState.playerPos.x,simState.playerPos.z));
  assert.equal(simState.activeBoatIdx,JET_SKI);
  assert.ok(!onMarinaDock(simState.boatPos.x,simState.boatPos.z));
  arriveDowntown();
  assert.equal(simState.mode,'FOOT');
  assert.equal(simState.playerPos.x,downtown.spawnFootX);
  assert.equal(simState.playerPos.z,downtown.spawnFootZ);
});

test('banked flight eases into turns and rolls out after releasing the stick', () => {
  const tap = fixedWingStep({...airplane,grounded:false,speed:54,bankCommand:1});
  assert.ok(tap.yawRate > 0 && tap.yawRate < .1);
  const turn=simulateFlight({speed:54},150,2,()=>({bankCommand:1}));
  const out=simulateFlight(turn,turn.y,1.5,()=>({bankCommand:0}));
  assert.ok(turn.yawRate>.4 && Math.abs(out.yawRate)<.01);
});

test('each electric vehicle has four wheels and both powerboats have finite hulls',async()=>{
  const {electricVehicle}=await import('../src/game/electricFleet.ts');
  const {roadEVs,launchModel}=await import('../src/game/extendedFleet.ts');
  for(const ev of roadEVs){
    const model=electricVehicle(ev.model);
    for(const id of ['fl','fr','rl','rr'])assert.ok(model.getObjectByName('wheel-'+id));
  }
  for(const cat of [true,false]){
    const hull=launchModel(cat).children[0].geometry;
    hull.computeBoundingSphere();
    assert.ok(hull.boundingSphere.radius>3 && hull.boundingSphere.radius<7);
  }
});

test('both jetties reward timing and the four-fish collection only once',async()=>{
  const {CoastActivities, FISHING, nearActivity}=await import('../src/game/coastLife.ts');
  const life=new CoastActivities(), wallet={chips:0};
  let t=0;
  for(const place of ['marina','solis']){
    assert.equal(nearActivity(FISHING[place]),place);
    for(const delay of [.2,.85]){
      life.tick(place,t);
      assert.equal(life.interact(wallet,t,0),'cast');
      assert.equal(life.tick(place,t+1.81),'bite');
      assert.equal(life.interact(wallet,t+1.8+delay),'catch');
      t+=10;
    }
  }
  assert.equal(wallet.chips,1600);
  life.tick('solis',t);
  life.interact(wallet,t,0);life.tick('solis',t+2);
  life.interact(wallet,t+2);
  assert.equal(wallet.chips,1780);
});

test('jet ski sprint orders gates, times the run and keeps the fastest result',async()=>{
  const {BaySprint,BUOYS}=await import('../src/game/marina.ts');
  const race=new BaySprint();
  for(const dt of [1,2]){
    race.start();
    race.step(...BUOYS[3],dt);
    // Return to the approach side before threading the start line.
    race.step(BUOYS[0][0],326,dt);
    assert.equal(race.gate,0);
    const results=BUOYS.map(([x,z])=>race.step(x,z,dt));
    assert.equal(results.at(-1),dt===1?'record':'finish');
    assert.equal(race.best,BUOYS.length-1);
    assert.equal(race.gate,-1);
  }
});

test('Cybercab can serve each new boulevard stop through the light cycle',async()=>{
  const {stops,cab,pickupNear,dispatchCab,stepCab,boardCab}=await import('../src/game/traffic.ts');
  for(const stop of stops){
    dispatchCab(pickupNear(17.5,26),stop);
    let t=0;
    while(t<240 && cab.state!=='arrived'){
      if(cab.state==='waiting')boardCab();
      stepCab(.05,t);t+=.05;
    }
    assert.equal(cab.state,'arrived',stop.name);
    assert.ok(Math.abs(cab.z-stop.z)<.05,stop.name);
  }
});

test('Bay Sprint requires a forward crossing inside the marked posts', async () => {
  const { crossing, BERTH, GATE_HALF_WIDTH, BaySprint } = await import('../src/game/marina.ts');
  const x = BERTH.x;
  assert.equal(crossing(0,x,345,x,349), undefined);
  assert.equal(crossing(0,x,351,x,345), undefined);
  assert.equal(crossing(0,x+GATE_HALF_WIDTH+1,345,x+GATE_HALF_WIDTH+1,355), undefined);
  assert.equal(crossing(0,x,345,x,355), .5);
  const race = new BaySprint();
  race.start();
  race.step(x,349,.1);
  race.step(x,351,.1);
  assert.equal(race.elapsed,.05);
  race.step(x,423,2);
  race.step(x,425,.1);
  assert.ok(Math.abs(race.splits[1]-2.1)<1e-6);
  race.stop(true);
  assert.equal(race.retry,15);
  race.step(x,425,16);
  assert.equal(race.retry,0);
  race.start();
  assert.deepEqual(race.splits,[]);
});

test('the giant duck clears every Bay Sprint approach', async () => {
  const { course, BERTH, GATE_HALF_WIDTH } = await import('../src/game/marina.ts');
  const { DUCK } = await import('../src/game/quirky.ts');
  let previous = BERTH;
  for (const g of course) {
    const distance = Math.hypot(g.x-previous.x,g.z-previous.z);
    const along = Math.min(distance,Math.max(0,(DUCK.x-previous.x)*g.nx+(DUCK.z-previous.z)*g.nz));
    assert.ok(Math.hypot(previous.x+along*g.nx-DUCK.x, previous.z+along*g.nz-DUCK.z)>DUCK.radius+GATE_HALF_WIDTH);
    previous = g;
  }
});

test('rent, miss, restart, cancel, retry and recover at Marina Bay', async (t) => {
  const { arriveAtMarina } = await import('../src/game/arrival.ts');
  const { simState:s } = await import('../src/game/store.ts');
  const { baySprint:race, BERTH } = await import('../src/game/marina.ts');
  const { coastalPrompt, interactCoast, stepBaySprint } = await import('../src/game/coastalPlay.ts');
  const oldWindow = globalThis.window;
  const events = new EventTarget();
  globalThis.window = events;
  t.after(()=>{globalThis.window=oldWindow;race.stop();arriveAtMarina();s.boatDamage.wrecked=false;});
  s.startMenuOpen=false;
  s.gameMode='FREE_ROAM';
  arriveAtMarina();
  assert.ok(interactCoast());
  assert.equal(s.mode,'BOAT');
  assert.ok(interactCoast());
  assert.equal(race.gate,0);
  s.boatPos.set(135,0,351);
  stepBaySprint(.05);
  assert.match(coastalPrompt(),/Missed gate/);
  interactCoast();
  assert.equal(s.boatPos.z,BERTH.z);
  s.boatPos.set(BERTH.x,0,351);
  stepBaySprint(.05);
  assert.equal(race.gate,1);
  interactCoast();
  assert.match(coastalPrompt(),/Retry/);
  interactCoast();
  assert.equal(race.gate,0);
  s.boatDamage.wrecked=true;
  let repairs=0;
  events.addEventListener('repair-vehicle',()=>repairs++);
  interactCoast();
  assert.equal(repairs,1);
  assert.equal(race.gate,-1);
});

test('glancing dock hits keep motion along the pier and head-on hits rebound', async () => {
  const { dockContact } = await import('../src/game/marina.ts');
  const scrape = dockContact(113.7,325,113.5,326);
  assert.equal(scrape.slide,true);
  assert.ok(Math.abs(scrape.x-113.595)<1e-6);
  assert.equal(scrape.z,326);
  assert.ok(scrape.normal < .2);
  const direct = dockContact(114,325,113,325);
  assert.equal(direct.slide,false);
  assert.equal(direct.normal,1);
  assert.equal(dockContact(114,325,114,326),undefined);
});

test('traffic resolves real bumper clearance without damaging stationary or separating vehicles', async () => {
  const {trafficContact}=await import('../src/game/vehicleContact.ts');
  const at=(x,z)=>new Vector3(x,3,z);
  const car=[0,3,0,0,0,.95,2.3];
  const contact=(a,b,target=car)=>trafficContact(a,b,0,.95,2.3,target,.05);
  assert.equal(contact(at(2.1,0),at(2.1,0)),undefined);
  assert.equal(contact(at(0,4.4),at(0,4.4)).closing,0);
  assert.equal(contact(at(0,4.2),at(0,4.5)).closing,0);
  assert.equal(contact(at(0,4),at(0,5)),undefined);
  const hit=contact(at(0,-5),at(0,-4));
  assert.ok(Math.abs(hit.depth-.6)<1e-6);
  assert.equal(hit.closing,20);
  assert.equal(hit.nz,-1);
  const moving=[0,3,0,0,12,.95,2.3];
  assert.ok(Math.abs(contact(at(0,-5),at(0,-4),moving).closing-8)<1e-6);
  assert.equal(contact(at(0,-5),at(0,-4.4),moving).closing,0);
  assert.equal(contact(at(0,-5),at(0,-4),[0,6,0,0,0,.95,2.3]),undefined);
  const cross=contact(at(0,-4),at(0,-2),[0,3,0,Math.PI/2,0,.95,2.3]);
  assert.ok(Math.abs(cross.depth-1.25)<1e-6);
});

test('EV impact changes only local bodywork, repair restores original positions and paint',async()=>{
  const {electricVehicle,dentPanel,restorePanels,fleet}=await import('../src/game/electricFleet.ts');
  for(const name of Object.keys(fleet).filter(n=>n!=='Cybercab')){
    const model=electricVehicle(name,true);
    const geometry=model.getObjectByName('coachwork').geometry;
    const positions=geometry.attributes.position.array;
    const colors=geometry.attributes.color.array;
    const original=positions.slice(), paint=colors.slice();
    const wheels=model.getObjectByName('wheel-fl').geometry.attributes.position.array;
    const tyre=wheels.slice();
    const nose=fleet[name].length*.5;
    for(let i=0;i<4;i++)dentPanel(model,new Vector3(.2,.6,nose),.8);
    assert.notDeepEqual(positions,original);
    assert.notDeepEqual(colors,paint);
    assert.deepEqual(wheels,tyre);
    assert.ok(positions.every(Number.isFinite));
    for(let i=2;i<positions.length;i+=3){
      if(original[i]<0)assert.equal(positions[i],original[i]);
      assert.ok(Math.abs(positions[i]-original[i])<=.351);
    }
    restorePanels(model);
    assert.deepEqual(positions,original);
    assert.deepEqual(colors,paint);
    assert.ok(model.getObjectByName('stop-lamps').material.emissive.r>0);
  }
});

test('pedestrians pass on opposite sides, yielding only to approaching walkers',async()=>{
  const {passingOffset}=await import('../src/game/sidewalk.ts');
  const a={kind:'STRIP',x:18,laneCoord:18,z:10,dir:1,speed:1.5};
  const b={...a,z:12,dir:-1};
  assert.ok(passingOffset(a,[a,b])<-.45);
  assert.ok(passingOffset(b,[a,b])>.45);
  assert.equal(passingOffset(a,[a,{...b,dir:1}]),0);
  assert.equal(passingOffset(a,[a,{...b,z:8}]),0);
  assert.equal(passingOffset(a,[a,{...b,x:20}]),0);
  assert.equal(passingOffset({...a,kind:'CROSSWALK'},[b]),0);
  assert.equal(passingOffset({...a,speed:0},[b]),0);
});

test('pedestrian glances are bounded and ignore distant and rear passers-by',async()=>{
  const {glance}=await import('../src/game/sidewalk.ts');
  assert.equal(glance(1,12,0),0);
  assert.equal(glance(0,-2,0),0);
  assert.ok(glance(-1,2,0)<0);
  assert.ok(glance(1,2,0)>0);
  assert.ok(Math.abs(glance(2,0,0))<=1.1);
  assert.ok(Math.abs(glance(-.1,-2,Math.PI))<.1);
});

test('Bay Sprint cues follow steering and precision scores the swept line only', async () => {
  const { BaySprint, BUOYS, exitDirection } = await import('../src/game/marina.ts');
  assert.equal(exitDirection(0), 'STRAIGHT');
  assert.equal(exitDirection(1), 'LEFT');
  assert.equal(exitDirection(7), 'RIGHT');
  assert.equal(exitDirection(9), 'FINISH');
  const race = new BaySprint();
  race.start();
  race.step(...BUOYS[0], .05);
  assert.equal(race.bonus, 0);
  race.step(108.4, 423, .05);
  race.step(120.4, 425, .05);
  assert.equal(race.bonus, 25);
  race.start();
  race.step(...BUOYS[0], .05);
  race.step(120.4, 424, .05);
  assert.equal(race.gate, 2);
  assert.equal(race.bonus, 0);
  race.start();
  for (const gate of BUOYS) race.step(...gate, 1);
  assert.equal(race.bonus, 225);
  assert.equal(race.retry, 15);
});

test('Bay Sprint awards precision chips only once per finish and clears them on retry', async t => {
  const { baySprint: race, BUOYS, JET_SKI } = await import('../src/game/marina.ts');
  const { simState: s } = await import('../src/game/store.ts');
  const { stepBaySprint } = await import('../src/game/coastalPlay.ts');
  const saved = {...race};
  const chips = s.chips;
  const pos = s.boatPos.clone();
  const state = { mode:s.mode, activeBoatIdx:s.activeBoatIdx, startMenuOpen:s.startMenuOpen,
    vehicleWrecked:s.vehicleWrecked, chips };
  const coastal = {...s.coastal, burst:{...s.coastal.burst}};
  t.after(()=>{
    Object.assign(s, state);
    Object.assign(s.coastal,coastal);
    Object.assign(race,saved);
    s.boatPos.copy(pos);
  });
  Object.assign(s, { mode:'BOAT', activeBoatIdx:JET_SKI, startMenuOpen:false, vehicleWrecked:false });
  race.best = Infinity;
  race.start();
  for (const [x,z] of BUOYS) {
    assert.equal(s.chips, chips);
    s.boatPos.set(x,0,z);
    stepBaySprint(.05);
  }
  assert.equal(s.chips, chips+975);
  stepBaySprint(.05);
  assert.equal(s.chips, chips+975);
  race.start();
  assert.equal(race.centers, 0);
});

test('Grand Prix lights count down one per second and clear after launch', async () => {
  const { startSignal } = await import('../src/game/grandPrix.ts');
  const row = (t,elapsed=0) => [0,1,2].map(i=>startSignal(t,elapsed,i));
  assert.deepEqual(row(2.99), ['red','off','off']);
  assert.deepEqual(row(2), ['red','red','off']);
  assert.deepEqual(row(.01), ['red','red','red']);
  assert.deepEqual(row(0), ['green','green','green']);
  assert.deepEqual(row(0,2.6), ['off','off','off']);
});

test('Grand Prix rivals hold clear of the player on launch and brake for a sideways car', async () => {
  const { raceRivals, rivalClearance, racePace } = await import('../src/game/grandPrix.ts');
  const player = new Vector3(-7,3.285,143), rival = new Vector3();
  const { trafficContact } = await import('../src/game/vehicleContact.ts');
  for (const spec of raceRivals) {
    let d=spec.grid, speed=0;
    for(let i=0;i<150;i++) {
      const heading=sampleGrandPrix(d,rival,spec.lane);
      speed=racePace(speed,spec.pace,rivalClearance(rival,heading,player,Math.PI),.02);
      d+=speed*.02;
      const yaw=sampleGrandPrix(d,rival,spec.lane);
      assert.equal(trafficContact(player,player,Math.PI,1.1,2.45,
        [rival.x,rival.y,rival.z,yaw,speed,1.08,2.3],.02),undefined);
    }
    assert.ok(d>10);
  }
  const yaw=sampleGrandPrix(55,rival);
  const ahead=new Vector3(Math.sin(yaw),0,Math.cos(yaw));
  player.copy(rival).addScaledVector(ahead,12);
  player.x+=3*Math.cos(yaw);
  player.z-=3*Math.sin(yaw);
  assert.equal(rivalClearance(rival,yaw,player,yaw),Infinity);
  const gap=rivalClearance(rival,yaw,player,yaw+Math.PI/2);
  assert.ok(gap>8 && gap<9);
  assert.ok(racePace(25,38,gap,.05)<25);
  assert.equal(racePace(12,38,0,.05),0);
});

test('rival approaches a blocked first bend without pushing through the stopped car', async () => {
  const { rivalClearance, racePace } = await import('../src/game/grandPrix.ts');
  const { trafficContact } = await import('../src/game/vehicleContact.ts');
  const player = new Vector3(), rival = new Vector3();
  const yaw=sampleGrandPrix(60,player,4.25);
  for (const dt of [.05,1/60]) {
    let d=25, speed=21;
    for(let i=0;i<6/dt;i++) {
      const heading=sampleGrandPrix(d,rival,4.25);
      speed=racePace(speed,20,rivalClearance(rival,heading,player,yaw),dt);
      d+=speed*dt;
      const angle=sampleGrandPrix(d,rival,4.25);
      assert.equal(trafficContact(player,player,yaw,1.1,2.45,
        [rival.x,rival.y,rival.z,angle,speed,1.08,2.3],dt),undefined);
    }
    assert.ok(d>50 && d<60 && speed<.01);
  }
});

test('Grand Prix drivers pass a stopped car on the straight and return after clearance',async()=>{
  const { advanceRival,gridState,raceRivals }=await import('../src/game/grandPrix.ts');
  const { trafficContact }=await import('../src/game/vehicleContact.ts');
  for(const dt of [1/20,1/60]) for(const playerSpeed of [0,4]) {
    const cars=raceRivals.map(gridState);
    const player=new Vector3(-4.5,3.285,119), point=new Vector3();
    let cleared=false;
    for(let i=0;i<6/dt;i++) {
      const start=player.clone();
      player.z-=playerSpeed*dt;
      for(const [j,car] of cars.entries()){
        const lane=car.lane;
        advanceRival(cars,j,i*dt,dt,player,Math.PI,playerSpeed);
        const yaw=sampleGrandPrix(car.distance,point,car.lane)+car.steer;
        assert.ok(Math.abs(lane-car.lane)<=car.speed*dt*.38+1e-8);
        assert.equal(trafficContact(start,player,Math.PI,1.1,2.45,
          [point.x,point.y,point.z,yaw,car.speed,1.08,2.3],dt),undefined);
        if(j===0 && point.z<player.z-5) cleared=true;
      }
    }
    assert.ok(cleared);
    assert.equal(cars[0].lane,raceRivals[0].lane);
  }
});

test('rivals yield when the passing lane is occupied, and never initiate in the first turn',async()=>{
  const { advanceRival,gridState,raceRivals }=await import('../src/game/grandPrix.ts');
  const player=new Vector3(-4.5,3.285,119);
  const cars=raceRivals.map(gridState);
  Object.assign(cars[1],{lane:1,destination:1,from:1});
  for(let i=0;i<240;i++) advanceRival(cars,0,i/60,1/60,player,Math.PI,0);
  assert.equal(cars[0].lane,raceRivals[0].lane);
  assert.equal(cars[0].speed,0);
  cars.length=1;
  Object.assign(cars[0],{distance:40,speed:12});
  const yaw=sampleGrandPrix(40,player,cars[0].lane);
  player.x+=28*Math.sin(yaw);
  player.z+=28*Math.cos(yaw);
  advanceRival(cars,0,0,.05,player,yaw,0);
  assert.equal(cars[0].destination,cars[0].lane);
});

test('all three rival rigs rotate tires and steer without spinning the brake calipers',async()=>{
  const { GLTFLoader }=await import('three/addons/loaders/GLTFLoader.js');
  const { readFile }=await import('node:fs/promises');
  const { rivalRig }=await import('../src/game/rivalRig.ts');
  const { raceRivals }=await import('../src/game/grandPrix.ts');
  for (const {file} of raceRivals) {
    const bytes=await readFile(new URL('../public/models/'+file+'.glb',import.meta.url));
    const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
    const animate=rivalRig(scene);
    animate(0,Math.PI-.02,10,.05,false);
    animate(.5,-Math.PI+.02,10,.05,false);
    for(const key of ['fl','fr','rl','rr']){
      const rotation=scene.getObjectByName('wheel-'+key).rotation.x;
      assert.ok(rotation>1.3 && rotation<1.7);
      assert.equal(Math.abs(scene.getObjectByName('caliper-'+key)?.rotation.x ?? 0),0);
    }
    const steering=scene.getObjectByName('steer-fl');
    assert.ok(steering.rotation.y>0 && steering.rotation.y<.2);
    animate(-9,Math.PI,0,.05,true);
    assert.equal(steering.rotation.y,0);
  }
});

test('a rival delays its return if the player is closing from behind',async()=>{
  const { advanceRival,gridState,raceRivals }=await import('../src/game/grandPrix.ts');
  const car={...gridState(raceRivals[0]),lane:.85,from:.85,destination:.85,distance:15,speed:20};
  const player=new Vector3(-4.5,3.285,140);
  advanceRival([car],0,1,.02,player,Math.PI,35);
  assert.equal(car.destination,.85);
  advanceRival([car],0,1.02,.02,player,Math.PI,10);
  assert.equal(car.destination,raceRivals[0].lane);
});

test('arm IK reaches a rotated and scaled grip, limiting overextension without stretching bones',async()=>{
  const { createHumanoidRig }=await import('../src/game/humanoid.ts');
  const { reach,holdBars,holdGun,holdPick }=await import('../src/game/grip.ts');
  const rig=buildFullRig(createHumanoidRig);
  const root=new Group(), mount=new Group();
  root.add(rig.wrapper,mount);
  root.rotation.set(.16,1.76,-.24);
  root.position.set(33,11,-50);
  rig.wrapper.scale.setScalar(.9);
  const world=k=>rig.joints['Right'+k].bone.getWorldPosition(new Vector3());
  const shoulder=world('Arm');
  const point=root.localToWorld(new Vector3(-.08,.16,.31));
  reach(rig,'Right',point);
  assert.ok(world('Hand').distanceTo(point)<.00001);
  reach(rig,'Right',new Vector3(4,1,0));
  assert.ok(Math.abs(world('Hand').distanceTo(shoulder)-.52*.9)<.001);
  assert.ok(Math.abs(world('ForeArm').distanceTo(shoulder)-.28*.9)<.00001);
  for(let slot=0;slot<5;slot++) for(const pitch of [-1,0,1]){
    const tip=holdGun(rig,mount,slot,pitch,.5,1);
    assert.ok(tip.toArray().every(Number.isFinite));
    assert.ok(world('Hand').distanceTo(shoulder)<.47);
  }
  rig.aim=1;
  holdPick(rig,mount,.8);
  holdBars(rig,root);
  assert.ok(world('Hand').toArray().every(Number.isFinite));
});

test('west stunt pier offers a steeper clear ramp away from Bay Sprint',async()=>{
  const { STUNT_PIER:r,BAY_RAMP:primary }=await import('../src/game/marina.ts');
  const { marineRampHeight }=await import('../src/game/worldMath.ts');
  assert.ok(r.rise>primary.rise);
  assert.ok(r.x+r.width/2<primary.x-primary.width/2);
  assert.equal(marineRampHeight(r.x,r.z+r.length),r.rise+.24);
  assert.equal(marineRampHeight(r.x,r.z+r.length+.01),undefined);
  for(let i=0;i<=r.length;i++)assert.ok(getTerrainHeight(r.x,r.z+i)<0);
});

test('new Polyfork traffic models include wheel rigs and attribution',async()=>{
  const { readdir,readFile }=await import('node:fs/promises');
  const dir=new URL('../public/models/polyfork/',import.meta.url);
  const models=(await readdir(dir)).filter(f=>f.endsWith('.glb'));
  const credits=await readFile(new URL('CREDITS.txt',dir),'utf8');
  assert.equal(models.length,12);
  for(const model of models){
    const data=await readFile(new URL(model,dir));
    const gltf=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
    for(const id of ['fl','fr','rl','rr'])assert.ok(gltf.nodes.some(n=>n.name==='wheel-'+id),model+' '+id);
    assert.ok(credits.includes(model.slice(0,-4)));
  }
});

test('blood effects require an enabled setting and a hit through shields', async () => {
  const { injurePlayer } = await import('../src/game/combat.ts');
  const { simState: s } = await import('../src/game/store.ts');
  const { environmentEffects } = await import('../src/game/worldDamage.ts');
  const previous = { ...s };
  const queued = environmentEffects.splice(0);
  try {
    for (const [blood, shield, expected] of [[true, 20, 0], [false, 0, 0], [true, 5, 1]]) {
      Object.assign(s, { mode: 'FOOT', brResult: null, playerHp: 100, playerShield: shield,
        botImpactCooldown: 0, controlSettings: { ...previous.controlSettings, blood } });
      assert.equal(injurePlayer(10), true);
      assert.equal(s.playerHp, 100 - Math.max(0, 10 - shield));
      assert.equal(environmentEffects.splice(0).filter(e => e.kind === 'blood').length, expected);
    }
  } finally {
    Object.assign(s, previous);
    environmentEffects.splice(0, environmentEffects.length, ...queued);
  }
});

test('first-person grips follow the five gun models and preserve the aim line', async () => {
  const { fitViewArm, viewDrop } = await import('../src/game/viewHands.ts');
  const { weaponGrips } = await import('../src/game/grip.ts');
  const { WEAPON_SPECS } = await import('../src/game/store.ts');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { readFile } = await import('node:fs/promises');
  const { Box3 } = await import('three');
  const hand = new Group(), sleeve = new Group();
  for (const [index, spec] of WEAPON_SPECS.entries()) {
    const bytes = await readFile(new URL('../public'+spec.url, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset+bytes.byteLength), '');
    scene.scale.setScalar(.85);
    const height = new Box3().setFromObject(scene).getSize(new Vector3()).y;
    for (const aim of [0,.5,1]) assert.ok(viewDrop(height,aim) - height*.72 > .025, spec.id);
    for (const side of [-1,1]) {
      fitViewArm(hand,sleeve,side,index,null);
      const i = side === 1 ? 0 : 2;
      if(index===0 && side===1){
        // Top and bottom centre of the sloped grip measured on gun_ar.glb at .85 scale.
        for(const [along,y,z] of [[.055,.120,.191],[-.058,.011,.225]]){
          const point=hand.localToWorld(new Vector3(0,along,0));
          assert.ok(point.distanceTo(new Vector3(0,y,z))<.005);
        }
      }else if(index===1 && side===1){
        // Handle centres measured on the imported scattergun at .85 scale.
        for(const [along,y,z] of [[-.062,.011,.154],[0,.058,.133]]){
          const point=hand.localToWorld(new Vector3(0,along,0));
          assert.ok(point.distanceTo(new Vector3(0,y,z))<.004);
        }
      }else{
        assert.equal(hand.position.z,-weaponGrips[index][i]);
        assert.equal(hand.position.y,weaponGrips[index][i+1]);
      }
      assert.ok(sleeve.localToWorld(new Vector3(0,1,0)).distanceTo(side===-1 ? new Vector3(-.50,-.37,.225) : new Vector3(.4,-.27,.74)) < 1e-6);
    }
  }
});

test('first-person hands stay on the angled tool shaft', async () => {
  const { fitViewArm } = await import('../src/game/viewHands.ts');
  const hand = new Group(), pick = new Group();
  pick.scale.setScalar(.62);
  pick.rotation.set(.46,.2,.48);
  for (const side of [-1,1]) {
    fitViewArm(hand,new Group(),side,0,pick);
    const local = pick.worldToLocal(hand.position.clone()).applyAxisAngle(new Vector3(0,0,1),.12);
    assert.ok(local.distanceTo(new Vector3(0,side === 1 ? -.19 : .09,0)) < 1e-6);
  }
});

const mags = await import('../src/game/magazine.ts');
function kit() {
  return { ...mags.newMagazines([30,8,5,100,4].map(clipSize => ({clipSize}))),
    ammo: 30, maxAmmo: 30, activeWeaponIdx: 0 };
}

test('last shot starts one timed refill and held fire cannot bypass it', () => {
  for (let slot=0; slot<5; slot++) {
    const s=kit();
    mags.equip(s,slot,false);
    s.ammo=1;
    assert.ok(mags.consumeRound(s));
    assert.equal(s.ammo,0);
    const half=s.reloadLeft/2;
    mags.tickMagazine(s,half);
    assert.equal(mags.reloadPose(s),1);
    assert.equal(mags.reloadProgress(s),.5);
    assert.equal(mags.consumeRound(s),false);
    mags.tickMagazine(s,half);
    assert.equal(s.ammo,s.maxAmmo);
    assert.equal(mags.reloadPose(s),0);
    assert.equal(mags.reloadProgress(s),0);
  }
});

test('swapping interrupts a reload and preserves rounds across rapid cycling', () => {
  const s=kit();
  mags.consumeRound(s);
  mags.startReload(s);
  mags.equip(s,0);
  assert.equal(s.ammo,29);
  assert.ok(s.reloadLeft);
  mags.equip(s,1);
  assert.equal(s.reloadLeft,0);
  assert.equal(mags.visibleSlot(s),0);
  mags.tickMagazine(s,.05);
  mags.equip(s,2);
  assert.equal(mags.visibleSlot(s),0);
  assert.equal(mags.consumeRound(s),false);
  mags.tickMagazine(s,mags.DRAW_TIME/2);
  assert.equal(mags.visibleSlot(s),2);
  assert.equal(mags.drawPose(s),1);
  mags.tickMagazine(s,mags.DRAW_TIME/2);
  assert.ok(mags.consumeRound(s));
  mags.equip(s,0);
  assert.equal(s.ammo,29);
  mags.equip(s,2);
  assert.equal(s.ammo,4);
});

test('return to empty magazine resumes reload and a full pickup clears the timer', () => {
  const s=kit();
  s.ammo=1;
  mags.consumeRound(s);
  mags.equip(s,1);
  mags.equip(s,0);
  mags.tickMagazine(s,.3);
  assert.equal(s.ammo,0);
  assert.ok(s.reloadLeft>0);
  s.ammo=s.maxAmmo;
  mags.tickMagazine(s,.01);
  assert.equal(s.reloadLeft,0);
  assert.ok(mags.consumeRound(s));
});

test('the support hand reaches under the receiver and returns to its original grip',async()=>{
  const { fitViewArm }=await import('../src/game/viewHands.ts');
  const hand=new Group(), arm=new Group();
  for(let i=0;i<5;i++){
    fitViewArm(hand,arm,-1,i,null);
    const rest=hand.position.clone();
    fitViewArm(hand,arm,-1,i,null,i===0 ? .2 : .25);
    assert.ok(hand.position.x<-.08 && hand.position.y<rest.y);
    fitViewArm(hand,arm,-1,i,null,1);
    assert.ok(arm.localToWorld(new Vector3(0,1,0)).distanceTo(new Vector3(-.50,-.37,.225))<1e-6);
    fitViewArm(hand,arm,-1,i,null,0);
    assert.ok(rest.distanceTo(hand.position)<1e-6);
  }
});

test('service repairs only the occupied vehicle, never the driver or parked fleet', async () => {
  const { serviceVehicle } = await import('../src/game/service.ts');
  const s = {
    mode:'FOOT', playerHp:57, playerShield:26, vehicleHp:17, vehicleWrecked:false,
    carDamage:{hp:17,wrecked:false}, boatDamage:{hp:0,wrecked:true},
  };
  const parked = structuredClone(s);
  assert.equal(serviceVehicle(s),0);
  assert.deepEqual(s, parked);
  s.mode='CAR';
  assert.equal(serviceVehicle(s),83);
  assert.deepEqual(s.carDamage,{hp:100,wrecked:false});
  assert.deepEqual(s.boatDamage, parked.boatDamage);
  assert.equal(serviceVehicle(s),0);
  s.mode='BOAT';
  s.vehicleWrecked=true;
  assert.equal(serviceVehicle(s),100);
  assert.deepEqual(s.boatDamage,{hp:100,wrecked:false});
  assert.equal(s.vehicleWrecked,false);
  assert.equal(s.playerHp,57);
  assert.equal(s.playerShield,26);
});

test('in-flight service preserves momentum and attitude unless recovering a wreck', async () => {
  const { serviceVehicle } = await import('../src/game/service.ts');
  const { freshAircraftDamage } = await import('../src/game/store.ts');
  const s = {mode:'PLANE', aircraftDamage:freshAircraftDamage(), planePitch:.18, planeRoll:-.44,
    planeVel:new Vector3(14,9,52), planeSpeed:56};
  assert.equal(serviceVehicle(s),0);
  s.aircraftDamage.left=30;
  assert.equal(serviceVehicle(s),70);
  assert.deepEqual(s.planeVel.toArray(),[14,9,52]);
  assert.equal(s.planePitch,.18);
  assert.equal(s.planeRoll,-.44);
  Object.assign(s.aircraftDamage,{state:'wrecked',hull:0});
  assert.equal(serviceVehicle(s),100);
  assert.equal(s.planeVel.length(),0);
  assert.equal(s.planeRoll,0);
  assert.deepEqual(s.aircraftDamage,freshAircraftDamage());
});

test('dock sweeps stop all nine hulls at the pier at multiple simulation rates',async()=>{
  const {dockContact,hullSizes,overlapsDock}=await import('../src/game/marina.ts');
  assert.equal(hullSizes.length,9);
  for(const [slot,[,length]] of hullSizes.entries()) {
    for(const rate of [20,60,120]) {
      let z=354, hit;
      for(let i=0;i<rate;i++){
        const next=z-34/rate;
        hit=dockContact(110,z,110,next,slot,Math.PI);
        if(hit)break;
        z=next;
      }
      assert.ok(hit);
      assert.equal(hit.slide,false);
      assert.equal(hit.contactZ,332);
      assert.ok(Math.abs(hit.z-332-length)<.016);
      assert.equal(overlapsDock(110,hit.z,slot,Math.PI),false);
      assert.equal(dockContact(110,hit.z,110,hit.z+1,slot,Math.PI),undefined);
    }
  }
});

test('dock clearance follows heading and allows the jet ski rental exit',async()=>{
  const {dockContact,overlapsDock,BERTH,JET_SKI}=await import('../src/game/marina.ts');
  assert.equal(overlapsDock(115,326,0,0),false);
  assert.equal(overlapsDock(115,326,0,Math.PI/2),true);
  assert.equal(dockContact(BERTH.x,BERTH.z,BERTH.x,345,JET_SKI,0),undefined);
  const beam=dockContact(118,325,114,325,0,0);
  assert.ok(Math.abs(beam.x-114.63)<.016);
  const reverse=dockContact(110,350,110,270,0,0);
  assert.ok(Math.abs(reverse.z-337.31)<.016);
  const scrape=dockContact(113.5,325,113.3,326,JET_SKI,-.04);
  assert.ok(scrape.slide && scrape.normal<.2);
  assert.equal(scrape.z,326);
});

test('walking pairs step clear of the bumper and wait for the rear in either direction', async () => {
  const { vehicleSidestep, stepAside } = await import('../src/game/sidewalk.ts');
  for(const hz of [20,60,120]) for(const speed of [14,-10]) for(const side of [-1,1]) {
    const p={dodgeX:0,dodgeZ:0};
    for(let i=0;i<2*hz;i++) {
      const gap=(1-i/hz)*speed;
      const goal=vehicleSidestep(0,gap,0,speed,p.dodgeX,p.dodgeZ,side);
      stepAside(p,goal?.x??0,goal?.z??0,1/hz,goal?4.5:1.9);
      if(Math.abs(gap)<3) assert.ok(p.dodgeX*side>1.6);
      assert.equal(p.dodgeZ,0);
    }
    assert.ok(Math.abs(p.dodgeX)<1);
  }
  assert.equal(vehicleSidestep(3,6,0,12,0,0,1),undefined);
  assert.equal(vehicleSidestep(0,-6,0,12,0,0,1),undefined);
  assert.equal(vehicleSidestep(0,6,0,0,0,0,1),undefined);
});

test('a downtown pavement step cannot launch a car at high frame rates',()=>{
  for(const hz of [20,60,120]) {
    let last=getTravelHeight(21.02,13)+.085;
    let car={y:last,velocity:0};
    for(let i=1;i<=hz;i++) {
      const support=getTravelHeight(21.02,13+12*i/hz)+.085;
      car=surfaceStep(car.y,car.velocity,support,last,1/hz,Math.abs(support-last)>.09);
      assert.ok(car.grounded);
      assert.ok(Math.abs(car.velocity)<.01);
      last=support;
    }
  }
});

test('a blocked sidewalk exit redirects the walker or leaves them in place', async()=>{
  const { vehicleSidestep }=await import('../src/game/sidewalk.ts');
  const away=vehicleSidestep(-.02,11,0,14,0,0,1,(x)=>x>0);
  assert.ok(away.x < -2);
  assert.equal(vehicleSidestep(0,11,0,14,0,0,1,()=>true),undefined);
  const turn=vehicleSidestep(8,0,Math.PI/2,12,0,0,1,(x,z)=>z<0);
  assert.ok(turn.z>2 && Math.abs(turn.x)<.001);
});

test('Grand Prix guides lead into the first right turn and flag excess speed before the apex', async () => {
  const { buildCornerGuides, cornerWarning } = await import('../src/game/grandPrix.ts');
  const guides = buildCornerGuides();
  assert.ok(guides.length > 0 && guides.length < 120);
  const approach = guides.find(({position: p}) => p.x < 0 && p.z > 110 && p.z < 115);
  const apex = guides.find(({position: p}) => Math.abs(p.x) < 2 && Math.abs(p.z - 85) < 3);
  const exit = guides.find(({position: p}) => Math.abs(p.x - 19) < 2 && Math.abs(p.z - 80) < 2);
  assert.ok(approach && apex && exit);
  assert.ok(Math.cos(approach.yaw) < -.98 && Math.sin(exit.yaw) > .98);
  assert.ok(approach.speed > apex.speed && exit.speed > apex.speed);
  assert.equal(cornerWarning(18, approach.speed), 0);
  assert.equal(cornerWarning(30, approach.speed), 1);
  assert.equal(cornerWarning(42, approach.speed), 2);
  for (const g of guides) assert.ok(g.speed >= 14 && g.speed <= 60 && Number.isFinite(g.position.y));
});

test('fishing secures the grip before launch and retrieves the float only on a catch', async () => {
  const { castMotion, reelMotion, CoastActivities } = await import('../src/game/coastLife.ts');
  assert.equal(castMotion(0,-2).grip, 0);
  assert.equal(castMotion(.4,-1).grip, 1);
  assert.equal(castMotion(.4,-1).flight, 0);
  assert.equal(castMotion(1,-1).flight, 1);
  assert.equal(castMotion(2,.2).strike, 1);
  assert.equal(reelMotion(0).flight, 1);
  assert.equal(reelMotion(.45).flight, 0);
  const life = new CoastActivities(), wallet = {chips:0};
  life.tick('marina',0);
  life.interact(wallet,0,0);
  assert.equal(life.tick('marina',3.2),'miss');
  assert.equal(life.landed,null);
  life.tick('solis',4);
  life.interact(wallet,4,0);
  assert.equal(life.interact(wallet,6),'catch');
  assert.equal(life.landed.site,'solis');
  life.tick('solis',6.46);
  assert.equal(life.landed,null);
  life.tick('solis',9);
  life.interact(wallet,9,0);
  life.tick(null,9.2);
  assert.equal(life.cast,null);
  assert.equal(life.landed,null);
});

test('view gloves stay on the fishing rod through casts and restore firearm sleeve scale', async () => {
  const { fitRodArm, fitViewArm } = await import('../src/game/viewHands.ts');
  const { castMotion, reelMotion } = await import('../src/game/coastLife.ts');
  const root = new Group(), hand = new Group(), sleeve = new Group(), shaft = new Group();
  root.add(hand,sleeve);
  root.scale.setScalar(.72);
  for (const yaw of [0,Math.PI/2]) {
    root.rotation.y = yaw + Math.PI;
    for (const pitch of [castMotion(.42,-1).angle,castMotion(.7,-1).angle,
      castMotion(2,.2).angle,reelMotion(.35).angle]) {
      shaft.rotation.set(pitch,yaw,0,'YXZ');
      for (const side of [-1,1]) {
        fitRodArm(hand,sleeve,side,pitch,root.scale.x,1);
        const target = shaft.localToWorld(new Vector3(0,side === 1 ? -.055 : .115,0));
        assert.ok(hand.getWorldPosition(new Vector3()).distanceTo(target)<1e-6);
        assert.ok(sleeve.localToWorld(new Vector3(0,1,0)).distanceTo(
          root.localToWorld(new Vector3(side*.48,-.34,.74))) < 1e-6);
      }
    }
  }
  fitViewArm(hand,sleeve,1,0,null);
  assert.equal(hand.scale.x,1);
  assert.equal(sleeve.scale.x,1);
  assert.equal(sleeve.scale.z,1);
});

test('float clears the dock lip even from the rear during a wave trough', async () => {
  const { FISHING } = await import('../src/game/coastLife.ts');
  const { DOCKS } = await import('../src/game/marina.ts');
  const { SOLIS_JETTY } = await import('../src/game/worldMath.ts');
  const pier = DOCKS.find(d => d.x === FISHING.marina.x);
  for (const [site, rear, edge, water] of [
    [FISHING.marina,324,pier.z+pier.depth/2,FISHING.marina.floatZ],
    [FISHING.solis,499,SOLIS_JETTY.endX,FISHING.solis.floatX],
  ]) {
    const eye = site.y + .08 + 1.64;
    const sightHeight = eye + (-.9-eye) * (edge-rear)/(water-rear);
    assert.ok(water > edge && sightHeight > site.y + .05, site.name);
  }
});

test('imported body panels crush in car space, spare wheels and restore exact GLB buffers', async () => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { Box3 } = await import('three');
  const { readFile } = await import('node:fs/promises');
  const { registerBodywork } = await import('../src/game/bodywork.ts');
  const { dentPanel, restorePanels } = await import('../src/game/electricFleet.ts');
  for (const [name,scale,length] of [['gt3_car',1.08,5.087],['wedge_coupe',1.12,5.001],
    ['muscle_car',1.1,5.214],['stretch_limo',.96,8.16]]) {
    const data = await readFile(new URL('../public/models/'+name+'.glb',import.meta.url));
    const {scene} = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
    scene.scale.setScalar(scale);
    scene.rotation.y = Math.PI;
    const box = new Box3().setFromObject(scene);
    scene.position.copy(box.getCenter(new Vector3())).negate();
    scene.position.y = -box.min.y;
    const wrapper = new Group();
    wrapper.position.set(450,3,200);
    wrapper.rotation.y = 1.27;
    wrapper.add(scene);
    const {length: measured,width} = registerBodywork(wrapper);
    assert.ok(Math.abs(measured-length)<.01 && width>2 && width<2.5,name);
    const originals = new Map();
    scene.traverse(n=>{ if(n.isMesh) originals.set(n,n.geometry); });
    const hit = new Vector3(.22,.48,measured/2);
    for (let i=0;i<4;i++) dentPanel(wrapper,hit,.9);
    let changed = false;
    for (const [mesh,geo] of originals) {
      if (mesh.geometry === geo) continue;
      for (let n=mesh;n;n=n.parent) assert.doesNotMatch(n.name,/^(wheel|steer|tyre|caliper)/);
      const p=mesh.geometry.attributes.position, rest=geo.attributes.position;
      for (let i=0;i<p.count;i++) {
        const d = new Vector3().fromBufferAttribute(p,i).distanceTo(new Vector3().fromBufferAttribute(rest,i))*scale;
        assert.ok(d < .56,name);
        if (d>.02) changed = true;
      }
    }
    assert.ok(changed,name);
    restorePanels(wrapper);
    for (const [mesh,geo] of originals) assert.equal(mesh.geometry,geo);
  }
});

test('dense panels share bounded GPU damage with shadow pass and clear on repair', async () => {
  const { Mesh, PlaneGeometry, MeshStandardMaterial, ShaderLib } = await import('three');
  const { registerBodywork, crushBodywork, resetBodywork } = await import('../src/game/bodywork.ts');
  const wrapper = new Group(), material = new MeshStandardMaterial();
  const panel = new Mesh(new PlaneGeometry(2,1,225,225), material);
  panel.position.z = 2.5;
  wrapper.add(panel);
  const wheel = new Mesh(panel.geometry,material);
  wheel.name = 'wheel_fl';
  wheel.position.z = -2.5;
  wrapper.add(wheel);
  registerBodywork(wrapper);
  assert.equal(wheel.material,material);
  function compile(mat,source) {
    const shader = {...source,uniforms:{}};
    mat.onBeforeCompile(shader);
    assert.ok(shader.vertexShader.includes('transformed += mat3(carToPanel)'));
    return shader.uniforms;
  }
  const color = compile(panel.material,ShaderLib.standard);
  const depth = compile(panel.customDepthMaterial,ShaderLib.depth);
  assert.equal(color.panelHits.value,depth.panelHits.value);
  for(let i=0;i<4;i++) crushBodywork(wrapper,new Vector3(0,.55,2.5),.4);
  assert.equal(color.panelCount.value,1);
  assert.equal(color.panelHits.value[1].w,1);
  const front=color.panelHits.value[1].clone();
  crushBodywork(wrapper,new Vector3(.89,.55,2.5),.72);
  assert.equal(depth.panelCount.value,2);
  assert.deepEqual(color.panelHits.value[1],front);
  assert.equal(color.panelHits.value[5].w,.72);
  crushBodywork(wrapper,new Vector3(-.9,.55,2.5),.12);
  assert.equal(color.panelHits.value[5].x,.89);
  assert.equal(depth.panelCount.value,2);
  assert.equal(panel.geometry,wheel.geometry);
  resetBodywork(wrapper);
  assert.equal(depth.panelCount.value,0);
  assert.ok(color.panelHits.value.every(hit=>hit.w===0));
});

test('pedestrians clear both limo bumpers and stay outside a drifting car’s current lane', async () => {
  const { vehicleSidestep } = await import('../src/game/sidewalk.ts');
  const limo = {halfLength:4.08,halfWidth:1.066,lateralSpeed:0};
  for (const sign of [-1,1]) {
    const gap = sign*3.9;
    assert.equal(vehicleSidestep(0,gap,0,0,0,0,1),undefined);
    const goal = vehicleSidestep(0,gap,0,0,0,0,1,undefined,limo);
    assert.ok(goal.x > 2.17);
    assert.ok(vehicleSidestep(0,-sign*4.8,0,sign*14,0,0,1,undefined,limo));
    assert.equal(vehicleSidestep(0,-sign*5.2,0,sign*14,0,0,1,undefined,limo),undefined);
    const slide = {...limo,lateralSpeed:sign*4};
    const leading = vehicleSidestep(sign*3,10,0,12,0,0,sign,undefined,slide);
    const trailing = vehicleSidestep(-sign,10,0,12,0,0,sign,undefined,slide);
    assert.ok(sign*leading.x > 1);
    assert.ok(sign*trailing.x < -1);
  }
});

test('pedestrian contact uses actual bumper length, direction and lateral travel', () => {
  for (const sign of [-1,1]) for (const hz of [20,60,120]) {
    const step = 12/hz;
    const sweep = { start:new Vector3(),end:new Vector3(0,0,sign*step),speed:sign*12,
      yaw:0,travel:step,tick:1,halfLength:4.08,halfWidth:1.066 };
    const z = sign*(4.38+step);
    const hit = pedestrianContact(sweep,.3,0,z);
    assert.ok(hit && sign*hit.travelZ>0);
    assert.equal(pedestrianContact({...sweep,halfLength:2.22},.3,0,z),null);
    assert.equal(pedestrianContact(sweep,1.45,0,z),null);
    assert.equal(pedestrianContact(sweep,0,0,-sign*4),null);
    assert.equal(pedestrianContact(sweep,0,0,sign*(4.4+step)),null);
    const slide = {...sweep,speed:0,lateralSpeed:sign*12,end:new Vector3(sign*step,0,0)};
    const side = pedestrianContact(slide,sign*(1.37+step),0,3);
    assert.ok(side && sign*side.travelX>0);
    assert.equal(pedestrianContact(slide,sign*(1.37+step),0,4.5),null);
  }
});

test('Bay Sprint replays only the fastest completed run and interpolates heading across pi', async () => {
  const { BaySprint, BUOYS } = await import('../src/game/marina.ts');
  const race = new BaySprint();
  const pose = {x:0,z:0,lift:0,yaw:0};
  const lap = (dt, height) => {
    race.start();
    race.step(...BUOYS[0],dt,0,Math.PI-.1);
    race.step(BUOYS[0][0],360,dt,height,-Math.PI+.1);
    for (const point of BUOYS.slice(1)) race.step(...point,dt);
  };
  race.start();
  race.step(...BUOYS[0],.1);
  assert.equal(race.readGhost(pose),false);
  lap(.5,3);
  const best = race.best;
  lap(.8,6);
  assert.equal(race.best,best);
  race.start();
  assert.equal(race.readGhost(pose),false);
  race.step(...BUOYS[0],.1);
  race.step(...BUOYS[0],.25);
  assert.ok(race.readGhost(pose));
  assert.equal(pose.z,355);
  assert.equal(pose.lift,1.5);
  assert.ok(Math.abs(pose.yaw-Math.PI)<1e-6);
  assert.ok(Math.abs(pose.turnRate-.4)<1e-6);
  assert.equal(pose.speed,20);
  assert.equal(pose.climb,6);
  race.stop(true);
  assert.equal(race.readGhost(pose),false);
  lap(.25,2);
  assert.ok(race.best<best);
  race.start();
  race.step(...BUOYS[0],.1);
  race.step(...BUOYS[0],.25);
  assert.ok(race.readGhost(pose));
  assert.equal(pose.lift,2);
  race.step(...BUOYS[0],best+1);
  assert.equal(race.readGhost(pose),false);
});

test('Bay Sprint ghost clock starts at the swept gate intersection and survives long pauses', async () => {
  const { BaySprint, BUOYS } = await import('../src/game/marina.ts');
  const race = new BaySprint();
  race.start();
  race.step(114.4,349,.1);
  race.step(114.4,351,.1);
  for (let i=0;i<4500;i++) race.step(114.4,355,.1);
  for (const point of BUOYS.slice(1)) race.step(...point,1);
  race.start();
  race.step(...BUOYS[0],.1);
  const pose = {};
  assert.ok(race.readGhost(pose));
  assert.equal(pose.z,350);
  race.step(...BUOYS[0],300);
  assert.ok(race.readGhost(pose));
  assert.equal(pose.z,355);
});

test('Bay Sprint reloads the best splits and replay together, tolerating blocked or corrupt storage', async () => {
  const { BaySprint, BUOYS } = await import('../src/game/marina.ts');
  let raw = null, saves = 0;
  const storage = {getItem:()=>raw,setItem:(_,value)=>{ raw=value; saves++; }};
  const first = new BaySprint(storage);
  first.start();
  for (const gate of BUOYS) first.step(...gate,1);
  const retry = new BaySprint(storage);
  assert.deepEqual(retry.bestSplits,first.bestSplits);
  retry.start();
  retry.step(...BUOYS[0],1);
  const pose = {};
  assert.ok(retry.readGhost(pose));
  assert.equal(pose.z,350);
  retry.stop(true);
  retry.start();
  for (const gate of BUOYS) retry.step(...gate,2);
  assert.equal(saves,1);
  const bad = JSON.parse(raw);
  bad.samples[2].time = bad.samples[1].time;
  raw = JSON.stringify(bad);
  assert.equal(new BaySprint(storage).best,Infinity);
  raw = '{';
  const blocked = new BaySprint({...storage,setItem:()=>{throw Error('quota');}});
  blocked.start();
  for (const gate of BUOYS) blocked.step(...gate,1);
  assert.equal(blocked.best,first.best);
});

test('Bay Sprint retains exact gate poses through multiple replay compactions', async () => {
  const { BaySprint, BUOYS } = await import('../src/game/marina.ts');
  let saved;
  const race = new BaySprint({getItem:()=>null,setItem:(_,value)=>{ saved=JSON.parse(value); }});
  race.start();
  race.step(...BUOYS[0],.1);
  race.step(...BUOYS[1],3,.5,.3);
  for (let i=0;i<6000;i++) race.step(119,430,.1);
  for (const gate of BUOYS.slice(2)) race.step(...gate,2);
  assert.ok(saved.samples.length<=1800);
  for (const time of saved.splits) assert.ok(saved.samples.some(p=>p.time===time), 'missing split '+time);
  race.start();
  race.step(...BUOYS[0],.1);
  race.step(...BUOYS[0],3);
  const pose = {};
  assert.ok(race.readGhost(pose));
  assert.equal(pose.z,424);
  assert.equal(pose.lift,.5);
});

test('third-person reload releases the support hand, seats it and recovers the grip on all five slots',async()=>{
  const {createHumanoidRig}=await import('../src/game/humanoid.ts');
  const {holdGun}=await import('../src/game/grip.ts');
  for(let slot=0;slot<5;slot++){
    const rig=buildFullRig(createHumanoidRig);
    const root=new Group(), mount=new Group();
    root.add(rig.wrapper,mount);
    root.rotation.y=1.3;
    const wrist=()=>mount.worldToLocal(rig.joints.LeftHand.bone.getWorldPosition(new Vector3()));
    const pose=t=>holdGun(rig,mount,slot,0,0,1,t);
    const start=pose(0).clone(), grip=wrist();
    let last=grip;
    for(let i=1;i<=100;i++){
      pose(i/100);
      const next=wrist();
      assert.ok(next.distanceTo(last)<.045,'wrist jumped at '+slot+'/'+i);
      if(i===50) assert.ok(next.y<grip.y-.12,'hand did not pull away for slot '+slot);
      last=next;
    }
    assert.ok(last.distanceTo(grip)<1e-5);
    assert.ok(pose(1).distanceTo(start)<1e-6);
  }
});

test('carbine magazine travels with the hand and resets on seating or cancellation',async()=>{
  const {moveCarbineMagazine}=await import('../src/game/grip.ts');
  const rifle=new Group(), magazine=new Group();
  magazine.name='magazine';
  rifle.scale.setScalar(.85);
  rifle.add(magazine);
  for (const t of [0,.32,.5,.71,.46,0]) {
    moveCarbineMagazine(rifle,t);
    const offset=magazine.getWorldPosition(new Vector3());
    if(t===.5) assert.ok(offset.distanceTo(new Vector3(.065,-.18,-.052))<1e-6);
    else if(t===.46) assert.ok(offset.y<-.1);
    else assert.equal(offset.length(),0);
  }
});

test('first-person carbine glove tracks the magazine through extraction, seating and mid-cycle entry',async()=>{
  const { moveCarbineMagazine }=await import('../src/game/grip.ts');
  const { fitViewArm }=await import('../src/game/viewHands.ts');
  const weapon=new Group(), magazine=new Group(), hand=new Group(), arm=new Group();
  weapon.rotation.y=Math.PI;
  weapon.scale.setScalar(.85);
  magazine.name='magazine';
  weapon.add(magazine);
  const start=new Vector3(0,.072,.044);
  for(const phase of [.32,.4,.5,.65,.71,.51]){
    moveCarbineMagazine(weapon,phase);
    fitViewArm(hand,arm,-1,0,null,phase);
    const expected=magazine.getWorldPosition(new Vector3()).add(start);
    assert.ok(hand.position.distanceTo(expected)<1e-6,'lost contact at '+phase);
    assert.ok(arm.localToWorld(new Vector3(0,1,0)).distanceTo(new Vector3(-.50,-.37,.225))<1e-6);
  }
  fitViewArm(hand,arm,-1,0,null,0);
  assert.ok(hand.position.distanceTo(new Vector3(0,.136,-.046))<1e-6);
});

test('carbine reload hand path converges at different frame rates without drifting',async()=>{
  const { fitViewArm }=await import('../src/game/viewHands.ts');
  const paths=[];
  for(const hz of [30,60,120]){
    const hand=new Group(), sleeve=new Group(), state=kit();
    state.ammo=0;
    mags.startReload(state);
    const samples=[];
    const previous=new Vector3(0,.136,-.046);
    for(let frame=1;frame<=hz*1.2;frame++){
      mags.tickMagazine(state,1/hz);
      fitViewArm(hand,sleeve,-1,0,null,mags.reloadProgress(state));
      assert.ok(previous.distanceTo(hand.position)*hz<4);
      previous.copy(hand.position);
      if(frame%(hz/10)===0) samples.push(hand.position.clone());
    }
    assert.ok(hand.position.distanceTo(new Vector3(0,.136,-.046))<1e-6);
    paths.push(samples);
  }
  for(const samples of paths.slice(1)) samples.forEach((point,i)=>assert.ok(point.distanceTo(paths[0][i])<1e-6));
});

test('walking pedestrians swing their arms below shoulder height even with a raised-arm source clip',async()=>{
  const {createHumanoidRig,animateHumanoid}=await import('../src/game/humanoid.ts');
  for (const hz of [20,60,120]) {
    const rig=buildFullRig(createHumanoidRig,true);
    for (const action of [rig.clips.walk,rig.clips.run]) {
      const track=action.getClip().tracks.find(t=>t.name==='RightArm.quaternion');
      track.values.set([1,0,0,0,1,0,0,0]);
    }
    const at=name=>rig.joints[name].bone.getWorldPosition(new Vector3());
    const positions=[];
    for(let i=0;i<hz*2;i++){
      animateHumanoid(rig,{pedestrian:true,dt:1/hz,time:i/hz,phase:i/hz*Math.PI*2,speed:1.55});
      if(i<hz) continue;
      const wrist=at('RightHand'), shoulder=at('RightArm');
      assert.ok(wrist.y<shoulder.y-.15);
      positions.push(wrist.z-shoulder.z);
    }
    assert.ok(Math.max(...positions)-Math.min(...positions)>.2);
  }
});

test('street and pier lights follow the forecast through sunset and dawn',async()=>{
  const {nightLevel}=await import('../src/game/nightLighting.ts');
  const cycle=['SUNLIT_RIVIERA','SUNSET_BOARDWALK','TACTICAL_OVERLOOK','MIDNIGHT_HARBOR'];
  assert.equal(nightLevel(cycle[0],cycle[1],0),0);
  for(let i=1;i<cycle.length;i++){
    const from=cycle[i-1], to=cycle[i];
    const start=nightLevel(from,to,0), end=nightLevel(from,to,1);
    assert.ok(start<nightLevel(from,to,.5) && nightLevel(from,to,.5)<end);
    assert.equal(end,nightLevel(to,from,0));
    assert.equal(start,nightLevel(to,from,1));
  }
});

test('nearby traffic lights track direction and size, prioritise approaching cars and clear stale slots',async()=>{
  const {TrafficLights}=await import('../src/game/nightLighting.ts');
  const lights=new TrafficLights();
  const car=(z,yaw=0,speed=10)=>[0,3,z,yaw,speed,1,2.4];
  lights.update([car(80),car(40),car(16),car(12),car(8),car(-8,0,0),car(5,Math.PI)],0,0);
  assert.equal(lights.count,4);
  assert.deepEqual(lights.poses.map(p=>p.y),[5,-8,8,12]);
  assert.equal(lights.poses[0].w,-1);
  assert.deepEqual(lights.dimensions[1].toArray(),[2.4,.66,1,1]);
  lights.update([car(40)],0,0);
  assert.equal(lights.count,1);
  assert.ok(lights.dimensions[0].z>0 && lights.dimensions[0].z<1);
  lights.update([],0,0);
  assert.equal(lights.count,0);
});

test('traffic lenses sit outside both bumpers without snapping to recesses or missing geometry',async()=>{
  const {fitTrafficLens}=await import('../src/game/nightLighting.ts');
  const {Mesh,BoxGeometry}=await import('three');
  const model=new Mesh(new BoxGeometry(2,1,5));
  model.position.set(0,.5,.1);
  model.updateMatrixWorld(true);
  for(const [x,nominal,expected] of [[.7,2.3,2.618],[-.7,-2.6,-2.418],[1.2,2,2],[.7,3.8,3.8]]){
    const pos=new Vector3(x,.55,nominal);
    fitTrafficLens(model,pos);
    assert.ok(pos.distanceTo(new Vector3(x,.55,expected))<1e-6);
  }
});

test('character lighting preserves kit tint, patches shared materials once and follows skinned geometry',async()=>{
  const { MeshStandardMaterial, MeshBasicMaterial, ShaderLib }=await import('three');
  const { lightActor, nightGlow, headlights, driving }=await import('../src/game/actorLighting.ts');
  const material=new MeshStandardMaterial();
  material.customProgramCacheKey=()=>'kit-test';
  const tint={value:1};
  material.onBeforeCompile=shader=>{shader.uniforms.tint=tint;};
  lightActor(material);
  const version=material.version;
  lightActor(material);
  assert.equal(material.version,version);
  assert.ok(material.customProgramCacheKey().startsWith('kit-test'));
  const shader={...ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.tint,tint);
  assert.equal(shader.uniforms.uActorNight,nightGlow);
  assert.equal(shader.uniforms.uActorCar,headlights);
  assert.equal(shader.uniforms.uActorDriving,driving);
  assert.ok(shader.vertexShader.indexOf('vLocalFill=localFill')>shader.vertexShader.indexOf('#include <skinning_vertex>'));
  assert.equal(shader.fragmentShader.split('vLocalFill*material.diffuseColor').length,2);
  assert.ok(!shader.fragmentShader.includes('\\n'));
  const flat=new MeshBasicMaterial();
  lightActor(flat);
  assert.equal(flat.version,0);
});

test('downtown and marina imports face local +Z and keep relaxed wrists near the hips',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {humanoidYaw,createHumanoidRig,animateHumanoid}=await import('../src/game/humanoid.ts');
  for(const id of ['marcus-vance-v31','liam-sterling-v31','lola-quinn-v31-street','tripo-nike-blonde-varsity']){
    const bytes=await readFile(new URL('../public/models/characters/'+id+'.glb',import.meta.url));
    const data=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    // Reconstruct the actual exported skeleton without decoding images in Node.
    const bones=data.nodes.map(n=>{
      const bone=new Bone();
      bone.name=n.name??'';
      if(n.translation) bone.position.fromArray(n.translation);
      if(n.rotation) bone.quaternion.fromArray(n.rotation);
      if(n.scale) bone.scale.fromArray(n.scale);
      if(n.matrix) bone.matrix.fromArray(n.matrix).decompose(bone.position,bone.quaternion,bone.scale);
      return bone;
    });
    data.nodes.forEach((n,i)=>n.children?.forEach(c=>bones[i].add(bones[c])));
    const model=new Group(), wrapper=new Group();
    data.scenes[0].nodes.forEach(i=>model.add(bones[i]));
    model.rotation.y=humanoidYaw(model);
    assert.ok(Math.abs(humanoidYaw(model))<1e-5,id);
    wrapper.add(model);
    const lengths=['Left','Right'].map(side=>{
      const position=suffix=>bones.find(b=>b.name.endsWith(side+suffix)).getWorldPosition(new Vector3());
      return position('Hand').distanceTo(position('ForeArm'));
    });
    const rig=createHumanoidRig(wrapper,model);
    for(let i=0;i<20;i++)animateHumanoid(rig,{dt:.05,phase:0,speed:0,time:i*.05,pedestrian:true});
    const point=key=>rig.joints[key].bone.getWorldPosition(new Vector3());
    for(const side of ['Left','Right']){
      const wrist=point(side+'Hand'), elbow=point(side+'ForeArm');
      assert.ok(Math.abs(wrist.distanceTo(elbow)-lengths[side==='Left'?0:1])<1e-5,id);
      const direction=wrist.sub(elbow).normalize();
      assert.ok(Math.abs(direction.x)<.19,id+' '+side+' wrist spread '+direction.x);
      assert.ok(direction.y<-.8,id+' '+side+' wrist height '+direction.y);
    }
  }
});

async function loadWristAvatar(asset='characters/chloe-reed-v31-base.glb') {
  const { readFile } = await import('node:fs/promises');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  // Strip image references from the JSON chunk for headless loading. Preserve binary offsets.
  const bytes = await readFile(new URL('../public/models/'+asset, import.meta.url));
  const size = bytes.readUInt32LE(12);
  const data = JSON.parse(bytes.toString('utf8', 20, 20 + size));
  for (const mesh of data.meshes) for (const part of mesh.primitives) delete part.material;
  delete data.materials;
  delete data.textures;
  delete data.images;
  bytes.fill(32, 20, 20 + size);
  bytes.write(JSON.stringify(data), 20, size);
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  return scene;
}

test('wrist-only avatars share curl geometry but blend gestures independently at 30 and 120 Hz', async () => {
  const { clone } = await import('three/addons/utils/SkeletonUtils.js');
  const { createHumanoidRig, humanoidYaw } = await import('../src/game/humanoid.ts');
  const { relaxPalm, posePalm } = await import('../src/game/palm.ts');
  const scene = await loadWristAvatar();
  const runners = [30, 120].map(hz => {
    const model = clone(scene);
    model.rotation.y = humanoidYaw(model);
    const rig = createHumanoidRig(new Group().add(model), model);
    for (let i = 0; i < hz / 6; i++) relaxPalm(rig, 1 / hz, true, 1, 1, 1);
    let hand;
    model.traverse(node => { if (node.morphTargetInfluences?.length) hand = node; });
    assert.ok(hand);
    return { rig, hand, wrist: rig.joints.RightHand.bone };
  });
  const [a, b] = runners;
  assert.equal(a.hand.geometry, b.hand.geometry);
  assert.ok(a.wrist.quaternion.angleTo(b.wrist.quaternion) < 1e-6);
  const running = .82 * (1 - Math.exp(-3));
  for (const { hand } of runners) assert.ok(Math.abs(hand.morphTargetInfluences[0] - running) < 1e-6);
  posePalm(a.rig, a.wrist, new Vector3(0,0,1), new Vector3(1,0,0), 1);
  assert.equal(a.hand.morphTargetInfluences[0], 1);
  assert.ok(Math.abs(b.hand.morphTargetInfluences[0] - running) < 1e-6);
  for (let i = 0; i < 60; i++) relaxPalm(a.rig, 1/60, true, 0, 0, 1);
  assert.ok(Math.abs(a.hand.morphTargetInfluences[0] - .26) < 1e-6);
  for (let i = 0; i < 60; i++) relaxPalm(a.rig, 1/60);
  assert.ok(a.hand.morphTargetInfluences[0] < 1e-6);
});

test('long guns keep the trigger wrist aligned and the support hand seated after reload', async () => {
  const { createHumanoidRig, humanoidYaw } = await import('../src/game/humanoid.ts');
  const { holdGun, weaponGrips, pumpTravel } = await import('../src/game/grip.ts');
  const model = await loadWristAvatar();
  const { Box3 } = await import("three");
  model.scale.setScalar(1.72 / new Box3().setFromObject(model).getSize(new Vector3()).y);
  model.rotation.y = humanoidYaw(model);
  const rig = createHumanoidRig(new Group().add(model), model);
  const mount = new Group();
  const root = new Group().add(rig.wrapper, mount);
  root.rotation.y = -.85;
  const wrist = rig.joints.LeftHand.bone;
  for (const slot of [0, 1, 2]) {
    // A reachable wrist alone can still leave the elbow inside the ribs.
    // Check avatar space under a rotated parent, including steep aim.
    for(const pitch of [-.9,-.5,0,.12,.5,.9]){
      holdGun(rig,mount,slot,pitch,0,1);
      const elbow=root.worldToLocal(rig.joints.RightForeArm.bone.getWorldPosition(new Vector3()));
      assert.ok(elbow.x<-.145 && elbow.x>-.29,`slot ${slot} at ${pitch} has elbow x ${elbow.x}`);
    }
    const pose = phase => holdGun(rig, mount, slot, .12, 0, 1, phase);
    pose(0);
    // In weapon space a bent-back wrist leaves the forearm almost vertical.
    const relative = key => mount.worldToLocal(rig.joints[key].bone.getWorldPosition(new Vector3()));
    const trigger = relative('RightHand');
    const forearm = trigger.clone().sub(relative('RightForeArm'));
    assert.ok(forearm.angleTo(new Vector3(0, 0, 1)) < Math.PI / 3, 'forearm too steep on slot ' + slot);
    assert.ok(trigger.y < weaponGrips[slot][1] - .035, 'wrist above grip on slot ' + slot);
    const start = wrist.getWorldQuaternion(wrist.quaternion.clone()).normalize();
    const local = mount.worldToLocal(wrist.getWorldPosition(new Vector3()));
    const [, , z, y] = weaponGrips[slot];
    assert.ok(local.z < z - .045 && local.z > z - .095, JSON.stringify(local));
    assert.ok(local.y < y && local.y > y - .075, JSON.stringify(local));
    if(slot===1){
      for(let frame=0;frame<=60;frame++){
        const travel=pumpTravel(frame/60);
        holdGun(rig,mount,slot,.12,0,1,0,travel);
        assert.ok(relative('LeftHand').distanceTo(local.clone().setZ(local.z-travel))<.001);
        assert.ok(relative('RightHand').distanceTo(trigger)<.001);
      }
    }
    let last = start;
    for (let frame = 1; frame <= 60; frame++) {
      pose(frame / 60);
      const next = wrist.getWorldQuaternion(wrist.quaternion.clone()).normalize();
      assert.ok(last.angleTo(next) < .24);
      last = next;
    }
    assert.ok(start.angleTo(last) < 1e-6, String(start.angleTo(last)));
  }
});

test('foam follows the trailing end of each hull and leaves gaps across jumps and retries', async t => {
  const { createWake } = await import('../src/components/WakeTrail.ts');
  const { hullSizes, JET_SKI } = await import('../src/game/marina.ts');
  const lines = [];
  const ctx = {
    clearRect() { lines.length = 0; },
    beginPath() {}, stroke() {},
    moveTo(x,z) { lines.push({ x,z,width:this.lineWidth }); },
    lineTo() {},
  };
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  const wake = createWake();
  t.after(() => wake.texture.dispose());
  const ski = hullSizes[JET_SKI];
  wake.update(0,0,0,0,18,...ski);
  wake.update(.1,0,2,0,18,...ski);
  assert.equal(lines.length,3);
  assert.ok(lines.every(line => line.z < 128));
  const skiWidth = lines[1].width;
  wake.update(.12,0,2.4,0,0,...ski);
  wake.update(.2,0,4,0,18,...ski);
  assert.equal(lines.length,3,'no connecting line over a short jump');
  wake.update(.3,0,80,0,18,...ski);
  assert.equal(lines.length,0,'reset clears old water');
  wake.update(.4,0,79,0,-10,...hullSizes[1]);
  wake.update(.5,0,78,0,-10,...hullSizes[1]);
  assert.equal(lines.length,3);
  assert.ok(lines.every(line => line.z > 128));
  assert.ok(lines[1].width > skiWidth);
  wake.update(4,0,78,0,0,...hullSizes[1]);
  assert.equal(lines.length,0);
});

test('marine steering integrates the same arc at 20, 60 and 120 Hz and eases out on release', async () => {
  const { steerHull, JET_SKI } = await import('../src/game/marina.ts');
  function arc(slot, hz, speed = 12) {
    const helm = { rate: 0 };
    let yaw = 0;
    for (let i = 0; i < hz; i++) yaw += steerHull(helm, slot, 1, speed, 1/hz);
    const rate = helm.rate;
    const drift = steerHull(helm, slot, 0, speed, 1/hz);
    assert.ok(Math.abs(helm.rate) < Math.abs(rate) && drift * rate > 0);
    return yaw;
  }
  for (const slot of [1, 2, 3, JET_SKI]) {
    assert.ok(Math.abs(arc(slot, 20) - arc(slot, 120)) < 1e-8);
    assert.ok(Math.abs(arc(slot, 60) + arc(slot, 120, -12)) < 1e-8);
  }
  assert.ok(arc(1, 60) < .35);
  assert.ok(arc(JET_SKI, 60) > 2.6);
});

test('liner propulsion builds speed gradually and brakes without snapping into reverse', async () => {
  const { displacementSpeed } = await import('../src/game/marina.ts');
  const drive = (hz, boost = false) => {
    let speed = 12;
    for (let i = 0; i < hz; i++) speed = displacementSpeed(speed,1,1,boost,false,1/hz);
    return speed;
  };
  assert.ok(drive(60) > 12 && drive(60) < 13);
  assert.ok(Math.abs(drive(20) - drive(120)) < 1e-8);
  assert.ok(drive(60,true) > drive(60));
  const brake = displacementSpeed(12,1,-1,false,true,.05);
  assert.ok(brake > 0 && brake < displacementSpeed(12,1,0,false,false,.05));
  assert.ok(displacementSpeed(0,1,-1,false,false,.05) < 0);
});

test('jet skis lean into turns and the liner heels out without rolling at rest', async () => {
  const { hullBank, JET_SKI } = await import('../src/game/marina.ts');
  assert.equal(hullBank(1, 1, 0), 0);
  assert.ok(hullBank(1, .3, 12) > 0);
  assert.equal(hullBank(1, .3, 12), hullBank(1, -.3, -12));
  assert.ok(hullBank(1, 1, 74) < .06);
  assert.equal(hullBank(JET_SKI, 2.85, 57), -.42);
  assert.equal(hullBank(JET_SKI, -2.85, 57), .42);
});

test('lobby and fleet changes preserve the condition of each vehicle until serviced', async () => {
  const { createFleetDamage, serviceVehicle } = await import('../src/game/service.ts');
  const select = createFleetDamage();
  const s = {
    mode:'CAR', vehicleHp:24, vehicleWrecked:false,
    carDamage:{hp:24,wrecked:false}, boatDamage:{hp:0,wrecked:true},
    aircraftDamage:{hull:30,left:20,right:80,state:'failing',settled:false},
    planeVel:new Vector3(8,2,6), planeRoll:.32,
  };
  select(s,'BOAT',0,6);
  assert.equal(s.boatDamage.hp,100);
  assert.equal(s.vehicleHp,24);
  assert.equal(s.carDamage.hp,24);
  assert.equal(select(s,'PLANE',0,0),false);
  assert.equal(s.planeRoll,.32);
  assert.deepEqual(s.planeVel.toArray(),[8,2,6]);
  select(s,'CAR',0,2);
  assert.equal(s.vehicleHp,100);
  s.carDamage.hp = 41;
  select(s,'CAR',2,0);
  assert.equal(s.vehicleHp,24);
  assert.equal(serviceVehicle(s),76);
  select(s,'CAR',0,2);
  assert.equal(s.vehicleHp,41);
  select(s,'CAR',2,0);
  assert.equal(s.vehicleHp,100);
  s.mode='BOAT';
  select(s,'BOAT',6,0);
  assert.equal(s.vehicleHp,0);
  assert.equal(s.vehicleWrecked,true);
  assert.equal(serviceVehicle(s),100);
  s.mode='PLANE';
  select(s,'PLANE',0,1);
  assert.equal(s.planeVel.length(),0);
  assert.equal(s.vehicleHp,100);
  select(s,'PLANE',1,0);
  assert.equal(s.vehicleHp,30);
  assert.equal(s.aircraftDamage.left,20);
  assert.equal(serviceVehicle(s),80);
  select(s,'PLANE',0,1);
  select(s,'PLANE',1,0);
  assert.equal(s.aircraftDamage.state,'sound');
  assert.equal(s.aircraftDamage.left,100);
});

test('repair effects track the damaged engine through turns without moving the vehicle', async () => {
  const { serviceOrigin, engineMount } = await import('../src/game/service.ts');
  const { JET_SKI, hullSizes } = await import('../src/game/marina.ts');
  const s = {
    mode:'CAR', carPos:new Vector3(3,2,7), carYaw:Math.PI/2,
    boatPos:new Vector3(10,.2,12), boatYaw:Math.PI, activeBoatIdx:JET_SKI,
    planePos:new Vector3(-10,30,4), activePlaneIdx:0, planePitch:0, planeYaw:0, planeRoll:0,
    aircraftDamage:{left:12,right:90},
  };
  assert.ok(serviceOrigin(s).distanceTo(new Vector3(4.38,2.86,7)) < 1e-6);
  s.mode='BOAT';
  assert.ok(serviceOrigin(s).distanceTo(new Vector3(10,.61,13.19)) < 1e-6);
  for (const [index, [,length]] of hullSizes.entries()) {
    const [height,offset,scale] = engineMount(true,index);
    assert.ok(height > 0 && offset < 0 && -offset <= length && scale > 0);
  }
  s.mode='PLANE';
  assert.ok(serviceOrigin(s).distanceTo(new Vector3(-10.95,31.57,1.76)) < 1e-6);
  assert.deepEqual(s.carPos.toArray(),[3,2,7]);
  assert.deepEqual(s.boatPos.toArray(),[10,.2,12]);
  assert.deepEqual(s.planePos.toArray(),[-10,30,4]);
});

test('aircraft service and smoke follow the struck engine through pitch, roll and heading changes', async () => {
  const { enginePoint, twinEngine } = await import('../src/game/airflow.ts');
  const { serviceOrigin } = await import('../src/game/service.ts');
  const plane = new Group();
  plane.position.set(15,50,12);
  plane.rotation.set(-.34,1.2,-.65,'YXZ');
  const s = {mode:'PLANE',planePos:plane.position,planePitch:.34,planeYaw:1.2,planeRoll:.65,
    aircraftDamage:{left:100,right:100},activePlaneIdx:0};
  for(let i=0;i<6;i++){
    s.activePlaneIdx=i;
    const left=enginePoint(s,new Vector3(),-1);
    const right=enginePoint(s,new Vector3(),1);
    assert.equal(twinEngine(s),i!==1 && i!==2);
    assert.ok(serviceOrigin(s,-1).distanceTo(left)<1e-6);
    const a=plane.worldToLocal(left), b=plane.worldToLocal(right);
    assert.ok(Math.abs(a.x+b.x)<1e-6 && Math.abs(a.y-b.y)<1e-6);
    assert.ok(a.y>0 && Math.abs(a.z)<5);
    if(i===2) assert.ok(a.z>3);
  }
});

test('wingtip trails stay in world space and clear on swaps, damage, teleport and landing', async () => {
  const { createVortices } = await import('../src/game/airflow.ts');
  const s={planePos:new Vector3(),planeRoll:.4,planePitch:0,planeYaw:0,planeSpeed:55,
    activePlaneIdx:0,aircraftDamage:{state:'sound'}};
  const {ribbon,update,dispose}=createVortices();
  const tick=()=>update(s,1/60,true);
  tick();
  const p=ribbon.geometry.attributes.position;
  const start=new Vector3().fromBufferAttribute(p,0);
  s.planePos.z=1;
  tick();
  assert.ok(ribbon.visible);
  assert.ok(new Vector3().fromBufferAttribute(p,4).equals(start));
  s.planePos.z+=100;
  tick();
  assert.ok(!ribbon.visible);
  for(let i=0;i<120;i++){s.planePos.z++;tick();}
  assert.ok(ribbon.geometry.drawRange.count<=12*17);
  s.activePlaneIdx=1;
  tick();tick();
  assert.ok(!ribbon.visible);
  s.activePlaneIdx=2;
  tick();tick();
  assert.ok(ribbon.visible);
  s.aircraftDamage.state='burning';
  tick();
  assert.ok(!ribbon.visible);
  s.aircraftDamage.state='sound';
  s.planeSpeed=10;
  tick();tick();
  assert.ok(!ribbon.visible);
  dispose();
});

test('Grand Central walkers clear all six shelters and return to their sidewalk lanes', async () => {
  const { shelterLane, shelterStops } = await import('../src/game/sidewalk.ts');
  for(const stop of shelterStops) for(const sign of [-1,1]) {
    for(const lane of [17.4,18.24,20.22,20.78,21.66]) {
      let previous=sign*lane;
      for(let cm=-950;cm<=950;cm+=5){
        const x=shelterLane(sign*lane,stop+cm/100);
        assert.ok(Math.abs(x-previous)<.065);
        assert.ok(sign*x>=17.4 && sign*x<=lane);
        if(Math.abs(cm)<=320) assert.ok(sign*x<20.5-2.15/2-.45);
        previous=x;
      }
      assert.equal(previous,sign*lane);
    }
    assert.equal(shelterLane(303,stop),303);
    assert.ok(sign*shelterLane(sign*21,stop,sign*.88)<18.9);
    assert.ok(sign*shelterLane(sign*21,stop,-sign*.88)<18);
  }
});

test('resident fabrics preserve actor lighting and share shader code without sharing colors', async () => {
  const { MeshStandardMaterial, ShaderLib }=await import('three');
  const { dressResident }=await import('../src/game/wardrobe.ts');
  const { lightActor, nightGlow }=await import('../src/game/actorLighting.ts');
  const source=new MeshStandardMaterial();
  const outfits=['#991b1b','#0284c7'].map(color=>{
    const material=source.clone();
    lightActor(material);
    dressResident(material,color);
    const shader={...ShaderLib.standard,uniforms:{}};
    material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.uActorNight,nightGlow);
    const frag=shader.fragmentShader;
    assert.ok(frag.includes('float skinWeight='));
    assert.ok(frag.indexOf('roughnessFactor=mix(')>frag.indexOf('#include <metalnessmap_fragment>'));
    assert.equal('#'+shader.uniforms.uFabric.value.getHexString(),color);
    assert.ok(shader.vertexShader.indexOf('vCoat=')<shader.vertexShader.indexOf('#include <skinning_vertex>'));
    return material.customProgramCacheKey();
  });
  assert.equal(outfits[0],outfits[1]);
  assert.equal(source.version,0);
});

test('reused shop host changes uniform without tinting the shared model',async()=>{
  const {Color,MeshStandardMaterial,ShaderLib}=await import('three');
  const {dressResident}=await import('../src/game/wardrobe.ts');
  const {lightActor}=await import('../src/game/actorLighting.ts');
  const source=new MeshStandardMaterial(),host=source.clone(),uniform=new Color('#16777e');
  dressResident(host,uniform);
  lightActor(host);
  const shader={...ShaderLib.standard,uniforms:{}};
  host.onBeforeCompile(shader);
  const key=host.customProgramCacheKey();
  uniform.set('#fc7449');
  assert.equal(shader.uniforms.uFabric.value.getHexString(),'fc7449');
  assert.equal(host.customProgramCacheKey(),key);
  assert.equal(source.version,0);
  assert.ok(shader.vertexShader.includes('sign(p.x)*30.72'));
});

test('rental detail warms before both display ranges and holds through camera jitter', async ()=>{
  const {rentalDetail}=await import('../src/game/marina.ts');
  for(const performance of [true,false]){
    const r=performance?48:72;
    assert.equal(rentalDetail((r+61)**2,performance,false),'far');
    assert.equal(rentalDetail((r+59)**2,performance,false),'preload');
    assert.equal(rentalDetail((r+5)**2,performance,false),'preload');
    assert.equal(rentalDetail(0,performance,false),'show');
    assert.equal(rentalDetail((r+5)**2,performance,true),'show');
    assert.equal(rentalDetail((r+11)**2,performance,true),'preload');
  }
});

test('the full rental window offers a free ski without activating behind the kiosk', async t=>{
  const {arriveAtMarina}=await import('../src/game/arrival.ts');
  const {simState:s}=await import('../src/game/store.ts');
  const {KIOSK,DOCK_Y,nearRental,JET_SKI}=await import('../src/game/marina.ts');
  const {coastalPrompt,interactCoast}=await import('../src/game/coastalPlay.ts');
  const oldWindow=globalThis.window;
  globalThis.window=new EventTarget();
  t.after(()=>{globalThis.window=oldWindow;arriveAtMarina();});
  arriveAtMarina();
  s.startMenuOpen=false;
  s.gameMode='FREE_ROAM';
  assert.equal(nearRental(KIOSK.x,KIOSK.z-3),false);
  for(const offset of [-2.3,0,2.3]){
    s.playerPos.set(KIOSK.x+offset,DOCK_Y,KIOSK.z+KIOSK.depth/2+1);
    assert.match(coastalPrompt(),/Rent jet ski/);
  }
  assert.ok(interactCoast());
  assert.equal(s.mode,'BOAT');
  assert.equal(s.activeBoatIdx,JET_SKI);
});

test('marina slipways rise continuously from underwater and support the entire approach',async()=>{
  const {BAY_RAMP,STUNT_PIER,MARINA_RUN_IN}=await import('../src/game/marina.ts');
  const {marineRampHeight}=await import('../src/game/worldMath.ts');
  for(const r of [BAY_RAMP,STUNT_PIER]){
    const entry=r.z-MARINA_RUN_IN;
    assert.equal(marineRampHeight(r.x,entry-.01),undefined);
    let last=marineRampHeight(r.x,entry);
    assert.ok(last<-.5);
    for(let i=1;i<=MARINA_RUN_IN*20;i++){
      const z=entry+i/20;
      const h=marineRampHeight(r.x,z);
      assert.ok(h>=last && h-last<.014);
      assert.equal(marineRampHeight(r.x+r.width/2,z),h);
      assert.equal(marineRampHeight(r.x+r.width/2+.01,z),undefined);
      last=h;
    }
    assert.equal(last,.24);
  }
});

test('ski pitch follows the deck in both directions and stays finite at the lip',async()=>{
  const {BAY_RAMP,STUNT_PIER}=await import('../src/game/marina.ts');
  const {skiDeckPitch}=await import('../src/game/worldMath.ts');
  for(const r of [BAY_RAMP,STUNT_PIER]){
    const z=r.z+r.length;
    assert.ok(Math.abs(skiDeckPitch(r.x,r.z-5,0))<1e-8);
    const pitch=skiDeckPitch(r.x,z,0);
    assert.ok(pitch<-.3 && pitch>-.55);
    assert.equal(skiDeckPitch(r.x,z,Math.PI),-pitch);
    assert.ok(Math.abs(skiDeckPitch(r.x,z,Math.PI/2))<1e-8);
    assert.equal(skiDeckPitch(r.x,z+.01,0),0);
  }
});

test('both ramp rails catch fast hulls from either side while preserving the launch lane',async()=>{
  const {BAY_RAMP,STUNT_PIER,JET_SKI,dockContact,overlapsDock}=await import('../src/game/marina.ts');
  for(const r of [BAY_RAMP,STUNT_PIER]){
    const lip=r.z+r.length,z=lip-2;
    for(const side of [-1,1]){
      const yaw=-side*Math.PI/2;
      const outside=r.x+side*(r.width/2+6);
      const hit=dockContact(outside,z,r.x,z,JET_SKI,yaw,.2);
      assert.ok(hit && !hit.slide && hit.normal>.99);
      assert.ok(side*(hit.x-r.x)>r.width/2+1.75);
      assert.equal(overlapsDock(hit.x,z,JET_SKI,yaw,.2),false);
      assert.equal(dockContact(hit.x,z,outside,z,JET_SKI,yaw,.2),undefined);
      const inside=dockContact(r.x,z,outside,z,JET_SKI,yaw,r.rise);
      assert.ok(inside && side*(inside.x-r.x)<r.width/2-1.75);
      assert.equal(dockContact(outside,z,r.x,z,JET_SKI,yaw,r.rise+2),undefined);
    }
    assert.equal(dockContact(r.x,r.z-22,r.x,lip+4,JET_SKI,0,.2),undefined);
    assert.equal(dockContact(r.x,lip-2,r.x,lip+2,JET_SKI,0,r.rise),undefined);
    for(const hz of [20,60,120]){
      let pos=lip+9,hit;
      while(pos>lip && !hit){
        hit=dockContact(r.x,pos,r.x,pos-74/hz,JET_SKI,Math.PI,.2);
        pos-=74/hz;
      }
      assert.ok(hit && hit.z>lip+1.75 && hit.z<lip+1.77);
    }
  }
});

test('shallow scrapes slide, tight turns respect the rail and slow head-on contacts settle',async()=>{
  const {fenderSpeed,BAY_RAMP:r,JET_SKI,dockContact,overlapsDock}=await import('../src/game/marina.ts');
  const x=r.x+r.width/2+1,z=r.z+9;
  assert.equal(overlapsDock(x,z,JET_SKI,0,.3),false);
  assert.equal(overlapsDock(x,z,JET_SKI,Math.PI/2,.3),true);
  const scrape=dockContact(x,z,x-.5,z+3,JET_SKI,-.1,.3);
  assert.ok(scrape?.slide);
  assert.ok(scrape.z>z+2.9);
  assert.ok(fenderSpeed(15,true,.05)>10);
  assert.equal(fenderSpeed(-2,false,.05),0);
  assert.equal(fenderSpeed(3,false,.05),0);
  assert.ok(fenderSpeed(15,false,.05)<0);
});

test('ski lamp tracks hull heading, dims with damage and resets when inactive',async()=>{
  const {aimSkiLamp,skiLamp,lensPower}=await import('../src/game/marineLighting.ts');
  const pose=skiLamp.value;
  aimSkiLamp(114,340,0,1,100,true);
  assert.deepEqual(pose.toArray(),[114,340,0,1]);
  aimSkiLamp(72,350,Math.PI/2,1,20,true);
  assert.ok(pose.z>.45 && pose.z<.6 && Math.abs(pose.w)<1e-7);
  aimSkiLamp(72,350,0,1,100,true,5);
  assert.equal(lensPower.value,1);
  assert.equal(pose.w,0);
  for(const [night,hp,active] of [[0,100,true],[1,0,true],[1,100,false]]){
    aimSkiLamp(10,42,1,night,hp,active);
    assert.equal(Math.hypot(pose.z,pose.w),0);
  }
});

test('water and ramp shaders use the same marine beam and position uniform',async()=>{
  const {ShaderLib,MeshStandardMaterial}=await import('three');
  const {lightSlipway,skiLamp,beamGLSL}=await import('../src/game/marineLighting.ts');
  const deck=lightSlipway(new MeshStandardMaterial());
  const shader={...ShaderLib.standard,uniforms:{}};
  deck.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uSkiLamp,skiLamp);
  assert.ok(shader.vertexShader.includes('vSlip=(modelMatrix'));
  assert.ok(shader.fragmentShader.includes(beamGLSL));
  assert.ok(shader.fragmentShader.includes('skiBeam(vSlip)'));
  const {waterFragmentShader}=await import('../src/components/Shaders.ts');
  assert.ok(waterFragmentShader.includes(beamGLSL));
  assert.ok(waterFragmentShader.includes('skiBeam(p+'));
});

test('gaze and sprint ease through reversals at consistent rates on a skinned rig',async()=>{
  const {createHumanoidRig,animateHumanoid}=await import('../src/game/humanoid.ts');
  const samples=[];
  for(const hz of [30,120]){
    const model=await loadWristAvatar();
    const rig=createHumanoidRig(new Group().add(model),model);
    const frame={dt:1/hz,time:1,speed:5,phase:1,lookYaw:1,lookPitch:.35,sprinting:true,pedestrian:true};
    for(let i=0;i<hz/5;i++)animateHumanoid(rig,frame);
    assert.ok(rig.gazeYaw>.6 && rig.gazeYaw<.9);
    assert.ok(rig.sprintWeight>.5 && rig.sprintWeight<.85);
    const before=rig.joints.Head.bone.quaternion.clone();
    for(let i=0;i<hz/10;i++){
      animateHumanoid(rig,{...frame,lookYaw:-1,sprinting:false});
      if(!i)assert.ok(before.angleTo(rig.joints.Head.bone.quaternion)<.35);
    }
    samples.push([rig.gazeYaw,rig.sprintWeight]);
  }
  samples[0].forEach((v,i)=>assert.ok(Math.abs(v-samples[1][i])<1e-6));
});

test('Bay Sprint streaks give short feedback, reset on a wide gate and clear on retry',async()=>{
  const {BaySprint,BUOYS}=await import('../src/game/marina.ts');
  const race=new BaySprint();
  race.start();
  for(const gate of BUOYS.slice(0,3))race.step(...gate,.5);
  assert.equal(race.precisionCue,'2 in a row +25');
  race.step(...BUOYS[2],1.5);
  assert.equal(race.precisionCue,'');
  race.step(237,455,1);
  assert.equal(race.precisionCue,'Wide');
  assert.equal(race.bestStreak,2);
  race.start();
  assert.equal(race.bestStreak,0);
  assert.equal(race.precisionCue,'');
});

test('pedestrian countdown agrees with crossing permissions and traffic at every junction',async()=>{
  const {SIGNALS,signalAspect,crossingCue,canCross,crossingLook}=await import('../src/game/traffic.ts');
  for(const z of SIGNALS){
    for(const phase of [0,21.9,22,25,26.5,27,28.25,28.75,43.8,44]){
      const t=phase-z/14;
      const cue=crossingCue(z,t);
      assert.equal(cue.state==='WALK',canCross(z,t));
      if(cue.state!=='WAIT')assert.equal(signalAspect(z,t),'red');
      assert.ok(cue.seconds>=1 && cue.seconds<=27);
    }
    assert.deepEqual(crossingCue(z,27-z/14),{state:'WALK',seconds:17});
    assert.deepEqual(crossingCue(z,43.4-z/14),{state:'CLEAR',seconds:1});
    assert.ok(crossingLook(z,24.75-z/14,1)>.9);
    assert.ok(crossingLook(z,26.25-z/14,1)<-.9);
    assert.equal(crossingLook(z,28-z/14,1),0);
  }
});

test('late starters brake at the curb and clear the avenue before green',async()=>{
  const {crossingPace}=await import('../src/game/traffic.ts');
  assert.equal(crossingPace(0,2.45),0);
  assert.ok(crossingPace(.25,2.45)<2);
  for(const hz of [20,60,120]){
    let distance=36,pace=0,time=28.5;
    const dt=1/hz;
    while(distance>0 && time<44){
      pace+=(2.45-pace)*(1-Math.exp(-8*dt));
      distance-=crossingPace(distance,pace)*dt;
      time+=dt;
    }
    assert.ok(distance<=0 && time<44);
  }
});

test('walkers yield from exact overlap and pass without oscillating or snapping back',async()=>{
  const {footClearance,stepAside}=await import('../src/game/sidewalk.ts');
  for(const hz of [20,30,60,120]) for(const speed of [0,2.53,4.5]) for(const side of [-1,1]){
    const p={dodgeX:0,dodgeZ:0};
    for(let n=0;n<2*hz;n++){
      const along=speed*(n/hz-1);
      const x=footClearance(along,0,p.dodgeX,speed,side);
      const before=p.dodgeX;
      stepAside(p,x,0,1/hz,x?3.1:1.9);
      assert.ok(Math.abs(p.dodgeX-before)<=3.1/hz+1e-8);
      assert.ok(p.dodgeX*side>=0);
      if(n>=hz/2)assert.ok(Math.hypot(along,p.dodgeX)>1.05);
    }
    if(speed)assert.ok(Math.abs(p.dodgeX)<.01);
  }
});

test('pedestrians hold their side through small player movements and ignore clear lanes',async()=>{
  const {footClearance}=await import('../src/game/sidewalk.ts');
  assert.equal(footClearance(0,1.2,0,2,1),0);
  assert.ok(footClearance(0,-.08,.8,2,-1)>0);
  assert.ok(footClearance(0,.08,-.8,2,1)<0);
  assert.ok(footClearance(-2,0,0,2,1)>0);
  assert.equal(Math.abs(footClearance(2,0,0,2,1)),0);
});

test('side steps drive the hips in torso space through turns and stops',async()=>{
  const {strideSide}=await import('../src/game/sidewalk.ts');
  for(const dt of [1/20,1/120]){
    assert.equal(strideSide(dt,0,0,dt),1);
    assert.equal(strideSide(0,dt,Math.PI/2,dt),-1);
    assert.ok(Math.abs(strideSide(dt,0,Math.PI/2,dt))<1e-6);
    assert.equal(strideSide(0,0,1,dt),0);
    assert.ok(strideSide(.05*dt,0,0,dt)<.1);
  }
});

test('close residents rotate imported looks without selecting the active player mesh',async()=>{
  const {residentLook}=await import('../src/game/wardrobe.ts');
  for(const feminine of [true,false]){
    const looks=new Set();
    for(let i=0;i<18;i++){
      const look=residentLook(i,feminine,'CHLOE_REED_BASE');
      looks.add(look);
      assert.notEqual(residentLook(i,feminine,look),look);
      assert.equal(residentLook(i,feminine,'CHLOE_REED_BASE'),look);
    }
    assert.equal(looks.size,feminine?3:2);
  }
});

test('wave replies favour a visible centred walker, react once and yield to the crossing clock',async()=>{
  const {waveScore,waveRemaining}=await import('../src/game/sidewalk.ts');
  assert.equal(waveScore(0,-3,0),Infinity);
  assert.equal(waveScore(0,7,0),Infinity);
  assert.equal(waveScore(.2,0,Math.PI/2),Infinity);
  assert.ok(waveScore(3,0,Math.PI/2)<waveScore(2,2,Math.PI/2));
  for(const hz of [20,60,120]){
    const until=2.17;
    let frames=0;
    for(let i=0;i<hz*3;i++){
      const t=i/hz,reply=waveRemaining(until,t,true);
      if(reply)frames++;
      if(t<.31||t>=2.17)assert.equal(reply,0);
      assert.equal(waveRemaining(until,t,false),0);
    }
    assert.ok(Math.abs(frames/hz-1.85)<=1/hz);
  }
});

test('pedestrian streaming reserves both slots for the closest rigs regardless of list order',async()=>{
  const {ResidentQueue}=await import('../src/game/wardrobe.ts');
  const queue=new ResidentQueue();
  const loaded=[];
  const load=(i,detail)=>loaded.push([i,detail]);
  for(const order of [[0,1,2,3],[3,2,1,0],[2,3,0,1]]){
    for(const i of order)queue.offer(i,i!==2,[9,3400,16,14000][i]);
    queue.flush(load);
    queue.flush(load);
    assert.deepEqual(loaded.splice(0),[[0,true],[2,false]]);
  }
  queue.offer(0,false,1);
  queue.flush(load);
  assert.deepEqual(loaded,[[0,false]]);
});

test('the score wraps on the beat and skips stale events after a suspended tab',async()=>{
  const { CoastScore,driveEnergy,phraseSteps,stepSeconds }=await import('../src/game/coastScore.ts');
  const ctx={currentTime:0};
  const score=Object.assign(Object.create(CoastScore.prototype),{ctx,index:0,next:0,volume:.4});
  const hits=[];
  score.playStep=(i,t)=>hits.push([i,t]);
  score.schedule(phraseSteps*stepSeconds+.1);
  assert.equal(hits.length,phraseSteps+1);
  assert.equal(hits.at(-1)[0],0);
  for(let i=1;i<hits.length;i++)assert.ok(Math.abs(hits[i][1]-hits[i-1][1]-stepSeconds)<1e-9);
  ctx.currentTime=197;
  hits.length=0;
  score.schedule();
  assert.ok(hits.length>=1 && hits.length<=3 && hits.every(([,t])=>t>=197));
  assert.equal(driveEnergy('CAR',-42,false),driveEnergy('CAR',42,false));
  assert.ok(driveEnergy('BOAT',80,false)>driveEnergy('FOOT',8,false));
  assert.equal(driveEnergy('FOOT',0,true),1);
});

test('nearby pedestrian feet sample both ankles and fade out at the distant rig',async()=>{
  const {createHumanoidRig,animateHumanoid}=await import('../src/game/humanoid.ts');
  const rig=buildFullRig(createHumanoidRig,true);
  let probes=0;
  for(const weight of [0,.5,1]){
    probes=0;
    animateHumanoid(rig,{dt:1/60,time:1,phase:1,speed:1.5,pedestrian:true,
      ground:{x:0,z:1,weight,heightAt:x=>{probes++;return x>0?.085:0;}}});
    assert.equal(probes,weight?2:0);
    for(const leg of rig.legs)assert.ok(Math.abs(leg.knee.bone.quaternion.length()-1)<1e-5);
  }
});

test('heel contacts alternate at walking and sprint speeds without firing against walls',async()=>{
  const {strideLength,heelStrike}=await import('../src/game/footContact.ts');
  for(const speed of [0,1.6,5,9.6]){
    const counts=[];
    for(const hz of [20,30,60,120]){
      let phase=0,last=0,count=0;
      for(let i=0;i<10*hz;i++){
        const next=(phase+speed/hz/strideLength(speed)*Math.PI*2)%(Math.PI*2);
        const foot=heelStrike(phase,next);
        if(foot){assert.notEqual(foot,last);last=foot;count++;}
        phase=next;
      }
      counts.push(count);
    }
    assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
    assert.ok(speed ? counts[0]>=20 && counts[0]<=43 : counts[0]===0);
  }
});

test('paired shoe shadows stay in actor space and fade independently during lift',async()=>{
  const {FootContact}=await import('../src/game/footContact.ts');
  const {createHumanoidRig}=await import('../src/game/humanoid.ts');
  const rig=buildFullRig(createHumanoidRig,true);
  const root=new Group();
  root.position.set(18,3.4,10.25);
  root.rotation.y=Math.PI/2;
  root.add(rig.wrapper);
  const geo=new FootContact();
  geo.follow(rig,root,.024);
  assert.equal(geo.drawRange.count,18);
  const pos=geo.attributes.position, color=geo.attributes.color;
  assert.ok(Math.abs((pos.getX(4)+pos.getX(5))/2-rig.legs[0].home.x)<1e-5);
  assert.ok(color.getW(4)>.95);
  rig.legs[0].ankle.bone.position.y+=.4;
  geo.follow(rig,root,.024);
  assert.equal(color.getW(4),0);
  assert.ok(color.getW(8)>.95);
  geo.reset();
  assert.equal(geo.drawRange.count,6);
});

test('pedestrian soles follow the rendered crossing without moving vehicle physics',async()=>{
  const {pedestrianSurface,getTravelHeight,getTerrainHeight}=await import('../src/game/worldMath.ts');
  for(const z of [-120,0,80]){
    const h=getTerrainHeight(0,z);
    assert.equal(pedestrianSurface(7,z),h+.086);
    for(const x of [-18,18]){
      assert.equal(pedestrianSurface(x,z),h+.09);
      assert.equal(pedestrianSurface(x,z+13),h+.18);
      assert.equal(getTravelHeight(x,z),h);
    }
  }
  assert.equal(pedestrianSurface(47,214),getTravelHeight(47,214));
});

for (const replay of [false,true])
test((replay?'Replay':'Manta')+' rider plants both boots on tread through bank, pitch and landing compression',async()=>{
  const {createHumanoidRig,humanoidYaw}=await import('../src/game/humanoid.ts');
  const {poseSkiRider,fitSkiVest,MANTA_SEAT_Z,REPLAY_SEAT_Z}=await import('../src/game/skiRider.ts');
  const model=await loadWristAvatar(replay?"human_tourist.glb":undefined);
  model.rotation.y=humanoidYaw(model);
  if(!replay) model.scale.setScalar(1.72);
  const rig=createHumanoidRig(new Group().add(model),model);
  const boat=new Group(),seat=new Group().add(rig.wrapper);
  boat.position.set(182,.65,496);
  boat.add(seat);
  seat.position.set(0,.022,replay?REPLAY_SEAT_Z:MANTA_SEAT_Z);
  const vest=new Group();
  boat.add(vest);
  assert.equal(rig.legs.length,2);
  for(const bank of [-.42,0,.42])for(const [speed,impact,brace] of [[0,0,0],[36,0,0],[0,1,0],[0,0,1],[0,0,-1],[21,0,.5],[-12,0,-.5]]){
    boat.rotation.set(.24,1.31,bank,'YXZ');
    poseSkiRider(rig,boat,1/60,1,speed,bank,impact,brace);
    fitSkiVest(rig,boat,vest);
    assert.equal(vest.visible,true);
    const jointPosition=name=>rig.joints[name].bone.getWorldPosition(new Vector3());
    const shoulders=jointPosition('LeftArm').lerp(jointPosition('RightArm'),.5);
    assert.ok(vest.localToWorld(new Vector3()).distanceTo(jointPosition('Hips'))<1e-5);
    assert.ok(vest.localToWorld(new Vector3(0,.435,0)).distanceTo(shoulders)<1e-5);
    assert.ok(Math.abs(vest.quaternion.length()-1)<1e-6);
    for(const [side,sign] of [['Left',1],['Right',-1]]){
      const wrist=boat.worldToLocal(rig.joints[side+'Hand'].bone.getWorldPosition(new Vector3()));
      assert.ok(wrist.distanceTo(new Vector3(sign*.327,1.03,.308))<.001);
    }
    for(const leg of rig.legs){
      const point=joint=>boat.worldToLocal(joint.bone.getWorldPosition(new Vector3()));
      const ankle=point(leg.ankle),knee=point(leg.knee);
      assert.ok(Math.abs(Math.abs(ankle.x)-.415)<.001);
      assert.ok(Math.abs(ankle.z+.17)<.001);
      assert.ok(ankle.y>=.364 && ankle.y<=.436);
      assert.ok(knee.z>ankle.z && Math.abs(knee.x)>.22);
      assert.ok(Math.abs(ankle.distanceTo(knee)-leg.lowerLength)<1e-5);
      assert.ok(Math.abs(knee.distanceTo(point(leg.hip))-leg.upperLength)<1e-5);
    }
  }
});

test('positive roll raises the starboard rail to meet the sampled water',async()=>{
  const {sampleHullBuoyancy,getWaveHeight}=await import('../src/game/worldMath.ts');
  for(const yaw of [0,.7,2,3.1,5])for(const time of [0,.5,3,9,14]){
    const {roll}=sampleHullBuoyancy(178,495,yaw,1.45,.5,time);
    const h=side=>getWaveHeight(178+side*.5*Math.cos(yaw),495-side*.5*Math.sin(yaw),time);
    assert.ok(Math.abs(Math.tan(roll)-(h(1)-h(-1)))<1e-6);
  }
});

test('ocean and atmosphere retain their live scalar uniforms after a material update',async()=>{
  const {ShaderMaterial}=await import('three');
  const {liveUniforms}=await import('../src/game/liveUniforms.ts');
  const source={uTime:{value:0},uStrength:{value:0}};
  const material=new ShaderMaterial();
  const bind=liveUniforms(source);
  for(const time of [1.2,19.37,46]){
    material.uniforms={uTime:{...source.uTime}};
    bind(material);
    source.uTime.value=time;
    source.uStrength.value=.75;
    assert.equal(material.uniforms.uTime.value,time);
    assert.equal(material.uniforms.uStrength.value,.75);
  }
  material.dispose();
});

test('Bay Sprint adds a rising, capped answer only for centered gates', async () => {
  const {soundEngine}=await import('../src/game/soundEngine.ts');
  const notes=[];
  const synth=Object.create(soundEngine);
  synth.ensureContext=()=>({});
  synth.tone=(_,frequency,type,delay)=>notes.push({frequency,delay});
  let previous=0;
  for(const streak of [0,1,2,3,4,5,6,0]){
    notes.length=0;
    synth.playSprintGate(streak);
    assert.equal(notes.length,streak?2:1);
    if(streak){
      assert.ok(notes[1].delay>notes[0].delay);
      assert.ok(streak<=5?notes[1].frequency>previous:notes[1].frequency===previous);
      previous=notes[1].frequency;
    }
  }
  synth.ensureContext=()=>null;
  synth.playSprintGate(1);
  assert.equal(notes.length,1);
});

test('shotgun slide and both camera grips travel together and return to rest',async()=>{
  const {moveForend,pumpTravel,weaponGrips}=await import('../src/game/grip.ts');
  const {fitViewArm}=await import('../src/game/viewHands.ts');
  const {finishWeapon}=await import('../src/game/weaponFinish.ts');
  const gun=await loadWristAvatar('gun_shotgun.glb');
  gun.scale.setScalar(.85);
  finishWeapon(gun);
  const slide=gun.getObjectByName('forend');
  const wood=slide.children[0].geometry.getAttribute('stock');
  assert.equal(wood.getX(0),1);
  const glove=new Group(),arm=new Group();
  for(const hz of [30,60,120]){
    let peak=0;
    for(let frame=0;frame<=hz;frame++){
      const travel=pumpTravel(frame/hz);
      peak=Math.max(peak,travel);
      moveForend(gun,travel);
      fitViewArm(glove,arm,-1,1,null,0,travel);
      const center=slide.getWorldPosition(new Vector3()).z;
      assert.ok(Math.abs(center+glove.position.z-(.255*.85-weaponGrips[1][2]))<1e-6);
    }
    assert.ok(Math.abs(peak-.083)<1e-5);
    assert.equal(slide.position.z,.255);
  }
});

test('sport hands release and regrip without retaining a stale reload pose',async()=>{
  const {Mesh}=await import('three');
  const {bareViewArms,makeViewHand,makeForearm,fitViewArm,fitRodArm}=await import('../src/game/viewHands.ts');
  assert.equal(bareViewArms('CHLOE_REED_BASE'),true);
  assert.equal(bareViewArms('LOLA_QUINN_STREET'),false);
  assert.equal(bareViewArms('VANGUARD_SOLDIER'),false);
  const arm=new Mesh(makeForearm());
  for(const side of [-1,1]){
    const hand=new Mesh(makeViewHand(side));
    for(const attribute of ['position','normal']){
      const pose=hand.geometry.morphAttributes[attribute][0];
      assert.equal(pose.count,hand.geometry.attributes[attribute].count);
      assert.ok(pose.array.every(Number.isFinite));
    }
    fitViewArm(hand,arm,side,0,null,.2);
    assert.equal(hand.morphTargetInfluences[0],side===-1?1:0);
    fitRodArm(hand,arm,side,.8,.72,.7);
    assert.ok(hand.morphTargetInfluences[0]>.9);
    fitRodArm(hand,arm,side,1,.72,1);
    assert.equal(hand.morphTargetInfluences[0],0);
    fitViewArm(hand,arm,side,0,null,.2);
    fitViewArm(hand,arm,side,0,null);
    assert.equal(hand.morphTargetInfluences[0],0);
  }
});

test('cast audio follows release and touchdown once, without replaying stale sounds on stalls',async()=>{
  const {CoastActivities,castMotion}=await import('../src/game/coastLife.ts');
  for(const site of ['marina','solis']){
    for(const hz of [12,30,60,120]){
      const life=new CoastActivities();
      life.tick(site,0);
      life.interact({chips:0},0,0);
      const events=[];
      for(let frame=0;frame<2*hz;frame++){
        const t=frame/hz, event=life.tick(site,t);
        if(event)events.push(event);
        if(event==='line')assert.ok(castMotion(t,-1).flight<.1);
        if(event==='splash')assert.equal(castMotion(t,-1).flight,1);
      }
      assert.deepEqual(events,['line','splash','bite']);
    }
    const life=new CoastActivities();
    life.tick(site,0);
    life.interact({chips:0},0,0);
    assert.equal(life.tick(site,1.3),'splash');
    assert.equal(life.tick(site,1.4),undefined);
    assert.equal(life.tick(null,1.5),undefined);
    assert.equal(life.tick(site,2),undefined);
  }
});

test('sun camera holds still under small sideways movements for oblique light',async()=>{
  const {snapSunTarget}=await import('../src/game/streetSun.ts');
  for(const sun of [new Vector3(-.66,.54,-.52),new Vector3(0,1,0),new Vector3(.33,.2,.92)]){
    sun.normalize();
    const x=new Vector3(sun.z,0,-sun.x);
    if(!x.length())x.set(1,0,0);
    x.normalize();
    const y=sun.clone().cross(x);
    const p=new Vector3(66,4,-37),q=snapSunTarget(new Vector3(),p,sun,.05);
    assert.ok(q.distanceTo(p)<.036);
    for(const v of [x,y]){
      assert.ok(Math.abs(q.dot(v)*20-Math.round(q.dot(v)*20))<1e-8);
      const shifted=q.clone().addScaledVector(v,.02);
      assert.ok(snapSunTarget(new Vector3(),shifted,sun,.05).distanceTo(q)<1e-8);
    }
  }
});

test('static sunlight reuses the depth pass, restores the renderer and skips hardware shadows',async()=>{
  const {createStreetSun,streetCaster}=await import('../src/game/streetSun.ts');
  const {Scene,PerspectiveCamera,DirectionalLight}=await import('three');
  const sun=new DirectionalLight(),scene=new Scene(),eye=new PerspectiveCamera();
  sun.position.set(2,3,1);
  const cache=createStreetSun();
  const tree=new Group();
  streetCaster(tree);
  let renders=0,target=null;
  const gl={shadowMap:{enabled:false},getRenderTarget:()=>target,setRenderTarget:t=>target=t,
    render(s,c){renders++;assert.ok(s.overrideMaterial);assert.ok(c.layers.test(tree.layers));}};
  const frame=()=>cache.update(gl,scene,eye,sun);
  frame();frame();
  assert.equal(renders,1);
  assert.equal(target,null);
  assert.equal(scene.overrideMaterial,null);
  eye.position.x=30;
  frame();assert.equal(renders,2);
  sun.position.set(1,2,3);
  frame();assert.equal(renders,3);
  streetCaster(new Group());
  frame();assert.equal(renders,4);
  gl.shadowMap.enabled=true;
  frame();assert.equal(cache.uniforms.streetStrength.value,0);
  assert.equal(cache.uniforms.streetDepth.value,null);
  cache.dispose();
});

test('projected limb contacts follow the sun under actor rotation and clear at night',async()=>{
  const {FootContact}=await import('../src/game/footContact.ts');
  const {createHumanoidRig}=await import('../src/game/humanoid.ts');
  const rig=buildFullRig(createHumanoidRig,true);
  rig.joints.Hips.bone.position.y=.94;
  rig.joints.Neck.bone.position.y=.56;
  const root=new Group().add(rig.wrapper),geo=new FootContact();
  for(const yaw of [0,1.5,3.14]){
    root.rotation.y=yaw;
    const point=i=>root.localToWorld(new Vector3().fromBufferAttribute(geo.attributes.position,i));
    geo.follow(rig,root,.024,new Vector3(.6,.8,0));
    assert.ok(geo.drawRange.count>18);
    const left=point(12).add(point(15));
    geo.follow(rig,root,.024,new Vector3(-.6,.8,0));
    const right=point(12).add(point(15));
    assert.ok(right.x>left.x);
    assert.ok(Math.abs(right.z-left.z)<1e-5);
  }
  geo.follow(rig,root,.024,new Vector3(0,-1,0));
  assert.equal(geo.drawRange.count,18);
});

for(const detailed of [false,true]) test('counter grip and wave release on '+(detailed?'Marcus':'compact server'),async()=>{
  const {Box3}=await import('three');
  const {createHumanoidRig,humanoidYaw,animateHumanoid}=await import('../src/game/humanoid.ts');
  const {leanOnCounter}=await import('../src/game/counterPose.ts');
  const model=await loadWristAvatar(detailed?'characters/marcus-vance-v31.glb':'human_server.glb');
  if(detailed){
    model.rotation.y+=humanoidYaw(model);
    const bounds=new Box3().setFromObject(model);
    const scale=1.83/(bounds.max.y-bounds.min.y);
    model.scale.multiplyScalar(scale);
    model.position.y-=bounds.min.y*scale;
  }
  const rig=createHumanoidRig(new Group().add(model),model,[],'athletic');
  const root=new Group().add(rig.wrapper);
  root.position.set(115.66,1.3,316.19);
  const hand=side=>rig.joints[side+'Hand'].bone.getWorldPosition(new Vector3());
  for(const turn of [-.24,0,.24])for(const wave of [0,1]){
    root.rotation.y=turn;
    animateHumanoid(rig,{dt:1/60,time:1,phase:0,speed:0,pedestrian:true,detailedHands:detailed,emote:wave,emoteStyle:'WAVE'});
    const right=hand('Right');
    leanOnCounter(rig,turn,wave);
    if(detailed && wave===0){
      for(const side of ["Left","Right"]){
        const handJoint=rig.joints[side+"Hand"];
        assert.ok(handJoint.bone.quaternion.angleTo(handJoint.rest)<1.8,"keep pronation out of the wrist");
      }
      root.updateMatrixWorld(true);
      model.traverse(mesh=>{
        if(!mesh.isSkinnedMesh)return;
        const a=mesh.geometry.attributes;
        for(const side of ['Left','Right']){
          const index=mesh.skeleton.bones.indexOf(rig.joints[side+'Hand'].bone);
          let low=Infinity,high=-Infinity,count=0;
          for(let i=0;i<a.position.count;i++){
            if(a.skinIndex.getX(i)!==index||a.skinWeight.getX(i)<.6)continue;
            const p=mesh.localToWorld(mesh.getVertexPosition(i,new Vector3()));
            if(p.z<316.505)continue;
            low=Math.min(low,p.y);
            high=Math.max(high,p.y);
            count++;
          }
          assert.ok(count>100);
          assert.ok(low>2.457 && low<2.464,side+" palm contact at "+low);
          assert.ok(high-low<.075,"palm should lie flat");
        }
      });
    }
    for(const [side,sign] of [['Left',1],['Right',-1]]){
      const goal=wave&&sign<0?right:new Vector3(115.66+sign*.22,2.496,316.54);
      assert.ok(hand(side).distanceTo(goal)<.002,`${side} turn ${turn} wave ${wave}`);
    }
  }
  if(detailed)for(const side of [-1,1]){
    root.position.set(side*31.65,3.43,26);
    root.rotation.y=-side*Math.PI/2;
    animateHumanoid(rig,{dt:1/60,time:2,phase:0,speed:0,pedestrian:true,detailedHands:true});
    leanOnCounter(rig,0,0,side*31.30,4.556,26,root.rotation.y);
    for(const [name,sign] of [['Left',1],['Right',-1]]){
      assert.ok(hand(name).distanceTo(new Vector3(side*31.30,4.556,26+sign*side*.22))<.002);
    }
  }
  root.position.set(115.66,1.3,316.19);
  let previous,peak=0,lift=0;
  let previousRoll;
  root.rotation.y=-.24;
  for(let frame=0;frame<145;frame++){
    const time=frame/60;
    animateHumanoid(rig,{dt:1/60,time,phase:0,speed:0,pedestrian:true,detailedHands:detailed,
      counterGreeting:true,emote:Math.max(0,1.6-time),emoteStyle:'WAVE'});
    leanOnCounter(rig,-.24,rig.emoteBlend);
    const roll=rig.joints.RightForeArm.bone.quaternion;
    if(previousRoll)assert.ok(previousRoll.angleTo(roll)<.38,"no forearm snap during a greeting");
    previousRoll=roll.clone();
    const wrist=hand('Right');
    if(previous)peak=Math.max(peak,wrist.distanceTo(previous));
    lift=Math.max(lift,wrist.y-2.496);
    previous=wrist;
  }
  assert.ok(peak<.07,"no wrist jump above 7 cm at 60 Hz");
  assert.ok(lift>.35,"wave must clear the counter");
  assert.ok(Math.abs(previous.y-2.496)<.002,"return to rest after greeting");
  // Screen-space clearance in the kiosk front elevation when the visitor
  // approaches from the right. Include the inward part of both sweeps.
  root.rotation.y=.33;
  for(let frame=0;frame<96;frame++){
    const time=frame/60;
    animateHumanoid(rig,{dt:1/60,time,phase:0,speed:0,pedestrian:true,detailedHands:detailed,
      counterGreeting:true,lookYaw:.67,emote:1.6-time,emoteStyle:'WAVE'});
    leanOnCounter(rig,.33,rig.emoteBlend);
    if(rig.emoteBlend>.9){
      const head=rig.joints.Head.bone.getWorldPosition(new Vector3());
      const clearance=head.x-hand('Right').x;
      assert.ok(clearance>.16,`wave crosses face at ${time}s with ${clearance}m clearance`);
    }
  }
});

test('street finish preserves the rain shader and adds aggregate before wetness',async()=>{
  const {ShaderLib,Texture}=await import('three');
  const {roadFinish}=await import('../src/game/roadFinish.ts');
  const shader={...ShaderLib.standard,uniforms:{}};
  const aggregate=new Texture();
  const weather=s=>{s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',
    '#include <roughnessmap_fragment>\n// wetness');};
  roadFinish(weather,aggregate)(shader);
  assert.equal(shader.uniforms.uAggregate.value,aggregate);
  assert.ok(shader.fragmentShader.indexOf('float grain=')>0);
  assert.ok(shader.fragmentShader.indexOf('float grain=')<shader.fragmentShader.indexOf('+.065*grain'));
  assert.ok(shader.fragmentShader.indexOf('+.065*grain')<shader.fragmentShader.indexOf('// wetness'));
  assert.ok(shader.fragmentShader.includes('tarMask*(1.-paintMask)'));
});

test('boulevard display glass reveals real rooms and upper panes use the thin axis',async()=>{
  const {displayGlass,shopWindows}=await import('../src/components/StreetFinish.ts');
  const {ShaderLib}=await import('three');
  const display=displayGlass(),upper=shopWindows();
  assert.equal(display.transparent,true);
  assert.equal(display.depthWrite,false);
  assert.ok(display.opacity>0 && display.opacity<.4);
  assert.equal(upper.transparent,false);
  for(const material of [display,upper]){
    const shader={...ShaderLib.standard};
    material.onBeforeCompile(shader);
    if(material===upper){
      assert.match(shader.vertexShader,/length\(frame\[0\].xyz\)<length\(frame\[2\].xyz\)/);
      assert.ok(shader.vertexShader.includes('windowRay=windowRay.zyx'));
      assert.ok(shader.fragmentShader.includes('max(abs(v),vec3(.00001))'));
    }else{
      assert.ok(shader.fragmentShader.includes('diffuseColor.a+='));
    }
    material.dispose();
  }
});

test('the acoustic blend follows the twelve interiors and excludes the street and roof',async()=>{
  const {roomMix,frontages}=await import('../src/game/venues.ts');
  assert.equal(frontages.length,12);
  for(const {side,z} of frontages){
    assert.equal(roomMix(side*26.3,3.45,z),0);
    assert.ok(Math.abs(roomMix(side*27.3,3.45,z)-.5)<1e-6);
    assert.equal(roomMix(side*29,3.45,z),1);
    assert.equal(roomMix(side*33.1,3.45,z),0);
    assert.equal(roomMix(side*29,8,z),0);
  }
  assert.equal(roomMix(29,3.45,0),0);
});

test('wall contacts conserve the slide direction, reject separating motion and cap rebound',async()=>{
  const {wallResponse}=await import('../src/game/vehicleContact.ts');
  const side=wallResponse(0,15,0,-1,0);
  assert.equal(side.closing,15);
  assert.ok(side.lateral<0 && side.lateral>=-2.71);
  assert.deepEqual(wallResponse(20,-2,0,-1,0),{forward:20,lateral:-2,closing:0});
  const graze=wallResponse(40,1,0,-1,0);
  assert.ok(graze.forward>39 && Math.abs(graze.lateral)<1e-6);
  for(const yaw of [0,.2,1.78,Math.PI,-2.7]){
    for(const [forward,lateral] of [[30,8],[0,-10],[-14,3],[0,0]]){
      const v=wallResponse(forward,lateral,yaw,.8,.45);
      assert.ok(Math.hypot(v.forward,v.lateral)<=Math.hypot(forward,lateral)+1e-6);
      const x=v.forward*Math.sin(yaw)+v.lateral*Math.cos(yaw);
      const z=v.forward*Math.cos(yaw)-v.lateral*Math.sin(yaw);
      assert.ok(.8*x+.45*z>=-1e-6);
    }
  }
});

test('lamp and window shaders skip paint loss and use a distinct program',async()=>{
  const {damageFinish,registerBodywork}=await import('../src/game/bodywork.ts');
  const {Mesh,PlaneGeometry,MeshStandardMaterial,ShaderLib}=await import('three');
  const wrapper=new Group();
  for(const [name,finish] of [['lights','lens'],['lights_red','lens'],['leds','lens'],['glass','glass'],['body','paint'],['grills','trim'],['interior_light','trim']]){
    const m=new Mesh(new PlaneGeometry(1,1,100,100),new MeshStandardMaterial());
    m.name=name;
    wrapper.add(m);
    assert.equal(damageFinish(name,''),finish);
  }
  registerBodywork(wrapper);
  for(const mesh of wrapper.children){
    const shader={...ShaderLib.standard,uniforms:{}};
    mesh.material.onBeforeCompile(shader);
    const finish=damageFinish(mesh.name,'');
    assert.ok(mesh.material.customProgramCacheKey().endsWith(finish));
    assert.equal(shader.fragmentShader.includes('uvCrack'),['glass','lens'].includes(finish));
    assert.equal(shader.fragmentShader.includes('vec3 primer'),finish==='paint');
  }
});

test('glancing approach keeps travel and strikes at the leading ski corner',async()=>{
  const {dockContact,JET_SKI}=await import('../src/game/marina.ts');
  const {fenderBrace}=await import('../src/game/skiRider.ts');
  const yaw=-.10;
  const hit=dockContact(113.7,324,113.46,326,JET_SKI,yaw);
  assert.ok(hit.slide && hit.x<113.7);
  assert.ok(hit.contactZ>326 && Math.abs(hit.contactX-112.8)<.001);
  assert.equal(fenderBrace(2,.09),0);
  assert.equal(fenderBrace(24,.085),1);
  assert.equal(fenderBrace(-24,.085),-1);
  assert.equal(fenderBrace(24,.5),0);
});

test('coastal finishes preserve atlas roughness, tint and local illumination together',async()=>{
  const {MeshStandardMaterial,Texture,ShaderLib}=await import('three');
  const {coastalFinish,lightActor}=await import('../src/game/actorLighting.ts');
  const atlas=new Texture();
  const mat=new MeshStandardMaterial({roughnessMap:atlas,metalnessMap:atlas});
  mat.onBeforeCompile=shader=>{shader.uniforms.tint={value:1}};
  coastalFinish(mat);
  lightActor(mat);
  const shader={...ShaderLib.standard,uniforms:{}};
  mat.onBeforeCompile(shader);
  assert.equal(mat.roughnessMap,atlas);
  assert.equal(mat.metalnessMap,null);
  assert.equal(shader.uniforms.tint.value,1);
  assert.ok(shader.fragmentShader.includes('vLocalFill*material.diffuseColor'));
  assert.ok(shader.fragmentShader.indexOf('roughnessFactor=clamp')>shader.fragmentShader.indexOf('#include <roughnessmap_fragment>'));
  assert.ok(shader.fragmentShader.includes('baseCoast*bounce'));
  assert.equal(shader.uniforms.uSkyFalloff, (await import("../src/game/actorLighting.ts")).nightGlow);
});

test('long gun sights lift smoothly into aim then lower for the magazine change',async()=>{
  const {createHumanoidRig}=await import('../src/game/humanoid.ts');
  const {holdGun,weaponGrips}=await import('../src/game/grip.ts');
  for(const slot of [0,1,2]){
    const rig=buildFullRig(createHumanoidRig);
    const mount=new Group();
    new Group().add(rig.wrapper,mount);
    const rear=new Vector3(0,weaponGrips[slot][1],weaponGrips[slot][0]);
    function gripHeight(weight,phase=0){
      holdGun(rig,mount,slot,0,0,weight,phase);
      return mount.localToWorld(rear.clone()).y;
    }
    const low=gripHeight(.32);
    let height=low;
    for(let i=1;i<=40;i++){
      const next=gripHeight(.32+.68*i/40);
      assert.ok(next>=height-1e-6 && next-height<.004);
      height=next;
    }
    assert.ok(height-low>.04);
    assert.ok(gripHeight(1,.5)<low);
    assert.ok(Math.abs(gripHeight(1,1)-height)<1e-6);
  }
});

test('scoped stance raises the shoulder under the stock and releases without a jump',async()=>{
  const {createHumanoidRig,humanoidYaw,animateHumanoid}=await import('../src/game/humanoid.ts');
  const {holdGun}=await import('../src/game/grip.ts');
  const {Box3}=await import('three');
  const model=await loadWristAvatar();
  model.scale.setScalar(1.72/new Box3().setFromObject(model).getSize(new Vector3()).y);
  model.rotation.y=humanoidYaw(model);
  const rig=createHumanoidRig(new Group().add(model),model);
  const mount=new Group();
  new Group().add(rig.wrapper,mount);
  const relative=key=>mount.worldToLocal(rig.joints[key].bone.getWorldPosition(new Vector3()));
  function step(sight,hz){
    animateHumanoid(rig,{dt:1/hz,time:0,phase:0,speed:0,aim:1,sight});
    holdGun(rig,mount,2,0,0,1);
    return relative('Head');
  }
  for(const hz of [30,120]){
    for(let i=0;i<hz;i++) step(0,hz);
    const rest=relative('Head');
    let last=rest;
    for(const sight of [1,0]){
      for(let i=0;i<hz;i++){
        const head=step(sight,hz);
        assert.ok(last.distanceTo(head)<.065);
        last=head;
      }
      if(sight){
        assert.ok(rest.y-last.y>.085 && rest.y-last.y<.13);
        assert.ok(Math.abs(last.x)<.025);
        assert.ok(last.z<-.36, "leave clearance behind the optic");
        assert.ok(relative('LeftHand').distanceTo(new Vector3(.003,.068,.094))<.091);
        assert.ok(relative('RightHand').distanceTo(new Vector3(0,.048,-.185))<.095);
      }else assert.ok(last.distanceTo(rest)<.002);
    }
  }
});

test('detailed third-person fingers follow both wrists, release, and leave no hidden hands',async()=>{
  const {createHumanoidRig,humanoidYaw}=await import('../src/game/humanoid.ts');
  const {holdGun}=await import('../src/game/grip.ts');
  const {makeViewHand}=await import('../src/game/viewHands.ts');
  const {relaxPalm}=await import('../src/game/palm.ts');
  const {Box3,Mesh}=await import('three');
  const model=await loadWristAvatar();
  model.scale.setScalar(1.72/new Box3().setFromObject(model).getSize(new Vector3()).y);
  model.rotation.y=humanoidYaw(model);
  const rig=createHumanoidRig(new Group().add(model),model);
  const details=new Group().add(new Mesh(makeViewHand(-1)),new Mesh(makeViewHand(1)));
  const mount=new Group().add(details);
  new Group().add(rig.wrapper,mount).rotation.y=1.75;
  const pose=(slot,phase=0,travel=0,weight=1)=>{
    relaxPalm(rig,1/60);
    holdGun(rig,mount,slot,.15,0,weight,phase,travel,details);
    if(details.visible){
      for(const [i,key] of ['LeftHand','RightHand'].entries()){
        const wrist=rig.joints[key].bone.getWorldPosition(new Vector3());
        const center=details.children[i].getWorldPosition(new Vector3());
        assert.ok(wrist.distanceTo(center)>.055 && wrist.distanceTo(center)<.09);
        if(key==='RightHand'){
          const hand=details.children[i],point=new Vector3();
          let gap=Infinity;
          for(let j=0;j<hand.geometry.attributes.position.count;j++){
            hand.getVertexPosition(j,point).applyMatrix4(hand.matrixWorld);
            gap=Math.min(gap,wrist.distanceTo(point));
          }
          assert.ok(gap<.015,`trigger wrist misses palm by ${gap} m`);
        }
      }
    }
  };
  pose(1);
  assert.ok(details.visible);
  const rest=details.children[0].position.clone();
  pose(1,0,.083);
  assert.ok(Math.abs(rest.z-details.children[0].position.z-.083)<.001);
  pose(2,.2);
  assert.ok(details.children[0].morphTargetInfluences[0]>.7);
  pose(2,1);
  assert.equal(details.children[0].morphTargetInfluences[0],0);
  let skin;
  model.traverse(o=>{if(o.morphTargetInfluences?.length) skin=o});
  assert.equal(skin.morphTargetInfluences[1],1);
  pose(3);
  assert.equal(details.visible,false);
  assert.equal(skin.morphTargetInfluences[1],0);
  pose(0,0,0,.2);
  assert.equal(details.visible,false);
  assert.equal(skin.morphTargetInfluences[1],0);
});

test('free run counts only three distinct running landings and resets for retries',async()=>{
  const {FreeRun,footSupport}=await import('../src/game/freeRun.ts');
  assert.equal(footSupport(.0175,-7.5),false);
  assert.equal(footSupport(.12,0),true);
  assert.equal(footSupport(0,4),false);
  for(const hz of [20,30,60,120]){
    const line=new FreeRun();
    const tick=s=>{for(let i=0;i<Math.round(s*hz);i++)line.tick(1/hz)};
    for(let i=0;i<6;i++){
      line.launch(0,4*i);
      tick(.7);
      assert.equal(line.land(0,4*i+4),i%3+1);
      assert.equal(line.land(0,4*i+4),0);
      tick(.2);
    }
    for(const [wait,dist] of [[.1,4],[.8,1],[.8,25],[1.3,6]]){
      line.launch(0,0);tick(wait);
      assert.equal(line.land(dist,0),0);
    }
    line.launch(0,0);tick(.75);
    assert.equal(line.land(4,0),1);
    tick(.55);
    assert.equal(line.count,0);
  }
});

test('airborne shadow stays on pavement, clears heel patches and fades at height',async()=>{
  const {FootContact}=await import('../src/game/footContact.ts');
  const {createHumanoidRig}=await import('../src/game/humanoid.ts');
  const rig=buildFullRig(createHumanoidRig,true);
  const root=new Group().add(rig.wrapper),geo=new FootContact();
  const sun=new Vector3(.6,.8,0);
  for(const h of [1.3,3]){
    root.position.y=h;
    geo.follow(rig,root,.02-h,sun,h);
    const tint=geo.attributes.color;
    assert.equal(tint.getW(4),0);
    assert.equal(tint.getW(8),0);
    assert.ok(Math.abs(geo.attributes.position.getY(12)+h-.02)<1e-5);
    assert.equal(tint.getW(12)>0,h<3);
  }
});

test('running jumps exchange lead knee and opposite arm',async()=>{
  const {createHumanoidRig,animateHumanoid}=await import('../src/game/humanoid.ts');
  for(const jumpLead of [-1,1]){
    const rig=buildFullRig(createHumanoidRig,true);
    for(let i=0;i<20;i++)animateHumanoid(rig,{dt:1/60,time:i/60,phase:0,speed:0,airborne:'jump',fallSpeed:0,jumpLead,jumpDrive:1});
    const z=key=>rig.joints[key].bone.getWorldPosition(new Vector3()).z;
    assert.ok((z('LeftLeg')-z('RightLeg'))*jumpLead>.2);
    assert.ok((z('RightForeArm')-z('LeftForeArm'))*jumpLead>.1);
  }
});

test('sport atlas correction follows both forearms and excludes face and torso',async()=>{
  const {maskBareArms,coastalFinish}=await import('../src/game/actorLighting.ts');
  const {MeshStandardMaterial}=await import('three');
  const avatar=await loadWristAvatar();
  const covered=new Set();
  avatar.traverse(mesh=>{
    if(!maskBareArms(mesh)) return;
    const {armWeight,skinIndex,skinWeight}=mesh.geometry.attributes;
    assert.equal(armWeight.array.BYTES_PER_ELEMENT,1);
    for(let i=0;i<armWeight.count;i++){
      const name=mesh.skeleton.bones[skinIndex.getX(i)].name.replace('mixamorig','');
      if(skinWeight.getX(i)<(name==="Spine" ? .55 : .99)) continue;
      if(!['LeftForeArm','RightForeArm','Head','Spine'].includes(name)) continue;
      assert.ok(name.endsWith('Arm') ? armWeight.getX(i)>.98 : armWeight.getX(i)<.02);
      covered.add(name);
    }
  });
  assert.equal(covered.size,4);
  const skin=new MeshStandardMaterial(),kit=new MeshStandardMaterial();
  coastalFinish(skin,true);
  coastalFinish(kit);
  assert.notEqual(skin.customProgramCacheKey(),kit.customProgramCacheKey());
});

test('support arm follows the pump with a fixed-size readable wrist gauge',async()=>{
  const {fitViewArm}=await import('../src/game/viewHands.ts');
  const {pumpTravel}=await import('../src/game/grip.ts');
  const {makeGaugeBody,seatGauge}=await import('../src/game/wristGauge.ts');
  const body=makeGaugeBody();
  for(const key of ['position','normal','color']){
    assert.ok(body.attributes[key].array.every(Number.isFinite));
  }
  body.dispose();
  const hand=new Group(),arm=new Group(),dial=new Group();
  let rest;
  for(let tick=0;tick<=60;tick++){
    const travel=pumpTravel(tick/120);
    fitViewArm(hand,arm,-1,1,null,0,travel);
    seatGauge(dial,arm);
    const face=new Vector3(0,0,1).applyQuaternion(dial.quaternion);
    const axis=new Vector3(0,1,0).applyQuaternion(arm.quaternion);
    assert.ok(face.z>.65 && Math.abs(axis.dot(face))<1e-6);
    assert.ok(Math.abs(dial.position.distanceTo(arm.position)-.106)<1e-6);
    assert.ok(axis.x<-.5 && axis.y<-.45);
    rest??=arm.scale.y;
    assert.ok(Math.abs(arm.scale.y-rest)<.012);
  }
});

test('driver steering converges independently of frame rate and settles on release',async()=>{
  const {steerDriver}=await import('../src/game/driver.ts');
  for(const hz of [20,30,60,120]){
    let turn=0;
    for(let frame=0;frame<hz/2;frame++)turn=steerDriver(turn,2,1/hz);
    assert.ok(Math.abs(turn-.93*(1-Math.exp(-6.5)))<1e-6);
    for(let frame=0;frame<hz;frame++)turn=steerDriver(turn,0,1/hz);
    assert.ok(Math.abs(turn)<.00001);
    assert.ok(steerDriver(0,-1,1/hz)<0);
  }
});

test('driver trim, grips and wheel batch into finite meshes and keep the horizon clear',async()=>{
  const {panel,wheel,drivingGrip,handlebars,screens}=await import('../src/game/driver.ts');
  for(const marine of [true,false]){
    const dash=panel(marine);
    dash.computeBoundingBox();
    assert.ok(dash.boundingBox.max.y<-.14);
    const display=screens();
    assert.equal(display.attributes.position.count,12);
    assert.ok(display.attributes.uv.array.every(x=>x>=0 && x<=1));
    display.dispose();
    for(const geometry of [dash,handlebars(),wheel(marine),drivingGrip(1),drivingGrip(-1)]){
      for(const attribute of ['position','normal','color']){
        assert.ok(geometry.attributes[attribute].array.every(Number.isFinite));
      }
      assert.equal(geometry.groups.length,0);
      assert.ok(geometry.attributes.position.count<30000);
      geometry.dispose();
    }
  }
});

test('jet ski crossbar clears the speed readout in the straight-ahead view',async()=>{
  const {handlebars}=await import('../src/game/driver.ts');
  const bars=handlebars(),point=new Vector3();
  const vertices=bars.attributes.position;
  for(let i=0;i<vertices.count;i++){
    point.fromBufferAttribute(vertices,i).applyAxisAngle(new Vector3(1,0,0),-.21);
    const depth=.504-point.z;
    if(Math.abs(point.x)/depth<.078/.646){
      assert.ok((.274-point.y)/depth>.37/.646,'bar crosses instrument');
    }
  }
  bars.dispose();
});

test('jet ski console leaves the sight line and both sides open and clears the digital face',async()=>{
  const {skiConsole}=await import('../src/game/driver.ts');
  const shell=skiConsole();
  shell.computeBoundingBox();
  const {min,max}=shell.boundingBox;
  assert.ok(max.x-min.x<.75 && max.y<-.18);
  const {position}=shell.attributes;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    if(y>-.335)assert.ok(Math.abs(x)<.36,"console blocks the side view");
    if(Math.abs(x)<.175 && Math.abs(y+.28)<.0525){
      assert.ok(z<-.646,'trim penetrates the display');
    }
  }
  shell.dispose();
});

test('head-on walkers use the open side at every avenue shelter without entering traffic',async()=>{
  const {avenueClearance,shelterStops,stepAside}=await import('../src/game/sidewalk.ts');
  for(const stop of shelterStops)for(const side of [-1,1])for(const dir of [-1,1])
  for(const hz of [20,60,120])for(const across of [-.2,0,.2]){
    const p={dodgeX:0,dodgeZ:0};
    const x=18.65*side;
    for(let i=-hz;i<=hz;i++){
      const along=1.98*i/hz;
      const target=avenueClearance(x,stop+along*dir,along,across,p.dodgeX,1.98,dir);
      stepAside(p,target,0,1/hz,target?3.1:1.9);
      const lane=Math.abs(x+p.dodgeX);
      assert.ok(lane>17.1 && lane<19.18);
      if(Math.abs(along)<.5)assert.ok(Math.hypot(along,across+p.dodgeX)>1.04);
    }
  }
  assert.equal(avenueClearance(20,11,0,0,0,1.8,-1),1.08);
});

test('spray phase coverage stays even on both sides at every loop boundary',async()=>{
  const {spraySeeds}=await import('../src/components/WakeTrail.ts');
  const seeds=spraySeeds();
  assert.deepEqual(seeds,spraySeeds());
  const phases=Array.from({length:4},()=>new Array(12).fill(0));
  for(let i=0;i<seeds.length/3;i++){
    const fan=seeds[i*3],phase=seeds[i*3+2];
    assert.ok(Math.abs(fan)>=.119 && Math.abs(fan)<=1);
    assert.ok(phase>=0 && phase<1);
    phases[(fan>0?2:0)+(i%3===0?1:0)][Math.floor(phase*12)]++;
  }
  for(const [kind,bins] of phases.entries())assert.ok(bins.every(count=>count===(kind%2?10:20)));
});
