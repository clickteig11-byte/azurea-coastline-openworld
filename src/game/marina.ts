// One shared plan for render geometry, collision surfaces and the race.
export const JET_SKI = 6;
export const BERTH = { x: 114.4, z: 326 };
export const DOCK_Y = 1.3;
export const DOCKS = [
  { x: 110, z: 305, width: 5.6, depth: 54 },
  { x: 94.7, z: 311, width: 25, depth: 5 },
  { x: 96, z: 321.75, width: 4, depth: 16.5 },
  { x: 84, z: 320, width: 2.5, depth: 13 },
  { x: 116.3, z: 314, width: 7, depth: 10 },
] as const;
export const KIOSK = { x: 115.75, z: 314.7, width: 4.8, depth: 4.6 };
export const MARINA_RUN_IN = 20;
export const BAY_RAMP = { x: BERTH.x, z: 363, width: 12, length: 27, rise: 4.3 };
// Separate stunt lane west of the timed course.
export const STUNT_PIER = { x: 72, z: 366, width: 11, length: 27, rise: 6.25 };
export const BUOYS = [
  [114.4, 350], [114.4, 424], [160, 465], [237, 461],
  [298, 416], [281, 358], [224, 336], [177, 370], [120, 372], [114.4, 343],
] as const;

export function onMarinaDock(x: number, z: number, clearance = 0) {
  return z >= 278 - clearance && z <= 332 + clearance && x >= 82 - clearance && x <= 120 + clearance &&
    DOCKS.some(d => Math.abs(x - d.x) <= d.width / 2 + clearance && Math.abs(z - d.z) <= d.depth / 2 + clearance);
}

// Half beam and half length in model order. Use the waterline rather than
// the mast or rigging for sailing vessels.
export const hullSizes = [
  [1.83,5.31], [2.65,10.3], [1.9,6.3], [1.85,5.59], [1.82,4.94],
  [2.65,3.12], [.61,1.75], [1.36,3.51], [2,4.78],
] as const;

export const RAIL_WIDTH=.46;
export const RAIL_START=-17;
type Barrier = {x:number; z:number; width:number; depth:number; ramp?:typeof BAY_RAMP; lip?:boolean};

// Reuse the dock sweep for the two side rails and the seaward end cap.
// Keep the submerged approach open and allow a launch across the cap.
const barriers:readonly Barrier[]=[...DOCKS,...[BAY_RAMP,STUNT_PIER].flatMap(ramp=>{
  const rails:Barrier[]=[-1,1].map(side=>({
    x:ramp.x+side*(ramp.width-RAIL_WIDTH)/2,
    z:ramp.z+(ramp.length+RAIL_START)/2,
    width:RAIL_WIDTH,depth:ramp.length-RAIL_START,ramp,
  }));
  rails.push({x:ramp.x,z:ramp.z+ramp.length-.1,width:ramp.width,depth:.2,ramp,lip:true});
  return rails;
})];

function blocksHull(b:Barrier,z:number,y:number){
  const r=b.ramp;
  if(!r)return true;
  if(b.lip)return z>=r.z+r.length && y<r.rise+.24;
  const progress=Math.max(0,Math.min(1,(z-r.z)/r.length));
  return y<.24+r.rise*progress**2.4+1.25;
}

// Static separating-axis check for turns in tight slips. A larger vessel
// selected over a dock must still be able to steer back out.
export function overlapsDock(x:number,z:number,slot:number,yaw:number,y=Infinity) {
  if(x<55 || x>132 || z<267 || z>405) return false;
  const [beam,length]=hullSizes[slot] ?? [.78,.78];
  const s=Math.sin(yaw), c=Math.cos(yaw), ac=Math.abs(c), as=Math.abs(s);
  for(const dock of barriers) {
    if(!blocksHull(dock,z,y))continue;
    const dx=x-dock.x, dz=z-dock.z, w=dock.width/2, d=dock.depth/2;
    if(Math.abs(dx)<w+beam*ac+length*as && Math.abs(dz)<d+beam*as+length*ac &&
       Math.abs(dx*c-dz*s)<beam+w*ac+d*as && Math.abs(dx*s+dz*c)<length+w*as+d*ac) return true;
  }
  return false;
}

