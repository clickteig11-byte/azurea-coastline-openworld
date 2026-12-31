import * as T from 'three';
import type { HumanoidRig } from './humanoid';

type Palm = { axis:T.Vector3; inward:T.Vector3; flat:T.Vector3 };
type Grip = { palms:Map<T.Bone,Palm>; shapes:number[][]; relaxed:Map<T.Bone,T.Quaternion> };
const cache = new WeakMap<HumanoidRig,Grip>();

// Clones of a crowd model share bind data. Only the influence weights
// and bone references belong to an individual character.
const prepared=new WeakMap<T.BufferGeometry,{geometry:T.BufferGeometry; palms:Map<number,Palm>}>();

// Some imported avatars end at the wrist. Build a relative curl morph once,
// from their own bind pose, without moving sleeves or changing shared geometry.
function prepare(rig:HumanoidRig) {
  const grip:Grip={palms:new Map(),shapes:[],relaxed:new Map()};
  cache.set(rig,grip);
  if (['LeftHand','RightHand'].some(key=>rig.joints[key]?.bone.children.some(c=>(c as T.Bone).isBone))) return grip;
  rig.model.traverse(node=>{
    if (!(node instanceof T.SkinnedMesh) || node.geometry.morphAttributes.position) return;
    const {skinIndex,skinWeight,position}=node.geometry.attributes;
    if(!skinIndex || !skinWeight) return;
    const {bones,boneInverses}=node.skeleton;
    const source=node.geometry;
    const cached=prepared.get(source);
    if(cached){
      node.geometry=cached.geometry;
      node.updateMorphTargets();
      grip.shapes.push(node.morphTargetInfluences!);
      for(const [index,palm] of cached.palms) grip.palms.set(bones[index],palm);
      return;
    }
    const palms=new Map<number,Palm>();
    const bind=(i:number)=>new T.Vector3().setFromMatrixPosition(boneInverses[i].clone().invert());
    let offsets:Float32Array|undefined, folded:Float32Array|undefined;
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
      // For open palms the hand plane can differ from the forearm frame.
      // Estimate its thin axis from the uncurled distal vertices.
      const across=new T.Vector3().crossVectors(axis,inward);
      let xx=0,xy=0,yy=0;
      const p=new T.Vector3(), diff=new T.Vector3();
      for(let i=0;i<position.count;i++) {
        if(skinIndex.getX(i)!==index) continue;
        p.fromBufferAttribute(position,i).applyMatrix4(node.bindMatrix).sub(origin);
        const along=p.dot(axis)/length;
        if(along<.12 || along>1.12 || p.length()>length*1.18) continue;
        if(along>.36 && skinWeight.getX(i)>.65){
          const x=p.dot(inward),y=p.dot(across);
          xx+=x*x; xy+=x*y; yy+=y*y;
        }
        const angle=Math.min(3.34,Math.max(0,along-.28)*7.45);
        const radius=.139-p.dot(inward)/length*.65;
        diff.copy(axis).multiplyScalar(Math.min(.28,along)+radius*Math.sin(angle)-along)
          .addScaledVector(inward,radius*(1-Math.cos(angle)))
          .multiplyScalar(length*skinWeight.getX(i));
        diff.applyMatrix3(inverseLinear.getNormalMatrix(node.bindMatrix).transpose());
        offsets ??= new Float32Array(position.count*3);
        diff.toArray(offsets,i*3);
        // Taper the fused fingertips into the palm when a separate articulated
        // grip takes over. Keep the proximal wrist and original skin weights.
        folded ??= new Float32Array(position.count*3);
        const fade=T.MathUtils.smoothstep(along,.12,.30);
        diff.copy(axis).multiplyScalar(.12*length).sub(p)
          .multiplyScalar(fade*skinWeight.getX(i))
          .applyMatrix3(inverseLinear.getNormalMatrix(node.bindMatrix).transpose());
        diff.toArray(folded,i*3);
      }
      const tilt=.5*Math.atan2(-2*xy,yy-xx);
      const flat=inward.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(across,Math.sin(tilt));
      const palm={flat:flat.transformDirection(boneInverses[index]),axis:axis.clone().transformDirection(boneInverses[index]),
        inward:inward.clone().transformDirection(boneInverses[index])};
      grip.palms.set(bone,palm);
      palms.set(index,palm);
    }
    if(!offsets || !folded) return;
    const geometry=node.geometry=node.geometry.clone();
    prepared.set(source,{geometry,palms});
    geometry.morphTargetsRelative=true;
    geometry.morphAttributes.position=[new T.BufferAttribute(offsets,3),new T.BufferAttribute(folded,3)];
    node.updateMorphTargets();
    grip.shapes.push(node.morphTargetInfluences!);
  });
  // Calibrate in the forearm frame once. The fingers follow the elbow
  // through a stride and the palm faces the thigh instead of the camera.
  for(const side of ['Right','Left']){
    const wrist=rig.joints[side+'Hand'], elbow=rig.joints[side+'ForeArm'];
    const palm=grip.palms.get(wrist?.bone);
    if(!palm || !elbow || wrist.bone.parent!==elbow.bone) continue;
    const axis=wrist.bone.position.clone().normalize();
    const inward=new T.Vector3(side==='Left'?-1:1,0,0).applyQuaternion(local.copy(elbow.basis).invert());
    inward.addScaledVector(axis,-axis.dot(inward)).normalize();
    if(axis.lengthSq()<.9 || inward.lengthSq()<.9) continue;
    basis(palm.axis,palm.inward,local).invert();
    basis(axis,inward,rot).multiply(local);
    grip.relaxed.set(wrist.bone,wrist.rest.clone().slerp(rot,.94));
  }
  return grip;
}

