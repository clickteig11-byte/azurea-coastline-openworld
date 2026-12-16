import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { coastalNow } from '../game/coastalPlay';
import { simState } from '../game/store';
import {
  AZUREA_BOARDWALK, COASTAL_SCOPES, FINALE_CONSOLE, finaleIsActive, sampleZipline, SKY_HOOPS, SUNBURST_RELICS, TURBO_PADS, ZIPLINES,
  ziplineProgress, type CoastalScope, type Point3, type TurboPad,
} from '../game/worldActivities';
import { getTerrainHeight, getTravelHeight, getWaveHeight, marineRampHeight, stuntRampHeight } from '../game/worldMath';
import { COASTAL_PLAZAS } from './City';
import { createBoardwalkWoodPBR, createLimestonePBR } from './Textures';

const box = new THREE.BoxGeometry();
const sphere = new THREE.SphereGeometry(1, 14, 9);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);
const steel = new THREE.MeshStandardMaterial({ color: '#293d46', roughness: 0.38, metalness: 0.65 });
const brass = new THREE.MeshStandardMaterial({ color: '#c39a52', roughness: 0.28, metalness: 0.76 });
const enamel = new THREE.MeshStandardMaterial({ color: '#123747', roughness: 0.39, metalness: 0.3 });
const chalk = new THREE.MeshStandardMaterial({ color: '#eee5d1', roughness: 0.46 });
const cushion = new THREE.MeshStandardMaterial({ color: '#bb4e42', roughness: 0.94 });
const warm = new THREE.MeshStandardMaterial({ color: '#ffeabd', emissive: '#ff9e47', emissiveIntensity: 1.25 });
const scopeGlass = new THREE.MeshPhysicalMaterial({ color: '#547f89', roughness: 0.11, metalness: 0.45, clearcoat: 1 });
const teak = new THREE.MeshStandardMaterial({ color: '#bd9e79', roughness: 0.84 });
const limestone = new THREE.MeshStandardMaterial({ color: '#e8cfad', roughness: 0.81 });
let textured = false;
function prepareFinishes() {
  if (textured) return;
  textured = true;
  teak.map = createBoardwalkWoodPBR();
  limestone.map = createLimestonePBR();
  limestone.bumpMap = limestone.map;
  limestone.bumpScale = 0.07;
}
type XYZ = [number, number, number];

function Block({ at, size, material }: { at: XYZ; size: XYZ; material: THREE.Material }) {
  return <mesh geometry={box} position={at} scale={size} material={material} castShadow receiveShadow />;
}

function Rod({ a, b, radius, material }: { a: XYZ; b: XYZ; radius: number; material: THREE.Material }) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const axis = end.clone().sub(start);
  const length = axis.length();
  return <mesh geometry={cylinder} position={start.lerp(end, 0.5)} material={material}
    quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())}
    scale={[radius, length, radius]} castShadow receiveShadow />;
}

function ZipTower({ point, yaw, launch }: { point: Point3; yaw: number; launch: boolean }) {
  const base = getTravelHeight(point.x, point.z);
  const h = point.y - base;
  const deck = launch ? h - 2.45 : 0.11;
  return <group position={[point.x, base, point.z]} rotation-y={yaw}>
    {[-1, 1].map((side) => <group key={side}>
      <Block at={[side * 1.24, 0.16, 0]} size={[0.62, 0.65, 0.74]} material={limestone} />
      <Block at={[side * 1.24, h / 2, 0]} size={[0.23, h, 0.24]} material={teak} />
      <Rod a={[side * 1.24, h * 0.8, 0]} b={[side * 1.24, 0.22, launch ? -1.9 : -0.85]}
        radius={0.078} material={steel} />
      <Block at={[side * 1.24, h - 0.22, 0]} size={[0.28, 0.09, 0.29]} material={warm} />
    </group>)}
    <Block at={[0, h, 0]} size={[2.95, 0.24, 0.25]} material={steel} />
    <Block at={[0, deck, -0.44]} size={[2.65, 0.16, 1.48]} material={teak} />
    {launch && <>
      {[-0.43, 0.43].map((side) => <Rod key={side} a={[side, 0.18, -1.62]} b={[side, deck, -1.0]} radius={0.035} material={steel} />)}
      {Array.from({ length: Math.ceil(deck / 0.67) }, (_, index) => {
        const y = 0.22 + index * 0.67;
        return <Block key={index} at={[0, y, THREE.MathUtils.lerp(-1.62, -1, y / deck)]}
          size={[0.9, 0.047, 0.105]} material={brass} />;
      })}
    </>}
  </group>;
}

