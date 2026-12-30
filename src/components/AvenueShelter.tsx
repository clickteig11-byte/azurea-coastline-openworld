import {streetCaster} from '../game/streetSun';
import { lightActor } from '../game/actorLighting';
import * as THREE from 'three';
import { useEffect, useMemo } from 'react';
import { stops } from '../game/traffic';
import { MarinaBatch } from './MarinaSki';

// Both sides of the glass totem use the same street guide. Distances on
// the diagram are schematic, but the labels follow the actual cab stops.
export function avenueGuide() {
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=896;
  const c=canvas.getContext('2d')!;
  const ink='#09283c', aqua='#5dfad5', paper='#f3f4e8';
  const rect=(x:number,y:number,w:number,h:number,color:string)=>{
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  };
  const label=(value:string,x:number,y:number,size:number,color:string)=>{
    c.font='bold '+size+'px sans-serif';
    c.fillStyle=color;
    c.fillText(value,x,y,480-x);
  };
  rect(0,0,512,896,ink);
  rect(0,0,512,12,aqua);
  label('AZUREA   /   CITY GUIDE',34,63,26,aqua);
  label('Grand Central',30,130,56,paper);
  rect(0,161,512,635,paper);
  rect(62,205,13,545,'#067e79');
  const ordered=[...stops].sort((a,b)=>a.z-b.z);
  ordered.forEach(({name},i)=>{
    const y=205+i*545/(ordered.length-1);
    c.beginPath();
    c.arc(68,y,15,0,2*Math.PI);
    c.fillStyle=ink;
    c.fill();
    c.beginPath();
    c.arc(68,y,8,0,2*Math.PI);
    c.fillStyle=i===0 || i===ordered.length-1 ? '#ff963b' : paper;
    c.fill();
    label(name,112,y+12,34,ink);
  });
  label('CYBERCAB',35,858,36,aqua);
  label('PICKUP STOPS',270,856,24,paper);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

export function ShelterBench({side}:{side:number}) {
  const geometry=useMemo(()=>{
    const batch=new MarinaBatch();
    const steel='#283746';
    for(const z of [-1.55,.55]){
      batch.box(steel,[-.42,.3,z],[.16,.52,.12]);
      batch.box(steel,[-.42,.08,z],[.48,.08,.22]);
      batch.box(steel,[-.42,.521,z],[.61,.07,.12]);
      batch.box(steel,[-.696,.794,z],[.07,.53,.09]);
    }
    for(let i=0;i<5;i++) batch.box(i%2?'#af643b':'#c7824e',[-.67+i*.125,.593,-.5],[.108,.075,2.8]);
    for(let i=0;i<3;i++) batch.box('#b87647',[-.65,.795+.117*i,-.5],[.07,.102,2.8]);
    batch.box(steel,[.1,.17,2.45*side],[1.16,.32,.19]);
    batch.box('#536472',[.1,.08,2.45*side],[1.46,.09,.35]);
    return batch.finish();
  },[side]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} onUpdate={streetCaster} castShadow receiveShadow>
    <meshStandardMaterial vertexColors roughness={.64} onUpdate={lightActor}/>
  </mesh>;
}

// Layer soft, stationary contact shading on flat ground, including on
// devices without shadow maps. Width and depth refer to the outer fade.
export function GroundShade({width,depth,y,kind}:{width:number;depth:number;y:number;kind:'dock'|'shelter'|'tree'}) {
  const map=useMemo(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=128;
    const c=canvas.getContext('2d')!;
    const spot=(x:number,z:number,w:number,d:number,opacity:number)=>{
      c.save();
      c.translate(x,z);
      c.scale(w,d);
      const g=c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,'rgba(0,0,0,'+opacity+')');
      g.addColorStop(.55,'rgba(0,0,0,'+opacity*.6+')');
      g.addColorStop(1,'rgba(0,0,0,0)');
      c.fillStyle=g;
      c.fillRect(-1,-1,2,2);
      c.restore();
    };
    if(kind==='dock'){
      c.filter='blur(6px)';
      c.fillStyle='rgba(0,0,0,.64)';
      c.fillRect(16,18,96,92);
      c.filter='none';
    } else if(kind==='shelter'){
      spot(64,64,64,64,.35);
      spot(53,56,19,34,.62);
      spot(66,105,29,8,.52);
    } else {
      spot(64,64,63,63,.33);
      spot(64,64,23,23,.65);
    }
    return new THREE.CanvasTexture(canvas);
  },[kind]);
  useEffect(()=>()=>map.dispose(),[map]);
  // Damageable props can tip over. Fade the footprint as the base tilts.
  return <mesh position-y={y} rotation-x={-Math.PI/2} onBeforeRender={function(this:THREE.Mesh){
    const upright=Math.abs(this.matrixWorld.elements[9]);
    (this.material as THREE.MeshBasicMaterial).opacity=THREE.MathUtils.smoothstep(upright,.999,.99999);
  }}>
    <planeGeometry args={[width,depth]}/>
    <meshBasicMaterial map={map} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1}/>
  </mesh>;
}
