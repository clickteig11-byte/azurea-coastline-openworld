import { MARINA_RUN_IN, BAY_RAMP, STUNT_PIER, DOCK_Y, onMarinaDock } from './marina';
import * as THREE from 'three';

export const COAST_SUN = new THREE.Vector3(-0.61, 0.54, -0.58).normalize();

export type VehicleMode = 'FOOT' | 'CAR' | 'BOAT' | 'PLANE';
export type RouletteOutcome = 'IDLE' | 'RED' | 'BLACK' | 'GREEN_00';

export interface LandmarkDef {
  id: string;
  name: string;
  subtitle: string;
  position: [number, number, number];
  color: string;
}

export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'empire',
    name: 'EMPIRE STATE BUILDING',
    subtitle: 'New York Midtown Spire',
    position: [-52, 0, -28],
    color: '#38bdf8',
  },
  {
    id: 'goldengate',
    name: 'GOLDEN GATE BRIDGE',
    subtitle: 'San Francisco North Bay Span',
    position: [0, 0, -286],
    color: '#f97316',
  },
  {
    id: 'bigben',
    name: 'BIG BEN CLOCK TOWER',
    subtitle: 'London Westminster Belfry',
    position: [-52, 0, -88],
    color: '#fbbf24',
  },
  {
    id: 'eiffel',
    name: 'EIFFEL TOWER',
    subtitle: 'Paris Champ de Mars Spire',
    position: [95, 0, 35],
    color: '#f43f5e',
  },
  {
    id: 'burj',
    name: 'BURJ KHALIFA',
    subtitle: 'Dubai Megatall Needle Spire',
    position: [54, 0, -148],
    color: '#22d3ee',
  },
  {
    id: 'colosseum',
    name: 'THE COLOSSEUM',
    subtitle: 'Rome Flavian Amphitheatre',
    position: [-105, 0, 45],
    color: '#f59e0b',
  },
  {
    id: 'sydney',
    name: 'SYDNEY OPERA HOUSE',
    subtitle: 'Harbor Ceramic Sail Shells',
    position: [148, 0, 108],
    color: '#e2e8f0',
  },
  {
    id: 'tokyo',
    name: 'TOKYO TOWER',
    subtitle: 'Shibuya Neon Lattice Spire',
    position: [52, 0, -28],
    color: '#ef4344',
  },
  {
    id: 'liberty',
    name: 'STATUE OF LIBERTY',
    subtitle: 'New York Harbor Star-Fort',
    position: [-158, 0, -145],
    color: '#34d399',
  },
  {
    id: 'redeemer',
    name: 'CHRIST THE REDEEMER',
    subtitle: 'Rio Corcovado Overlook',
    position: [58, 0, 148],
    color: '#a855f7',
  },
  {
    id: 'venice',
    name: 'RIALTO BRIDGE & CANAL',
    subtitle: 'Venice Grand Waterway',
    position: [135, 0, -95],
    color: '#06b6d4',
  },
  {
    id: 'giza',
    name: 'GREAT PYRAMID OF GIZA',
    subtitle: 'Cairo Ancient Monument',
    position: [-118, 0, -28],
    color: '#eab308',
  },
  { id: 'solis', name: 'SOLIS LIGHTHOUSE ATOLL', subtitle: 'Sunset Cove · Yacht Jetty', position: [430, 0, 340], color: '#ffad69' },
  { id: 'azureaatoll', name: 'AZUREA STUNT ATOLL', subtitle: 'Floating Marina Reef · Hydro Ramps', position: [-430, 0, -290], color: '#57e8d7' },
  {
    id: 'wonderisland',
    name: 'AZUREA WONDER PIER',
    subtitle: 'Ocean Amusement Pier · Ridable Ferris Wheel & Coaster',
    position: [0, 0, -565],
    color: '#ec4899',
  },
];

export const WONDER_PIER_TERRACE_Y = 4.76;

export const OCEAN_AMUSEMENT_PIER = {
  zStart: -515,
  zEnd: -685,
  halfWidth: 48,
  deckY: 3.45,
};

export function isOnOceanAmusementPier(x: number, z: number): boolean {
  return z <= OCEAN_AMUSEMENT_PIER.zStart && z >= OCEAN_AMUSEMENT_PIER.zEnd && Math.abs(x) <= OCEAN_AMUSEMENT_PIER.halfWidth;
}