const cableMaterial = new THREE.MeshStandardMaterial({ color: '#788388', metalness: 0.72, roughness: 0.42 });
function CoastalZipline({ line }: { line: typeof ZIPLINES[number] }) {
  const carriage = useRef<THREE.Group>(null);
  const sparks = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const cable = useMemo(() => {
    const points = Array.from({ length: 41 }, (_, i) => {
      const p = sampleZipline(line, i / 40);
      return new THREE.Vector3(p.x, p.y, p.z);
    });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 56, 0.038, 6, false);
  }, [line]);
  const yaw = Math.atan2(line.end.x - line.start.x, line.end.z - line.start.z);
  useFrame(({ clock }) => {
    const ride = simState.coastal.zipline;
    const active = ride?.id === line.id;
    const raw = active ? ziplineProgress(ride.elapsed, line.seconds) : 0;
    const progress = raw * raw * (2 - raw);
    const p = sampleZipline(line, progress);
    carriage.current?.position.set(p.x, p.y, p.z);
    if (!sparks.current) return;
    sparks.current.visible = active && progress > 0.008;
    if (!sparks.current.visible) return;
    for (let i = 0; i < sparks.current.count; i++) {
      const trail = sampleZipline(line, progress - (i + 1) * 0.0023);
      const wobble = Math.sin(i * 3 + clock.elapsedTime * 17);
      dummy.position.set(trail.x + wobble * (i + 1) * 0.023, trail.y - 0.04 - i * 0.033, trail.z + Math.cos(i * 4) * i * 0.029);
      dummy.scale.setScalar(0.077 - i * 0.005);
      dummy.updateMatrix();
      sparks.current.setMatrixAt(i, dummy.matrix);
    }
    sparks.current.instanceMatrix.needsUpdate = true;
  });
  return <group name={line.name}>
    <ZipTower point={line.start} yaw={yaw} launch />
    <ZipTower point={line.end} yaw={yaw} launch={false} />
    <mesh geometry={cable} material={cableMaterial} />
    <group ref={carriage} rotation-y={yaw}>
      <Block at={[0, 0, 0]} size={[0.37, 0.26, 0.62]} material={brass} />
      {[-0.16, 0.16].map((z) => <mesh key={z} geometry={cylinder} material={steel}
        position={[0.18, -0.016, z]} rotation-z={Math.PI / 2} scale={[0.11, 0.09, 0.11]} />)}
      <Rod a={[0, -0.1, 0]} b={[0, -0.47, 0]} radius={0.033} material={steel} />
      <Rod a={[-0.29, -0.47, 0]} b={[0.29, -0.47, 0]} radius={0.036} material={warm} />
    </group>
    <instancedMesh ref={sparks} args={[sphere, warm, 12]} visible={false} frustumCulled={false} />
  </group>;
}

function makeSunburst() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24;
    const r = [0.46, 0.33, i % 8 === 2 ? 0.57 : 0.48, 0.33][i % 4];
    if (i === 0) shape.moveTo(r, 0);
    else shape.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.016, bevelSegments: 2 });
}
const sunburst = makeSunburst();
const relicFrame = new THREE.TorusGeometry(0.254, 0.024, 8, 36);
function Relic({ relic }: { relic: typeof SUNBURST_RELICS[number] }) {
  const model = useRef<THREE.Group>(null);
  const shimmer = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!model.current) return;
    const t = clock.elapsedTime;
    model.current.visible = !simState.coastal.relics.includes(relic.id);
    model.current.position.y = 1.25 + 0.12 * Math.sin(t * 2.4 + relic.x);
    model.current.rotation.y = t * 1.05 + relic.x;
    if (shimmer.current) {
      const p = simState.playerPos;
      const proximity = THREE.MathUtils.clamp(1 - Math.hypot(p.x - relic.x, p.z - relic.z) / 22, 0, 1);
      const material = shimmer.current.material as THREE.MeshBasicMaterial;
      material.opacity = proximity * (0.16 + 0.23 * (0.5 + 0.5 * Math.sin(t * 5)));
      shimmer.current.scale.setScalar(1 + 0.15 * Math.sin(t * 3));
    }
  });
  const y = relic.id === 'stunts' ? AZUREA_BOARDWALK.y : getTravelHeight(relic.x, relic.z);
  return <group position={[relic.x, y, relic.z]} name={relic.name}>
    <mesh geometry={cylinder} material={limestone} position-y={0.16} scale={[0.63, 0.35, 0.63]} castShadow receiveShadow />
    <mesh geometry={cylinder} material={brass} position-y={0.36} scale={[0.48, 0.044, 0.48]} />
    <mesh geometry={cylinder} material={enamel} position-y={0.39} scale={[0.41, 0.038, 0.41]} />
    <group ref={model} position-y={1.25}>
      <mesh geometry={sunburst} material={brass} castShadow />
      {[-0.01, 0.08].map((z) => <mesh key={z} geometry={relicFrame} material={enamel} position-z={z} />)}
      <mesh geometry={sphere} material={warm} position-z={0.035} scale={[0.17, 0.17, 0.064]} />
      <mesh ref={shimmer} position-z={-0.021}>
        <torusGeometry args={[0.62, 0.012, 7, 40]} />
        <meshBasicMaterial color="#ffdc8c" transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  </group>;
}

