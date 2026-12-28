// Times in seconds, distances in metres. The same clock controls the lamp heads,
// vehicle stopping distances and the pedestrian walk interval.
export const SIGNALS = [-120, -60, 0, 80];
export const trafficClock = { seconds: 0 };
const cycle = 44;
export const signalTime = (z: number, t: number) => ((t + z / 14 + cycle) % cycle + cycle) % cycle;
export const signalAspect = (z: number, t: number) => {
  const phase = signalTime(z, t);
  return phase < 22 ? 'green' : phase < 25 ? 'amber' : 'red';
};
export function canCross(z: number, time: number) {
  const phase = signalTime(z, time);
  return phase >= 27 && phase <= 28.5;
}
// The final seconds of red are for finishing a crossing, not starting one.
export function crossingCue(z:number,time:number){
  const phase=signalTime(z,time);
  const state=canCross(z,time)?'WALK':phase>28.5?'CLEAR':'WAIT';
  const seconds=Math.ceil((state==='WAIT'?27:cycle)-phase);
  return {state,seconds};
}

// Check traffic just before release, then look toward the far curb.
export function crossingLook(z:number,time:number,dir:number){
  const phase=signalTime(z,time);
  if(phase<24 || phase>=27)return 0;
  return dir*.95*Math.sin((phase-24)*Math.PI*2/3);
}

export function crossingPace(distance:number,speed:number){
  // Brake over the last metre without easing asymptotically toward the curb.
  return Math.min(speed,Math.sqrt(2*3.6*Math.max(0,distance)));
}

export function stopDistance(z: number, forwardZ: number, speed: number, t: number) {
  if (Math.abs(forwardZ) < 0.99) return Infinity;
  let nearest = Infinity;
  for (const junction of SIGNALS) {
    const distance = (junction - z) * forwardZ - 15.5;
    if (distance < -0.01 || distance >= nearest) continue;
    const light = signalAspect(junction, t);
    if (light === 'red' || (light === 'amber' && distance > speed * speed / 10)) {
      nearest = Math.max(0, distance);
    }
  }
  return nearest;
}
export function driveStep(speed: number, cruise: number, gap: number, dt: number) {
  const limit = Math.min(cruise, Math.sqrt(8 * Math.max(0, gap)));
  // Integrate constant acceleration, clipping to the actual remaining clear road.
  const next = speed + Math.max(-8 * dt, Math.min(3.6 * dt, limit - speed));
  return Math.min(next, Math.max(0, gap) / Math.max(dt, 1e-6));
}

export const stops = [
  { name:'Volt Nightclub', side:1, z:-77 },
  { name:'Nova Piano Bar', side:-1, z:-54 },
  { name:'Tides Rentals', side:1, z:149 },
  { name:'Palma Boutique', side:-1, z:26 },
  { name:'Lola Gelato', side:1, z:55 },
  { name: 'Burj Plaza', side: 1, z: -148 },
  { name: 'Big Ben', side: -1, z: -88 },
  { name: 'Empire State', side: -1, z: -28 },
  { name: 'Tokyo Tower', side: 1, z: -28 },
  { name: 'Eiffel Walk', side: 1, z: 21 },
  { name: 'Opera Quay', side: 1, z: 108 },
];
export type Stop = typeof stops[number];
export const cabRadius = 14;
const north = -185, south = 175;
const half = south - north + Math.PI * cabRadius;
export const loopLength = half * 2;
export const cabStation = ({side, z}: Stop) => side > 0 ? south - z : half + z - north;
export const ahead = (from: number, to: number) => ((to - from) % loopLength + loopLength) % loopLength;
export function cabPose(s: number) {
  const distance = ahead(0, s);
  const northbound = distance < half;
  const leg = distance % half;
  const side = northbound ? 1 : -1;
  const arc = Math.max(0, (leg - south + north) / cabRadius);
  return {
    x: side * cabRadius * Math.cos(arc),
    z: (northbound ? south : north) - side * (Math.min(south - north, leg) + cabRadius * Math.sin(arc)),
    yaw: (northbound ? Math.PI : 0) + arc,
  };
}

export type TripState = 'idle' | 'dispatch' | 'waiting' | 'riding' | 'arrived';
export const cab = {
  state: 'idle' as TripState,
  station: 0, remaining: 0, speed: 0, dwell: 0, door: 0,
  pickup: stops[0], destination: stops[0],
  x: 0, z: 0, yaw: 0,
};
export function pickupNear(x: number, z: number): Stop {
  // Never stop in the crosswalk or intersections.
  let curb = Math.max(-155, Math.min(154, z));
  for (const junction of [-120, -60, 0, 40, 80, 130]) {
    if (Math.abs(curb - junction) < 17) curb = junction + (curb < junction ? -17 : 17);
  }
  return { name: 'Grand Central', side: x < 0 ? -1 : 1, z: curb };
}
export function dispatchCab(pickup: Stop, destination: Stop) {
  const remaining = Math.min(26, (pickup.side === 1 ? south - pickup.z : pickup.z - north) - 1);
  const station = cabStation(pickup) - remaining;
  Object.assign(cab, {state: 'dispatch', destination, pickup, station, remaining,
    speed: 7, door: 0, dwell: 0, ...cabPose(station)});
}
export function boardCab() {
  if (cab.state !== 'waiting') return;
  cab.state = 'riding';
  cab.remaining = ahead(cab.station, cabStation(cab.destination));
  cab.dwell = 1;
}
export function stepCab(dt: number, time: number, obstacleGap = Infinity) {
  const opening = cab.state === 'waiting' || cab.state === 'arrived';
  cab.door = Math.min(1, Math.max(0, cab.door + dt * (opening ? 1.35 : -1.35)));
  cab.dwell = Math.max(0, cab.dwell - dt);
  if (cab.state === 'arrived' && !cab.dwell) cab.state = 'idle';
  if (cab.dwell || (cab.state !== 'riding' && cab.state !== 'dispatch')) return;
  const forwardZ = Math.cos(cab.yaw);
  const gap = Math.min(obstacleGap, cab.remaining, stopDistance(cab.z, forwardZ, cab.speed, time));
  const cruise = cab.state === 'dispatch' ? 9 : Math.abs(forwardZ) < 0.999 ? 8 : 15.5;
  cab.speed = driveStep(cab.speed, cruise, gap, dt);
  cab.station += cab.speed * dt;
  cab.remaining -= cab.speed * dt;
  Object.assign(cab, cabPose(cab.station));
  if (cab.remaining < 0.001) {
    cab.speed = 0;
    cab.remaining = 0;
    if (cab.state === 'dispatch') cab.state = 'waiting';
    else { cab.state = 'arrived'; cab.dwell = 4; }
  }
}