export type AmusementRideId = 'FERRIS' | 'COASTER' | 'CAROUSEL' | 'DROP_TOWER';

export interface AmusementRideStation {
  id: AmusementRideId;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  boardRadius: number;
}

export const AMUSEMENT_PARK_RIDES: AmusementRideStation[] = [
  {
    id: 'FERRIS',
    name: 'SOLARIS SKY WHEEL',
    subtitle: '46m Ocean Pier Ferris Wheel · 12 Panoramic Gondolas',
    x: -24,
    z: -625,
    boardRadius: 16,
  },
  {
    id: 'COASTER',
    name: 'CYCLONE PIER COASTER',
    subtitle: 'Over-Water Steel Hyper-Coaster · 32m Crest & Ocean Helix',
    x: 24,
    z: -600,
    boardRadius: 16,
  },
  {
    id: 'CAROUSEL',
    name: 'GRAND RIVIERA CAROUSEL',
    subtitle: 'Gilded Pier Pavilion & Galloping Steeds',
    x: 0,
    z: -556,
    boardRadius: 14,
  },
  {
    id: 'DROP_TOWER',
    name: 'STRATOSPHERE DROP TOWER',
    subtitle: '64m Pier-Tip Freefall Spire & 360° Sky Ring',
    x: 0,
    z: -662,
    boardRadius: 15,
  },
];

export function sampleCoasterTrack(u: number): {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  bankedRight: THREE.Vector3;
  bankedUp: THREE.Vector3;
  bank: number;
} {
  const evalPt = (t: number) => {
    const angle = (((t % 1) + 1) % 1) * Math.PI * 2;
    const cx = 20;
    const cz = -606;
    const rx = 26;
    const rz = 58;
    const x = cx + Math.cos(angle) * rx + Math.sin(angle * 2) * 4.2;
    const z = cz + Math.sin(angle) * rz + Math.cos(angle * 2) * 5.0;
    // Dramatic 34m ocean-view first lift hill & drop + double airtime camelbacks
    const liftHill = Math.pow(Math.max(0, Math.sin(angle - 0.3)), 2.15) * 24.5;
    const camelBack = Math.sin(angle * 3 + 0.45) * 6.4 + Math.cos(angle * 2 - 0.75) * 3.8;
    const baseGround = OCEAN_AMUSEMENT_PIER.deckY;
    const y = baseGround + 5.4 + liftHill + Math.max(-1.1, camelBack);
    return { x, y, z, angle };
  };

  const p1 = evalPt(u);
  const p2 = evalPt(u + 0.0022);
  const tangent = new THREE.Vector3(p2.x - p1.x, p2.y - p1.y, p2.z - p1.z).normalize();
  const bank = THREE.MathUtils.clamp(
    Math.sin(p1.angle * 2) * 0.48 + Math.cos(p1.angle) * 0.24,
    -0.58,
    0.58
  );
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
  const bankedRight = right.clone().applyAxisAngle(tangent, bank).normalize();
  const bankedUp = new THREE.Vector3().crossVectors(bankedRight, tangent).normalize();
  return {
    pos: new THREE.Vector3(p1.x, p1.y, p1.z),
    tangent,
    bankedRight,
    bankedUp,
    bank,
  };
}

/**
 * Energy-conserving coaster progress u(t): slower suspenseful chain-lift climb up the 34m crest,
 * surging down the first ocean drop and through the banked helix.
 */
export function sampleCoasterU(t: number): number {
  const base = (((t * 0.068) % 1) + 1) % 1;
  // Smooth monotonic warp: slows slightly on the climb (base ~ 0.1..0.32), accelerates on drop (0.35..0.75)
  const warped = base - 0.036 * Math.sin(base * Math.PI * 2 - 0.6);
  return ((warped % 1) + 1) % 1;
}

