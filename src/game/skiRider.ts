import { MathUtils, type Object3D } from 'three';
import { animateHumanoid, plantSkiFeet, type HumanoidRig } from './humanoid';
import { holdBars } from './grip';

// Shorter arms on the dock visitor require a spot 7 cm farther up the saddle.
export const MANTA_SEAT_Z = -.245;
export const REPLAY_SEAT_Z = MANTA_SEAT_Z + .07;

// Solve contacts last so the suspension travel never pulls the hands or feet off.
export function poseSkiRider(rig: HumanoidRig, hull: Object3D, dt: number, time: number,
  speed: number, bank: number, impact = 0, brace = 0) {
  animateHumanoid(rig, { dt, time, phase: 0, speed, lateral: bank, ridePose: 'JET_SKI', brace });
  rig.wrapper.position.y += .077 * MathUtils.smoothstep(Math.abs(speed), 4, 28) - .06 * impact;
  rig.wrapper.position.y -= .046*Math.abs(brace);
  rig.wrapper.position.z += .032*Math.abs(brace);
  plantSkiFeet(rig, hull);
  holdBars(rig, hull);
}

// Fast compression followed by a slower return. Signed for stern impacts.
export function fenderBrace(speed:number,age:number){
  return Math.sign(speed)*MathUtils.smoothstep(Math.abs(speed),3,21)
    *MathUtils.smoothstep(age,0,.085)*(1-MathUtils.smoothstep(age,.085,.5));
}
