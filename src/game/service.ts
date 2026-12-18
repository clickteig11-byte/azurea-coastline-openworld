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
