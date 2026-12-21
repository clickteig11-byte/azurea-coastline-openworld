export const DRAW_TIME = .26;
const durations = [1.08, 1.28, 1.35, 1.65, 1.5];

export function newMagazines(specs: readonly { clipSize: number }[]) {
  return {
    capacities: specs.map(spec => spec.clipSize),
    magazines: specs.map(spec => spec.clipSize),
    reloadLeft: 0, drawLeft: 0, previousSlot: 0,
  };
}

type Loadout = ReturnType<typeof newMagazines> & {
  activeWeaponIdx: number;
  ammo: number;
  maxAmmo: number;
};

export function equip(s: Loadout, index: number, animate = true) {
  if (index === s.activeWeaponIdx || !s.capacities[index]) return;
  s.magazines[s.activeWeaponIdx] = s.ammo;
  if (s.drawLeft <= DRAW_TIME / 2) s.previousSlot = s.activeWeaponIdx;
  s.activeWeaponIdx = index;
  s.ammo = s.magazines[index];
  s.maxAmmo = s.capacities[index];
  s.reloadLeft = 0;
  s.drawLeft = animate ? DRAW_TIME : 0;
}

export function startReload(s: Loadout) {
  if (s.drawLeft || s.reloadLeft || s.ammo >= s.maxAmmo) return;
  s.reloadLeft = durations[s.activeWeaponIdx];
}

export function consumeRound(s: Loadout) {
  if (s.drawLeft || s.reloadLeft || s.ammo <= 0) return false;
  if (--s.ammo === 0) startReload(s);
  return true;
}

export function tickMagazine(s: Loadout, dt: number) {
  s.drawLeft = Math.max(0, s.drawLeft - dt);
  if (s.ammo >= s.maxAmmo) s.reloadLeft = 0;
  if (s.reloadLeft > 0) {
    s.reloadLeft = Math.max(0, s.reloadLeft - dt);
    if (!s.reloadLeft) s.ammo = s.maxAmmo;
  } else if (!s.ammo) startReload(s);
}

// Ease both endpoints so the grip rejoins the idle pose without a snap.
function pulse(phase: number) {
  return Math.sin(Math.PI * phase) ** 2;
}

// Zero when idle. The rig needs direction as well as the symmetric view pulse.
export function reloadProgress(s: Loadout) {
  return s.reloadLeft > 0 ? 1 - s.reloadLeft / durations[s.activeWeaponIdx] : 0;
}

export function reloadPose(s: Loadout) {
  return pulse(s.reloadLeft / durations[s.activeWeaponIdx]);
}

export function drawPose(s: Loadout) {
  return pulse(s.drawLeft / DRAW_TIME);
}

export function visibleSlot(s: Loadout) {
  return s.drawLeft > DRAW_TIME / 2 ? s.previousSlot : s.activeWeaponIdx;
}