export function sampleAmusementRidePose(
  rideId: AmusementRideId,
  t: number
): {
  pos: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  lookAt: THREE.Vector3;
  tangent?: THREE.Vector3;
  bankedRight?: THREE.Vector3;
  bankedUp?: THREE.Vector3;
  speedKmh?: number;
  gForce?: number;
} {
  const pierY = OCEAN_AMUSEMENT_PIER.deckY;
  if (rideId === 'FERRIS') {
    const cx = -24;
    const cz = -625;
    const hubY = pierY + 25.5;
    const radius = 20.5;
    const wheelAngle = t * 0.32;
    const cabY = hubY + Math.sin(wheelAngle) * radius;
    const cabZ = cz + Math.cos(wheelAngle) * radius;
    const pos = new THREE.Vector3(cx, cabY - 1.2, cabZ);
    const lookAt = new THREE.Vector3(0, 18, -120);
    const yaw = Math.atan2(lookAt.x - pos.x, lookAt.z - pos.z);
    return { pos, yaw, pitch: -0.06, roll: 0, lookAt, speedKmh: 18, gForce: 1.0 };
  }
  if (rideId === 'COASTER') {
    const u = sampleCoasterU(t);
    const uNext = sampleCoasterU(t + 0.05);
    const sample = sampleCoasterTrack(u);
    const nextSample = sampleCoasterTrack(uNext);
    const speedMps = nextSample.pos.distanceTo(sample.pos) / 0.05;
    const speedKmh = Math.round(THREE.MathUtils.clamp(speedMps * 3.6, 26, 138));
    const gForce = Number(THREE.MathUtils.clamp(1.0 + Math.abs(sample.bank) * 2.1 + Math.max(0, -sample.tangent.y) * 1.4, 0.4, 3.6).toFixed(1));
    const pos = sample.pos.clone().addScaledVector(sample.bankedUp, 1.08);
    const lookAt = pos.clone().addScaledVector(sample.tangent, 22);
    const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
    const pitch = Math.asin(THREE.MathUtils.clamp(sample.tangent.y, -0.85, 0.85));
    return {
      pos,
      yaw,
      pitch,
      roll: sample.bank,
      lookAt,
      tangent: sample.tangent,
      bankedRight: sample.bankedRight,
      bankedUp: sample.bankedUp,
      speedKmh,
      gForce,
    };
  }
  if (rideId === 'CAROUSEL') {
    const cx = 0;
    const cz = -556;
    const angle = t * 0.95;
    const r = 6.2;
    const x = cx + Math.cos(angle) * r;
    const z = cz + Math.sin(angle) * r;
    const gallop = Math.sin(t * 3.8) * 0.55;
    const pos = new THREE.Vector3(x, pierY + 2.35 + gallop, z);
    const tangentX = -Math.sin(angle);
    const tangentZ = Math.cos(angle);
    const yaw = Math.atan2(tangentX, tangentZ);
    const lookAt = new THREE.Vector3(x + tangentX * 14, pos.y - 0.3, z + tangentZ * 14);
    return { pos, yaw, pitch: Math.cos(t * 3.8) * 0.08, roll: -0.05, lookAt };
  }
  // DROP_TOWER
  const cx = 0;
  const cz = -662;
  const cycle = (t % 14) / 14;
  let heightFrac = 0;
  if (cycle < 0.58) {
    heightFrac = smoothstep(0, 0.58, cycle);
  } else if (cycle < 0.72) {
    heightFrac = 1.0;
  } else if (cycle < 0.86) {
    const dropT = (cycle - 0.72) / 0.14;
    heightFrac = Math.max(0, 1 - dropT * dropT);
  } else {
    heightFrac = 0;
  }
  const ringY = pierY + 3.2 + heightFrac * 52.0;
  const ringAngle = t * 0.25;
  const pos = new THREE.Vector3(cx + Math.sin(ringAngle) * 3.6, ringY, cz + Math.cos(ringAngle) * 3.6);
  const lookAt = new THREE.Vector3(0, 14, -140);
  const yaw = Math.atan2(lookAt.x - pos.x, lookAt.z - pos.z);
  return { pos, yaw, pitch: -0.14 * heightFrac, roll: 0, lookAt };
}

export function getWaveHeight(x: number, z: number, t: number): number {
  const distOrigin = Math.hypot(x, z);
  const swellAtten = 1 - smoothstep(450, 2200, distOrigin);
  let y = 0;
  y += 0.42 * Math.sin(0.11 * x + 1.25 * t);
  y += 0.24 * Math.sin(0.22 * (0.7 * x + 0.7 * z) + 1.8 * t);
  y += 0.14 * Math.sin(0.41 * (-0.4 * x + 0.9 * z) + 2.3 * t);
  y += 0.065 * Math.sin(0.68 * (0.85 * x - 0.52 * z) + 3.1 * t);
  y += 0.032 * Math.sin(1.15 * (-0.6 * x - 0.8 * z) + 3.9 * t);
  return y * swellAtten;
}

