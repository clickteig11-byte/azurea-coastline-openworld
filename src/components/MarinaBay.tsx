import {outfitPier,pierSign} from './PierOutfitter';
import {leanOnCounter} from '../game/counterPose';
import {streetCaster} from '../game/streetSun';
import { poseSkiRider, REPLAY_SEAT_Z } from '../game/skiRider';
import { dressResident } from '../game/wardrobe';
import { nightGlow } from '../game/actorLighting';
import { GroundShade } from './AvenueShelter';
import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { rentalDetail, baySprint, exitDirection, PRECISION_RADIUS, BERTH, course, GATE_HALF_WIDTH, DOCK_Y, DOCKS, JET_SKI, KIOSK } from '../game/marina';
import { getTerrainHeight, getWaveHeight, sampleHullBuoyancy } from '../game/worldMath';
import { registerWorldSection } from '../game/worldDamage';
import { humanoidYaw, createHumanoidRig, animateHumanoid } from '../game/humanoid';
import { COASTAL_CHARACTERS, simState } from '../game/store';
import { FootContact, contactSun } from '../game/footContact';
import { createShadowTexture, createBoardwalkWoodPBR } from './Textures';
import { MarinaBatch, MarinaSki, manta } from './MarinaSki';
import { CoastalPalm } from './BotanicalFoliage';

const cream = '#fff1cf', dark = '#152637', teal = '#08747b', coral = '#ef5838', steel = '#b8c3c2';
const pi = Math.PI;
type Point = [number,number,number];

// Project a single linear light atlas over the deck and fixed fittings.
function pierLighting() {
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=512;
  const c=canvas.getContext('2d')!;
  c.fillStyle='#000';
  c.fillRect(0,0,256,512);
  c.globalCompositeOperation='lighter';
  function glow(x:number,z:number,w:number,d:number,color:string) {
    c.save();
    c.translate((x-80)*6,(z-275)*8);
    c.scale(w*6,d*8);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);
    g.addColorStop(1,'#000');
    c.fillStyle=g;
    c.fillRect(-1,-1,2,2);
    c.restore();
  }
  const map=new THREE.CanvasTexture(canvas);
  map.flipY=false;
  const apply:THREE.MeshStandardMaterial['onBeforeCompile']=shader=>{
    shader.uniforms.uPier={value:map};
    shader.uniforms.uNight=nightGlow;
    shader.vertexShader='varying vec2 vPier;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vPier=((modelMatrix*vec4(transformed,1.)).xz-vec2(80.,275.))*vec2(6./256.,8./512.);
    `);
    shader.fragmentShader='varying vec2 vPier;uniform sampler2D uPier;uniform float uNight;\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(uNight>.005){
        vec3 localLight=texture2D(uPier,vPier).rgb;
        totalEmissiveRadiance+=localLight*uNight*(.045+diffuseColor.rgb*1.42);
      }
    `);
  };
  return {map,glow,apply};
}

