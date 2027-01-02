import { dressResident } from '../game/wardrobe';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {useGLTF} from '@react-three/drei';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {leanOnCounter} from '../game/counterPose';
import {Suspense,useMemo} from 'react';
import {humanoidYaw,animateHumanoid, createHumanoidRig, type HumanoidRig} from '../game/humanoid';
import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapPin, Music, ShoppingBag } from 'lucide-react';
import { frontages } from './Boulevard';
import { getTerrainHeight } from '../game/worldMath';
import { COASTAL_CHARACTERS, simState as s } from '../game/store';
import { soundEngine } from '../game/soundEngine';
import { roadEVs } from '../game/extendedFleet';
import { persistChips } from './Lobby';

const offerings:Record<string,[string,number]> = {
  VOLT:['Dance to the DJ set',0], NOVA:['Play a piano solo',0], SOLIS:['Order a citrus spritz',12],
  EDEN:['Try a floral colorway',0], PALMA:['Change outfit',0], ORBIT:['Test the next EV',0],
  MESA:['Order grilled snapper',24], 'CAFÉ':['Order an espresso',6], LOLA:['Order gelato',8],
  TIDES:['Rent a jet ski',0], OPAL:['Rest at the spa',28], AZUREA:['Take the marina shuttle',0],
};

function venue(){
  if(s.startMenuOpen||s.controlsOpen||s.customizerOpen||s.mode!=='FOOT'||s.activeRide||s.gameMode!=='FREE_ROAM')return;
  const {x,y,z}=s.playerPos;
  if(Math.abs(x)<18||Math.abs(x)>33)return;
  return frontages.find(f=>x*f.side>0&&Math.abs(z-f.z)<(Math.abs(x)>26?f.width/2:3.25)
    && Math.abs(y-getTerrainHeight(24,f.z))<2);
}

const clubY=getTerrainHeight(24,-77)+.19;
export function DanceFloor(){
  const tiles=useRef<THREE.InstancedMesh>(null);
  const color=useRef(new THREE.Color());
  const last=useRef(-1);
  useFrame(({camera,clock})=>{
    const m=tiles.current!;
    m.visible=Math.hypot(camera.position.x-29,camera.position.z+77)<55;
    const beat=Math.floor(clock.elapsedTime*4);
    if(!m.visible||last.current===beat)return;
    last.current=beat;
    const mat=new THREE.Matrix4();
    for(let i=0;i<96;i++){
      const col=i%6,row=Math.floor(i/6);
      m.setMatrixAt(i,mat.makeTranslation(27+col*.53,clubY,-81+row*.53));
      const phase=Math.sin(Math.hypot(col-3,row-8)*1.4-beat*.6);
      m.setColorAt(i,color.current.setHSL(.76+.15*phase,.83,.35+.22*phase));
    }
    m.instanceMatrix.needsUpdate=true;
    if(m.instanceColor)m.instanceColor.needsUpdate=true;
  });
  return <><HouseCrew/><instancedMesh ref={tiles} args={[undefined,undefined,96]} frustumCulled={false}>
    <boxGeometry args={[.502,.025,.502]}/><meshBasicMaterial toneMapped={false}/>
  </instancedMesh></>;
}

