import * as T from 'three';
import type { HumanoidRig } from './humanoid';

type Palm = { axis:T.Vector3; inward:T.Vector3 };
type Grip = { palms:Map<T.Bone,Palm>; shapes:number[][] };
const cache = new WeakMap<HumanoidRig,Grip>();

// Some imported avatars end at the wrist. Build a relative curl morph once,
// from their own bind pose, without moving sleeves or changing shared geometry.
function prepare(rig:HumanoidRig) {
  const grip:Grip={palms:new Map(),shapes:[]};
  cache.set(rig,grip);
  if (rig.joints.LeftHand?.bone.children.some(c=>(c as T.Bone).isBone)) return grip;
  rig.model.traverse(node=>{
    if (!(node instanceof T.SkinnedMesh) || node.geometry.morphAttributes.position) return;
    const {skinIndex,skinWeight,position}=node.geometry.attributes;
    if(!skinIndex || !skinWeight) return;
    const {bones,boneInverses}=node.skeleton;
    const bind=(i:number)=>new T.Vector3().setFromMatrixPosition(boneInverses[i].clone().invert());
    let offsets:Float32Array|undefined;
    for(const [side,other] of [['Right','Left'],['Left','Right']]) {
      const bone=rig.joints[side+'Hand']?.bone;
      const index=bones.indexOf(bone), fore=bones.indexOf(rig.joints[side+'ForeArm']?.bone);
      const opposite=bones.indexOf(rig.joints[other+'Hand']?.bone);
      if(Math.min(index,fore,opposite)<0) continue;
      const origin=bind(index), axis=origin.clone().sub(bind(fore));
      const length=axis.length();
      if(length<1e-5) continue;
      axis.normalize();
      // The lead characters have angled wrists. Infer the finger direction
      // from the distal hand vertices instead of extending the forearm.
      const average=new T.Vector3(), sample=new T.Vector3();
      for(let i=0;i<position.count;i++) {
        if(skinIndex.getX(i)!==index || skinWeight.getX(i)<.65) continue;
        sample.fromBufferAttribute(position,i).applyMatrix4(node.bindMatrix).sub(origin);
        if(sample.dot(axis)>.44*length && sample.length()<1.1*length) average.add(sample);
      }
      if(average.lengthSq()>.00001) axis.copy(average).normalize();
      const inward=bind(opposite).sub(origin);
      inward.addScaledVector(axis,-axis.dot(inward)).normalize();
      if(inward.lengthSq()<.9) continue;
      const p=new T.Vector3(), diff=new T.Vector3();
      for(let i=0;i<position.count;i++) {
        if(skinIndex.getX(i)!==index) continue;
        p.fromBufferAttribute(position,i).applyMatrix4(node.bindMatrix).sub(origin);
        const along=p.dot(axis)/length;
        if(along<.28 || along>1.12 || p.length()>length*1.18) continue;
        const angle=Math.min(3.34,(along-.28)*7.45);
        const radius=.139-p.dot(inward)/length*.65;
        diff.copy(axis).multiplyScalar(.28+radius*Math.sin(angle)-along)
          .addScaledVector(inward,radius*(1-Math.cos(angle)))
          .multiplyScalar(length*skinWeight.getX(i));
        diff.applyMatrix3(inverseLinear.getNormalMatrix(node.bindMatrix).transpose());
        offsets ??= new Float32Array(position.count*3);
        diff.toArray(offsets,i*3);
      }
      grip.palms.set(bone,{axis:axis.clone().transformDirection(boneInverses[index]),
        inward:inward.clone().transformDirection(boneInverses[index])});
    }
    if(!offsets) return;
    const geometry=node.geometry=node.geometry.clone();
    geometry.morphTargetsRelative=true;
    geometry.morphAttributes.position=[new T.BufferAttribute(offsets,3)];
    node.updateMorphTargets();
    grip.shapes.push(node.morphTargetInfluences!);
  });
  return grip;
}

const inverseLinear=new T.Matrix3();
const frame=new T.Matrix4(), z=new T.Vector3(), rot=new T.Quaternion(), local=new T.Quaternion();
function basis(axis:T.Vector3,normal:T.Vector3,out:T.Quaternion) {
  return out.setFromRotationMatrix(frame.makeBasis(axis,normal,z.crossVectors(axis,normal)));
}
export function posePalm(rig:HumanoidRig,bone:T.Bone,tangent:T.Vector3,normal:T.Vector3,weight:number) {
  const grip=cache.get(rig)??prepare(rig);
  for(const shape of grip.shapes) shape[0]=weight;
  const palm=grip.palms.get(bone);
  if(!palm || !bone.parent) return;
  basis(palm.axis,palm.inward,local).invert();
  basis(tangent,normal,rot).multiply(local);
  bone.parent.getWorldQuaternion(local).invert();
  bone.quaternion.slerp(local.multiply(rot),weight);
}
export function relaxPalm(rig:HumanoidRig,dt:number) {
  const grip=cache.get(rig);
  if(!grip) return;
  for(const shape of grip.shapes) shape[0]*=Math.exp(-20*dt);
  for(const side of ['Right','Left']) {
    const joint=rig.joints[side+'Hand'];
    if(joint) joint.bone.quaternion.slerp(joint.rest,1-Math.exp(-18*dt));
  }
}
