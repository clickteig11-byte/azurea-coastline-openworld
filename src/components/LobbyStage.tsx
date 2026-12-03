import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LOBBY_THEMES } from '../game/lobbyThemes';
import { createModernConcreteSteelPBR } from './Textures';
import { simState } from '../game/store';

export const lobbyStage = { x: 262, y: 3.4, z: -178, yaw: 1.72 };

// Local bounds include the deck, the concours car and the cantilevered aircraft.
export const lobbyStageBounds = { halfWidth: 10.8, rear: -12, front: 6.9 };

const PIER_PILINGS: [number, number][] = [
  [-8.2, -5.6],
  [0, -5.6],
  [8.2, -5.6],
  [-8.2, 3.6],
  [0, 3.6],
  [8.2, 3.6],
];

const COMPASS_TICKS = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);

export function LobbyStage() {
  const stage = useRef<THREE.Group>(null);
  const keyLightRef = useRef<THREE.PointLight>(null);

  const deckMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const deckSlabMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const brassAccentMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const helipadBeaconMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const balustradeLedMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const targetColor = useMemo(() => new THREE.Color(), []);
  const vitrine = useMemo(() => {
    const { roughnessMap } = createModernConcreteSteelPBR();
    const bronze = new THREE.MeshStandardMaterial({ color: '#987854', metalness: 0.82, roughness: 0.43, roughnessMap });
    const smoke = new THREE.MeshPhysicalMaterial({ color: '#5a7076', metalness: 0.24, roughness: 0.17,
      transparent: true, opacity: 0.28, clearcoat: 1, depthWrite: false });
    return { bronze, smoke };
  }, []);

  useFrame(({ clock }, rawDelta) => {
    if (!stage.current) return;
    stage.current.visible = simState.startMenuOpen;
    if (!simState.startMenuOpen) return;

    const dt = Math.min(0.05, rawDelta);
    const lerpAlpha = 1 - Math.exp(-6.0 * dt);
    const t = clock.elapsedTime;
    const theme = LOBBY_THEMES[simState.lobbyTheme] ?? LOBBY_THEMES.SUNLIT_RIVIERA;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.0);

    if (keyLightRef.current) {
      targetColor.set(theme.keyLightColor);
      keyLightRef.current.color.lerp(targetColor, lerpAlpha);
      keyLightRef.current.intensity = THREE.MathUtils.lerp(
        keyLightRef.current.intensity,
        theme.keyLightIntensity * 0.9,
        lerpAlpha
      );
    }

    if (deckMatRef.current) {
      targetColor.set(theme.terraceDeckColor);
      deckMatRef.current.color.lerp(targetColor, lerpAlpha);
    }
    if (deckSlabMatRef.current) {
      targetColor.set(theme.terraceDeckColor).multiplyScalar(0.82);
      deckSlabMatRef.current.color.lerp(targetColor, lerpAlpha);
    }

    if (brassAccentMatRef.current) {
      targetColor.set(theme.terraceAccentColor);
      brassAccentMatRef.current.emissive.lerp(targetColor, lerpAlpha);
      brassAccentMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        brassAccentMatRef.current.emissiveIntensity,
        theme.carLightsOn ? 0.55 + pulse * 0.15 : 0.18,
        lerpAlpha
      );
    }

    if (helipadBeaconMatRef.current) {
      helipadBeaconMatRef.current.emissiveIntensity = theme.carLightsOn
        ? 1.6 + pulse * 0.8
        : 0.45;
    }

    if (balustradeLedMatRef.current) {
      targetColor.set(theme.terraceAccentColor);
      balustradeLedMatRef.current.emissive.lerp(targetColor, lerpAlpha);
      balustradeLedMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        balustradeLedMatRef.current.emissiveIntensity,
        theme.carLightsOn ? 1.15 : 0.22,
        lerpAlpha
      );
    }
  });

  return (
    <group
      ref={stage}
      position={[lobbyStage.x, lobbyStage.y, lobbyStage.z]}
      rotation={[0, lobbyStage.yaw, 0]}
      visible={false}
    >
      {/* Concrete Marina Pier Caissons into Ocean Floor */}
      {PIER_PILINGS.map(([px, pz], idx) => (
        <mesh key={idx} position={[px, -4.6, pz]} receiveShadow>
          <cylinderGeometry args={[0.46, 0.54, 9.2, 10]} />
          <meshStandardMaterial color="#646e78" roughness={0.86} metalness={0.1} />
        </mesh>
      ))}

      {/* Main Architectural Travertine & Teak Waterfront Promenade */}
      <mesh position={[0, -0.32, 0]} receiveShadow>
        <boxGeometry args={[2 * lobbyStageBounds.halfWidth, 0.6, 2 * lobbyStageBounds.front]} />
        <meshStandardMaterial ref={deckSlabMatRef} color="#949da6" roughness={0.76} metalness={0.1} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} position={[(i - 5.5) * 1.76, -0.014, 0]} receiveShadow>
          <boxGeometry args={[1.72, 0.028, 13.4]} />
          <meshStandardMaterial
            ref={i === 6 ? deckMatRef : undefined}
            color={i % 2 === 0 ? '#c5ccd2' : '#b7c0c7'}
            roughness={0.78}
            metalness={0.08}
          />
        </mesh>
      ))}

      {/* Teak Harbor Boardwalk Apron Strip along Balustrade */}
      <mesh position={[0, 0.008, -5.75]} receiveShadow>
        <boxGeometry args={[20.8, 0.024, 1.45]} />
        <meshStandardMaterial color="#7c5637" roughness={0.74} metalness={0.06} />
      </mesh>

      {/* 1. CENTER STATION: Architectural Basalt & Brushed-Brass Compass Rose Medallion (No Fortnite Hologram) */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.018, 0]} receiveShadow>
          <cylinderGeometry args={[1.78, 1.88, 0.044, 36]} />
          <meshStandardMaterial color="#18202c" metalness={0.62} roughness={0.34} />
        </mesh>
        <mesh position={[0, 0.042, 0]} receiveShadow>
          <cylinderGeometry args={[1.52, 1.54, 0.016, 36]} />
          <meshStandardMaterial color="#222d3d" metalness={0.48} roughness={0.42} />
        </mesh>
        {/* Outer & Inner Inlaid Champagne-Brass Compass Rings */}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.052, 0]}>
          <torusGeometry args={[1.56, 0.028, 8, 48]} />
          <meshStandardMaterial
            ref={brassAccentMatRef}
            color="#e5c384"
            emissive="#fb923c"
            emissiveIntensity={0.24}
            metalness={0.86}
            roughness={0.22}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.052, 0]}>
          <torusGeometry args={[0.92, 0.016, 8, 36]} />
          <meshStandardMaterial color="#d4af6a" metalness={0.85} roughness={0.26} />
        </mesh>
        {/* 16 Radial Brass Compass Degree Ticks */}
        {COMPASS_TICKS.map((angle, idx) => {
          const major = idx % 4 === 0;
          const r = major ? 1.24 : 1.36;
          return (
            <mesh
              key={idx}
              position={[Math.sin(angle) * r, 0.052, Math.cos(angle) * r]}
              rotation={[0, angle, 0]}
            >
              <boxGeometry args={[major ? 0.065 : 0.032, 0.01, major ? 0.46 : 0.22]} />
              <meshStandardMaterial color="#e5c384" metalness={0.88} roughness={0.22} />
            </mesh>
          );
        })}
      </group>

      {/* 2. RIGHT FORECOURT STATION: Obsidian & Brass Concours Supercar Turntable ([2.95, 0.02, -3.15]) */}
      <group position={[2.95, 0.015, -3.15]}>
        <mesh receiveShadow>
          <cylinderGeometry args={[2.55, 2.68, 0.055, 36]} />
          <meshStandardMaterial color="#121822" metalness={0.76} roughness={0.24} />
        </mesh>
        <mesh position={[0, 0.032, 0]} receiveShadow>
          <cylinderGeometry args={[2.28, 2.3, 0.015, 36]} />
          <meshStandardMaterial color="#1c2533" metalness={0.68} roughness={0.28} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.042, 0]}>
          <torusGeometry args={[2.36, 0.026, 8, 48]} />
          <meshStandardMaterial color="#e5c384" metalness={0.86} roughness={0.22} />
        </mesh>
      </group>

      {/* 3. LEFT-REAR OVERLOOK STATION: Cantilevered Octagonal Helipad & Aviation Apron ([-3.85, 0.16, -5.65]) */}
      <group position={[-3.85, 0.12, -5.65]}>
        <mesh receiveShadow>
          <cylinderGeometry args={[3.15, 3.35, 0.22, 8]} />
          <meshStandardMaterial color="#1e2631" roughness={0.68} metalness={0.28} />
        </mesh>
        {/* Painted Gold Helipad Circle & 'H' Insignia */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.115, 0]}>
          <ringGeometry args={[2.15, 2.32, 32]} />
          <meshStandardMaterial color="#e5c384" roughness={0.45} metalness={0.35} />
        </mesh>
        <mesh position={[-0.55, 0.116, 0]}>
          <boxGeometry args={[0.24, 0.01, 1.45]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[0.55, 0.116, 0]}>
          <boxGeometry args={[0.24, 0.01, 1.45]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.116, 0]}>
          <boxGeometry args={[1.1, 0.01, 0.24]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        {/* 6 Perimeter Helipad Amber Deck Beacons */}
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i * Math.PI) / 3 + Math.PI / 6;
          return (
            <mesh key={i} position={[Math.cos(a) * 2.78, 0.14, Math.sin(a) * 2.78]}>
              <cylinderGeometry args={[0.09, 0.11, 0.06, 8]} />
              <meshStandardMaterial
                ref={i === 0 ? helipadBeaconMatRef : undefined}
                color="#fb923c"
                emissive="#f97316"
                emissiveIntensity={1.2}
                roughness={0.25}
              />
            </mesh>
          );
        })}
      </group>

      {/* 4. RIGHT-REAR WATERLINE STATION: Floating Teak Marina Yacht Slip & Mooring Jetty ([4.8, -1.92, -7.2]) */}
      <group position={[4.85, 0.43 - lobbyStage.y, -6.95]}>
        <mesh receiveShadow>
          <boxGeometry args={[5.4, 0.24, 2.2]} />
          <meshStandardMaterial color="#6e4c30" roughness={0.78} metalness={0.08} />
        </mesh>
        {/* Stainless Mooring Bollards */}
        {[-2.1, 0, 2.1].map((bx) => (
          <mesh key={bx} position={[bx, 0.24, -0.82]}>
            <cylinderGeometry args={[0.08, 0.1, 0.28, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
          </mesh>
        ))}
      </group>

      <group position={[-2.52, 0.02, -1.95]} rotation-y={0.42} name="Expedition display vitrine">
        {[-0.62, 0.62].map((x) => (
          <mesh key={x} position={[x, 0.25, 0]} material={vitrine.bronze} castShadow receiveShadow>
            <boxGeometry args={[0.095, 0.48, 0.56]} />
          </mesh>
        ))}
        <mesh position={[0, 0.485, 0]} material={vitrine.bronze} castShadow receiveShadow>
          <boxGeometry args={[1.77, 0.105, 0.86]} />
        </mesh>
        <mesh position={[0, 0.55, 0]} receiveShadow>
          <boxGeometry args={[1.62, 0.025, 0.73]} />
          <meshStandardMaterial color="#24312f" roughness={0.95} />
        </mesh>
        {[-0.36, 0.36].map((z) => (
          <mesh key={z} position={[0, 0.565, z]}>
            <boxGeometry args={[1.58, 0.008, 0.012]} />
            <meshStandardMaterial color="#d8b57a" emissive="#d4a270" emissiveIntensity={0.89} />
          </mesh>
        ))}
        <mesh position={[-0.38, 0.59, -0.03]} rotation-y={0.17} material={vitrine.bronze}>
          <boxGeometry args={[0.47, 0.046, 0.45]} />
        </mesh>
        <mesh position={[-0.38, 0.627, -0.03]} rotation-y={0.17}>
          <cylinderGeometry args={[0.13, 0.14, 0.035, 28]} />
          <meshStandardMaterial color="#7b9b9e" metalness={0.49} roughness={0.2} />
        </mesh>
        {[0, 1, 2].map((index) => <mesh key={index} position={[0.31 + index * 0.04, 0.587 + index * 0.015, index * -0.02]}
          rotation-y={-0.11 - index * 0.07}>
          <boxGeometry args={[0.5, 0.015, 0.31]} />
          <meshStandardMaterial color={index === 2 ? '#d3c095' : '#70796c'} roughness={0.91} />
        </mesh>)}
        <mesh position={[0, 0.645, 0]} material={vitrine.smoke}>
          <boxGeometry args={[1.71, 0.185, 0.79]} />
        </mesh>
        {[-0.38, 0.38].map((z) => <mesh key={z} position={[0, 0.746, z]} material={vitrine.bronze}>
          <boxGeometry args={[1.72, 0.026, 0.027]} />
        </mesh>)}
      </group>

      {/* Coastal Glass & Bronze Balustrade along Water's Edge */}
      <mesh position={[0, 0.9, -6.55]}>
        <boxGeometry args={[20.8, 0.08, 0.12]} />
        <meshStandardMaterial color="#273240" metalness={0.72} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.04, -6.48]}>
        <boxGeometry args={[20.4, 0.045, 0.065]} />
        <meshStandardMaterial
          ref={balustradeLedMatRef}
          color="#fde68a"
          emissive="#fb923c"
          emissiveIntensity={0.32}
          roughness={0.24}
        />
      </mesh>
      {Array.from({ length: 9 }, (_, i) => (
        <group key={i} position={[(i - 4) * 2.48, 0, -6.55]}>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[0.08, 0.9, 0.12]} />
            <meshStandardMaterial color="#273240" metalness={0.62} roughness={0.35} />
          </mesh>
          {i < 8 && (
            <mesh position={[1.24, 0.44, 0]}>
              <boxGeometry args={[2.38, 0.74, 0.022]} />
              <meshPhysicalMaterial
                color="#bae6fd"
                transparent
                opacity={0.13}
                roughness={0.12}
                metalness={0.1}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>
      ))}

      {/* Single Lightweight Stage Key Light (avoids multi-light fragment shader throttling) */}
      <pointLight
        ref={keyLightRef}
        position={[2.4, 3.8, 3.2]}
        color="#fff1d8"
        intensity={12}
        distance={15}
        decay={2}
      />
    </group>
  );
}
