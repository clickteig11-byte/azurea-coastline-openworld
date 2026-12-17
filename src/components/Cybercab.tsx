import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CarTaxiFront, ChevronRight, X } from 'lucide-react';
import * as THREE from 'three';
import { simState } from '../game/store';
import { getTravelHeight } from '../game/worldMath';
import { boardCab, cab, cabRadius, dispatchCab, pickupNear, signalAspect, stepCab, stops, trafficClock, type Stop } from '../game/traffic';
import { electricVehicle } from '../game/electricFleet';

function eligible() {
  return !simState.startMenuOpen && !simState.brActive && simState.mode === 'FOOT'
    && (simState.gameMode === 'FREE_ROAM' || simState.gameMode === 'WORLD_TOUR')
    && !simState.activeRide && !simState.coastal.scope && !simState.coastal.zipline && !simState.parachuting;
}
function nearStrip() {
  const { x,z } = simState.playerPos;
  return Math.abs(x) < 32 && z < 165 && z > -166;
}
function pickupDistance() {
  return Math.hypot(simState.playerPos.x - cab.pickup.side * cabRadius, simState.playerPos.z - cab.pickup.z);
}
function leave() {
  if (cab.state === 'riding' || cab.state === 'arrived') {
    const x = (cab.x < 0 ? -1 : 1) * 18;
    const z = pickupNear(x, cab.z).z;
    simState.playerPos.set(x, getTravelHeight(x,z) + .25, z);
    simState.playerVel.set(0,0,0);
    simState.playerYaw = x < 0 ? Math.PI/2 : -Math.PI/2;
    simState.orbitYaw = simState.orbitPitch = 0;
  }
}
export function Cybercab({shadow}: {shadow: THREE.Material}) {
  const car = useMemo(() => electricVehicle('Cybercab',true), []);
  const door = useMemo(() => car.getObjectByName('door')!, [car]);
  const wheels = useMemo(() => ['fl','fr','rl','rr'].map(id => car.getObjectByName('wheel-'+id)!), [car]);
  useFrame((_,delta) => {
    const dt = Math.min(delta,.05);
    const riding = cab.state === 'riding';
    if (!eligible() || (riding && Math.hypot(cab.x-simState.playerPos.x, cab.z-simState.playerPos.z)>10)
        || ((cab.state === 'dispatch' || cab.state === 'waiting') && pickupDistance()>55)) {
      cab.state = 'idle';
    }
    car.visible = cab.state !== 'idle';
    if (!car.visible) return;
    if (!simState.controlsOpen && !simState.customizerOpen) stepCab(dt,trafficClock.seconds);
    if (riding && cab.state === 'arrived') leave();
    car.position.set(cab.x, getTravelHeight(cab.x, cab.z)+.095, cab.z);
    car.rotation.y = cab.yaw;
    const brakes=car.getObjectByName('stop-lamps') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    brakes.material.emissiveIntensity=THREE.MathUtils.damp(brakes.material.emissiveIntensity,cab.speed<1?3.6:.7,10,dt);
    door.visible = cab.door > .01;
    door.rotation.set(cab.door*.95, cab.door*.70,0);
    wheels.forEach(wheel => {wheel.rotation.x += dt*cab.speed/.36;});
  });
  return <primitive object={car}>
    <mesh material={shadow} rotation-x={-Math.PI/2} position-y={.016}>
      <planeGeometry args={[2.45,4.95]}/>
    </mesh>
  </primitive>;
}

export function SignalLights({z, side}: {z: number; side: number}) {
  const lamps = useMemo(() => [0xff4141,0xffb834,0x19ffab].map(color =>
    new THREE.MeshStandardMaterial({color:0x14202a,emissive:color})), []);
  useFrame(() => {
    const light = signalAspect(z,trafficClock.seconds);
    const active = light==='green' ? 2 : light==='amber' ? 1 : 0;
    for (let i=0;i<3;i++) lamps[i].emissiveIntensity = i===active ? 3.5 : .035;
  });
  return <>{lamps.map((mat,i)=><mesh key={i} material={mat} position={[0,.36*(1-i),side*.18]}>
    <sphereGeometry args={[.138,10,8]}/>
  </mesh>)}</>;
}

