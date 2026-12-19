import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildCornerGuides, cornerWarning, GRAND_PRIX_LENGTH, previewRaceDistance, advanceRival, gridState, startSignal, raceRivals, sampleGrandPrix } from '../game/grandPrix';
import { simState } from '../game/store';
import { getTravelHeight } from '../game/worldMath';
import { WorldSectionBatch, type WorldFinish, type Vec3, type WorldPart } from './WorldSections';

import { rivalRig } from '../game/rivalRig';

const racers = raceRivals;
const concrete: WorldFinish = { material: 'masonry', roughness: 0.75 };
const steel: WorldFinish = { material: 'metal', roughness: 0.43, metalness: 0.23 };

function makeBarriers() {
  const parts: WorldPart[] = [];
  let number = 0;
  function block(x: number, z: number, yaw: number, length: number) {
    const y = getTravelHeight(x, z);
    const owner = 'Grand Prix barrier ' + number;
    const color = number++ % 2 === 0 ? '#ba402e' : '#dedad0';
    parts.push({ owner, label: 'Race barrier', finish: 'concrete', color,
      position: [x, y + 0.43, z], size: [length, 0.86, 0.78], yaw, durability: 165 });
    for (const lateral of [-0.406, 0.406]) {
      const position: Vec3 = [x + Math.sin(yaw) * lateral, y + 0.64, z + Math.cos(yaw) * lateral];
      parts.push({ owner, label: 'Race barrier reflector', finish: 'steel', color: '#e8c479',
        position, size: [length * 0.73, 0.09, 0.04], yaw, solid: false, durability: 28 });
    }
  }
  // Close the side streets at the first corner, leaving the racing line and runoff clear.
  for (let x = -13; x <= 13; x += 3.7) block(x, 66, 0, 3.48);
  for (let z = 72; z <= 89; z += 3.5) block(-24, z, Math.PI / 2, 3.29);
  for (let x = -12; x <= 13; x += 3.7) block(x, -186, 0, 3.48);
  return {
    bodies: parts.filter((part) => part.finish === 'concrete'),
    reflectors: parts.filter((part) => part.finish === 'steel'),
  };
}

function StartFinish() {
  const [banner, paint] = useMemo(() => {
    function texture(width:number, height:number, draw:(ctx:CanvasRenderingContext2D)=>void) {
      const canvas=document.createElement('canvas');
      canvas.width=width;
      canvas.height=height;
      draw(canvas.getContext('2d')!);
      const map=new THREE.CanvasTexture(canvas);
      map.colorSpace=THREE.SRGBColorSpace;
      map.anisotropy=4;
      return map;
    }
    const sign=texture(2048,128,ctx=>{
      ctx.fillStyle='#101d31';
      ctx.fillRect(0,0,2048,128);
      ctx.fillStyle='#ff633d';
      ctx.fillRect(0,119,2048,9);
      ctx.fillStyle='#fff4df';
      ctx.font='italic 900 82px sans-serif';
      ctx.fillText('AZUREA',38,93);
      ctx.fillText('COASTLINE   /   GRAND PRIX',812,93);
      for(let i=0;i<5;i++) for(let j=0;j<4;j++) if((i+j)%2===0) ctx.fillRect(1898+i*30,j*30,30,30);
    });
    const road=texture(1024,1024,ctx=>{
      ctx.fillStyle='#fff6da';
      for(let i=0;i<40;i++) for(let j=0;j<3;j++) {
        ctx.fillStyle=(i+j)%2===0?'#fff6da':'#18212a';
        ctx.fillRect(i*25.6,65+j*25.6,26,26);
      }
      ctx.strokeStyle='#fff6da';
      ctx.lineWidth=7;
      for (const [x,z] of [[-7,143],...racers.map(r=>[-7-r.lane,143-r.grid])]) {
        const u=(x+15)*51.2,v=(z-135-2.6)*51.2;
        ctx.beginPath();
        ctx.moveTo(u-70,v+78);ctx.lineTo(u-70,v);ctx.lineTo(u+70,v);ctx.lineTo(u+70,v+78);
        ctx.stroke();
      }
    });
    return [sign,road];
  },[]);
  useEffect(()=>()=>{banner.dispose();paint.dispose();},[banner,paint]);
  return <>
    <mesh position={[0,5.84,.29]}>
      <planeGeometry args={[31,1.94]}/>
      <meshBasicMaterial map={banner}/>
    </mesh>
    <mesh position={[0,5.84,-.29]} rotation={[0,Math.PI,0]}>
      <planeGeometry args={[31,1.94]}/>
      <meshBasicMaterial map={banner}/>
    </mesh>
    <mesh receiveShadow position={[-5,.078,8]} rotation={[-Math.PI/2,0,0]}>
      <planeGeometry args={[20,20]}/>
      <meshStandardMaterial map={paint} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} alphaTest={.45} roughness={.83}/>
    </mesh>
  </>;
}

