import { lightSlipway } from '../game/marineLighting';
import { MarinaBay } from './MarinaBay';
import { MarinaBatch } from './MarinaSki';
import { RAIL_WIDTH, RAIL_START, MARINA_RUN_IN, BAY_RAMP, STUNT_PIER } from '../game/marina';
import { useEffect, memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { simState } from '../game/store';
import { AZUREA_RAMPS, COASTAL_ATOLLS, getTerrainHeight, getWaveHeight, marineRampHeight, registerTravelSurface, SOLIS_JETTY, SURF_VILLAGE } from '../game/worldMath';

import { AZUREA_APPROACH_LENGTH, AZUREA_BOARDWALK, SOLIS_PATH } from '../game/worldActivities';
import { CoastalPalm } from './BotanicalFoliage';
import { createAsphaltRoadTexture, createBoardwalkWoodPBR, createCedarShinglePBR, createLimestonePBR, createPalazzoPBR } from './Textures';

type XYZ = [number, number, number];
const box = new THREE.BoxGeometry();
const sphere = new THREE.SphereGeometry(1, 18, 12);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 20);
const tapered = new THREE.CylinderGeometry(0.78, 1, 1, 40);
const roof = new THREE.ConeGeometry(1, 1, 32);
const timber = new THREE.MeshStandardMaterial({ color: '#dbbba1', roughness: 0.83 });
const stone = new THREE.MeshStandardMaterial({ color: '#e0d0b7', roughness: 0.87 });
const plaster = new THREE.MeshStandardMaterial({ color: '#f2dbc0', roughness: 0.8 });
const road = new THREE.MeshStandardMaterial({ color: '#aeb3ac', roughness: 0.91 });
const marineSteel = new THREE.MeshStandardMaterial({ color: '#324d54', roughness: 0.49, metalness: 0.67 });
const roofTile = new THREE.MeshStandardMaterial({ color: '#e5cfc0', roughness: 0.84 });
let finishesReady = false;
function prepareFinishes() {
  if (finishesReady) return;
  finishesReady = true;
  timber.map = createBoardwalkWoodPBR();
  timber.bumpMap = timber.map;
  timber.bumpScale = 0.055;
  stone.map = createLimestonePBR();
  stone.bumpMap = stone.map;
  stone.bumpScale = 0.10;
  plaster.map = createPalazzoPBR();
  road.map = createAsphaltRoadTexture(false);
  road.bumpMap = road.map;
  road.bumpScale = 0.035;
  Object.assign(roofTile, createCedarShinglePBR());
}
const dockWood = ['#956044', '#ad7652', '#ba8560', '#a47150', '#c39069'];
const materials = new Map<string, THREE.MeshStandardMaterial>();
function finish(color: string) {
  let material = materials.get(color);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: 0.77 });
    materials.set(color, material);
  }
  return material;
}

const brass = new THREE.MeshStandardMaterial({ color: '#dcae54', roughness: 0.33, metalness: 0.63 });
const glass = new THREE.MeshPhysicalMaterial({ color: '#a9e4e6', metalness: 0.18, roughness: 0.12, transparent: true, opacity: 0.29, depthWrite: false, side: THREE.DoubleSide });
const warm = new THREE.MeshStandardMaterial({ color: '#fff1bc', emissive: '#ffae46', emissiveIntensity: 1.35 });
const cream = '#fff0d6';
const red = '#bd3938';
const darkWood = '#573d35';

function Block({ p, s, color, material, yaw = 0 }: { p: XYZ; s: XYZ; color?: string; material?: THREE.Material; yaw?: number }) {
  return <mesh geometry={box} material={material ?? finish(color ?? darkWood)} position={p} scale={s} rotation-y={yaw} castShadow receiveShadow />;
}

function Beam({ from, to, section, material }: { from: XYZ; to: XYZ; section: number; material: THREE.Material }) {
  const start = new THREE.Vector3(...from);
  const axis = new THREE.Vector3(...to).sub(start);
  const length = axis.length();
  return <mesh geometry={box} material={material} position={start.addScaledVector(axis, 0.5)}
    quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())}
    scale={[section, length, section]} castShadow receiveShadow />;
}

function TimberDeck({ width, length, alongX = false }: { width: number; length: number; alongX?: boolean }) {
  const boards = useMemo(() => {
    const count = Math.ceil(length / 0.7);
    const pitch = length / count;
    const matrices: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    for (let index = 0; index < count; index++) {
      const distance = (index + 0.5) * pitch - length / 2;
      matrices.push(new THREE.Matrix4().makeScale(alongX ? pitch - 0.026 : width, 0.22, alongX ? width : pitch - 0.026)
        .setPosition(alongX ? distance : 0, -0.11, alongX ? 0 : distance));
      colors.push(new THREE.Color(dockWood[(index * 7 + Math.floor(index / 7)) % dockWood.length]).lerp(new THREE.Color('#ffffff'), 0.62));
    }
    return { matrices, colors };
  }, [alongX, length, width]);
  return <instancedMesh args={[box, timber, boards.matrices.length]} castShadow receiveShadow ref={(mesh) => {
    if (!mesh) return;
    boards.matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, boards.colors[i]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }} />;
}

function Piling({ x, z, top }: { x: number; z: number; top: number }) {
  const bottom = Math.min(top - 0.45, getTerrainHeight(x, z) - 0.2);
  return <mesh geometry={cylinder} material={timber} castShadow receiveShadow position={[x, (top + bottom) / 2, z]} scale={[0.22, top - bottom, 0.22]} />;
}

function Lantern({ p }: { p: XYZ }) {
  return <group position={p}>
    <mesh geometry={cylinder} material={finish(darkWood)} position-y={0.55} scale={[0.065, 1.1, 0.065]} />
    <mesh geometry={box} material={warm} position-y={1.23} scale={[0.23, 0.32, 0.23]} />
    <mesh geometry={roof} material={brass} position-y={1.46} scale={[0.22, 0.16, 0.22]} />
    <Block p={[0, 1.06, 0]} s={[0.33, 0.07, 0.33]} color={darkWood} />
  </group>;
}