export function sampleHullBuoyancy(
  x: number,
  z: number,
  yaw: number,
  halfLength: number,
  halfBeam: number,
  t: number
): { heave: number; pitch: number; roll: number } {
  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const hBow = getWaveHeight(x + fwdX * halfLength, z + fwdZ * halfLength, t);
  const hStern = getWaveHeight(x - fwdX * halfLength, z - fwdZ * halfLength, t);
  const hStarboard = getWaveHeight(x + rightX * halfBeam, z + rightZ * halfBeam, t);
  const hPort = getWaveHeight(x - rightX * halfBeam, z - rightZ * halfBeam, t);

  const heave = (hBow + hStern + hStarboard + hPort) * 0.25;
  const pitch = Math.atan2(hStern - hBow, Math.max(1, halfLength * 2));
  const roll = Math.atan2(hPort - hStarboard, Math.max(0.8, halfBeam * 2));
  return { heave, pitch, roll };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export const COAST_ROAD_HALF_WIDTH = 8.8;
const NORTH_BAY_APPROACH = -205;
const AIRPORT_CENTERLINE_ANGLE = -0.82;
const AIRPORT_BYPASS_WIDTH = 0.45;

export const MAIN_ISLAND_BOUNDS = {
  maxRoadRadius: 312,
  maxShoreRadius: 368,
  maxShelfRadius: 435,
  terrainCutoffRadius: 460,
  recommendedTerrainWidth: 1360,
  recommendedTerrainDepth: 1460,
  recommendedTerrainCenterZ: -140,
} as const;

function rawCoastRoadRadius(bearing: number): number {
  const absSin = Math.abs(Math.sin(bearing));
  // Expanded coastal plateau (~30% larger usable land inside ring road) with sculpted headlands,
  // smoothly curving back at South Promenade Harbor (angle = 0) and North Bay Bridge (angle = PI).
  const flankExpansion = 52 * Math.pow(absSin, 1.85);
  const eastHeadland = 16 * Math.exp(-(((bearing - 1.62) / 0.52) ** 2));
  const northeastHeadland = 15 * Math.exp(-(((bearing - 2.34) / 0.44) ** 2));
  const southeastHeadland = 18 * Math.exp(-(((bearing - 0.78) / 0.44) ** 2));
  const westHeadland = 18 * Math.exp(-(((bearing + 1.88) / 0.52) ** 2));
  const northwestHeadland = 14 * Math.exp(-(((bearing + 2.42) / 0.42) ** 2));
  const airport = (bearing - AIRPORT_CENTERLINE_ANGLE) / AIRPORT_BYPASS_WIDTH;
  const airportBypass = 50 * Math.exp(-airport * airport);
  return (
    228 +
    flankExpansion +
    eastHeadland +
    northeastHeadland +
    southeastHeadland +
    westHeadland +
    northwestHeadland +
    airportBypass
  );
}

const NORTH_PINCH_DELTA = rawCoastRoadRadius(Math.PI) + NORTH_BAY_APPROACH;

export function coastRoadRadius(angle: number): number {
  const bearing = Math.abs(angle) <= Math.PI ? angle : Math.atan2(Math.sin(angle), Math.cos(angle));
  const north = Math.cos(bearing);
  return rawCoastRoadRadius(bearing) - NORTH_PINCH_DELTA * Math.pow(Math.max(0, -north), 14);
}

export function coastBeachWidth(angle: number): number {
  const northFactor = Math.pow(Math.max(0, -Math.cos(angle)), 10);
  const southRiviera = 18 * Math.pow(Math.max(0, Math.cos(angle)), 6);
  const headlands = 9 * Math.cos(angle * 3 - 0.3) - 5.5 * Math.sin(angle * 5 + 0.4) + 5 * Math.cos(angle * 2);
  // Wider golden Riviera beachfront promenades (~44-79m) tapering cleanly to ~32m at the North Bay channel
  return (50 + southRiviera + headlands) * (1 - 0.34 * northFactor);
}

export function coastRoadOffset(x: number, z: number): number {
  return Math.hypot(x, z) - coastRoadRadius(Math.atan2(x, z));
}

export function coastRoadHeight(x: number, z: number): number {
  const bridge = x > 70 ? 3.5 * (1 - smoothstep(5, 43, Math.abs(z + 95))) : 0;
  return 3.25 + bridge;
}

export const COAST_CONNECTORS = [
  { z: 0, halfWidth: 11, cityEnd: 150 },
  { z: 80, halfWidth: 10, cityEnd: 145 },
  { z: -120, halfWidth: 10, cityEnd: 140 },
];

export function coastJunction(x: number, z: number, clearance = 0): boolean {
  return (Math.abs(x) <= 16 + clearance && Math.abs(z) > 175) ||
    COAST_CONNECTORS.some((road) => Math.abs(z - road.z) < road.halfWidth + clearance);
}

export function coastConnectorEnd(z: number, side: number, offset = 0): number {
  let inner = 0;
  let outer = 420;
  for (let i = 0; i < 24; i++) {
    const middle = (inner + outer) / 2;
    if (coastRoadOffset(middle * side, z) > offset) outer = middle;
    else inner = middle;
  }
  return (inner + outer) / 2 * side;
}

export function coastConnectorHeight(x: number, z: number): number {
  return 3.25 + (coastRoadHeight(x, z) - 3.25) * smoothstep(-36, -5, coastRoadOffset(x, z));
}

export const STUNT_RAMPS = [
  { x: 29, z: 202, yaw: 0.14, length: 14, width: 7, height: 2.7 },
  { x: -264, z: -58, yaw: -Math.PI / 2, length: 13, width: 6, height: 2.5 },
  { x: 262, z: 42, yaw: Math.PI * 0.42, length: 13, width: 6.5, height: 2.6 },
];

export interface CoastalOverlookDef {
  id: string;
  name: string;
  angle: number;
  offset: number;
  width: number;
  depth: number;
}

export const COASTAL_OVERLOOKS: CoastalOverlookDef[] = [
  { id: 'east-headland', name: 'Azurea East Bluff Overlook', angle: 1.40, offset: 22, width: 16, depth: 11 },
  { id: 'se-riviera', name: 'Riviera Point Terrace', angle: 0.78, offset: 23, width: 18, depth: 12 },
  { id: 'sw-sunset', name: 'Sunset Runway Bluff', angle: -1.18, offset: 22, width: 16, depth: 11 },
  { id: 'nw-harbor', name: 'Northwest Bay Overlook', angle: -2.26, offset: 21, width: 16, depth: 11 },
];

export function stuntRampHeight(x: number, z: number, feetY: number): number {
  for (const ramp of STUNT_RAMPS) {
    const sx = x - ramp.x;
    const sz = z - ramp.z;
    const sin = Math.sin(ramp.yaw);
    const cos = Math.cos(ramp.yaw);
    const forward = sx * sin + sz * cos;
    const across = sx * cos - sz * sin;
    if (Math.abs(across) > ramp.width * 0.5 || forward < 0 || forward > ramp.length) continue;
    const start = getTerrainHeight(ramp.x, ramp.z);
    const y = start + ramp.height * (forward / ramp.length) ** 1.6;
    if (feetY >= y - 1) return y;
  }
  return -Infinity;
}

function getMainIslandHeight(x: number, z: number): number {
  const radius = Math.hypot(x, z);
  if (radius > MAIN_ISLAND_BOUNDS.terrainCutoffRadius) return -6.5;

  const angle = Math.atan2(x, z);
  const roadR = coastRoadRadius(angle);
  const offset = radius - roadR;
  const beach = coastBeachWidth(angle);

  let ground = 3.2;

  // Gentle terraced resort elevation in outer coastal districts (strictly clear of avenues, connectors, coast road, runway & canal)
  if (radius > 160 && offset < -14) {
    const clearGrandAve = smoothstep(26, 44, Math.abs(x));
    const clearCross =
      smoothstep(18, 34, Math.abs(z)) *
      smoothstep(17, 32, Math.abs(z + 120)) *
      smoothstep(17, 32, Math.abs(z - 80));
    const clearRoadInner = 1 - smoothstep(-34, -15, offset);
    const radialEnvelope = smoothstep(162, 198, radius) * clearRoadInner;
    const gentleTerrace =
      (0.55 + 0.45 * Math.sin(angle * 3 - 0.5) * Math.cos(radius * 0.025)) *
      radialEnvelope *
      clearGrandAve *
      clearCross;
    ground += gentleTerrace * 0.95;
  }

  // Coastal slope & scenic headland bluffs outside the coastal ring road
  if (radius > 195) {
    ground *= 1 - smoothstep(14, beach + 4, offset);
    ground -= 6.5 * smoothstep(beach - 5, beach + 52, offset);

    // Sculpted coastal headland dunes & bluff overlooks between promenade (+16m) and upper beach (beach - 12m)
    const northClear = 1 - Math.pow(Math.max(0, -Math.cos(angle)), 6);
    const bluffBand = smoothstep(15, 24, offset) * (1 - smoothstep(beach - 20, beach - 6, offset)) * northClear;
    if (bluffBand > 0.001) {
      const headlandPeak =
        1.75 * Math.exp(-(((angle - 1.40) / 0.34) ** 2)) +
        1.95 * Math.exp(-(((angle - 0.78) / 0.36) ** 2)) +
        1.85 * Math.exp(-(((angle + 1.18) / 0.36) ** 2)) +
        1.65 * Math.exp(-(((angle + 2.26) / 0.34) ** 2)) +
        0.55 * (0.5 + 0.5 * Math.sin(angle * 5 + 0.4)) +
        0.35 * Math.cos(x * 0.045 - z * 0.038);
      ground += headlandPeak * bluffBand;
    }
  }

  const canal = x > 69 && Math.abs(z + 95) < 38 ?
    Math.exp(-(((z + 95) / 15.25) ** 4)) * smoothstep(69, 84, x) : 0;
  const runway = smoothstep(-223, -210, x) * (1 - smoothstep(-45, -34, x)) *
    smoothstep(126, 135, z) * (1 - smoothstep(175, 184, z));
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(ground, Math.min(-3.2, ground), canal), 1.8, runway);
}