// Sweep a rotated hull against each dock along the two dock axes and the
// two hull axes. Stop at the first contact, even across a whole narrow pier.
export function dockContact(px:number,pz:number,x:number,z:number,slot=-1,yaw=0,y=Infinity) {
  if (Math.min(px,x)>132 || Math.max(px,x)<55 || Math.min(pz,z)>405 || Math.max(pz,z)<267) return;
  const [beam,length] = hullSizes[slot] ?? [.78,.78];
  const dx=x-px, dz=z-pz, distance=Math.hypot(dx,dz);
  if(distance<1e-8) return;
  const s=Math.sin(yaw), c=Math.cos(yaw), ac=Math.abs(c), as=Math.abs(s);
  let first=Infinity, nx=0, nz=0, pier: Barrier | undefined;
  for(const dock of barriers) {
    if(!blocksHull(dock,pz,y))continue;
    const w=dock.width/2, d=dock.depth/2;
    const rx=px-dock.x, rz=pz-dock.z;
    let enter=-Infinity, exit=1, ax=0, az=0;
    for(let i=0;i<4;i++) {
      const u=i===0?1:i===1?0:i===2?c:s;
      const v=i===0?0:i===1?1:i===2?-s:c;
      const extent=i===0?w+beam*ac+length*as:i===1?d+beam*as+length*ac:
        i===2?beam+w*ac+d*as:length+w*as+d*ac;
      const start=rx*u+rz*v, speed=dx*u+dz*v;
      if(Math.abs(speed)<1e-9) {
        if(Math.abs(start)>extent) { exit=-Infinity; break; }
        continue;
      }
      const a=(-extent-start)/speed, b=(extent-start)/speed;
      if(Math.min(a,b)>enter) {
        enter=Math.min(a,b);
        ax=u; az=v;
      }
      exit=Math.min(exit,Math.max(a,b));
      if(enter>exit) break;
    }
    // Allow escape if the player changed to a larger vessel at the berth.
    if(enter>=-1e-8 && enter<=exit && enter<first) {
      first=enter; nx=ax; nz=az; pier=dock;
    }
  }
  if(!pier) return;
  const projection=dx*nx+dz*nz;
  const normal=Math.abs(projection)/distance;
  // Keep the free approach and project only the remaining travel along
  // the fender. Removing the entire normal step made clearance depend on FPS.
  const clearance=Math.min(.015,Math.abs(projection)*first);
  const blocked=projection*(1-first)+Math.sign(projection)*clearance;
  const sx=x-nx*blocked, sz=z-nz*blocked;
  const slide=normal<.72 && !overlapsDock(sx,sz,slot,yaw,y);
  const t=Math.max(0,first-.015/distance);
  const hitX=px+dx*t, hitZ=pz+dz*t;
  // The bow or stern corner reaches a long pier before the hull centre.
  const sign=Math.sign(projection);
  const end=Math.abs(nx*s+nz*c)<1e-6?0:Math.sign((nx*s+nz*c)*sign)*length;
  const edge=Math.abs(nx*c-nz*s)<1e-6?0:Math.sign((nx*c-nz*s)*sign)*beam;
  const contactX=px+dx*first+s*end+c*edge, contactZ=pz+dz*first+c*end-s*edge;
  return {normal,slide,x:slide?sx:hitX,z:slide?sz:hitZ,
    contactX:pier.x+Math.max(-pier.width/2,Math.min(pier.width/2,contactX-pier.x)),
    contactZ:pier.z+Math.max(-pier.depth/2,Math.min(pier.depth/2,contactZ-pier.z))};
}