const boulder = (() => {
  const geometry = new THREE.DodecahedronGeometry(1, 2);
  const pos = geometry.attributes.position;
  const colors = [];
  const dark = new THREE.Color('#6c665d');
  const light = new THREE.Color('#c3b398');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const grain = Math.sin(x * 7.6 + y * 12.7) * Math.cos(z * 8.2 - y * 5.2);
    const fault = Math.sin(y * 21 + x * 4.1 + z * 3.1);
    const r = 1 + Math.sin(x * 4 + z * 5.7) * 0.13 + grain * 0.086;
    pos.setXYZ(i, x * r, y * r + 0.08 * Math.sin(x * 8 + z * 6), z * r);
    const color = dark.clone().lerp(light, THREE.MathUtils.clamp(0.55 + fault * 0.25 + grain * 0.19, 0, 1));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const smooth = new Map<string, THREE.Vector3>();
  const keys: string[] = [];
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(4)).join(':');
    const sum = smooth.get(key) ?? new THREE.Vector3();
    sum.add(new THREE.Vector3().fromBufferAttribute(normals, i));
    smooth.set(key, sum);
    keys.push(key);
  }
  for (let i = 0; i < pos.count; i++) {
    const n = smooth.get(keys[i])!.normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
  }
  return geometry;
})();
const stoneColors = ['#c6beb4', '#e8cfbb', '#f7eee2'].map((color) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.95, vertexColors: true }));

type PalmSpot = [x: number, z: number, size: number];
function Palms({ spots }: { spots: readonly PalmSpot[] }) {
  return <>{spots.map(([x, z, size], i) => <CoastalPalm key={x + ':' + z} position={[x, getTerrainHeight(x, z), z]} scale={size} yaw={i * 2.4} />)}</>;
}

function RockCluster({ x, z, radius, count = 7 }: { x: number; z: number; radius: number; count?: number }) {
  return <>{Array.from({ length: count }, (_, i) => {
    const angle = i * 2.39996;
    const dx = x + Math.cos(angle) * radius * Math.sqrt(i / count);
    const dz = z + Math.sin(angle) * radius * Math.sqrt(i / count);
    const size = 0.8 + (i % 4) * 0.47;
    return <mesh key={i} geometry={boulder} material={stoneColors[i % 3]} castShadow receiveShadow
      position={[dx, getTerrainHeight(dx, dz) + size * 0.14, dz]} scale={[size * 1.35, size * 0.72, size]}
      rotation={[i * 0.73, angle, i * 0.15]} />;
  })}</>;
}

const beamLength = 92;
const beamGeometry = new THREE.CylinderGeometry(0.18, 8.1, beamLength, 48, 1, true);
const beamMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vView;
    varying float vDistance;
    void main() {
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalMatrix * normal;
      vView = -view.xyz;
      vDistance = 0.5 - position.y / 92.0;
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: `
    varying vec3 vNormal;
    varying vec3 vView;
    varying float vDistance;
    void main() {
      float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vView + vec3(0.0, 0.0, 0.0001))));
      float alpha = (0.022 + 0.035 * rim * rim) * pow(1.0 - clamp(vDistance, 0.0, 1.0), 1.5);
      gl_FragColor = vec4(1.0, 0.78, 0.40, alpha);
      #include <colorspace_fragment>
    }`,
});

function Lighthouse() {
  const rotor = useRef<THREE.Group>(null);
  const { x, z } = COASTAL_ATOLLS.solis;
  useFrame(({ clock }) => {
    if (rotor.current) rotor.current.rotation.y = clock.elapsedTime * 0.34;
  });
  const bands = 8;
  const towerHeight = 14.4;
  const radiusAt = (t: number) => 2.65 - 0.8 * t;
  const belt = useMemo(() => Array.from({ length: bands }, (_, i) =>
    new THREE.CylinderGeometry(radiusAt((i + 1) / bands), radiusAt(i / bands), towerHeight / bands, 40)), []);
  return <group position={[x, getTerrainHeight(x, z), z]}>
    <mesh geometry={cylinder} material={stone} castShadow receiveShadow position-y={0.1} scale={[3.1, 0.56, 3.1]} />
    {belt.map((geometry, i) => <mesh key={i} geometry={geometry} material={finish(i % 2 ? red : cream)}
      position-y={(i + 0.5) * towerHeight / bands} castShadow receiveShadow />)}
    <Block p={[0, 1.25, 2.59]} s={[1.25, 2.5, 0.18]} color={cream} />
    <Block p={[0, 1.11, 2.7]} s={[0.95, 2.22, 0.12]} color='#264d54' />
    {[4.45, 8.1, 11.65].map((y, i) => <group key={y} rotation-y={i * 2.1}>
      <Block p={[0, y, radiusAt(y / towerHeight) + 0.025]} s={[0.72, 0.94, 0.14]} color={cream} />
      <Block p={[0, y + 0.015, radiusAt(y / towerHeight) + 0.1]} s={[0.5, 0.7, 0.045]} color='#45666c' />
    </group>)}
    <mesh geometry={cylinder} material={finish(cream)} position-y={14.5} scale={[2.62, 0.34, 2.62]} />
    <mesh geometry={cylinder} material={brass} position-y={14.7} scale={[1.66, 0.14, 1.66]} />
    <mesh geometry={cylinder} material={glass} position-y={15.92} scale={[1.57, 2.36, 1.57]} />
    {Array.from({ length: 12 }, (_, i) => {
      const a = i * Math.PI / 6;
      return <group key={i} rotation-y={a}>
        <mesh geometry={cylinder} material={brass} position={[0, 15.94, 1.57]} scale={[0.052, 2.46, 0.052]} />
        <mesh geometry={cylinder} material={brass} position={[0, 15.11, 2.45]} scale={[0.045, 0.95, 0.045]} />
        <Block p={[0, 15.56, 2.38]} s={[1.27, 0.065, 0.065]} color='#a27d45' />
      </group>;
    })}
    <mesh geometry={cylinder} material={brass} position-y={17.13} scale={[1.74, 0.15, 1.74]} />
    <mesh geometry={roof} material={finish(red)} position-y={17.83} scale={[1.91, 1.4, 1.91]} />
    <mesh geometry={cylinder} material={brass} position-y={18.75} scale={[0.09, 0.62, 0.09]} />
    <mesh geometry={sphere} material={brass} position-y={19.08} scale={0.21} />
    <group ref={rotor} position-y={15.94}>
      <mesh geometry={sphere} material={warm} scale={[0.58, 0.6, 0.58]} />
      <mesh geometry={cylinder} material={brass} position-z={0.52} rotation-x={Math.PI / 2} scale={[0.53, 0.14, 0.53]} />
      <mesh geometry={sphere} material={warm} position-z={0.61} scale={[0.47, 0.47, 0.15]} />
      <mesh geometry={beamGeometry} material={beamMaterial} position-z={beamLength / 2 + 0.64} rotation-x={-Math.PI / 2} />
    </group>
  </group>;
}