export const NORTH_BAY_BRIDGE = {
  approach: NORTH_BAY_APPROACH,
  landing: -402,
  gate: -397,
  halfWidth: 16,
  railsBegin: NORTH_BAY_APPROACH - 12,
  piers: [-244, -266, -315, -348, -374],
};

export const CONSTRUCTION_ISLAND = { z: -469, radiusX: 105, radiusZ: 116 };

export function islandTwoRadius(x: number, z: number): number {
  const nx = x / CONSTRUCTION_ISLAND.radiusX;
  const nz = (z - CONSTRUCTION_ISLAND.z) / CONSTRUCTION_ISLAND.radiusZ;
  const angle = Math.atan2(nx, nz);
  const coast = 1 + Math.sin(angle * 3) * 0.067 + Math.sin(angle * 5 + 0.6) * 0.035;
  return Math.hypot(nx, nz) / coast;
}

export function getIslandTwoHeight(x: number, z: number): number {
  const radius = islandTwoRadius(x, z);
  const coast = smoothstep(0.62, 1.02, radius);
  const shelf = smoothstep(0.88, 1.24, radius);
  const detail = (Math.sin(x * 0.08 + z * 0.038) * 0.6 + Math.cos(z * 0.085) * 0.35) *
    smoothstep(0.45, 0.7, radius) * (1 - coast);
  const scenicKnolls = 1.6 * Math.exp(-(((x - 53) / 15) ** 2 + ((z + 524) / 11) ** 2)) +
    1.85 * Math.exp(-(((x + 49) / 15) ** 2 + ((z + 546) / 13) ** 2));
  return 4.6 * (1 - coast) - 6.5 * shelf + detail + scenicKnolls;
}

