export interface Walker {
  x:number; z:number; dir:number; speed:number; laneCoord:number;
  kind:string; impact?:unknown;
}

// Plan for the closest encounter in the next second. Two walkers meeting
// head-on each take their own right. A faster walker yields when boxed in.
export function passingOffset(self:Walker, walkers:Walker[]) {
  if (self.kind!=='STRIP'||!self.speed||Math.abs(self.laneCoord)>22||Math.abs(self.z)>170) return 0;
  const lane=shelterLane(self.laneCoord,self.z);
  let offset=0;
  for (const other of walkers) {
    if (other===self || other.impact || other.kind!=='STRIP') continue;
    const across=other.x-lane;
    const ahead=(other.z-self.z)*self.dir;
    if(Math.abs(across)>1.05||ahead<-.45||ahead>5)continue;
    const closing=self.speed-other.speed*other.dir*self.dir;
    if(closing<=0)continue;
    const need=(1.05-Math.abs(across))*Math.max(0,Math.min(1,(closing+1.2-ahead)/1.1));
    const sign=Math.abs(across)<.1 ? -self.dir : -Math.sign(across);
    const correction=sign*need*(other.dir!==self.dir && other.speed>0?.58:1);
    if(Math.abs(correction)>Math.abs(offset))offset=correction;
  }
  return Math.max(-.88,Math.min(.88,offset));
}

// Look toward a passer-by only inside the forward field of view.
export function glance(dx:number,dz:number,yaw:number){
  const range=Math.hypot(dx,dz);
  if (range<.25 || range>6) return 0;
  const angle=Math.atan2(dx,dz)-yaw;
  const relative=Math.atan2(Math.sin(angle),Math.cos(angle));
  const weight=Math.min(1,(6-range)/2,Math.max(0,(1.9-Math.abs(relative))*2));
  return Math.max(-1.1,Math.min(1.1,relative))*weight;
}

// Predict the path of the bumper in the car's frame. Measure from the
// undisturbed route so reaching safety doesn't cancel the sidestep.
export function vehicleSidestep(dx:number, dz:number, yaw:number, speed:number,
  offsetX:number, offsetZ:number, preferredSide:number, blocked?: (x:number,z:number)=>boolean,
  vehicle?: {halfLength?:number; halfWidth?:number; lateralSpeed?:number}) {
  const sin=Math.sin(yaw), cos=Math.cos(yaw);
  const along=(dx*sin + dz*cos) * (speed<0 ? -1 : 1);
  const across=dx*cos - dz*sin;
  const length = vehicle?.halfLength ?? 2.22;
  const clearance = (vehicle?.halfWidth ?? .94) + 1.11;
  if (along < -length-.98 || along > length+.43+Math.min(19,Math.abs(speed)*.92)) return;
  // Predict where the leading bumper will pass, then hold the exit until
  // the rear clears. Limit prediction to the distance a walker can cover.
  const time = Math.min(.65,Math.max(0,along-length)/Math.max(1,Math.abs(speed)));
  const drift = Math.max(-2.6,Math.min(2.6,(vehicle?.lateralSpeed ?? 0)*time));
  // Stay outside both the current and predicted corridor. A walker on the
  // trailing side must not chase the moving lane back towards the wheels.
  const left = Math.min(0,drift)-clearance-across;
  const right = Math.max(0,drift)+clearance-across;
  if (left>=0 || right<=0) return;
  const current=across+offsetX*cos-offsetZ*sin;
  const side=Math.abs(current)>.12 ? Math.sign(current) :
    Math.abs(drift)>.12 ? -Math.sign(drift) : preferredSide;
  let target=side>0 ? right : left;
  if (Math.abs(target)>2.8 || blocked?.(target*cos,-target*sin)) {
    const other=side>0 ? left : right;
    if (Math.abs(other)>2.8 || blocked?.(other*cos,-other*sin)) return;
    target=other;
  }
  return {x:target*cos,z:-target*sin};
}

// Bound displacement rather than snapping to the safe spot on a long frame.
export function stepAside(p:{dodgeX:number;dodgeZ:number},x:number,z:number,dt:number,rate:number) {
  const dx=x-p.dodgeX, dz=z-p.dodgeZ;
  const distance=Math.hypot(dx,dz);
  if(distance<1e-6) return;
  const fraction=Math.min(1,rate*dt/distance,1-Math.exp(-13*dt));
  p.dodgeX+=dx*fraction;
  p.dodgeZ+=dz*fraction;
}

export const shelterStops = [-85,-25,35] as const;

// Ease toward the curb before the guide panel. Keep a passing lane between
// the road edge and the 2.15 m wide shelter, including on the return trip.
export function shelterLane(x:number,z:number,passing=0) {
  const across=Math.abs(x);
  const free=x+passing;
  if(across<16 || across>22.5) return free;
  for(const stop of shelterStops){
    const distance=Math.abs(z-stop);
    if(distance>=9) continue;
    const t=Math.max(0,(distance-3.55)/5.45);
    const side=Math.sign(x);
    const clear=side*Math.min(18.85,Math.min(across,18.65)+side*passing);
    return clear+(free-clear)*t*t*(3-2*t);
  }
  return free;
}

// Work in route coordinates so walkers can pass a stationary player without
// retreating along the route. Keep the chosen side through small centreline jitter.
export function footClearance(along:number, across:number, offset:number,
  speed:number, preferred:number) {
  const radius=1.08;
  if(Math.abs(across)>=radius) return 0;
  const lead=along<0 ? Math.min(2.4,.75+speed*.64) : .82;
  const t=Math.min(1,Math.max(0,(Math.abs(along)-.58)/lead));
  const side=Math.abs(across)>.18 ? Math.sign(across) :
    Math.abs(offset)>.08 ? Math.sign(offset) : preferred;
  return (side*radius-across)*(1-t*t*(3-2*t));
}

// An outward dodge can be clear at the start of the step and hit the
// shelter halfway through. Choose the open side before entering its footprint.
export function avenueClearance(x:number,z:number,along:number,across:number,offset:number,speed:number,dir:number){
  const side=Math.sign(x);
  const beside=Math.abs(x)>=17 && Math.abs(x)<19.2 &&
    shelterStops.some(stop=>Math.abs(z-stop)<3.55+speed*.5);
  if(!beside || Math.abs(across)>.28 || offset*side>.32)
    return footClearance(along,across,offset,speed,-dir);
  const desired=footClearance(along,0,0,speed,-side);
  // Allow an offset player to occupy part of the curb-side lane.
  const delta=desired*(1+side*across/1.08);
  return side*Math.max(17.12-Math.abs(x),delta*side);
}

// Resolve a step against the rendered torso, which can still be turning.
// Fade out the direction of very small steps instead of amplifying noise.
export function strideSide(dx:number,dz:number,yaw:number,dt:number){
  const travel=Math.max(Math.hypot(dx,dz),.6*dt,.0001);
  return (dx*Math.cos(yaw)-dz*Math.sin(yaw))/travel;
}

// Score only people in front of the player. Lower scores favour a nearby,
// centred listener so one wave doesn't stop an entire crowd.
export function waveScore(x:number,z:number,yaw:number){
  const distance=Math.hypot(x,z);
  if(distance<1.15 || distance>6)return Infinity;
  const facing=(x*Math.sin(yaw)+z*Math.cos(yaw))/distance;
  return facing<.58 ? Infinity : distance+3*(1-facing);
}

export function waveRemaining(until:number,now:number,canStop:boolean){
  const left=until-now;
  return canStop && left<=1.85 ? Math.max(0,left) : 0;
}