const gableEnd = (() => {
  const profile = new THREE.Shape();
  profile.moveTo(-0.5, 0);
  profile.lineTo(0.5, 0);
  profile.lineTo(0, 1);
  profile.closePath();
  return new THREE.ExtrudeGeometry(profile, { depth: 0.075, bevelEnabled: false });
})();
function ShingledRoof({ width, depth, height, y }: { width: number; depth: number; height: number; y: number }) {
  const run = width / 2;
  return <group position-y={y}>
    {[-1, 1].map((end) => <mesh key={'end' + end} geometry={gableEnd} material={plaster}
      position-z={end * (depth * 0.435)} scale={[width * 0.91, height * 0.93, 1.0]} castShadow receiveShadow />)}
    {[-1, 1].map((side) => <mesh key={side} geometry={box} material={roofTile} castShadow receiveShadow
      position={[side * run / 2, height / 2, 0]} rotation-z={-side * Math.atan2(height, run)}
      scale={[Math.hypot(run, height) + 0.2, 0.16, depth]} />)}
  </group>;
}

const interior = new THREE.MeshStandardMaterial({ color: '#e8aa65', emissive: '#ff9c49', emissiveIntensity: 0.52, roughness: 0.68 });
function Cabin({ x, z }: { x: number; z: number }) {
  return <group position={[x, getTerrainHeight(x, z) + 0.12, z]} rotation-y={0.34}>
    <Block p={[0, 0, 0.45]} s={[6.6, 0.39, 6.26]} material={stone} />
    <Block p={[0, 1.39, -0.23]} s={[5.8, 2.75, 4.17]} material={plaster} />
    <ShingledRoof width={6.76} depth={5.45} y={2.77} height={1.57} />
    <Block p={[0, 2.66, 0]} s={[6.77, 0.15, 5.46]} material={timber} />
    <Block p={[0, 2.38, 3.0]} s={[6.28, 0.16, 1.62]} material={timber} />
    <group position={[0, 0.21, 2.9]}><TimberDeck width={6.35} length={1.5} /></group>
    {[-1.75, 1.75].map((xx) => <group key={xx} position-x={xx}>
      <Block p={[0, 1.59, 1.923]} s={[1.47, 1.17, 0.10]} color="#2f2822" />
      <Block p={[0, 1.55, 1.984]} s={[1.12, 0.82, 0.025]} material={interior} />
      <mesh geometry={box} position={[0, 1.55, 2.10]} scale={[1.18, 0.89, 0.044]} material={glass} />
      <Block p={[0, 1.04, 2.11]} s={[1.49, 0.12, 0.32]} material={stone} />
      {[-0.62, 0, 0.62].map((mullion) => <Block key={mullion} p={[mullion, 1.56, 2.14]} s={[0.053, 0.99, 0.10]} material={timber} />)}
      <Block p={[0, 1.99, 2.13]} s={[1.32, 0.08, 0.15]} material={timber} />
    </group>)}
    <Block p={[0, 1.12, 1.98]} s={[1.02, 2.25, 0.14]} color="#3a6660" />
    <Block p={[0.33, 1.18, 2.08]} s={[0.12, 0.045, 0.05]} material={brass} />
    {[-1, 1].map((side) => <group key={side} position-x={side * 2.89}>
      <Block p={[0, 1.33, 3.35]} s={[0.15, 2.31, 0.15]} material={timber} />
      <Block p={[-side * 0.96, 0.98, 3.46]} s={[2.02, 0.09, 0.14]} material={timber} />
      {[0.39, 0.75, 1.11, 1.47, 1.83].map((d) => <Block key={d} p={[-side * d, 0.61, 3.46]} s={[0.07, 0.72, 0.07]} material={timber} />)}
    </group>)}
    <Lantern p={[2.58, 0.19, 3.3]} />
    <Block p={[1.68, 3.48, -1.02]} s={[0.72, 1.46, 0.81]} material={stone} />
    <Block p={[1.68, 4.18, -1.02]} s={[0.89, 0.12, 0.96]} material={stone} />
  </group>;
}

const footpath = SOLIS_PATH.slice(1).flatMap(([x, z], i) => {
  const [fromX, fromZ] = SOLIS_PATH[i];
  const length = Math.hypot(x - fromX, z - fromZ);
  const steps = Math.ceil(length / 0.9);
  const yaw = Math.atan2(x - fromX, z - fromZ);
  return Array.from({ length: steps }, (_, index) => {
    const t = (index + 0.5) / steps;
    const px = THREE.MathUtils.lerp(fromX, x, t), pz = THREE.MathUtils.lerp(fromZ, z, t);
    return { x: px, z: pz, y: getTerrainHeight(px, pz) + 0.16, yaw, length: length / steps };
  });
});
const pathPosts = footpath.filter((_, i) => i % 4 === 0).map(({ x, y, z, yaw }) =>
  [x + Math.cos(yaw) * 1.22, y, z - Math.sin(yaw) * 1.22] as XYZ);
function LighthousePath() {
  return <group name="Solis lighthouse path">
    {footpath.map((tile, index) => <group key={index} position={[tile.x, tile.y - 0.09, tile.z]} rotation-y={tile.yaw}>
      <Block p={[0, -0.05, 0]} s={[2.19, 0.31, tile.length * 1.02]} material={stone} />
      <Block p={[0, 0.047, 0]} s={[2.04, 0.08, tile.length * (index % 3 === 0 ? 0.23 : 0.92)]}
        material={index % 3 === 0 ? timber : stone} />
    </group>)}
    {pathPosts.map((p, i) => <group key={i}>
      {i % 2 === 0 ? <Lantern p={p} /> : <Block p={[p[0], p[1] + 0.51, p[2]]} s={[0.11, 1.04, 0.11]} material={timber} />}
      {i > 0 && <Festoon from={[pathPosts[i - 1][0], pathPosts[i - 1][1] + 0.88, pathPosts[i - 1][2]]}
        to={[p[0], p[1] + 0.88, p[2]]} drop={0.19} rope />}
    </group>)}
  </group>;
}