// One batch for all corners. Vertex colors leave a dark rim around each
// directional stripe so the line stays legible over white crosswalks.
function CornerGuides() {
  const guides = useMemo(buildCornerGuides, []);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const palette = useMemo(() => ['#29f1cf', '#ffbe24', '#ff3924'].map(c => new THREE.Color(c)), []);
  const geometry = useMemo(() => {
    const vertices: number[] = [], colors: number[] = [];
    for (const side of [-1, 1]) {
      for (const rim of [true, false]) {
        const width = side * (rim ? 1.45 : 1.29);
        const h = rim ? .38 : .25;
        const y = rim ? 0 : .008;
        const tip = rim ? 1 : .97;
        for (const [x,z] of [[0,tip+h],[width,h],[width,-h],[0,tip+h],[width,-h],[0,tip-h]]) {
          vertices.push(x,y,z);
          const brightness = rim ? .018 : 1;
          colors.push(brightness,brightness,brightness);
        }
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    shape.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    return shape;
  }, []);
  React.useLayoutEffect(() => {
    const batch = mesh.current!;
    const matrix = new THREE.Matrix4();
    guides.forEach(({position,yaw}, i) => {
      batch.setMatrixAt(i, matrix.makeRotationY(yaw).setPosition(position.x, position.y + .18, position.z));
      batch.setColorAt(i, palette[0]);
    });
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingSphere();
  }, [guides,palette]);
  useFrame(() => {
    const batch = mesh.current!;
    batch.visible = !simState.startMenuOpen && simState.mode === 'CAR';
    if (!batch.visible) return;
    for (let i = 0; i < guides.length; i++) {
      batch.setColorAt(i, palette[cornerWarning(simState.carSpeed, guides[i].speed)]);
    }
    batch.instanceColor!.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[geometry, undefined, guides.length]}>
    <meshBasicMaterial vertexColors side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
  </instancedMesh>;
}

export function GrandPrixCourse() {
  const [visible, setVisible] = useState(() => simState.startMenuOpen || simState.gameMode === 'GRAND_PRIX');
  const models = useRef<(THREE.Group | null)[]>([]);
  const barriers = useMemo(makeBarriers, []);
  const point = useMemo(() => new THREE.Vector3(), []);

  const startLights = useRef<THREE.MeshStandardMaterial[]>([]);
  const activity = useRef({ elapsed: 0, rival: racers.map(gridState) });
  const rigs = useRef<ReturnType<typeof rivalRig>[]>([]);
  const bounds = useRef(racers.map(()=>({width:.89,length:2.175})));
  const [cars, setCars] = useState<(THREE.Object3D | null)[]>([]);
  useEffect(() => {
    let disposed = false;
    const loader = new GLTFLoader();
    racers.forEach((spec, index) => {
      loader.load('/models/' + spec.file + '.glb', ({ scene }) => {
        if (disposed) return;
        const box = new THREE.Box3().setFromObject(scene);
        const size = box.getSize(new THREE.Vector3());
        const scale = Math.min(1.65, 4.6 / Math.max(size.x, size.z));
        bounds.current[index] = {width:size.x*scale/2,length:size.z*scale/2};
        const center = box.getCenter(new THREE.Vector3());
        scene.scale.multiplyScalar(scale);
        scene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        });
        rigs.current[index]=rivalRig(scene);
        setCars((current) => {
          const incoming = [...current];
          incoming[index] = scene;
          return incoming;
        });
      });
    });
    return () => { disposed = true; };
  }, []);

  useFrame(({ clock }, delta) => {
    const preview = simState.startMenuOpen;
    const active = preview || simState.gameMode === 'GRAND_PRIX';
    if (visible !== active) setVisible(active);
    simState.raceTraffic.length = 0;
    if (!active) return;
    const seconds = preview ? clock.elapsedTime : simState.raceElapsed;
    const countdown = simState.raceCountdown;
    const stats = activity.current;
    const reset = !preview && (countdown > 0 || seconds < stats.elapsed);
    if (!preview) stats.elapsed = seconds;
    startLights.current.forEach((light, index) => {
      const signal = startSignal(countdown,seconds,index);
      light.emissive.set(signal === 'green' ? '#24ff87' : signal === 'red' ? '#ff1504' : '#101626');
      light.emissiveIntensity = signal === 'off' ? .14 : 2.4;
    });
    racers.forEach((spec, index) => {
      const root = models.current[index];
      if (!root) return;
      const rival = stats.rival[index];
      if (reset) {
        Object.assign(rival,gridState(spec));
      } else if (!preview) {
        advanceRival(stats.rival,index,seconds,Math.min(.05,delta),
          simState.mode==='CAR' ? simState.carPos : null,simState.carYaw,simState.carSpeed);
      }
      const distance = preview ? previewRaceDistance(seconds, index) : rival.distance;
      const yaw = sampleGrandPrix(distance, point, preview ? spec.lane : rival.lane) + (preview ? 0 : rival.steer);
      if (!preview) simState.raceRivalDistances[index] = distance;
      rigs.current[index]?.(distance,yaw,preview ? 29 : rival.speed,Math.min(delta,.05),reset);
      root.position.copy(point);
      root.rotation.set(0, yaw, 0);
      if (!preview) simState.raceTraffic.push([point.x, point.y, point.z, yaw, rival.speed, bounds.current[index].width, bounds.current[index].length]);
    });
  });

  const curb = useMemo(() => {
    const parts: WorldPart[] = [];
    const sample = new THREE.Vector3();
    for (let distance = 10; distance < GRAND_PRIX_LENGTH; distance += 3.4) {
      if (!(distance < 54 || distance > GRAND_PRIX_LENGTH - 99 || (distance > 239 && distance < 294))) continue;
      const yaw = sampleGrandPrix(distance, sample, distance < 54 ? -4.2 : 4.5);
      parts.push({ owner: 'Grand Prix curbing', label: 'Apex curb', finish: 'masonry',
        position: [sample.x, sample.y - 0.025, sample.z], size: [0.44, 0.13, 3.38], yaw,
        color: parts.length % 2 === 0 ? '#f0dfc2' : '#ac372d', solid: false, durability: 38 });
    }
    return parts;
  }, []);

  if (!visible) return null;
  return (
    <group>
      <CornerGuides />
      <WorldSectionBatch parts={curb} finish={concrete} />
      <group position={[0, getTravelHeight(0, 137), 137]}>
        <StartFinish/>
        <mesh position={[0, 5.5, 0]}><boxGeometry args={[31, 0.7, 0.54]} /><meshStandardMaterial color="#353d42" metalness={0.55} /></mesh>
        {[-15.4, 15.4].map((x) => (
          <mesh key={x} position={[x, 2.6, 0]} castShadow><boxGeometry args={[0.31, 5.2, 0.38]} /><meshStandardMaterial color="#535e61" metalness={0.65} /></mesh>
        ))}
        {[0, 1, 2].map((index) => (
          <mesh key={index} position={[-8.4 + index * 1.4, 5.8, 0.4]}>
            <boxGeometry args={[.94, .84, .18]} />
            <meshStandardMaterial color="#301f22" ref={(light) => { if (light) startLights.current[index] = light; }} />
          </mesh>
        ))}
      </group>
      <WorldSectionBatch parts={barriers.bodies} finish={concrete} />
      <WorldSectionBatch parts={barriers.reflectors} finish={steel} />
      {racers.map((spec, i) => (
        <group key={spec.file} ref={(group) => { models.current[i] = group; }}>
          <mesh rotation={[-Math.PI/2,0,0]}>
            <planeGeometry args={[2.72,5.48]}/>
            <shaderMaterial transparent depthWrite={false}
              vertexShader={`varying vec2 pad;
                void main(){pad=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
              fragmentShader={`varying vec2 pad;
                void main(){
                  float mask=length(max(abs(pad)-vec2(.42,.62),0.)*vec2(1.7,2.6));
                  gl_FragColor=vec4(.012,.018,.026,.62*(1.-smoothstep(.08,1.,mask)));
                }`}/>
          </mesh>
          {cars[i] ? <primitive object={cars[i]!} /> : (
            <mesh position={[0, 0.55, 0]} castShadow>
              <boxGeometry args={[1.78, 0.76, 4.35]} />
              <meshPhysicalMaterial color={spec.color} metalness={0.55} roughness={0.28} clearcoat={0.75} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
