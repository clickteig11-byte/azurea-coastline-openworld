import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { coastalBurst, coastalNow, quack } from '../game/coastalPlay';
import {
  BEACH_BALLS, DUCK, HYDRO_RINGS, PERFORMER, POSTCARDS, TRAMPOLINE_RADIUS, TRAMPOLINES,
  VOLLEYBALL_NETS, kickBeachBall, stepBeachBall, type BallMotion,
} from '../game/quirky';
import { simState } from '../game/store';
import { soundEngine } from '../game/soundEngine';
import { WONDER_PIER_TERRACE_Y, getTravelHeight, getWaveHeight } from '../game/worldMath';

type Vec = [number, number, number];
const TAU = Math.PI * 2;
const sides = [-1, 1];
const cream = '#fff0ce', coral = '#fa756b', aqua = '#31d5c9', goldColor = '#ffbd42';
const rainbow = [goldColor, cream, coral, aqua, '#8cb2ff', '#ed96ff'];
const sphere = new THREE.SphereGeometry(1, 28, 18);
const box = new THREE.BoxGeometry(), rod = new THREE.CylinderGeometry(1, 1, 1, 12);
const torus = new THREE.TorusGeometry(1, 0.065, 10, 64);
const jewel = new THREE.OctahedronGeometry();
const up = new THREE.Vector3(0, 1, 0);
const flat: Vec = [-Math.PI / 2, 0, 0];
const material = (color: string, metalness = 0, roughness = 0.58) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });
const paint = { cream: material(cream), coral: material(coral), aqua: material(aqua), dark: material('#233041'),
  skin: material('#b96d46'), gold: material(goldColor, 0.67, 0.25), chrome: material('#e0eff7', 0.76, 0.24) };
const duckGold = new THREE.MeshPhysicalMaterial({ color: '#ffd72e', roughness: 0.25, clearcoat: 1, metalness: 0.2 });
const orange = new THREE.MeshPhysicalMaterial({ color: '#ff881d', roughness: 0.29, clearcoat: 0.8 });
const lens = new THREE.MeshPhysicalMaterial({ color: '#4a2930', metalness: 0.45, roughness: 0.16, clearcoat: 1 });
const water = new THREE.MeshBasicMaterial({ color: '#a3fff6', transparent: true, opacity: 0.8, depthWrite: false });
const ground = (x: number, z: number): Vec => [x, getTravelHeight(x, z), z];
const surface = (x: number, z: number, t: number) => simState.tideOffset + getWaveHeight(x, z, t);
const playing = () => !simState.startMenuOpen && !simState.controlsOpen && !simState.customizerOpen &&
  !simState.activeRide && !simState.coastal.scope && !simState.coastal.zipline && (simState.gameMode === 'FREE_ROAM' || simState.gameMode === 'WORLD_TOUR');
function Shape({ geo = sphere, mat, p, s, r, shadow = false }: {
  geo?: THREE.BufferGeometry; mat: THREE.Material; p?: Vec; s?: Vec | number; r?: Vec; shadow?: boolean;
}) {
  return <mesh geometry={geo} material={mat} position={p} scale={s} rotation={r} castShadow={shadow} receiveShadow={shadow} />;
}
function Bar({ a, b, radius, mat = paint.chrome }: { a: Vec; b: Vec; radius: number; mat?: THREE.Material }) {
  const start = new THREE.Vector3(...a), axis = new THREE.Vector3(...b).sub(start);
  const length = axis.length();
  return <mesh geometry={rod} material={mat} position={start.addScaledVector(axis, 0.5)}
    quaternion={new THREE.Quaternion().setFromUnitVectors(up, axis.normalize())} scale={[radius, length, radius]} />;
}

const sculptedWing = (() => {
  const geometry = new THREE.SphereGeometry(1, 32, 20);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const tip = (z + 1) * 0.5;
    const scallop = 0.06 * Math.cos(13 * (z + 0.24 * y)) * Math.max(0, -y);
    p.setXYZ(i, x * (0.83 + tip * 0.19) + 0.18 * (1 - z * z),
      y * (0.58 + tip * 0.47) + scallop + z * 0.18, z);
  }
  geometry.computeVertexNormals();
  return geometry;
})();
const sculptedBill = (() => {
  const geometry = new THREE.SphereGeometry(1, 30, 16);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const tip = (z + 1) * 0.5;
    p.setXYZ(i, x * (0.76 + tip * 0.37), y * (0.77 + (1 - tip) * 0.4) - tip * tip * 0.17, z);
  }
  geometry.computeVertexNormals();
  return geometry;
})();
const duckRipples = new THREE.RingGeometry(0.94, 1, 64);
const billSeam = material('#ac4d20', 0.21, 0.46);

