import { UtilityCovers } from './UtilityCovers';
import { roadFinish } from '../game/roadFinish';
import { liveUniforms } from '../game/liveUniforms';
import { skiLamp } from '../game/marineLighting';
import { shelterStops } from '../game/sidewalk';
import { avenueGuide, ShelterBench, GroundShade } from './AvenueShelter';
import { hullSizes, JET_SKI } from '../game/marina';
import { createWake } from './WakeTrail';
import { avenueBlocks } from '../game/worldMath';
import { AvenueSignals, CrosswalkDisplays } from './StreetSignals';
import { nightLevel } from '../game/nightLighting';
import { weather } from '../game/coastalWeather';
import { CoastalWeather, wetPavement } from './CoastalWeather';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  skyVertexShader,
  skyFragmentShader,
  waterVertexShader,
  waterFragmentShader,
  terrainVertexShader,
  terrainFragmentShader,
} from './Shaders';
import {
  createLimestonePBR,
  createBarkPBR,
  createAsphaltRoadTexture,
  createAsphaltRoughnessTexture,
  createCrosswalkIntersectionPBR,
  createModernConcreteSteelPBR,
} from './Textures';
import { coastTile, streetStoneUV } from './CoastMaterials';
import { VegasLandmarks } from './Landmarks';
import {
  COAST_ROAD_HALF_WIDTH,
  AZUREA_RAMPS, COASTAL_ATOLLS, COASTAL_OVERLOOKS, SOLIS_JETTY,
  coastRoadRadius,
  coastRoadOffset,
  getTerrainHeight,
  LANDMARKS,
  MAIN_ISLAND_BOUNDS,
  NORTH_BAY_BRIDGE,
} from '../game/worldMath';
import { AZUREA_BOARDWALK, SOLIS_PATH } from '../game/worldActivities';
import { BotanicalTree } from './BotanicalFoliage';
import { cityPlots } from './City';
import { DamageableProp } from './WorldSections';
import { registerWorldSection } from '../game/worldDamage';
import { simState } from '../game/store';
import { lobbyStage, lobbyStageBounds } from './LobbyStage';
import { LOBBY_THEMES, resolveActiveThemeId, type LobbyThemeConfig } from '../game/lobbyThemes';

export { VegasLandmarks };

export interface AtmosphereTarget {
  theme: LobbyThemeConfig;
  zenith: THREE.Color;
  horizon: THREE.Color;
  fogColor: THREE.Color;
  sunColor: THREE.Color;
  dirColor: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  fillColor: THREE.Color;
  sunDir: THREE.Vector3;
  sunsetWarmth: number;
  moonVisibility: number;
  starIntensity: number;
  envIntensity: number;
}

const ROULETTE_COLORS = {
  redZenith: new THREE.Color('#9a3412'),
  redHorizon: new THREE.Color('#fdba74'),
  redSun: new THREE.Color('#fb923c'),
  redHemi: new THREE.Color('#fca57e'),
  blackZenith: new THREE.Color('#24698f'),
  blackHorizon: new THREE.Color('#aed1e1'),
  blackHemi: new THREE.Color('#93c5fd'),
  blackFill: new THREE.Color('#38bdf8'),
};

export function createAtmosphereTarget(): AtmosphereTarget {
  const theme = LOBBY_THEMES.SUNLIT_RIVIERA;
  return {
    theme: { ...theme, oceanShallow: [...theme.oceanShallow], oceanDeep: [...theme.oceanDeep], oceanFoam: [...theme.oceanFoam] },
    zenith: new THREE.Color(theme.skyZenith),
    horizon: new THREE.Color(theme.skyHorizon),
    fogColor: new THREE.Color(theme.fogColor),
    sunColor: new THREE.Color(theme.sunColor),
    dirColor: new THREE.Color(theme.dirColor),
    hemiSky: new THREE.Color(theme.hemiSky),
    hemiGround: new THREE.Color(theme.hemiGround),
    fillColor: new THREE.Color(theme.fillColor),
    sunDir: new THREE.Vector3(...theme.sunDir).normalize(),
    sunsetWarmth: theme.sunsetWarmth,
    moonVisibility: theme.moonVisibility,
    starIntensity: theme.starIntensity,
    envIntensity: 1.0,
  };
}

const stormPalette = {
  high: new THREE.Color('#283b55'), low: new THREE.Color('#8ea2ad'),
  fill: new THREE.Color('#bfd9ed'), sun: new THREE.Color('#d4e4fc'),
};
const mixColor = new THREE.Color();
const nextSun = new THREE.Vector3();
const oceanKeys = ['oceanShallow', 'oceanDeep', 'oceanFoam'] as const;
const intensityKeys = ['hemiIntensity', 'dirIntensity', 'fillIntensity', 'fogNear', 'fogFar', 'exposure'] as const;
const atmosphereColors = {
  zenith: 'skyZenith', horizon: 'skyHorizon', fogColor: 'fogColor', sunColor: 'sunColor',
  dirColor: 'dirColor', hemiSky: 'hemiSky', hemiGround: 'hemiGround', fillColor: 'fillColor',
} as const;
const colorKeys = Object.keys(atmosphereColors) as (keyof typeof atmosphereColors)[];
const indirect = { SUNLIT_RIVIERA: 0.9, SUNSET_BOARDWALK: 0.69, TACTICAL_OVERLOOK: 0.49, MIDNIGHT_HARBOR: 0.37 };

export function resolveAtmosphereTarget(out: AtmosphereTarget): AtmosphereTarget {
  const id = resolveActiveThemeId(simState.startMenuOpen, simState.lobbyTheme, simState.worldTimeTheme);
  const source = LOBBY_THEMES[id];
  const dest = LOBBY_THEMES[weather.nextTime];
  const t = weather.blend;
  const theme = out.theme;
  theme.id = id;
  theme.rimLightColor = source.rimLightColor;
  for (const key of colorKeys) {
    const sourceKey = atmosphereColors[key];
    out[key].set(source[sourceKey]);
    if (t) out[key].lerp(mixColor.set(dest[sourceKey]), t);
  }
  for (const key of intensityKeys) theme[key] = THREE.MathUtils.lerp(source[key], dest[key], t);
  for (const key of oceanKeys) {
    for (let c = 0; c < 3; c++) theme[key][c] = THREE.MathUtils.lerp(source[key][c], dest[key][c], t);
  }
  out.sunDir.set(...source.sunDir).normalize().lerp(nextSun.set(...dest.sunDir).normalize(), t).normalize();
  out.sunsetWarmth = THREE.MathUtils.lerp(source.sunsetWarmth, dest.sunsetWarmth, t);
  out.moonVisibility = THREE.MathUtils.lerp(source.moonVisibility, dest.moonVisibility, t);
  out.starIntensity = THREE.MathUtils.lerp(source.starIntensity, dest.starIntensity, t);
  out.envIntensity = THREE.MathUtils.lerp(indirect[id], indirect[dest.id], t);

  // Pull distant high-rises into the coastal haze and let the sun do more of
  // the modelling than the environment probe on warm afternoons.
  theme.fogNear *= .33;
  theme.fogFar *= .78;
  theme.dirIntensity *= 1.18;
  theme.fillIntensity *= .68;
  if (weather.rain > .001) {
    const rain = weather.rain;
    const exposure = 1 - .86 * out.moonVisibility + weather.flash * .45;
    out.zenith.lerp(mixColor.copy(stormPalette.high).multiplyScalar(exposure), rain);
    out.horizon.lerp(mixColor.copy(stormPalette.low).multiplyScalar(exposure), rain);
    out.fogColor.lerp(out.horizon, rain);
    out.hemiSky.lerp(stormPalette.fill, rain * .7);
    out.sunColor.lerp(stormPalette.sun, rain).multiplyScalar(1 - rain * .85);
    out.dirColor.lerp(stormPalette.sun, rain);
    theme.fogNear *= 1 - .9 * rain;
    theme.fogFar *= 1 - .78 * rain;
    theme.dirIntensity *= 1 - .88 * rain;
    theme.hemiIntensity *= 1 + .25 * rain + weather.flash * .46;
    out.sunsetWarmth *= 1 - rain * .85;
    out.starIntensity *= 1 - rain;
    out.envIntensity *= 1 - .34 * rain;
  }
  theme.sunsetWarmth = out.sunsetWarmth;
  theme.moonVisibility = out.moonVisibility;

  if (!simState.startMenuOpen) {
    if (simState.roulette === 'RED') {
      out.zenith.lerp(ROULETTE_COLORS.redZenith, 0.78);
      out.horizon.lerp(ROULETTE_COLORS.redHorizon, 0.72);
      out.fogColor.lerp(ROULETTE_COLORS.redHorizon, 0.72);
      out.sunColor.lerp(ROULETTE_COLORS.redSun, 0.55);
      out.dirColor.lerp(ROULETTE_COLORS.redSun, 0.48);
      out.hemiSky.lerp(ROULETTE_COLORS.redHemi, 0.48);
      out.sunsetWarmth = Math.max(out.sunsetWarmth, 0.75);
      out.moonVisibility *= 0.45;
    } else if (simState.roulette === 'BLACK') {
      out.zenith.lerp(ROULETTE_COLORS.blackZenith, 0.76);
      out.horizon.lerp(ROULETTE_COLORS.blackHorizon, 0.70);
      out.fogColor.lerp(ROULETTE_COLORS.blackHorizon, 0.70);
      out.hemiSky.lerp(ROULETTE_COLORS.blackHemi, 0.45);
      out.fillColor.lerp(ROULETTE_COLORS.blackFill, 0.50);
    }
  }
  return out;
}

const tmpSrgbColor = new THREE.Color();
function srgbTripleToLinearVec3(rgb: [number, number, number], out = new THREE.Vector3()): THREE.Vector3 {
  tmpSrgbColor.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
  return out.set(tmpSrgbColor.r, tmpSrgbColor.g, tmpSrgbColor.b);
}

function getModernConcreteSteelPBR(): { map: THREE.CanvasTexture; roughnessMap?: THREE.CanvasTexture } {
  return createModernConcreteSteelPBR();
}




function createStreetSignTexture(label: string, background='#1d4ed8'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66, 467);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const REPAIR_BAY_COORDS: [number, number][] = [
  [14, 48],
  [-14, -68],
  [68, 0],
  [-68, 80],
  [-178, 166],
];

// These compact textures are immutable and shared by the sky and ocean across
// menu transitions. The shaders can render a gradient while they stream in.
let environmentMaps: { day: THREE.Texture; sunset: THREE.Texture; ripple: THREE.Texture } | undefined;
function environmentUniforms() {
  if (!environmentMaps) {
    const loader = new THREE.TextureLoader();
    const panorama = (name: string) => {
      const texture = loader.load('/environment/' + name + '.webp');
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      return texture;
    };
    const ripple = loader.load('/environment/capillary.png');
    ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping;
    environmentMaps = { day: panorama('riviera'), sunset: panorama('boardwalk'), ripple };
  }
  return {
    uRiviera: { value: environmentMaps.day }, uBoardwalk: { value: environmentMaps.sunset },
    uRipples: { value: environmentMaps.ripple }, uFieldsReady: { value: 0 },
    uRain: { value: 0 }, uFlash: { value: 0 },
  };
}

function updateEnvironment(uniforms: ReturnType<typeof environmentUniforms>, dt: number) {
  uniforms.uRain.value = weather.rain;
  uniforms.uFlash.value = weather.flash;
  if (uniforms.uRiviera.value.image && uniforms.uBoardwalk.value.image) {
    uniforms.uFieldsReady.value = Math.min(1, uniforms.uFieldsReady.value + dt * 2.5);
  }
}

export function SkyDome() {
  const dome = useRef<THREE.Mesh>(null);
  const initialTheme = LOBBY_THEMES.SUNLIT_RIVIERA;
  const target = useMemo(createAtmosphereTarget, []);
  const uniforms = useMemo(
    () => ({
      ...environmentUniforms(),
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(initialTheme.skyZenith) },
      uHorizon: { value: new THREE.Color(initialTheme.skyHorizon) },
      uSunColor: { value: new THREE.Color(initialTheme.sunColor) },
      uSunDir: { value: new THREE.Vector3(...initialTheme.sunDir).normalize() },
      uMoonVis: { value: initialTheme.moonVisibility },
      uStarIntensity: { value: initialTheme.starIntensity },
      uSunsetWarmth: { value: initialTheme.sunsetWarmth },
    }),
    []
  );

  useFrame((state, dt) => {
    updateEnvironment(uniforms, dt);
    uniforms.uTime.value = state.clock.elapsedTime;
    resolveAtmosphereTarget(target);
    const damp = 1 - Math.exp(-6.0 * Math.min(dt, 0.1));
    dome.current?.position.copy(state.camera.position);
    uniforms.uZenith.value.lerp(target.zenith, damp);
    uniforms.uHorizon.value.lerp(target.horizon, damp);
    uniforms.uSunColor.value.lerp(target.sunColor, damp);
    uniforms.uSunDir.value.lerp(target.sunDir, damp).normalize();
    uniforms.uMoonVis.value = THREE.MathUtils.lerp(uniforms.uMoonVis.value, target.moonVisibility, damp);
    uniforms.uStarIntensity.value = THREE.MathUtils.lerp(uniforms.uStarIntensity.value, target.starIntensity, damp);
    uniforms.uSunsetWarmth.value = THREE.MathUtils.lerp(uniforms.uSunsetWarmth.value, target.sunsetWarmth, damp);
  });

  return (
    <mesh ref={dome} frustumCulled={false} renderOrder={990}>
      <sphereGeometry args={[2200, 32, 20]} />
      <shaderMaterial
        vertexShader={skyVertexShader}
        fragmentShader={skyFragmentShader}
        onUpdate={liveUniforms(uniforms)}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}