const skyHoopRim = new THREE.MeshStandardMaterial({
  color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 1.55, metalness: 0.45, roughness: 0.22,
});
const skyHoopEnergy = new THREE.MeshStandardMaterial({
  color: '#5eead4', emissive: '#22d3ee', emissiveIntensity: 1.75, metalness: 0.24, roughness: 0.28,
});
const skyHoopAccent = new THREE.MeshStandardMaterial({
  color: '#fde68a', emissive: '#fbbf24', emissiveIntensity: 2.1, metalness: 0.35, roughness: 0.24,
});
const skyHoopMarker = new THREE.ConeGeometry(0.53, 1.25, 4);

function SkyHoop({ hoop, index }: { hoop: typeof SKY_HOOPS[number]; index: number }) {
  const lights = useRef<THREE.Group>(null);
  const gate=useRef<THREE.Group>(null);
  const rimRadius = hoop.radius + 0.84;
  const outline = useMemo(() => new THREE.TorusGeometry(rimRadius, 0.6, 12, 96), [rimRadius]);
  const edge = useMemo(() => new THREE.TorusGeometry(hoop.radius, 0.36, 12, 96), [hoop.radius]);
  useFrame(({ clock }) => {
    if (lights.current) {
      if (gate.current) gate.current.visible = simState.mode === 'PLANE' || simState.gliding;
      const combo = simState.coastal.skyCombo;
      const cleared = coastalNow() < combo.until && combo.visited.includes(index);
      lights.current.rotation.z = clock.elapsedTime * (cleared ? 0.24 : 0.77) + index;
      lights.current.visible = !cleared || Math.sin(clock.elapsedTime * 4) > -0.48;
    }
  });
  return <group ref={gate} position={[hoop.x, hoop.y, hoop.z]} rotation-y={hoop.yaw} name={hoop.name + ' sky hoop'}>
    <mesh geometry={outline} material={skyHoopRim} />
    <mesh geometry={edge} material={skyHoopEnergy} />
    <group ref={lights}>
      {Array.from({ length: 12 }, (_, i) => {
        const theta = i * Math.PI / 6;
        const markerScale = i % 3 === 0 ? 1.3 : 0.8;
        const markerRadius = rimRadius + 0.57 * markerScale;
        return <mesh key={i} geometry={skyHoopMarker} material={skyHoopAccent}
          position={[Math.cos(theta) * markerRadius, Math.sin(theta) * markerRadius, 0]}
          scale={markerScale} rotation-z={theta - Math.PI / 2} />;
      })}
    </group>
  </group>;
}

