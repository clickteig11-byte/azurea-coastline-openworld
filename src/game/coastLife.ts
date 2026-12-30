// Surf Village boardwalk and the two fishing jetties. Heights are measured
// at the top of the deck, in the same world units used by getTravelHeight.
export const SURF_DESTINATION = {
  id: 'surfvillage', shortLabel: 'Surf Village', menuLabel: 'Surf Village',
  fullTitle: 'Surf Village & Casa Sol', cityBadge: 'NORTH BAY',
  note: 'Tour a furnished villa on the west boardwalk. Visit the gelato stand or cross to the taco bar.',
  color: '#fac775', forceMode: 'FOOT', x: -68, z: -457,
  spawnCarX: -5, spawnCarZ: -456, spawnFootX: -42, spawnFootZ: -457,
} as const;

export const VILLA = { x: -68, y: 4.81, z: -457, price: 3200 };
export const FISHING = {
  marina: { x: 96, y: 1.3, z: 328, floatX: 97, floatZ: 340, name: 'Marina Bay', fish: ['Silver pompano', 'Red drum'] },
  solis: { x: 502, y: 3.05, z: 339, floatX: 524, floatZ: 337.7, name: 'Solis Jetty', fish: ['Yellowtail snapper', 'Blue runner'] },
} as const;
export type Jetty = keyof typeof FISHING;
export const ACCENTS = [
  { name: 'Lagoon', color: '#268488' },
  { name: 'Coral', color: '#df6644' },
  { name: 'Citrine', color: '#e3a633' },
] as const;

const stalls = {
  gelato: { x: -42.6, z: -451, item: 'Lemon gelato', price: 65, effect: '30s speed boost' },
  tacos: { x: 41.6, z: -449, item: 'Baja fish tacos', price: 95, effect: 'Full health + 40s speed boost' },
  surf: { x: -42.6, z: -487, item: 'Pier light show', price: 120, effect: '2 min of neon on Wonder Pier' },
};
export type Activity = Jetty | keyof typeof stalls | 'deed' | 'bed' | 'palette';

export function villageSurface(x: number, z: number, feetY: number) {
  if (x < -79 || x > -48 || Math.abs(z - VILLA.z) > 9) return -Infinity;
  if (x > -58 && Math.abs(z - VILLA.z) > 1.75) return -Infinity;
  return feetY >= VILLA.y - 0.72 ? VILLA.y : -Infinity;
}

export function nearActivity({x,y,z}: {x: number; y: number; z: number}): Activity | null {
  if (Math.abs(x - 96) < 2.1 && z >= 324 && z <= 330 && Math.abs(y - 1.3) < 0.85) return 'marina';
  if (Math.abs(z - 339) < 2.65 && x >= 499 && x <= 506 && Math.abs(y - 3.05) < 0.85) return 'solis';
  if (Math.abs(y - VILLA.y) > 1 || Math.abs(z + 465) > 27) return null;
  for (const key of ['gelato','tacos','surf'] as const) {
    if (Math.hypot(x - stalls[key].x, z - stalls[key].z) < 3.15) return key;
  }
  if (x >= -63 && x <= -57 && Math.abs(z - VILLA.z) <= 3.2) return 'deed';
  if (x >= -73 && x < -67 && z >= -463 && z < -459) return 'bed';
  if (x >= -69 && x < -63 && z > -455 && z < -451) return 'palette';
  return null;
}

interface RecordBook {
  owned: boolean;
  palette: number;
  fish: string[];
}
export function readBook(raw: string | null): RecordBook {
  const ids = [...FISHING.marina.fish, ...FISHING.solis.fish];
  try {
    const data = JSON.parse(raw ?? '{}');
    return {
      owned: data.owned === true,
      palette: Number.isInteger(data.palette) && ACCENTS[data.palette] ? data.palette : 0,
      fish: ids.filter(id => Array.isArray(data.fish) && data.fish.includes(id)),
    };
  } catch { return { owned: false, palette: 0, fish: [] }; }
}