function GoldenDuck() {
  const duck = useRef<THREE.Group>(null), spray = useRef<THREE.InstancedMesh>(null);
  const ripples = useRef<(THREE.Mesh | null)[]>([]);
  const wasNear = useRef(false);
  const drop = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const p = simState.mode === 'BOAT' ? simState.boatPos : simState.mode === 'CAR' ? simState.carPos : simState.playerPos;
    const near = p.y < 9 && Math.hypot(p.x - DUCK.x, p.z - DUCK.z) < DUCK.radius + 5;
    if (playing() && simState.mode !== 'PLANE') {
      if (near && !wasNear.current) quack();
      wasNear.current = near;
    }
    const remaining = simState.coastal.duckUntil - coastalNow();
    const wobble = Math.sin(t * 9) * THREE.MathUtils.clamp(remaining, 0, 1);
    duck.current?.position.set(DUCK.x, surface(DUCK.x, DUCK.z, t) + wobble * 0.53, DUCK.z);
    duck.current?.rotation.set(Math.sin(t * 1.7) * 0.06, -0.6 + wobble * 0.08, wobble * 0.13);
    ripples.current.forEach((ripple, i) => {
      if (!ripple) return;
      const cycle = (t * 0.32 + i * 0.47) % 1;
      ripple.position.y = surface(DUCK.x, DUCK.z, t) + 0.065;
      ripple.scale.set(4.2 + cycle * 4.2, 5.45 + cycle * 5.9, 1);
      (ripple.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) ** 2 * 0.22;
    });
    const mesh = spray.current;
    if (!mesh) return;
    mesh.visible = remaining > 0;
    if (remaining <= 0) return;
    for (let i = 0; i < mesh.count; i++) {
      const f = (t * 0.71 + i / mesh.count) % 1;
      drop.position.set(Math.sin(i * 2.4) * f, 4.15 + 12 * f - 15 * f * f, 4.9 + f * 11);
      const size = (0.1 + 0.065 * Math.sin(i * 2 + t * 19)) * Math.min(1, remaining * 4);
      drop.scale.set(size, size * 1.65, size);
      drop.updateMatrix();
      mesh.setMatrixAt(i, drop.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <>
    <group name="Sir Quacks-a-Lot" ref={duck}>
      <Shape mat={duckGold} p={[0, 1.25, 0]} s={[4.1, 2.5, 5.1]} shadow />
      <Shape geo={sculptedWing} mat={duckGold} p={[0, 2.52, -3.65]} s={[2.06, 1.31, 2.5]} r={[0.63, Math.PI, 0]} shadow />
      <Shape mat={duckGold} p={[0, 4.18, 2.34]} s={[2.28, 2.38, 2.26]} shadow />
      <Shape geo={sculptedBill} mat={orange} p={[0, 3.92, 4.35]} s={[1.65, 0.43, 1.57]} shadow />
      <Shape geo={sculptedBill} mat={billSeam} p={[0, 3.661, 4.4]} s={[1.54, 0.067, 1.5]} />
      <Shape geo={sculptedBill} mat={orange} p={[0, 3.56, 4.37]} s={[1.48, 0.19, 1.47]} shadow />
      <Bar a={[-0.54, 4.93, 4.51]} b={[0.54, 4.93, 4.51]} radius={0.09} mat={paint.gold} />
      {sides.map((side) => <group key={side}>
        <Shape geo={sculptedWing} mat={duckGold} p={[side * 3.34, 1.76, -0.43]} s={[0.98, 1.24, 3.1]}
          r={[0.17, side * 0.18, side * 0.13]} shadow />
        <Shape mat={billSeam} p={[side * 0.54, 4.215, 4.87]} s={[0.11, 0.027, 0.16]} />
        <group position={[side * 1.12, 4.85, 4.19]} rotation={[0, side * 0.24, side * 0.13]}>
          <Shape mat={paint.gold} s={[1.2, 0.91, 0.22]} shadow />
          <Shape mat={lens} p={[0, 0, 0.12]} s={[1.07, 0.78, 0.18]} />
        </group>
        <Bar a={[side * 2.18, 4.99, 3.94]} b={[side * 2.24, 4.95, 2.45]} radius={0.09} mat={paint.gold} />
      </group>)}
      <instancedMesh args={[jewel, water, 36]} ref={spray} frustumCulled={false} visible={false} />
    </group>
    {[0, 1].map((i) => <mesh key={i} ref={(mesh) => { ripples.current[i] = mesh; }} geometry={duckRipples}
      position={[DUCK.x, 0.05, DUCK.z]} rotation={flat} renderOrder={4}>
      <meshBasicMaterial color="#a9ded2" transparent opacity={0.1} depthWrite={false} />
    </mesh>)}
  </>;
}

function stripes(colors: string[]) {
  const pixels = new Uint8Array(colors.flatMap((color) => {
    const rgb = new THREE.Color(color).getRGB(new THREE.Color(), THREE.SRGBColorSpace);
    return [rgb.r, rgb.g, rgb.b, 1].map((value) => Math.round(255 * value));
  }));
  const texture = new THREE.DataTexture(pixels, colors.length, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
const trampolineMat = new THREE.MeshStandardMaterial({ map: stripes([aqua, cream, coral, cream, aqua, cream, coral, cream, aqua]) });
const matDisk = new THREE.CircleGeometry(TRAMPOLINE_RADIUS, 64);
function Trampolines() { return <>{TRAMPOLINES.map(({ name, x, z }) => <group key={name} name={name + ' trampoline'} position={ground(x, z)}>
    <Shape geo={matDisk} mat={trampolineMat} p={[0, 0.78, 0]} r={flat} />
    <Shape geo={torus} mat={paint.chrome} p={[0, 0.78, 0]} s={[TRAMPOLINE_RADIUS, TRAMPOLINE_RADIUS, 1.2]} r={flat} />
    {Array.from({ length: 6 }, (_, i) => {
      const a = i * TAU / 6;
      const x = Math.cos(a), z = Math.sin(a);
      return <Bar key={i} a={[2.72 * x, 0.03, 2.72 * z]} b={[2.33 * x, 0.75, 2.33 * z]} radius={0.085} />;
    })}
  </group>)}</>; }

const arch = new THREE.CurvePath<THREE.Vector3>();
const archPoints = [new THREE.Vector3(-2.87, 0.12, 0), new THREE.Vector3(-2.87, 3.22, 0),
  new THREE.Vector3(-2.55, 3.22, 0), new THREE.Vector3(-2.55, 3.66, 0), new THREE.Vector3(-1.85, 3.66, 0),
  new THREE.Vector3(-1.85, 4.12, 0), new THREE.Vector3(1.85, 4.12, 0), new THREE.Vector3(1.85, 3.66, 0),
  new THREE.Vector3(2.55, 3.66, 0), new THREE.Vector3(2.55, 3.22, 0),
  new THREE.Vector3(2.87, 3.22, 0), new THREE.Vector3(2.87, 0.12, 0)];
for (let i = 1; i < archPoints.length; i++) arch.add(new THREE.LineCurve3(archPoints[i - 1], archPoints[i]));
const frameEdge = new THREE.TubeGeometry(arch, 118, 0.17, 10);
const frameTrim = new THREE.TubeGeometry(arch, 118, 0.055, 8);
const frameGlow = new THREE.MeshStandardMaterial({ color: '#f0d18d', emissive: '#ffcc77', emissiveIntensity: 0.34, roughness: 0.31 });
const frameEnamel = new THREE.MeshPhysicalMaterial({ color: '#184e58', roughness: 0.24, clearcoat: 0.83, metalness: 0.29 });
const floorMedallion = new THREE.CircleGeometry(0.79, 48);
const textPlane = new THREE.PlaneGeometry(1, 1);

function postcardLettering(name: string, medallion = false) {
  const canvas = document.createElement('canvas');
  canvas.width = medallion ? 256 : 640;
  canvas.height = medallion ? 256 : 152;
  const ctx = canvas.getContext('2d')!;
  const mid = canvas.width / 2;
  ctx.fillStyle = '#173d47';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#e0bb73';
  ctx.lineWidth = 4;
  if (medallion) {
    ctx.beginPath(); ctx.arc(128, 128, 116, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(128, 128, 99, 0, TAU); ctx.stroke();
    ctx.strokeRect(73, 95, 110, 71);
    ctx.strokeRect(88, 84, 27, 11);
    ctx.beginPath(); ctx.arc(128, 130, 24, 0, TAU); ctx.stroke();
  } else {
    ctx.strokeRect(8, 8, 624, 136);
    ctx.strokeRect(14, 14, 612, 124);
    ctx.fillStyle = '#f6dead';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 43px Georgia, serif';
    ctx.fillText(name.toUpperCase(), mid, 61, 580);
    ctx.font = 'bold 21px Arial, sans-serif';
    ctx.fillText('A Z U R E A   P O S T C A R D', mid, 112, 560);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}
const star = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const a = Math.PI / 2 + i * TAU / 10, r = i % 2 ? 0.2 : 0.43;
  if (i === 0) star.moveTo(r * Math.cos(a), r * Math.sin(a));
  else star.lineTo(r * Math.cos(a), r * Math.sin(a));
}
star.closePath();
const sealStar = new THREE.ExtrudeGeometry(star, { depth: 0.07, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 });
function Postcard({ card }: { card: typeof POSTCARDS[number] }) {
  const seal = useRef<THREE.Group>(null);
  const lettering = useMemo(() => postcardLettering(card.name), [card.name]);
  const cameraSpot = useMemo(() => postcardLettering('', true), []);
  useFrame(() => { if (seal.current) seal.current.visible = simState.coastal.postcards.includes(card.id); });
  const position: Vec = card.id === 'wonder'
    ? [card.x, WONDER_PIER_TERRACE_Y, card.z]
    : ground(card.x, card.z);
  return <group name={card.name} position={position} rotation-y={card.yaw}>
    <Shape geo={frameEdge} mat={paint.gold} shadow />
    <Shape geo={frameTrim} mat={frameGlow} p={[0, 0, 0.16]} />
    {sides.map((side) => <group key={side} position-x={side * 2.87}>
      <Shape geo={box} mat={paint.gold} p={[0, 0.14, 0]} s={[0.82, 0.26, 0.65]} shadow />
      <Shape geo={box} mat={frameEnamel} p={[0, 1.78, 0]} s={[0.48, 2.9, 0.35]} shadow />
      {[0.42, 2.72, 3.17].map((y) => <Shape key={y} geo={box} mat={paint.gold} p={[0, y, 0.12]} s={[0.62, 0.14, 0.34]} />)}
      {[-0.13, 0, 0.13].map((x) => <Shape key={x} geo={box} mat={frameGlow} p={[x, 1.56, 0.21]} s={[0.038, 2.09, 0.04]} />)}
    </group>)}
    <Shape geo={box} mat={paint.gold} p={[0, 4.18, 0]} s={[4.35, 1.01, 0.34]} shadow />
    <Shape geo={textPlane} mat={lettering} p={[0, 4.18, 0.178]} s={[4.24, 0.91, 1]} />
    <Shape geo={textPlane} mat={lettering} p={[0, 4.18, -0.178]} s={[4.24, 0.91, 1]} r={[0, Math.PI, 0]} />
    <Shape geo={floorMedallion} mat={paint.gold} p={[0, 0.082, 1.62]} s={1.04} r={flat} />
    <Shape geo={floorMedallion} mat={cameraSpot} p={[0, 0.088, 1.62]} r={flat} />
    <group ref={seal} position={[2.45, 3.63, 0.29]} visible={false}>
      <Shape mat={paint.coral} s={[0.53, 0.53, 0.075]} />
      <Shape geo={sealStar} mat={paint.gold} p={[0, 0, 0.07]} />
    </group>
  </group>;
}

const ballPaints = [rainbow, [cream, aqua, cream, coral, cream, goldColor]].map((colors) =>
  new THREE.MeshPhysicalMaterial({ map: stripes(colors), roughness: 0.32, clearcoat: 0.5 }));
const nets = VOLLEYBALL_NETS.map(({ x, z, halfWidth }) => {
  const lines: number[] = [];
  for (let i = 0; i <= 28; i++) {
    const u = halfWidth * (i / 14 - 1);
    lines.push(u, 1.13, 0, u, 2.53, 0);
  }
  for (let i = 0; i <= 7; i++) lines.push(-halfWidth, 1.13 + i * 0.2, 0, halfWidth, 1.13 + i * 0.2, 0);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  return { x, z, halfWidth, geometry };
});
const netThread = new THREE.LineBasicMaterial({ color: '#efead9', transparent: true, opacity: 0.72 });
function BeachGames() {
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const balls = useMemo(() => BEACH_BALLS.map(({ x, z }, i) => {
    const radius = 0.93 + i % 3 * 0.12;
    const spawn: BallMotion = { x, z, y: getTravelHeight(x, z) + radius, radius, vx: 0, vy: 0, vz: 0 };
    return { spawn, motion: spawn, contact: false };
  }), []);
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.045);
    const car = simState.mode === 'CAR', p = car ? simState.carPos : simState.playerPos;
    const canKick = playing() && (car || simState.mode === 'FOOT');
    balls.forEach((ball, i) => {
      const before = ball.motion;
      const { x, y, z, radius } = before, dx = x - p.x, dz = z - p.z;
      const contact = canKick && Math.abs(y - p.y) < radius + 1.3 &&
        Math.hypot(dx, dz) < radius + (car ? 2 : 0.55);
      let motion = before;
      if (contact && !ball.contact) {
        const yaw = car ? simState.carYaw : simState.playerYaw;
        const centered = Math.hypot(dx, dz) < 0.05;
        const speed = car ? Math.abs(simState.carSpeed) : Math.hypot(simState.playerVel.x, simState.playerVel.z);
        motion = kickBeachBall(before, centered ? Math.sin(yaw) : dx, centered ? Math.cos(yaw) : dz,
          Math.min(car ? 28 : 14, (car ? 9 : 5) + speed * 0.45));
        soundEngine.playCoastal('ball');
        coastalBurst('ball', x, y, z);
      }
      ball.contact = contact;
      const nx = x + motion.vx * dt, nz = z + motion.vz * dt;
      const floor = Math.max(getTravelHeight(nx, nz, y - radius), surface(nx, nz, clock.elapsedTime) - radius * 0.35);
      const next = stepBeachBall(motion, floor, dt);
      for (const net of nets) {
        const side = Math.sign(z - net.z) || 1, edge = net.z + side * radius;
        if ((z - edge) * side < 0 || (next.z - edge) * side >= 0) continue;
        const hit = (edge - z) / (next.z - z);
        const height = THREE.MathUtils.lerp(y, next.y, hit) - getTravelHeight(net.x, net.z);
        if (Math.abs(THREE.MathUtils.lerp(x, next.x, hit) - net.x) > net.halfWidth + radius ||
            height + radius < 1.13 || height - radius > 2.6) continue;
        next.z = edge + side * 0.02;
        next.vz *= -0.63;
        break;
      }
      ball.motion = next;
      const mesh = meshes.current[i];
      if (!mesh) return;
      mesh.position.set(ball.motion.x, ball.motion.y, ball.motion.z);
      mesh.rotation.x += (ball.motion.z - z) / radius;
      mesh.rotation.z -= (ball.motion.x - x) / radius;
    });
  });
  return <>
    {nets.map(({ x, z, halfWidth, geometry }) => <group key={x} position={ground(x, z)}>
      <lineSegments geometry={geometry} material={netThread} />
      <Shape geo={box} mat={paint.cream} p={[0, 2.55, 0]} s={[halfWidth * 2, 0.11, 0.07]} />
      {sides.map((side) => <Shape key={side} geo={rod} mat={paint.coral} p={[side * halfWidth, 1.4, 0]} s={[0.1, 2.8, 0.1]} />)}
    </group>)}
    {balls.map(({ spawn: { x, y, z, radius } }, i) => <mesh key={i} ref={(node) => { meshes.current[i] = node; }}
      geometry={sphere} material={ballPaints[i % ballPaints.length]} position={[x, y, z]} scale={radius} rotation={[0.4, i, 0.44]} />)}
  </>;
}

const dolphinSkin = material('#48a9ae', 0.48, 0.25), dolphinBelly = material('#b0e4da', 0.12);
const fin = new THREE.Shape().moveTo(-0.62, 0).quadraticCurveTo(-0.29, 0.85, 0.52, 1.07)
  .quadraticCurveTo(0.26, 0.46, 0.55, 0).closePath();
const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.04, steps: 1, bevelThickness: 0.045, bevelSize: 0.045 });
const pod = [1.08, 0.94, 1, 0.86, 0.96];
// The waterward loop skirts the coastline between Wonder Pier and Solis.
const route = new THREE.CatmullRomCurve3([
  [74, -608], [242, -561], [391, -367], [475, -124], [481, 123], [529, 294], [473, 434],
  [709, 359], [714, -271], [418, -672],
].map(([x, z]) => new THREE.Vector3(x, 0, z)), true);
function DolphinPod() {
  const models = useRef<(THREE.Group | null)[]>([]), rings = useRef<(THREE.Mesh | null)[]>([]);
  const { point, heading, foam } = useMemo(() => ({
    point: new THREE.Vector3(), heading: new THREE.Vector3(), foam: pod.map(() => water.clone()),
  }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    pod.forEach((size, i) => {
      const model = models.current[i], ring = rings.current[i];
      if (!model || !ring) return;
      const u = (1.025 + t / 165 - i * 0.0045) % 1;
      const phase = ((t + 8 - i * 0.44) / 7.1) % 1;
      const jump = THREE.MathUtils.clamp((phase - 0.13) / 0.53, 0, 1);
      const lift = Math.sin(jump * Math.PI);
      const side = (i % 2 ? -1 : 1) * (2 + i * 2.3);
      route.getPointAt(u, point);
      route.getTangentAt(u, heading);
      const x = point.x + heading.z * side, z = point.z - heading.x * side;
      model.visible = phase > 0.11 && phase < 0.69;
      model.position.set(x, surface(x, z, t) - 0.99 + lift * (4.55 + i * 0.17), z);
      model.rotation.set(-Math.cos(jump * Math.PI) * 0.83 * Math.min(1, lift * 8), Math.atan2(heading.x, heading.z), 0.13 * Math.sin(phase * TAU), 'YXZ');
      const age = (phase - (phase >= 0.62 ? 0.62 : 0.13)) * 7.1;
      ring.visible = age >= 0 && age < 1.1;
      if (!ring.visible) return;
      const impact = (1 + u - age / 165) % 1;
      route.getPointAt(impact, point);
      route.getTangentAt(impact, heading);
      const sx = point.x + heading.z * side, sz = point.z - heading.x * side;
      ring.position.set(sx, surface(sx, sz, t) + 0.08, sz);
      ring.scale.set(size * (0.42 + age * 2.5), size * (0.42 + age * 2.5), 0.24);
      foam[i].opacity = (1 - age / 1.1) * 0.74;
    });
  });
  return <group name="Leaping dolphin pod">{pod.map((size, i) => <group key={i}>
    <group ref={(node) => { models.current[i] = node; }} scale={size} visible={false}>
      <Shape mat={dolphinSkin} s={[0.64, 0.61, 1.72]} />
      <Shape mat={dolphinBelly} p={[0, -0.31, 0.38]} s={[0.49, 0.29, 1.13]} />
      <Shape mat={dolphinSkin} p={[0, -0.08, 1.52]} s={[0.29, 0.18, 0.64]} />
      <Shape mat={dolphinSkin} p={[0, -0.11, -1.39]} s={[0.27, 0.23, 0.74]} />
      <Shape geo={finGeo} mat={dolphinSkin} p={[0, 0.39, -0.17]} s={[0.74, 0.84, 1]} r={[0, Math.PI / 2, 0]} />
      {sides.map((side) => <group key={side}>
          <Shape mat={dolphinSkin} p={[side * 0.52, -0.24, 0.03]} s={[0.67, 0.09, 0.24]} r={[0, side * 0.46, -side * 0.47]} />
        <Shape mat={dolphinSkin} p={[side * 0.43, -0.16, -1.98]} s={[0.62, 0.068, 0.23]} r={[0, side * 0.37, 0]} />
      </group>)}
    </group>
    <mesh ref={(node) => { rings.current[i] = node; }} geometry={torus} material={foam[i]} rotation={flat} visible={false} />
  </group>)}</group>;
}