function TurboStrip({ pad }: { pad: TurboPad }) {
  const glow = useRef<THREE.MeshStandardMaterial>(null);
  const geometry = useMemo(() => {
    const points: number[] = [];
    const yAt = (across: number, forward: number) => {
      const x = pad.x + across * Math.cos(pad.yaw) + forward * Math.sin(pad.yaw);
      const z = pad.z - across * Math.sin(pad.yaw) + forward * Math.cos(pad.yaw);
      return (pad.id.startsWith('azurea') ? marineRampHeight(x, z) ?? pad.y :
        pad.id.startsWith('coast') ? Math.max(stuntRampHeight(x, z, Infinity), getTerrainHeight(x, z)) : pad.y + 0.07) - pad.y + 0.045;
    };
    for (let row = -1; row <= 1; row++) {
      for (const side of [-1, 1]) for (let segment = 0; segment < 12; segment++) {
        const a = side * segment * pad.width / 24;
        const b = side * (segment + 1) * pad.width / 24;
        const za = row * 0.96 + 0.68 - Math.abs(a) * 0.24;
        const zb = row * 0.96 + 0.68 - Math.abs(b) * 0.24;
        for (const [x, z] of [[a, za], [b, zb], [a, za - 0.29], [b, zb], [b, zb - 0.29], [a, za - 0.29]]) {
          points.push(x, yAt(x, z), z);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.computeVertexNormals();
    return geometry;
  }, [pad]);
  useFrame(({ clock }) => {
    if (!glow.current) return;
    const ready = coastalNow() >= (simState.coastal.turboReadyAt.get(pad.id) ?? 0);
    glow.current.emissiveIntensity = ready ? 1.2 + Math.sin(clock.elapsedTime * 8 + pad.x) * 0.53 : 0.17;
  });
  return <mesh geometry={geometry} position={[pad.x, pad.y, pad.z]} rotation-y={pad.yaw} name="Turbo boost pad">
    <meshStandardMaterial ref={glow} color="#ffc367" emissive="#ff8f21" emissiveIntensity={1.4} side={THREE.DoubleSide} />
  </mesh>;
}

function Scope({ site }: { site: CoastalScope }) {
  const x = site.target.x - site.x;
  const z = site.target.z - site.z;
  return <group position={[site.x, site.y, site.z]} rotation-y={Math.atan2(x, z)} name={site.name + ' panoramic scope'}>
    {site.id === 'solis' && <mesh geometry={cylinder} material={limestone} position-y={-0.18} scale={[1.42, 0.36, 1.42]} castShadow receiveShadow />}
    <mesh geometry={cylinder} material={limestone} position-y={0.09} scale={[0.43, 0.18, 0.43]} castShadow receiveShadow />
    <mesh geometry={cylinder} material={enamel} position-y={0.67} scale={[0.13, 1.13, 0.13]} castShadow />
    <mesh geometry={cylinder} material={brass} position-y={1.03} scale={[0.18, 0.072, 0.18]} />
    <mesh geometry={cylinder} material={brass} position-y={1.26} scale={[0.27, 0.28, 0.24]} />
    <group position={[0, 1.49, 0]} rotation-x={-0.12}>
      <mesh geometry={sphere} material={brass} scale={[0.33, 0.214, 0.37]} castShadow />
      {[-0.17, 0.17].map((side) => <group key={side} position-x={side}>
        <mesh geometry={cylinder} material={enamel} rotation-x={Math.PI / 2} scale={[0.125, 0.73, 0.126]} />
        <mesh geometry={cylinder} material={brass} position-z={0.35} rotation-x={Math.PI / 2} scale={[0.143, 0.17, 0.143]} />
        <mesh geometry={cylinder} material={scopeGlass} position-z={0.44} rotation-x={Math.PI / 2} scale={[0.114, 0.025, 0.114]} />
      </group>)}
    </group>
  </group>;
}

function FinaleConsole() {
  const lamp = useRef<THREE.MeshStandardMaterial>(null);
  const { x, z } = FINALE_CONSOLE;
  useFrame(({ clock }) => {
    if (lamp.current) lamp.current.emissiveIntensity = finaleIsActive(simState.coastal.finale, coastalNow()) ?
      1.3 + Math.sin(clock.elapsedTime * 11) * 0.9 : 0.8;
  });
  return <group position={[x, getTravelHeight(x, z), z]} rotation-y={Math.PI} name="Wonder Pier Grand Finale console">
    <Block at={[0, 0.12, 0]} size={[1.72, 0.25, 0.91]} material={limestone} />
    <Block at={[0, 0.7, 0]} size={[1.28, 1.04, 0.58]} material={enamel} />
    {[-0.59, 0, 0.59].map((side) => <Block key={side} at={[side, 0.74, 0.3]} size={[0.065, 0.91, 0.095]} material={brass} />)}
    <group position-y={1.28} rotation-x={-0.23}>
      <Block at={[0, 0, 0]} size={[1.51, 0.2, 0.78]} material={brass} />
      <Block at={[0, 0.109, 0]} size={[1.34, 0.031, 0.61]} material={enamel} />
      <mesh geometry={cylinder} position={[0, 0.155, 0.073]} scale={[0.147, 0.066, 0.147]}>
        <meshStandardMaterial ref={lamp} color="#ffcf7c" emissive="#ff6747" emissiveIntensity={1} />
      </mesh>
      {[-0.48, -0.31, 0.31, 0.48].map((side) => <Block key={side} at={[side, 0.15, -0.12]} size={[0.083, 0.035, 0.21]} material={warm} />)}
    </group>
  </group>;
}

const yachtHull = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(-1.2, -3.9);
  shape.quadraticCurveTo(-1.4, -3.3, -1.24, 0.5);
  shape.quadraticCurveTo(-1.15, 2.8, 0, 4.55);
  shape.quadraticCurveTo(1.15, 2.8, 1.24, 0.5);
  shape.quadraticCurveTo(1.4, -3.3, 1.2, -3.9);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.69, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.23, bevelSegments: 3, curveSegments: 14 })
    .rotateX(Math.PI / 2).translate(0, 0.79, 0);
})();
function CoveYacht({ x, z, yaw, twin = false }: { x: number; z: number; yaw: number; twin?: boolean }) {
  const float = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!float.current) return;
    const t = clock.elapsedTime;
    float.current.position.y = simState.tideOffset + getWaveHeight(x, z, t) * 0.68;
    float.current.rotation.x = 0.022 * Math.sin(t * 1.5 + x);
    float.current.rotation.z = 0.043 * Math.sin(t * 1.16 + z);
  });
  return <group position={[x, 0, z]} rotation-y={yaw} name={twin ? 'Anchored Riviera catamaran' : 'Anchored Mediterranean day yacht'}>
    <group ref={float}>
      {(twin ? [-1.23, 1.23] : [0]).map((side) => <group key={side} position-x={side}>
        <mesh geometry={yachtHull} material={chalk} scale-x={twin ? 0.53 : 1} castShadow receiveShadow />
        <mesh geometry={yachtHull} material={enamel} position-y={-0.12} scale={[twin ? 0.5 : 0.95, 0.37, 0.95]} />
      </group>)}
      <Block at={[0, 0.93, -0.76]} size={[twin ? 3.45 : 2.14, 0.19, 5.27]} material={teak} />
      <Block at={[0, 0.36, -4.15]} size={[twin ? 3.15 : 2.15, 0.18, 1.06]} material={teak} />
      <Block at={[0, 1.23, 0.56]} size={[1.83, 0.49, 2.25]} material={chalk} />
      <Block at={[0, 1.56, 0.6]} size={[1.72, 0.29, 2.11]} material={scopeGlass} />
      <Block at={[0, 1.78, 0.57]} size={[1.95, 0.16, 2.36]} material={chalk} />
      <Block at={[0, 1.08, -2.48]} size={[1.54, 0.24, 0.68]} material={cushion} />
      <Block at={[0, 1.26, -2.75]} size={[1.54, 0.21, 0.12]} material={cushion} />
      {[-1, 1].map((sign) => <group key={sign} position-x={sign * (twin ? 1.64 : 1.06)}>
        <Rod a={[0, 1.37, -3.3]} b={[0, 1.37, 1.65]} radius={0.025} material={steel} />
        {[-3.3, -1.3, 0.5, 1.65].map((z) => <Rod key={z} a={[0, 0.95, z]} b={[0, 1.38, z]} radius={0.027} material={steel} />)}
        <Block at={[0, 0.89, -2.21]} size={[0.07, 0.06, 1.88]} material={warm} />
      </group>)}
      <Rod a={[0, 1.78, -0.36]} b={[0, twin ? 3.8 : 2.66, -0.36]} radius={0.035} material={steel} />
      <Rod a={[0, 0.46, 3.89]} b={[0, -1.25, 5.21]} radius={0.027} material={steel} />
    </group>
  </group>;
}