interface Wallet { chips: number; playerHp: number; coastal: { speedUntil: number; neonUntil: number } }
export type Prompt = { label: string; detail: string; action?: string; bite?: boolean };
export type Effect = 'catch' | 'bite' | 'cast' | 'line' | 'splash' | 'sale' | 'rest' | 'decor' | 'miss';

// All time values use performance.now()/1000. Never accumulate time by
// adding rendered frames; a bite should last just as long on mobile.
export class CoastActivities {
  book: RecordBook;
  place: Activity | null = null;
  landed: { site: Jetty; time: number } | null = null;
  cast: { site: Jetty; start: number; biteAt: number; striking: boolean; released?: boolean; wet?: boolean } | null = null;
  private confirmUntil = 0;
  private notice: (Prompt & { until: number }) | null = null;

  constructor(book = readBook(null)) { this.book = book; }

  private show(now: number, label: string, detail: string) {
    this.notice = { label, detail, until: now + 2.25 };
  }

  tick(site: Activity | null, now: number): Effect | undefined {
    if (this.place !== site) {
      this.place = site;
      this.landed = this.cast = this.notice = null;
      this.confirmUntil = 0;
    }
    if (this.landed && now >= this.landed.time + .45) this.landed = null;
    if (this.notice && now >= this.notice.until) this.notice = null;
    if (this.cast && now >= this.cast.biteAt + 1.35) {
      this.cast = null;
      this.show(now, 'The fish got away', 'Reel in as soon as the float dips');
      return 'miss';
    }
    if (this.cast && now >= this.cast.biteAt && !this.cast.striking) {
      this.cast.striking = true;
      return 'bite';
    }
    if (this.cast && !this.cast.striking) {
      const age=now-this.cast.start;
      if (!this.cast.wet && age>=CAST_LANDING) {
        this.cast.wet=this.cast.released=true;
        return 'splash';
      }
      if (!this.cast.released && age>=CAST_RELEASE) {
        this.cast.released=true;
        return 'line';
      }
    }
  }

  prompt(now: number, chips: number): Prompt | null {
    if (!this.place) return null;
    if (this.notice) return this.notice;
    const key = this.place;
    if (key === 'marina' || key === 'solis') {
      const { name, fish } = FISHING[key];
      const count = fish.filter(id => this.book.fish.includes(id)).length;
      if (this.cast?.striking) return { label: 'Reel in!', detail: name + ' · Fish on the line', action: 'Reel', bite: true };
      if (this.cast) return { label: 'Wait for a bite…', detail: name + ' · Watch the float' };
      return { label: 'Cast a line', detail: name + ' · ' + count + '/2 caught here · ' +
        (count === 2 && this.book.fish.length < 4 ? (key === 'marina' ? 'Try Solis Jetty' : 'Try Marina Bay') : 'Catch all 4 for +600'), action: 'Cast' };
    }
    if (key === 'bed' || key === 'palette' || key === 'deed') {
      if (!this.book.owned) {
        const price = VILLA.price.toLocaleString('en-US');
        const confirm = now < this.confirmUntil;
        return { label: confirm ? 'Confirm purchase · ' + price + ' chips' : 'Casa Sol · ' + price + ' chips',
          detail: confirm ? 'Press again to buy · Walk away to cancel' : 'Free tour · ' + chips.toLocaleString('en-US') + ' chips available',
          action: confirm ? 'Confirm' : 'Buy' };
      }
      if (key === 'bed') return { label: 'Rest at home', detail: 'Restore health + 90s speed boost', action: 'Rest' };
      if (key === 'palette') return { label: 'Change décor', detail: 'Casa Sol · ' + ACCENTS[this.book.palette].name, action: 'Change' };
      return { label: 'Casa Sol · Home', detail: 'Rest by the bed or restyle the lounge' };
    }
    const {item, price, effect} = stalls[key];
    return { label: item + ' · ' + price + ' chips', detail: effect, action: 'Buy' };
  }

