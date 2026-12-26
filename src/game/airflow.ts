import * as T from 'three';
import type { simState } from './store';

// Half span at the trailing edge and engine centres in grounded model space.
// The helicopter and the nose prop have one source on the centreline.
const mounts = [
  {tip:[4.38,.91,-1.89], engine:[.95,1.57,-2.24]},
  {tip:null, engine:[0,2.19,-.56]},
  {tip:[5.04,1.88,.55], engine:[0,2.34,3.28]},
  {tip:[5.5,1.79,.53], engine:[1.72,1.45,1.72]},
  {tip:[5.72,1.4,-1.45], engine:[1.97,.58,1.28]},
  {tip:[5.8,1.24,-1.57], engine:[2.11,.5,2.03]},
] as const;

type Flight = Pick<typeof simState, 'activePlaneIdx'|'planePos'|'planePitch'|'planeRoll'|'planeYaw'|'aircraftDamage'>;
const rotation = new T.Euler(0,0,0,'YXZ');
export function twinEngine(s: Flight) {
  return !!mounts[s.activePlaneIdx]?.engine[0];
}
export function enginePoint(s: Flight, out: T.Vector3, side = s.aircraftDamage.left < s.aircraftDamage.right ? -1 : 1) {
  const [x,y,z] = (mounts[s.activePlaneIdx] ?? mounts[0]).engine;
  rotation.set(-s.planePitch,s.planeYaw,-s.planeRoll);
  return out.set(side*x,y,z).applyEuler(rotation).add(s.planePos);
}

// Both wing vortices share a single strip buffer. Older samples remain
// in world space during a bank, fading out over a quarter second.
export function createVortices() {
  const capacity=36;
  const positions=new T.BufferAttribute(new Float32Array(capacity*12),3);
  const colors=new T.BufferAttribute(new Float32Array(capacity*16).fill(1),4);
  const age=new Float32Array(capacity);
  const indices:number[]=[];
  for(let i=0;i<capacity-1;i++) for(const j of [4*i,4*i+2])
    indices.push(j,j+1,j+4,j+4,j+1,j+5);
  const geometry=new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',positions.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('color',colors.setUsage(T.DynamicDrawUsage));
  const ribbon=new T.Mesh(geometry,new T.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, side:T.DoubleSide, color:0xe1f6ff,
  }));
  ribbon.material.forceSinglePass=true;
  ribbon.frustumCulled=false;
  ribbon.visible=false;
  const last=new T.Vector3(), vertex=new T.Vector3();
  let count=0, slot=-1;
  function update(s: Flight & {planeSpeed:number}, dt:number, active:boolean) {
    const tip=mounts[s.activePlaneIdx]?.tip;
    const speed=T.MathUtils.smoothstep(s.planeSpeed,27,54);
    if(!active || !tip || !speed || s.aircraftDamage.state!=='sound'){
      ribbon.visible=false;
      count=0;
      return;
    }
    if(slot!==s.activePlaneIdx || last.distanceToSquared(s.planePos)>144) count=0;
    last.copy(s.planePos);
    slot=s.activePlaneIdx;
    count=Math.min(count+1,capacity);
    positions.array.copyWithin(12,0,(count-1)*12);
    age.copyWithin(1,0,count-1);
    age[0]=0;
    rotation.set(-s.planePitch,s.planeYaw,-s.planeRoll);
    for(let j=0;j<4;j++){
      vertex.set((j<2?-1:1)*tip[0]+(j%2 ? .045 : -.045),tip[1],tip[2]).applyEuler(rotation).add(s.planePos);
      positions.setXYZ(j,vertex.x,vertex.y,vertex.z);
    }
    const strength=speed*(.16+.36*Math.abs(Math.sin(s.planeRoll)));
    for(let i=0;i<count;i++){
      if(i) age[i]+=dt;
      const opacity=strength*Math.max(0,1-age[i]/.26)**2;
      for(let j=0;j<4;j++) colors.setW(4*i+j,opacity);
      if(!opacity){count=i+1;break;}
    }
    geometry.setDrawRange(0,(count-1)*12);
    positions.needsUpdate=colors.needsUpdate=true;
    ribbon.visible=count>1;
  }
  return {ribbon,update,dispose(){geometry.dispose();ribbon.material.dispose();}};
}