function fittings() {
  const atlas=pierLighting();
  const kit = new MarinaBatch();
  const light = new MarinaBatch();
  // Deck plinths, rubbing strips, posts, mooring ropes and cleats.
  for (const {x,z,width,depth} of DOCKS) {
    kit.box('#695041',[x,.93,z],[width,.47,depth]);
    kit.box('#292f35',[x,.71,z],[width+.06,.18,depth+.04]);
    kit.box('#c99969',[x,1.19,z],[width+.015,.19,depth+.02]);
    for (let i=0; i<=Math.floor(depth/5); i++) for(const side of [-1,1]) {
      const px=x+side*(width*.5-.13), pz=z-depth/2+.2+i*(depth-.4)/Math.floor(depth/5);
      if (x===110 && pz>307 && pz<319 || x===94.7 && side===1 || x===116.3 && side===-1) continue;
      kit.rod('#66483a',[px,-.51,pz],.178,5.17);
      kit.rod('#eee7d7',[px,2.078,pz],.187,.20,undefined,.075);
      kit.rod(teal,[px,1.88,pz],.185,.17);
      for(let n=0;n<4;n++) kit.add(new THREE.TorusGeometry(.185,.021,6,12),'#d4b997',[px,1.51+n*.045,pz],[pi/2,0,0]);
      if(i%2===0) {
        kit.rod(dark,[px,2.19,pz],.09,.09);
        atlas.glow(px,pz,2.55,2.55,'#ffd079');
        light.rod(cream,[px,2.29,pz],.078,.15);
        kit.rod(dark,[px,2.39,pz],.098,.045);
      }
      if (x===110 && i>0 && (pz<307 || pz>325 && side<0)) {
        const end=pz-(depth-.4)/Math.floor(depth/5);
        kit.pipe('#c9a982',[[px,1.68,pz],[px,1.39,(pz+end)/2],[px,1.68,end]],.029);
      }
      if(x===110 && pz>318 || x===96) {
        kit.box(steel,[px,1.36,pz-1],[.16,.12,.11]);
        kit.rod(steel,[px,1.44,pz-1],.044,.49,[pi/2,0,0]);
        kit.rod(cream,[px+side*.31,.75,pz-.72],.125,.76);
        kit.pipe('#dbbd8a',[[px,1.42,pz-1],[px+side*.34,1.34,pz-.85],[px+side*.31,1.11,pz-.72]],.016);
      }
    }
  }

  const {x,z}=KIOSK;
  atlas.glow(x,z+2.12,4.2,3.15,'#ffd182');
  atlas.glow(x,z-.95,3.5,2.9,'#5ec8dc');
  light.box(cream,[x,4.105,z+1.86],[3.96,.047,.065]);
  // Recessed boathouse with glazed pegboard, counter, weatherboarding and folded standing-seam roof.
  kit.box('#163947',[x,2.81,z-2.28],[4.8,3,.12]);
  for(const side of [-1,1]) kit.box('#123840',[x+side*2.33,2.8,z-.94],[.09,2.96,2.7]);
  for(let i=0;i<18;i++){
    const color=['#238682','#26736e','#2d8380','#267a78'][i%4];
    const h=1.40+i*.166;
    for(const s of [-1,1]) kit.box(color,[x+2.33*s,h,z-.94],[.16,.157,2.7]);
    if(i<6) {
      kit.box(color,[x,h,z+2.17],[4.68,.156,.12]);
      for(const s of [-1,1]) kit.box(color,[x+s*2.32,h,z+1.24],[.16,.157,1.8]);
    }
  }
  for(const side of [-1,1]) {
    for(const depth of [-2.23,.41,2.17]) kit.box(cream,[x+side*2.34,2.83,z+depth],[.19,3.1,.19]);
    kit.box('#29878c',[x+side*1.43,4.78,z],[3.02,.14,5.84],[0,0,-side*.31]);
    kit.box(cream,[x+side*1.43,4.68,z+2.93],[3.04,.18,.14],[0,0,-side*.31]);
    for(let j=0;j<18;j++) kit.box('#155e67',[x+side*1.43,4.88,z-2.85+j*.33],[3,.042,.042],[0,0,-side*.31]);
  }
  kit.box('#18818b',[x,5.287,z],[.21,.14,5.91]);
  kit.box('#1a544e',[x,4.24,z],[4.86,.22,4.57]);
  // Keep the contact plane at 2.46 m across the four teak boards.
  kit.box('#512d22',[x,2.365,z+2.18],[5.15,.13,.75]);
  ['#bf8151','#ad6941','#b97848','#cc8856'].forEach((tone,i)=>{
    const depth=z+1.89875+i*.1875;
    kit.box(tone,[x,2.445,depth],[5.15,.03,.184]);
    for(let k=0;k<9;k++){
      const seed=9*i+k;
      kit.box(k%3?'#a66945':'#ce925e',[x+1.6*Math.sin(seed*51),2.46,depth+.018*(k-4)],
        [.68+.48*Math.cos(seed*22),.001,.002+k%3*.001],[0,.009*Math.sin(seed),0]);
    }
  });
  // Dock manifest, clip and pencil.
  const pad=x-.78;
  kit.box(dark,[pad,2.47,z+2.1],[.345,.02,.44]);
  kit.box(cream,[pad,2.483,z+2.1],[.31,.006,.404]);
  kit.box(steel,[pad,2.49,z+1.923],[.144,.012,.045]);
  for(let k=0;k<8;k++){
    kit.box(k?steel:teal,[pad,2.487,z+1.975+k*.038],[.275,.002,k?.004:.022]);
    if(k>0 && k<6)kit.box(dark,[pad-.065,2.489,z+1.966+k*.038],[.06+.03*Math.sin(k),.002,.007]);
  }
  kit.rod('#ffae23',[pad+.205,2.469,z+2.14],.009,.19,[pi/2,0,.15]);
  for(let i=0;i<3;i++){
    const px=x+.61+i*.13;
    kit.add(new THREE.TorusGeometry(.029,.004,5,14),steel,[px,2.466,z+2.16],[pi/2,0,0]);
    kit.rod([coral,'#ffb936',teal][i],[px,2.48,z+2.074],.02,.138,[pi/2,0,0]);
    kit.box(dark,[px,2.481,z+2.04],[.043,.04,.014]);
  }
  kit.box('#ae7144',[x,2.4,z-1.88],[4.6,.1,.55]);
  kit.rod(steel,[x,3.77,z-1.98],.025,4.61,[0,0,pi/2]);
  for(let i=0;i<9;i++) {
    const j=x+(i-4)*.48, h=3.18+.034*Math.sin(i*14), tone=[coral,coral,'#ffac26','#ffac26','#17bfb9'][i%5];
    kit.pipe(steel,[[j-.17,h+.24,z-1.9],[j,h+.346,z-1.9],[j+.17,h+.24,z-1.9]],.012);
    kit.pipe(steel,[[j,h+.34,z-1.9],[j,3.79,z-1.99],[j,3.73,z-2.05]],.011);
    kit.box(dark,[j,h,z-1.94],[.39,.55,.08]);
    for(const sign of [-1,1]){
      kit.box(tone,[j+sign*.108,h-.062,z-1.84],[.198,.46,.132]);
      kit.box(tone,[j+sign*.118,h+.196,z-1.84],[.112,.25,.122],[0,0,-sign*.23]);
      kit.box(cream,[j+sign*.133,h+.245,z-1.775],[.084,.052,.011],[0,0,-sign*.23]);
    }
    for(const level of [-.19,.008]){
      kit.box(dark,[j,h+level,z-1.764],[.434,.044,.028]);
      kit.box(steel,[j,h+level,z-1.744],[.08,.056,.019]);
      kit.box(dark,[j,h+level,z-1.73],[.046,.031,.012]);
    }
  }
  for(const side of [-1,1]) {
    const sx=x+side*2.23;
    // Butt adjacent arcs together so the stripes never fight the ring for depth.
    const hub:Point=[sx,1.81,z+2.35];
    for(let k=0;k<4;k++){
      const start=k*pi/2-.18;
      kit.add(new THREE.TorusGeometry(.35,.082,10,3,.36),cream,hub,[0,0,start]);
      kit.add(new THREE.TorusGeometry(.35,.082,10,8,pi/2-.36),coral,hub,[0,0,start+.36]);
    }
    kit.box(dark,[x+1.43*side,2.52,z+2.24],[.46,.14,.33]);
    const terminal=x+1.43*side;
    kit.box(dark,[terminal,2.69,z+2.24],[.42,.28,.06],[-.37,0,0]);
    kit.box('#146a70',[terminal,2.704,z+2.273],[.37,.23,.012],[-.37,0,0]);
    for(let i=0;i<3;i++){
      light.box(i===0?'#4cf6cb':'#8ad5df',[terminal-.03*i,2.768-.052*i,z+2.26+.02*i],[.26-i*.06,.015,.009],[-.37,0,0]);
    }
  }
  // Signal pennants across the jetty, with low-intensity bulbs on a sagging catenary.
  for(const z0 of [310,300,290]) {
    atlas.glow(110,z0,4.5,4.8,'#ffb259');
    kit.rod(dark,[107.47,2.87,z0],.048,3.17);
    kit.rod(dark,[112.53,2.87,z0],.048,3.17);
    kit.pipe(dark,[[107.47,4.41,z0],[110,3.96,z0],[112.53,4.41,z0]],.014);
    for(let i=0;i<13;i++) {
      const u=i-6, h=3.96+u*u*.0107;
      if (i%2===0) {
        light.add(new THREE.SphereGeometry(.053,8,6),cream,[110+u*.39,h-.066,z0]);
      } else kit.rod([teal,coral,'#ffbf3b'][i%3],[110+u*.39,h-.17,z0],.005,.34,[0,.2*i,.14],.177);
    }
  }
  // Juice stand terrace umbrellas, slatted tables & stools.
  for(const xx of [88.4,100.65,104.6]) {
    kit.rod(steel,[xx,2.66,311],.038,2.75);
    kit.rod('#ab7244',[xx,2.28,311],.67,.09);
    for(let i=0;i<12;i++){
      kit.add(new THREE.CylinderGeometry(.04,1.55,.6,1,1,true,pi*i/6,pi/6),i%2===0?cream:xx===100.65?teal:coral,[xx,3.85,311]);
      if(i%3===0) {
        const px=xx+Math.sin(i*pi/6),pz=311+Math.cos(i*pi/6);
        kit.rod(steel,[px,1.62,pz],.048,.62);
        kit.rod('#ba7750',[px,1.94,pz],.235,.085);
      }
    }
  }
  outfitPier(kit,light);
  return [kit.finish(),light.finish(),atlas] as const;
}

