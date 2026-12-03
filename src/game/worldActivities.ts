import {
  AZUREA_RAMPS, COASTAL_OVERLOOKS, STUNT_RAMPS, coastRoadRadius, getTerrainHeight,
  getTravelHeight, marineRampHeight, stuntRampHeight,
} from './worldMath';

export type Point3 = { x: number; y: number; z: number };
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const ground = (x: number, z: number, rise = 0): Point3 => ({ x, z, y: getTravelHeight(x, z) + rise });

export const SOLIS_PATH = [[471, 339], [463, 342], [454, 346], [446, 349], [437, 347], [430, 344]] as const;
export const AZUREA_BOARDWALK = { x: -479, z: -337, width: 5.2, length: 12, y: 2.72 };
export const AZUREA_APPROACH_LENGTH = 20;
export const AZUREA_CAR_STAGE = { x: AZUREA_RAMPS[1].x, z: AZUREA_RAMPS[1].z - 16, yaw: 0 };
export const FINALE_CONSOLE = { x: 16, z: -672 };

export const ZIPLINE_HANG_HEIGHT = 2.43;
export const ZIPLINES = [
  { id: 'solis', name: 'Solis Summit → South Lagoon Pier', start: ground(439, 350, 5.4), end: ground(467, 367, 3.55), sag: 1.05, seconds: 5.8 },
  { id: 'wonder', name: 'Ferris Plaza → Island II Bluff', start: ground(-43, -630, 14.4), end: ground(-52, -537, 3.4), sag: 2.0, seconds: 7.0 },
  { id: 'rio', name: 'Redeemer Ridge → South Riviera', start: ground(59, 169, 12.0), end: ground(66, 268, 3.78), sag: 2.1, seconds: 7.2 },
] as const;
export type ZiplineId = typeof ZIPLINES[number]['id'];
export type ZiplineTrack = { start: Point3; end: Point3; sag: number };

export function ziplineProgress(elapsed: number, duration: number) {
  return clamp01(duration > 0 ? elapsed / duration : 1);
}

export function sampleZipline(track: ZiplineTrack, progress: number): Point3 {
  const t = clamp01(progress);
  const { start, end, sag } = track;
  if (t === 0) return { ...start };
  if (t === 1) return { ...end };
  const curve = (Math.cosh((2 * t - 1) * 0.95) - Math.cosh(0.95)) / (Math.cosh(0.95) - 1);
  return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t + sag * curve,
    z: start.z + (end.z - start.z) * t };
}

export const SUNBURST_RELICS = [
  { id: 'park', name: 'Central Park promenade', x: -34, z: 58 },
  { id: 'midtown', name: 'Grand Central gardens', x: 31, z: 112 },
  { id: 'rialto', name: 'Rialto canal walk', x: 103, z: -114 },
  { id: 'headland', name: 'East Bluff outlook', x: 276, z: 55 },
  { id: 'surf', name: 'Surf Village boardwalk', x: 43, z: -449 },
  { id: 'pier', name: 'Wonder Pier ocean terrace', x: -18, z: -674 },
  { id: 'keeper', name: 'Keeper’s garden', x: 446, z: 328 },
  { id: 'jetty', name: 'Solis yacht jetty', x: 498, z: 339 },
  { id: 'reef', name: 'Azurea western ridge', x: -467, z: -282 },
  { id: 'stunts', name: 'Azurea cove boardwalk', x: AZUREA_BOARDWALK.x, z: AZUREA_BOARDWALK.z + 3.75 },
] as const;
export type RelicId = typeof SUNBURST_RELICS[number]['id'];

export function collectRelic(ids: readonly RelicId[], id: RelicId) {
  const collected = ids.includes(id) ? ids : [...ids, id];
  const pickedUp = collected !== ids;
  const complete = collected.length === SUNBURST_RELICS.length;
  const bonus = pickedUp && complete ? 5000 : 0;
  return { collected, pickedUp, complete, bonus, chips: pickedUp ? 500 + bonus : 0 };
}

export const SKY_HOOPS = [
  { name: 'Golden Gate', x: -53, y: 87, z: -299, yaw: -0.26, radius: 15 },
  { name: 'Wonder Pier', x: -130, y: 95, z: -604, yaw: -0.28, radius: 16 },
  { name: 'Azurea Atoll', x: -436, y: 75, z: -298, yaw: 1.81, radius: 16 },
  { name: 'Venice Harbor', x: 176, y: 86, z: -96, yaw: 0.91, radius: 15 },
  { name: 'Solis Lighthouse', x: 440, y: 80, z: 329, yaw: 0.77, radius: 17 },
  { name: 'Empire State', x: -88, y: 126, z: 11, yaw: -2.65, radius: 16 },
] as const;
type Hoop = Point3 & { yaw: number; radius: number };

export function crossesSkyHoop(hoop: Hoop, from: Point3, to: Point3) {
  const sin = Math.sin(hoop.yaw);
  const cos = Math.cos(hoop.yaw);
  const a = (from.x - hoop.x) * sin + (from.z - hoop.z) * cos;
  const b = (to.x - hoop.x) * sin + (to.z - hoop.z) * cos;
  // Own the end of each sweep, so stopping in the plane cannot score twice.
  if (!(a < 0 && b >= 0 || a > 0 && b <= 0)) return false;
  const t = a / (a - b);
  const across = (from.x + (to.x - from.x) * t - hoop.x) * cos - (from.z + (to.z - from.z) * t - hoop.z) * sin;
  const height = from.y + (to.y - from.y) * t - hoop.y;
  return across ** 2 + height ** 2 <= hoop.radius ** 2;
}