function Solis() {
  const { x, z, endX, y } = SOLIS_JETTY;
  const { x: diveX, z: diveZ, y: deckY } = solisDive;
  return <group name="Solis Lighthouse Atoll">
    <Lighthouse />
    <LighthousePath />
    <group position={[(x + endX) / 2, y, z]}>
      <TimberDeck width={5.2} length={endX - x} alongX />
      {[-2.46, 2.46].map((side) => <Block key={side} p={[0, -0.23, side]} s={[endX - x, 0.27, 0.17]} color={darkWood} />)}
    </group>
    {Array.from({ length: 7 }, (_, i) => x + 1 + i * (endX - x - 2) / 6).map((xx, i) => <group key={xx}>
      {[-2.12, 2.12].map((side) => <Piling key={side} x={xx} z={z + side} top={y + 0.27} />)}
      {i % 2 === 0 ? <Lantern p={[xx, y, z - 2.12]} /> : <group position={[xx, y + 0.46, z + 2.12]}>
        <mesh geometry={cylinder} material={brass} scale={[0.15, 0.48, 0.15]} />
        <mesh geometry={cylinder} material={brass} position-y={0.26} scale={[0.22, 0.1, 0.22]} />
      </group>}
    </group>)}
    <group position={[diveX, deckY, diveZ]}>
      <TimberDeck width={4.4} length={7.4} />
      {[-1.9, 1.9].map((side) => <group key={side} position-x={side}>
        <Block p={[0, 0.98, -1.05]} s={[0.13, 0.13, 5.1]} color={darkWood} />
        {[-3.4, -0.9, 1.5].map((zz) => <Block key={zz} p={[0, 0.5, zz]} s={[0.14, 1.1, 0.14]} color={darkWood} />)}
      </group>)}
      <Block p={[0, 0.024, 3.12]} s={[3.2, 0.05, 0.7]} color={red} />
      <Lantern p={[-1.9, 0, -3.4]} />
    </group>
    {[-1.75, 1.75].flatMap((dx) => [-2.8, 2.8].map((dz) =>
      <Piling key={dx + ':' + dz} x={diveX + dx} z={diveZ + dz} top={deckY} />))}
    <RockCluster x={477} z={381} radius={13} count={14} />
    <RockCluster x={490} z={318} radius={9} />
    <RockCluster x={399} z={396} radius={11} />
    <Cabin x={451} z={322} />
    <Palms spots={[[444, 320, 1.05], [449, 314, 0.82], [459, 325, 1.1], [462, 331, 0.86],
      [422, 369, 1.16], [426, 373, 0.9], [434, 371, 1.05], [409, 319, 0.94], [417, 312, 1.05]]} />
  </group>;
}

const amberStripe = new THREE.MeshStandardMaterial({ color: '#ffce7c', emissive: '#e89424', emissiveIntensity: 1.28, roughness: 0.58 });
const cyanStripe = new THREE.MeshStandardMaterial({ color: '#86ebea', emissive: '#338d99', emissiveIntensity: 1.2, roughness: 0.63 });
const rampColors = [road, timber, amberStripe, cyanStripe];
const foamRing = new THREE.RingGeometry(0.515, 0.63, 32);
function PilingWake({ x, z, phase }: { x: number; z: number; phase: number }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const t = clock.elapsedTime;
    const lap = (t * 0.64 + phase) % 1;
    ring.current.position.y = simState.tideOffset + getWaveHeight(x, z, t) + 0.045;
    ring.current.scale.setScalar(0.73 + lap * 1.46);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = (1 - lap) * 0.46;
  });
  return <mesh ref={ring} geometry={foamRing} position={[x, 0, z]} rotation-x={-Math.PI / 2} renderOrder={4}>
    <meshBasicMaterial color="#c9fff0" transparent depthWrite={false} />
  </mesh>;
}

