import { liveUniforms } from '../game/liveUniforms';
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { animateHumanoid, createHumanoidRig, type HumanoidRig } from '../game/humanoid';
import { COASTAL_CHARACTERS } from '../game/store';
import { harborFragment, harborSkyline } from './HarborSkyline';

export const leads = ['CHLOE_REED_BASE', 'LOLA_QUINN_STREET'] as const;

function Backdrop() {
  const uniforms = useMemo(() => ({
    city: { value: harborSkyline() }, t: {value: 0}, aspect: {value: 1},
  }), []);
  useEffect(() => () => uniforms.city.value.dispose(), [uniforms]);
  useFrame(({size, clock}) => {
    uniforms.t.value=clock.elapsedTime;
    uniforms.aspect.value=size.width / size.height;
  });
  return <mesh frustumCulled={false} renderOrder={-100}>
    <planeGeometry args={[2, 2]} />
    <shaderMaterial depthWrite={false} depthTest={false} onUpdate={liveUniforms(uniforms)}
      vertexShader="varying vec2 uv0; void main(){uv0=uv; gl_Position=vec4(position.xy,1.,1.);}"
      fragmentShader={harborFragment} />
  </mesh>;
}

function Actor({ index, selected }: {index:number; selected:boolean}) {
  const mount = useRef<THREE.Group>(null);
  const rig = useRef<HumanoidRig | null>(null);
  const weight = useRef(Number(selected));
  const {invalidate} = useThree();
  useEffect(() => {
    const group=mount.current!;
    let disposed=false;
    const spec=COASTAL_CHARACTERS[leads[index]];
    new GLTFLoader().load(spec.url, ({scene}) => {
      if(disposed) return;
      scene.traverse(child=>{
        if(!(child instanceof THREE.Mesh)) return;
        const mat=child.material as THREE.MeshStandardMaterial;
        mat.metalnessMap=mat.roughnessMap=null;
        mat.roughness=.79;
        mat.metalness=0;
      });
      const left=scene.getObjectByName('mixamorigLeftArm');
      const right=scene.getObjectByName('mixamorigRightArm');
      if(left && right){
        const across=left.getWorldPosition(new THREE.Vector3()).sub(right.getWorldPosition(new THREE.Vector3()));
        scene.rotation.y=Math.atan2(across.z,across.x);
      }
      const box=new THREE.Box3().setFromObject(scene);
      const scale=1.72/(box.max.y-box.min.y);
      scene.scale.setScalar(scale);
      scene.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-scale);
      scene.position.y=-box.min.y*scale;
      const wrapper=new THREE.Group();
      wrapper.add(scene);
      rig.current=createHumanoidRig(wrapper,scene,[],'feminine');
      group.add(wrapper);
      invalidate();
    });
    return ()=>{
      disposed=true;
      group.traverse(child=>{
        if(!(child instanceof THREE.Mesh)) return;
        child.geometry.dispose();
        for(const map of Object.values(child.material)) if(map instanceof THREE.Texture) map.dispose();
        child.material.dispose();
        if(child instanceof THREE.SkinnedMesh) child.skeleton.dispose();
      });
      group.clear();
    };
  },[index,invalidate]);
  useFrame(({size, viewport,clock,pointer},delta)=>{
    if(!rig.current || !mount.current) return;
    const s=index===0?-1:1;
    const portrait=size.width/size.height < 1;
    const w=weight.current=THREE.MathUtils.damp(weight.current,Number(selected),6,delta);
    const time=clock.elapsedTime+index*1.6;
    const top=1.72, scale=viewport.height * (portrait ? .51 : Math.min(1.09,viewport.aspect*.76)) * (.88+.12*w);
    const x=portrait ? .5+s*.195 : .732+s*Math.min(.155,.2/viewport.aspect);
    mount.current.position.set(viewport.width*(x-.5)-.012*pointer.x,viewport.height*((portrait?.41:.38)-.062*(1-w))-top*scale,w*.48);
    mount.current.scale.setScalar(scale);
    mount.current.rotation.y=s*(.44-.28*w)+.046*pointer.x;
    animateHumanoid(rig.current,{dt:Math.min(.05,delta),time,phase:time*.4,speed:0,lookYaw:-s*.16+.12*pointer.x,lookPitch:pointer.y*.08});
  });
  return <group ref={mount}/>;
}

export function TitleScene({lead, freeze}:{lead:number;freeze:boolean}) {
  return <Canvas orthographic camera={{zoom:560,position:[0,0,5],near:.1,far:20}}
    frameloop={freeze?'demand':'always'} dpr={[1,1.35]} gl={{antialias:true,alpha:false}}>
    <Backdrop/>
    <hemisphereLight intensity={1.62} color="#ffe3ef" groundColor="#b48bc0"/>
    <directionalLight position={[2,4,4]} intensity={2.38} color="#fff0d4"/>
    <directionalLight position={[-3,1,-2]} intensity={5.4} color="#ff865b"/>
    <directionalLight position={[4,1,-3]} intensity={4.7} color="#f34b98"/>
    <Actor index={0} selected={lead===0}/>
    <Actor index={1} selected={lead===1}/>
  </Canvas>;
}