function Sign({position,yaw=0}:{position:Point;yaw?:number}) {
  const map=useMemo(()=>pierSign(!yaw),[yaw]);
  useEffect(()=>()=>map.dispose(),[map]);
  return <mesh position={position} rotation-y={yaw}>
    <boxGeometry args={[4.65,1.016,.13]}/>
    <meshStandardMaterial map={map} emissiveMap={map} emissive="white" emissiveIntensity={.34}/>
  </mesh>;
}

// A dockside course chart doubles as the returning rider's record board.
function SprintChart(){
  const chart=useMemo(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=1024;
    canvas.height=256;
    const ctx=canvas.getContext('2d')!;
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=4;
    let previous=NaN;
    function draw(best:number){
      if(previous===best)return;
      previous=best;
      ctx.fillStyle='#072636';
      ctx.fillRect(0,0,1024,256);
      ctx.strokeStyle='#d9b174';
      ctx.lineWidth=5;
      ctx.strokeRect(6,6,1012,244);
      ctx.fillStyle='#ffc269';
      ctx.font='bold 36px sans-serif';
      ctx.fillText('FREE RENTALS',40,58);
      ctx.fillStyle='#fff6da';
      ctx.font='italic 900 85px sans-serif';
      ctx.fillText('BAY SPRINT',34,149);
      ctx.fillStyle='#70f9eb';
      ctx.font='bold 40px sans-serif';
      ctx.fillText('Center a gate for +25',38,213);
      ctx.fillStyle='#ffd383';
      ctx.font='bold 34px sans-serif';
      ctx.fillText(Number.isFinite(best)?'BEST  '+best.toFixed(2)+'s':'SET A TIME',507,58,185);
      ctx.strokeStyle='#16495a';
      ctx.lineWidth=2;
      for(let i=0;i<7;i++)ctx.strokeRect(719+i*37,21,37,215);
      ctx.strokeStyle='#66e5d5';
      ctx.lineWidth=6;
      ctx.beginPath();
      for(const g of course)ctx.lineTo(736+(g.x-110)*1.26,218-(g.z-330)*1.33);
      ctx.stroke();
      course.forEach((g,i)=>{
        ctx.fillStyle=i===0?'#ffba39':i===course.length-1?'#ff6843':'#fff4dd';
        ctx.beginPath();
        ctx.arc(736+(g.x-110)*1.26,218-(g.z-330)*1.33,i===0?9:6,0,pi*2);
        ctx.fill();
      });
      map.needsUpdate=true;
    }
    draw(baySprint.best);
    return {map,draw};
  },[]);
  useEffect(()=>()=>chart.map.dispose(),[chart]);
  useFrame(()=>chart.draw(baySprint.best));
  return <mesh position={[KIOSK.x,1.87,KIOSK.z+2.29]}>
    <boxGeometry args={[3.08,.77,.08]}/>
    <meshStandardMaterial map={chart.map} emissiveMap={chart.map} emissive="white" emissiveIntensity={.46}/>
  </mesh>;
}