// One atlas per course replaces the overlapping arrows and asphalt seams.
function slipway(stunt:boolean) {
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=2048;
  const ctx=canvas.getContext('2d')!;
  const accent=stunt?'#24dedd':'#ffac24';
  ctx.fillStyle='#304653';
  ctx.fillRect(0,0,512,2048);
  for(let y=0;y<2048;y+=16){
    ctx.fillStyle='#1a2d39'; ctx.fillRect(0,y,512,3);
    ctx.fillStyle='#49616a'; ctx.fillRect(0,y+3,512,1);
  }
  for(const x of [0,456]){
    ctx.fillStyle=accent; ctx.fillRect(x,0,56,2048);
    ctx.fillStyle='#152b37';
    for(let y=0;y<2100;y+=100){
      const a=x? -40:40;
      ctx.beginPath();
      ctx.moveTo(x,y); ctx.lineTo(x+56,y+a);
      ctx.lineTo(x+56,y+a+48); ctx.lineTo(x,y+48); ctx.fill();
    }
    ctx.fillStyle='#faf2cd';
    ctx.fillRect(x?444:62,0,6,2048);
  }
  ctx.fillStyle='#112430';
  ctx.fillRect(114,1140,284,180);
  ctx.textAlign='center';
  ctx.fillStyle=accent;
  ctx.font='italic 900 92px sans-serif';
  ctx.fillText(stunt?'02':'01',256,1234);
  ctx.fillStyle='#fcf8dc';
  ctx.font='900 42px sans-serif';
  ctx.fillText(stunt?'FREESTYLE':'BAY SPRINT',256,1290,252);
  for(const y of [110,410,710,988,1390,1620]){
    ctx.strokeStyle=y===110?'#fff5d5':accent;
    ctx.lineWidth=24;
    ctx.beginPath(); ctx.moveTo(112,y+64); ctx.lineTo(256,y); ctx.lineTo(400,y+64); ctx.stroke();
  }
  for(let i=0;i<16;i++){
    ctx.fillStyle=i%2?'#f7ecd2':'#091b25';
    ctx.fillRect(i*32,0,32,32);

    ctx.fillStyle=i%2?'#091b25':'#f7ecd2';
    ctx.fillRect(i*32,32,32,32);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=8;
  return lightSlipway(new THREE.MeshStandardMaterial({map,roughness:.57,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.14}));
}

// Waterline bumpers make the collision boundary visible under the high truss.
function RampFenders({ramp}:{ramp:typeof BAY_RAMP}){
  const geometry=useMemo(()=>{
    const batch=new MarinaBatch();
    const accent=ramp===BAY_RAMP?'#ffab27':'#24dedd';
    const rubber='#182635', stripe='#fff3cc';
    const end=ramp.length-.1;
    const half=(ramp.width-RAIL_WIDTH)/2;
    for(const side of [-1,1]){
      const edge=side*half;
      batch.box(rubber,[edge,.14,(end+9)/2],[RAIL_WIDTH,.68,end-9]);
      batch.box(accent,[edge,.49,(end+9)/2],[RAIL_WIDTH,.08,end-9]);
      for(let z=10;z<end;z+=2){
        batch.box(stripe,[edge,.19,z],[RAIL_WIDTH+.02,.43,.23],[.36,0,0]);
      }
      for(const z of [end-4,end]){
        if(ramp===STUNT_PIER && z!==end)continue;
        batch.rod(rubber,[edge,1.11,z],.32,1.73);
        for(const y of [.84,1.67])batch.rod(accent,[edge,y,z],.33,.21);
        batch.rod(stripe,[edge,1.4,z],.33,.1);
      }
    }
    batch.box(rubber,[0,.46,end],[ramp.width,.96,.2]);
    for(const y of [.08,.85])batch.box(accent,[0,y,end+.105],[ramp.width,.1,.025]);
    for(const side of [-1,1])for(let i=0;i<6;i++){
      batch.box(stripe,[side*(.55+i*.82),.47,end+.11],[.32,.61,.03],[0,0,side*.48]);
    }
    // Red navigation markers and a fascia under the takeoff edge.
    batch.box(rubber,[0,ramp.rise-.12,end],[ramp.width,.6,.25]);
    for(const side of [-1,1]){
      batch.box('#ff4028',[side*(half-.28),ramp.rise-.12,end+.14],[.64,.32,.08]);
      batch.box(accent,[side*half*.46,ramp.rise-.12,end+.14],[half*.83,.13,.04]);
    }
    return batch.finish();
  },[ramp]);
  return <mesh geometry={geometry} receiveShadow><meshStandardMaterial vertexColors roughness={.68}/></mesh>;
}

function Ramp({ ramp, index }: { ramp: typeof AZUREA_RAMPS[number] | typeof BAY_RAMP; index: number }) {
  const { x, z, width, length } = ramp;
  const marina=ramp===BAY_RAMP || ramp===STUNT_PIER;
  const paint=useMemo(()=>marina ? slipway(ramp===STUNT_PIER) : null,[marina,ramp]);
  useEffect(()=>()=>{paint?.map?.dispose(); paint?.dispose();},[paint]);
  const height = (forward: number) => marineRampHeight(x, z + forward) ?? 0.24;
  const surface = useMemo(() => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const geometry = new THREE.BufferGeometry();
    function strip(left: number, right: number, start: number, end: number, material: number, chevron = false) {
      const segments = Math.max(1, Math.ceil((end - start) * 2));
      const vertexStart = positions.length / 3;
      for (let i = 0; i < segments; i++) {
        const a = THREE.MathUtils.lerp(start, end, i / segments);
        const b = THREE.MathUtils.lerp(start, end, (i + 1) / segments);
        const shearL = chevron ? Math.abs(left) * 0.34 : 0;
        const shearR = chevron ? Math.abs(right) * 0.34 : 0;
        for (const [xx, zz] of [[left, a - shearL], [left, b - shearL], [right, a - shearR],
          [right, a - shearR], [left, b - shearL], [right, b - shearR]]) {
          positions.push(xx, height(zz) + (chevron ? 0.027 : 0), zz);
          if(marina) uvs.push(.5-xx/width,(zz+MARINA_RUN_IN)/(length+MARINA_RUN_IN));
          else uvs.push(xx * (material === 0 ? 0.17 : 0.28), zz * (material === 0 ? 0.14 : 0.5));
        }
      }
      geometry.addGroup(vertexStart, segments * 6, material);
    }
    if(marina) strip(-width/2,width/2,-MARINA_RUN_IN,length,0);
    else {
      strip(-width / 2 + 0.62, width / 2 - 0.62, -AZUREA_APPROACH_LENGTH, length, 0);
      strip(-width / 2, -width / 2 + 0.62, -AZUREA_APPROACH_LENGTH, length, 1);
      strip(width / 2 - 0.62, width / 2, -AZUREA_APPROACH_LENGTH, length, 1);
      for (const tip of [4.3, 15, 21.7, 25.7]) for (const side of [-1, 1]) {
        strip(side < 0 ? -4.05 : 0, side < 0 ? 0 : 4.05, tip, tip + 0.44, 2 + (index + (tip > 23 ? 1 : 0)) % 2, true);
      }
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    return geometry;
  }, [length, width, x, z, index, marina]);
  const bays = ramp===STUNT_PIER ? [RAIL_START,0,14,length-.08] : [RAIL_START, -11.5, -5.5, 0, 6, 12, 18, 23.2, length - 0.08];
  return <group name="Azurea open-truss stunt pier">
    <group position={[x, 0, z]}>
      {marina && <RampFenders ramp={ramp}/> }
      <mesh geometry={surface} material={paint??rampColors} castShadow receiveShadow />
      {bays.map((zz, i) => <group key={zz}>
        <Block p={[0, height(zz) - 0.27, zz]} s={[width, 0.27, 0.38]} material={marineSteel} />
        {[-1, 1].map((side) => {
          const edge = side * ((width - RAIL_WIDTH) / 2);
          const base = Math.min(-0.82, getTerrainHeight(x + edge, z + zz) - 0.26);
          const top = height(zz);
          const prev = bays[i - 1];
          return <group key={side}>
            <Block p={[edge, (top + base) / 2, zz]} s={[0.38, top - base, 0.41]} material={timber} />
            <Block p={[edge, top - 0.18, zz]} s={[0.46, 0.31, 0.51]} material={marineSteel} />
            {i > 0 && <>
              <Beam from={[edge, height(prev) - 0.16, prev]} to={[edge, top - 0.16, zz]} section={0.22} material={marineSteel} />
              <Beam from={[edge, height(prev) - 0.43, prev]} to={[edge, top * 0.36 - 1.12, zz]} section={0.14} material={marineSteel} />
              <Beam from={[edge, height(prev) * 0.36 - 1.12, prev]} to={[edge, top - 0.43, zz]} section={0.14} material={marineSteel} />
              {(marina || i < bays.length - 1) && <>
                <Block p={[edge, top + 0.47, zz]} s={[0.10, 0.94, 0.13]} material={marineSteel} />
                <Beam from={[edge, height(prev) + 0.91, prev]} to={[edge, top + 0.91, zz]} section={0.11} material={marineSteel} />
                <Beam from={[edge, height(prev) + 0.43, prev]} to={[edge, top + 0.43, zz]} section={0.064} material={marineSteel} />
              </>}
            </>}
            {(i % 2 === 0 || (marina && i===bays.length-1)) && <mesh geometry={sphere} material={index ? cyanStripe : amberStripe}
              position={[edge, top + 0.96, zz]} scale={[0.125, 0.15, 0.125]} />}
          </group>;
        })}
      </group>)}
      {[-1, 1].map((side) => <Block key={side} p={[side * ((width - RAIL_WIDTH) / 2), height(bays[0])+.47, bays[0]]} s={[0.12, 0.94, 0.14]} material={marineSteel} />)}
    </group>
    {bays.flatMap((zz, bay) => [-1, 1].map((side) => <PilingWake key={side + ':' + zz}
      x={x + side * ((width - RAIL_WIDTH) / 2)} z={z + zz} phase={bay * 0.17 + side * 0.12 + 0.2} />))}
  </group>;
}

function Floating({ x, z, waveX = 0, waveZ = 0, yaw = 0, children }: {
  x: number; z: number; waveX?: number; waveZ?: number; yaw?: number; children: React.ReactNode;
}) {
  const float = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const wx = waveX + x;
    const wz = waveZ + z;
    if (!float.current) return;
    float.current.position.y = simState.tideOffset + getWaveHeight(wx, wz, t);
    float.current.rotation.z = (getWaveHeight(wx + 1.6, wz, t) - getWaveHeight(wx - 1.6, wz, t)) * 0.07;
  });
  return <group position={[x, 0, z]} rotation-y={yaw}><group ref={float}>{children}</group></group>;
}

