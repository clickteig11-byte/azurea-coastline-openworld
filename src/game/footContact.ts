import * as THREE from 'three';
import type { HumanoidRig } from './humanoid';

// One phase revolution is one left/right pair. Lengthen the airborne
// portion of the stride at speed rather than accelerating the legs forever.
export function strideLength(speed:number){
  const v=Math.abs(speed);
  const cadence=2.15+1.25*THREE.MathUtils.smoothstep(v,1,4)+.85*THREE.MathUtils.smoothstep(v,4,10);
  return Math.max(1.04,2*v/cadence);
}

export function heelStrike(before:number,after:number){
  if(after<before)return -1;
  return before<Math.PI && after>=Math.PI ? 1 : 0;
}

const local=new THREE.Vector3();
const inverse=new THREE.Matrix4();

// World-space direction is smoothed by CoastalLighting, including theme changes.
export const contactSun = new THREE.Vector3();
const ray=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3();
const segments:[string,string,number][]=[
  ['Hips','Neck',.39],['Neck','Head',.26],
  ['LeftUpLeg','LeftLeg',.186],['LeftLeg','LeftFoot',.145],
  ['RightUpLeg','RightLeg',.186],['RightLeg','RightFoot',.145],
  ['LeftArm','LeftForeArm',.122],['LeftForeArm','LeftHand',.105],
  ['RightArm','RightForeArm',.122],['RightForeArm','RightHand',.105],
];
const patches=3+segments.length;

// Three overlapping decals share one mesh and the existing soft shadow texture.
// The faint body shadow stays between the two sharper sole contacts.
export class FootContact extends THREE.BufferGeometry {
  private points=new THREE.BufferAttribute(new Float32Array(12*patches),3).setUsage(THREE.DynamicDrawUsage);
  private tint=new THREE.BufferAttribute(new Float32Array(16*patches).fill(1),4).setUsage(THREE.DynamicDrawUsage);
  constructor(){
    super();
    this.setAttribute('position',this.points);
    this.setAttribute('color',this.tint);
    const uv:number[]=[],indices:number[]=[];
    for(let k=0;k<patches;k++){
      const i=4*k;
      uv.push(0,0,1,0,0,1,1,1);
      indices.push(i,i+1,i+2,i+2,i+1,i+3);
    }
    this.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    this.setIndex(indices);
    this.boundingSphere=new THREE.Sphere(new THREE.Vector3(),6);
    this.reset();
  }

  private patch(i:number,x:number,y:number,z:number,w:number,d:number,alpha:number){
    for(let j=0;j<4;j++){
      this.points.setXYZ(i+j,x+(j&1?w:-w),y,z+(j&2?-d:d));
      this.tint.setW(i+j,alpha);
    }
  }

  reset(){
    this.patch(0,0,.022,0,.59,.54,.68);
    this.setDrawRange(0,6);
    this.points.needsUpdate=this.tint.needsUpdate=true;
  }

  follow(rig:HumanoidRig,root:THREE.Object3D,floor:number,sun?:THREE.Vector3,height=0){
    if(rig.legs.length!==2){this.reset();return;}
    root.updateWorldMatrix(true,false);
    inverse.copy(root.matrixWorld).invert();
    const fade=1-THREE.MathUtils.smoothstep(height,1.65,3);
    const spread=.15*height;
    this.patch(0,0,floor,0,.58+spread,.57+spread,.56*fade/(1+height*.62));
    for(let i=0;i<2;i++){
      const leg=rig.legs[i];
      leg.ankle.bone.getWorldPosition(local).applyMatrix4(inverse);
      const lift=THREE.MathUtils.smoothstep(local.y+height-leg.home.y,.025,.27);
      this.patch(4+4*i,local.x,floor+.002,local.z+.055,.155+.095*lift,.28+.07*lift,.99*(1-lift));
    }
    // Project articulated limbs into the actor's local floor plane. Reuse
    // the contact texture and the same draw call when GPU shadows are off.
    let count=3;
    if(sun && sun.y>.08){
      ray.copy(sun).transformDirection(inverse);
      const strength=THREE.MathUtils.smoothstep(sun.y,.08,.34);
      const scale=1/Math.max(.4,ray.y);
      for(const [start,end,width] of segments){
        const radius=width+.034*height;
        const first=rig.joints[start],second=rig.joints[end];
        if(!first || !second)continue;
        first.bone.getWorldPosition(a).applyMatrix4(inverse);
        second.bone.getWorldPosition(b).applyMatrix4(inverse);
        if(end==='Head')b.y+=.18;
        a.addScaledVector(ray,-Math.max(0,a.y-floor)*scale);
        b.addScaledVector(ray,-Math.max(0,b.y-floor)*scale);
        const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
        const ux=len>.001?dx/len:1,uz=len>.001?dz/len:0;
        for(let j=0;j<4;j++){
          const point=j&1?b:a;
          const along=(j&1?1:-1)*(radius+.26*len),across=(j&2?1:-1)*radius;
          this.points.setXYZ(4*count+j,point.x+along*ux+across*uz,floor,point.z+along*uz-across*ux);
          this.tint.setW(4*count+j,strength*.82*fade/(1+.23*height));
        }
        count++;
      }
    }
    this.setDrawRange(0,count*6);
    this.points.needsUpdate=this.tint.needsUpdate=true;
  }
}
