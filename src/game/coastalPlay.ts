import * as THREE from 'three';
import { requestGamePointerLock, simState } from './store';
import { soundEngine } from './soundEngine';
import { emitEnvironment } from './worldDamage';
import { getTravelHeight } from './worldMath';
import { capturePostcard, DUCK, PERFORMER, POSTCARDS, PRIZES, PRIZE_LABELS, PRIZE_WHEEL, spinPrizeWheel, type Discovery } from './quirky';

import {
  advanceSkyCombo, applyTurboPad, COASTAL_SCOPES, collectRelic, crossesSkyHoop, crossesTurboPad, FINALE_CONSOLE,
  finaleIsActive, launchFinale, sampleZipline, SKY_HOOPS, SUNBURST_RELICS, TURBO_PADS, ZIPLINES, ZIPLINE_HANG_HEIGHT, ziplineProgress,
  type Point3,
} from './worldActivities';

export const coastalNow = () => performance.now() / 1000;
const coastal = simState.coastal;

export function discover(kind: Discovery['kind'], title: string, detail: string, chips?: number) {
  coastal.discovery = { id: ++coastal.discoveryId, kind, title, detail, chips };
  coastal.discoveryUntil = coastalNow() + 4.6;
  simState.chips += chips ?? 0;
}

export function coastalBurst(kind: typeof coastal.burst.kind, x: number, y: number, z: number) {
  Object.assign(coastal.burst, { kind, x, y, z, until: coastalNow() + 1.45, id: coastal.burst.id + 1 });
}

export function coastalReaction(kind: typeof coastal.reaction.kind, x: number, z: number) {
  Object.assign(coastal.reaction, { kind, x, z, until: kind === 'finale' ? coastal.finale.activeUntil : coastalNow() + 2.8, id: coastal.reaction.id + 1 });
  if (kind === 'emote' && Math.hypot(x - PERFORMER.x, z - PERFORMER.z) < 24) {
    coastalBurst('performer', PERFORMER.x, getTravelHeight(PERFORMER.x, PERFORMER.z) + 1.2, PERFORMER.z);
  }
}

export function quack() {
  const now = coastalNow();
  if (coastal.duckUntil > now) return false;
  coastal.duckUntil = now + 4.5;
  soundEngine.playCoastal('duck');
  discover('duck', 'Sir Quacks-a-Lot', 'A salute from the Lighthouse Channel', DUCK.reward);
  return true;
}

function localPostcard() {
  if (simState.mode !== 'FOOT' || simState.activeRide || simState.gliding || simState.parachuting) return;
  const p = simState.playerPos;
  return POSTCARDS.find(({ x, z, yaw }) => {
    const dx = p.x - x;
    const dz = p.z - z;
    return Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < 3.1 &&
      Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < 2.9 &&
      Math.abs(p.y - getTravelHeight(x, z)) < 1.75;
  });
}

function atPrizeWheel() {
  const p = simState.playerPos;
  return simState.mode === 'FOOT' && !simState.activeRide && Math.hypot(p.x - PRIZE_WHEEL.x, p.z - PRIZE_WHEEL.z) < PRIZE_WHEEL.radius &&
    Math.abs(p.y - getTravelHeight(PRIZE_WHEEL.x, PRIZE_WHEEL.z)) < 2.3;
}

function nearDuck() {
  if (simState.mode === 'PLANE' || simState.activeRide) return false;
  const p = simState.mode === 'BOAT' ? simState.boatPos : simState.mode === 'CAR' ? simState.carPos : simState.playerPos;
  return p.y < 9 && Math.hypot(p.x - DUCK.x, p.z - DUCK.z) < DUCK.radius + 5;
}

function nearbyActivity() {
  if (simState.mode !== 'FOOT' || simState.activeRide || simState.gliding || simState.parachuting) return;
  const p = simState.playerPos;
  const near = (x: number, y: number, z: number, range: number) =>
    Math.abs(p.y - y) < 2.3 && Math.hypot(p.x - x, p.z - z) < range;
  const scope = COASTAL_SCOPES.find(({ x, y, z }) => near(x, y, z, 2.9));
  if (scope) return { kind: 'scope', scope } as const;
  const zipline = ZIPLINES.find(({ start }) => near(start.x, getTravelHeight(start.x, start.z), start.z, 4.1));
  if (zipline) return { kind: 'zipline', zipline } as const;
  const { x, z } = FINALE_CONSOLE;
  if (near(x, getTravelHeight(x, z), z, 4.2)) return { kind: 'finale' } as const;
}