// Gentle contact settles instead of repeatedly reversing under throttle.
export function fenderSpeed(speed:number,slide:boolean,dt:number){
  if(slide)return speed*Math.exp(-5*dt);
  return Math.abs(speed)<4 ? 0 : -.24*speed;
}

// Give the loader a three-second lead at 20 m/s without extending rig updates.
export function rentalDetail(distanceSquared:number, performanceMode:boolean, close:boolean) {
  const radius=performanceMode ? 48 : 72;
  if(distanceSquared<(radius+(close?10:0))**2) return 'show';
  return distanceSquared<(radius+60)**2 ? 'preload' : 'far';
}

export function nearRental(x: number, z: number) {
  const front=KIOSK.z+KIOSK.depth/2;
  const atWindow=Math.abs(x-KIOSK.x)<=KIOSK.width/2+.35 && z>=front && z<=front+2;
  return atWindow || Math.hypot(x - 112, z - 323) < 6.5;
}

export function gateVector(x: number, z: number, yaw: number, index: number) {
  const [gx, gz] = BUOYS[index];
  const dx = gx - x, dz = gz - z;
  const offset = Math.atan2(dx, dz) - yaw;
  const bearing = (Math.round(offset * 4 / Math.PI) % 8 + 8) % 8;
  return { distance: Math.hypot(dx, dz), arrow: ['↑','↖','←','↙','↓','↘','→','↗'][bearing] };
}

export const GATE_HALF_WIDTH = 12.5;
export const course = BUOYS.map(([x,z],i) => {
  const [px,pz] = BUOYS[i-1] ?? [BERTH.x, BERTH.z];
  const length = Math.hypot(x-px,z-pz);
  return { x, z, nx:(x-px)/length, nz:(z-pz)/length, yaw:Math.atan2(x-px,z-pz) };
});

// Intersect the swept path with the actual line between the poles. Use the
// sub-frame intersection time so a long frame never grants an early split.
export function crossing(i:number, px:number,pz:number,x:number,z:number) {
  const g = course[i];
  const before = (px-g.x)*g.nx + (pz-g.z)*g.nz;
  const after = (x-g.x)*g.nx + (z-g.z)*g.nz;
  if (before >= 0 || after < 0) return;
  const t = -before/(after-before);
  const side = (px-g.x+(x-px)*t)*g.nz - (pz-g.z+(z-pz)*t)*g.nx;
  if (Math.abs(side) <= GATE_HALF_WIDTH) return t;
}

export const PRECISION_RADIUS = 4;
export function exitDirection(index: number) {
  const g = course[index], next = course[index+1];
  if (!next) return 'FINISH';
  const turn = Math.atan2(g.nz*next.nx-g.nx*next.nz, g.nx*next.nx+g.nz*next.nz);
  return Math.abs(turn) < .32 ? 'STRAIGHT' : turn > 0 ? 'LEFT' : 'RIGHT';
}

export type SprintPose = { x:number; z:number; yaw:number; lift:number; speed?:number; climb?:number; turnRate?:number };
type Sample = SprintPose & { time:number };

// The replay shares the race clock. Compact long attempts in place to keep
// storage bounded even if the rider stops between checkpoints.
class SprintTrack {
  samples: Sample[] = [];
  interval = .1;
  // Only the finite course crossings are pinned. Keep storage format unchanged.
  private crossings = new Set<Sample>();

  record(time:number, x:number, z:number, yaw:number, lift:number, gate=false) {
    const points = this.samples;
    const last = points[points.length-1];
    if (last && !gate && time-last.time < this.interval-1e-6) return;
    if (last && time === last.time) { this.crossings.delete(last); points.pop(); }
    if (points.length >= 1800) {
      let kept = 0;
      for (let i=0; i<points.length; i++) {
        if (i%2 === 0 || this.crossings.has(points[i])) points[kept++] = points[i];
      }
      points.length = kept;
      this.interval *= 2;
    }
    const sample = {time,x,z,yaw,lift};
    if (gate) this.crossings.add(sample);
    points.push(sample);
  }