export const COASTAL_ATOLLS = {
  solis: { x: 430, z: 340, radius: 72, height: 7.5, phase: 0.45, lagoon: 0 },
  azurea: { x: -430, z: -290, radius: 62, height: 5.0, phase: 2.1, lagoon: 1 },
} as const;

export const SURF_VILLAGE = { minZ: -504, maxZ: -411, westX: -44, eastX: 43, boardwalkY: 4.81 };
export const SOLIS_JETTY = { x: 472, z: 339, endX: 506, y: 3.05 };
export const AZUREA_RAMPS = [
  { x: -437, z: -370, width: 12, length: 27, rise: 7.6 },
  { x: -459, z: -370, width: 12, length: 27, rise: 6.5 },
] as const;

const MARINE_RAMPS = [...AZUREA_RAMPS, BAY_RAMP, STUNT_PIER];

type CoastalAtoll = typeof COASTAL_ATOLLS[keyof typeof COASTAL_ATOLLS];

export function atollDistance(x: number, z: number, atoll: CoastalAtoll): number {
  const dx = x - atoll.x;
  const dz = z - atoll.z;
  const angle = Math.atan2(dx, dz);
  return Math.hypot(dx, dz) / (atoll.radius * (1 + 0.075 * Math.sin(angle * 3 + atoll.phase) + 0.044 * Math.cos(angle * 5)));
}

