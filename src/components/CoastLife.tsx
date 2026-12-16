import { memo, useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Fish, House, ShoppingBag } from 'lucide-react';
import * as THREE from 'three';
import { CoastActivities, FISHING, nearActivity, readBook, type Effect, type Jetty, type Prompt } from '../game/coastLife';
import { simState } from '../game/store';
import { soundEngine } from '../game/soundEngine';
import { getWaveHeight } from '../game/worldMath';
import { CasaSol } from './CasaSol';
import './coastLife.css';

const storageKey = 'azurea-surf-village-v1';
const life = new CoastActivities();
try { life.book = readBook(localStorage.getItem(storageKey)); } catch { /* Session only. */ }

function currentSite() {
  const s = simState;
  if (s.startMenuOpen || s.controlsOpen || s.customizerOpen || s.mode !== 'FOOT' || s.brActive ||
      s.activeRide || s.coastal.scope || s.coastal.zipline || s.parachuting || s.gliding ||
      (s.gameMode !== 'FREE_ROAM' && s.gameMode !== 'WORLD_TOUR')) return null;
  return nearActivity(s.playerPos);
}

function play(effect?: Effect) {
  if (!effect) return;
  if (effect === 'bite') soundEngine.playCoastal('chirp');
  else if (effect === 'cast' || effect === 'miss') soundEngine.playSurface('water', 0.9);
  else {
    if (effect === 'rest') soundEngine.playCoastal('chirp');
    else soundEngine.playChipPickup(effect === 'catch');
    try { localStorage.setItem(storageKey, JSON.stringify(life.book)); } catch { /* Session only. */ }
    window.dispatchEvent(new CustomEvent('hud-sync'));
  }
}

// A physical rod holder at the end of each dock. Local +Z points out to sea.
function FishingPost({site}: {site: Jetty}) {
  const post = useRef<THREE.Group>(null);
  const line = useRef<THREE.Mesh>(null);
  const float = useRef<THREE.Group>(null);
  const {x,y,z} = FISHING[site];
  const north = site === 'marina';
  const px = north ? x+1.05 : x+3.1;
  const pz = north ? z+1.35 : z+1.2;
  useFrame(({camera,clock})=>{
    const visible = (camera.position.x-px)**2 + (camera.position.z-pz)**2 < 90**2;
    post.current!.visible = visible;
    if (!visible) return;
    const cast = life.cast;
    const active = !!cast && cast.site === site;
    const lure = float.current!, thread = line.current!;
    thread.visible = lure.visible = active;
    if (!active) return;
    const t = clock.elapsedTime;
    const phase = Math.min(1, Math.max(0,(performance.now()/1000 - cast.start) / 0.59));
    const reach = 1.6 + phase * 5;
    const sea = getWaveHeight(px+(north?0:reach),pz+(north?reach:0),t)+simState.tideOffset;
    const bob = 0.18 + 0.05*Math.sin(5*t) - (cast.striking?0.19+0.17*Math.sin(22*t):0);
    const height = 2.5*(1-phase) + (sea-y+bob)*phase + 1.8*Math.sin(Math.PI*phase);
    lure.position.set(0,height,reach);
    thread.position.set(0,(2.54+height)/2,(1.63+reach)/2);
    thread.rotation.x = Math.atan2(reach-1.63,height-2.54);
    thread.scale.y = Math.hypot(reach-1.63,height-2.54);
  });
  return <group ref={post} position={[px,y,pz]} rotation-y={north?0:Math.PI/2} name={FISHING[site].name+' fishing station'}>
    <mesh position-y={0.35}><cylinderGeometry args={[0.105,0.147,0.7,10]}/><meshStandardMaterial color="#19615c"/></mesh>
    <mesh position-y={0.64}><cylinderGeometry args={[0.12,0.12,0.11,10]}/><meshStandardMaterial color="#ffd167"/></mesh>
    <mesh position={[0,1.52,0.815]} rotation-x={0.672}>
      <cylinderGeometry args={[0.016,0.05,2.61,9]}/><meshStandardMaterial color="#472c1e"/></mesh>
    <mesh position={[0,0.98,0.26]} rotation-z={Math.PI/2}>
      <cylinderGeometry args={[0.126,0.126,0.16,12]}/><meshStandardMaterial metalness={0.3} color="#f4ae47"/></mesh>
    <mesh ref={line} visible={false}><cylinderGeometry args={[0.009,0.009,1,4]}/><meshBasicMaterial color="#e8ebef"/></mesh>
    <group ref={float} visible={false}>
      <mesh><sphereGeometry args={[0.125,9,8]}/><meshBasicMaterial color="#ff532a"/></mesh>
      <mesh position-y={0.12}><cylinderGeometry args={[0.035,0.04,0.29,6]}/><meshBasicMaterial color="#fff6e6"/></mesh>
    </group>
  </group>;
}

export const CoastLifeScene = memo(function CoastLifeScene() {
  return <><CasaSol life={life}/><FishingPost site="marina"/><FishingPost site="solis"/></>;
});

function act() {
  const now = performance.now()/1000;
  const site = currentSite();
  if (!site || site !== life.place) return;
  play(life.tick(site, now));
  const effect = life.interact(simState, now);
  if (effect === 'cast') {
    simState.playerYaw = site === 'marina' ? 0 : Math.PI / 2;
    simState.orbitYaw = 0;
    simState.orbitPitch = -0.24;
  }
  play(effect);
}

export function CoastLifeHUD() {
  const [prompt, setPrompt] = useState<Prompt|null>(null);
  useEffect(()=>{
    let previous = '';
    function refresh() {
      const now = performance.now()/1000;
      play(life.tick(currentSite(), now));
      const next = life.prompt(now,simState.chips);
      const id = next ? next.label + next.detail : '';
      if (id !== previous) { setPrompt(next); previous = id; }
    }
    function down(event: KeyboardEvent) {
      if (event.code !== 'KeyN' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      act();
      refresh();
    }
    const handle = window.setInterval(refresh, 70);
    window.addEventListener('keydown',down);
    return ()=>{ window.clearInterval(handle); window.removeEventListener('keydown',down); life.tick(null, 0); };
  },[]);
  if (!prompt) return null;
  const site = life.place;
  const Icon = site === 'marina' || site === 'solis' ? Fish : site === 'deed' || site === 'bed' || site === 'palette' ? House : ShoppingBag;
  return <button type="button" className={'coast-life' + (prompt.bite?' is-biting':'')} disabled={!prompt.action}
    aria-live="polite" onClick={act} onPointerDown={event=>event.stopPropagation()}>
    <Icon size={22}/>
    <span><strong>{prompt.label}</strong><small>{prompt.detail}</small></span>
    {prompt.action && <kbd>{simState.touchControlsEnabled ? prompt.action : 'N'}</kbd>}
  </button>;
}