function Pontoon() {
  const [kit,lights,atlas]=useMemo(fittings,[]);
  const bulbs=useRef<THREE.MeshBasicMaterial>(null);
  useEffect(()=>()=>atlas.map.dispose(),[atlas]);
  useFrame(()=>{ bulbs.current!.color.setRGB(1,.8,.52).multiplyScalar(1+nightGlow.value*3); });
  const deck=useMemo(()=>{
    const map = createBoardwalkWoodPBR();
    map.repeat.set(1,1);
    map.anisotropy=8;
    return map;
  },[]);
  useEffect(()=>()=>deck.dispose(),[deck]);
  useLayoutEffect(()=>{
    const remove=registerWorldSection({
      owner:'Marina Bay',label:'Rental counter',material:'wood',permanent:true,hp:100,maxHp:100,
      center:new THREE.Vector3(KIOSK.x,2.76,KIOSK.z),halfSize:new THREE.Vector3(KIOSK.width/2,1.47,KIOSK.depth/2),
    });
    return ()=>{remove();};
  },[]);
  return <>
    <mesh onUpdate={streetCaster} geometry={kit} castShadow receiveShadow>
      <meshStandardMaterial vertexColors onBeforeCompile={atlas.apply} roughness={.68} side={THREE.DoubleSide}/>
    </mesh>
    <mesh geometry={lights}><meshBasicMaterial ref={bulbs} color="#ffe1aa" toneMapped={false}/></mesh>
    {DOCKS.map(({x,z,width,depth})=><mesh key={x} position={[x,DOCK_Y,z]} rotation-x={-pi/2} receiveShadow>
      <planeGeometry args={[width,depth]} ref={geo=>{
        if(!geo || geo.userData.tiled)return;
        geo.userData.tiled=true;
        const uv=geo.attributes.uv;
        for(let i=0;i<uv.count;i++)uv.setXY(i, uv.getX(i)*width/4,uv.getY(i)*depth/2.7);
      }}/>
      <meshStandardMaterial map={deck} onBeforeCompile={atlas.apply} bumpMap={deck} bumpScale={.041} roughness={.71}/>
    </mesh>)}
    <group position={[KIOSK.x,DOCK_Y,KIOSK.z]}>
      <GroundShade kind="dock" width={6.8} depth={7.2} y={.005}/>
    </group>
    <Sign position={[115.75,4.15,317.74]} />
    <Sign position={[115.75,3.74,312.29]} yaw={pi}/>
    {[[106,286],[114,290],[117,285],[101,290],[103,281],[118,277]].map(([x,z],i)=>
      <CoastalPalm key={x} position={[x,getTerrainHeight(x,z)-.35,z]} scale={.79+.09*(i%3)} yaw={i*1.42}/>)}
  </>;
}