  read(time:number, out:SprintPose) {
    const points = this.samples;
    let lo = 0, hi = points.length-1;
    if (hi < 1 || time < 0 || time > points[hi].time) return false;
    while (hi-lo > 1) {
      const mid = (lo+hi) >> 1;
      if (points[mid].time > time) hi = mid;
      else lo = mid;
    }
    const a = points[lo], b = points[hi];
    const u = (time-a.time)/(b.time-a.time);
    out.x = a.x+(b.x-a.x)*u;
    out.z = a.z+(b.z-a.z)*u;
    out.lift = a.lift+(b.lift-a.lift)*u;
    const turn = b.yaw-a.yaw;
    const delta = Math.atan2(Math.sin(turn),Math.cos(turn));
    out.yaw = a.yaw+delta*u;
    const duration = Math.max(.001,b.time-a.time);
    out.speed = Math.hypot(b.x-a.x,b.z-a.z)/duration;
    out.climb = (b.lift-a.lift)/duration;
    out.turnRate = delta/duration;
    return true;
  }
}

const REPLAY_KEY = 'azurea-bay-sprint-v1';

export class BaySprint {
  private storage?: Pick<Storage,'getItem'|'setItem'>;

  constructor(storage?: Pick<Storage,'getItem'|'setItem'>) {
    this.storage = storage;
    try {
      const raw = storage?.getItem(REPLAY_KEY);
      if (!raw || raw.length > 400000) return;
      const { splits, samples } = JSON.parse(raw);
      if (!Array.isArray(splits) || splits.length !== course.length || splits[0] !== 0 ||
          !Array.isArray(samples) || samples.length < 2 || samples.length > 1800 ||
          samples[0]?.time !== 0 || samples[samples.length-1]?.time !== splits[splits.length-1]) return;
      if (splits.some((time,i) => !Number.isFinite(time) || (i && time <= splits[i-1]))) return;
      for (let i=0; i<samples.length; i++) {
        const {time,x,z,yaw,lift} = samples[i];
        if (![time,x,z,yaw,lift].every(Number.isFinite) || (i && time <= samples[i-1].time) ||
            Math.abs(x)>3000 || Math.abs(z)>3000 || Math.abs(lift)>500) return;
      }
      this.bestSplits = splits;
      this.best = splits[splits.length-1];
      this.recordTrack.samples = samples;
    } catch { /* Invalid saves and disabled storage start a fresh session. */ }
  }

