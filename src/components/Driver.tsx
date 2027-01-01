import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import {coastalNow} from '../game/coastalPlay';
import {JET_SKI} from '../game/marina';
import {skiConsole,screens,handlebars,dial,drivingGrip,panel,steerDriver,wheel} from '../game/driver';
import {simState} from '../game/store';

const up=new T.Vector3(0,1,0);
export function Driver({marine,input}:{marine:boolean,input:{current:number}}){
  const standard=useRef<T.Group>(null);
  const compact=useRef<T.Group>(null);
  const steering=useRef<T.Group>(null);
  const mount=useRef<T.Group>(null);
  const arms=useRef<T.Group>(null);
  const kit=useMemo(()=>({dash:panel(marine),ski:marine?skiConsole():null,displays:screens(),bars:marine?handlebars():null,wheel:wheel(marine),hands:[drivingGrip(-1),drivingGrip(1)],screen:dial(),end:new T.Vector3()}),[marine]);
  useEffect(()=>()=>{kit.dash.dispose();kit.ski?.dispose();kit.displays.dispose();kit.bars?.dispose();kit.wheel.dispose();kit.hands.forEach(g=>g.dispose());kit.screen.map.dispose()},[kit]);
  useFrame((_,dt)=>{
    const rim=steering.current;
    if(!rim || !arms.current || simState.cameraView!==1 || simState.mode!==(marine?'BOAT':'CAR'))return;
    const ski=marine && simState.activeBoatIdx===JET_SKI;
    if(standard.current)standard.current.visible=!ski;
    if(compact.current)compact.current.visible=ski;
    const angle=steerDriver(ski?rim.rotation.y:rim.rotation.z,input.current*(ski?.4:.75),dt);
    rim.rotation.set(0,ski?angle:0,ski?0:angle);
    rim.children[0].visible=!ski;
    if(marine)rim.children[3].visible=ski;
    if(mount.current)mount.current.position.y=ski?-.274:-.349;
    const boost=marine && (simState.gameMode==='FREE_ROAM'||simState.gameMode==='WORLD_TOUR')
      ? simState.coastal.hydroUntil-coastalNow() : 0;
    kit.screen.update(marine?simState.boatSpeed:simState.carSpeed,
      (marine?simState.boatDamage:simState.carDamage).hp,marine,boost);
    arms.current.children.forEach((arm,i)=>{
      const side=i?1:-1;
      const hand=rim.children[i+1];
      hand.position.set(side*(ski?.239:.155),ski?.024:.059,0);
      hand.rotation.z=side*(ski?-Math.PI/2:.36);
      arm.position.set(side*.033,-.047,.021).applyQuaternion(hand.quaternion)
        .add(hand.position).applyQuaternion(rim.quaternion);
      const d=kit.end.set(side*.31,-.28,.24).sub(arm.position);
      arm.scale.y=d.length();
      arm.quaternion.setFromUnitVectors(up,d.normalize());
    });
  // Read physics after Vehicles (priority 0), before CoastCamera (priority 1).
  },.5);
  return <>
    <group ref={standard}>
    <mesh geometry={kit.dash}><meshStandardMaterial vertexColors roughness={.59} metalness={.21}/></mesh>
    <mesh geometry={kit.displays}><meshBasicMaterial map={kit.screen.map} toneMapped={false}/></mesh>
    </group>
    {kit.ski && <group ref={compact} visible={false}>
      <mesh geometry={kit.ski}><meshStandardMaterial vertexColors roughness={.36} metalness={.22}/></mesh>
      <mesh position={[0,-.28,-.646]}><planeGeometry args={[.35,.105]}/><meshBasicMaterial map={kit.screen.map} toneMapped={false}/></mesh>
    </group>}
    <group ref={mount} position={[0,-.349,-.504]} rotation-x={-.21}>
      <group ref={steering}>
        <mesh geometry={kit.wheel}><meshStandardMaterial vertexColors emissive="#141c25" roughness={.52} metalness={.12}/></mesh>
        {kit.hands.map((g,i)=><mesh key={i} position={[i?.155:-.155,.059,0]} rotation-z={i?.36:-.36} geometry={g}><meshStandardMaterial vertexColors emissive="#263141" roughness={.75}/></mesh>)}
        {kit.bars && <mesh geometry={kit.bars}><meshStandardMaterial vertexColors roughness={.54}/></mesh>}
      </group>
      <group ref={arms}>{[-1,1].map(side=><group key={side}><mesh position-y={.5}><cylinderGeometry args={[.062,.032,1,16]}/><meshStandardMaterial color="#222e39" roughness={.85}/></mesh></group>)}</group>
    </group>
  </>;
}
