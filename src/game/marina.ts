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

// Keep tangential motion for glancing hits. Only velocity normal to the
// dock contributes to hull damage. A blocked corner arrests both axes.
export function dockContact(px:number,pz:number,x:number,z:number) {
  if (!onMarinaDock(x,z,.78) || onMarinaDock(px,pz,.78)) return;
  const hitX = onMarinaDock(x,pz,.78);
  const hitZ = onMarinaDock(px,z,.78);
  const normal = hitX === hitZ ? 1 : Math.abs(hitX ? x-px : z-pz)/Math.hypot(x-px,z-pz);
  return { normal, slide:normal < .72, x:hitX ? px : x, z:hitZ ? pz : z };
}

export function nearRental(x: number, z: number) {
  return Math.hypot(x - 112, z - 323) < 6.5;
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

export class BaySprint {
  centers = 0;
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
    this.px = BERTH.x;
    this.pz = BERTH.z;
    this.centers = this.gate = this.elapsed = this.retry = 0;
    this.splits = [];
  }
  stop(offerRetry = false) {
    this.gate = -1;
    this.retry = offerRetry ? 15 : 0;
  }
  step(x: number, z: number, dt: number) {
    if (this.gate < 0) {
      this.retry = Math.max(0, this.retry-dt);
      return;
    }
    const t = crossing(this.gate,this.px,this.pz,x,z);
    // Score at the same swept intersection as the split, never at the frame end.
    if (t !== undefined && this.gate > 0) {
      const g = course[this.gate];
      const offset = (this.px+(x-this.px)*t-g.x)*g.nz - (this.pz+(z-this.pz)*t-g.z)*g.nx;
      if (Math.abs(offset) <= PRECISION_RADIUS) this.centers++;
    }
    this.px = x;
    this.pz = z;
    if (t === undefined) {
      if (this.gate > 0) this.elapsed += dt;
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
    this.best = split;
    this.bestSplits = this.splits.slice();
    return 'record';
  }
}
export const baySprint = new BaySprint();
