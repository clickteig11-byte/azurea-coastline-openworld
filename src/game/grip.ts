import { posePalm } from './palm';
import * as T from 'three';
import type { HumanoidRig } from './humanoid';

// Coordinates in metres after centering and grounding each GLB. Rear grip,
// support grip, muzzle. The minigun is carried lower than the shoulder arms.
export const weaponGrips = [
  [-.245,.086,.046,.136,.49,.19],
  [-.145,.067,.108,.112,.405,.146],
  [-.185,.048,.094,.068,.47,.098],
  [-.213,.245,.066,.33,.514,.155],
  [.022,.069,.213,.127,.55,.17],
];
const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3();
const direction=new T.Vector3(), pole=new T.Vector3(), elbow=new T.Vector3();
const from=new T.Vector3(), to=new T.Vector3(), target=new T.Vector3();
const world=new T.Quaternion(), delta=new T.Quaternion(), parent=new T.Quaternion();
const end=new T.Vector3(), anchor=new T.Vector3();
const tangent=new T.Vector3(), normal=new T.Vector3();

function rotate(bone:T.Bone, axis:T.Vector3, desired:T.Vector3, weight:number) {
  if(!bone.parent || axis.lengthSq()<1e-9 || desired.lengthSq()<1e-9) return;
  bone.getWorldQuaternion(world);
  bone.parent.getWorldQuaternion(parent).invert();
  delta.setFromUnitVectors(axis.normalize(),desired.normalize());
  bone.quaternion.slerp(parent.multiply(delta).multiply(world),weight);
  bone.updateWorldMatrix(false,false);
}

// Solve in world space so scaled rigs and rotated player/boat parents agree.
export function reach(rig:HumanoidRig, side:'Left'|'Right', goal:T.Vector3, weight=1) {
  const upper=rig.joints[side+'Arm']?.bone;
  const lower=rig.joints[side+'ForeArm']?.bone;
  const wrist=rig.joints[side+'Hand']?.bone;
  if(!upper || !lower || !wrist || weight<=0) return;
  upper.getWorldPosition(a); lower.getWorldPosition(b); wrist.getWorldPosition(c);
  const l=a.distanceTo(b), r=b.distanceTo(c);
  direction.subVectors(goal,a);
  if(Math.min(l,r,direction.length())<.001) return;
  const d=T.MathUtils.clamp(direction.length(),Math.abs(l-r)+.0001,l+r-.0001);
  direction.normalize();
  rig.wrapper.getWorldQuaternion(world);
  pole.set(side==='Left'?.55:-.55,-1,-.18).applyQuaternion(world);
  pole.addScaledVector(direction,-pole.dot(direction)).normalize();
  const along=(l*l-r*r+d*d)/(2*d);
  elbow.copy(a).addScaledVector(direction,along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)));
  rotate(upper,from.subVectors(b,a),to.subVectors(elbow,a),weight);
  lower.getWorldPosition(b); wrist.getWorldPosition(c);
  rotate(lower,from.subVectors(c,b),to.subVectors(goal,b),weight);
}

function hand(rig:HumanoidRig,side:'Left'|'Right',mount:T.Object3D,x:number,y:number,z:number,weight:number,grip:'gun'|'bars'|'tool'='gun') {
  target.set(x,y,z);
  mount.localToWorld(target);
  const wrist=rig.joints[side+'Hand']?.bone;
  if(!wrist) return;
  mount.getWorldQuaternion(world);
  if(grip==='bars') {
    tangent.set(0,0,1);
    normal.set(0,-1,0);
  } else if(side==='Left' && grip!=='tool') {
    tangent.set(-.94,0,.34).normalize();
    normal.set(0,1,0);
  } else {
    tangent.set(0,0,1);
    normal.set(side==='Right'?1:-1,0,0);
  }
  tangent.applyQuaternion(world);normal.applyQuaternion(world);
  target.addScaledVector(tangent,-.072).addScaledVector(normal,-.033);
  reach(rig,side,target,weight);
  posePalm(rig,wrist,tangent,normal,weight);
}

export function holdGun(rig:HumanoidRig,mount:T.Object3D,index:number,pitch:number,kick:number,weight:number) {
  const shoulder=rig.joints.RightArm?.bone;
  if(!shoulder || !mount.parent) return;
  const [rearZ,rearY,supportZ,supportY,muzzleZ,muzzleY]=weaponGrips[index]??weaponGrips[0];
  shoulder.getWorldPosition(anchor);
  mount.parent.worldToLocal(anchor);
  const recoil=T.MathUtils.clamp(kick,0,1);
  mount.rotation.set(T.MathUtils.clamp(pitch,-.95,.95)-.067*recoil+(1-weight)*.65,0,0);
  mount.position.set(-.083,anchor.y-(index===3 ? .29 : .027),anchor.z+.207-.046*recoil);
  mount.position.sub(from.set(0,rearY,rearZ).applyQuaternion(mount.quaternion));
  hand(rig,'Right',mount,-.017,rearY,rearZ,weight);
  hand(rig,'Left',mount,.023,supportY,supportZ,weight);
  return end.set(0,muzzleY,muzzleZ).applyQuaternion(mount.quaternion).add(mount.position);
}

export function holdPick(rig:HumanoidRig,mount:T.Object3D,swing:number) {
  mount.position.set(-.045,1.18+.18*swing,.315+.065*swing);
  mount.rotation.set(.22+1.20*swing,.08,-.45+.23*swing);
  hand(rig,'Right',mount,-.022,-.18,0,rig.aim,'tool');
  hand(rig,'Left',mount,.012,.095,0,rig.aim,'tool');
}

export function holdBars(rig:HumanoidRig,boat:T.Object3D) {
  hand(rig,'Left',boat,.327,.997,.38,1,'bars');
  hand(rig,'Right',boat,-.327,.997,.38,1,'bars');
}

// The active jetty supplies the same transform used to draw the rod and line.
export const fishingGrip = { mount: null as T.Group | null, weight: 0, yaw: 0 };

export function holdRod(rig: HumanoidRig, mount: T.Group, weight: number) {
  hand(rig, 'Right', mount, -.018, -.09, 0, weight, 'tool');
  hand(rig, 'Left', mount, .018, .115, 0, weight, 'tool');
}
