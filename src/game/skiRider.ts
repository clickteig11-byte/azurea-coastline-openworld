import { MathUtils, Matrix4, Vector3, type Object3D } from 'three';
import { animateHumanoid, plantSkiFeet, type HumanoidRig } from './humanoid';
import { holdBars } from './grip';

// Shorter arms on the dock visitor require a spot 7 cm farther up the saddle.
export const MANTA_SEAT_Z = -.245;
export const REPLAY_SEAT_Z = MANTA_SEAT_Z + .07;

// Solve contacts last so the suspension travel never pulls the hands or feet off.
export function poseSkiRider(rig: HumanoidRig, hull: Object3D, dt: number, time: number,
  speed: number, bank: number, impact = 0, brace = 0) {
  animateHumanoid(rig, { dt, time, phase: 0, speed, lateral: bank, ridePose: 'JET_SKI', brace });
  rig.wrapper.position.y += .077 * MathUtils.smoothstep(Math.abs(speed), 4, 28) - .06 * impact;
  rig.wrapper.position.y -= .046*Math.abs(brace);
  rig.wrapper.position.z += .032*Math.abs(brace);
  plantSkiFeet(rig, hull);
  holdBars(rig, hull);
}

// Fast compression followed by a slower return. Signed for stern impacts.
export function fenderBrace(speed:number,age:number){
  return Math.sign(speed)*MathUtils.smoothstep(Math.abs(speed),3,21)
    *MathUtils.smoothstep(age,0,.085)*(1-MathUtils.smoothstep(age,.085,.5));
}

// Align a fitted buoyancy aid with the actual torso after all ride corrections.
// Convert into hull space so pitch and bank are applied exactly once.
const hip=new Vector3(), right=new Vector3(), left=new Vector3();
const across=new Vector3(), up=new Vector3(), front=new Vector3(), frame=new Matrix4();
export function fitSkiVest(rig:HumanoidRig,craft:Object3D,vest:Object3D){
  const {Hips,LeftArm,RightArm}=rig.joints;
  vest.visible=false;
  if(!Hips||!LeftArm||!RightArm)return;
  craft.worldToLocal(Hips.bone.getWorldPosition(hip));
  craft.worldToLocal(LeftArm.bone.getWorldPosition(left));
  craft.worldToLocal(RightArm.bone.getWorldPosition(right));
  across.subVectors(left,right);
  up.addVectors(left,right).multiplyScalar(.5).sub(hip);
  const width=across.length(),height=up.length();
  if(width<.18||height<.24)return;
  front.crossVectors(across,up);
  if(front.lengthSq()<1e-6)return;
  front.normalize();
  up.normalize();
  across.crossVectors(up,front);
  vest.position.copy(hip);
  vest.quaternion.setFromRotationMatrix(frame.makeBasis(across,up,front));
  vest.scale.set(width/.336,height/.435,MathUtils.clamp(width/.336,.95,1.22));
  vest.visible=true;
}
