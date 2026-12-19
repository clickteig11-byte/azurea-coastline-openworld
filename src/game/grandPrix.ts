import * as THREE from 'three';
import { coastRoadRadius, getTravelHeight } from './worldMath';

export const GRAND_PRIX_START = [-7, 143] as const;

const racingLine: [number, number][] = [
  [...GRAND_PRIX_START], [-7, 117], [-7, 98], [-3, 88], [10, 81],
  [33, 80], [105, 80], [164, 80], [192, 80], [206, 80], [215, 75],
];
for (let angle = 1.27; angle < 6.17; angle += 0.065) {
  const radius = coastRoadRadius(angle) - 2.15;
  racingLine.push([Math.sin(angle) * radius, Math.cos(angle) * radius]);
}
racingLine.push([-24, 226], [-14, 222], [-8, 212], [-7, 192], [-7, 168]);

const circuit = new THREE.CatmullRomCurve3(
  racingLine.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal',
);
circuit.arcLengthDivisions = 1800;
export const GRAND_PRIX_LENGTH = circuit.getLength();

const tangent = new THREE.Vector3();
export function sampleGrandPrix(distance: number, target: THREE.Vector3, lateral = 0) {
  const phase = THREE.MathUtils.euclideanModulo(distance, GRAND_PRIX_LENGTH) / GRAND_PRIX_LENGTH;
  circuit.getPointAt(phase, target);
  circuit.getTangentAt(phase, tangent);
  target.x += tangent.z * lateral;
  target.z -= tangent.x * lateral;
  target.y = getTravelHeight(target.x, target.z) + 0.085;
  return Math.atan2(tangent.x, tangent.z);
}

export const grandPrixGates = [
  ['Harbor Boulevard', 0.09], ['East Coast', 0.198], ['Canal Viaduct', 0.294],
  ['North Bay', 0.385], ['Northwest Bluffs', 0.465], ['West Coast', 0.577],
  ['Airfield Sweep', 0.71], ['South Promenade', 0.84], ['Start / Finish', 0],
].map(([name, fraction], index) => {
  const point = new THREE.Vector3();
  const yaw = sampleGrandPrix(GRAND_PRIX_LENGTH * Number(fraction), point);
  return { id: 'gp-' + (index + 1), name: String(name), position: point.toArray(), yaw, distance: GRAND_PRIX_LENGTH * Number(fraction) };
});

export function crossesRaceGate(
  gate: Pick<(typeof grandPrixGates)[number], 'position' | 'yaw'>, from: THREE.Vector3, to: THREE.Vector3,
) {
  const [x, y, z] = gate.position;
  const dx = Math.sin(gate.yaw);
  const dz = Math.cos(gate.yaw);
  const before = (from.x - x) * dx + (from.z - z) * dz;
  const after = (to.x - x) * dx + (to.z - z) * dz;
  if (before >= 0 || after < 0 || Math.abs(to.y - y) > 3.2) return false;
  const along = -before / (after - before);
  const crossX = THREE.MathUtils.lerp(from.x, to.x, along);
  const crossZ = THREE.MathUtils.lerp(from.z, to.z, along);
  return Math.abs((crossX - x) * dz - (crossZ - z) * dx) <= 11;
}

export const raceRivals = [
  { file: 'gt3_car', color: '#e8682c', pace: 38, grid: -9, lane: -2.5 },
  { file: 'wedge_coupe', color: '#4a9be0', pace: 37, grid: 0, lane: 4.25 },
  { file: 'muscle_car', color: '#dfc467', pace: 35, grid: -9, lane: 4.1 },
];

export function previewRaceDistance(seconds: number, index: number) {
  return seconds * 29 - 13 * index + Math.sin(seconds * 0.68 + index) * 2.4;
}

const raceSamples = circuit.getSpacedPoints(512);

export function nearestRaceProgress(position: THREE.Vector3, lap: number, checkpoint: number) {
  const previous = grandPrixGates[checkpoint - 1]?.distance ?? 0;
  const next = grandPrixGates[checkpoint]?.distance || GRAND_PRIX_LENGTH;
  const step = GRAND_PRIX_LENGTH / 512;
  let closest = Infinity;
  let along = previous;
  const maxIndex = Math.min(raceSamples.length - 1, Math.ceil(next / step));
  for (let i = Math.floor(previous / step); i <= maxIndex; i++) {
    const point = raceSamples[i];
    const distance = (point.x - position.x) ** 2 + (point.z - position.z) ** 2;
    if (distance < closest) {
      closest = distance;
      along = i * step;
    }
  }
  return GRAND_PRIX_LENGTH * lap + along;
}

// Follow the car ahead instead of repeatedly swapping lanes at the threshold.
// Project a rotated player's footprint onto the rival's heading at corners.
export function rivalClearance(point: THREE.Vector3, heading: number, player: THREE.Vector3, yaw: number) {
  if (Math.abs(player.y-point.y)>1.18) return Infinity;
  const x=player.x-point.x, z=player.z-point.z;
  const fx=Math.sin(heading), fz=Math.cos(heading);
  const ahead=x*fx+z*fz;
  if (ahead<=0 || ahead>45) return Infinity;
  const sin=Math.abs(Math.sin(yaw-heading)), cos=Math.abs(Math.cos(yaw-heading));
  if (Math.abs(x*fz-z*fx)>1.24+1.1*cos+2.45*sin) return Infinity;
  return Math.max(0,ahead-2.65-2.45*cos-1.1*sin);
}

export function racePace(speed:number, target:number, gap:number, dt:number) {
  if (dt<=0) return speed;
  const limit=Math.min(target,Math.sqrt(36*Math.max(0,gap)));
  return Math.min(Math.max(0,gap)/dt, speed+THREE.MathUtils.clamp(limit-speed,-24*dt,9.5*dt));
}

