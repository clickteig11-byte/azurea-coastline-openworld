import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { registerTravelSurface } from '../game/worldMath';
import { registerWorldSection } from '../game/worldDamage';
import { VILLA, ACCENTS, villageSurface, type CoastActivities } from '../game/coastLife';
import { WorldSectionBatch, type WorldPart, type WorldFinish, type Vec3 } from './WorldSections';

const teak = ['#b67d54', '#ba8762', '#af7953', '#c2926e', '#aa7452'];
const stucco = '#f7e9cf';
const metal = '#253436';
const finishes: Record<string, WorldFinish> = {
  plaster: { material: 'masonry', roughness: 0.92 },
  oak: { material: 'wood', roughness: 0.75 },
  bronze: { material: 'metal', roughness: 0.4, metalness: 0.28 },
  glow: { material: 'glass', roughness: 0.22, emissive: '#ffb341' },
};

// Local -X faces the sea. The entrance lines up with the village timber walk.
function villaBatches() {
  const batches: Record<string, WorldPart[]> = {};
  function box(position: Vec3, size: Vec3, color: string, finish = 'plaster', solid = false) {
    const [x,y,z] = position;
    (batches[finish] ??= []).push({
      position: [VILLA.x + x, VILLA.y + y, VILLA.z + z], size, color, finish,
      owner: 'Casa Sol', label: 'Villa ' + finish, solid, permanent: true,
    });
  }
  const wood = (i: number) => teak[i % teak.length];
  // The floating slab is supported on piers where the beach falls away.
  box([-0.5,-0.32,0],[21,0.49,18],stucco);
  for (let x = -10; x <= 10; x += 5) for (const z of [-8, 0, 8])
    box([x,-2.27,z],[0.48,3.56,0.48],metal,'bronze');
  for (let i = 0; i < 100; i++)
    box([-10.895 + i * 0.21,-0.04,0],[0.205,0.08,18],wood((i * 23 + (i % 4)) % 7),'oak');
  for (let i = 0; i < 50; i++)
    box([10.1 + i * 0.2,-0.068,0],[0.195,0.136,3.5],wood(i * 7),'oak');
  for (const side of [-1, 1]) {
    box([15,-0.24,side * 1.55], [10,0.24,0.15], metal,'bronze');
    for (const x of [11,14,17,19.7]) {
      box([x,0.34,side * 1.59],[0.14,1.13,0.14],metal,'bronze',true);
      box([x,0.96,side * 1.59],[0.133,0.13,0.133],'#fff0aa','glow');
    }
    box([15.32,1.09,side * 1.59],[9.08,0.12,0.15],wood(1),'oak',true);
    box([15.32,0.59,side * 1.59],[9.08,0.04,0.04],metal,'bronze');
    box([0,1.99,side * 6],[12,3.98,0.22],stucco,'plaster',true);
    box([6,1.99,side * 4],[0.25,3.98,4],stucco,'plaster',true);
    for (let i = 0; i < 24; i++)
      box([6.18,1.97,side * (2.03 + i * 0.165)],[0.21,3.95,0.092],wood(i),'oak');
    box([6.2,3.61,0],[0.55,0.58,4.2],metal,'bronze');
    box([6.35,3.3,side * 2.8],[0.15,0.09,1.05],'#ffea99','glow');
    box([-6,2,side * 5.91],[0.27,4,0.27],metal,'bronze',true);
    box([-6,2,side * 1.96],[0.12,4,0.12],metal,'bronze',true);
    box([-6,0.14,side * 3.95],[0.18,0.28,3.98],metal,'bronze');
    box([-6,3.86,side * 3.95],[0.18,0.28,3.98],metal,'bronze');
    box([-8.8,1.99,side * 5.97],[0.22,3.98,0.22],wood(0),'oak',true);
    box([-9.03,4.08,side * 5.97],[0.3,0.24,0.37],metal,'bronze');
    for (let i = 0; i < 8; i++) {
      box([8.7,0.48,side * (2.3+i*0.45)],[0.95,0.96,0.435],stucco);
      for (const dx of [-0.22,0,0.22]) {
        const h = 0.45 + 0.27 * Math.sin(i * 100 + dx * 8);
        box([8.7+dx,0.96+h/2,side * (2.3+i*0.45)],[0.19,h,0.4],['#638146','#5d834c','#81964b'][i%3]);
      }
    }
  }
  // Slatted rear pergola and brushed bronze cap with warm recessed soffit.
  for (let i=0;i<11;i++) box([-6.7-i*0.23,4.05,0],[0.11,0.26,12.24],wood(i),'oak');
  box([0.45,4.11,0],[14.1,0.33,13.4],stucco,'plaster',true);
  box([0.45,4.34,0],[14.25,0.15,13.55],metal,'bronze');
  box([0.45,3.94,0],[14.21,0.045,13.53],'#ffe9aa','glow');
  box([0,3.9,0],[12,0.09,12],stucco);
  // Accent slats behind the bed, nightstands, lounge shelving and books.
  for (let i=0;i<31;i++) box([-4.8+i*0.165,1.94,-5.82],[0.158,3.87,0.18],wood(i),'oak');
  for (const x of [-4.25,-0.35]) {
    box([x,0.31,-5.19],[0.94,0.62,0.93],metal,'bronze',true);
    box([x,0.66,-5.19],[1.01,0.08,1],wood(1),'oak');
    box([x,0.39,-4.72],[0.81,0.31,0.055],wood(3),'oak');
  }
  box([4.12,0.53,-5.36],[3.25,1.06,0.98],metal,'bronze',true);
  for (let i=0;i<5;i++) box([2.84+i*0.64,0.57,-4.86],[0.625,0.86,0.07],wood(i),'oak');
  box([4.12,1.1,-5.36],[3.41,0.11,1.17],stucco);
  for (const h of [1.93,2.59]) {
    box([4.13,h,-5.61],[3.2,0.08,0.48],wood(0),'oak');
    for (let i=0;i<8;i++) {
      const height = 0.25 + 0.1 * Math.cos(i*4.56);
      box([2.78+i*0.086+(h<2?0.1:1.86),h+height/2+0.04,-5.54],[0.077,height,0.23],
        [metal,stucco,'#c76444','#135356'][i%4]);
    }
  }
  // Deck balustrade, ocean-facing daybeds.
  for (let z=-8.7;z<9;z+=2.9) box([-10.78,0.56,z],[0.1,1.12,0.12],metal,'bronze');
  box([-10.78,1.15,0],[0.14,0.1,17.54],wood(1),'oak',true);
  for (const y of [0.36,0.73]) box([-10.78,y,0],[0.03,0.03,17.5],metal,'bronze');
  return Object.entries(batches);
}
const batches = villaBatches();