export function CybercabHUD() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('');
  const canOpen = eligible() && !simState.customizerOpen && !simState.controlsOpen && (nearStrip() || cab.state !== 'idle');
  function toggle() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    if (cab.state === 'waiting' && pickupDistance()<6.5) {
      simState.cameraView = 0;
      simState.orbitYaw = simState.orbitPitch = 0;
      boardCab();
    } else if (cab.state === 'idle') setOpen(v=>!v);
    else {
      if (cab.state === 'riding') leave();
      cab.state='idle';
    }
  }
  useEffect(() => {
    function refresh() {
      const visible = eligible() && !simState.customizerOpen && !simState.controlsOpen && (nearStrip() || cab.state !== 'idle');
      if (!visible) setOpen(false);
      setView(visible ? cab.state + ':' + Math.round(cab.state === 'riding' ? cab.remaining : pickupDistance()) : '');
    }
    const interval = setInterval(refresh,160);
    function key(e: KeyboardEvent) {
      if (!e.repeat && e.code==='KeyU' && eligible() && !simState.customizerOpen && !simState.controlsOpen &&
          (nearStrip() || cab.state !== 'idle')) {
        e.preventDefault();
        toggle();
        refresh();
      }
    }
    window.addEventListener('keydown',key);
    return () => { clearInterval(interval); window.removeEventListener('keydown',key); };
  }, []);
  if (!view || !canOpen) return null;
  function request(destination: Stop) {
    dispatchCab(pickupNear(simState.playerPos.x,simState.playerPos.z),destination);
    setOpen(false);
  }
  const waiting = cab.state==='waiting', riding=cab.state==='riding';
  const boarding = waiting && pickupDistance()<6.5;
  const pickup = pickupNear(simState.playerPos.x,simState.playerPos.z);
  return <div className="fixed right-3 top-14 z-30 pointer-events-auto text-white text-xs rounded-2xl bg-slate-950/90 shadow-xl border border-white/15 backdrop-blur-lg overflow-y-auto max-h-[65dvh]"
    onPointerDown={e=>e.stopPropagation()} onMouseDown={e=>e.stopPropagation()}>
    <button className="flex items-center gap-2 px-3 py-2 hover:bg-white/10 w-full" onClick={toggle}>
      <CarTaxiFront size={16} color="#ffd18c"/>
      {cab.state==='idle' ? 'Cybercab' : cab.state==='dispatch' ? 'Cab approaching' :
        boarding ? 'Board cab' : waiting ? 'Cancel pickup' : riding ? 'End ride' : 'Arrived'}
      {open ? <X size={13} /> : !simState.touchControlsEnabled && <kbd className="text-amber-200">U</kbd>}
    </button>
    {open && <div className="pb-2 w-52">
      <div className="text-slate-300 px-3 pt-1 pb-2">Choose a stop on the Strip</div>
      {stops.filter(s=>s.side!==pickup.side || Math.abs(s.z-pickup.z)>8).map(s=>
        <button key={s.name} onClick={()=>request(s)} className="flex w-full py-2.5 px-3 justify-between hover:bg-white/10">
          {s.name}<ChevronRight size={14}/>
        </button>)}
    </div>}
    {cab.state!=='idle' && <div className="px-3 pb-2 text-amber-100" role="status">
      {riding || cab.state==='arrived' ? cab.destination.name + (riding ? ' · '+Math.ceil(cab.remaining)+' m' : '') :
        (cab.pickup.side===1?'East':'West')+' curb · '+Math.ceil(pickupDistance())+' m'}
    </div>}
  </div>;
}
