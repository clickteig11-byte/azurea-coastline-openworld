import { memo, useMemo, useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Fish, House, ShoppingBag } from 'lucide-react';
import * as THREE from 'three';
import { fishingGrip } from '../game/grip';
import { castMotion, reelMotion, CoastActivities, FISHING, nearActivity, readBook, type Effect, type Jetty, type Prompt } from '../game/coastLife';
import { simState } from '../game/store';
import { soundEngine } from '../game/soundEngine';
import { getWaveHeight, sampleHullBuoyancy } from '../game/worldMath';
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
  if (!effect || effect === 'cast') return;
  if (effect === 'line') return soundEngine.playReel();
  if (effect === 'bite') soundEngine.playCoastal('chirp');
  else if (effect === 'splash' || effect === 'miss') soundEngine.playSurface('water', 0.9);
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
  const {x,y,z,floatX,floatZ} = FISHING[site];
  const north = site === 'marina';
  const px = north ? x+1.05 : x+3.1;
  const pz = north ? z+1.35 : z+1.2;
  // Fixed water targets stay clear of the deck even from the rear of each jetty.
  const across = north ? floatX-px : pz-floatZ;
  const reach = north ? floatZ-pz : floatX-px;
  const rod = useRef<THREE.Group>(null);
  const ripple = useRef<THREE.Mesh>(null);
  const point = useMemo(() => new THREE.Vector3(), []);
  const release = useRef(0);
  useEffect(() => {
    const mount = rod.current;
    return () => {
      if (fishingGrip.mount === mount) fishingGrip.mount = null;
    };
  }, []);
  // Supply the grip before the character solves both arms this frame.
  useFrame(({camera,clock}, dt)=>{
    const mount = rod.current!;
    const visible = (camera.position.x-px)**2 + (camera.position.z-pz)**2 < 90**2;
    post.current!.visible = visible;
    const cast = life.cast?.site === site && simState.mode === 'FOOT' ? life.cast : null;
    const landed = life.landed?.site === site && simState.mode === 'FOOT' ? life.landed : null;
    const lure = float.current!, thread = line.current!, ring = ripple.current!;
    if ((!cast && !landed) || !visible) {
      thread.visible = lure.visible = ring.visible = false;
      if (!release.current) return;
      const previous = release.current;
      const u = visible ? Math.max(0, previous - dt * 4) : 0;
      release.current = u;
      const blend = 1 - u / previous;
      mount.position.lerp(point.set(0,.94,0), blend);
      mount.rotation.x = THREE.MathUtils.lerp(mount.rotation.x, .672, blend);
      if (fishingGrip.mount === mount) {
        fishingGrip.weight = u;
        if (!u) fishingGrip.mount = null;
      }
      return;
    }
    const now = performance.now()/1000;
    const age = now - (cast?.start ?? landed!.time);
    const { grip, angle, flight, strike } = cast ? castMotion(age, now-cast.biteAt) : reelMotion(age);
    release.current = Math.max(.001, grip);
    const local = post.current!.worldToLocal(point.copy(simState.playerPos));
    mount.position.set(0,.94,0).lerp(local,grip);
    const first = simState.cameraView === 1;
    mount.position.x -= (first ? .215 : .025)*grip;
    mount.position.y += ((first ? 1.285 : 1.12) + .09*Math.cos(angle))*grip;
    mount.position.z += ((first ? .55 : .32) + .065*Math.sin(angle))*grip;
    mount.rotation.x = THREE.MathUtils.lerp(.672, angle + (first ? .235 : 0), grip);
    fishingGrip.mount = mount;
    fishingGrip.weight = grip;
    fishingGrip.yaw = north ? 0 : Math.PI/2;
    const t = clock.elapsedTime;
    const sea = getWaveHeight(floatX,floatZ,t)+simState.tideOffset;
    const bob = .13 + .05*Math.sin(5*t) - strike*(.19+.15*Math.sin(22*t));
    point.set(mount.position.x,mount.position.y+2.18*Math.cos(mount.rotation.x),
      mount.position.z+2.18*Math.sin(mount.rotation.x));
    lure.visible = thread.visible = flight > 0;
    // Composite the marker after transparent water, keeping depth testing
    // against opaque docks. Pull it below the ripple during the bite.
    lure.scale.y = (north ? 1 : 1.4) * (1 - .62 * strike);
    lure.position.set(across,sea-y+bob,reach).lerp(point,1-flight);
    lure.position.y += 1.35*Math.sin(Math.PI*flight);
    thread.position.lerpVectors(point,lure.position,.5);
    point.sub(lure.position);
    thread.scale.y = point.length();
    if (thread.scale.y > .001) thread.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP,point.normalize());
    ring.visible = !!cast && flight === 1;
    if (ring.visible) {
      const pulse = ((age-.98) * (cast?.striking ? 2.5 : .85)) % 1;
      // Tilt the ring to the local wave so the downhill edge stays on the surface.
      const { pitch, roll } = sampleHullBuoyancy(floatX,floatZ,fishingGrip.yaw,.5,.5,t);
      ring.rotation.set(pitch - Math.PI/2, 0, -roll, 'ZXY');
      ring.position.set(across,sea-y+.035,reach);
      ring.scale.setScalar(.18 + pulse*(cast?.striking ? .86 : .47));
      (ring.material as THREE.MeshBasicMaterial).opacity = .7 * (1-pulse);
    }
  }, -1);
  return <group ref={post} position={[px,y,pz]} rotation-y={north?0:Math.PI/2} name={FISHING[site].name+' fishing station'}>
    <mesh position-y={0.35}><cylinderGeometry args={[0.105,0.147,0.7,10]}/><meshStandardMaterial color="#19615c"/></mesh>
    <mesh position-y={0.64}><cylinderGeometry args={[0.12,0.12,0.11,10]}/><meshStandardMaterial color="#ffd167"/></mesh>
    <group ref={rod} position-y={.94} rotation-x={.672}>
      <mesh position-y={1.16}>
        <cylinderGeometry args={[.009,.032,2.04,9]}/><meshStandardMaterial color="#273448"/></mesh>
      <mesh position-y={-.085}>
        <cylinderGeometry args={[.035,.04,.53,9]}/><meshStandardMaterial color="#ab7145"/></mesh>
      <mesh position={[0,-.16,.079]} rotation-z={Math.PI/2}>
        <cylinderGeometry args={[.082,.082,.13,14]}/><meshStandardMaterial metalness={.45} color="#f4ae47"/></mesh>
      <mesh position-y={2.1}>
        <cylinderGeometry args={[.013,.014,.16,8]}/><meshBasicMaterial color="#ff7b32"/></mesh>
    </group>
    <mesh renderOrder={2} ref={ripple} visible={false} rotation-x={-Math.PI/2}>
      <ringGeometry args={[.92,1,32]}/><meshBasicMaterial transparent depthWrite={false} color="#d8fffd"/></mesh>
    <mesh ref={line} visible={false}><cylinderGeometry args={[0.009,0.009,1,4]}/><meshBasicMaterial color="#e8ebef"/></mesh>
    <group ref={float} visible={false} scale={north ? 1 : 1.4}>
      <mesh renderOrder={3}><sphereGeometry args={[0.125,9,8]}/><meshBasicMaterial transparent color="#ff532a"/></mesh>
      <mesh renderOrder={3} position-y={0.12}><cylinderGeometry args={[0.035,0.04,0.29,6]}/><meshBasicMaterial transparent color="#fff6e6"/></mesh>
    </group>
  </group>;
}

export const CoastLifeScene = memo(function CoastLifeScene() {
  return <><CasaSol life={life}/><FishingPost site="marina"/><FishingPost site="solis"/></>;
});

function act() {
  const now = performance.now()/1000;
  const site = currentSite();
  // Fishing is free. Accept a cast immediately on entering either jetty,
  // while purchases still require a displayed prompt.
  if (!site || (site !== life.place && site !== 'marina' && site !== 'solis')) return;
  play(life.tick(site, now));
  const effect = life.interact(simState, now);
  if (effect === 'cast') {
    simState.playerYaw = site === 'marina' ? 0 : Math.PI / 2;
    simState.orbitYaw = 0;
    simState.orbitPitch = simState.cameraView === 1 ? .34 : -.24;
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