  interact(state: Wallet, now: number, roll = Math.random()): Effect | undefined {
    const key = this.place;
    if (!key || this.notice) return;
    if (key === 'marina' || key === 'solis') {
      if (!this.cast) {
        this.cast = { site: key, start: now, biteAt: now + 1.8 + roll * 2.4, striking: false };
        return 'cast';
      }
      const delay = now - this.cast.biteAt;
      if (delay < 0 || delay >= 1.35) return;
      this.cast = null;
      this.landed = { site: key, time: now };
      const quick = delay <= 0.58;
      const fish = FISHING[key].fish[quick ? 1 : 0];
      const fresh = !this.book.fish.includes(fish);
      if (fresh) this.book.fish.push(fish);
      const complete = fresh && this.book.fish.length === 4;
      const reward = (quick ? 180 : 120) + (fresh ? 100 : 0) + (complete ? 600 : 0);
      state.chips += reward;
      this.show(now, fish + ' · +' + reward, complete ? 'All 4 species · Includes 600 bonus' :
        fresh ? 'New catch · ' + this.book.fish.length + '/4 species' :
        quick ? 'Reel later to catch another species' : 'Reel faster to catch another species');
      return 'catch';
    }
    if (key === 'bed' || key === 'palette' || key === 'deed') {
      if (!this.book.owned) {
        if (state.chips < VILLA.price) {
          this.show(now, 'Need ' + (VILLA.price - state.chips) + ' more chips', 'Fish at Marina Bay or Solis Jetty');
          return;
        }
        if (now >= this.confirmUntil) { this.confirmUntil = now + 4; return; }
        state.chips -= VILLA.price;
        this.book.owned = true;
        this.show(now, 'Casa Sol is yours', 'Rest by the bed or restyle the lounge');
        return 'sale';
      }
      if (key === 'palette') {
        this.book.palette = (this.book.palette + 1) % ACCENTS.length;
        this.show(now, 'Décor updated', ACCENTS[this.book.palette].name);
        return 'decor';
      }
      if (key === 'bed') {
        state.playerHp = 100;
        state.coastal.speedUntil = Math.max(state.coastal.speedUntil, now + 90);
        this.show(now, 'Refreshed', 'Full health + 90s speed boost');
        return 'rest';
      }
      return;
    }
    const { item, price, effect } = stalls[key];
    if (state.chips < price) { this.show(now, 'Not enough chips', 'Fish at Marina Bay or Solis Jetty'); return; }
    state.chips -= price;
    if (key === 'surf') state.coastal.neonUntil = Math.max(now, state.coastal.neonUntil) + 120;
    else {
      state.coastal.speedUntil = Math.max(now, state.coastal.speedUntil) + (key === 'tacos' ? 40 : 30);
      if (key === 'tacos') state.playerHp = 100;
    }
    this.show(now, item, effect);
    return 'sale';
  }
}

// Animate on the same clock as the bite window, even when rendering stalls.
const CAST_RELEASE=.42, CAST_LANDING=.98;
export function castMotion(age: number, biteAge: number) {
  const ease = (t: number) => {
    const u = Math.max(0, Math.min(1, t));
    return u*u*(3-2*u);
  };
  const grip = ease(age / .28);
  const flight = ease((age - CAST_RELEASE) / (CAST_LANDING - CAST_RELEASE));
  const strike = ease(biteAge / .16);
  const angle = .46 - .48*ease((age-.16)/.24) + 1.21*ease((age-.4)/.28)
    - .23*ease((age-.68)/.34) + .03*Math.sin(age*3)
    + strike*(.19 + .07*Math.sin(biteAge*19));
  return { grip, flight, angle, strike };
}

export function reelMotion(elapsed: number) {
  const u = Math.min(1, Math.max(0, elapsed / .45));
  const pull = u*u*(3-2*u);
  return { grip: 1, angle: 1.15 - .72*pull, flight: 1-pull, strike: 0 };
}
