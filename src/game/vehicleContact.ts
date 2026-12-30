import * as THREE from 'three';

export interface VehicleSweep {
  start: THREE.Vector3;
  end: THREE.Vector3;
  speed: number;
  yaw: number;
  travel: number;
  halfLength?: number;
  halfWidth?: number;
  lateralSpeed?: number;
  tick: number;
}

export function pedestrianContact(sweep: VehicleSweep, x: number, y: number, z: number) {
  const speed = Math.hypot(sweep.speed, sweep.lateralSpeed ?? 0);
  if (speed < 2.7 || sweep.travel < .001 || Math.abs(y - sweep.end.y) > 1.15) return null;
  const halfLength = (sweep.halfLength ?? 2.22) + .31;
  const halfWidth = (sweep.halfWidth ?? .94) + .31;
  const dx = x - sweep.start.x, dz = z - sweep.start.z;
  if (Math.abs(dx) + Math.abs(dz) > 2 * (halfLength + halfWidth + sweep.travel)) return null;

  // Sweep the full chassis along its actual displacement, including sideways
  // slides. Both local axes must overlap during the same part of the frame.
  const sin = Math.sin(sweep.yaw), cos = Math.cos(sweep.yaw);
  const vx = sweep.end.x - sweep.start.x, vz = sweep.end.z - sweep.start.z;
  const along = dx*sin + dz*cos, across = dx*cos - dz*sin;
  const forward = vx*sin + vz*cos, lateral = vx*cos - vz*sin;
  let enter = 0, leave = 1;
  if (Math.abs(forward) < 1e-8) {
    if (Math.abs(along) > halfLength) return null;
  } else {
    const a = along/forward, span = halfLength/Math.abs(forward);
    enter = Math.max(enter,a-span);
    leave = Math.min(leave,a+span);
  }
  if (Math.abs(lateral) < 1e-8) {
    if (Math.abs(across) > halfWidth) return null;
  } else {
    const a = across/lateral, span = halfWidth/Math.abs(lateral);
    enter = Math.max(enter,a-span);
    leave = Math.min(leave,a+span);
  }
  if (leave < enter || (enter === 0 && dx*vx + dz*vz <= 0)) return null;
  const fx = vx/sweep.travel, fz = vz/sweep.travel;
  const severity = THREE.MathUtils.clamp((speed - 2.7) / 20, 0, 1);
  const side = Math.sign(dx*fz - dz*fx) || 1;
  return {
    damage: Math.round(15 + severity * 92),
    severity,
    travelX: fx * (1 + severity * 5.5) + fz * side * (1.15 + severity * 2.1),
    travelZ: fz * (1 + severity * 5.5) - fx * side * (1.15 + severity * 2.1),
    side,
  };
}

// Traffic gives its current centre, yaw, speed and half-extents. Sweep both
// oriented boxes over this step, using relative travel to catch fast passes.
export type TrafficPose = [number,number,number,number,number,number,number];

export function trafficContact(start: THREE.Vector3, end: THREE.Vector3, yaw: number,
  width: number, length: number, traffic: TrafficPose, dt: number) {
  const [x,y,z,angle,speed,w,h] = traffic;
  if (Math.abs(end.y-y)>1.18 || dt<=0) return;
  const dx=end.x-x, dz=end.z-z;
  if (Math.abs(dx)>12 || Math.abs(dz)>12) return;
  const ax=Math.sin(yaw), az=Math.cos(yaw), bx=Math.sin(angle), bz=Math.cos(angle);
  const vx=end.x-start.x-bx*speed*dt, vz=end.z-start.z-bz*speed*dt;
  let enter=-Infinity, leave=1, penetration=Infinity;
  let ex=0, ez=0, px=0, pz=0;
  for (const [u,v] of [[ax,az],[az,-ax],[bx,bz],[bz,-bx]]) {
    const extent=length*Math.abs(ax*u+az*v)+width*Math.abs(az*u-ax*v)
      +h*Math.abs(bx*u+bz*v)+w*Math.abs(bz*u-bx*v);
    const d=dx*u+dz*v, travel=vx*u+vz*v;
    const depth=extent-Math.abs(d);
    if (depth<penetration) {
      penetration=depth;
      const sign=d<0?-1:1;
      px=u*sign; pz=v*sign;
    }
    if (Math.abs(travel)<1e-8) {
      if (depth<=0) return;
      continue;
    }
    const a=1+(-extent-d)/travel, b=1+(extent-d)/travel;
    if (Math.min(a,b)>enter) {
      enter=Math.min(a,b);
      ex=-Math.sign(travel)*u;
      ez=-Math.sign(travel)*v;
    }
    leave=Math.min(leave,Math.max(a,b));
    if (leave<Math.max(0,enter)) return;
  }
  if (enter<0 && penetration<=0) return;
  const nx=enter<0?px:ex, nz=enter<0?pz:ez;
  const closing=Math.max(0,-(vx*nx+vz*nz)/dt);
  return { nx,nz,closing,depth:enter<0?penetration:closing*dt*(1-enter) };
}

// Resolve the incoming component in the chassis frame. A drifting car can
// strike a wall sideways even when the speedometer is close to zero.
export function wallResponse(forward:number,lateral:number,yaw:number,nx:number,nz:number){
  const length=Math.hypot(nx,nz);
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  if(length<1e-6)return {forward,lateral,closing:0};
  const along=(nx*sin+nz*cos)/length;
  const across=(nx*cos-nz*sin)/length;
  const closing=-(forward*along+lateral*across);
  if(closing<=0)return {forward,lateral,closing:0};
  const rebound=closing*THREE.MathUtils.smoothstep(closing,3,20)*.18;
  const friction=Math.min(.26,.36*closing/Math.hypot(forward,lateral));
  const kept=1-friction;
  const impulse=closing*kept+rebound;
  return {forward:forward*kept+along*impulse,lateral:lateral*kept+across*impulse,closing};
}
