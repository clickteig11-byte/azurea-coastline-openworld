import { posePalm, separateFingers } from './palm';
import * as T from 'three';
import type { HumanoidRig } from './humanoid';

// Coordinates in metres after centering and grounding each GLB. Rear grip,
// support grip, muzzle. The minigun is carried lower than the shoulder arms.
export const weaponGrips = [
  [-.245,.086,.046,.136,.49,.19],
  [-.145,.067,.131,.112,.405,.146],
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
export function reach(rig:HumanoidRig, side:'Left'|'Right', goal:T.Vector3, weight=1, tuck=0) {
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
  // Bias the trigger elbow out as the stock pulls back to clear the ribs.
  pole.set(side==='Left' ? .55 : -.55-.19*tuck,-1,-.18-tuck).applyQuaternion(world);
  pole.addScaledVector(direction,-pole.dot(direction)).normalize();
  const along=(l*l-r*r+d*d)/(2*d);
  elbow.copy(a).addScaledVector(direction,along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)));
  rotate(upper,from.subVectors(b,a),to.subVectors(elbow,a),weight);
  lower.getWorldPosition(b); wrist.getWorldPosition(c);
  rotate(lower,from.subVectors(c,b),to.subVectors(goal,b),weight);
}

function hand(rig:HumanoidRig,side:'Left'|'Right',mount:T.Object3D,x:number,y:number,z:number,weight:number,grip:'gun'|'trigger'|'bars'|'tool'='gun',cup=0,detail?:T.Mesh) {
  target.set(x,y,z);
  mount.localToWorld(target);
  const wrist=rig.joints[side+'Hand']?.bone;
  if(!wrist) return;
  mount.getWorldQuaternion(world);
  if(grip==='bars') {
    tangent.set(0,0,1);
    normal.set(0,-1,0);
  } else if(side==='Left' && grip!=='tool') {
    // Carry the fore-end along the palm, thumb up. Roll inward as
    // the support hand leaves the fore-end to take the magazine.
    const roll=(grip==='gun' ? .40 : .94)*(1-cup);
    normal.set(-Math.cos(roll),Math.sin(roll),0);
    const slope=grip==='gun' ? .82 : .46;
    tangent.set(slope*Math.sin(roll),slope*Math.cos(roll),1).normalize();
  } else if(grip==='trigger') {
    // Follow the forearm up and inward. Keep the palm normal perpendicular.
    tangent.set(.19,1.12,1).normalize();
    normal.set(1,0,-.19).normalize();
  } else {
    tangent.set(0,0,1);
    normal.set(side==='Right'?1:-1,0,0);
  }
  tangent.applyQuaternion(world);normal.applyQuaternion(world);
  target.addScaledVector(tangent,-.072).addScaledVector(normal,-.033);
  reach(rig,side,target,weight,grip==='trigger'?1.85:0);
  posePalm(rig,wrist,tangent,normal,weight);
  if(detail){
    // Follow the solved wrist, including reach limits on short avatars.
    wrist.getWorldPosition(detail.position);
    detail.position.addScaledVector(tangent,.072).addScaledVector(normal,.033);
    mount.worldToLocal(detail.position);
    const left=side==='Left';
    // Third-person hand dimensions follow the wrist rather than the
    // enlarged first-person camera model.
    detail.scale.setScalar(.84);
    detail.position.z+=left ? -.013*cup : .005;
    detail.position.y-=.009;
    detail.rotation.set(left ? -Math.PI/2*(1-cup) : -.24, Math.PI,
      left ? -1.37*(1-cup) : 0,'ZYX');
    if(detail.morphTargetInfluences) detail.morphTargetInfluences[0]=left ? 3*cup*(1-cup) : 0;
  }
}

function extraction(phase:number) {
  return T.MathUtils.smoothstep(phase,.32,.5)-T.MathUtils.smoothstep(phase,.53,.71);
}

export function magazineOffset(out:T.Vector3,phase:number) {
  return out.set(.065,-.18,-.052).multiplyScalar(extraction(phase));
}