export function AvenueHUD(){
  const [hint,setHint]=useState('');
  useEffect(()=>{
    let until=0;
    function refresh(){
      const f=venue(), now=performance.now();
      if(now<until)return;
      if(!f){setHint('');return;}
      const [action,price]=offerings[f.name];
      setHint(f.name+'|'+(Math.abs(s.playerPos.x)<26.3 ? 'Walk through the center door' : action+(price?' · '+price+' chips':'')));
    }
    function act(){
      const f=venue();
      if(!f||performance.now()<until||Math.abs(s.playerPos.x)<26.3)return;
      const [,price]=offerings[f.name];
      until=performance.now()+1850;
      let result='Order served';
      if(s.chips<price)result='Not enough chips';
      else{
        s.chips-=price;
        if(price)persistChips();
        switch(f.name){
          case 'VOLT':
            s.activeEmote='DANCE';s.lobbyEmoteTimer=3.8;result='On the dance floor';break;
          case 'NOVA':
            soundEngine.piano();result='Midnight interlude';break;
          case 'EDEN':
          case 'PALMA': {
            if (!/^(CHLOE|LOLA)/.test(s.customization.archetype)) {
              result='Available for Chloe and Lola';break;
            }
            const lola=s.customization.archetype.startsWith('LOLA');
            const base=lola?'LOLA_QUINN_BASE':'CHLOE_REED_BASE';
            const look=f.name==='EDEN'||s.customization.archetype!==base?base:lola?'LOLA_QUINN_STREET':'CHLOE_REED_CLUB';
            const tint=s.customization.kitColorHex==='#f06384'?'#87dfc1':'#f06384';
            Object.assign(s.customization,{archetype:look,kitColorHex:f.name==='EDEN'?tint:'#ffffff',presetName:COASTAL_CHARACTERS[look].label});
            s.customizationVersion++;window.dispatchEvent(new Event('customizer-updated'));
            result=COASTAL_CHARACTERS[look].label;break;
          }
          case 'ORBIT': {
            const ev=roadEVs[(roadEVs.findIndex(v=>v.idx===s.activeCarIdx)+1)%roadEVs.length];
            s.activeCarIdx=ev.idx;s.activeCarName=ev.codeName;
            s.carPos.set(12,getTerrainHeight(12,f.z)+.12,f.z);s.carYaw=Math.PI;s.carSpeed=0;s.carVel.setScalar(0);
            s.mode='CAR';s.orbitYaw=s.orbitPitch=0;result=ev.label;break;
          }
          case 'TIDES':
          case 'AZUREA':
            window.dispatchEvent(new CustomEvent('avenue-marina',{detail:f.name==='TIDES'}));result='Welcome to Marina Bay';break;
          default:
            s.playerHp=Math.min(100,s.playerHp+price*2);
            result=f.name==='OPAL'?'Spa visit complete':'Served · '+offerings[f.name][0].replace('Order ','');
        }
        if(f.name!=='NOVA')soundEngine.playChipPickup(false);
        window.dispatchEvent(new Event('hud-sync'));
      }
      setHint(f.name+'|'+result);
    }
    function key(e:KeyboardEvent){if(e.code==='KeyN'&&!e.repeat&&!e.defaultPrevented)act();}
    const timer=setInterval(refresh,80);
    window.addEventListener('keydown',key);window.addEventListener('avenue-action',act);
    return ()=>{clearInterval(timer);window.removeEventListener('keydown',key);window.removeEventListener('avenue-action',act);};
  },[]);
  if(!hint)return null;
  const [label,detail]=hint.split('|');
  const outside=detail.startsWith('Walk');
  const Icon=outside?MapPin:label==='VOLT'||label==='NOVA'?Music:ShoppingBag;
  return <button className="coast-life" disabled={outside} onPointerDown={e=>e.stopPropagation()}
    onClick={()=>window.dispatchEvent(new Event('avenue-action'))}>
    <Icon/><span><strong>{label}</strong><small>{detail}</small></span>
    {!outside&&<kbd>{s.touchControlsEnabled?'Tap':'N'}</kbd>}
  </button>;
}

// The host shares the pier's loaded asset, but has a separate skeleton and gesture state.
function Concierge(){
  const {scene,animations}=useGLTF(COASTAL_CHARACTERS.MARCUS_VANCE.url,false);
  const uniform=useMemo(()=>new THREE.Color(),[]);
  const rig=useMemo(()=>{
    const model=clone(scene);
    model.rotation.y+=humanoidYaw(model);
    const box=new THREE.Box3().setFromObject(model);
    const scale=1.83/(box.max.y-box.min.y);
    model.scale.multiplyScalar(scale);
    model.position.y-=box.min.y*scale;
    model.traverse(n=>{
      if(!(n instanceof THREE.Mesh))return;
      n.castShadow=true;
      if(n.material instanceof THREE.MeshStandardMaterial){
        n.material=n.material.clone();
        dressResident(n.material,uniform);
      }
    });
    return createHumanoidRig(new THREE.Group().add(model),model,animations);
  },[scene,animations,uniform]);
  useEffect(()=>()=>rig.model.traverse(n=>{
    if(n instanceof THREE.Mesh && n.material instanceof THREE.MeshStandardMaterial)n.material.dispose();
  }),[rig]);
  const root=useRef<THREE.Group>(null);
  const greeting=useRef({room:'',armed:true,left:0,look:0});
  useFrame(({clock},dt)=>{
    const anchor=root.current!,parent=anchor.parent!;
    if(!parent.visible)return;
    const side=Math.sign(parent.position.x);
    const across=(s.playerPos.z-parent.position.z)*side;
    const ahead=31.65-side*s.playerPos.x;
    const state=greeting.current;
    if(state.room!==parent.name){
      uniform.set(parent.name==='PALMA'?'#fc7449':parent.name==='AZUREA'?'#16777e':'#423654');
      Object.assign(state,{room:parent.name,armed:true,left:0,look:0});
      rig.gazeYaw=rig.gazePitch=rig.emoteElapsed=rig.emoteBlend=0;
    }
    const step=Math.min(.05,dt);
    const visitor=s.mode==='FOOT'&&!s.startMenuOpen&&Math.abs(s.playerPos.y-parent.position.y)<1.6;
    if(!visitor||ahead>7.6)state.armed=true;
    if(visitor&&state.armed&&ahead>0&&ahead<5.35&&Math.abs(across)<2.8){
      state.armed=false;
      state.left=1.55;
    }
    state.left=Math.max(0,state.left-step);
    const attention=visitor&&ahead>0?1-THREE.MathUtils.smoothstep(Math.hypot(across,ahead),3,7):0;
    state.look=THREE.MathUtils.damp(state.look,attention*THREE.MathUtils.clamp(Math.atan2(across,ahead),-1,1),6,step);
    anchor.rotation.y=state.look*.21;
    animateHumanoid(rig,{dt:step,time:clock.elapsedTime,phase:0,speed:0,pedestrian:true,
      detailedHands:true,lookYaw:state.look*.77,
      lookPitch:.18*Math.sin(Math.PI*THREE.MathUtils.smoothstep(state.left,.87,1.52)),
      counterGreeting:true,emote:state.left,emoteStyle:'WAVE'});
    leanOnCounter(rig,anchor.rotation.y,rig.emoteBlend,side*31.30,parent.position.y+1.126,
      parent.position.z,-side*Math.PI/2);
  },-1);
  return <group ref={root} position={[0,0,-5.35]}><primitive object={rig.wrapper}/></group>;
}