function HydroRings() {
  const spinners = useRef<(THREE.Group | null)[]>([]);
  const glow = useMemo(() => HYDRO_RINGS.map(() => new THREE.MeshStandardMaterial({
    color: aqua, emissive: aqua, emissiveIntensity: 0.9, metalness: 0.34, roughness: 0.26,
  })), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, active = coastalNow() < simState.coastal.hydroUntil;
    spinners.current.forEach((spinner, i) => {
      if (!spinner) return;
      const boosted = active && simState.coastal.hydroRing === i;
      spinner.rotation.z = t * (i % 2 ? -0.9 : 0.9);
      glow[i].emissiveIntensity = boosted ? 3.1 + Math.sin(t * 19) : 0.9 + Math.sin(t * 3 + i) * 0.24;
      spinner.scale.setScalar(boosted ? 1.04 + Math.sin(t * 14) * 0.045 : 1);
    });
  });
  return <>{HYDRO_RINGS.map(({ x, y, z, yaw }, i) => <group key={x} name="Hydro-Boost" position={[x, y, z]} rotation-y={yaw}>
    <group ref={(node) => { spinners.current[i] = node; }}>
      <Shape geo={torus} mat={glow[i]} s={[5.5, 5.5, 1.8]} />
      <Shape geo={torus} mat={paint.gold} s={[5.92, 5.92, 1.85]} />
      {Array.from({ length: 8 }, (_, j) => <Shape key={j} geo={jewel} mat={glow[i]}
        p={[5.91 * Math.cos(j * TAU / 8), 5.91 * Math.sin(j * TAU / 8), 0]} s={0.34} />)}
    </group>
  </group>)}</>;
}