function Local({model, at, yaw, size=1}:{model:string;at:Point;yaw:number;size?:number}) {
  const detail=model==='human_server' ? COASTAL_CHARACTERS.MARCUS_VANCE :
    model==='human_tourist' ? COASTAL_CHARACTERS.LOLA_QUINN_STREET : null;
  const {scene,animations}=useGLTF(detail?.url ?? '/models/'+model+'.glb',false);
  const actor=useMemo(()=>{
    const obj=clone(scene);
    if(detail){
      obj.rotation.y+=humanoidYaw(obj);
      obj.updateMatrixWorld(true);
      const bounds=new THREE.Box3().setFromObject(obj);
      const scale=detail.height/Math.max(.2,bounds.max.y-bounds.min.y);
      obj.scale.multiplyScalar(scale);
      obj.position.y-=bounds.min.y*scale;
    }
    obj.traverse(n=>{
      if(!(n instanceof THREE.Mesh)) return;
      n.castShadow=true;
      if(detail===COASTAL_CHARACTERS.MARCUS_VANCE && n.material instanceof THREE.MeshStandardMaterial){
        n.material=n.material.clone();
        dressResident(n.material,'#128d86');
      }
    });
    return obj;
  },[scene,detail]);
  useEffect(()=>()=>{
    if(detail===COASTAL_CHARACTERS.MARCUS_VANCE) actor.traverse(n=>{
      if(n instanceof THREE.Mesh && n.material instanceof THREE.MeshStandardMaterial) n.material.dispose();
    });
  },[actor,detail]);
  const person=model.startsWith('human_');
  const resident=useMemo(()=>{
    if(!person) return null;
    const wrapper=new THREE.Group();
    wrapper.add(actor);
    return createHumanoidRig(wrapper,actor,animations,model==='human_tourist'?'feminine':'athletic');
  },[actor,animations,person,model]);
  const contact=useMemo(()=>person?{soles:new FootContact(),map:createShadowTexture()}:null,[person]);
  useEffect(()=>()=>{contact?.soles.dispose();contact?.map.dispose();},[contact]);
  const greeting=useRef({armed:true,remaining:0,look:0});
  const root=useRef<THREE.Group>(null);
  useFrame(({clock,camera,gl},dt)=>{
    if(camera.position.distanceToSquared(root.current!.position)>150**2)return;
    if(resident) {
      const target=simState.mode==='BOAT'?simState.boatPos:simState.playerPos;
      const dx=target.x-at[0],dz=target.z-at[2];
      const interest=1-THREE.MathUtils.smoothstep(Math.hypot(dx,dz),3,9);
      const turn=THREE.MathUtils.euclideanModulo(Math.atan2(dx,dz)-yaw+pi,2*pi)-pi;
      const state=greeting.current;
      const step=Math.min(.05,dt);
      const distance=Math.hypot(dx,dz);
      if(distance>9) state.armed=true;
      if(state.armed && model==='human_server' && distance<5 && Math.abs(turn)<1.7 && Math.abs(target.y-at[1])<1.6 && simState.mode==='FOOT'){
        state.armed=false;
        state.remaining=1.6;
      }
      state.remaining=Math.max(0,state.remaining-step);
      // Ease attention out behind the shoulders instead of flipping at +/- pi.
      const attention=interest*(1-THREE.MathUtils.smoothstep(Math.abs(turn),1.7,pi));
      state.look=THREE.MathUtils.damp(state.look,attention*THREE.MathUtils.clamp(turn,-1.45,1.45),6,step);
      root.current!.rotation.y=THREE.MathUtils.damp(root.current!.rotation.y,yaw+state.look*.58,4,step);
      animateHumanoid(resident,{dt:step,time:clock.elapsedTime+at[0],phase:at[2],speed:0,
        pedestrian:true,detailedHands:!!detail && distance<12,lookYaw:state.look*.68,counterGreeting:true,emote:state.remaining,emoteStyle:'WAVE'});
      if(model==='human_server'){
        leanOnCounter(resident,root.current!.rotation.y,resident.emoteBlend);
      }
      contact?.soles.follow(resident,root.current!,.008,gl.shadowMap.enabled?undefined:contactSun);
    }
    else {
      const t=clock.elapsedTime;
      const wave=getWaveHeight(at[0],at[2],t);
      root.current!.position.y=at[1]+simState.tideOffset+.42*wave;
      root.current!.rotation.x=.026*wave;
      root.current!.rotation.z=.034*Math.sin(t+at[0]);
    }
  });
  return <group ref={root} position={at} rotation={[0,yaw,0]} scale={size}>
    {contact && <mesh geometry={contact.soles}>
      <meshBasicMaterial map={contact.map} vertexColors transparent polygonOffset polygonOffsetFactor={-1} depthWrite={false}/>
    </mesh>}
    <primitive object={resident?.wrapper??actor}/>
  </group>;
}