export function closeScope() {
  if (!coastal.scope) return false;
  coastal.scope = null;
  return true;
}

export function stepZipline(dt: number) {
  const ride = coastal.zipline;
  if (!ride) return;
  const line = ZIPLINES.find(({ id }) => id === ride.id)!;
  ride.elapsed += dt;
  const progress = ziplineProgress(ride.elapsed, line.seconds);
  const p = sampleZipline(line, progress * progress * (2 - progress));
  const yaw = Math.atan2(line.end.x - line.start.x, line.end.z - line.start.z);
  if (progress === 1) {
    const first = !coastal.completedZiplines.has(line.id);
    coastal.completedZiplines.add(line.id);
    coastal.zipline = null;
    discover('zipline', 'Zipline Complete', line.name, first ? 250 : undefined);
    soundEngine.playChipPickup(true);
    return { x: line.end.x, y: getTravelHeight(line.end.x, line.end.z) + 0.08, z: line.end.z, yaw };
  }
  return { ...p, y: p.y - ZIPLINE_HANG_HEIGHT, yaw };
}

export function collectNearbyRelic(position: Point3) {
  for (const relic of SUNBURST_RELICS) {
    if (coastal.relics.includes(relic.id) || Math.hypot(position.x - relic.x, position.z - relic.z) > 2.25) continue;
    const y = getTravelHeight(relic.x, relic.z);
    if (Math.abs(position.y - y) > 1.8) continue;
    const result = collectRelic(coastal.relics, relic.id);
    coastal.relics = result.collected;
    coastalBurst('relic', relic.x, y + 1.3, relic.z);
    soundEngine.playActivity('relic');
    discover('relic', `Relics ${result.collected.length}/${SUNBURST_RELICS.length}`,
      result.bonus ? 'Collection complete · Grand bonus' : relic.name, result.chips);
    break;
  }
}

export function flyThroughHoop(from: Point3, to: Point3, now: number) {
  for (const [index, hoop] of SKY_HOOPS.entries()) {
    if (!crossesSkyHoop(hoop, from, to)) continue;
    const result = advanceSkyCombo(coastal.skyCombo, index, now);
    if (!result.chips) continue;
    coastal.skyCombo = result.state;
    coastal.skyBoostUntil = now + 1.8;
    soundEngine.playActivity('hoop', result.multiplier);
    discover('sky', `Sky Hoop ×${result.multiplier}`, hoop.name, result.chips);
    return true;
  }
  return false;
}

export function driveThroughTurboPad(from: Point3, to: Point3, speed: number, now: number) {
  if (now < coastal.turboUntil) return speed;
  for (const pad of TURBO_PADS) {
    if (!crossesTurboPad(pad, from, to)) continue;
    const result = applyTurboPad(coastal.turboReadyAt.get(pad.id) ?? 0, now, speed);
    if (!result.triggered) continue;
    coastal.turboReadyAt.set(pad.id, result.readyAt);
    coastal.turboUntil = now + 1.25;
    soundEngine.playActivity('turbo');
    return result.speed;
  }
  return speed;
}

export function coastalPrompt() {
  if (coastal.scope || coastal.zipline) return;
  const activity = nearbyActivity();
  if (activity?.kind === 'zipline') return 'Ride Zipline';
  if (activity?.kind === 'scope') return 'Look Through Scope';
  if (activity?.kind === 'finale') {
    const now = coastalNow();
    return finaleIsActive(coastal.finale, now) ? 'Grand Finale in progress' :
      now < coastal.finale.readyAt ? 'Finale Console Cooling' : 'Launch Grand Finale';
  }
  const postcard = localPostcard();
  if (postcard && !coastal.postcards.includes(postcard.id)) return 'Capture postcard';
  if (atPrizeWheel()) return coastal.prize ? 'Wheel spinning' : 'Spin prize wheel';
  if (nearDuck()) return 'Greet Sir Quacks-a-Lot';
}

