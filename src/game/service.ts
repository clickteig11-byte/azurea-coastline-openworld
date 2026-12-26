import { enginePoint } from './airflow';
import { freshAircraftDamage, type simState } from './store';

type VehicleState = Pick<typeof simState, 'mode' | 'carDamage' | 'boatDamage' |
  'aircraftDamage' | 'vehicleHp' | 'vehicleWrecked' | 'planePitch' | 'planeRoll' | 'planeVel' | 'planeSpeed'>;

// Repair only the active vehicle. Other gameplay state belongs to the caller.
export function serviceVehicle(s: VehicleState) {
  if (s.mode === 'FOOT') return 0;
  let missing: number;
  if (s.mode === 'PLANE') {
    const { hull, left, right, state } = s.aircraftDamage;
    missing = 100 - Math.min(hull, left, right);
    if (missing <= 0 && state === 'sound') return 0;
    if (state === 'wrecked') {
      s.planePitch = s.planeRoll = 0;
      s.planeVel.setScalar(0);
      s.planeSpeed = Math.max(0, s.planeSpeed);
    }
    s.aircraftDamage = freshAircraftDamage();
  } else {
    const damage = s.mode === 'CAR' ? s.carDamage : s.boatDamage;
    missing = 100 - damage.hp;
    if (missing <= 0 && !damage.wrecked) return 0;
    damage.hp = 100;
    damage.wrecked = false;
  }
  s.vehicleHp = 100;
  s.vehicleWrecked = false;
  return Math.max(1, Math.ceil(missing));
}

// The lobby writes the requested index before dispatching the selection.
// Use the director's previous index to park the live damage object. Repairs
// (including replacement of aircraftDamage) are saved on the next switch.
export function createFleetDamage() {
  const cars = new Map<number, VehicleState['carDamage']>();
  const boats = new Map<number, VehicleState['boatDamage']>();
  const planes = new Map<number, VehicleState['aircraftDamage']>();
  return (s: VehicleState, kind: 'CAR' | 'BOAT' | 'PLANE', previous: number, next: number) => {
    if (previous === next) return false;
    if (kind === 'PLANE') {
      planes.set(previous, s.aircraftDamage);
      s.aircraftDamage = planes.get(next) ?? freshAircraftDamage();
      s.planeVel.setScalar(0);
      s.planeRoll = 0;
      if (s.mode === kind) {
        s.vehicleHp = s.aircraftDamage.hull;
        s.vehicleWrecked = s.aircraftDamage.state === 'wrecked';
      }
    } else {
      const fleet = kind === 'CAR' ? cars : boats;
      const key = kind === 'CAR' ? 'carDamage' : 'boatDamage';
      fleet.set(previous, s[key]);
      s[key] = fleet.get(next) ?? { hp: 100, wrecked: false };
      if (s.mode === kind) {
        s.vehicleHp = s[key].hp;
        s.vehicleWrecked = s[key].wrecked;
      }
    }
    return true;
  };
}

// Exhaust height, signed longitudinal offset and plume scale.
const exhaust = [
  [1.22,-3.78,2.8], [4.85,-4.6,4], [.78,-4.8,1.9],
  [.86,-4.4,1.9], [1.02,-3.95,2.15], [.62,-2.22,1.95],
  [.32,-1.19,.72], [.58,-3.08,1.35], [.76,-4.2,1.62],
] as const;

// Local height, longitudinal offset (+Z forward), and smoke scale.
const carEngine = [.77,1.38,1.85] as const;
export function engineMount(boat: boolean, index: number) {
  return boat ? exhaust[index] ?? exhaust[0] : carEngine;
}

export function serviceOrigin(s: Pick<typeof simState, 'mode' | 'activeBoatIdx' |
  'carPos' | 'carYaw' | 'boatPos' | 'boatYaw' | 'planePos' | 'activePlaneIdx' | 'planeYaw' | 'planePitch' |
  'planeRoll' | 'aircraftDamage'>, side?: number) {
  if (s.mode === 'PLANE') return enginePoint(s,s.planePos.clone(),side);
  const boat = s.mode === 'BOAT';
  const point = (boat ? s.boatPos : s.carPos).clone();
  const yaw = boat ? s.boatYaw : s.carYaw;
  const [height, offset] = engineMount(boat, s.activeBoatIdx);
  point.x += Math.sin(yaw)*offset;
  point.z += Math.cos(yaw)*offset;
  point.y += height + .09;
  return point;
}