const parasol = (() => {
  const geometry = new THREE.ConeGeometry(1.52, 0.48, 12, 1, true).translate(0, 2.42, 0);
  geometry.clearGroups();
  for (let i = 0; i < 12; i++) geometry.addGroup(i * 3, 3, i % 2);
  return geometry;
})();
const parasolMaterials = [chalk, new THREE.MeshStandardMaterial({ color: '#876145', side: THREE.DoubleSide, roughness: 0.94 })];
const flower = new THREE.MeshStandardMaterial({ color: '#ec8472', roughness: 0.84 });
const foliage = new THREE.MeshStandardMaterial({ color: '#447154', roughness: 0.92 });

function CafePatio({ x, z, y, yaw }: { x: number; z: number; y: number; yaw: number }) {
  return <group position={[x, y, z]} rotation-y={yaw} name="Sidewalk café patio">
    {[-1.78, 1.78].map((side) => <group key={side} position-z={side}>
      <mesh geometry={parasol} material={parasolMaterials} castShadow receiveShadow />
      <Rod a={[0, 0.06, 0]} b={[0, 2.61, 0]} radius={0.035} material={brass} />
      <mesh geometry={cylinder} material={teak} position-y={0.76} scale={[0.58, 0.084, 0.58]} castShadow receiveShadow />
      <mesh geometry={sphere} material={warm} position={[0.24, 0.87, 0.16]} scale={[0.07, 0.13, 0.07]} />
      {[-1, 1].map((direction) => <group key={direction} position-x={direction * 0.92}>
        <Block at={[0, 0.4, 0]} size={[0.43, 0.065, 0.42]} material={teak} />
        <Block at={[direction * 0.2, 0.68, 0]} size={[0.048, 0.28, 0.42]} material={teak} />
        {[-0.14, 0.14].map((zz) => <Rod key={zz} a={[-0.15, 0.02, zz]} b={[0.15, 0.46, zz]} radius={0.023} material={steel} />)}
      </group>)}
    </group>)}
    {[-3.27, 3.27].map((end) => <group key={end} position-z={end}>
      <Block at={[0, 0.18, 0]} size={[1.58, 0.38, 0.45]} material={limestone} />
      {[-0.56, -0.28, 0, 0.28, 0.56].map((a) => <group key={a} position-x={a}>
        <mesh geometry={sphere} material={foliage} position-y={0.39} scale={[0.19, 0.19, 0.21]} />
        <mesh geometry={sphere} material={flower} position={[0.07, 0.53, 0.04]} scale={[0.076, 0.055, 0.077]} />
      </group>)}
    </group>)}
  </group>;
}