const jacket = material('#b6523b', 0.03, 0.84);
const trousers = material('#314652', 0.05, 0.92);
const fedora = material('#a6754e', 0.02, 0.91);
const rosewood = material('#5c3323', 0.08, 0.61);
const spruce = material('#d19b58', 0.15, 0.42);
function createTweed() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#392c20';
  ctx.fillRect(0, 0, 96, 96);
  for (let y = 0; y < 96; y += 3) for (let x = 0; x < 96; x += 3) {
    const light = Math.round(115 + 21 * Math.sin(x * 0.37 + y * 0.42) + 13 * Math.cos(x * 0.94 - y * 0.72));
    ctx.fillStyle = `rgb(${light + 32},${light + 6},${light - 25})`;
    if ((x + y) % 2) ctx.fillRect(x, y, 2.65, 1.42);
    else ctx.fillRect(x, y, 1.38, 2.65);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.97 });
}
const tipGlow = new THREE.MeshStandardMaterial({ color: '#f3d190', emissive: '#e7a85b', emissiveIntensity: 1.31 });
const torso = new THREE.CylinderGeometry(0.29, 0.22, 0.49, 12);
const upperLimb = new THREE.CapsuleGeometry(0.085, 0.19, 5, 10);
const lowerLimb = new THREE.CapsuleGeometry(0.073, 0.18, 5, 10);
const shoe = new THREE.SphereGeometry(1, 15, 10);
const guitarBody = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(-0.14, 0.18);
  shape.bezierCurveTo(-0.44, 0.29, -0.38, 0.53, -0.13, 0.53);
  shape.bezierCurveTo(0.04, 0.53, 0.09, 0.34, 0.25, 0.36);
  shape.bezierCurveTo(0.64, 0.58, 0.77, 0.28, 0.73, 0);
  shape.bezierCurveTo(0.77, -0.28, 0.64, -0.58, 0.25, -0.36);
  shape.bezierCurveTo(0.09, -0.34, 0.04, -0.53, -0.13, -0.53);
  shape.bezierCurveTo(-0.38, -0.53, -0.44, -0.29, -0.14, -0.18);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.19, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.045, bevelThickness: 0.05 });
})();