export function interactCoast(emote = false) {
  if (simState.startMenuOpen || simState.controlsOpen || simState.customizerOpen ||
      simState.gameMode !== 'FREE_ROAM' && simState.gameMode !== 'WORLD_TOUR') return false;
  const now = coastalNow();
  if (coastal.zipline) return true;
  if (coastal.scope) return !emote && closeScope();
  const activity = emote ? undefined : nearbyActivity();
  if (activity?.kind === 'scope') {
    coastal.scope = { site: activity.scope, yaw: 0, pitch: 0 };
    simState.playerVel.set(0, 0, 0);
    requestGamePointerLock();
    return true;
  }
  if (activity?.kind === 'zipline') {
    coastal.zipline = { id: activity.zipline.id, elapsed: 0 };
    simState.cameraView = simState.orbitYaw = simState.orbitPitch = 0;
    simState.playerVel.set(0, 0, 0);
    soundEngine.playActivity('zipline', activity.zipline.seconds);
    return true;
  }
  if (activity?.kind === 'finale') {
    const next = launchFinale(coastal.finale, now);
    if (next !== coastal.finale) {
      coastal.finale = next;
      simState.orbitYaw = 0;
      simState.orbitPitch = -0.59;
      simState.playerYaw = Math.PI;
      coastalReaction('finale', FINALE_CONSOLE.x, FINALE_CONSOLE.z);
      discover('finale', 'Wonder Pier Grand Finale', '18 shells over the ocean');
    }
    return true;
  }
  const postcard = localPostcard();
  if (postcard) {
    const next = capturePostcard(coastal.postcards, postcard.id);
    if (next.captured) {
      coastal.postcards = next.collected;
      coastal.flashUntil = now + 0.35;
      coastalReaction('photo', postcard.x, postcard.z);
      soundEngine.playCoastal('photo');
      discover('postcard', 'Postcard Captured', `${next.count}/${POSTCARDS.length} · ${postcard.name}`, next.chips);
      return true;
    }
  }
  if (emote) return false;
  if (atPrizeWheel()) {
    if (!coastal.prize) {
      const prize = spinPrizeWheel();
      coastal.prize = prize;
      coastal.wheelStart = now;
      coastal.wheelFrom = coastal.wheelTo % (2 * Math.PI);
      const slot = PRIZES.indexOf(prize) + 3 * Math.floor(Math.random() * 4);
      coastal.wheelTo = 8 * Math.PI + slot * Math.PI / 6;
      soundEngine.playCoastal('wheel');
    }
    return true;
  }
  if (nearDuck()) {
    quack();
    return true;
  }
  return false;
}

export function completeCoastalPrize() {
  const { prize } = coastal;
  const now = coastalNow();
  if (!prize || now < coastal.wheelStart + PRIZE_WHEEL.duration) return;
  coastal.prize = null;
  const chips = prize === 'jackpot' ? 500 : undefined;
  if (prize === 'speed') coastal.speedUntil = now + 18;
  if (prize === 'neon') coastal.neonUntil = now + 45;
  if (prize === 'jackpot') coastalBurst('jackpot', PRIZE_WHEEL.x, 8.5, PRIZE_WHEEL.z - 8);
  discover('wheel', PRIZE_LABELS[prize],
    prize === 'speed' ? '18 seconds of extra speed' : prize === 'neon' ? '45 seconds of midnight carnival lights' : 'Harbor fireworks', chips);
  soundEngine.playRouletteFanfare();
}

export function strikeDuck(origin: THREE.Vector3, direction: THREE.Vector3, range: number) {
  const center = new THREE.Vector3(DUCK.x, simState.tideOffset + 3.2, DUCK.z);
  const distance = center.clone().sub(origin).dot(direction);
  if (distance < 0 || distance > range || origin.clone().addScaledVector(direction, distance).distanceToSquared(center) > 6.8 ** 2) return;
  quack();
  return Math.max(0, distance - 3.4);
}

export function hydroBoost(index: number, point: THREE.Vector3, yaw = simState.boatYaw) {
  coastal.hydroUntil = coastalNow() + 2.7;
  coastal.hydroRing = index;
  discover('hydro', 'Hydro-Boost Ring', 'Azurea stunt current');
  soundEngine.playCoastal('hydro');
  emitEnvironment('water', point, 1.4, Math.sin(yaw) * 12, Math.cos(yaw) * 12);
}