function MarinaDock({ x, z, width, length, yaw = 0 }: { x: number; z: number; width: number; length: number; yaw?: number }) {
  return <Floating x={x} z={z} yaw={yaw}>
    <Block p={[0, 0.05, 0]} s={[width, 0.65, length]} color='#428e89' />
    <group position-y={0.65}><TimberDeck width={width} length={length} /></group>
    {[-1, 1].map((side) => <group key={side}>
      <Block p={[side * width / 2, 0.37, 0]} s={[0.15, 0.22, length]} color={cream} />
      <Lantern p={[side * (width / 2 - 0.38), 0.66, side * (length / 2 - 0.63)]} />
    </group>)}
  </Floating>;
}

const solisDive = {
  x: COASTAL_ATOLLS.solis.x + 36,
  z: COASTAL_ATOLLS.solis.z + 29,
  y: getTerrainHeight(COASTAL_ATOLLS.solis.x + 36, COASTAL_ATOLLS.solis.z + 25.6) + 0.34,
};
const boardwalkJoin = AZUREA_BOARDWALK.z + AZUREA_BOARDWALK.length / 2;
const boardwalkEnd = boardwalkJoin + 7;
const boardwalkEndY = getTerrainHeight(AZUREA_BOARDWALK.x, boardwalkEnd) + 0.14;
function AzureaBoardwalk() {
  const { x, y, z, width, length } = AZUREA_BOARDWALK;
  const grade = Math.atan2(boardwalkEndY - y, 7);
  return <group name="Azurea cove overlook">
    <group position={[x, y, z]}><TimberDeck width={width} length={length} /></group>
    <group position={[x, (y + boardwalkEndY) / 2, (boardwalkJoin + boardwalkEnd) / 2]} rotation-x={-grade}>
      <TimberDeck width={width} length={Math.hypot(7, y - boardwalkEndY)} />
    </group>
    {[-1, 1].flatMap((side) => [-5.6, -0.5, 5.0].map((dz) => <group key={side + ':' + dz}>
      <Piling x={x + side * 2.32} z={z + dz} top={y + 0.075} />
      {side < 0 && <Lantern p={[x + side * 2.29, y, z + dz]} />}
    </group>))}
    <Beam from={[x - 2.32, y + 0.91, z - 5.6]} to={[x - 2.32, y + 0.91, z + 5]} section={0.11} material={timber} />
    <Beam from={[x - 2.32, y + 0.91, z - 5.6]} to={[x + 2.32, y + 0.91, z - 5.6]} section={0.11} material={timber} />
    <Block p={[x + 2.3, y + 0.5, z - 5.6]} s={[0.15, 1.0, 0.15]} material={marineSteel} />
  </group>;
}

function Azurea() {
  const { x, z } = COASTAL_ATOLLS.azurea;
  return <group name="Azurea Stunt Atoll and Floating Marina Reef">
    {AZUREA_RAMPS.map((ramp, index) => <Ramp key={ramp.x} ramp={ramp} index={index} />)}
    <AzureaBoardwalk />
    <MarinaDock x={x + 18} z={z - 10} width={4} length={25} yaw={Math.PI / 2} />
    <MarinaDock x={x + 8} z={z - 1} width={3.2} length={13.5} />
    <MarinaDock x={x + 24} z={z - 1.5} width={3.2} length={12.5} />
    <MarinaDock x={x + 36} z={z - 13} width={3.2} length={17} yaw={0.13} />
    {[[52, -35], [58, -29], [63, -21], [66, -13], [66, -4], [63, 4]].map(([dx, dz], i) =>
      <Floating key={dx + ':' + dz} x={x + dx} z={z + dz}>
        <mesh geometry={sphere} material={finish(i % 2 ? '#f3c458' : '#ec684e')} position-y={0.15} scale={[0.72, 0.53, 0.72]} />
        <mesh geometry={cylinder} material={finish(cream)} position-y={0.26} scale={[0.68, 0.12, 0.68]} />
        <mesh geometry={cylinder} material={brass} position-y={0.64} scale={[0.06, 0.31, 0.06]} />
        <mesh geometry={sphere} material={warm} position-y={0.8} scale={0.13} />
      </Floating>)}
    <RockCluster x={x - 26} z={z - 28} radius={13} />
    <RockCluster x={x + 28} z={z - 39} radius={11} />
    <RockCluster x={x + 34} z={z + 25} radius={12} />
    <Palms spots={[[x - 18, z - 11, 1.12], [x - 26, z - 18, 0.9], [x - 14, z - 22, 1],
      [x - 26, z + 21, 1.15], [x - 20, z + 25, 0.9], [x + 14, z + 31, 0.95], [x + 22, z + 35, 1.12],
      [x + 32, z - 32, 0.82], [x + 35, z - 29, 1.05]]} />
  </group>;
}