  private attempt = new SprintTrack();
  private recordTrack = new SprintTrack();
  readGhost(out:SprintPose) {
    return this.gate > 0 && this.recordTrack.read(this.elapsed,out);
  }
  centers = 0;
  streak = 0;
  bestStreak = 0;
  get precisionCue(){
    if(this.gate<2 || this.elapsed-this.splits[this.gate-1]>1.4)return '';
    return this.streak ? (this.streak===1?'Center +25':this.streak+' in a row +25') : 'Wide';
  }
  get bonus() { return this.centers * 25; }
  gate = -1;
  elapsed = 0;
  best = Infinity;
  bestSplits: number[] = [];
  splits: number[] = [];
  retry = 0;
  private px = BERTH.x;
  private pz = BERTH.z;
  start() {
    this.attempt = new SprintTrack();
    this.px = BERTH.x;
    this.pz = BERTH.z;
    this.streak = this.bestStreak = 0;
    this.centers = this.gate = this.elapsed = this.retry = 0;
    this.splits = [];
  }
  stop(offerRetry = false) {
    this.gate = -1;
    this.retry = offerRetry ? 15 : 0;
  }
  step(x: number, z: number, dt: number, lift = 0, yaw = 0) {
    if (this.gate < 0) {
      this.retry = Math.max(0, this.retry-dt);
      return;
    }
    const t = crossing(this.gate,this.px,this.pz,x,z);
    // Score at the same swept intersection as the split, never at the frame end.
    if (t !== undefined && this.gate > 0) {
      const g = course[this.gate];
      const offset = (this.px+(x-this.px)*t-g.x)*g.nz - (this.pz+(z-this.pz)*t-g.z)*g.nx;
      if (Math.abs(offset) <= PRECISION_RADIUS) {
        this.centers++;
        this.streak++;
        this.bestStreak=Math.max(this.bestStreak,this.streak);
      } else this.streak=0;
    }
    if (t !== undefined) {
      const time = this.gate === 0 ? 0 : this.elapsed + dt*t;
      this.attempt.record(time, this.px+(x-this.px)*t, this.pz+(z-this.pz)*t, yaw, lift, true);
    }
    this.px = x;
    this.pz = z;
    if (t === undefined) {
      if (this.gate > 0) {
        this.elapsed += dt;
        this.attempt.record(this.elapsed,x,z,yaw,lift);
      }
      return;
    }
    const split = this.gate === 0 ? 0 : this.elapsed + dt*t;
    this.splits.push(split);
    this.gate++;
    if (this.gate < course.length) {
      this.elapsed = split + dt*(1-t);
      return 'gate';
    }
    this.elapsed = split;
    this.stop(true);
    if (split >= this.best) return 'finish';
    this.recordTrack = this.attempt;
    this.best = split;
    this.bestSplits = this.splits.slice();
    try {
      this.storage?.setItem(REPLAY_KEY, JSON.stringify({splits:this.bestSplits, samples:this.recordTrack.samples}));
    } catch { /* Keep the session record when storage is unavailable or full. */ }
    return 'record';
  }
}
function localSprint() {
  try { return new BaySprint(window.localStorage); }
  catch { return new BaySprint(); }
}
export const baySprint = localSprint();

// Integrate the rudder's exponential response over the whole tick. Using
// the end rate alone would make turns tighter at lower frame rates.
export function steerHull(helm: {rate:number}, slot:number, input:number, speed:number,
  dt:number, turnLimit?:number) {
  const length = hullSizes[slot]?.[1] ?? 4;
  const response = slot===JET_SKI ? 21 : Math.max(3, 24/length);
  const limit = turnLimit ?? (slot===JET_SKI ? 2.85 : Math.min(2.4, 39/(length*length)));
  const authority = .42 + .58*Math.min(1,Math.abs(speed)/10);
  const target = input*limit*authority*(speed < -.2 ? -1 : 1);
  const change = (target-helm.rate)*-Math.expm1(-response*dt);
  helm.rate += change;
  return target*dt-change/response;
}

// Displacement hulls take time to build speed. Preserve excess speed from
// hydro rings, and bleed it off gradually when the boost expires.
export function displacementSpeed(speed:number, slot:number, throttle:number, boost:boolean,
  brake:boolean, dt:number) {
  const cruise = slot===1;
  const drag = brake ? 1.65 : cruise ? .4 : .54;
  const max = cruise ? 14 : 18;
  const target = brake ? 0 : throttle * (throttle<0 ? max*.42 : max*(boost ? 1.35 : 1));
  return speed+(target-speed)*-Math.expm1(-drag*dt);
}

// A ski leans into a turn. Displacement hulls heel outward, with the liner
// limited to a few degrees. Reversing changes the sign of both speed and yaw.
export function hullBank(slot:number, yawRate:number, speed:number) {
  const lateral = speed*yawRate;
  const limit = slot===JET_SKI ? .42 : slot===1 ? .055 : .14;
  const gain = slot===JET_SKI ? -.0105 : slot===1 ? .012 : .005;
  return Math.max(-limit,Math.min(limit,lateral*gain));
}
