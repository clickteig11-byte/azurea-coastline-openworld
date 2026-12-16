import * as THREE from 'three';

export interface VehicleSweep {
  start: THREE.Vector3;
  end: THREE.Vector3;
  speed: number;
  yaw: number;
  travel: number;
  tick: number;
}

export function pedestrianContact(sweep: VehicleSweep, x: number, y: number, z: number) {
  const speed = Math.abs(sweep.speed);
  if (speed < 2.7 || sweep.travel < 0.02 || Math.abs(y - sweep.end.y) > 1.15) return null;
  const sign = Math.sign(sweep.speed);
  const fx = Math.sin(sweep.yaw) * sign;
  const fz = Math.cos(sweep.yaw) * sign;
  const sx = sweep.start.x + fx * 0.76;
  const sz = sweep.start.z + fz * 0.76;
  const vx = sweep.end.x + fx * 2.15 - sx;
  const vz = sweep.end.z + fz * 2.15 - sz;
  const fraction = THREE.MathUtils.clamp(((x - sx) * vx + (z - sz) * vz) / Math.max(0.001, vx * vx + vz * vz), 0, 1);
  const sideX = x - (sx + vx * fraction);
  const sideZ = z - (sz + vz * fraction);
  if (Math.hypot(sideX, sideZ) > 1.38) return null;
  const severity = THREE.MathUtils.clamp((speed - 2.7) / 20, 0, 1);
  const side = Math.sign(sideX * fz - sideZ * fx) || 1;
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