function RentalCraft({x,z,primary=false}:{x:number;z:number;primary?:boolean}) {
  const root=useRef<THREE.Group>(null);
  useFrame(({clock})=>{
    const t=clock.elapsedTime;
    const p=simState.boatPos;
    root.current!.visible=!primary || (simState.activeBoatIdx!==JET_SKI && Math.hypot(p.x-x,p.z-z)>4.5);
    root.current!.position.y=.10+simState.tideOffset+getWaveHeight(x,z,t)*.84;
    root.current!.rotation.z=.06*Math.sin(t+x);
    root.current!.rotation.x=.035*Math.sin(t*.82+z);
  });
  return <group ref={root} position={[x,0,z]}><MarinaSki paint={primary?'#ffb00d':'#ed5326'} /></group>;
}

// A single camera-facing race panel. Repaint only on a split or restart.
function racePanel() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  let previous = '';
  function update(index:number, hits:number, best:number) {
    const key = index + ':' + hits + ':' + best;
    if (key === previous) return;
    previous = key;
    const direction = exitDirection(index);
    const finish = direction === 'FINISH';
    const accent = finish ? '#50ffca' : '#ffbf31';
    ctx.clearRect(0,0,768,192);
    ctx.fillStyle = '#051729';
    ctx.beginPath();
    ctx.roundRect(6,6,756,164,28);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.font = '900 90px sans-serif';
    ctx.fillText(index === 0 ? 'START' : finish ? 'FINISH' : index + '/' + (course.length-1), 185,119);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 62px sans-serif';
    ctx.fillText(({LEFT:'← LEFT', RIGHT:'RIGHT →', STRAIGHT:'↑ AHEAD', FINISH:'GOAL'})[direction], 551,83);
    ctx.fillStyle = '#60ffef';
    ctx.font = 'bold 41px sans-serif';
    const target = Number.isFinite(best) ? 'BEST '+best.toFixed(2)+'s' : 'CLOCK STARTS';
    ctx.fillText(index === 0 ? target : index === 1 ? 'CENTER +25' : hits+' CENTERED',551,139);
    map.needsUpdate = true;
  }
  return {map,update};
}

// Reuse the dock visitor's skeleton, with an independent pose and material.
function ReplayRider({motion,hull}:{hull:React.RefObject<THREE.Group | null>;motion:{speed:number;bank:number;opacity:number}}) {
  const {scene} = useGLTF('/models/human_tourist.glb',false);
  const {rig,material} = useMemo(()=>{
    const body = clone(scene);
    // View-space contours follow the skinned normals, even when the
    // rider is backlit against the sky. No second silhouette pass.
    const material = new THREE.MeshNormalMaterial({transparent:true,depthWrite:false,toneMapped:false});
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        'gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );',
        `float rim = pow(1.0 - clamp(abs(normal.z),0.0,1.0), 2.0);
         float light = smoothstep(-.55,.95,dot(normal,vec3(-.48,.8,.36)));
         vec3 tint = mix(vec3(.018,.106,.20),vec3(.15,.89,.83),light);
         gl_FragColor = vec4(mix(tint,vec3(.81,1.,1.),rim),diffuseColor.a);
         #include <colorspace_fragment>`);
    };
    body.traverse(node=>{
      if (node instanceof THREE.Mesh) {
        node.material = material;
        node.renderOrder = 2;
        node.castShadow = false;
      }
    });
    const wrapper = new THREE.Group();
    wrapper.add(body);
    return {rig:createHumanoidRig(wrapper,body),material};
  },[scene]);
  useEffect(()=>()=>material.dispose(),[material]);
  useFrame(({clock},dt)=>{
    if (!motion.opacity || !hull.current) return;
    material.opacity = motion.opacity*.86;
    poseSkiRider(rig,hull.current,dt,clock.elapsedTime,motion.speed,motion.bank);
  });
  return <group position={[0,.022,REPLAY_SEAT_Z]}><primitive object={rig.wrapper}/></group>;
}

