import {streetCaster} from '../game/streetSun';
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crossingCue, signalAspect, trafficClock } from '../game/traffic';

// All four corners of a junction share one display, redrawn on whole
// seconds or changes of aspect. The layout faces across each zebra crossing.
function makeDisplay(){
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=192;
  const pen=canvas.getContext('2d')!;
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  let previous='',remaining=-1;
  function update(z:number){
    const {state,seconds}=crossingCue(z,trafficClock.seconds);
    if(state===previous && seconds===remaining)return;
    previous=state;
    remaining=seconds;
    const walk=state==='WALK';
    const color=walk?'#62ffd4':state==='WAIT'?'#ff5743':'#ffbf48';
    pen.fillStyle='#060e16';
    pen.fillRect(0,0,256,192);
    pen.strokeStyle='#7d8d97';
    pen.lineWidth=4;
    pen.strokeRect(3,3,250,186);
    pen.fillStyle=pen.strokeStyle=color;
    pen.lineWidth=12;
    pen.lineCap='round';
    pen.beginPath();
    if(walk){
      pen.arc(60,34,12,0,2*Math.PI);
      pen.fill();
      pen.beginPath();
      pen.moveTo(56,53);pen.lineTo(50,79);pen.lineTo(26,108);
      pen.moveTo(50,79);pen.lineTo(72,91);pen.lineTo(82,111);
      pen.moveTo(22,78);pen.lineTo(33,56);pen.lineTo(52,54);
      pen.lineTo(74,70);pen.lineTo(91,70);
    } else {
      for(let f=0;f<4;f++){
        pen.moveTo(34+15*f,70);pen.lineTo(34+15*f,[39,26,31,44][f]);
      }
      pen.moveTo(40,91);pen.lineTo(17,66);
      pen.fillRect(28,61,57,29);
      pen.moveTo(79,85);pen.arc(55,85,24,0,Math.PI);
      pen.fill();
    }
    pen.stroke();
    pen.textAlign='center';
    pen.font='bold 98px monospace';
    pen.fillText(String(seconds).padStart(2,'0'),174,106,126);
    pen.font='900 54px sans-serif';
    pen.fillText(state,128,171,223);
    texture.needsUpdate=true;
  }
  return {texture,update};
}

export function CrosswalkDisplays({z}:{z:number}){
  const panel=useMemo(makeDisplay,[]);
  const [cases,faces]=useMemo(()=>{
    const metal:THREE.BufferGeometry[]=[],glass:THREE.BufferGeometry[]=[];
    for(const side of [-1,1])for(const end of [-1,1]){
      const x=19.5*side,d=11.5*end;
      if(side!==end){
        metal.push(new THREE.CylinderGeometry(.091,.13,3.1,10).translate(x,1.55,d));
        metal.push(new THREE.CylinderGeometry(.22,.27,.53,10).translate(x,.265,d));
      }
      metal.push(new THREE.BoxGeometry(.35,.91,1.16).translate(x-.36*side,2.61,d));
      metal.push(new THREE.BoxGeometry(.53,.055,1.18).translate(x-.46*side,3.08,d));
      glass.push(new THREE.PlaneGeometry(1.06,.795).rotateY(-side*Math.PI/2).translate(x-.54*side,2.61,d));
    }
    return [mergeGeometries(metal),mergeGeometries(glass)];
  },[]);
  useEffect(()=>()=>panel.texture.dispose(),[panel]);
  useFrame(()=>panel.update(z));
  return <>
    <mesh geometry={cases} onUpdate={streetCaster} castShadow><meshStandardMaterial color="#263643" metalness={.57} roughness={.39}/></mesh>
    <mesh geometry={faces}><meshBasicMaterial map={panel.texture} toneMapped={false}/></mesh>
  </>;
}

// Batch four housings and twelve hooded lenses per intersection. Each
// vertex stores a channel for its aspect, selected by a single RGB tint.
export function AvenueSignals({z}:{z:number}){
  const [frames,lenses]=useMemo(()=>{
    const steel:THREE.BufferGeometry[]=[],glass:THREE.BufferGeometry[]=[];
    for(const side of [-1,1]){
      const depth=11.5*side;
      for(const support of [13.1,15.5]){
        steel.push(new THREE.BoxGeometry(.09,.48,.12).translate(support*side,7.66,depth));
      }
      for(const offset of [4.2,10.6]){
        const x=(19.5-offset)*side;
        steel.push(new THREE.BoxGeometry(.59,1.49,.32).translate(x,6.68,depth));
        for(let i=0;i<3;i++){
          const y=7.13-i*.45;
          const lens=new THREE.CircleGeometry(.176,20);
          const rgb=new Float32Array(lens.attributes.position.count*3);
          for(let n=0;n<rgb.length;n+=3){
            const color=i===0?[1,.01,.008]:i===1?[.98,.54,.005]:[.008,1,.43];
            rgb.set(color,n);
          }
          lens.setAttribute('color',new THREE.BufferAttribute(rgb,3));
          lens.setAttribute('aspect',new THREE.BufferAttribute(new Float32Array(lens.attributes.position.count).fill(i),1));
          glass.push(lens.rotateY(side===1?0:Math.PI).translate(x,y,depth+side*.17));
          steel.push(new THREE.CylinderGeometry(.212,.212,.25,14,1,true,-Math.PI/2,Math.PI)
            .rotateX(-Math.PI/2).translate(x,y,depth+side*.28));
          steel.push(new THREE.TorusGeometry(.19,.018,5,20).translate(x,y,depth+side*.17));
        }
      }
    }
    return [mergeGeometries(steel),mergeGeometries(glass)];
  },[]);
  const material=useMemo(()=>{
    const active={value:0};
    const mat=new THREE.MeshBasicMaterial({vertexColors:true});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.uAspect=active;
      shader.vertexShader='attribute float aspect; uniform float uAspect;\n'+shader.vertexShader.replace('#include <color_vertex>',`
        #include <color_vertex>
        vColor.rgb*=abs(aspect-uAspect)<.5 ? 3.4 : .035;
      `);
    };
    return {mat,active};
  },[]);
  useFrame(()=>{
    const aspect=signalAspect(z,trafficClock.seconds);
    material.active.value=aspect==='green'?2:aspect==='amber'?1:0;
  });
  useEffect(()=>()=>material.mat.dispose(),[material]);
  return <>
    <mesh geometry={frames} onUpdate={streetCaster} castShadow><meshStandardMaterial side={THREE.DoubleSide} color="#243140" metalness={.49} roughness={.34}/></mesh>
    <mesh geometry={lenses} material={material.mat}/>
  </>;
}
