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

// Three overlapping decals share one mesh and the existing soft shadow texture.
// The faint body shadow stays between the two sharper sole contacts.
export class FootContact extends THREE.BufferGeometry {
  private points=new THREE.BufferAttribute(new Float32Array(36),3).setUsage(THREE.DynamicDrawUsage);
  private tint=new THREE.BufferAttribute(new Float32Array(48).fill(1),4).setUsage(THREE.DynamicDrawUsage);
  constructor(){
    super();
    this.setAttribute('position',this.points);
    this.setAttribute('color',this.tint);
    this.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1,0,0,1,0,0,1,1,1,0,0,1,0,0,1,1,1],2));
    this.setIndex([0,1,2,2,1,3,4,5,6,6,5,7,8,9,10,10,9,11]);
    this.boundingSphere=new THREE.Sphere(new THREE.Vector3(),2);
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

  follow(rig:HumanoidRig,root:THREE.Object3D,floor:number){
    if(rig.legs.length!==2){this.reset();return;}
    root.updateWorldMatrix(true,false);
    inverse.copy(root.matrixWorld).invert();
    this.patch(0,0,floor,0,.58,.57,.56);
    for(let i=0;i<2;i++){
      const leg=rig.legs[i];
      leg.ankle.bone.getWorldPosition(local).applyMatrix4(inverse);
      const lift=THREE.MathUtils.smoothstep(local.y-leg.home.y,.025,.27);
      this.patch(4+4*i,local.x,floor+.002,local.z+.055,.155+.095*lift,.28+.07*lift,.99*(1-lift));
    }
    this.setDrawRange(0,18);
    this.points.needsUpdate=this.tint.needsUpdate=true;
  }
}