function MusicalNotes({ playingNote }: { playingNote: React.RefObject<boolean> }) {
  const glyphs = useRef<(THREE.Sprite | null)[]>([]);
  const materials = useMemo(() => ['♪', '♫', '♩'].map((symbol) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.font = 'bold 52px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f9ce78';
    ctx.fillText(symbol, 32, 32);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map, transparent: true, opacity: 0.9, depthWrite: false });
  }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    glyphs.current.forEach((glyph, i) => {
      if (!glyph) return;
      const p = (t * (playingNote.current ? 0.59 : 0.4) + i / 6) % 1;
      glyph.visible = playingNote.current || i < 3;
      glyph.position.set(Math.sin(t * 1.8 + i * 2) * (0.13 + p * 0.71), 1.45 + p * 1.99, 0.45 + p * 0.19);
      glyph.scale.setScalar((0.22 + p * 0.13) * Math.sin(Math.PI * p) + 0.03);
    });
  });
  return <>{Array.from({ length: 6 }, (_, i) => <sprite key={i} ref={(sprite) => { glyphs.current[i] = sprite; }} material={materials[i % 3]} />)}</>;
}

function StreetPerformer() {
  const body = useRef<THREE.Group>(null);
  const shoulders = useRef<(THREE.Group | null)[]>([]);
  const elbows = useRef<(THREE.Group | null)[]>([]);
  const hips = useRef<(THREE.Group | null)[]>([]);
  const knees = useRef<(THREE.Group | null)[]>([]);
  const isMirroring = useRef(false);
  const tweed = useMemo(createTweed, []);
  const { x, z } = PERFORMER;
  const position = ground(x, z);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const reaction = simState.coastal.reaction;
    const active = playing() && reaction.kind === 'emote' && reaction.until > coastalNow() &&
      Math.hypot(reaction.x - x, reaction.z - z) < 24;
    isMirroring.current = active;
    const move = active ? simState.activeEmote : null;
    const beat = t * (move === 'SHUFFLE' ? 9 : 5.8);
    const step = Math.sin(beat);
    if (!body.current) return;
    body.current.position.y = 0.035 + Math.abs(step) * (active ? 0.10 : 0.022);
    body.current.rotation.z = step * (active ? 0.16 : 0.07);
    body.current.rotation.y = move === 'SPIN' ? beat : THREE.MathUtils.damp(
      Math.atan2(Math.sin(body.current.rotation.y), Math.cos(body.current.rotation.y)), step * 0.18, 9, dt);
    for (let i = 0; i < 2; i++) {
      const side = sides[i], shoulder = shoulders.current[i], elbow = elbows.current[i];
      const hip = hips.current[i], knee = knees.current[i];
      if (!shoulder || !elbow || !hip || !knee) continue;
      const waving = move === 'WAVE' && i === 1;
      const lift = waving ? 2.38 + step * 0.25 : move === 'FLEX' ? 1.94 : move === 'DANCE' ? 1.1 + side * step * 0.78 :
        move === 'SPIN' ? 1.06 : i === 1 ? 0.82 : 0.20 + Math.sin(t * 19) * 0.11;
      shoulder.rotation.z = THREE.MathUtils.damp(shoulder.rotation.z, side * lift, 13, dt);
      shoulder.rotation.x = THREE.MathUtils.damp(shoulder.rotation.x, active ? -0.35 : -0.66, 12, dt);
      elbow.rotation.x = waving ? -0.71 + step * 0.43 : i === 0 ? -0.73 : -0.66;
      elbow.rotation.z = active ? side * 0.27 : -side * (i === 0 ? 0.64 : 0.17);
      hip.rotation.x = step * side * (move === 'SHUFFLE' ? 0.62 : active ? 0.28 : 0.13);
      knee.rotation.x = Math.max(0, -step * side) * (active ? 0.56 : 0.15);
    }
  });
  return <group name="Boardwalk guitarist" position={position}>
    <Shape geo={box} mat={frameEnamel} p={[0, 0.018, 0]} s={[3.63, 0.045, 2.26]} shadow />
    {[-1, 1].map((side) => <Shape key={side} geo={box} mat={paint.gold} p={[0, 0.045, side * 1.04]} s={[3.56, 0.019, 0.046]} />)}
    <group position={[-1.32, 0.035, -0.49]} rotation-y={0.14}>
      <Shape geo={box} mat={fedora} p={[0, 0.285, 0]} s={[0.82, 0.57, 0.37]} shadow />
      <Shape geo={box} mat={rosewood} p={[0, 0.27, 0.185]} s={[0.69, 0.42, 0.016]} />
      <Shape geo={textPlane} mat={tweed} p={[0, 0.275, 0.197]} s={[0.662, 0.389, 1]} />
      <Shape geo={box} mat={paint.gold} p={[0, 0.51, 0.186]} s={[0.7, 0.06, 0.037]} />
      <Bar a={[-0.19, 0.57, 0]} b={[0.19, 0.57, 0]} radius={0.023} mat={rosewood} />
    </group>
    <group position={[1.26, 0.045, 0.73]} rotation={[0.12, 0.3, -0.2]}>
      <Shape geo={rod} mat={tipGlow} p={[0, 0.071, 0]} s={[0.37, 0.075, 0.3]} />
      <Shape geo={rod} mat={fedora} p={[0, 0.15, 0]} s={[0.24, 0.14, 0.22]} />
      <Shape geo={rod} mat={paint.gold} p={[0, 0.224, 0]} s={[0.13, 0.015, 0.11]} />
    </group>
    <group ref={body}>
      <Shape geo={torso} mat={jacket} p={[0, 1.27, 0]} s={[1, 1, 0.66]} shadow />
      <Shape geo={box} mat={paint.cream} p={[0, 1.32, 0.154]} s={[0.12, 0.35, 0.034]} />
      <Shape geo={rod} mat={paint.skin} p={[0, 1.59, 0]} s={[0.082, 0.18, 0.08]} />
      <Shape mat={paint.skin} p={[0, 1.75, 0.027]} s={[0.169, 0.207, 0.15]} shadow />
      <Shape mat={paint.skin} p={[0, 1.737, 0.161]} s={[0.052, 0.071, 0.048]} />
      <Shape geo={box} mat={paint.dark} p={[0, 1.798, 0.151]} s={[0.261, 0.052, 0.035]} />
      <Shape geo={rod} mat={fedora} p={[0, 1.913, 0.027]} s={[0.253, 0.042, 0.209]} shadow />
      <Shape geo={rod} mat={rosewood} p={[0, 1.971, 0.012]} s={[0.168, 0.128, 0.151]} shadow />
      <Shape geo={rod} mat={paint.gold} p={[0, 1.934, 0.012]} s={[0.173, 0.026, 0.156]} />
      <Shape geo={box} mat={trousers} p={[0, 0.987, 0]} s={[0.36, 0.22, 0.225]} shadow />
      <group position={[0.094, 1.108, 0.27]} scale={0.43} rotation={[0.13, 0, 2.77]}>
        <Shape geo={guitarBody} mat={spruce} shadow />
        <Shape geo={rod} mat={paint.dark} p={[0.105, 0, 0.216]} s={[0.145, 0.031, 0.145]} r={[Math.PI / 2, 0, 0]} />
        <Shape geo={box} mat={rosewood} p={[-0.49, 0, 0.18]} s={[0.94, 0.127, 0.095]} />
        <Shape geo={box} mat={paint.dark} p={[-1.02, 0, 0.187]} s={[0.22, 0.24, 0.087]} />
        <Shape geo={box} mat={rosewood} p={[0.46, 0, 0.232]} s={[0.111, 0.27, 0.044]} />
        {[-0.042, -0.015, 0.015, 0.042].map((yy) => <Shape key={yy} geo={box} mat={paint.gold}
          p={[-0.3, yy, 0.254]} s={[1.49, 0.009, 0.007]} />)}
      </group>
      {sides.map((side, i) => <group key={side}>
        <group ref={(node) => { shoulders.current[i] = node; }} position={[side * 0.258, 1.48, 0]}>
          <Shape geo={upperLimb} mat={jacket} p={[0, -0.129, 0]} shadow />
          <group ref={(node) => { elbows.current[i] = node; }} position-y={-0.271}>
            <Shape geo={lowerLimb} mat={jacket} p={[0, -0.11, 0]} shadow />
            <Shape mat={paint.skin} p={[0, -0.262, 0.012]} s={[0.067, 0.078, 0.052]} />
          </group>
        </group>
        <group ref={(node) => { hips.current[i] = node; }} position={[side * 0.112, 0.965, 0]}>
          <Shape geo={upperLimb} mat={trousers} p={[0, -0.22, 0]} s={[1.09, 1.58, 1.1]} shadow />
          <group ref={(node) => { knees.current[i] = node; }} position-y={-0.45}>
            <Shape geo={lowerLimb} mat={trousers} p={[0, -0.2, 0]} s={[1.05, 1.5, 1.07]} shadow />
            <Shape geo={shoe} mat={rosewood} p={[0, -0.406, 0.06]} s={[0.119, 0.076, 0.19]} shadow />
          </group>
        </group>
      </group>)}
    </group>
    <MusicalNotes playingNote={isMirroring} />
  </group>;
}

