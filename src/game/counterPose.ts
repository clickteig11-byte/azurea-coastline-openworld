import {MathUtils,Vector3,Quaternion} from 'three';
import {reach} from './grip';
import {posePalm} from './palm';
import type {HumanoidRig} from './humanoid';
import {KIOSK} from './marina';

const target=new Vector3(),forward=new Vector3(0,0,1),down=new Vector3(0,-1,0);

// Use world-space anchors on the inner lip of the teak counter. Keep the
// far wrist across the ledge while the right hand lifts for a greeting.
const lateral=new Vector3(), axis=new Vector3(), twist=new Quaternion(), relative=new Quaternion();

// Move pronation into the forearm. Blending opposing hand and lower-arm
// skin matrices otherwise collapses the wrist into a pinched seam.
function rollForearm(rig:HumanoidRig,side:'Left'|'Right',weight:number){
  const hand=rig.joints[side+'Hand'], lower=rig.joints[side+'ForeArm']?.bone;
  if(!lower || hand.bone.parent!==lower)return;
  axis.copy(hand.bone.position).normalize();
  relative.copy(hand.bone.quaternion).multiply(twist.copy(hand.rest).invert());
  const projection=axis.x*relative.x+axis.y*relative.y+axis.z*relative.z;
  if(Math.abs(projection)<1e-6)return;
  const angle=2*Math.atan2(relative.w<0?-projection:projection,Math.abs(relative.w));
  // The left heel of the palm has more forearm influence. Limit its roll to keep both palms flush.
  twist.setFromAxisAngle(axis,angle*(side==='Left' ? .43:.78)*weight);
  lower.quaternion.multiply(twist);
  hand.bone.quaternion.premultiply(twist.invert());
}
export function leanOnCounter(rig:HumanoidRig,turn:number,wave:number,
  x=KIOSK.x-.09,y=2.496,z=KIOSK.z+1.84,yaw=0){
  forward.set(Math.sin(yaw),0,Math.cos(yaw));
  lateral.set(forward.z,0,-forward.x);
  for(const side of ['Left','Right'] as const){
    const wrist=rig.joints[side+'Hand']?.bone;
    if(!wrist)continue;
    const sign=side==='Left'?1:-1;
    const weight=(side==='Right'?1-wave:1)*(1-MathUtils.smoothstep(sign*turn,.27,.85));
    if(weight<=0)continue;
    target.set(x,y,z).addScaledVector(lateral,sign*.22);
    reach(rig,side,target,weight);
    // The ledge supports open fingers. Preserve the shared open morph during a wave.
    posePalm(rig,wrist,forward,down,weight,true);
    rollForearm(rig,side,weight);
  }
}