function atollHeight(x: number, z: number, atoll: CoastalAtoll): number {
  const dx = x - atoll.x;
  const dz = z - atoll.z;
  if (Math.abs(dx) > atoll.radius * 1.48 || Math.abs(dz) > atoll.radius * 1.48) return -6.5;
  const distance = atollDistance(x, z, atoll);
  const beach = 2.8 * (1 - smoothstep(0.52, 1.07, distance)) - 6.5 * smoothstep(0.84, 1.31, distance);
  const summit = atoll.height * (1 - smoothstep(0.02, 0.61, distance));
  const lagoon = 6.7 * atoll.lagoon * (1 - smoothstep(0.17, 0.55, Math.hypot(dx - 21, dz + 10) / atoll.radius));
  return beach + summit - lagoon;
}

export function marineRampHeight(x: number, z: number): number | undefined {
  for (const ramp of MARINE_RAMPS) {
    if (Math.abs(x-ramp.x)>ramp.width/2) continue;
    const progress = (z - ramp.z) / ramp.length;
    // Submerge the first metres of the marina slipways, meeting the
    // curved deck with a horizontal tangent. Island car ramps stay flat.
    if ((ramp===BAY_RAMP || ramp===STUNT_PIER) && z>=ramp.z-MARINA_RUN_IN && progress<0) {
      const t=Math.min(1,(z-ramp.z+MARINA_RUN_IN)/7);
      return .24-.95*(1-t)*(1-t);
    }
    if (progress >= 0 && progress <= 1) {
      return 0.24 + ramp.rise * progress ** 2.4;
    }
  }
}

// Sample the deck along the ski, even at rest or travelling in reverse.
export function skiDeckPitch(x:number,z:number,yaw:number) {
  const mid=marineRampHeight(x,z);
  if(mid===undefined)return 0;
  const dx=Math.sin(yaw), dz=Math.cos(yaw);
  const bow=marineRampHeight(x+dx,z+dz), stern=marineRampHeight(x-dx,z-dz);
  return -Math.atan(((bow??mid)-(stern??mid))/(bow!==undefined && stern!==undefined ? 2 : 1));
}

export function getTerrainHeight(x: number, z: number): number {
  const main = getMainIslandHeight(x, z);
  const islandTwo = z < -325 ? getIslandTwoHeight(x, z) : -6.5;
  return Math.max(main, islandTwo, atollHeight(x, z, COASTAL_ATOLLS.solis), atollHeight(x, z, COASTAL_ATOLLS.azurea));
}

export function getBridgeHeight(z: number): number {
  const distance = NORTH_BAY_BRIDGE.approach - z;
  if (distance <= 0) return 3.25;
  if (z > -352) return 3.25 + 6.15 * smoothstep(12, 68, distance);
  const grade = getIslandTwoHeight(0, z) + 0.06;
  return THREE.MathUtils.lerp(9.4, grade, smoothstep(352, -NORTH_BAY_BRIDGE.landing, -z));
}

const travelSurfaces = new Set<(x: number, z: number, feetY: number) => number>();
export function registerTravelSurface(sample: (x: number, z: number, feetY: number) => number) {
  travelSurfaces.add(sample);
  return () => travelSurfaces.delete(sample);
}

export const avenueBlocks: [number, number][] = [
  [-205,-134.2], [-105.8,-15.2], [15.2,65.8], [94.2,185],
];

