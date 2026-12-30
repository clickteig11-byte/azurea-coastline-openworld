import {MathUtils,Vector3} from 'three';
import {reach} from './grip';
import {posePalm} from './palm';
import type {HumanoidRig} from './humanoid';
import {KIOSK} from './marina';

const target=new Vector3(),forward=new Vector3(0,0,1),down=new Vector3(0,-1,0);

// Use world-space anchors on the inner lip of the teak counter. Keep the
// far wrist across the ledge while the right hand lifts for a greeting.
const lateral=new Vector3();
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
  }
}
