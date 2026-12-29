import { MathUtils, type Object3D } from 'three';
import { animateHumanoid, plantSkiFeet, type HumanoidRig } from './humanoid';
import { holdBars } from './grip';

// Shorter arms on the dock visitor require a spot 7 cm farther up the saddle.
export const MANTA_SEAT_Z = -.245;
export const REPLAY_SEAT_Z = MANTA_SEAT_Z + .07;

// Solve contacts last so the suspension travel never pulls the hands or feet off.
export function poseSkiRider(rig: HumanoidRig, hull: Object3D, dt: number, time: number,
  speed: number, bank: number, impact = 0) {
  animateHumanoid(rig, { dt, time, phase: 0, speed, lateral: bank, ridePose: 'JET_SKI' });
  rig.wrapper.position.y += .077 * MathUtils.smoothstep(Math.abs(speed), 4, 28) - .06 * impact;
  plantSkiFeet(rig, hull);
  holdBars(rig, hull);
}