export function getTravelHeight(x: number, z: number, feetY = Infinity): number {
  let surface = getTerrainHeight(x, z);
  const lateral = Math.abs(x);
  if (lateral >= 16.05 && lateral <= 26.3) {
    for (const [start,end] of avenueBlocks) {
      if (z < start || z > end) continue;
      const paving = lateral <= 21.55;
      if (!paving && (z < -173 || z > 170)) break;
      surface = Math.max(surface, getTerrainHeight(paving ? 0 : 22, (start+end)/2) + (paving ? .18 : .158));
      break;
    }
  }
  if (onMarinaDock(x, z)) surface = Math.max(surface, DOCK_Y);
  const { minZ, maxZ, westX, eastX, boardwalkY } = SURF_VILLAGE;
  if (z >= minZ && z <= maxZ && feetY >= boardwalkY - 0.55 &&
      (Math.abs(x - westX) <= 4.1 || Math.abs(x - eastX) <= 4.1 ||
       (z >= -491 && z <= -466 && x >= 47 && x <= 73))) surface = Math.max(surface, boardwalkY);
  const jetty = SOLIS_JETTY;
  if (x >= jetty.x && x <= jetty.endX && Math.abs(z - jetty.z) <= 2.6 && feetY >= jetty.y - 1.1) {
    surface = Math.max(surface, jetty.y);
  }
  const marineRamp = marineRampHeight(x, z);
  if (marineRamp !== undefined && feetY >= marineRamp - 0.65) surface = Math.max(surface, marineRamp);
  const ramp = stuntRampHeight(x, z, feetY);
  if (ramp > surface) surface = ramp;
  if (z <= NORTH_BAY_BRIDGE.approach && z >= NORTH_BAY_BRIDGE.landing &&
      Math.abs(x) <= NORTH_BAY_BRIDGE.halfWidth) {
    const deck = getBridgeHeight(z);
    if (feetY >= deck - 1.35) surface = Math.max(surface, deck);
  }
  if (isOnOceanAmusementPier(x, z)) {
    const pierTransition = z > -535 ? smoothstep(-515, -535, z) : 1;
    const pierDeck = THREE.MathUtils.lerp(Math.max(surface, 3.35), OCEAN_AMUSEMENT_PIER.deckY, pierTransition);
    if (feetY >= pierDeck - 1.35) surface = Math.max(surface, pierDeck);
  }
  const offset = coastRoadOffset(x, z);
  if (Math.abs(offset) <= COAST_ROAD_HALF_WIDTH + 0.85) {
    const deck = coastRoadHeight(x, z);
    if (feetY >= deck - 1.1) surface = Math.max(surface, deck);
  }
  for (const road of COAST_CONNECTORS) {
    if (Math.abs(z - road.z) <= road.halfWidth && Math.abs(x) >= road.cityEnd - 0.5 && offset < 0) {
      const deck = coastConnectorHeight(x, z);
      if (feetY >= deck - 1.1) surface = Math.max(surface, deck);
    }
  }
  for (const sample of travelSurfaces) surface = Math.max(surface, sample(x, z, feetY));
  return surface;
}

export function isConstructionClosed(x: number, z: number): boolean {
  if (z >= -350) return false;
  if (Math.abs(x) < NORTH_BAY_BRIDGE.halfWidth + 2 && z >= NORTH_BAY_BRIDGE.gate) return false;
  if (isOnOceanAmusementPier(x, z) || atollDistance(x, z, COASTAL_ATOLLS.azurea) < 1.08 || marineRampHeight(x, z) !== undefined) return false;
  return islandTwoRadius(x, z) > 1.05;
}

export function isWaterAt(x: number, z: number, tideOffset = 0): boolean {
  return getTerrainHeight(x, z) < tideOffset;
}

// Match VegasStripDetails' road overlays without offsetting vehicle suspension
// or stacking a road offset on top of a raised walkway.
export function pedestrianSurface(x:number,z:number,feetY=Infinity){
  const deck=getTravelHeight(x,z,feetY);
  const lateral=Math.abs(x);
  if(lateral>21.72 || z< -170 || z>170)return deck;
  const centre=z< -60 ? -120 : z<40 ? 0 : 80;
  const distance=Math.abs(z-centre);
  if(lateral<=16)return Math.max(deck,getTerrainHeight(0,0)+(distance<=12?.086:.068));
  const half=centre===0 ? 11 : 10;
  if(distance>half+4.2)return deck;
  return Math.max(deck,getTerrainHeight(0,centre)+(distance<half?.09:.18));
}