const fittings: [string,number,number,number,number?,number?][] = [
  ['sofa',0.45,0.03,4.94,Math.PI,1.31],
  ['coffee',0.32,0.03,3.39,Math.PI/2,1.38],
  ['chair',-2.01,0.03,3.63,2.12], ['chair',2.8,0.03,3.68,-2.1],
  ['plant',4.95,0,4.61,0,1.75],['plant',-4.76,0,5.17,1.7,1.43],
  ['vase',4.47,1.16,-5.29,0,1.37], ['vase',4.75,1.16,-5.29,0,0.86],
  ['lamp',0.41,2.32,3.28,0,1.34],['lamp',-4.2,2.08,-5.18,0,1.52],['lamp',-0.49,2.08,-5.18,0,1.52],
];
const loadFurniture = (() => {
  let promise: Promise<THREE.Group> | undefined;
  return () => promise ??= new GLTFLoader().loadAsync('/models/villa.glb').then(({scene}) => {
    const result = new THREE.Group();
    for (const [key,x,y,z,yaw=0,s=1] of fittings) {
      const item = scene.getObjectByName(key)!.clone();
      item.position.set(x,y,z);
      item.rotation.y = yaw;
      item.scale.setScalar(s);
      item.traverse(child=>{ child.receiveShadow = true; });
      result.add(item);
    }
    return result;
  }).catch(error=>{ promise = undefined; throw error; });
})();

function Plaque() {
  const map = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 768; canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#153438'; ctx.fillRect(0,0,768,256);
    ctx.strokeStyle = '#dab587'; ctx.lineWidth = 3; ctx.strokeRect(13,13,742,230);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff3dc'; ctx.font = 'italic 124px Georgia,serif';
    ctx.fillText('Casa Sol',384,144);
    ctx.font = '600 26px sans-serif'; ctx.fillStyle = '#e8c49e';
    ctx.fillText('S U R F    V I L L A G E     /     0 1',384,204);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, []);
  useEffect(()=>()=>map.dispose(),[map]);
  return <mesh position={[6.33,2.18,4]} rotation-y={Math.PI/2}>
    <planeGeometry args={[3.2,1.07]} />
    <meshStandardMaterial map={map} emissiveMap={map} emissive="#ffffff" emissiveIntensity={0.5}/>
  </mesh>;
}