export function StylizedOcean() {
  const trail=useMemo(createWake,[]);
  useEffect(()=>()=>trail.texture.dispose(),[trail]);
  const meshRef = useRef<THREE.Mesh>(null);
  const initialTheme = LOBBY_THEMES.SUNLIT_RIVIERA;
  const target = useMemo(createAtmosphereTarget, []);
  const tmpShallow = useMemo(() => new THREE.Vector3(), []);
  const tmpDeep = useMemo(() => new THREE.Vector3(), []);
  const tmpFoam = useMemo(() => new THREE.Vector3(), []);
  const uniforms = useMemo(
    () => ({
      ...environmentUniforms(),
      uTime: { value: 0 },
      uShallow: { value: srgbTripleToLinearVec3(initialTheme.oceanShallow) },
      uDeep: { value: srgbTripleToLinearVec3(initialTheme.oceanDeep) },
      uFoam: { value: srgbTripleToLinearVec3(initialTheme.oceanFoam) },
      uSunDir: { value: new THREE.Vector3(...initialTheme.sunDir).normalize() },
      uSunColor: { value: new THREE.Color(initialTheme.sunColor) },
      uHorizonCol: { value: new THREE.Color(initialTheme.skyHorizon) },
      uSkyZenith: { value: new THREE.Color(initialTheme.skyZenith) },
      uMoonVis: { value: initialTheme.moonVisibility },
      uSunsetWarmth: { value: initialTheme.sunsetWarmth },
      uCameraPos: { value: new THREE.Vector3() },
      uFoamTrail:{value:trail.texture},
      uSandBed:{value:coastTile('ground')},
      uHull: { value: new THREE.Vector3() },
      uSkiLamp: skiLamp,
      uBoatWake: { value: new THREE.Vector4(0, 0, 0, 0) },
    }),
    []
  );

  const geometry = useMemo(() => {
    const mesh = new THREE.PlaneGeometry(2, 2, 180, 180);
    mesh.rotateX(-Math.PI / 2);
    const vertices = mesh.attributes.position;
    // Camera-relative grid with sub-metre spacing at the hull and a sparse
    // far field. Waves are evaluated in world coordinates, including in turns.
    const spread = (v: number) => v * 56 + v ** 5 * 720 + v ** 15 * 3100;
    for (let i = 0; i < vertices.count; i++) vertices.setXYZ(i, spread(vertices.getX(i)), 0, spread(vertices.getZ(i)));
    mesh.computeBoundingSphere();
    return mesh;
  }, []);

  useFrame((state, dt) => {
    updateEnvironment(uniforms, dt);
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uCameraPos.value.copy(state.camera.position);
    resolveAtmosphereTarget(target);
    const damp = 1 - Math.exp(-6.0 * Math.min(dt, 0.1));
    srgbTripleToLinearVec3(target.theme.oceanShallow, tmpShallow);
    srgbTripleToLinearVec3(target.theme.oceanDeep, tmpDeep);
    srgbTripleToLinearVec3(target.theme.oceanFoam, tmpFoam);
    uniforms.uShallow.value.lerp(tmpShallow, damp);
    uniforms.uDeep.value.lerp(tmpDeep, damp);
    uniforms.uFoam.value.lerp(tmpFoam, damp);
    uniforms.uSunDir.value.lerp(target.sunDir, damp).normalize();
    uniforms.uSunColor.value.lerp(target.sunColor, damp);
    uniforms.uHorizonCol.value.lerp(target.horizon, damp);
    uniforms.uSkyZenith.value.lerp(target.zenith, damp);
    uniforms.uMoonVis.value = THREE.MathUtils.lerp(uniforms.uMoonVis.value, target.moonVisibility, damp);
    uniforms.uSunsetWarmth.value = THREE.MathUtils.lerp(uniforms.uSunsetWarmth.value, target.sunsetWarmth, damp);
    if (meshRef.current) {
      meshRef.current.position.set(state.camera.position.x, simState.tideOffset, state.camera.position.z);
    }
  });

  // Read the final hull transform after all simulation callbacks, so even
  // a slow frame cannot leave a boat-length gap between the jet and its wash.
  function syncHull() {
    const { boatPos, boatYaw, activeBoatIdx } = simState;
    const [beam,length] = hullSizes[activeBoatIdx] ?? hullSizes[JET_SKI];
    const afloat = !simState.startMenuOpen && simState.mode === 'BOAT' &&
      !simState.boatOnRamp && simState.boatAirVelocity <= 0 && boatPos.y < simState.tideOffset + 1.1;
    const wakeSpd = afloat ? simState.boatSpeed : 0;
    trail.update(uniforms.uTime.value,boatPos.x,boatPos.z,boatYaw,wakeSpd,beam,length);
    uniforms.uHull.value.set(beam,length,afloat ? 1 : 0);
    uniforms.uBoatWake.value.set(boatPos.x,boatPos.z,boatYaw,wakeSpd);
  }

  return (
    <mesh ref={meshRef} geometry={geometry} onBeforeRender={syncHull}>
      <shaderMaterial
        vertexShader={waterVertexShader}
        fragmentShader={waterFragmentShader}
        side={THREE.DoubleSide}
        forceSinglePass
        onUpdate={liveUniforms(uniforms)}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function WorldRimLighting() {
  const rimRef = useRef<THREE.DirectionalLight>(null);
  const bounceRef = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(createAtmosphereTarget, []);
  const rimCol = useMemo(() => new THREE.Color('#bae6fd'), []);
  const bounceCol = useMemo(() => new THREE.Color('#fde68a'), []);

  useFrame((_, dt) => {
    resolveAtmosphereTarget(target);
    const damp = 1 - Math.exp(-5.0 * Math.min(dt, 0.1));
    const { theme } = target;
    if (rimRef.current) {
      // Counter-sun rim light sculpts architecture, palms, vehicles & silhouettes cleanly
      rimRef.current.position.set(-target.sunDir.x * 160, 68, -target.sunDir.z * 160);
      rimCol.set(theme.rimLightColor);
      rimRef.current.color.lerp(rimCol, damp);
      const targetIntensity =
        theme.id === 'SUNLIT_RIVIERA' ? 0.42
        : theme.id === 'SUNSET_BOARDWALK' ? 0.52
        : theme.id === 'TACTICAL_OVERLOOK' ? 0.34
        : 0.30;
      rimRef.current.intensity = THREE.MathUtils.lerp(rimRef.current.intensity, targetIntensity, damp);
    }
    if (bounceRef.current) {
      // Warm coastal sand/water upward fill reduces harsh black underside shadows
      bounceCol.set(theme.sunsetWarmth > 0.4 ? '#fdba74' : theme.moonVisibility > 0.45 ? '#38bdf8' : '#e0f2fe');
      bounceRef.current.color.lerp(bounceCol, damp);
      const targetBounce =
        theme.id === 'SUNLIT_RIVIERA' ? 0.24
        : theme.id === 'SUNSET_BOARDWALK' ? 0.26
        : 0.16;
      bounceRef.current.intensity = THREE.MathUtils.lerp(bounceRef.current.intensity, targetBounce, damp);
    }
  });

  return (
    <>
      <directionalLight ref={rimRef} position={[110, 68, 95]} intensity={0.42} color="#bae6fd" />
      <directionalLight ref={bounceRef} position={[45, -30, 80]} intensity={0.24} color="#e0f2fe" />
    </>
  );
}

export function IslandTerrain() {
  const initialTheme = LOBBY_THEMES.SUNLIT_RIVIERA;
  const target = useMemo(createAtmosphereTarget, []);
  const tmpSunLight = useMemo(() => new THREE.Color(), []);
  const tmpAmbient = useMemo(() => new THREE.Color(), []);
  const uniforms = useMemo(
    () => ({
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uGroundDetail: { value: coastTile('ground') },
      uSunDir: { value: new THREE.Vector3(...initialTheme.sunDir).normalize() },
      uHorizonCol: { value: new THREE.Color(initialTheme.skyHorizon) },
      uSunLightCol: { value: new THREE.Color(initialTheme.dirColor).multiplyScalar(initialTheme.dirIntensity * 0.50) },
      uAmbientCol: { value: new THREE.Color(initialTheme.hemiSky).multiplyScalar(initialTheme.hemiIntensity * 0.56) },
      uSunColor: { value: new THREE.Color(initialTheme.sunColor) },
      uSunsetWarmth: { value: initialTheme.sunsetWarmth },
      uMoonVis: { value: initialTheme.moonVisibility },
      uCameraPos: { value: new THREE.Vector3() },
      uActorPos: { value: new THREE.Vector3() },
      uTime: { value: 0 },
    }),
    []
  );

  useEffect(() => () => uniforms.uGroundDetail.value.dispose(), [uniforms]);

  const geometries = useMemo(() => {
    const across = 640;
    const along = 688;
    const width = MAIN_ISLAND_BOUNDS.recommendedTerrainWidth;
    const depth = MAIN_ISLAND_BOUNDS.recommendedTerrainDepth;
    const z0 = MAIN_ISLAND_BOUNDS.recommendedTerrainCenterZ - depth / 2;
    const dx = width / across;
    const dz = depth / along;
    const spans = Object.values(COASTAL_ATOLLS).map(({ x, z, radius }) => {
      const margin = radius * 1.49;
      return {
        col0: Math.floor((x - margin + width / 2) / dx), col1: Math.ceil((x + margin + width / 2) / dx),
        row0: Math.floor((z - margin - z0) / dz), row1: Math.ceil((z + margin - z0) / dz),
      };
    });
    const makeTerrain = (w: number, d: number, sx: number, sz: number, x: number, z: number) => {
      const geo = new THREE.PlaneGeometry(w, d, sx, sz).rotateX(-Math.PI / 2).translate(x, 0, z);
      const pos = geo.attributes.position;
      const normals = geo.attributes.normal;
      const eps = 0.74;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const pz = pos.getZ(i);
        pos.setY(i, getTerrainHeight(px, pz));
        const nx = (getTerrainHeight(px - eps, pz) - getTerrainHeight(px + eps, pz)) / (2 * eps);
        const nz = (getTerrainHeight(px, pz - eps) - getTerrainHeight(px, pz + eps)) / (2 * eps);
        const len = Math.hypot(nx, 1, nz);
        normals.setXYZ(i, nx / len, 1 / len, nz / len);
      }
      return geo;
    };
    const main = makeTerrain(width, depth, across, along, 0, z0 + depth / 2);
    const source = main.index!.array;
    // Share vertices and border normals. Each tile has its own index buffer
    // and bounds so Three can skip the landscape behind the camera.
    const tiles: THREE.BufferGeometry[] = [];
    const point = new THREE.Vector3();
    for (let y = 0; y < along; y += 86) for (let x = 0; x < across; x += 80) {
      const indices: number[] = [];
      const bounds = new THREE.Box3();
      for (let row = y; row < Math.min(y+86,along); row++) {
        for (let col = x; col < Math.min(x+80,across); col++) {
          if (spans.some(p => col >= p.col0 && col < p.col1 && row >= p.row0 && row < p.row1)) continue;
          const offset = (row * across + col) * 6;
          for (let i = 0; i < 6; i++) {
            const index = source[offset+i];
            indices.push(index);
            bounds.expandByPoint(point.fromBufferAttribute(main.attributes.position,index));
          }
        }
      }
      if (!indices.length) continue;
      const tile = new THREE.BufferGeometry();
      tile.attributes = main.attributes;
      tile.setIndex(indices);
      tile.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
      tiles.push(tile);
    }
    return [...tiles, ...spans.map(({ col0, col1, row0, row1 }) =>
      makeTerrain((col1 - col0) * dx, (row1 - row0) * dz, (col1 - col0) * 3, (row1 - row0) * 3,
        (col0 + col1) * dx / 2 - width / 2, z0 + (row0 + row1) * dz / 2))];
  }, []);
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: terrainVertexShader, fragmentShader: terrainFragmentShader, uniforms, lights: true,
  }), [uniforms]);

  useFrame((state, dt) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uCameraPos.value.copy(state.camera.position);
    const activeActor =
      simState.mode === 'CAR'
        ? simState.carPos
        : simState.mode === 'BOAT'
        ? simState.boatPos
        : simState.mode === 'PLANE'
        ? simState.planePos
        : simState.playerPos;
    uniforms.uActorPos.value.copy(activeActor);
    resolveAtmosphereTarget(target);
    const damp = 1 - Math.exp(-6.0 * Math.min(dt, 0.1));
    tmpSunLight.copy(target.dirColor).multiplyScalar(target.theme.dirIntensity * 0.50);
    tmpAmbient.copy(target.hemiSky).multiplyScalar(target.theme.hemiIntensity * 0.56);
    uniforms.uSunDir.value.lerp(target.sunDir, damp).normalize();
    uniforms.uHorizonCol.value.lerp(target.horizon, damp);
    uniforms.uSunLightCol.value.lerp(tmpSunLight, damp);
    uniforms.uAmbientCol.value.lerp(tmpAmbient, damp);
    uniforms.uSunColor.value.lerp(target.sunColor, damp);
    uniforms.uSunsetWarmth.value = THREE.MathUtils.lerp(uniforms.uSunsetWarmth.value, target.sunsetWarmth, damp);
    uniforms.uMoonVis.value = THREE.MathUtils.lerp(uniforms.uMoonVis.value, target.moonVisibility, damp);
  });

  return (
    <>
      <WorldRimLighting />
      <CoastalWeather />
      {geometries.map((geometry) => <mesh key={geometry.uuid} geometry={geometry} material={material} receiveShadow />)}
      <InstancedGrassMeadows parentUniforms={uniforms} />
    </>
  );
}

const grassVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCameraPos;
  uniform vec3 uActorPos;
  varying float vBladeH;
  varying float vWind;
  varying float vFlatten;
  varying vec3 vWorldPos;

  void main() {
    vBladeH = uv.y;
    vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float dist = distance(worldBase.xyz, uCameraPos);
    float lodScale = 1.0 - smoothstep(88.0, 140.0, dist);
    if (lodScale < 0.01) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    vec3 localPos = position * lodScale;

    float gustPhase = dot(worldBase.xz, vec2(0.18, 0.13)) - uTime * 2.55;
    float gust = sin(gustPhase) + 0.45 * cos(gustPhase * 2.1 + worldBase.x * 0.4);
    vWind = gust * 0.5 + 0.5;
    float bend = pow(vBladeH, 1.65) * 0.28 * lodScale;
    localPos.x += gust * bend;
    localPos.z += cos(gustPhase * 1.3) * bend * 0.7;

    vec4 wp = instanceMatrix * vec4(localPos, 1.0);

    // Physical grass wake displacement around player & vehicle chassis
    vec2 toBlade = wp.xz - uActorPos.xz;
    float actorDist = length(toBlade);
    float wakeRadius = 2.85;
    float push = (1.0 - smoothstep(0.25, wakeRadius, actorDist)) * pow(vBladeH, 1.35) * lodScale;
    vFlatten = push;
    if (push > 0.001) {
      vec2 pushDir = toBlade / max(actorDist, 0.001);
      wp.xz += pushDir * push * 0.54;
      wp.y -= push * 0.26;
    }

    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const grassFragmentShader = /* glsl */ `
  uniform vec3 uSunLightCol;
  uniform vec3 uAmbientCol;
  uniform vec3 uHorizonCol;
  uniform vec3 uCameraPos;
  uniform float uSeaOats;
  varying float vBladeH;
  varying float vWind;
  varying float vFlatten;
  varying vec3 vWorldPos;

  void main() {
    float flowerHash = fract(sin(dot(floor(vWorldPos.xz * 2.2), vec2(127.1, 311.7))) * 43758.5453);
    float patchN = sin(vWorldPos.x * 0.055) * cos(vWorldPos.z * 0.055) * 0.5 + 0.5;
    vec3 rootCol = vec3(0.05, 0.14, 0.04);
    vec3 midCol = mix(vec3(0.11, 0.28, 0.08), vec3(0.15, 0.34, 0.10), patchN);
    vec3 tipBase = mix(vec3(0.24, 0.44, 0.13), vec3(0.36, 0.54, 0.17), clamp(vWind * 0.75 + vFlatten * 0.25, 0.0, 1.0));
    if (flowerHash > 0.982 && vBladeH > 0.78) {
      vec3 bloomCol = flowerHash > 0.992 ? vec3(0.92, 0.56, 0.68) : vec3(0.92, 0.80, 0.34);
      tipBase = mix(tipBase, bloomCol, smoothstep(0.78, 0.96, vBladeH) * 0.72);
    }
    tipBase = mix(tipBase, vec3(0.73, 0.49, 0.19), uSeaOats * smoothstep(0.63, 0.88, vBladeH));
    vec3 albedo = mix(rootCol, midCol, smoothstep(0.0, 0.52, vBladeH));
    albedo = mix(albedo, tipBase, smoothstep(0.42, 1.0, vBladeH));

    // Ambient occlusion near soil root + chlorophyll translucency & cloud dapple
    float ao = mix(0.48, 1.12, vBladeH);
    vec3 viewDir = normalize(uCameraPos - vWorldPos);
    float grazing = pow(1.0 - abs(viewDir.y), 2.2) * vBladeH;
    vec3 light = uAmbientCol * 0.9 + uSunLightCol * (0.64 + 0.52 * vBladeH + grazing * 0.32);
    vec3 col = albedo * light * ao;

    float camDist = distance(vWorldPos, uCameraPos);
    float haze = smoothstep(82.0, 130.0, camDist);
    col = mix(col, uHorizonCol, haze * 0.65);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function InstancedGrassMeadows({ parentUniforms }: { parentUniforms: Record<string, THREE.IUniform> }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const oatRef = useRef<THREE.InstancedMesh>(null);
  const { bladeGeo, matrices, oatsGeo, oats } = useMemo(() => {
    // 7 intersecting tapered curved blades per clump (35 vertices total) for lush meadow density
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const bladeCount = 7;
    for (let b = 0; b < bladeCount; b++) {
      const angle = (b * Math.PI) / bladeCount + (b % 2 === 0 ? 0.19 : -0.17);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const offX = (b - 3) * 0.06;
      const offZ = ((b * 3) % 5 - 2) * 0.055;
      const wBase = 0.11;
      const wMid = 0.068;
      const hMid = 0.23 + (b % 3) * 0.05;
      const hTop = 0.44 + (b % 4) * 0.10;
      const lean = (b - 3) * 0.085;
      const baseIdx = b * 5;

      // 0: bottom-left, 1: bottom-right, 2: mid-left, 3: mid-right, 4: tip
      positions.push(
        offX - wBase * cos, 0, offZ - wBase * sin,
        offX + wBase * cos, 0, offZ + wBase * sin,
        offX - wMid * cos + lean * 0.4, hMid, offZ - wMid * sin + lean * 0.4,
        offX + wMid * cos + lean * 0.4, hMid, offZ + wMid * sin + lean * 0.4,
        offX + lean, hTop, offZ + lean
      );
      uvs.push(
        0, 0,
        1, 0,
        0, 0.5,
        1, 0.5,
        0.5, 1.0
      );
      indices.push(
        baseIdx + 0, baseIdx + 1, baseIdx + 2,
        baseIdx + 1, baseIdx + 3, baseIdx + 2,
        baseIdx + 2, baseIdx + 3, baseIdx + 4
      );
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // Deterministic placement of 26,000 lush grass clumps across the expanded main island & Island II
    const dummy = new THREE.Object3D();
    const mats: THREE.Matrix4[] = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Precompute Coastal Overlook world footprints so instanced grass never clips through overlook decks
    const overlookBoxes = COASTAL_OVERLOOKS.map((ov) => {
      const r = coastRoadRadius(ov.angle) + ov.offset;
      return {
        x: Math.sin(ov.angle) * r,
        z: Math.cos(ov.angle) * r,
        radius: Math.max(ov.width, ov.depth) * 0.75 + 5.5,
      };
    });

    const lobbyCos = Math.cos(lobbyStage.yaw);
    const lobbySin = Math.sin(lobbyStage.yaw);
    const lobbyMargin = 4;

    for (let i = 0; i < 88000 && mats.length < 22000; i++) {
      const r = 26 + rand() * 320;
      const theta = rand() * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;

      const dx = x - lobbyStage.x;
      const dz = z - lobbyStage.z;
      const lobbyX = dx * lobbyCos - dz * lobbySin;
      const lobbyZ = dx * lobbySin + dz * lobbyCos;
      if (Math.abs(lobbyX) < lobbyStageBounds.halfWidth + lobbyMargin &&
          lobbyZ > lobbyStageBounds.rear - lobbyMargin && lobbyZ < lobbyStageBounds.front + lobbyMargin) continue;

      // Keep clear of roads, sidewalks, parking bays, transit stops, runway, canal, coastal promenade & overlooks
      if (Math.abs(x) < 32.5) continue;
      if (Math.abs(z) < 21.5 || Math.abs(z + 120) < 21.5 || Math.abs(z - 80) < 21.5) continue;
      if (x > -215 && x < -40 && z > 125 && z < 185) continue;
      if (x > 66 && Math.abs(z + 95) < 28) continue;

      const cOff = coastRoadOffset(x, z);
      // Exclude entire coastal ring road + seaward travertine promenade band (-15.5m to +21.5m)
      if (cOff > -(COAST_ROAD_HALF_WIDTH + 6.7) && cOff < COAST_ROAD_HALF_WIDTH + 12.7) continue;

      // Keep clear of coastal headland overlook decks
      let nearOverlook = false;
      for (let oIdx = 0; oIdx < overlookBoxes.length; oIdx++) {
        const ov = overlookBoxes[oIdx];
        if (Math.hypot(x - ov.x, z - ov.z) < ov.radius) {
          nearOverlook = true;
          break;
        }
      }
      if (nearOverlook) continue;

      // Keep clear of Central Park Fountain Plaza & major landmark plazas
      if (Math.hypot(x + 52, z - 42) < 22) continue;
      let nearLandmark = false;
      for (let lIdx = 0; lIdx < LANDMARKS.length; lIdx++) {
        const lm = LANDMARKS[lIdx];
        if (Math.hypot(x - lm.position[0], z - lm.position[2]) < 24) {
          nearLandmark = true;
          break;
        }
      }
      if (nearLandmark) continue;

      // Avoid city building plots + generous sidewalk apron
      let insidePlot = false;
      for (let pIdx = 0; pIdx < cityPlots.length; pIdx++) {
        const plot = cityPlots[pIdx];
        if (Math.abs(x - plot.x) < plot.w * 0.56 + 6.5 && Math.abs(z - plot.z) < plot.d * 0.56 + 6.5) {
          insidePlot = true;
          break;
        }
      }
      if (insidePlot) continue;

      const y = getTerrainHeight(x, z);
      if (y < 2.25 || y > 8.6) continue;

      dummy.position.set(x, y - 0.03, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      const s = 0.85 + rand() * 0.78;
      dummy.scale.set(s, s * (0.85 + rand() * 0.55), s);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
    }

    // Populate 4,000 lush coastal grass clumps across Island II (strictly clear of promenade boulevard, pergolas & Wonder Pier arch)
    for (let i = 0; i < 14000 && mats.length < 26000; i++) {
      const x = (rand() - 0.5) * 190;
      const z = -388 - rand() * 114; // z in [-502, -388] -> completely clear of Wonder Pier entrance arch & apron at z <= -505!
      if (z < -411 && ((x > -82 && x < -39) || (x > 39 && x < 73))) continue;
      if (Math.abs(x) < 19.5) continue; // Clear of Island II boulevard, curbs, and arrival promenade pergolas
      const y = getTerrainHeight(x, z);
      if (y < 2.0 || y > 7.6) continue;

      dummy.position.set(x, y - 0.03, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      const s = 0.88 + rand() * 0.75;
      dummy.scale.set(s, s * (0.9 + rand() * 0.55), s);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
    }

    const oats: THREE.Matrix4[] = [];
    const path = SOLIS_PATH.slice(1).map(([x, z], i) => {
      const [x0, z0] = SOLIS_PATH[i];
      const dx = x - x0, dz = z - z0;
      return { x0, z0, dx, dz, length2: dx * dx + dz * dz };
    });
    for (const atoll of Object.values(COASTAL_ATOLLS)) {
      for (let i = 0; i < 4400; i++) {
        const angle = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * atoll.radius * 0.94;
        const x = atoll.x + Math.sin(angle) * r;
        const z = atoll.z + Math.cos(angle) * r;
        const y = getTerrainHeight(x, z);
        if (y <= 2.2) continue;
        if (atoll === COASTAL_ATOLLS.solis) {
          if (Math.hypot(x - 430, z - 340) < 6 || Math.hypot(x - 451, z - 322) < 6 ||
              Math.hypot(x - 466, z - 369) < 5 || (x > SOLIS_JETTY.x - 2 && Math.abs(z - SOLIS_JETTY.z) < 4)) continue;
          if (path.some(({ x0, z0, dx, dz, length2 }) => {
            const t = THREE.MathUtils.clamp(((x - x0) * dx + (z - z0) * dz) / length2, 0, 1);
            return Math.hypot(x - x0 - dx * t, z - z0 - dz * t) < 1.85;
          })) continue;
        } else if (AZUREA_RAMPS.some((ramp) => Math.abs(x - ramp.x) < ramp.width * 0.5 + 2 && z < ramp.z + ramp.length + 8)
          || (Math.abs(x - AZUREA_BOARDWALK.x) < 5 && Math.abs(z - AZUREA_BOARDWALK.z) < 8)) continue;
        const clump = Math.sin(x * 0.45 + Math.sin(z * 0.28)) * Math.cos(z * 0.34 - x * 0.22);
        if (clump < -0.3 && rand() < 0.76) continue;
        dummy.position.set(x, y - 0.05, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        const size = 0.53 + rand() * 0.6;
        dummy.scale.set(size, size * (0.63 + rand() * 0.57), size);
        dummy.updateMatrix();
        (clump > 0.53 && i % 4 === 0 ? oats : mats).push(dummy.matrix.clone());
      }
    }
    const oatVertices: number[] = [];
    const oatUVs: number[] = [];
    for (let axis = 0; axis < 2; axis++) for (let stalk = -1; stalk <= 1; stalk++) {
      const x = stalk * 0.15;
      const h = 1.18 + stalk * 0.17;
      const strip = (low: number, high: number, width: number, tip: number) => {
        for (const [s, y, o] of [[-width, low, 0], [width, low, 1], [-tip, high, 0], [-tip, high, 0], [width, low, 1], [tip, high, 1]]) {
          const offset = x + s + stalk * y * 0.15;
          oatVertices.push(axis ? offset * 0.51 : offset, y, axis ? offset : 0.06 * Math.sin(y * 3));
          oatUVs.push(o, y / h);
        }
      };
      strip(0, h * 0.73, 0.014, 0.012);
      strip(h * 0.71, h * 0.89, 0.03, 0.078);
      strip(h * 0.89, h, 0.078, 0.012);
    }
    const oatsGeo = new THREE.BufferGeometry();
    oatsGeo.setAttribute('position', new THREE.Float32BufferAttribute(oatVertices, 3));
    oatsGeo.setAttribute('uv', new THREE.Float32BufferAttribute(oatUVs, 2));
    return { bladeGeo: geo, matrices: mats, oatsGeo, oats };
  }, []);

  // The vertex shader fades blades to zero at 140m. Compact nearby cells
  // into the original two buffers, with enough margin for motion between updates.
  const meadows = useMemo(() => [matrices, oats].map(transforms => {
    const cells = new Map<string, {x:number; z:number; items:THREE.Matrix4[]}>();
    for (const matrix of transforms) {
      const x = 32 * Math.floor(matrix.elements[12] / 32) + 16;
      const z = 32 * Math.floor(matrix.elements[14] / 32) + 16;
      const key = x + ',' + z;
      if (!cells.has(key)) cells.set(key, {x, z, items:[]});
      cells.get(key)!.items.push(matrix);
    }
    return {cells: Array.from(cells.values()), last: new THREE.Vector3(Infinity,0,0)};
  }), [matrices, oats]);

  useFrame(({camera}) => {
    const eye = camera.position;
    for (let i = 0; i < meadows.length; i++) {
      const mesh = i ? oatRef.current : meshRef.current;
      const {cells,last} = meadows[i];
      if (!mesh || last.distanceToSquared(eye) < 25) continue;
      last.copy(eye);
      let count = 0;
      for (const cell of cells) {
        if ((eye.x-cell.x)**2 + (eye.z-cell.z)**2 > 168**2) continue;
        for (const item of cell.items) mesh.setMatrixAt(count++,item);
      }
      mesh.count = count;
      mesh.instanceMatrix.clearUpdateRanges();
      if (count) {
        mesh.instanceMatrix.addUpdateRange(0,count*16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const grassUniforms = useMemo(() => ({ ...parentUniforms, uSeaOats: { value: 0 } }), [parentUniforms]);
  const oatUniforms = useMemo(() => ({ ...parentUniforms, uSeaOats: { value: 1 } }), [parentUniforms]);
  return <>
    <instancedMesh ref={meshRef} args={[bladeGeo, undefined, matrices.length]} frustumCulled={false}>
      <shaderMaterial vertexShader={grassVertexShader} fragmentShader={grassFragmentShader}
        onUpdate={liveUniforms(grassUniforms)} side={THREE.DoubleSide} />
    </instancedMesh>
    <instancedMesh ref={oatRef} args={[oatsGeo, undefined, oats.length]} frustumCulled={false}>
      <shaderMaterial vertexShader={grassVertexShader} fragmentShader={grassFragmentShader}
        onUpdate={liveUniforms(oatUniforms)} side={THREE.DoubleSide} />
    </instancedMesh>
  </>;
}

export function LuxuryCruiseShip({
  position,
  rotationY = 0,
  scale = 1,
  name = 'MS AZUREA ODYSSEY',
  cruising = false,
  phaseOffset = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  name?: string;
  cruising?: boolean;
  phaseOffset?: number;
}) {
  const shipRef = useRef<THREE.Group>(null);
  const radarRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime + phaseOffset;
    if (shipRef.current) {
      const heave = (simState.tideOffset ?? 0) + Math.sin(t * 1.15) * 0.24;
      const roll = Math.sin(t * 0.85) * 0.018;
      const pitch = Math.cos(t * 0.72) * 0.009;
      if (cruising) {
        const driftZ = Math.sin(t * 0.12) * 18;
        const driftX = Math.cos(t * 0.12) * 4.5;
        const headingYaw = rotationY + Math.cos(t * 0.12) * 0.08;
        shipRef.current.position.set(position[0] + driftX, position[1] + heave, position[2] + driftZ);
        shipRef.current.rotation.set(pitch, headingYaw, roll);
      } else {
        shipRef.current.position.set(position[0], position[1] + heave, position[2]);
        shipRef.current.rotation.set(pitch, rotationY, roll);
      }
    }
    if (radarRef.current) {
      radarRef.current.rotation.y = t * 2.8;
    }
  });

  const deckHeights = [3.6, 5.2, 6.8, 8.4, 10.0, 11.6];

  return (
    <group ref={shipRef} position={position} rotation={[0, rotationY, 0]} scale={scale} name={name}>
      {/* Ocean Foam Wake Halo around the 68m Mega-Hull */}
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[7.2, 10.5, 48]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Crimson Waterline Boot-Topping Stripe (#dc2626) */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[13.2, 0.75, 58]} />
        <meshStandardMaterial color="#dc2626" roughness={0.38} metalness={0.22} />
      </mesh>
      {/* Flared Sub-Waterline Bulbous Bow */}
      <mesh position={[0, 0.35, 32.5]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[2.1, 3.2, 8.5, 16]} />
        <meshStandardMaterial color="#dc2626" roughness={0.35} metalness={0.25} />
      </mesh>

      {/* Sculpted Dark-Navy Lower Hull (#0f172a, length ~68m, beam ~13m) */}
      <mesh position={[0, 1.85, -1.5]} castShadow receiveShadow>
        <boxGeometry args={[13.0, 2.5, 55]} />
        <meshStandardMaterial color="#0f172a" roughness={0.28} metalness={0.48} />
      </mesh>
      {/* Tapered Forward Bow Hull Wedge */}
      <mesh position={[0, 1.95, 29.5]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <coneGeometry args={[6.6, 11.5, 4]} />
        <meshStandardMaterial color="#0f172a" roughness={0.28} metalness={0.48} />
      </mesh>
      {/* Rounded Cruiser Transom Stern */}
      <mesh position={[0, 1.9, -29.0]} castShadow receiveShadow>
        <cylinderGeometry args={[6.4, 5.8, 2.5, 18]} />
        <meshStandardMaterial color="#0f172a" roughness={0.28} metalness={0.48} />
      </mesh>
      {/* Gold Hull Pinstripe Shear Line */}
      <mesh position={[0, 2.95, 0]}>
        <boxGeometry args={[13.25, 0.16, 56.5]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.65} metalness={0.85} roughness={0.2} />
      </mesh>

      {/* 6 Stepped White Alabaster Superstructure Promenade Decks (#f8fafc) */}
      {deckHeights.map((dy, idx) => {
        const deckLen = 52 - idx * 3.1;
        const deckBeam = 12.4 - idx * 0.28;
        const zOffset = -1.5 - idx * 0.7;
        return (
          <group key={idx} position={[0, dy, zOffset]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[deckBeam, 1.38, deckLen]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.25} metalness={0.15} />
            </mesh>
            <mesh position={[0, 0.08, 0]}>
              <boxGeometry args={[deckBeam + 0.18, 0.62, deckLen - 1.2]} />
              <meshStandardMaterial
                color="#0284c7"
                emissive="#38bdf8"
                emissiveIntensity={0.65}
                roughness={0.12}
                metalness={0.65}
              />
            </mesh>
            <mesh position={[0, -0.34, 0]}>
              <boxGeometry args={[deckBeam + 0.22, 0.14, deckLen - 2.0]} />
              <meshStandardMaterial
                color="#fef08a"
                emissive="#fef08a"
                emissiveIntensity={1.35}
                roughness={0.2}
              />
            </mesh>
          </group>
        );
      })}

      {/* 6 Orange Davit Lifeboats (#f97316) Hung Along Port and Starboard Flanks (3 per side) */}
      {[-1, 1].map((side) =>
        [-14, -2, 10].map((lz, lIdx) => (
          <group key={`lifeboat-${side}-${lIdx}`} position={[side * 6.65, 5.3, lz]}>
            <mesh castShadow>
              <boxGeometry args={[1.25, 0.85, 4.4]} />
              <meshStandardMaterial color="#f97316" roughness={0.3} metalness={0.2} />
            </mesh>
            <mesh position={[0, 0.48, 0]}>
              <boxGeometry args={[1.05, 0.25, 3.6]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.35} />
            </mesh>
          </group>
        ))
      )}

      {/* Cantilevered Panoramic Glass Navigation Bridge Wing (#0ea5e9) near the Bow */}
      <group position={[0, 12.1, 15.5]}>
        <mesh castShadow>
          <boxGeometry args={[16.2, 1.15, 3.8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.22} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.08, 0.35]}>
          <boxGeometry args={[15.8, 0.65, 3.4]} />
          <meshStandardMaterial
            color="#0ea5e9"
            emissive="#38bdf8"
            emissiveIntensity={0.85}
            roughness={0.1}
            metalness={0.75}
          />
        </mesh>
        <mesh position={[0, 1.4, 0]}>
          <sphereGeometry args={[0.95, 16, 16]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.2} metalness={0.3} />
        </mesh>
        <mesh position={[0, 2.8, -0.5]}>
          <cylinderGeometry args={[0.16, 0.28, 3.4, 8]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
        </mesh>
        <group ref={radarRef} position={[0, 4.4, -0.5]}>
          <mesh>
            <boxGeometry args={[3.4, 0.22, 0.42]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.1} />
          </mesh>
        </group>
      </group>

      {/* Deck 7 Rooftop Lido Sun Deck with Two Glowing Turquoise Swimming Pools, Cabanas & Waterslide Arch */}
      <group position={[0, 12.55, -3.5]}>
        <mesh receiveShadow>
          <boxGeometry args={[10.4, 0.28, 34.0]} />
          <meshStandardMaterial color="#fde68a" roughness={0.62} metalness={0.08} />
        </mesh>
        {[-6.5, 5.5].map((pz, pIdx) => (
          <group key={`pool-${pIdx}`} position={[0, 0.16, pz]}>
            <mesh>
              <boxGeometry args={[5.4, 0.14, 7.6]} />
              <meshStandardMaterial
                color="#06b6d4"
                emissive="#22d3ee"
                emissiveIntensity={1.15}
                roughness={0.08}
                metalness={0.3}
              />
            </mesh>
            <mesh position={[0, -0.03, 0]}>
              <boxGeometry args={[6.1, 0.1, 8.3]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.3} />
            </mesh>
          </group>
        ))}
        {[-4.0, 4.0].map((cx) =>
          [-12, -6.5, -1, 5.5, 11].map((cz, cIdx) => (
            <mesh key={`cabana-${cx}-${cIdx}`} position={[cx, 0.55, cz]} castShadow>
              <boxGeometry args={[1.35, 0.75, 1.85]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.35} />
            </mesh>
          ))
        )}
        <mesh position={[0, 2.2, -13.5]} rotation={[0.25, 0, 0]}>
          <torusGeometry args={[3.2, 0.42, 10, 24, Math.PI]} />
          <meshStandardMaterial color="#f97316" emissive="#fb923c" emissiveIntensity={0.45} roughness={0.22} />
        </mesh>
      </group>

      {/* Twin Raked Royal-Blue & Gold Cruise Funnels (#1d4ed8 with #fbbf24 gold bands) */}
      {[-3.2, -11.8].map((fz, fIdx) => (
        <group key={`funnel-${fIdx}`} position={[0, 14.8, fz]} rotation={[-0.24, 0, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[1.35, 1.85, 5.2, 16]} />
            <meshStandardMaterial color="#1d4ed8" roughness={0.25} metalness={0.45} />
          </mesh>
          <mesh position={[0, 1.1, 0]}>
            <cylinderGeometry args={[1.48, 1.56, 0.68, 16]} />
            <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.75} metalness={0.88} roughness={0.18} />
          </mesh>
          <mesh position={[0, 2.55, -0.35]}>
            <boxGeometry args={[3.8, 0.35, 2.4]} />
            <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.25} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function VegasStripDetails() {
  const fountainRef = useRef<THREE.Group>(null);
  const arcJetsRef = useRef<THREE.Group>(null);
  const mistRef = useRef<THREE.Mesh>(null);
  const checkpointGateRef = useRef<THREE.Group>(null);
  const chevronRef = useRef<THREE.Group>(null);
  const stormWallRef = useRef<THREE.Mesh>(null);
  const stormRingRef = useRef<THREE.Mesh>(null);
  const lootCratesGroupRef = useRef<THREE.Group>(null);
  const marinaGroupRef = useRef<THREE.Group>(null);
  const repairBaysRef = useRef<THREE.Group>(null);

  const [streetLightModel, setStreetLightModel] = useState<THREE.Group | null>(null);
  const [palmModel, setPalmModel] = useState<THREE.Group | null>(null);
  const [chileanPalmModel, setChileanPalmModel] = useState<THREE.Group | null>(null);
  const [lootCrateModel, setLootCrateModel] = useState<THREE.Group | null>(null);
  const [ammoCrateModel, setAmmoCrateModel] = useState<THREE.Group | null>(null);
  const [sloopYachtModel, setSloopYachtModel] = useState<THREE.Group | null>(null);
  const [galleonShipModel, setGalleonShipModel] = useState<THREE.Group | null>(null);
  const [caiqueBoatModel, setCaiqueBoatModel] = useState<THREE.Group | null>(null);

  useEffect(() => {
    const loader = new GLTFLoader();
    const sharedEnvMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.1,
    });
    const sharedCrateMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.35,
      metalness: 0.45,
    });
    loader.load('/models/street_light.glb', (gltf) => {
      gltf.scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).material = sharedEnvMat;
        }
      });
      setStreetLightModel(gltf.scene);
    });
    loader.load('/models/palm_tree.glb', (gltf) => {
      gltf.scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).material = sharedEnvMat;
        }
      });
      setPalmModel(gltf.scene);
    });
    loader.load('/models/chilean_palm.glb', (gltf) => {
      gltf.scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).material = sharedEnvMat;
        }
      });
      setChileanPalmModel(gltf.scene);
    });
    loader.load('/models/loot_crate.glb', (gltf) => {
      gltf.scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).material = sharedCrateMat;
        }
      });
      setLootCrateModel(gltf.scene);
    });
    loader.load('/models/ammo_crate.glb', (gltf) => {
      gltf.scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).material = sharedCrateMat;
        }
      });
      setAmmoCrateModel(gltf.scene);
    });
    loader.load('/models/sloop_yacht.glb', (gltf) => {
      setSloopYachtModel(gltf.scene);
    });
    loader.load('/models/galleon_ship.glb', (gltf) => {
      setGalleonShipModel(gltf.scene);
    });
    loader.load('/models/caique_boat.glb', (gltf) => {
      setCaiqueBoatModel(gltf.scene);
    });
  }, []);

  // Metropolis roadway, sidewalk, crosswalk and stone finishes
  const mainAsphaltTex = useMemo(() => {
    const t = createAsphaltRoadTexture();
    t.repeat.set(1, 16);
    return t;
  }, []);

  const crossAsphaltTex = useMemo(() => {
    const t = createAsphaltRoadTexture();
    t.center.set(0.5, 0.5);
    t.rotation = Math.PI / 2;
    t.repeat.set(1, 6);
    return t;
  }, []);

  const mainAsphaltRough = useMemo(() => {
    const t = createAsphaltRoughnessTexture();
    t.repeat.set(1, 16);
    return t;
  }, []);

  const crossAsphaltRough = useMemo(() => {
    const t = createAsphaltRoughnessTexture();
    t.center.set(0.5, 0.5);
    t.rotation = Math.PI / 2;
    t.repeat.set(1, 6);
    return t;
  }, []);

  const lampGlowRef = useRef(0.43);
  const guide = useMemo(avenueGuide, []);
  const { streetLampBulbMat, busLedMat, busKioskMat } = useMemo(() => ({
    streetLampBulbMat: new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fef08a',
      emissiveIntensity: 0.43,
      roughness: 0.2,
    }),
    busLedMat: new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fef08a',
      emissiveIntensity: 0.55,
      roughness: 0.22,
    }),
    busKioskMat: new THREE.MeshStandardMaterial({
      map: guide,
      emissiveMap: guide,
      emissive: '#ffffff',
      emissiveIntensity: 0.85,
      roughness: 0.18,
    }),
  }), [guide]);

  useEffect(() => () => {
    guide.dispose();
    mainAsphaltTex.dispose();
    crossAsphaltTex.dispose();
    mainAsphaltRough.dispose();
    crossAsphaltRough.dispose();
    streetLampBulbMat.dispose();
    busLedMat.dispose();
    busKioskMat.dispose();
  }, [guide, mainAsphaltTex, crossAsphaltTex, mainAsphaltRough, crossAsphaltRough, streetLampBulbMat, busLedMat, busKioskMat]);

  const paving = useMemo(() => ({
    aggregate: coastTile('coast'),
    sidewalkTex: coastTile('pavers'),
    sidewalkRough: coastTile('pavers-rough'),
    sidewalkNormal: coastTile('pavers-normal'),
    crosswalkTex: createCrosswalkIntersectionPBR(),
    crosswalkRough: coastTile('crossroads-rough'),
    limestoneTex: createLimestonePBR(),
    limestoneNormal: coastTile('shellstone-normal', 3, 3),
  }), []);
  useEffect(() => () => Object.values(paving).forEach(texture => texture.dispose()), [paving]);
  const { sidewalkTex, sidewalkRough, sidewalkNormal, crosswalkTex, crosswalkRough, limestoneTex, limestoneNormal } = paving;
  const asphaltFinish=useMemo(()=>roadFinish(wetPavement,paving.aggregate),[paving]);
  const { map: steelConcreteTex, roughnessMap: steelConcreteRough } = useMemo(() => getModernConcreteSteelPBR(), []);

  const serviceSign = useMemo(()=>createStreetSignTexture('AUTO SERVICE','#006054'),[]);
  useEffect(()=>()=>serviceSign.dispose(),[serviceSign]);

  // Street Sign Textures for the 4 Major Signalized Intersections
  const gantryIntersections = useMemo(
    () => [
      { z: -120, label: 'NORTH BAY PKWY', tex: createStreetSignTexture('NORTH BAY PKWY') },
      { z: -60, label: 'GRAND CENTRAL AVE', tex: createStreetSignTexture('GRAND CENTRAL AVE') },
      { z: 0, label: 'MIDTOWN CROSSING', tex: createStreetSignTexture('MIDTOWN CROSSING') },
      { z: 80, label: 'HARBOR BLVD', tex: createStreetSignTexture('HARBOR BLVD') },
    ],
    []
  );

  // Cloned real 3D GLB cobra-head street lamps along Grand Central Ave sidewalks (clear of cross-streets)
  const streetLampClones = useMemo(() => {
    if (!streetLightModel) return [];
    const list: { key: string; obj: THREE.Group; pos: [number, number, number]; rotY: number }[] = [];
    for (let z = -180; z <= 168; z += 28) {
      if (Math.abs(z + 120) < 16 || Math.abs(z) < 17 || Math.abs(z - 80) < 16) continue;
      for (const x of [-19.2, 19.2]) {
        const y = getTerrainHeight(x, z);
        const clone = streetLightModel.clone(true);
        list.push({
          key: `lamp-${x}-${z}`,
          obj: clone,
          pos: [x, y, z],
          rotY: x < 0 ? Math.PI / 2 : -Math.PI / 2,
        });
      }
    }
    return list;
  }, [streetLightModel]);

  // Cloned real 3D GLB botanical palm trees at outer coastal resort nodes (strictly >= 38m from all LANDMARKS)
  const stripPalmClones = useMemo(() => {
    if (!palmModel && !chileanPalmModel) return [];
    const list: { key: string; obj: THREE.Group; pos: [number, number, number]; rotY: number; scale: number }[] = [];
    const isNearLandmark = (px: number, pz: number) =>
      LANDMARKS.some((lm) => Math.hypot(px - lm.position[0], pz - lm.position[2]) < 38);

    let idx = 0;
    // Outer waterfront resort approaches only (Midtown avenues use cosmopolitan deciduous street trees)
    for (const z of [-188, -168, 162, 182]) {
      for (const x of [-21.4, 21.4]) {
        if (isNearLandmark(x, z)) continue;
        const useChilean = idx % 2 === 1 && chileanPalmModel;
        const src = useChilean ? chileanPalmModel! : (palmModel || chileanPalmModel)!;
        const y = getTerrainHeight(x, z);
        const scale = useChilean ? 0.92 + (idx % 3) * 0.08 : 1.38 + (idx % 3) * 0.12;
        list.push({
          key: `strip-palm-${x}-${z}`,
          obj: src.clone(true),
          pos: [x, y, z],
          rotY: (idx * 1.37) % (Math.PI * 2),
          scale,
        });
        idx++;
      }
    }

    // Coastal & Park Perimeter Palms (filtered >= 38m from all LANDMARKS)
    const plazaCoords: [number, number][] = [
      [-68, 26],
      [-36, 26],
      [-68, 58],
      [-36, 58],
      [68, -72],
      [-75, 22],
      [68, 22],
    ];
    plazaCoords.forEach(([px, pz], pIdx) => {
      if (isNearLandmark(px, pz)) return;
      const useChilean = pIdx % 2 === 0 && chileanPalmModel;
      const src = useChilean ? chileanPalmModel! : (palmModel || chileanPalmModel)!;
      const py = getTerrainHeight(px, pz);
      const scale = useChilean ? 1.02 : 1.48;
      list.push({
        key: `plaza-palm-${pIdx}`,
        obj: src.clone(true),
        pos: [px, py, pz],
        rotY: (pIdx * 2.1) % (Math.PI * 2),
        scale,
      });
    });

    return list;
  }, [palmModel, chileanPalmModel]);

  // Cosmopolitan Urban Deciduous Street Trees along Grand Central Ave (x = ±21.2) & Midtown Cross Ave (z = ±13.5)
  const urbanStreetTrees = useMemo(() => {
    const trees: { key: string; pos: [number, number, number]; scale: number; rotY: number }[] = [];

    const isNearLandmark = (px: number, pz: number) =>
      LANDMARKS.some((lm) => Math.hypot(px - lm.position[0], pz - lm.position[2]) < 32);

    let tIdx = 0;
    // Grand Central Avenue deciduous trees (z = -156..+148 outside intersections & bus shelters)
    for (let station = -156; station <= 148; station += 26) {
      // Leave the shared Palma and Grand Hotel entrance axis open.
      const z = station === 26 ? 20.5 : station;
      if (Math.abs(z + 120) < 16 || Math.abs(z) < 18 || Math.abs(z - 80) < 16) continue;
      if (shelterStops.some((bz) => Math.abs(z - bz) < 9)) continue;
      for (const x of [-21.2, 21.2]) {
        if (isNearLandmark(x, z)) continue;
        const y = getTerrainHeight(x, z);
        if (y < 1.2) continue;
        trees.push({
          key: `ave-tree-${x}-${z}`,
          pos: [x, y, z],
          scale: 0.92 + (tIdx % 3) * 0.1,
          rotY: (tIdx * 1.7) % (Math.PI * 2),
        });
        tIdx++;
      }
    }

    // Midtown Cross Avenue deciduous trees (z = ±13.5, x = -120..+120 outside Grand Central Ave intersection)
    for (let x = -118; x <= 118; x += 28) {
      if (Math.abs(x) < 28) continue;
      for (const z of [-13.5, 13.5]) {
        if (isNearLandmark(x, z)) continue;
        const y = getTerrainHeight(x, z);
        if (y < 1.2) continue;
        trees.push({
          key: `cross-tree-${x}-${z}`,
          pos: [x, y, z],
          scale: 0.88 + (tIdx % 3) * 0.1,
          rotY: (tIdx * 2.1) % (Math.PI * 2),
        });
        tIdx++;
      }
    }

    return trees;
  }, []);

  // Cloned real 3D GLB Battle Royale Supply (LOOT) & Ammo (AMMO) Crates
  const crateClones = useMemo(() => {
    return simState.lootCrates.map((crate, idx) => {
      const src = crate.kind === 'LOOT' ? lootCrateModel : ammoCrateModel;
      const [cx, , cz] = crate.position;
      const cy = getTerrainHeight(cx, cz);
      return {
        id: crate.id,
        kind: crate.kind,
        pos: [cx, cy, cz] as [number, number, number],
        rotY: (idx * 0.85) % (Math.PI * 2),
        obj: src ? src.clone(true) : null,
      };
    });
  }, [lootCrateModel, ammoCrateModel]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const activeThemeId = resolveActiveThemeId(simState.startMenuOpen, simState.lobbyTheme, simState.worldTimeTheme);
    const targetLampGlow = 0.28 + nightLevel(activeThemeId,weather.nextTime,weather.blend) * 1.85;
    const damp = 1 - Math.exp(-2.8 * Math.min(dt, 0.1));
    lampGlowRef.current = THREE.MathUtils.lerp(lampGlowRef.current, targetLampGlow, damp);
    streetLampBulbMat.emissiveIntensity = lampGlowRef.current;
    busLedMat.emissiveIntensity = 0.35 + lampGlowRef.current * 0.65;
    busKioskMat.emissiveIntensity = .28 + lampGlowRef.current * .55;
    if (fountainRef.current) {
      fountainRef.current.children.forEach((jet, i) => {
        const wave = 0.5 + 0.5 * Math.sin(t * 4.2 + i * 0.55);
        jet.scale.y = 0.55 + wave * 1.9;
        jet.position.y = 0.4 + jet.scale.y * 1.45;
      });
    }
    if (arcJetsRef.current) {
      arcJetsRef.current.children.forEach((arc, i) => {
        const pulse = 0.72 + 0.35 * Math.sin(t * 3.1 + i * 0.52);
        arc.scale.setScalar(pulse);
      });
    }
    if (mistRef.current) {
      const m = 0.92 + 0.14 * Math.sin(t * 2.4);
      mistRef.current.scale.set(m, 1, m);
    }
    if (checkpointGateRef.current) {
      checkpointGateRef.current.visible = simState.gameMode === 'GRAND_PRIX' && !simState.startMenuOpen;
      const cp = simState.checkpoints[simState.activeCheckpoint] ?? simState.checkpoints[0];
      if (cp) {
        const gy = cp.position[1];
        checkpointGateRef.current.position.set(cp.position[0], gy, cp.position[2]);
        checkpointGateRef.current.rotation.set(0, cp.yaw, 0);
      }
    }
    if (chevronRef.current) {
      chevronRef.current.position.y = 11.8 + Math.sin(t * 4.2) * 0.55;
      chevronRef.current.rotation.y = t * 2.0;
    }
    const showCombat = simState.brActive && simState.gameMode === 'BATTLE_ROYALE';
    const sr = simState.stormRadius ?? 235;
    if (stormWallRef.current) {
      stormWallRef.current.visible = showCombat;
      stormWallRef.current.scale.set(sr, 1, sr);
      stormWallRef.current.rotation.y = t * 0.06;
    }
    if (stormRingRef.current) {
      stormRingRef.current.visible = showCombat;
      stormRingRef.current.scale.set(sr, sr, 1);
    }
    if (lootCratesGroupRef.current) {
      lootCratesGroupRef.current.visible = showCombat;
      lootCratesGroupRef.current.children.forEach((crateGroup, idx) => {
        const node = simState.lootCrates[idx];
        if (!node) return;
        const beacon = crateGroup.getObjectByName('crate-beacon');
        const ring = crateGroup.getObjectByName('crate-ring');
        if (beacon) {
          beacon.visible = !node.opened;
        }
        if (ring) {
          ring.visible = !node.opened;
          const pulse = 0.92 + 0.12 * Math.sin(t * 4.0 + idx);
          ring.scale.set(pulse, pulse, 1);
        }
      });
    }
    if (marinaGroupRef.current) {
      marinaGroupRef.current.children.forEach((vessel, idx) => {
        vessel.position.y = (simState.tideOffset ?? 0) + 0.35 + Math.sin(t * 1.6 + idx * 1.1) * 0.16;
        vessel.rotation.z = Math.sin(t * 1.2 + idx * 0.9) * 0.025;
      });
    }
    if (repairBaysRef.current) {
      repairBaysRef.current.children.forEach((bayGroup, idx) => {
        const beacon = bayGroup.getObjectByName('repair-beacon');
        const ring = bayGroup.getObjectByName('repair-ring');
        if (beacon) {
          beacon.rotation.y = t * 2.1 + idx * 0.8;
          beacon.position.y = 5.45 + Math.sin(t * 3.0 + idx) * 0.24;
        }
        if (ring) {
          const pulse = 0.96 + 0.06 * Math.sin(t * 3.6 + idx);
          ring.scale.set(pulse, pulse, 1);
        }
      });
    }
  });

  const groundY = getTerrainHeight(0, 0);
  const parkY = getTerrainHeight(-52, 42);
  const rampY = getTerrainHeight(14.5, 115);

  // Sidewalk Z segments along Grand Central Avenue (split cleanly at z = -120, 0, +80 cross-streets)
  const grandAveSidewalkSegments = avenueBlocks;

  // Cross-Town Boulevard specs (split into West and East wings outside Grand Central Ave x = ±16)
  const crossBoulevards = [
    { z: -120, width: 20, westMin: -140, eastMax: 140, name: 'North Cross Boulevard' },
    { z: 0, width: 22, westMin: -150, eastMax: 150, name: 'Midtown Cross Avenue' },
    { z: 80, width: 20, westMin: -145, eastMax: 145, name: 'South Cross Boulevard' },
  ];

  // Only place turning lanes and four-way crossings at actual intersections.
  const crosswalkZList = crossBoulevards.map(({ z }) => z);

  return (
    <group>
      {/* 3D Battle Royale Shrinking Storm Wall & Ground Storm Ring */}
      <mesh
        ref={stormWallRef}
        position={[0, 75, 0]}
        scale={[simState.stormRadius, 1, simState.stormRadius]}
      >
        <cylinderGeometry args={[1, 1, 160, 36, 1, true]} />
        <meshBasicMaterial
          color="#a855f7"
          transparent
          opacity={0.12}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>
      <mesh
        ref={stormRingRef}
        position={[0, 0.25, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[simState.stormRadius, simState.stormRadius, 1]}
      >
        <ringGeometry args={[0.985, 1.015, 64]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.58}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* 8 Real 3D .glb Battle Royale Supply & Ammo Crates */}
      <group ref={lootCratesGroupRef}>
        {crateClones.map((c) => {
          const accentColor = c.kind === 'LOOT' ? '#fbbf24' : '#38bdf8';
          return (
            <group key={c.id} position={c.pos}>
              {c.obj ? (
                <primitive object={c.obj} scale={1.65} rotation={[0, c.rotY, 0]} />
              ) : (
                <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.4, 1.1, 1.0]} />
                  <meshStandardMaterial color={accentColor} roughness={0.35} metalness={0.45} />
                </mesh>
              )}
              <mesh
                name="crate-ring"
                position={[0, 0.14, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[1.35, 1.85, 32]} />
                <meshBasicMaterial
                  color={accentColor}
                  transparent
                  opacity={0.62}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              <mesh name="crate-beacon" position={[0, 26, 0]}>
                <cylinderGeometry args={[0.24, 0.68, 52, 12, 1, true]} />
                <meshBasicMaterial
                  color={accentColor}
                  transparent
                  opacity={0.22}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* ==================== TEXTURED 3D METROPOLIS ROADWAYS, INTERSECTIONS & SIDEWALKS ==================== */}

      {/* 1. Grand Central Avenue between the North Bay and South Promenade junctions */}
      <UtilityCovers height={groundY}/>
      <mesh
        position={[0, groundY + 0.068, (coastRoadRadius(0) + NORTH_BAY_BRIDGE.approach) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[NORTH_BAY_BRIDGE.halfWidth * 2, coastRoadRadius(0) - NORTH_BAY_BRIDGE.approach]} />
        <meshStandardMaterial
          map={mainAsphaltTex}
          onBeforeCompile={asphaltFinish} roughnessMap={mainAsphaltRough}
          roughness={0.82}
          metalness={0.05}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>

      {/* Grand Central Avenue Textured Concrete Sidewalks (width = 5.5m along x = ±18.8) & Raised Stone Curbs */}
      {grandAveSidewalkSegments.map(([zStart, zEnd], sIdx) => {
        const segLen = zEnd - zStart;
        const zMid = (zStart + zEnd) * 0.5;
        const segY = getTerrainHeight(0, zMid);
        return (
          <group key={`grand-ave-sidewalk-${sIdx}`}>
            {[-18.8, 18.8].map((sx) => (
              <mesh
                key={`sw-${sx}`}
                position={[sx, segY + 0.11, zMid]}
                receiveShadow
                castShadow
              >
                <boxGeometry onUpdate={streetStoneUV} args={[5.5, 0.14, segLen]} />
                <meshStandardMaterial
                  map={sidewalkTex} normalMap={sidewalkNormal}
                  onBeforeCompile={wetPavement} roughnessMap={sidewalkRough}
                  roughness={0.76}
                  metalness={0.06}
                />
              </mesh>
            ))}
            {[-16.15, 16.15].map((cx) => (
              <mesh
                key={`curb-${cx}`}
                position={[cx, segY + 0.13, zMid]}
                receiveShadow
                castShadow
              >
                <boxGeometry onUpdate={streetStoneUV} args={[0.45, 0.18, segLen]} />
                <meshStandardMaterial
                  map={limestoneTex}
                  normalMap={limestoneNormal}
                  roughness={0.62}
                />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* 2. Three Cross-Town Boulevards (North Cross z=-120, Midtown Cross z=0, South Cross z=+80) */}
      {crossBoulevards.map((blvd) => {
        const by = getTerrainHeight(0, blvd.z);
        const westLen = -16 - blvd.westMin;
        const westCenter = (blvd.westMin - 16) * 0.5;
        const eastLen = blvd.eastMax - 16;
        const eastCenter = (blvd.eastMax + 16) * 0.5;
        const swOffset = blvd.width * 0.5 + 2.1;
        const curbOffset = blvd.width * 0.5 + 0.18;

        return (
          <group key={blvd.name}>
            {/* West Wing Roadway */}
            <mesh
              position={[westCenter, by + 0.09, blvd.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              receiveShadow
            >
              <planeGeometry args={[westLen, blvd.width]} />
              <meshStandardMaterial
                map={crossAsphaltTex}
                onBeforeCompile={asphaltFinish} roughnessMap={crossAsphaltRough}
                roughness={0.82}
                metalness={0}
                envMapIntensity={0.12}
              />
            </mesh>
            {/* East Wing Roadway */}
            <mesh
              position={[eastCenter, by + 0.09, blvd.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              receiveShadow
            >
              <planeGeometry args={[eastLen, blvd.width]} />
              <meshStandardMaterial
                map={crossAsphaltTex}
                onBeforeCompile={asphaltFinish} roughnessMap={crossAsphaltRough}
                roughness={0.82}
                metalness={0}
                envMapIntensity={0.12}
              />
            </mesh>

            {[-1, 1].flatMap((side) => [-1, 1].map((end) => (
              <group key={side + ':' + end} position={[side * 18.88, by, blvd.z + end * swOffset]}>
                <mesh position-y={0.075} castShadow receiveShadow>
                  <boxGeometry onUpdate={streetStoneUV} args={[5.68, 0.21, 4.2]} />
                  <meshStandardMaterial map={sidewalkTex} normalMap={sidewalkNormal} onBeforeCompile={wetPavement} roughnessMap={sidewalkRough} roughness={0.78} />
                </mesh>
                <mesh position={[0, 0.106, -end * 2.0]} receiveShadow>
                  <boxGeometry onUpdate={streetStoneUV} args={[5.68, 0.16, 0.38]} />
                  <meshStandardMaterial map={limestoneTex} normalMap={limestoneNormal} roughness={0.65} />
                </mesh>
              </group>
            )))}
            {/* Cross-Boulevard Sidewalks & Raised Stone Curbs (West & East Wings) */}
            {[
              { xCenter: (blvd.westMin + 2 - 21.72) * 0.5, len: -21.72 - blvd.westMin - 2 },
              { xCenter: (blvd.eastMax - 2 + 21.72) * 0.5, len: blvd.eastMax - 2 - 21.72 },
            ].map((wing, wIdx) => (
              <group key={`wing-${wIdx}`}>
                {[-swOffset, swOffset].map((dz) => (
                  <mesh
                    key={`csw-${dz}`}
                    position={[wing.xCenter, by + 0.12, blvd.z + dz]}
                    receiveShadow
                  >
                    <boxGeometry onUpdate={streetStoneUV} args={[wing.len, 0.12, 3.8]} />
                    <meshStandardMaterial
                      map={sidewalkTex} normalMap={sidewalkNormal}
                      onBeforeCompile={wetPavement} roughnessMap={sidewalkRough}
                      roughness={0.78}
                      metalness={0.05}
                    />
                  </mesh>
                ))}
                {[-curbOffset, curbOffset].map((dz) => (
                  <mesh
                    key={`ccurb-${dz}`}
                    position={[wing.xCenter, by + 0.12, blvd.z + dz]}
                    receiveShadow
                  >
                    <boxGeometry onUpdate={streetStoneUV} args={[wing.len, 0.16, 0.38]} />
                    <meshStandardMaterial
                      map={limestoneTex}
                      normalMap={limestoneNormal}
                      roughness={0.62}
                    />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        );
      })}

      {/* 3. Textured Zebra Crosswalk Intersection Pads along Grand Central Avenue */}
      {crosswalkZList.map((cz) => {
        const iy = getTerrainHeight(0, cz);
        return (
          <mesh
            key={`crosswalk-pad-${cz}`}
            position={[0, iy + 0.086, cz]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[32, 24]} />
            <meshStandardMaterial
              map={crosswalkTex}
              onBeforeCompile={asphaltFinish} roughnessMap={crosswalkRough}
              roughness={0.78}
              metalness={0.05}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
            />
          </mesh>
        );
      })}

      {/* 4. Modern City Overhead Traffic Signal Gantries & Illuminated Street-Name Signs on Sidewalks (x = ±19.5) */}
      {gantryIntersections.map((inter) => {
        const gy = getTerrainHeight(0, inter.z);
        return (
          <group key={`gantry-${inter.z}`} position={[0, gy, inter.z]}>
            <CrosswalkDisplays z={inter.z}/>
            <AvenueSignals z={inter.z}/>
            {[-1, 1].map((side) => {
              const poleX = side * 19.5;
              const armDir = -side; // Cantilever extends inward over driving lanes
              return (
                <group key={`pole-${side}`} position={[poleX, 0, (side < 0 ? -1 : 1) * 11.5]}>
                  {/* Concrete & Steel Foundation Plinth */}
                  <mesh position={[0, 0.45, 0]} castShadow>
                    <cylinderGeometry args={[0.42, 0.52, 0.9, 12]} />
                    <meshStandardMaterial
                      map={steelConcreteTex}
                      roughnessMap={steelConcreteRough}
                      roughness={0.5}
                      metalness={0.45}
                    />
                  </mesh>
                  {/* Vertical Dark-Steel Mast Pole (100% on sidewalk at x = ±19.5) */}
                  <mesh position={[0, 4.2, 0]} castShadow>
                    <cylinderGeometry args={[0.22, 0.28, 7.6, 12]} />
                    <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.24} />
                  </mesh>
                  {/* Horizontal Cantilever Mast Arm Overhanging Lanes at y = 7.45m */}
                  <mesh position={[armDir * 7.2, 7.45, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                    <cylinderGeometry args={[0.14, 0.19, 14.4, 10]} />
                    <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.24} />
                  </mesh>
                  {/* Illuminated Metropolitan Blue Street-Name Sign Plate */}
                  <DamageableProp id={'street-sign-' + inter.z + '-' + side} label="Street sign" material="metal" durability={60}
                    position={[armDir * 5.2, 8.15, 0]} center={[0, 0, 0]} size={[3.8, 0.72, 0.16]}>
                    <mesh>
                      <boxGeometry args={[3.8, 0.72, 0.14]} />
                      <meshStandardMaterial map={inter.tex} emissiveMap={inter.tex} emissive="white" emissiveIntensity={0.6} roughness={0.25} />
                    </mesh>
                  </DamageableProp>
                </group>
              );
            })}
          </group>
        );
      })}

      {/* Real 3D GLB Botanical Palm Trees at Outer Coastal Resort Approaches */}
      {stripPalmClones.map((item) => (
        <DamageableProp key={item.key} id={item.key} label="Palm tree" material="wood"
          position={item.pos} center={[0, 3.4, 0]} size={[0.72, 6.8, 0.72]}>
          <primitive object={item.obj} rotation={[0, item.rotY, 0]} scale={item.scale} />
        </DamageableProp>
      ))}

      {urbanStreetTrees.map((tree) => (
        <DamageableProp key={tree.key} id={tree.key} label="Street tree" material="wood"
          position={tree.pos} center={[0, 1.92, 0]} size={[0.66, 3.84, 0.66]}>
          {tree.key.startsWith('ave-tree') && <GroundShade width={5.8} depth={6.2} kind="tree" y={.184}/>}
          <BotanicalTree yaw={tree.rotY} scale={tree.scale} />
        </DamageableProp>
      ))}

      {/* 6 Sleek Glass & Dark-Steel City Bus Shelters / Metro Kiosks along Grand Central Avenue (x = ±20.5, z = -85, -25, +35) */}
      {shelterStops.map((bz) =>
        [-20.5, 20.5].map((bx) => {
          const by = getTerrainHeight(bx, bz);
          const faceSign = bx < 0 ? 1 : -1;
          return (
            <DamageableProp key={`bus-shelter-${bx}-${bz}`} id={`bus-shelter-${bx}-${bz}`}
              label="Bus shelter" material="glass" durability={115}
              position={[bx, by + 0.14, bz]} center={[0, 1.72, 0]} size={[2.15, 3.43, 5.55]}>
              <group rotation={[0, bx < 0 ? 0 : Math.PI, 0]}>
              <group scale-z={faceSign}>
                <GroundShade kind="shelter" width={4.8} depth={7.6} y={.044}/>
              </group>
              {/* Dark-Steel Architectural Shelter Frame Columns */}
              {[-2.4, 2.4].map((dz) => (
                <mesh key={`post-${dz}`} position={[-0.85, 1.65, dz]} castShadow>
                  <cylinderGeometry args={[0.09, 0.11, 3.3, 10]} />
                  <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.24} />
                </mesh>
              ))}
              {/* Cantilevered Dark-Steel & Glass Roof Canopy */}
              <mesh position={[0.1, 3.32, 0]} castShadow receiveShadow>
                <boxGeometry args={[2.35, 0.16, 5.6]} />
                <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.22} />
              </mesh>
              {/* Warm LED Ceiling Strip Light */}
              <mesh position={[0.15, 3.22, 0]} material={busLedMat}>
                <boxGeometry args={[1.6, 0.05, 4.8]} />
              </mesh>
              {/* Tempered Glass Rear Windscreen Panel */}
              <mesh position={[-0.85, 1.65, 0]}>
                <boxGeometry args={[0.08, 2.85, 4.65]} />
                <meshPhysicalMaterial
                  color="#bae6fd"
                  transparent
                  opacity={0.42}
                  roughness={0.08}
                  metalness={0.2}
                  clearcoat={1}
                />
              </mesh>
              <ShelterBench side={faceSign}/>
              {/* Illuminated City Metro Map & Route Kiosk Totem */}
              <mesh position={[0.1, 1.55, 2.45 * faceSign]} castShadow>
                <boxGeometry args={[1.35, 2.55, 0.22]} />
                <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.25} />
              </mesh>
              <mesh position={[0.1, 1.62, 2.45 * faceSign]} material={busKioskMat}>
                <boxGeometry args={[1.12, 1.95, 0.26]} />
              </mesh>
              </group>
            </DamageableProp>
          );
        })
      )}

      {/* Real 3D GLB Cobra-Head Street Lamps along Grand Central Avenue Sidewalks */}
      {streetLampClones.map((lamp) => (
        <DamageableProp key={lamp.key} id={lamp.key} label="Streetlight" material="metal"
          position={lamp.pos} center={[0, 3.9, 0]} size={[0.47, 7.8, 0.47]}>
          <group rotation={[0, lamp.rotY, 0]}>
          <primitive object={lamp.obj} scale={1.08} />
          <mesh position={[0, 8.35, 1.35]} material={streetLampBulbMat}>
            <boxGeometry args={[0.38, 0.1, 0.55]} />
          </mesh>
          </group>
        </DamageableProp>
      ))}

      {/* Active 3D Grand Prix Checkpoint Gate (Single racing lane) */}
      <group ref={checkpointGateRef} position={[0, getTerrainHeight(0, 52), 52]}>
        {[-11.45, 11.45].map((px) => (
          <group key={px} position={[px, 0, 0]}>
            <mesh position={[0, 0.45, 0]} castShadow>
              <cylinderGeometry args={[0.85, 1.05, 0.9, 12]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.2} />
            </mesh>
            <mesh position={[0, 5.4, 0]} castShadow>
              <boxGeometry args={[0.92, 9.6, 0.92]} />
              <meshStandardMaterial color="#0f172a" metalness={0.78} roughness={0.22} />
            </mesh>
            <mesh position={[px > 0 ? -0.48 : 0.48, 5.4, 0]}>
              <boxGeometry args={[0.12, 9.0, 0.36]} />
              <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={2.2} />
            </mesh>
            <mesh position={[0, 10.3, 0]}>
              <boxGeometry args={[1.25, 0.55, 1.25]} />
              <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.8} metalness={0.85} roughness={0.18} />
            </mesh>
          </group>
        ))}
        {/* Wide-Span Overhead Carbon & Gold Gantry Arch (35.8m clear span) */}
        <mesh position={[0, 10.45, 0]} castShadow>
          <boxGeometry args={[23.7, 0.65, 0.76]} />
          <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.2} />
        </mesh>
        <mesh position={[0, 10.45, 0]}>
          <boxGeometry args={[22.4, 0.26, 0.82]} />
          <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={2.4} />
        </mesh>
        <mesh position={[0, 10.98, 0]}>
          <boxGeometry args={[21.6, 0.2, 0.65]} />
          <meshStandardMaterial color="#fde047" emissive="#f59e0b" emissiveIntensity={1.8} />
        </mesh>
        <mesh position={[0, 9.4, 0]}>
          <planeGeometry args={[22.4, 0.6]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <group ref={chevronRef} position={[0, 12.6, 0]}>
          <mesh rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[1.35, 2.2, 4]} />
            <meshStandardMaterial color="#fde047" emissive="#f59e0b" emissiveIntensity={2.2} metalness={0.7} roughness={0.15} />
          </mesh>
          <mesh position={[0, 1.45, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.6, 0.12, 8, 24]} />
            <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={2.4} />
          </mesh>
        </group>
        <mesh position={[0, 48, 0]}>
          <cylinderGeometry args={[0.18, 0.45, 76, 8]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.16} depthWrite={false} />
        </mesh>
      </group>

      {/* Roadside and airport service bays */}
      <group ref={repairBaysRef}>
        {REPAIR_BAY_COORDS.map(([rx, rz], bIdx) => {
          const ry = getTerrainHeight(rx, rz);
          const isAirfield = rx < -150 && rz > 135;
          const curb = Math.abs(rx)>30 ? -4.2 : Math.sign(rx)*4.2;
          // Align E-W cross-street bays (|rx| > 30) along X axis, N-S avenue bays along Z axis
          const rotY = Math.abs(rx) > 30 ? Math.PI / 2 : 0;
          return (
            <group key={`repair-bay-${bIdx}`} position={[rx, ry, rz]} rotation={[0, rotY, 0]}>
              {/* Glowing Emerald Ground Target Ring */}
              <mesh
                name="repair-ring"
                position={[0, 0.14, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[3.4, 4.1, 32]} />
                <meshBasicMaterial
                  color="#10b981"
                  transparent
                  opacity={0.72}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[3.35, 32]} />
                <meshBasicMaterial
                  color="#10b981"
                  transparent
                  opacity={0.14}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>

              {isAirfield ? (
                <>
                  {[-5.3, 5.3].flatMap((x) => [-5.3, 5.3].map((z) => (
                    <mesh key={x + '/' + z} position={[x, 0.11, z]}>
                      <cylinderGeometry args={[0.18, 0.31, 0.23, 10]} />
                      <meshStandardMaterial color="#bbf7d0" emissive="#34d399" emissiveIntensity={1.7} />
                    </mesh>
                  )))}
                </>
              ) : (
                <>
                  {/* Keep the service station on the curb, clear of traffic and chase cameras. */}
                  <group position={[curb, 0, 0]}>
                      {/* Concrete & Steel Plinth */}
                      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
                        <boxGeometry args={[0.72, 0.56, 0.92]} />
                        <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.32} />
                      </mesh>
                      {/* Slim Dark-Steel Upright Pylon */}
                      <mesh position={[0, 2.25, 0]} castShadow>
                        <boxGeometry args={[0.34, 4.3, 0.42]} />
                        <meshStandardMaterial color="#0f172a" metalness={0.84} roughness={0.22} />
                      </mesh>
                      {/* Vertical Emerald Accent Strip */}
                      <mesh position={[curb > 0 ? -0.19 : 0.19, 2.25, 0]}>
                        <boxGeometry args={[0.06, 3.6, 0.16]} />
                        <meshStandardMaterial
                          color="#34d399"
                          emissive="#10b981"
                          emissiveIntensity={2.0}
                        />
                      </mesh>
                      {/* Protective Roadside Steel Bollards flanking each pylon */}
                      {[-1.5, 1.5].map((bz) => (
                        <group key={`bollard-${bz}`} position={[0, 0, bz]}>
                          <mesh position={[0, 0.48, 0]} castShadow>
                            <cylinderGeometry args={[0.11, 0.13, 0.96, 10]} />
                            <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.28} />
                          </mesh>
                          <mesh position={[0, 0.78, 0]}>
                            <cylinderGeometry args={[0.125, 0.125, 0.14, 10]} />
                            <meshStandardMaterial
                              color="#34d399"
                              emissive="#10b981"
                              emissiveIntensity={1.6}
                            />
                          </mesh>
                        </group>
                      ))}
                  </group>

                  {[-1,1].map(side=>(
                    <mesh key={side} position={[curb,3.85,side*.26]} rotation-y={side>0?0:Math.PI}>
                      <planeGeometry args={[3.5,.875]}/>
                      <meshBasicMaterial map={serviceSign} toneMapped={false}/>
                    </mesh>
                  ))}
                </>
              )}
              {/* Rotating Floating Emerald Cross / Repair Beacon */}
              <group name="repair-beacon" position={isAirfield ? [0, 2.25, -6.6] : [curb, 5.45, 0]}>
                <mesh>
                  <boxGeometry args={[1.35, 0.34, 0.34]} />
                  <meshStandardMaterial
                    color="#34d399"
                    emissive="#10b981"
                    emissiveIntensity={2.2}
                    roughness={0.15}
                    metalness={0.35}
                  />
                </mesh>
                <mesh>
                  <boxGeometry args={[0.34, 1.35, 0.34]} />
                  <meshStandardMaterial
                    color="#34d399"
                    emissive="#10b981"
                    emissiveIntensity={2.2}
                    roughness={0.15}
                    metalness={0.35}
                  />
                </mesh>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[1.05, 0.07, 8, 24]} />
                  <meshStandardMaterial
                    color="#6ee7b7"
                    emissive="#10b981"
                    emissiveIntensity={2.0}
                  />
                </mesh>
              </group>
            </group>
          );
        })}
      </group>

      {/* Curbside Shoulder Stunt Launch Ramp (Relocated to [14.5, rampY + 0.1, 115] so main 4 lanes are wide open) */}
      <group position={[14.5, rampY + 0.1, 115]} rotation={[-0.28, 0, 0]}>
        <mesh receiveShadow castShadow>
          <boxGeometry args={[5.2, 0.4, 9.5]} />
          <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <boxGeometry args={[4.4, 0.06, 8.6]} />
          <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={1.2} />
        </mesh>
      </group>

      {/* Central Park West Fountain Plaza (Relocated off-street to [-52, parkY + 0.12, 42]) */}
      <group position={[-52, parkY + 0.12, 42]}>
        {/* Lush Emerald Urban Park Lawn Pad & Limestone Perimeter Walk */}
        <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[38, 38]} />
          <meshStandardMaterial color="#15803d" roughness={0.88} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[13.2, 16.4, 48]} />
          <meshStandardMaterial
            map={limestoneTex}
            normalMap={limestoneNormal}
            bumpMap={limestoneTex}
            bumpScale={0.14}
            roughness={0.56}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[13.2, 48]} />
          <meshPhysicalMaterial color="#0369a1" roughness={0.08} metalness={0.35} clearcoat={1.0} />
        </mesh>
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[4.4, 11.4, 48]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.22} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[5.2, 6.2, 48]} />
          <meshBasicMaterial color="#fde68a" transparent opacity={0.38} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[9.4, 10.2, 48]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.28} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.65, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[3.4, 4.2, 1.3, 24]} />
          <meshStandardMaterial
            map={limestoneTex}
            normalMap={limestoneNormal}
            bumpMap={limestoneTex}
            bumpScale={0.12}
            roughness={0.48}
          />
        </mesh>
        {/* Vertical Choreographed Plumes */}
        <group ref={fountainRef}>
          {Array.from({ length: 12 }).map((_, i) => {
            const ang = (i / 12) * Math.PI * 2;
            const r = i % 2 === 0 ? 7.8 : 4.8;
            return (
              <mesh key={i} position={[Math.cos(ang) * r, 1.8, Math.sin(ang) * r]}>
                <cylinderGeometry args={[0.11, 0.38, 3.0, 8]} />
                <meshStandardMaterial
                  color="#e0f2fe"
                  emissive="#7dd3fc"
                  emissiveIntensity={0.42}
                  transparent
                  opacity={0.55}
                  roughness={0.1}
                />
              </mesh>
            );
          })}
        </group>
        {/* Curved Water Arc Jets */}
        <group ref={arcJetsRef}>
          {Array.from({ length: 12 }).map((_, i) => {
            const ang = (i / 12) * Math.PI * 2 + Math.PI / 12;
            const r = 7.2;
            return (
              <group key={i} position={[Math.cos(ang) * r, 0.4, Math.sin(ang) * r]} rotation={[0, -ang, 0]}>
                <mesh rotation={[0, 0, 0.08]}>
                  <torusGeometry args={[2.7, 0.085, 6, 16, Math.PI * 0.88]} />
                  <meshStandardMaterial
                    color="#f0f9ff"
                    emissive="#bae6fd"
                    emissiveIntensity={0.5}
                    transparent
                    opacity={0.62}
                    roughness={0.12}
                  />
                </mesh>
              </group>
            );
          })}
        </group>
        {/* Misty Spray Halo */}
        <mesh ref={mistRef} position={[0, 2.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[6.4, 1.15, 8, 28]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.14} depthWrite={false} />
        </mesh>
      </group>

      {/* 2 Giant 7-Deck Luxury Mega-Cruise Ships: MS AZUREA ODYSSEY & MS SOLARIS ROYAL in Deep Ocean Water */}
      <LuxuryCruiseShip
        position={[395, 0.2, -55]}
        rotationY={-0.55}
        scale={1.08}
        name="MS AZUREA ODYSSEY"
        cruising={true}
        phaseOffset={0}
      />
      <LuxuryCruiseShip
        position={[-395, 0.2, -85]}
        rotationY={2.45}
        scale={1.04}
        name="MS SOLARIS ROYAL"
        cruising={true}
        phaseOffset={2.4}
      />

      {/* Offshore Yacht & Tall Ship Marina Fleet Moored in the Deep Venetian Bay & Ocean Channel */}
      <group ref={marinaGroupRef}>
        {sloopYachtModel && (
          <group position={[204, 0.35, -91]} rotation={[0, -0.65, 0]}>
            <primitive object={sloopYachtModel} scale={1.15} />
          </group>
        )}
        {galleonShipModel && (
          <group position={[252, 0.45, -104]} rotation={[0, -2.15, 0]}>
            <primitive object={galleonShipModel} scale={0.68} />
          </group>
        )}
        {caiqueBoatModel && (
          <group position={[182, 0.35, -98]} rotation={[0, 0.85, 0]}>
            <primitive object={caiqueBoatModel} scale={1.32} />
          </group>
        )}
      </group>
    </group>
  );
}

export function InstancedFoliage() {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const frondRefs = [
    useRef<THREE.InstancedMesh>(null),
    useRef<THREE.InstancedMesh>(null),
    useRef<THREE.InstancedMesh>(null),
    useRef<THREE.InstancedMesh>(null),
    useRef<THREE.InstancedMesh>(null),
    useRef<THREE.InstancedMesh>(null),
  ];

  const boulderRef = useRef<THREE.InstancedMesh>(null);
  const { map: barkMap, normalMap: barkNormal } = useMemo(() => createBarkPBR(), []);

  // Organic fractured coastal boulder geometry
  const boulderGeo = useMemo(() => {
    const geo = new THREE.DodecahedronGeometry(1, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = 0.84 + 0.32 * Math.sin(vx * 3.7 + vy * 2.3 + vz * 4.1);
      pos.setXYZ(i, vx * n, vy * (vy < 0 ? 0.65 * n : n), vz * n);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  // Arched sculpted palm frond blade
  const frondGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.42, 1.6, 0.36, 3.3);
    shape.quadraticCurveTo(0.18, 4.4, 0, 5.1);
    shape.quadraticCurveTo(-0.18, 4.4, -0.36, 3.3);
    shape.quadraticCurveTo(-0.42, 1.6, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false, curveSegments: 8 });
    geo.rotateX(Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      pos.setY(i, pos.getY(i) - 0.055 * z * z);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const { palmTransforms, boulderTransforms, boulderColors } = useMemo(() => {
    const palms: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < 290; i++) {
      const angle = (i * 137.5 * Math.PI) / 180;
      const radius = i < 210 ? 58 + ((i * 37) % 275) :
        coastRoadRadius(Math.PI / 2 - angle) + 14.5 + ((i * 7) % 16);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = getTerrainHeight(x, z);
      const onCrossRoad = Math.abs(z + 120) < 18 || Math.abs(z) < 20 || Math.abs(z - 80) < 18;
      // Strictly filter out any palm within 38m of ANY landmark in LANDMARKS or inside city buildings
      const nearLandmark = LANDMARKS.some((lm) => Math.hypot(x - lm.position[0], z - lm.position[2]) < 38);
      const nearBuilding = cityPlots.some((b) => Math.hypot(x - b.x, z - b.z) < 14);
      if (
        y > 0.7 &&
        y < 9.2 &&
        Math.abs(x) > 32 &&
        !onCrossRoad &&
        Math.abs(coastRoadOffset(x, z)) > 13 &&
        !nearLandmark &&
        !nearBuilding &&
        !(x > -215 && x < -40 && z > 130 && z < 180)
      ) {
        const s = 0.9 + (i % 5) * 0.14;
        dummy.position.set(x, y + 3.5 * s, z);
        dummy.rotation.set(0.05, (i * 0.7) % Math.PI, 0.03);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        palms.push(dummy.matrix.clone());
      }
    }

    // Coastal boulders scattered naturally along the expanded shoreline & headlands (0.2 <= y <= 2.6)
    const boulders: THREE.Matrix4[] = [];
    const bColors: THREE.Color[] = [];
    const rockPalette = [
      new THREE.Color('#b6aea0'),
      new THREE.Color('#9e9689'),
      new THREE.Color('#565b63'),
      new THREE.Color('#6b7078'),
    ];
    for (let i = 0; i < 480; i++) {
      const angle = (i * 137.508 * Math.PI) / 180;
      const radius = 218 + ((i * 41) % 148);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = getTerrainHeight(x, z);
      const nearStrip = Math.abs(x) < 34;
      const nearCross = Math.abs(z + 120) < 18 || Math.abs(z) < 20 || Math.abs(z - 80) < 18;
      const nearRunway = x > -218 && x < -38 && z > 128 && z < 182;
      const nearCanal = x > 60 && Math.abs(z + 95) < 30;
      if (y >= 0.2 && y <= 2.6 && !nearStrip && !nearCross && !nearRunway && !nearCanal && Math.abs(coastRoadOffset(x, z)) > 13) {
        const sx = 1.05 + ((i * 13) % 17) * 0.12;
        const sy = 0.55 + ((i * 7) % 11) * 0.08;
        const sz = 0.95 + ((i * 19) % 15) * 0.11;
        dummy.position.set(x, y + sy * 0.32, z);
        dummy.rotation.set(((i % 5) - 2) * 0.12, (i * 1.13) % (Math.PI * 2), ((i % 3) - 1) * 0.1);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        boulders.push(dummy.matrix.clone());
        bColors.push(rockPalette[i % rockPalette.length]);
      }
    }

    return { palmTransforms: palms, boulderTransforms: boulders, boulderColors: bColors };
  }, []);

  React.useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const unregister: (() => void)[] = [];
    if (trunkRef.current) {
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scl = new THREE.Vector3();
      palmTransforms.forEach((mat, i) => {
        trunkRef.current!.setMatrixAt(i, mat);
        mat.decompose(pos, quat, scl);
        const crowns: THREE.Matrix4[] = [];
        frondRefs.forEach((fRef, fIdx) => {
          if (!fRef.current) return;
          const yaw = (fIdx / 6) * Math.PI * 2 + (i % 3) * 0.5;
          dummy.position.set(pos.x, pos.y + 3.4 * scl.y, pos.z);
          dummy.rotation.set(-0.22, yaw, 0);
          dummy.scale.set(scl.x, scl.y, scl.z);
          dummy.updateMatrix();
          fRef.current.setMatrixAt(i, dummy.matrix);
          crowns[fIdx] = dummy.matrix.clone();
        });
        const pivot = new THREE.Vector3(pos.x, pos.y - 3.5 * scl.y, pos.z);
        const treePos = pos.clone();
        unregister.push(registerWorldSection({
          owner: 'Coastal palm ' + i, label: 'Palm tree', material: 'wood', center: treePos,
          halfSize: new THREE.Vector3(0.49 * scl.x, 3.5 * scl.y, 0.49 * scl.z), hp: 95, maxHp: 95,
          onDamage: (integrity, destroyed) => {
            const tilt = new THREE.Matrix4().makeRotationZ(destroyed ? 1.35 : 0.22 * (1 - integrity));
            tilt.setPosition(pivot.clone().sub(pivot.clone().applyMatrix4(tilt)));
            const trunk = trunkRef.current;
            if (trunk) {
              trunk.setMatrixAt(i, tilt.clone().multiply(mat));
              trunk.instanceMatrix.needsUpdate = true;
            }
            frondRefs.forEach(({ current }, index) => {
              if (!current || !crowns[index]) return;
              current.setMatrixAt(i, tilt.clone().multiply(crowns[index]));
              current.instanceMatrix.needsUpdate = true;
            });
          },
        }));
      });
      trunkRef.current.instanceMatrix.needsUpdate = true;
      frondRefs.forEach((fRef) => {
        if (fRef.current) fRef.current.instanceMatrix.needsUpdate = true;
      });
    }

    if (boulderRef.current) {
      boulderTransforms.forEach((mat, i) => {
        boulderRef.current!.setMatrixAt(i, mat);
        boulderRef.current!.setColorAt(i, boulderColors[i]);
        mat.decompose(dummy.position, dummy.quaternion, dummy.scale);
        unregister.push(registerWorldSection({
          owner: 'Coastal rock ' + i, label: 'Coastal rock', material: 'masonry',
          center: dummy.position.clone(), rotation: dummy.quaternion.clone(), halfSize: dummy.scale.clone().multiplyScalar(0.83),
          hp: 125, maxHp: 125,
          onDamage: (integrity, destroyed) => {
            const rocks = boulderRef.current;
            if (!rocks) return;
            if (destroyed) {
              rocks.setMatrixAt(i, mat.clone().scale(new THREE.Vector3(0, 0, 0)));
              rocks.instanceMatrix.needsUpdate = true;
            } else {
              rocks.setColorAt(i, boulderColors[i].clone().multiplyScalar(0.45 + integrity * 0.55));
              if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
            }
          },
        }));
      });
      boulderRef.current.instanceMatrix.needsUpdate = true;
      if (boulderRef.current.instanceColor) boulderRef.current.instanceColor.needsUpdate = true;
    }
    return () => unregister.forEach((remove) => remove());
  }, [palmTransforms, boulderTransforms, boulderColors]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, palmTransforms.length]} castShadow>
        <cylinderGeometry args={[0.24, 0.52, 7.0, 8]} />
        <meshStandardMaterial
          map={barkMap}
          normalMap={barkNormal}
          bumpMap={barkMap}
          bumpScale={0.22}
          color="#a87c56"
          roughness={0.88}
        />
      </instancedMesh>
      {frondRefs.map((fRef, idx) => (
        <instancedMesh key={idx} ref={fRef} args={[frondGeo, undefined, palmTransforms.length]} castShadow>
          <meshStandardMaterial color={idx % 2 === 0 ? '#3f6212' : '#4d7c0f'} roughness={0.58} side={THREE.DoubleSide} />
        </instancedMesh>
      ))}
      <instancedMesh ref={boulderRef} args={[boulderGeo, undefined, boulderTransforms.length]} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.88} metalness={0.04} />
      </instancedMesh>

    </group>
  );
}

export function ChipCollectibles() {
  const groupRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (!groupRef.current) return;
    groupRef.current.children.forEach((child, idx) => {
      const node = simState.chipNodes[idx];
      if (!node) return;
      child.visible = !node.collected && (!node.isAerial || simState.mode === 'PLANE');
      if (!node.collected) {
        child.rotation.y = t * 1.8 + idx;
        if (!node.isAerial) {
          child.position.y = node.position[1] + Math.sin(t * 2.5 + idx) * 0.35;
        }
      }
    });
  });

  return (
    <group ref={groupRef}>
      {simState.chipNodes.map((c) => (
        <mesh key={c.id} position={c.position}>
          {c.isAerial ? <torusGeometry args={[6.2, 0.42, 8, 28]} /> : <cylinderGeometry args={[1.1, 1.1, 0.32, 16]} />}
          <meshStandardMaterial
            color={c.isAerial ? '#22d3ee' : '#fbbf24'}
            emissive={c.isAerial ? '#06b6d4' : '#f59e0b'}
            emissiveIntensity={1.4}
            metalness={0.6}
            roughness={0.2}
          />
        </mesh>
      ))}
    </group>
  );
}

export function LandmarkBeacons() {
  const beacons=useRef<THREE.Group>(null);
  useFrame(()=>{ if (beacons.current) beacons.current.visible=simState.gameMode==='WORLD_TOUR'; });
  return (
    <group ref={beacons}>
      {LANDMARKS.map((lm) => (
        <mesh key={lm.id} position={[lm.position[0], 115, lm.position[2]]}>
          <cylinderGeometry args={[0.35, 0.35, 220, 8]} />
          <meshBasicMaterial color={lm.color} transparent opacity={0.12} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