// Display only. The ghost never joins collision, reward or wake simulation.
function PersonalBest() {
  const root = useRef<THREE.Group>(null);
  const hull = useRef<THREE.Group>(null);
  const motion = useMemo(()=>({speed:0,bank:0,opacity:0}),[]);
  const [loaded,setLoaded] = useState(false);
  const paint = useRef<THREE.MeshBasicMaterial>(null);
  const label = useRef<THREE.SpriteMaterial>(null);
  const pose = useMemo(() => ({x:0,z:0,lift:0,yaw:0,speed:0,turnRate:0,climb:0}),[]);
  const geometry = useMemo(() => manta('#43ffed'),[]);
  const badge = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 112;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#082236';
    ctx.strokeStyle = '#53ffdf';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(5,5,374,78,28);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#53ffdf';
    ctx.beginPath();
    ctx.moveTo(170,80);
    ctx.lineTo(214,80);
    ctx.lineTo(192,108);
    ctx.fill();
    ctx.font = '900 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PERSONAL BEST',192,57);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  },[]);
  useEffect(()=>()=>badge.dispose(),[badge]);
  useFrame(({clock},dt) => {
    const group = root.current!;
    const active = group.visible;
    group.visible = false;
    motion.opacity = 0;
    if (!baySprint.readGhost(pose)) return;
    const player = simState.boatPos;
    const distance = Math.hypot(player.x-pose.x,player.z-pose.z);
    if (distance < 2 || distance > 100) return;
    const fade = THREE.MathUtils.smoothstep(distance,2,5)*(1-THREE.MathUtils.smoothstep(distance,70,100));
    const waves = sampleHullBuoyancy(pose.x,pose.z,pose.yaw,1.45,.5,clock.elapsedTime);
    group.visible = true;
    group.position.set(pose.x,simState.tideOffset+Math.max(waves.heave+.2,pose.lift),pose.z);
    if (!loaded) setLoaded(true);
    const bank = -.42*THREE.MathUtils.clamp(pose.turnRate/2.85,-1,1)*Math.min(1,pose.speed/14);
    const pitch = waves.pitch*.92-Math.min(.11,pose.speed*.0028)-THREE.MathUtils.clamp(pose.climb*.029,-.28,.46);
    const angles = hull.current!.rotation;
    const smooth = (from:number,to:number) => active ? THREE.MathUtils.damp(from,to,8,dt) : to;
    motion.speed = smooth(motion.speed,pose.speed);
    motion.bank = smooth(angles.z,waves.roll*.92+bank);
    motion.opacity = fade;
    angles.set(smooth(angles.x,pitch),pose.yaw,motion.bank,'YXZ');
    paint.current!.opacity = .76*fade;
    label.current!.opacity = fade;
  });
  return <group ref={root} visible={false}>
    <group ref={hull}>
      <mesh geometry={geometry} renderOrder={2}>
        <meshBasicMaterial ref={paint} vertexColors transparent depthWrite={false} toneMapped={false}/>
      </mesh>
      {loaded && <Suspense fallback={null}><ReplayRider motion={motion} hull={hull}/></Suspense>}
    </group>
    <sprite position={[0,2.45,0]} scale={[3.6,1.05,1]} renderOrder={3}>
      <spriteMaterial ref={label} map={badge} transparent toneMapped={false} depthWrite={false}/>
    </sprite>
  </group>;
}

function Course() {
  const panel = useMemo(racePanel,[]);
  useEffect(()=>()=>panel.map.dispose(),[panel]);
  const center = useRef<THREE.Mesh>(null);
  const precision = useMemo(()=>{
    const marks = new MarinaBatch();
    for (const side of [-1,1]) {
      const x = side*PRECISION_RADIUS;
      marks.rod('#062938',[x,.72,0],.21,1.86);
      marks.rod('#31ffed',[x,1.43,0],.25,.65);
      marks.rod('#31ffed',[x,.6,0],.25,.3);
      for(let i=0;i<4;i++) marks.box('#31ffed',[side*PRECISION_RADIUS*(i+.5)/4,.72,0],[.72,.23,.25]);
    }
    return marks.finish();
  },[]);
  const active=useRef<THREE.Group>(null),next=useRef<THREE.Group>(null);
  const lights=useRef<THREE.MeshBasicMaterial>(null);
  const [shell,trim]=useMemo(()=>{
    const kit=new MarinaBatch(), leds=new MarinaBatch();
    const navy='#102237', gold='#ffad12';
    for(const side of [-1,1]) {
      const x=side*GATE_HALF_WIDTH;
      kit.rod(navy,[x,.13,0],1.05,.48,undefined,.92);
      kit.rod('#f65821',[x,.86,0],.9,1.12,undefined,.53);
      kit.rod(cream,[x,.8,0],.79,.22,undefined,.72);
      kit.rod(navy,[x,3.42,0],.38,4.1,undefined,.18);
      kit.rod(cream,[x,5.52,0],.25,.14);
      kit.box(navy,[x+side*.84,3.61,0],[1.65,3.65,.14]);
      for(let row=0;row<2;row++) for(let col=0;col<4;col++) {
        if((col+row)%2===0) kit.box(cream,[x+side*(.22+.41*col),2+row*.41,0],[.41,.41,.16]);
      }
      for(const y of [3.35,4.56]) for(const sign of [-1,1])
        leds.box(gold,[x+side*.84,y+sign*.23,0],[1.14,.24,.18],[0,0,side*sign*.48]);
      leds.rod(gold,[x,5.8,0],.19,.42);
      leds.rod(gold,[x,1.42,0],.56,.19);
      for(let i=1;i<6;i++) leds.box(gold,[x-side*i*1.13,.32,0],[.74,.1,.2]);
    }
    return [kit.finish(),leds.finish()];
  },[]);
  useFrame(({clock})=>{
    if(baySprint.gate<0) {
      active.current!.visible=next.current!.visible=false;
      return;
    }
    panel.update(baySprint.gate,baySprint.centers,baySprint.best);
    center.current!.visible = baySprint.gate > 0;
    lights.current!.color.setScalar(1.35+.32*Math.sin(clock.elapsedTime*5));
    for(let i=0;i<2;i++) {
      const g=i===0?active.current!:next.current!;
      const gate=course[baySprint.gate+i];
      g.visible=!!gate;
      if(!gate) continue;
      const {x,z,yaw}=gate;
      g.position.set(x,simState.tideOffset+getWaveHeight(x,z,clock.elapsedTime)*.56,z);
      g.rotation.y=yaw;
    }
  });
  return <>
    <group ref={active} visible={false}>
      <sprite position={[0,7.25,0]} scale={[13,3.25,1]}>
        <spriteMaterial map={panel.map} toneMapped={false} depthWrite={false}/>
      </sprite>
      <mesh ref={center} geometry={precision}><meshBasicMaterial vertexColors toneMapped={false}/></mesh>
      <mesh geometry={shell}><meshStandardMaterial vertexColors roughness={.52}/></mesh>
      <mesh geometry={trim}><meshBasicMaterial ref={lights} vertexColors toneMapped={false}/></mesh>
    </group>
    <group ref={next} visible={false}>
      <mesh geometry={shell}><meshStandardMaterial vertexColors/></mesh>
      <mesh geometry={trim}><meshStandardMaterial vertexColors color="#82776c"/></mesh>
    </group>
  </>;
}