// A single nearby crew serves all twelve interiors. Keep rig animation off
// while driving by, and reuse the same geometry and clips between shops.
function HouseCrew(){
  const root=useRef<THREE.Group>(null);
  const [hosting,setHosting]=useState(false);
  const crew=useRef<HumanoidRig[]>([]);
  const loaded=useRef(false);
  const beams=useRef<THREE.Group>(null);
  const room=useRef('');
  const beat=useRef(-1);
  useEffect(()=>{
    const mount=root.current!;
    return ()=>{mount.clear();crew.current=[];};
  },[]);
  useFrame(({camera,clock},dt)=>{
    const group=root.current!;
    const f=frontages.find(({side,z,width})=>Math.abs(camera.position.z-z)<width/2+2&&
      camera.position.x*side>14&&camera.position.x*side<35&&camera.position.y<11);
    group.visible=!!f;
    if(!f)return;
    if(!hosting)setHosting(true);
    group.name=f.name;
    if(f.name==='VOLT'&&!loaded.current){
      loaded.current=true;
      const loader=new GLTFLoader();
      for(const [i,name] of ['server','tourist','pool_guest','hotel_guest','commuter'].entries()){
        if(i===0)continue;
        loader.load('/models/human_'+name+'.glb',({scene,animations})=>{
          if(!root.current)return;
          const box=new THREE.Box3().setFromObject(scene);
          const scale=(1.73+.09*Math.sin(i*4))/(box.max.y-box.min.y);
          scene.scale.multiplyScalar(scale);scene.position.y-=box.min.y*scale;
          const body=new THREE.Group();body.add(scene);
          const rig=createHumanoidRig(body,scene,animations);
          rig.emoteElapsed=i*.47;
          const anchor=new THREE.Group();anchor.add(body);group.add(anchor);
          crew.current[i]=rig;
        });
      }
    }
    const club=f.name==='VOLT',t=clock.elapsedTime;
    const y=getTerrainHeight(24,f.z)+.18;
    group.position.set(f.side*26.3,y,f.z);
    group.rotation.y=-f.side*Math.PI/2;
    beams.current!.visible=club;
    if(club){
      beams.current!.children.forEach((beam,i)=>beam.rotation.z=.44*Math.sin(t*1.5+i*2));
      const tick=Math.floor(t*4);
      if(tick!==beat.current&&venue()?.name==='VOLT'&&Math.abs(s.playerPos.x)>26){
        beat.current=tick;soundEngine.clubBeat();
      }
    }
    crew.current.forEach((rig,i)=>{
      const pivot=rig.wrapper.parent!;
      pivot.visible=i===0||club;
      if(!pivot.visible)return;
      if(room.current!==f.name||pivot.userData.spot!==f.name){
        pivot.userData.spot=f.name;
        pivot.position.set(i===0?0:(i%2===0?1:-1)*(i<3?1.5:2.9),0,i===0?-5.48:i<3?-2.84:-1.52);
        pivot.rotation.y=i===0?0:Math.PI+(i%2===0?.64:-.58);
      }
      animateHumanoid(rig,{dt:Math.min(dt,.08),time:t+i,phase:0,speed:0,
        emote:club?1:Math.sin(t*.7)>.8?1:0,emoteStyle:club?(i%2?'SHUFFLE':'DANCE'):'WAVE'});
    });
    room.current=f.name;
  },-2);
  return <group ref={root}>{hosting && <Suspense fallback={null}><Concierge/></Suspense>}<group ref={beams}>
    {['#31eaff','#ff347a','#944cff','#f087ff'].map((color,i)=><group key={color} position={[-3+i*2,3.4,-2.5]}>
      <mesh position-y={-1.7}>
        <coneGeometry args={[.79,3.4,14,1,true]}/>
        <meshBasicMaterial color={color} blending={THREE.AdditiveBlending} transparent opacity={.135} depthWrite={false}/>
      </mesh>
    </group>)}
  </group></group>;
}
