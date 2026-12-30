import {streetCaster} from '../game/streetSun';
import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBarkPBR } from './Textures';

type XYZ = [number, number, number];
const bark = new THREE.MeshStandardMaterial({ color: '#ddd2bc', roughness: 0.93 });
const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.89, side: THREE.DoubleSide });
const windTime = { value: 0 };
leaf.onBeforeCompile = (shader) => {
  shader.uniforms.uCanopyTime = windTime;
  shader.vertexShader = 'uniform float uCanopyTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vec3 root = modelMatrix[3].xyz;
    #ifdef USE_INSTANCING
      root += instanceMatrix[3].xyz;
    #endif
    float phase = uCanopyTime * 1.6 + dot(root.xz, vec2(0.09, 0.055));
    float flex = smoothstep(0.28, 3.55, length(position.xz - vec2(0.62, -0.04)));
    transformed.xz += vec2(0.18, 0.08) * flex * sin(phase + position.x * 0.6);
    transformed.y += 0.09 * flex * sin(phase * 1.9 + position.z * 0.95);
  `);
};
const iron = new THREE.MeshStandardMaterial({ color: '#393d37', roughness: 0.68, metalness: 0.46 });
const soil = new THREE.MeshStandardMaterial({ color: '#473728', roughness: 0.98 });
const coconut = new THREE.MeshStandardMaterial({ color: '#716038', roughness: 0.87 });
let hasBarkMaps = false;
function prepareBark() {
  if (hasBarkMaps) return;
  hasBarkMaps = true;
  Object.assign(bark, createBarkPBR());
  bark.normalScale.set(0.54, 0.54);
}

function limb(points: XYZ[], radius: number, tip: number, segments: number) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(path, segments, radius, 8, false);
  const position = geo.attributes.position;
  const vertex = new THREE.Vector3();
  for (let row = 0; row <= segments; row++) {
    const t = row / segments;
    const center = path.getPointAt(t);
    for (let side = 0; side < 9; side++) {
      const i = row * 9 + side;
      vertex.fromBufferAttribute(position, i).sub(center).multiplyScalar(1 - (1 - tip) * t).add(center);
      position.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// A branch atlas painted from stems and paired leaves. Shared across the
// entire avenue, with alpha-tested edges for both camera and shadow passes.
const broadleaf = new THREE.MeshStandardMaterial({
  side:THREE.DoubleSide,vertexColors:true,alphaTest:.31,roughness:.87
});
broadleaf.onBeforeCompile=leaf.onBeforeCompile;
function prepareLeaves(){
  if(broadleaf.map)return;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d')!;
  let seed=178;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647;}
  ctx.lineCap='round';
  function stem(x:number,y:number,dx:number,dy:number,width:number){
    ctx.strokeStyle='#696043';
    ctx.lineWidth=width;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);ctx.stroke();
  }
  stem(128,256,0,-226,4);
  for(let i=0;i<14;i++){
    const x=128,y=228-i*13;
    const dx=(i%2?-1:1)*(50+Math.sin(i*.24)*46);
    const dy=-40-rand()*30;
    stem(x,y,dx,dy,2);
    for(let k=1;k<=11;k++){
      ctx.save();
      ctx.translate(x+k*dx/11,y+k*dy/11);
      ctx.rotate(Math.atan2(dy,dx)+(k%2?1:-1)*(.48+rand()*.66));
      const l=19+rand()*17;
      const value=56+rand()*33;
      ctx.fillStyle='hsl(78 30% '+value+'%)';
      ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(.41*l,-16,l,0);
      ctx.quadraticCurveTo(.42*l,15,0,0);ctx.fill();
      ctx.strokeStyle='#ffffff50';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(.87*l,0);ctx.stroke();
      ctx.restore();
    }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.anisotropy=4;
  broadleaf.map=map;
}

const tree = (() => {
  const branches = [limb([[0, 0.16, 0], [-0.14, 1.5, 0.04], [0.13, 2.8, -0.09], [0.02, 4.5, 0.16]], 0.36, 0.19, 9)];
  const crowns: THREE.BufferGeometry[] = [];
  const palettes = ['#436a4a', '#537849', '#628548', '#769752', '#3f6145', '#8d9c56'];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996;
    const r = 1.05 + (i % 3) * 0.52;
    const y = 3.95 + (i % 5) * 0.34;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    const start: XYZ = [0.04, 1.98 + (i % 4) * 0.42, -0.035];
    const fork: XYZ = [x * 0.53, y - 0.61, z * 0.67];
    branches.push(limb([start, fork, [x, y + 0.1, z]], 0.14 + (i % 3) * 0.022, 0.17, 5));
    branches.push(limb([fork, [x * 0.89 + 0.37, y - 0.21, z * 0.89 - 0.33], [x + 0.52, y + 0.02, z - 0.41]], 0.069, 0.085, 4));
    for (let j = 0; j < 3; j++) {
      const theta = a + j * 2.09;
      const tint = new THREE.Color(palettes[(i+j*2)%palettes.length]);
      const cx=x+Math.sin(theta)*(.18+j*.23),cz=z+Math.cos(theta)*(.18+j*.23);
      for(let k=0;k<19;k++){
        const turn=k*2.39996+theta;
        const rise=(k+.5)/9.5-1;
        const spread=Math.sqrt(1-rise*rise);
        const card=new THREE.PlaneGeometry(1.25-j*.08,1.35-j*.1);
        card.rotateX(1.03+rise*.98).rotateY(turn);
        card.translate(cx+.61*spread*Math.sin(turn),y+j*.21+.55*rise,cz+.61*spread*Math.cos(turn));
        const colors=[];
        for(const brightness of [1.65,1.45,.57,.71]){
          const light=brightness*(.92+.44*rise);
          colors.push(tint.r*light,tint.g*light,tint.b*light);
        }
        card.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
        crowns.push(card);
      }
    }
  }
  const trunk = mergeGeometries(branches);
  const canopy = mergeGeometries(crowns);
  [...branches, ...crowns].forEach((geometry) => geometry.dispose());
  const grateParts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.93, 0.052, 5, 28).rotateX(-Math.PI / 2),
    new THREE.TorusGeometry(0.43, 0.026, 5, 24).rotateX(-Math.PI / 2),
    new THREE.TorusGeometry(0.68, 0.021, 5, 28).rotateX(-Math.PI / 2)];
  for (let i = 0; i < 20; i++) {
    const a = i * Math.PI / 10;
    grateParts.push(new THREE.BoxGeometry(0.036, 0.035, 0.51).translate(0, 0, 0.68).rotateY(a));
  }
  const grate = mergeGeometries(grateParts);
  grateParts.forEach((geometry) => geometry.dispose());
  return { trunk, canopy, grate };
})();

const soilDisc = new THREE.CylinderGeometry(0.96, 0.96, 0.06, 24);
export function BotanicalTree({ yaw = 0, scale = 1 }: { yaw?: number; scale?: number }) {
  prepareBark();
  prepareLeaves();
  return <group rotation-y={yaw} scale={scale}>
    <mesh geometry={soilDisc} material={soil} position-y={0.18} receiveShadow />
    <mesh geometry={tree.grate} material={iron} position-y={0.225} receiveShadow />
    <mesh geometry={tree.trunk} material={bark} onUpdate={streetCaster} castShadow receiveShadow />
    <mesh geometry={tree.canopy} material={broadleaf} onUpdate={streetCaster} castShadow receiveShadow />
  </group>;
}

const palm = (() => {
  const trunk = limb([[0, -0.14, 0], [-0.11, 1.12, 0.03], [0.14, 2.56, 0.13], [0.55, 3.93, 0.04], [0.62, 5.13, -0.04]], 0.29, 0.48, 16);
  const leaves: THREE.BufferGeometry[] = [];
  const yellow = new THREE.Color('#899748'), green = new THREE.Color('#3b7550'), jade = new THREE.Color('#477b47');
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 6; i++) {
    const angle = (i + layer * 0.35) * Math.PI / 3;
    const length = 3.28 - layer * 0.66 + (i % 3 - 1) * 0.2;
    const points: number[] = [];
    const colors: number[] = [];
    const curve = (t: number) => new THREE.Vector3(0.13 * Math.sin(t * Math.PI), (0.66 + layer * 0.37) * Math.sin(t * Math.PI * 0.93) - t * t * (1.46 - layer * 0.6), t * length);
    const triangle = (v1: THREE.Vector3, v2: THREE.Vector3, v3: THREE.Vector3, t: number, ridge: boolean) => {
      points.push(...v1.toArray(), ...v2.toArray(), ...v3.toArray());
      const color = green.clone().lerp(layer % 2 ? jade : yellow, (0.19 + t * 0.64) * (ridge ? 0.79 : 1));
      colors.push(color.r, color.g, color.b, color.r * 1.04, color.g * 1.04, color.b * 1.04, color.r * 0.86, color.g * 0.86, color.b * 0.86);
    };
    for (let j = 0; j < 16; j++) {
      const t = j / 16;
      const base = curve(t);
      const next = curve((j + 1) / 16);
      const width = Math.sin(Math.PI * t) ** 0.82 * (0.58 - layer * 0.045) + 0.028;
      for (const side of [-1, 1]) {
        const fold = base.clone().add(new THREE.Vector3(side * width * 0.39, -width * 0.21, 0.075));
        const edge = next.clone().add(new THREE.Vector3(side * width, -width * 0.69, 0.13 + 0.065 * (j % 2)));
        triangle(base, fold, next, t, true);
        if (j > 1) triangle(next, fold, edge, t, false);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.rotateY(angle).translate(0.62, 5.05 + layer * 0.08, -0.04);
    geometry.computeVertexNormals();
    leaves.push(geometry);
  }
  const fronds = mergeGeometries(leaves);
  leaves.forEach((geometry) => geometry.dispose());
  const nuts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 0.4;
    nuts.push(new THREE.SphereGeometry(0.17, 9, 6).scale(1, 1.2, 0.92).translate(0.62 + 0.24 * Math.cos(angle), 4.93 - i % 2 * 0.14, -0.04 + 0.24 * Math.sin(angle)));
  }
  const coconuts = mergeGeometries(nuts);
  nuts.forEach((geometry) => geometry.dispose());
  return { trunk, fronds, coconuts };
})();

export function CoastalPalm({ position, yaw = 0, scale = 1 }: { position: XYZ; yaw?: number; scale?: number }) {
  prepareBark();
  return <group position={position} rotation-y={yaw} scale={scale}>
    <mesh geometry={palm.trunk} material={bark} onUpdate={streetCaster} castShadow receiveShadow />
    <mesh geometry={palm.fronds} material={leaf} onUpdate={streetCaster} castShadow receiveShadow />
    <mesh geometry={palm.coconuts} material={coconut} castShadow />
  </group>;
}

export type PalmLocation = { position: XYZ; yaw: number; scale: number };

// The same foliage geometry is also used by individual palms on the islands.
export function PalmGrove({ palms }: { palms: PalmLocation[] }) {
  const grove = useRef<THREE.Group>(null);
  prepareBark();
  useLayoutEffect(() => {
    const pivot = new THREE.Object3D();
    for (const mesh of grove.current!.children as THREE.InstancedMesh[]) {
      palms.forEach(({ position, yaw, scale }, i) => {
        pivot.position.fromArray(position);
        pivot.rotation.y = yaw;
        pivot.scale.setScalar(scale);
        pivot.updateMatrix();
        mesh.setMatrixAt(i, pivot.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [palms]);
  useFrame(({ clock }) => { windTime.value = clock.elapsedTime; });
  return <group ref={grove}>
    <instancedMesh args={[palm.trunk, bark, palms.length]} onUpdate={streetCaster} castShadow receiveShadow />
    <instancedMesh args={[palm.fronds, leaf, palms.length]} onUpdate={streetCaster} castShadow receiveShadow />
    <instancedMesh args={[palm.coconuts, coconut, palms.length]} />
  </group>;
}