const signMaterials = new Map<string, THREE.MeshBasicMaterial>();
function VillageSign({ text, color }: { text: string; color: string }) {
  const material = useMemo(() => {
    if (typeof document === 'undefined') return undefined;
    const key = text + color;
    const cached = signMaterials.get(key);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = cream;
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, 246, 54);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(text, 128, 34, 230);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const next = new THREE.MeshBasicMaterial({ map });
    signMaterials.set(key, next);
    return next;
  }, [color, text]);
  return material ? <mesh geometry={box} material={material} position={[0, 2.29, 1.71]} scale={[2.75, 0.68, 0.04]} /> : null;
}

const surfboardMaterial = ['#e57e69', cream, '#3aadb1'].map(finish);
const surfboardGeometry = (() => {
  const geometry = new THREE.SphereGeometry(1, 24, 16);
  geometry.clearGroups();
  for (let row = 0; row < 16; row++) {
    const start = row === 0 ? 0 : (row * 2 - 1) * 72;
    const count = row === 0 || row === 15 ? 72 : 144;
    geometry.addGroup(start, count, row === 4 || row === 10 ? 1 : row >= 5 && row <= 9 ? 2 : 0);
  }
  return geometry;
})();

function Shack({ x, z, y, yaw, color, sign }: { x: number; z: number; y: number; yaw: number; color: string; sign: string }) {
  const snack = sign !== 'SURF SHOP' && sign !== 'BOARD HIRE';
  return <group position={[x, y, z]} rotation-y={yaw}>
    <Block p={[0, 0.09, 0]} s={[5.05, 0.2, 3.83]} color={darkWood} />
    <Block p={[0, 1.34, 0]} s={[4.6, 2.66, 3.38]} material={finish(color)} />
    <ShingledRoof width={5.05} depth={3.9} height={0.91} y={2.67} />
    <Block p={[0, 1.19, 1.71]} s={[3.1, 1.37, 0.08]} color={darkWood} />
    <Block p={[0, 1.16, 1.76]} s={[2.84, 1.08, 0.04]} color={snack ? '#385352' : '#7dc2c0'} />
    <Block p={[0, 0.68, 1.91]} s={[3.4, 0.12, 0.62]} color={cream} />
    <VillageSign text={sign} color='#29585b' />
    {snack ? <group position={[0, 1.94, 2.31]} rotation-x={0.25}>
      {Array.from({ length: 10 }, (_, i) => <group key={i} position-x={(i - 4.5) * 0.38}>
        <Block p={[0, 0, 0]} s={[0.38, 0.075, 1.33]} color={i % 2 ? cream : color} />
        <Block p={[0, -0.12, 0.65]} s={[0.38, 0.2, 0.065]} color={i % 2 ? cream : color} />
      </group>)}
    </group> : [-1, 1, 2].map((side) => <group key={side} position={[side < 0 ? -2.03 : 1.65 + side * 0.34, 1.28, 1.89]}
      rotation={[0.14, side * 0.26, side * -0.14]}>
      <mesh geometry={surfboardGeometry} material={surfboardMaterial} scale={[0.31, 1.24, 0.075]} />
    </group>)}
  </group>;
}

function Cabana({ x, z, yaw }: { x: number; z: number; yaw: number }) {
  return <group position={[x, getTerrainHeight(x, z), z]} rotation-y={yaw}>
    <group position-y={0.23}><TimberDeck width={3.8} length={3.45} /></group>
    {[-1.6, 1.6].flatMap((xx) => [-1.4, 1.4].map((zz) =>
      <Block key={xx + ':' + zz} p={[xx, 1.55, zz]} s={[0.13, 2.65, 0.13]} color={cream} />))}
    <group position-y={2.83} rotation-z={0.08}>
      {Array.from({ length: 8 }, (_, i) => <Block key={i} p={[(i - 3.5) * 0.32, 0, 0]} s={[0.34, 0.13, 3.55]} color={i % 2 ? cream : '#63aead'} />)}
    </group>
    <Block p={[0, 0.57, -0.54]} s={[2.6, 0.33, 0.82]} color='#e8ba93' />
  </group>;
}

function Festoon({ from, to, drop, rope = false }: { from: XYZ; to: XYZ; drop: number; rope?: boolean }) {
  const { wire, bulbs } = useMemo(() => {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return new THREE.Vector3(
        THREE.MathUtils.lerp(from[0], to[0], t),
        THREE.MathUtils.lerp(from[1], to[1], t) - drop * 4 * t * (1 - t),
        THREE.MathUtils.lerp(from[2], to[2], t),
      );
    }));
    return { wire: new THREE.TubeGeometry(path, 20, rope ? 0.035 : 0.023, 5, false),
      bulbs: Array.from({ length: 14 }, (_, i) => path.getPoint((i + 1) / 15)) };
  }, [drop, from, to, rope]);
  return <>
    <mesh geometry={wire} material={finish(rope ? '#987856' : darkWood)} />
    {!rope && bulbs.map((p, i) => <mesh key={i} geometry={sphere} material={warm} position={[p.x, p.y - 0.11, p.z]} scale={[0.092, 0.15, 0.092]} />)}
  </>;
}

function Stage() {
  return <group position={[60, SURF_VILLAGE.boardwalkY, -478.5]}>
    <group position={[0, 0.63, -8.7]}>
      <TimberDeck width={15.8} length={6.7} />
      <Block p={[0, -0.38, 0]} s={[15.7, 0.68, 6.6]} color={darkWood} />
      <Block p={[0, 1.29, -3.14]} s={[14.7, 2.6, 0.23]} color='#317875' />
      {[-5.9, 5.9].map((x) => <group key={x} position-x={x}>
        <Block p={[0, 0.76, 1.3]} s={[0.93, 1.5, 0.86]} color='#313b42' />
        {[0.42, 1.02].map((y) => <mesh key={y} geometry={cylinder} material={finish('#545e62')}
          position={[0, y, 1.75]} scale={[0.26, 0.055, 0.26]} rotation-x={Math.PI / 2} />)}
      </group>)}
    </group>
    {[-7.5, 7.5].flatMap((x) => [-11, -4.9, 3.1].map((z) =>
      <Block key={x + ':' + z} p={[x, 2.62, z]} s={[0.16, 5.24, 0.16]} color={darkWood} />))}
    <Festoon from={[-7.5, 5.24, -11]} to={[7.5, 5.24, -11]} drop={1.02} />
    <Festoon from={[-7.5, 5.24, -4.9]} to={[7.5, 5.24, -4.9]} drop={1.32} />
    <Festoon from={[-7.5, 5.24, -4.9]} to={[7.5, 5.24, 3.1]} drop={1.1} />
    <Festoon from={[7.5, 5.24, -4.9]} to={[-7.5, 5.24, 3.1]} drop={1.1} />
    {[0.4, 3.1, 5.8, 8.5].map((z) => <group key={z}>
      {[-4.3, 4.3].map((x) => <group key={x}>
        <Block p={[x, 0.48, z]} s={[6.2, 0.17, 0.72]} color='#bd8761' />
        {[-2.5, 2.5].map((d) => <Block key={d} p={[x + d, 0.2, z]} s={[0.2, 0.4, 0.52]} color={darkWood} />)}
      </group>)}
    </group>)}
  </group>;
}