export function startSignal(countdown:number, elapsed:number, index:number) {
  if (countdown>0) return countdown<=3-index ? 'red' : 'off';
  return elapsed<2.5 ? 'green' : 'off';
}

export function gridState({grid,lane}:typeof raceRivals[number]) {
  return {distance:grid, speed:0, lane, destination:lane, from:lane, changedAt:grid, steer:0};
}
type Rival = ReturnType<typeof gridState>;
const currentPoint = new THREE.Vector3();
const futurePoint = new THREE.Vector3();
const shiftLength = 18;

function clearLane(rival:Rival, cars:Rival[], destination:number) {
  for (const other of cars) {
    if (other===rival) continue;
    const forward=THREE.MathUtils.euclideanModulo(other.distance-rival.distance,GRAND_PRIX_LENGTH);
    const separation=Math.min(forward,GRAND_PRIX_LENGTH-forward);
    if (separation>14+Math.abs(other.speed-rival.speed)*1.5) continue;
    // Reserve the entire corridor, including the other driver's intended lane.
    const left=Math.min(rival.lane,destination)-Math.max(other.lane,other.destination);
    const right=Math.min(other.lane,other.destination)-Math.max(rival.lane,destination);
    if (Math.max(left,right)<2.75) return false;
  }
  return true;
}

export function advanceRival(cars:Rival[], index:number, seconds:number, dt:number,
  player:THREE.Vector3|null, playerYaw:number, playerSpeed:number) {
  const car=cars[index], spec=raceRivals[index];
  const heading=sampleGrandPrix(car.distance,currentPoint,car.lane);
  const approaching=sampleGrandPrix(car.distance+26,futurePoint,car.lane);
  const curve=Math.acos(THREE.MathUtils.clamp(Math.cos(approaching-heading),-1,1));
  const target=spec.pace/(1+curve*1.85)+Math.sin(seconds*.67+index)*1.3;
  let gap=player ? rivalClearance(currentPoint,heading,player,playerYaw) : Infinity;

  if (car.lane===car.destination) {
    const offset=player ? (player.x-currentPoint.x)*Math.cos(heading)-(player.z-currentPoint.z)*Math.sin(heading) : 0;
    const ahead=player ? (player.x-currentPoint.x)*Math.sin(heading)+(player.z-currentPoint.z)*Math.cos(heading) : Infinity;
    let destination=car.lane;
    if (car.lane!==spec.lane) {
      // A player accelerating back alongside owns the lane until the merge is clear.
      const closing=playerSpeed*Math.cos(playerYaw-heading)-car.speed;
      const horizon=shiftLength/Math.max(5,car.speed);
      const projected=ahead+closing*horizon;
      if (!player || (ahead < -10 && projected < -8) || (ahead > 45 && projected > 8)) destination=spec.lane;
    } else if (gap>=15 && gap<=31 && curve<.065 && playerSpeed>=0 && playerSpeed<12 &&
        Math.cos(playerYaw-heading)>.96 && car.speed>playerSpeed+2) {
      const side=spec.lane<0 ? 1 : -1;
      const candidate=car.lane+offset+side*3.35;
      if (candidate>=-3 && candidate<=4.25 && Math.abs(candidate-car.lane)<=4.5) destination=candidate;
    }
    if (destination!==car.lane && clearLane(car,cars,destination)) {
      car.from=car.lane;
      car.destination=destination;
      car.changedAt=car.distance;
    }
  }

  for (const other of cars) {
    if (other===car || Math.abs(other.lane-car.lane)>=2.6) continue;
    const lead=THREE.MathUtils.euclideanModulo(other.distance-car.distance,GRAND_PRIX_LENGTH);
    gap=Math.min(gap,Math.max(0,lead-5.8));
  }
  car.speed=racePace(car.speed,target,gap,dt);
  car.distance+=car.speed*dt;
  // Use distance rather than time so a stopped car never slides sideways.
  const t=THREE.MathUtils.clamp((car.distance-car.changedAt)/shiftLength,0,1);
  car.lane=t===1 ? car.destination : THREE.MathUtils.lerp(car.from,car.destination,t*t*(3-2*t));
  car.steer=Math.atan((car.destination-car.from)*6*t*(1-t)/shiftLength);
}

// Sample headings on either side of each marker, then propagate corner speeds
// backwards using v² = u² + 2as. Leave headroom below full braking (44 m/s²).
export function buildCornerGuides() {
  const count = Math.ceil(GRAND_PRIX_LENGTH / 5);
  const spacing = GRAND_PRIX_LENGTH / count;
  const points = Array.from({ length: count }, (_, i) => {
    const position = new THREE.Vector3();
    const yaw = sampleGrandPrix(i * spacing, position);
    return { position, yaw, speed: 60 };
  });
  const at = (i: number) => points[(i + count) % count];
  for (let i = 0; i < count; i++) {
    const angle = Math.acos(THREE.MathUtils.clamp(Math.cos(at(i+2).yaw - at(i-2).yaw), -1, 1));
    const radius = 4 * spacing / Math.max(.001, angle);
    points[i].speed = THREE.MathUtils.clamp(Math.sqrt(19 * radius), 14, 60);
  }
  const limits = points.map(({speed}) => speed);
  return points.filter((point, i) => {
    let sharp = false;
    for (let offset = -4; offset <= 11; offset++) {
      const limit = limits[(i + offset + count) % count];
      if (limit < 32) sharp = true;
      if (offset > 0) point.speed = Math.min(point.speed, Math.sqrt(limit ** 2 + 52 * spacing * offset));
    }
    return sharp;
  });
}

export function cornerWarning(speed: number, limit: number) {
  return speed >= limit ? 2 : speed >= limit * .77 ? 1 : 0;
}