function TurboExhaust() {
  const sparks = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!sparks.current) return;
    sparks.current.visible = !simState.startMenuOpen && simState.mode === 'CAR' && coastalNow() < simState.coastal.turboUntil;
    if (!sparks.current.visible) return;
    const { carPos, carYaw } = simState;
    for (let i = 0; i < sparks.current.count; i++) {
      const phase = (clock.elapsedTime * 3 + i * 0.37) % 1;
      const side = (i % 2 ? -0.54 : 0.54) + Math.sin(i * 2) * phase * 0.32;
      const rear = 2.45 + phase * 4.4;
      dummy.position.set(carPos.x - Math.sin(carYaw) * rear + Math.cos(carYaw) * side,
        carPos.y + 0.4 + phase * 0.72, carPos.z - Math.cos(carYaw) * rear - Math.sin(carYaw) * side);
      dummy.scale.setScalar(0.12 * (1 - phase) + 0.014);
      dummy.updateMatrix();
      sparks.current.setMatrixAt(i, dummy.matrix);
    }
    sparks.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={sparks} args={[sphere, warm, 18]} visible={false} frustumCulled={false} />;
}

export const WorldActivities = memo(function WorldActivities() {
  prepareFinishes();
  return <group name="World Horizon coastal activities">
    {ZIPLINES.map((line) => <CoastalZipline key={line.id} line={line} />)}
    {SUNBURST_RELICS.map((relic) => <Relic key={relic.id} relic={relic} />)}
    {SKY_HOOPS.map((hoop, i) => <SkyHoop key={hoop.name} hoop={hoop} index={i} />)}
    {TURBO_PADS.map((pad) => <TurboStrip key={pad.id} pad={pad} />)}
    {COASTAL_SCOPES.map((site) => <Scope key={site.id} site={site} />)}
    <FinaleConsole />
    <TurboExhaust />
    <CoveYacht x={486} z={385} yaw={-1.2} />
    <CoveYacht x={-399} z={-303} yaw={-0.65} twin />
    <CoveYacht x={48} z={321} yaw={0.65} />
    <CafePatio x={24.1} z={51} y={getTerrainHeight(24.1, 51) + 0.03} yaw={0} />
    <CafePatio x={-24.1} z={103} y={getTerrainHeight(-24.1, 103) + 0.03} yaw={Math.PI} />
    {COASTAL_PLAZAS.map((plaza) => <CafePatio key={plaza.id} x={plaza.x} z={plaza.z + 8.7}
      y={getTerrainHeight(plaza.x, plaza.z) + 0.13} yaw={Math.PI / 2} />)}
  </group>;
});