const burstSizes = { spring: [4.4, 3], ball: [2.7, 1.75], jackpot: [11, 8], performer: [2.8, 2.65], relic: [3.5, 2.4] };
function Celebrations() {
  const fx = useRef<THREE.Group>(null), ring = useRef<THREE.Mesh>(null), flakes = useRef<THREE.InstancedMesh>(null);
  const seen = useRef(0);
  const { ringMat, flakeMat, dummy, color } = useMemo(() => ({
    ringMat: new THREE.MeshBasicMaterial({ color: goldColor, transparent: true, depthWrite: false }),
    flakeMat: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    dummy: new THREE.Object3D(), color: new THREE.Color(),
  }), []);
  useFrame(() => {
    if (!fx.current || !ring.current || !flakes.current) return;
    const { id, kind, x, y, z, until } = simState.coastal.burst;
    const mesh = flakes.current, remaining = until - coastalNow();
    fx.current.visible = id > 0 && remaining > 0;
    if (!fx.current.visible) return;
    if (seen.current !== id) {
      seen.current = id;
      fx.current.position.set(x, y, z);
      for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, color.set(kind === 'relic' ? [goldColor, '#eee1ac', '#ffe076'][i % 3] : rainbow[i % rainbow.length]));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    const [width, height] = burstSizes[kind];
    const life = THREE.MathUtils.clamp(1 - remaining / 1.45, 0, 1);
    const radius = width * (1 - (1 - life) ** 2);
    ring.current.scale.set(radius + 0.2, radius + 0.2, 0.45);
    ringMat.opacity = (1 - life) ** 2;
    flakeMat.opacity = Math.min(1, remaining * 2.5);
    for (let i = 0; i < mesh.count; i++) {
      const a = i * 2.39996 + life * 0.45, d = radius * (0.35 + i % 11 / 16);
      dummy.position.set(Math.cos(a) * d, 4 * height * life * (1 - life) * (0.59 + i % 7 / 14), Math.sin(a) * d);
      dummy.rotation.set(i + life * 8, i * 0.4 + life * 4, life * 6);
      const size = (0.065 + i % 4 * 0.032) * (1 - life * 0.65);
      dummy.scale.set(size, size * 0.48, size * 1.7);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <group name="Coastal celebrations" ref={fx} visible={false}>
    <mesh ref={ring} geometry={torus} material={ringMat} rotation={flat} />
    <instancedMesh ref={flakes} args={[jewel, flakeMat, 42]} frustumCulled={false} />
  </group>;
}

const Scene = memo(() => <>
  <GoldenDuck /><Trampolines />
  {POSTCARDS.map((card) => <Postcard key={card.id} card={card} />)}
  <BeachGames /><DolphinPod /><HydroRings /><StreetPerformer /><Celebrations />
</>);
export function QuirkyWorld() { return <Scene />; }