function Interior({palette}: {palette: number}) {
  const [furniture, setFurniture] = useState<THREE.Group>();
  useEffect(() => {
    let current = true;
    loadFurniture().then(g=>{ if (current) setFurniture(g); }).catch(error=>console.warn('Casa Sol model unavailable',error));
    return () => { current = false; };
  }, []);
  const color = ACCENTS[palette].color;
  const cushions = useMemo(() => new RoundedBoxGeometry(1,1,1,2,0.15),[]);
  useEffect(()=>()=>cushions.dispose(),[cushions]);
  return <>
    {furniture && <primitive object={furniture} dispose={null}/>}
    <Plaque/>
    {[-1,1].map(side=><mesh key={side} position={[-6,2,3.95*side]} rotation-y={Math.PI/2}>
      <planeGeometry args={[3.96,3.44]} />
      <meshStandardMaterial color="#94cad2" transparent opacity={0.23} depthWrite={false} side={THREE.DoubleSide} roughness={0.19} />
    </mesh>)}
    <group position={[-2.3,0,-4.25]}>
      <mesh geometry={cushions} position-y={0.23} scale={[2.91,0.45,2.87]}><meshStandardMaterial color={metal}/></mesh>
      <mesh geometry={cushions} position-y={0.58} scale={[2.85,0.37,2.81]}><meshStandardMaterial color="#fff9e8"/></mesh>
      <mesh geometry={cushions} position={[0,0.79,0.81]} scale={[2.91,0.12,0.91]}><meshStandardMaterial color={color}/></mesh>
      {[-0.69,0.69].map(x=><mesh key={x} geometry={cushions} position={[x,0.93,-0.83]} rotation-x={0.2}
        scale={[1.24,0.29,0.67]}><meshStandardMaterial color="#fcf1e0"/></mesh>)}
      <mesh position={[0,2.42,-1.3]}><circleGeometry args={[0.83,48]}/><meshStandardMaterial color="#f7ac53"/></mesh>
    </group>
    <mesh position={[0.38,0.018,3.52]} rotation-x={-Math.PI/2}>
      <planeGeometry args={[6.91,4.07]}/><meshStandardMaterial color={color} roughness={1}/></mesh>
    <mesh position={[0.38,0.02,3.52]} rotation-x={-Math.PI/2}>
      <planeGeometry args={[6.42,3.65]}/><meshStandardMaterial color="#ddc19f" roughness={1}/></mesh>
    <mesh position={[0.38,2.28,5.84]} rotation-y={Math.PI}>
      <planeGeometry args={[3.8,1.9]}/><meshStandardMaterial color={color}/></mesh>
    <mesh position={[1.28,2.5,5.82]} rotation-y={Math.PI}>
      <circleGeometry args={[0.51,44]}/><meshStandardMaterial color="#fbe8b7"/></mesh>
    {[-2.5,2.5].map(z=><group key={z} position={[-8,0,z]}>
      <mesh geometry={cushions} position-y={0.19} scale={[2.15,0.38,1.18]}><meshStandardMaterial color={metal}/></mesh>
      <mesh geometry={cushions} position-y={0.5} scale={[2.28,0.31,1.19]}><meshStandardMaterial color="#fff3d8"/></mesh>
      <mesh geometry={cushions} position={[0.76,0.78,0]} rotation-z={0.55} scale={[0.74,0.22,1.12]}><meshStandardMaterial color={color}/></mesh>
    </group>)}
  </>;
}

const obstacles: [Vec3, Vec3][] = [
  [[-2.3,0.39,-4.25],[2.88,0.78,2.85]], [[0.45,0.68,4.94],[3.52,1.36,1.17]],
  [[-2.01,0.54,3.63],[1.01,1.08,1.12]], [[2.8,0.54,3.68],[1.01,1.08,1.12]],
  [[0.32,0.31,3.39],[1.65,0.62,0.83]], [[-8,0.35,-2.5],[2.12,0.7,1.12]], [[-8,0.35,2.5],[2.12,0.7,1.12]],
  [[-6,2,3.95],[0.08,3.92,3.96]], [[-6,2,-3.95],[0.08,3.92,3.96]],
];

export const CasaSol = memo(function CasaSol({life}: {life: CoastActivities}) {
  const [close,setClose] = useState(false);
  const [palette,setPalette] = useState(life.book.palette);
  const group = useRef<THREE.Group>(null);
  useFrame(({camera})=>{
    const distance = (camera.position.x-VILLA.x)**2 + (camera.position.z-VILLA.z)**2;
    if (group.current) group.current.visible = distance < 370**2;
    if (distance < 145**2 && !close) setClose(true);
    if (distance > 175**2 && close) setClose(false);
    if (palette !== life.book.palette) setPalette(life.book.palette);
  });
  useLayoutEffect(()=>{
    const off = registerTravelSurface(villageSurface);
    const walls = obstacles.map(([[x,y,z],size])=>registerWorldSection({
      owner:'Casa Sol', label:'Interior fittings', material:'wood', hp:1, maxHp:1, permanent:true,
      center:new THREE.Vector3(VILLA.x+x,VILLA.y+y,VILLA.z+z), halfSize:new THREE.Vector3(...size).multiplyScalar(0.5),
    }));
    return ()=>{off(); walls.forEach(remove=>remove());};
  },[]);
  return <group ref={group} name="Casa Sol · Surf Village">
    {batches.map(([id,parts])=><WorldSectionBatch key={id} parts={parts} finish={finishes[id]}/>)}
    {close && <group position={[VILLA.x,VILLA.y,VILLA.z]}><Interior palette={palette}/></group>}
  </group>;
});