export type SkyCombo = { visited: readonly number[]; until: number };
export const SKY_COMBO_SECONDS = 60;
export function advanceSkyCombo(state: SkyCombo, hoop: number, now: number) {
  const visited = now < state.until && state.visited.length < SKY_HOOPS.length ? state.visited : [];
  if (visited.includes(hoop) || (now < state.until && state.visited[state.visited.length - 1] === hoop)) {
    return { state, multiplier: state.visited.length, chips: 0 };
  }
  const multiplier = visited.length + 1;
  return { state: { visited: [...visited, hoop], until: now + SKY_COMBO_SECONDS }, multiplier, chips: 300 * multiplier };
}

export type TurboPad = Point3 & { id: string; yaw: number; width: number; length: number };
export const TURBO_PADS: readonly TurboPad[] = [
  ...AZUREA_RAMPS.map((ramp, index) => ({
    id: 'approach-' + index, x: ramp.x, z: ramp.z - 10, y: 0.24, yaw: 0, width: ramp.width - 2.2, length: 3.6,
  })),
  ...AZUREA_RAMPS.map((ramp, index) => {
    const z = ramp.z + 9;
    return { id: 'azurea-' + index, x: ramp.x, z, y: marineRampHeight(ramp.x, z) ?? 0.24, yaw: 0, width: ramp.width - 2.2, length: 3.6 };
  }),
  ...STUNT_RAMPS.map(({ x, z, yaw, width }, index) => {
    const px = x + Math.sin(yaw) * 2.5;
    const pz = z + Math.cos(yaw) * 2.5;
    return { id: 'coast-' + index, x: px, z: pz, yaw, width: width - 0.65, length: 3.6, y: stuntRampHeight(px, pz, Infinity) };
  }),
  { id: 'airport', ...ground(-68, 169), yaw: -Math.PI / 2, width: 7, length: 4.8 },
];

export function crossesTurboPad(pad: TurboPad, from: Point3, to: Point3) {
  const sin = Math.sin(pad.yaw), cos = Math.cos(pad.yaw);
  const a = (from.x - pad.x) * sin + (from.z - pad.z) * cos;
  const b = (to.x - pad.x) * sin + (to.z - pad.z) * cos;
  if (a >= -pad.length / 2 || b < -pad.length / 2) return false;
  const t = (-pad.length / 2 - a) / (b - a);
  const across = (from.x + (to.x - from.x) * t - pad.x) * cos - (from.z + (to.z - from.z) * t - pad.z) * sin;
  return Math.abs(across) <= pad.width / 2 && Math.abs(from.y + (to.y - from.y) * t - pad.y) <= 1.7;
}

export const TURBO_COOLDOWN = 4;
export function applyTurboPad(readyAt: number, now: number, speed: number) {
  if (now < readyAt || speed <= 0) return { triggered: false, readyAt, speed };
  return { triggered: true, readyAt: now + TURBO_COOLDOWN, speed: speed + 16 };
}

export const FINALE_DURATION = 12;
export const FINALE_COOLDOWN = 26;
export type FinaleState = { startedAt: number; activeUntil: number; readyAt: number };
export const FINALE_SHELLS = [
  0, 0.7, 1.4, 2.2, 2.9, 3.6, 4.3, 5.1, 5.8, 6.5, 7.05, 7.4, 7.8, 8.15, 8.55, 9.0, 9.08, 9.16,
] as const;

export function launchFinale(state: FinaleState, now: number): FinaleState {
  return now < state.readyAt ? state : { startedAt: now, activeUntil: now + FINALE_DURATION, readyAt: now + FINALE_COOLDOWN };
}

export function finaleIsActive(state: FinaleState, now: number) {
  return now >= state.startedAt && now < state.activeUntil;
}

const scopeTargets = [
  { x: 430, y: 18, z: 340 }, { x: 430, y: 20, z: 340 },
  { x: -60, y: 36, z: -67 }, { x: -420, y: 10, z: -295 },
];
export const COASTAL_SCOPES = [
  ...COASTAL_OVERLOOKS.map((overlook, index) => {
    const radius = coastRoadRadius(overlook.angle) + overlook.offset;
    const x = Math.sin(overlook.angle) * radius;
    const z = Math.cos(overlook.angle) * radius;
    const yaw = overlook.angle;
    const deck = Math.max(...[0, -1, 1].flatMap((side) => [-1, 1].map((end) =>
      getTerrainHeight(x + side * Math.cos(yaw) * overlook.width * 0.45 + end * Math.sin(yaw) * overlook.depth * 0.4,
        z - side * Math.sin(yaw) * overlook.width * 0.45 + end * Math.cos(yaw) * overlook.depth * 0.4))),
    getTerrainHeight(x, z)) + 0.59;
    return { id: overlook.id, name: overlook.name, x: x + Math.cos(yaw) * 3, y: deck, z: z - Math.sin(yaw) * 3, target: scopeTargets[index] };
  }),
  { id: 'solis', name: 'Solis Lighthouse Deck', ...ground(426, 334.8, 0.12), target: { x: -20, y: 39, z: -38 } },
  { id: 'wonder', name: 'Wonder Pier Tip', ...ground(-23, -681, 0.12), target: { x: -431, y: 9, z: -290 } },
];
export type CoastalScope = typeof COASTAL_SCOPES[number];