const inverseLinear=new T.Matrix3();
const frame=new T.Matrix4(), z=new T.Vector3(), rot=new T.Quaternion(), local=new T.Quaternion();
function basis(axis:T.Vector3,normal:T.Vector3,out:T.Quaternion) {
  return out.setFromRotationMatrix(frame.makeBasis(axis,normal,z.crossVectors(axis,normal)));
}
export function posePalm(rig:HumanoidRig,bone:T.Bone,tangent:T.Vector3,normal:T.Vector3,weight:number,open=false) {
  const grip=cache.get(rig)??prepare(rig);
  for(const shape of grip.shapes){
    shape[0]=open ? .06*weight : weight;
    shape[1]=0;
  }
  const palm=grip.palms.get(bone);
  if(!palm || !bone.parent) return;
  basis(palm.axis,open?palm.flat:palm.inward,local).invert();
  basis(tangent,normal,rot).multiply(local);
  bone.parent.getWorldQuaternion(local).invert();
  bone.quaternion.slerp(local.multiply(rot),weight);
}
export function relaxPalm(rig:HumanoidRig,dt:number,detail=false,gait=0,run=0,weight=0) {
  const grip=cache.get(rig) ?? (detail ? prepare(rig) : undefined);
  if(!grip?.palms.size) return;
  const curl=(.26+.22*gait+.34*run)*weight;
  const blend=1-Math.exp(-18*dt);
  for(const shape of grip.shapes){
    shape[0]+=(curl-shape[0])*blend;
    shape[1]=0;
  }
  for(const side of ['Right','Left']) {
    const joint=rig.joints[side+'Hand'];
    if(!joint) continue;
    const neutral=grip.relaxed.get(joint.bone);
    joint.bone.quaternion.slerp(neutral ? local.copy(joint.rest).slerp(neutral,weight) : joint.rest,blend);
  }
}

export function separateFingers(rig:HumanoidRig){
  const grip=cache.get(rig);
  if(!grip || grip.palms.size<2 || !grip.shapes.length) return false;
  for(const shape of grip.shapes){
    shape[0]=0;
    shape[1]=1;
  }
  return true;
}