export function receiverReach(phase:number) {
  return T.MathUtils.smoothstep(phase,.08,.32)-T.MathUtils.smoothstep(phase,.74,.97);
}

// gun_ar.glb has a separate magazine group at the model origin, scaled by .85.
export function moveCarbineMagazine(weapon:T.Object3D,phase:number) {
  const part=weapon.getObjectByName('magazine');
  if (!part) return;
  magazineOffset(part.position,phase).divideScalar(.85);
}

// Travel is measured in metres. The GLB forend rests at local z=.255
// and the imported scene scales it by .85. Both cameras share this stroke.
export function pumpTravel(seconds:number) {
  return .083*(T.MathUtils.smoothstep(seconds,.09,.242)-T.MathUtils.smoothstep(seconds,.267,.435));
}

export function moveForend(weapon:T.Object3D,travel:number) {
  const slide=weapon.getObjectByName('forend');
  if(slide)slide.position.z=.255-travel/.85;
}

export function holdGun(rig:HumanoidRig,mount:T.Object3D,index:number,pitch:number,kick:number,weight:number,phase=0,travel=0,details?:T.Group) {
  const shoulder=rig.joints.RightArm?.bone;
  if(!shoulder || !mount.parent) return;
  const [rearZ,rearY,supportZ,supportY,muzzleZ,muzzleY]=weaponGrips[index]??weaponGrips[0];
  shoulder.getWorldPosition(anchor);
  mount.parent.worldToLocal(anchor);
  const recoil=T.MathUtils.clamp(kick,0,1);
  // Keep the trigger hand as pivot. Ease off the sight line before reaching
  // under the receiver, then seat the hand before returning to the foregrip.
  const ease=T.MathUtils.smoothstep;
  const ready=ease(phase,0,.31)-ease(phase,.72,1);
  const reachIn=receiverReach(phase);
  const pull=extraction(phase);
  const heavy=index>=3;
  mount.rotation.set(T.MathUtils.clamp(pitch,-.95,.95)*(1-ready*.72)-.067*recoil+(1-weight)*.65
    -ready*(heavy ? .09 : .18),ready*.08,ready*(heavy ? .12 : .28),'YXZ');
  // Lower and centre shoulder arms without exceeding the support arm's reach.
  // Bring the optic up to the cheek as aim settles. Release before the
  // magazine hand moves, keeping the pump and muzzle in weapon space.
  const sight=heavy ? 0 : ease(weight,.32,1)*(1-ready);
  const lift=index===2 ? .065 : index===1 ? .052 : .046;
  mount.position.set(heavy ? -.083 : -.068+.014*sight,
    anchor.y-(index===3 ? .29 : heavy ? .027 : .077)-ready*.088+lift*sight,
    anchor.z+(heavy ? .207 : .218)-.046*recoil-ready*.034+(index===2 ? .041 : .012)*sight);
  mount.position.sub(from.set(0,rearY,rearZ).applyQuaternion(mount.quaternion));
  const fingers=details && !heavy && weight>.9;
  if(heavy) hand(rig,'Right',mount,-.017,rearY,rearZ,weight);
  else hand(rig,'Right',mount,.002,rearY-.018,rearZ+(index===0 ? .045 : .018),weight,'trigger',0,fingers ? details.children[1] as T.Mesh : undefined);
  const seatZ=index===0 ? -.048 : rearZ+(index===1 ? .16 : index===2 ? .095 : heavy ? .18 : .125);
  const seatY=index===0 ? .05 : rearY-(heavy ? .025 : .065);
  const arc=4*reachIn*(1-reachIn);
  hand(rig,'Left',mount,.003+.045*arc+.065*pull,
    T.MathUtils.lerp(supportY+.015,seatY,reachIn)-.065*arc-(heavy ? .105 : .18)*pull,
    T.MathUtils.lerp(supportZ-travel,seatZ,reachIn)-.052*pull,weight,'gun',reachIn,fingers ? details.children[0] as T.Mesh : undefined);
  if(details) details.visible=!!fingers && separateFingers(rig);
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