function preloadHosts(){
  useGLTF.preload(COASTAL_CHARACTERS.MARCUS_VANCE.url,false);
  useGLTF.preload(COASTAL_CHARACTERS.LOLA_QUINN_STREET.url,false);
}

export const MarinaBay = memo(function MarinaBay() {
  const [near,setNear]=useState(false);
  const [close,setClose]=useState(false);
  const warmed=useRef(false);
  useEffect(()=>{
    // Keep the same faces and skeletons from first sight through the greeting.
    // Leave the larger downloads until approach on metered connections.
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
    if(connection?.saveData || ['slow-2g','2g','3g'].includes(connection?.effectiveType??''))return;
    const warm=()=>{
      if(warmed.current)return;
      warmed.current=true;
      preloadHosts();
    };
    if('requestIdleCallback' in window){
      const id=window.requestIdleCallback(warm,{timeout:3500});
      return ()=>window.cancelIdleCallback(id);
    }
    const id=setTimeout(warm,1800);
    return ()=>clearTimeout(id);
  },[]);
  useFrame(({camera})=>{
    const dx=camera.position.x-110,dz=camera.position.z-315;
    const detail=rentalDetail(dx*dx+dz*dz,simState.controlSettings.graphics==='Performance',close);
    if(!warmed.current && detail!=='far'){
      warmed.current=true;
      preloadHosts();
    }
    if(close!==(detail==='show')) setClose(detail==='show');
    if(near ? dx*dx+dz*dz>245**2 : dx*dx+dz*dz<190**2)setNear(!near);
  });
  return <group name="Marina Bay • South waterfront">
    <Pontoon/>
    <Course/>
    <PersonalBest/>
    {near && <>
      <SprintChart/>
      <RentalCraft x={BERTH.x} z={BERTH.z} primary/>
      <RentalCraft x={114.1} z={321.5}/>
      {close && (['human_server','human_tourist'] as const).map((model,i)=>{
        const at:Point=i===0?[115.66,DOCK_Y,316.19]:[117.13,DOCK_Y,318.08];
        const yaw=i===0?-.24:-2.61;
        return <Suspense key={model} fallback={null}>
          <Local model={model} at={at} yaw={yaw}/>
        </Suspense>;
      })}
      <Suspense fallback={null}><Local model="human_pool_guest" at={[107.98,DOCK_Y,315.85]} yaw={-.99}/></Suspense>
      <Suspense fallback={null}><Local model="human_hotel_guest" at={[101.83,DOCK_Y,312.81]} yaw={-1.87}/></Suspense>
      <Suspense fallback={null}><Local model="sloop_yacht" at={[102.42,-.47,321]} yaw={.05} size={1.24}/></Suspense>
      <Suspense fallback={null}><Local model="motorboat" at={[90,-.29,320.15]} yaw={pi} size={1.35}/></Suspense>
      <Suspense fallback={null}><Local model="caique_boat" at={[79.72,.04,320.44]} yaw={.15} size={1.11}/></Suspense>
    </>}
  </group>;
});