function SurfVillage() {
  const { westX, eastX, minZ, maxZ, boardwalkY: y } = SURF_VILLAGE;
  const centerZ = (minZ + maxZ) / 2;
  return <group name="Boardwalk Surf Village and Seaside Amphitheater">
    {[westX, eastX].map((x) => <group key={x}>
      <group position={[x, y, centerZ]}><TimberDeck width={8.2} length={maxZ - minZ} /></group>
      {Array.from({ length: 12 }, (_, i) => minZ + 1.5 + i * 8.18).map((z, i) => <group key={z}>
        {[-3.68, 3.68].map((offset) => <Piling key={offset} x={x + offset} z={z} top={y - 0.1} />)}
        {i % 2 === 0 && <Lantern p={[x + Math.sign(x) * -3.53, y, z]} />}
      </group>)}
    </group>)}
    <group position={[60, y, -478.5]}><TimberDeck width={26} length={25} /></group>
    {[48, 59, 71].flatMap((x) => [-489.5, -479, -468].map((z) => <Piling key={x + ':' + z} x={x} z={z} top={y - 0.12} />))}
    <Stage />
    <Shack x={westX - 2} z={-487} y={y} yaw={Math.PI / 2} color='#a8d7c0' sign="SURF SHOP" />
    <Shack x={westX - 2} z={-451} y={y} yaw={Math.PI / 2} color='#f39b8f' sign="GELATO" />
    <Shack x={eastX + 2} z={-449} y={y} yaw={-Math.PI / 2} color='#e8b174' sign="TACOS" />
    <Shack x={eastX + 2} z={-425} y={y} yaw={-Math.PI / 2} color='#a9c3df' sign="BOARD HIRE" />
    {[[-55, -497], [-54, -477], [-55, -437], [54, -437], [53, -414], [55, -503]].map(([x, z], i) =>
      <Cabana key={z + ':' + x} x={x} z={z} yaw={i % 2 ? 0.33 : -0.31} />)}
    <Palms spots={[[-51, -502, 1], [-53, -487, 0.81], [-50, -472, 0.86], [-54, -440, 1.06],
      [-51, -419, 0.85], [-36, -431, 1], [52, -496, 1.2], [57, -494, 0.9], [68, -491, 1.05],
      [53, -461, 1.1], [49, -439, 0.86], [50, -417, 0.9], [36, -417, 1.1]]} />
  </group>;
}

const DestinationScene = memo(function DestinationScene() {
  prepareFinishes();
  const solis = useRef<THREE.Group>(null);
  const atoll = useRef<THREE.Group>(null);
  const village = useRef<THREE.Group>(null);
  useFrame(({camera}) => {
    const {x,y,z} = camera.position;
    const radius = 385 + Math.max(0,y)*2;
    // Terrain stays visible at all distances. Keep props visible from aircraft.
    solis.current!.visible = Math.hypot(x-COASTAL_ATOLLS.solis.x,z-COASTAL_ATOLLS.solis.z)<radius;
    atoll.current!.visible = Math.hypot(x-COASTAL_ATOLLS.azurea.x,z-COASTAL_ATOLLS.azurea.z)<radius;
    village.current!.visible = Math.hypot(x,z+458)<radius;
  });
  return <>
    <group ref={solis}><Solis /></group>
    <group ref={atoll}><Azurea /></group>
    <group ref={village}><SurfVillage /></group>
    <MarinaBay /><Ramp ramp={BAY_RAMP} index={0} /><Ramp ramp={STUNT_PIER} index={1} />
  </>;
});

export function CoastalDestinations() {
  useLayoutEffect(() => {
    const removeSurface = registerTravelSurface((x, z, feetY) => {
      if (!((x > 424 && x < 477 && z > 335 && z < 374) || (x < -429 && x > -485 && z > -391 && z < -320))) return -Infinity;
      const { x: walkX, y: walkY, z: walkZ, width, length } = AZUREA_BOARDWALK;
      if (Math.abs(x - walkX) <= width / 2 && z >= walkZ - length / 2 && z <= boardwalkEnd) {
        const surface = THREE.MathUtils.lerp(walkY, boardwalkEndY, THREE.MathUtils.clamp((z - boardwalkJoin) / 7, 0, 1));
        if (feetY >= surface - 0.53) return surface;
      }
      for (const ramp of AZUREA_RAMPS) {
        if (z >= ramp.z - AZUREA_APPROACH_LENGTH && z <= ramp.z && Math.abs(x - ramp.x) <= ramp.width / 2 &&
            feetY >= -1.08) return 0.24;
      }
      if (Math.abs(x - solisDive.x) <= 2.2 && Math.abs(z - solisDive.z) <= 3.7 && feetY >= solisDive.y - 0.68) return solisDive.y;
      let surface = -Infinity;
      for (const tile of footpath) {
        const dx = x - tile.x, dz = z - tile.z;
        if (Math.abs(dx) > 1.3 || Math.abs(dz) > 1.3 || feetY < tile.y - 0.36) continue;
        const sin = Math.sin(tile.yaw), cos = Math.cos(tile.yaw);
        if (Math.abs(dx * cos - dz * sin) <= 1.06 && Math.abs(dx * sin + dz * cos) <= tile.length * 0.53) {
          surface = Math.max(surface, tile.y);
        }
      }
      return surface;
    });
    return () => { removeSurface(); };
  }, []);
  return <DestinationScene />;
}
