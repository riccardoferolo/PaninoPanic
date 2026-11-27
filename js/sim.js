import {
  ROOM, TIMING, SLOTS, SOURCES, TRAY_RACK, TRASH, REGISTER, SWITCHES, DOOR, DELIVERY_SPOTS, QUEUE_SPOTS, WAIT_SPOTS,
  AISLE_Z, EXIT_WAYPOINT, TABLES, NAMES, CUSTOMER_TYPES, UNLOCKS, SPECIALS, UPGRADES, REVIEWS,
  itemAccepts, trayKey, sortContents, orderPrice, unlockedFor, dayTarget, COLLIDERS,
} from './data.js';

export const SLOT_MAP = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
export const SEAT_MAP = {};
for (const t of TABLES) for (const s of t.seats) SEAT_MAP[s.id] = { ...s, table: t.id };
const SOURCE_MAP = Object.fromEntries(SOURCES.map((s) => [s.id, s]));
const FIRE_STATIONS = { grill: ['grill1', 'grill2', 'grill3'], fryer: ['fryer1', 'fryer2'] };
const OUTSIDE = { x: DOOR.x, z: 9.5 };

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const dist2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;

export function lvl(state, id) {
  return state.upgrades[id] || 0;
}

export function createState() {
  return {
    phase: 'lobby', phaseTime: 0, t: 0, day: 0, money: 0, dayEarned: 0, target: 0, strikes: 0,
    lights: false, power: false, open: false, special: 'none',
    upgrades: {}, items: {}, slots: {}, stock: {}, trays: 5, customers: [], queue: [],
    tables: {}, dirt: [], fires: { grill: null, fryer: null }, tickets: [],
    combo: { n: 0, last: -99 }, events: [], players: {}, nextId: 1, evId: 0,
    stats: null, totals: { served: 0, lost: 0, days: 0, earned: 0 }, summary: null,
    spawnT: 5, specialT: {},
  };
}

export class Sim {
  constructor(state) {
    this.s = state || createState();
  }

  id(prefix) {
    return prefix + this.s.nextId++;
  }

  event(type, text, extra = {}) {
    this.s.events.push({ id: ++this.s.evId, type, text, ...extra });
    if (this.s.events.length > 30) this.s.events.splice(0, this.s.events.length - 30);
  }

  nPlayers() {
    return Math.max(1, Object.keys(this.s.players).length);
  }

  addPlayer(pid, name, color) {
    if (!this.s.players[pid]) this.s.players[pid] = { name, color, x: 0, z: -5, y: 1.6, yaw: 0, held: null };
    else Object.assign(this.s.players[pid], { name, color });
  }

  removePlayer(pid) {
    const p = this.s.players[pid];
    if (!p) return;
    if (p.held && this.s.items[p.held]) this.s.items[p.held].loc = { t: 'floor', x: p.x, z: p.z };
    delete this.s.players[pid];
  }

  updatePlayer(pid, pos) {
    const p = this.s.players[pid];
    if (!p) return;
    p.x = pos.x; p.z = pos.z; p.y = pos.y; p.yaw = pos.yaw;
  }

  newItem(kind, props = {}) {
    const it = { id: this.id('i'), kind, ...props };
    if (kind === 'patty' || kind === 'fries') it.cook = it.cook || 0;
    if (kind === 'lettuce' || kind === 'tomato') it.chop = it.chop || 0;
    if (kind === 'cup') it.fill = it.fill || 0;
    if (kind === 'tray') { it.contents = it.contents || []; it.dirty = !!it.dirty; it.wash = 0; }
    this.s.items[it.id] = it;
    return it;
  }

  placeInSlot(item, slotId) {
    item.loc = { t: 'slot', id: slotId };
    this.s.slots[slotId] = item.id;
  }

  detach(item) {
    const s = this.s;
    if (!item.loc) return;
    if (item.loc.t === 'slot' && s.slots[item.loc.id] === item.id) s.slots[item.loc.id] = null;
    if (item.loc.t === 'player' && s.players[item.loc.id]) s.players[item.loc.id].held = null;
    item.loc = null;
  }

  giveTo(pid, item) {
    this.detach(item);
    item.loc = { t: 'player', id: pid };
    this.s.players[pid].held = item.id;
  }

  deleteItem(item) {
    this.detach(item);
    delete this.s.items[item.id];
  }

  startGame() {
    const s = this.s;
    s.day = 0; s.money = 0; s.strikes = 0; s.upgrades = {}; s.items = {}; s.slots = {}; s.trays = 5;
    s.totals = { served: 0, lost: 0, days: 0, earned: 0 };
    s.hints = {};
    for (const sl of SLOTS) s.slots[sl.id] = null;
    for (const t of TABLES) { s.tables[t.id] = { chairsUp: true, dirty: false, clean: 0 }; for (const se of t.seats) s.slots[se.id] = null; }
    for (const src of SOURCES) s.stock[src.give] = 8;
    this.placeInSlot(this.newItem('mop'), 'mopHook');
    this.placeInSlot(this.newItem('ext'), 'extHook');
    for (const p of Object.values(s.players)) p.held = null;
    this.nextDay();
  }

  nextDay() {
    const s = this.s;
    s.day++;
    s.phase = 'prep';
    s.phaseTime = TIMING.prepTime;
    s.lights = false; s.power = false; s.open = false;
    s.customers = []; s.queue = []; s.tickets = []; s.fires = { grill: null, fryer: null };
    s.combo = { n: 0, last: -99 };
    s.dayEarned = 0;
    s.closedOut = false;
    s.ticketNum = 0;
    s.target = dayTarget(s.day, this.nPlayers());
    s.stats = { served: 0, lost: 0, tips: 0, burnt: 0, wasted: 0, fines: 0, bonus: 0, slips: 0 };
    s.summary = null;
    for (const id in s.items) {
      const it = s.items[id];
      if (it.loc && it.loc.t === 'cust') { this.deleteItem(it); s.trays++; }
      if (it.loc && it.loc.t === 'air') it.loc = { t: 'floor', x: it.loc.x, z: it.loc.z };
    }
    for (const t of TABLES) s.tables[t.id].chairsUp = true;
    const nd = s.day === 1 ? 4 : 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < nd; i++) this.addDirt('dirt');
    this.deliver(s.day === 1 ? 2 : 4);
    const options = SPECIALS.filter((sp) => sp.fromDay <= s.day);
    s.special = s.day < 2 ? 'none' : (Math.random() < 0.3 ? 'none' : pick(options).id);
    s.specialT = {};
    s.spawnT = 3;
    const sp = SPECIALS.find((x) => x.id === s.special);
    const unlock = UNLOCKS.find((u) => u.day === s.day);
    this.event('day', `Giorno ${s.day}`, { sub: sp ? sp.title : '' });
    if (unlock) this.event('unlock', unlock.text);
    if (sp && sp.id !== 'none') this.event('toast', `Oggi: ${sp.title} — ${sp.text}`);
    this.event('toast', 'Prepara il locale, poi gira il cartello APERTO sulla porta!');
  }

  deliver(n) {
    const s = this.s;
    const unl = unlockedFor(s.day);
    const kinds = SOURCES.map((x) => x.give).filter((g) => g === 'cup' ? unl.has('drink') : unl.has(g));
    const used = new Set(Object.values(s.items).filter((i) => i.kind === 'box' && i.loc && i.loc.t === 'floor').map((i) => `${i.loc.x},${i.loc.z}`));
    for (let i = 0; i < n; i++) {
      kinds.sort((a, b) => s.stock[a] - s.stock[b] + (Math.random() - 0.5) * 3);
      const spot = DELIVERY_SPOTS.find((d) => !used.has(`${d.x},${d.z}`));
      if (!spot) break;
      used.add(`${spot.x},${spot.z}`);
      const box = this.newItem('box', { content: kinds[i % Math.min(kinds.length, 3)] });
      box.loc = { t: 'floor', x: spot.x, z: spot.z };
    }
  }

  randomFloor() {
    for (let k = 0; k < 40; k++) {
      let x, z;
      const r = Math.random();
      if (r < 0.6) { x = rand(-9, 9.3); z = rand(0.3, 7.4); } else if (r < 0.8) { x = rand(-8.5, 8.5); z = rand(-6.3, -5.0); } else { x = rand(-8.5, 6.5); z = rand(-3.0, -1.9); }
      if (TABLES.some((t) => Math.abs(t.x - x) < 1.3 && Math.abs(t.z - z) < 0.8)) continue;
      if (this.s.dirt.some((d) => dist2(d.x, d.z, x, z) < 1.5)) continue;
      return { x, z };
    }
    return { x: rand(-5, 5), z: rand(1, 6) };
  }

  addDirt(kind, at) {
    if (this.s.dirt.length >= 10) return;
    const p = at || this.randomFloor();
    this.s.dirt.push({ id: this.id('d'), kind, x: p.x, z: p.z, hp: 1, r: kind === 'puddle' ? 0.75 : 0.55 });
  }

  openRestaurant(auto) {
    const s = this.s;
    s.phase = 'service';
    s.open = true;
    s.phaseTime = TIMING.serviceTime;
    s.spawnT = 2;
    this.event('open', auto ? 'Il capo ha aperto il locale al posto vostro!' : 'APERTI! Arrivano i clienti!');
    if (!s.lights) this.event('toast', 'Le luci sono spente: i clienti si spazientiscono prima!');
    if (!s.power) this.event('toast', 'La cucina è spenta: accendete il quadro elettrico!');
  }

  // ---------- interactions ----------

  interact(pid, target, mode, dry) {
    const s = this.s;
    const p = s.players[pid];
    if (!p || !target) return null;
    if (s.phase === 'summary' || s.phase === 'gameover' || s.phase === 'lobby') return null;
    const H = p.held ? s.items[p.held] : null;
    const res = mode === 'work' ? this.work(pid, p, H, target, dry) : this.use(pid, p, H, target, dry);
    if (res && !dry && !res.ok && res.text && mode === 'use') this.event('error', res.text, { to: pid });
    return res;
  }

  use(pid, p, H, tg, dry) {
    const s = this.s;
    const ok = (text, fn) => { if (!dry && fn) fn(); return { ok: true, text }; };
    const no = (text) => ({ ok: false, text });
    switch (tg.k) {
      case 'slot': {
        const def = SLOT_MAP[tg.id] || SEAT_MAP[tg.id];
        if (!def) return null;
        const isSeat = !!SEAT_MAP[tg.id];
        const S = s.slots[tg.id] ? s.items[s.slots[tg.id]] : null;
        const fire = def.station && s.fires[def.station];
        if (fire) return no(H && H.kind === 'ext' ? 'Tieni premuto per spegnere' : 'A fuoco! Serve l\'estintore');
        if (!H && S) {
          if (isSeat && this.seatBusy(tg.id)) return no('Il cliente sta mangiando');
          return ok(`Prendi ${this.itemName(S)}`, () => { this.giveTo(pid, S); this.event('pick', '', { to: pid }); });
        }
        if (H && !S) {
          if (isSeat) return no('');
          if (!itemAccepts(def.type, H)) return no(this.refuseText(def.type, H));
          return ok(`Posa ${this.itemName(H)}`, () => { this.detach(H); this.placeInSlot(H, tg.id); this.event('place', '', { to: pid }); });
        }
        if (H && S) {
          if (H.kind === 'tray' && !H.dirty && !isSeat) {
            const k = trayKey(S);
            if (!k) return no(this.notReadyText(S));
            if (H.contents.includes(k)) return no(`C'è già ${NAMES[k]} sul vassoio`);
            if (def.station && s.fires[def.station]) return no('A fuoco!');
            return ok(`Metti ${NAMES[k]} sul vassoio`, () => { H.contents = sortContents([...H.contents, k]); this.deleteItem(S); this.event('place', '', { to: pid }); });
          }
          if (S.kind === 'tray' && !S.dirty && !isSeat) {
            const k = trayKey(H);
            if (!k) return no(this.notReadyText(H));
            if (S.contents.includes(k)) return no(`C'è già ${NAMES[k]} sul vassoio`);
            return ok(`Metti ${NAMES[k]} sul vassoio`, () => { S.contents = sortContents([...S.contents, k]); this.deleteItem(H); this.event('place', '', { to: pid }); });
          }
          return no('Posto occupato');
        }
        return null;
      }
      case 'source': {
        const src = SOURCE_MAP[tg.id];
        if (!src) return null;
        const g = src.give;
        const unl = unlockedFor(s.day);
        const locked = g === 'cup' ? !unl.has('drink') : !unl.has(g);
        if (H && H.kind === 'box') {
          if (H.content !== g) return no(`Questo scatolone contiene ${NAMES[H.content]}`);
          return ok(`Rifornisci ${src.label}`, () => { s.stock[g] += 8; this.deleteItem(H); this.event('restock', `${src.label} rifornito`, { to: pid }); });
        }
        if (locked) return no('Non ancora nel menu');
        if (s.stock[g] <= 0) return no(`${src.label} finito! Porta uno scatolone`);
        if (!H) return ok(`Prendi ${NAMES[g]} (${s.stock[g]})`, () => { s.stock[g]--; this.giveTo(pid, this.newItem(g)); this.event('pick', '', { to: pid }); });
        if (H.kind === 'tray' && !H.dirty && (g === 'bun' || g === 'cheese')) {
          if (H.contents.includes(g)) return no(`C'è già ${NAMES[g]} sul vassoio`);
          return ok(`Metti ${NAMES[g]} sul vassoio`, () => { s.stock[g]--; H.contents = sortContents([...H.contents, g]); this.event('place', '', { to: pid }); });
        }
        return no('Hai le mani occupate');
      }
      case 'rack': {
        if (!H) {
          if (s.trays <= 0) return no('Vassoi finiti! Lavate quelli sporchi');
          return ok(`Prendi vassoio (${s.trays})`, () => { s.trays--; this.giveTo(pid, this.newItem('tray')); this.event('pick', '', { to: pid }); });
        }
        if (H.kind === 'tray' && !H.dirty && H.contents.length === 0) return ok('Rimetti il vassoio', () => { s.trays++; this.deleteItem(H); this.event('place', '', { to: pid }); });
        if (H.kind === 'tray' && H.dirty) return no('Prima lavalo nel lavello');
        return no('Hai le mani occupate');
      }
      case 'trash': {
        if (!H) return no('');
        if (H.kind === 'tray') {
          if (!H.contents.length) return no('Il vassoio è già vuoto');
          return ok('Svuota il vassoio', () => { s.stats.wasted += H.contents.length; H.contents = []; this.event('trash', '', { to: pid }); });
        }
        if (H.kind === 'mop' || H.kind === 'ext') return no('Non buttare gli attrezzi!');
        if (H.kind === 'box') return no('Lo scatolone serve! Portalo alla dispensa giusta');
        return ok(`Butta ${this.itemName(H)}`, () => { s.stats.wasted++; if (H.kind === 'patty' && H.cook >= 2) s.stats.burnt++; this.deleteItem(H); this.event('trash', '', { to: pid }); });
      }
      case 'register': {
        if (s.phase !== 'service' && s.phase !== 'closing') return no('Il locale è chiuso');
        const c = this.frontCustomer();
        if (!c) return no('Nessuno in cassa');
        return ok('Prendi l\'ordinazione', () => this.takeOrder(c));
      }
      case 'switch': {
        if (tg.id === 'lights') return ok(s.lights ? 'Spegni le luci' : 'Accendi le luci', () => { s.lights = !s.lights; this.event('switch', '', { to: pid }); });
        if (tg.id === 'power') return ok(s.power ? 'Spegni la cucina' : 'Accendi piastra e friggitrice', () => { s.power = !s.power; this.event('switch', s.power ? 'Cucina accesa' : 'Cucina spenta', { to: pid }); });
        if (tg.id === 'sign') {
          if (s.phase === 'prep') return ok('Gira il cartello: APRI IL LOCALE', () => this.openRestaurant(false));
          return no(s.open ? 'Siamo già aperti' : 'Giornata finita');
        }
        return null;
      }
      case 'table': {
        const t = s.tables[tg.id];
        if (!t) return null;
        if (t.chairsUp) return ok('Metti giù le sedie', () => { t.chairsUp = false; this.event('chairs', '', { to: pid }); });
        if (t.dirty) return no('');
        return null;
      }
      case 'floor': {
        const it = s.items[tg.id];
        if (!it || !it.loc || it.loc.t !== 'floor') return null;
        if (H) {
          if (H.kind === 'tray' && !H.dirty) {
            const k = trayKey(it);
            if (k && !H.contents.includes(k)) return ok(`Raccogli ${NAMES[k]} sul vassoio (bleah)`, () => { H.contents = sortContents([...H.contents, k]); this.deleteItem(it); });
          }
          return no('Hai le mani occupate');
        }
        return ok(`Raccogli ${this.itemName(it)}`, () => { this.giveTo(pid, it); this.event('pick', '', { to: pid }); });
      }
      default:
        return null;
    }
  }

  work(pid, p, H, tg, dry) {
    const s = this.s;
    const dt = TIMING.workTick;
    const ok = (text, fn) => { if (!dry && fn) fn(); return { ok: true, text, work: true }; };
    const no = (text) => ({ ok: false, text });
    switch (tg.k) {
      case 'slot': {
        const def = SLOT_MAP[tg.id];
        const S = s.slots[tg.id] ? s.items[s.slots[tg.id]] : null;
        if (def && def.station && s.fires[def.station]) {
          if (!H || H.kind !== 'ext') return no('Serve l\'estintore!');
          return ok('Spegni l\'incendio', () => this.extinguish(def.station, dt));
        }
        if (!def || !S) return null;
        if (def.type === 'board' && (S.kind === 'lettuce' || S.kind === 'tomato') && S.chop < 1) {
          if (H) return no('Mani libere per tagliare');
          return ok(`Taglia ${NAMES[S.kind]}`, () => {
            S.chop = Math.min(1, S.chop + dt / (TIMING.chopWork / (1 + lvl(s, 'knife'))));
          });
        }
        if (def.type === 'sink' && S.kind === 'tray' && S.dirty) {
          if (H) return no('Mani libere per lavare');
          return ok('Lava il vassoio', () => {
            S.wash += dt / (TIMING.washWork / (1 + lvl(s, 'dish')));
            if (S.wash >= 1) { S.dirty = false; S.wash = 0; S.contents = []; this.event('wash', 'Vassoio pulito!', { to: pid }); }
          });
        }
        return null;
      }
      case 'fire': {
        if (!s.fires[tg.id]) return null;
        if (!H || H.kind !== 'ext') return no('Serve l\'estintore!');
        return ok('Spegni l\'incendio', () => this.extinguish(tg.id, dt));
      }
      case 'table': {
        const t = s.tables[tg.id];
        if (!t || !t.dirty || t.chairsUp) return null;
        if (H && H.kind !== 'mop') return no('Mani libere per pulire il tavolo');
        return ok('Pulisci il tavolo', () => {
          t.clean += dt / TIMING.cleanTableWork;
          if (t.clean >= 1) { t.dirty = false; t.clean = 0; this.event('clean', '', { to: pid }); }
        });
      }
      case 'dirt': {
        const d = s.dirt.find((x) => x.id === tg.id);
        if (!d) return null;
        if (!H || H.kind !== 'mop') return no('Serve il mocio (in cucina, parete sinistra)');
        return ok(d.kind === 'puddle' ? 'Asciuga la pozzanghera' : 'Pulisci lo sporco', () => {
          d.hp -= dt / TIMING.mopWork;
          if (d.hp <= 0) { s.dirt = s.dirt.filter((x) => x !== d); this.event('clean', '', { to: pid }); }
        });
      }
      default:
        return null;
    }
  }

  extinguish(station, dt) {
    const f = this.s.fires[station];
    if (!f) return;
    f.hp -= dt / TIMING.extinguishWork;
    if (f.hp <= 0) {
      this.s.fires[station] = null;
      for (const sid of FIRE_STATIONS[station]) {
        const it = this.s.slots[sid] && this.s.items[this.s.slots[sid]];
        if (it) this.deleteItem(it);
      }
      this.event('fireOut', 'Incendio spento! 🧯');
    }
  }

  itemName(it) {
    switch (it.kind) {
      case 'patty': return it.cook >= 2 ? 'hamburger bruciato' : it.cook >= 1 ? 'hamburger cotto' : 'hamburger crudo';
      case 'fries': return it.cook >= 2 ? 'patatine bruciate' : it.cook >= 1 ? 'patatine fritte' : 'patatine crude';
      case 'lettuce': return it.chop >= 1 ? 'insalata tagliata' : 'insalata';
      case 'tomato': return it.chop >= 1 ? 'pomodoro a fette' : 'pomodoro';
      case 'cup': return it.fill >= 1 ? 'bibita' : 'bicchiere vuoto';
      case 'tray': return it.dirty ? 'vassoio sporco' : it.contents.length ? 'vassoio pieno' : 'vassoio';
      case 'box': return `scatolone (${NAMES[it.content]})`;
      default: return NAMES[it.kind] || it.kind;
    }
  }

  refuseText(type, H) {
    switch (type) {
      case 'grill': return 'Sulla piastra solo hamburger';
      case 'fryer': return 'Nella friggitrice solo patatine';
      case 'soda': return 'Serve un bicchiere';
      case 'board': return 'Sul tagliere solo insalata o pomodoro';
      case 'sink': return 'Nel lavello solo vassoi';
      case 'pass': return H.kind === 'tray' ? 'Vassoio sporco! Lavalo' : 'Al ritiro solo vassoi pronti';
      case 'tool': return 'Qui vanno gli attrezzi';
      default: return '';
    }
  }

  notReadyText(it) {
    if (it.kind === 'patty') return it.cook >= 2 ? 'È bruciato! Buttalo' : 'Prima cuocilo sulla piastra';
    if (it.kind === 'fries') return it.cook >= 2 ? 'Bruciate! Buttale' : 'Prima friggile';
    if (it.kind === 'lettuce' || it.kind === 'tomato') return 'Prima taglialo sul tagliere';
    if (it.kind === 'cup') return 'Prima riempilo alla spillatrice';
    return 'Non va sul vassoio';
  }

  throwItem(pid, a) {
    const s = this.s;
    const p = s.players[pid];
    if (!p || !p.held) return;
    const it = s.items[p.held];
    if (!it) return;
    this.detach(it);
    const sp = a.drop ? 1.2 : 7.5;
    it.loc = { t: 'air', x: a.pos[0], y: a.pos[1], z: a.pos[2], vx: a.dir[0] * sp, vy: a.dir[1] * sp + (a.drop ? 0 : 1.8), vz: a.dir[2] * sp, by: pid, age: 0 };
    this.event('throw', '', { to: pid });
  }

  playerSlipped(pid) {
    const s = this.s;
    s.stats && s.stats.slips++;
    const p = s.players[pid];
    this.event('slip', `${p ? p.name : 'Qualcuno'} è scivolato! 🍌`, { x: p && p.x, z: p && p.z });
  }

  // ---------- customers ----------

  frontCustomer() {
    const c = this.s.customers.find((x) => x.id === this.s.queue[0]);
    if (!c || c.path.length) return null;
    return c;
  }

  seatBusy(seatId) {
    return this.s.customers.some((c) => c.seat === seatId && (c.state === 'eating' || c.state === 'toTable'));
  }

  genOrder(type) {
    const s = this.s;
    const unl = unlockedFor(s.day);
    const items = [];
    const extras = ['cheese', 'lettuce', 'tomato'].filter((k) => unl.has(k));
    if (type === 'vip') {
      items.push('bun', 'patty', ...extras);
      if (unl.has('fries')) items.push('fries');
      if (unl.has('drink')) items.push('drink');
      return sortContents(items);
    }
    if (Math.random() < 0.85) {
      items.push('bun', 'patty');
      for (const e of extras) if (Math.random() < (type === 'kid' ? (e === 'cheese' ? 0.5 : 0.05) : 0.45)) items.push(e);
    }
    if (unl.has('fries') && Math.random() < (type === 'kid' ? 0.7 : 0.5)) items.push('fries');
    if (unl.has('drink') && Math.random() < (s.special === 'hot' ? 0.95 : 0.5)) items.push('drink');
    if (!items.length) items.push('bun', 'patty');
    return sortContents(items);
  }

  spawnCustomer(type) {
    const s = this.s;
    if (!type) {
      const pool = [];
      for (const [k, v] of Object.entries(CUSTOMER_TYPES)) {
        if (v.fromDay > s.day) continue;
        let w = v.weight;
        if (k === 'kid' && s.special === 'kids') w *= 5;
        for (let i = 0; i < w; i++) pool.push(k);
      }
      type = pick(pool);
    }
    const def = CUSTOMER_TYPES[type];
    const pat = def.patience * (1 + 0.25 * lvl(s, 'jukebox')) * Math.max(0.65, 1 - (s.day - 1) * 0.04);
    const c = {
      id: this.id('c'), type, x: OUTSIDE.x, z: OUTSIDE.z, yaw: Math.PI, state: 'queue', path: [{ x: DOOR.x, z: DOOR.z }],
      patience: pat, maxPatience: pat, order: null, seat: null, spot: null, look: Math.floor(Math.random() * 1000), mood: 'ok',
      t: 0,
    };
    if (type === 'inspector') {
      c.state = 'inspect';
      c.path = [{ x: DOOR.x, z: DOOR.z }, { x: 0, z: 5 }, { x: 6, z: 5 }, { x: 6, z: 1.9 }, { x: -4, z: 1.9 }, { x: -4, z: 4.5 }];
    } else {
      s.queue.push(c.id);
    }
    s.customers.push(c);
    if (type !== 'inspector') this.hint('first', 'Primo cliente! Vai alla CASSA (bancone, a sinistra) e premi E per prendere l\'ordine');
    this.event('door', type === 'vip' ? '⭐ È arrivato un VIP! ⭐' : type === 'inspector' ? '🕵️ È arrivato l\'ispettore sanitario!' : '');
    return c;
  }

  takeOrder(c) {
    const s = this.s;
    s.queue = s.queue.filter((id) => id !== c.id);
    c.order = this.genOrder(c.type);
    c.state = 'waiting';
    const used = new Set(s.customers.filter((x) => x.spot != null).map((x) => x.spot));
    let spot = WAIT_SPOTS.findIndex((_, i) => !used.has(i));
    if (spot < 0) spot = Math.floor(Math.random() * WAIT_SPOTS.length);
    c.spot = spot;
    c.path = [{ ...WAIT_SPOTS[spot] }];
    c.patience = Math.min(c.maxPatience, c.patience + c.maxPatience * 0.6);
    s.tickets.push({ id: this.id('k'), cid: c.id, items: c.order, num: ++s.ticketNum });
    this.event('order', 'Nuovo ordine!');
    this.hint('tray', 'Prendi un vassoio (porta-vassoi in fondo a destra), aggiungi panino + hamburger cotto e quello che chiede, poi posalo al RITIRO');
  }

  hint(key, text) {
    const s = this.s;
    s.hints ||= {};
    if (s.hints[key]) return;
    s.hints[key] = 1;
    this.event('toast', '💡 ' + text);
  }

  removeTicket(cid) {
    this.s.tickets = this.s.tickets.filter((k) => k.cid !== cid);
  }

  customerLeaveAngry(c) {
    const s = this.s;
    s.queue = s.queue.filter((id) => id !== c.id);
    this.removeTicket(c.id);
    c.state = 'leaving';
    c.mood = 'angry';
    c.spot = null;
    c.path = [{ x: DOOR.x, z: DOOR.z }, { ...OUTSIDE }];
    s.stats.lost++;
    s.combo.n = 0;
    this.event('angry', `Un cliente se n'è andato arrabbiato! 😡`, { x: c.x, z: c.z });
  }

  freeSeat() {
    const s = this.s;
    const taken = new Set(s.customers.map((c) => c.seat).filter(Boolean));
    const seats = [];
    for (const t of TABLES) {
      const ts = s.tables[t.id];
      if (ts.chairsUp) continue;
      for (const se of t.seats) if (!taken.has(se.id) && !s.slots[se.id]) seats.push({ se, dirty: ts.dirty });
    }
    if (!seats.length) return null;
    const clean = seats.filter((x) => !x.dirty);
    return pick(clean.length ? clean : seats);
  }

  serve(c, tray) {
    const s = this.s;
    const def = CUSTOMER_TYPES[c.type];
    const price = orderPrice(c.order);
    const frac = Math.max(0, c.patience / c.maxPatience);
    const comboOn = s.t - s.combo.last < TIMING.comboWindow;
    s.combo.n = comboOn ? Math.min(s.combo.n + 1, 5) : 1;
    s.combo.last = s.t;
    const comboMult = 1 + (s.combo.n - 1) * 0.25;
    const seat = this.freeSeat();
    let tip = price * 0.6 * frac * def.tip * (1 + 0.25 * lvl(s, 'sign')) * comboMult;
    if (!seat) tip *= 0.6;
    else if (seat.dirty) tip *= 0.5;
    tip = Math.round(tip);
    const total = price + tip;
    s.money += total; s.dayEarned += total;
    s.stats.served++; s.stats.tips += tip;
    this.removeTicket(c.id);
    c.spot = null;
    c.mood = frac > 0.6 ? 'happy' : frac > 0.25 ? 'ok' : 'meh';
    this.event('cash', `+${total}€${tip ? ` (mancia ${tip}€)` : ''}${s.combo.n > 1 ? ` COMBO x${s.combo.n}!` : ''}`, { x: c.x, z: c.z });
    if (seat) {
      this.detach(tray);
      tray.loc = { t: 'cust', id: c.id };
      c.seat = seat.se.id;
      c.state = 'toTable';
      c.path = [{ x: seat.se.sx, z: AISLE_Z }, { x: seat.se.sx, z: seat.se.sz }];
      if (seat.dirty) this.event('toast', 'Il cliente si è seduto a un tavolo sporco... 🤢');
    } else {
      tray.contents = [];
      c.state = 'leaving';
      c.path = [{ x: DOOR.x, z: DOOR.z }, { ...OUTSIDE }];
      this.event('toast', 'Nessun tavolo libero: il cliente porta via il cibo 🛍️');
    }
  }

  matchPass() {
    const s = this.s;
    for (const sid of ['pass1', 'pass2']) {
      const it = s.slots[sid] && s.items[s.slots[sid]];
      if (!it || it.kind !== 'tray' || it.dirty || !it.contents.length) continue;
      if (s.customers.some((c) => c.state === 'pickup' && c.pass === sid)) continue;
      const key = it.contents.join(',');
      const cands = s.tickets.map((k) => s.customers.find((c) => c.id === k.cid)).filter((c) => c && c.state === 'waiting' && c.order.join(',') === key);
      if (!cands.length) continue;
      const c = cands[0];
      c.state = 'pickup';
      c.pass = sid;
      c.path = [{ x: SLOT_MAP[sid].x, z: -0.15 }];
    }
  }

  updateCustomers(dt) {
    const s = this.s;
    let drain = s.lights ? 1 : 1.5;
    if (s.fires.grill || s.fires.fryer) drain *= 1.3;
    for (const c of s.customers) {
      const def = CUSTOMER_TYPES[c.type];
      c.t += dt;
      if (c.path.length) {
        const tgt = c.path[0];
        const dx = tgt.x - c.x, dz = tgt.z - c.z;
        const d = Math.hypot(dx, dz);
        const step = def.speed * dt;
        if (d <= step) { c.x = tgt.x; c.z = tgt.z; c.path.shift(); } else { c.x += (dx / d) * step; c.z += (dz / d) * step; c.yaw = Math.atan2(dx, dz); }
      }
      if (c.state === 'queue') {
        const idx = s.queue.indexOf(c.id);
        const spot = QUEUE_SPOTS[Math.min(idx, QUEUE_SPOTS.length - 1)];
        if (!c.path.length && dist2(c.x, c.z, spot.x, spot.z) > 0.01) c.path = [{ ...spot }];
        if (idx === 0 && !c.path.length) c.yaw = Math.PI;
        if (c.z < 7) c.patience -= dt * drain;
        if (c.patience <= 0) this.customerLeaveAngry(c);
      } else if (c.state === 'waiting') {
        if (!c.path.length) c.yaw = Math.PI;
        c.patience -= dt * drain;
        if (c.patience <= 0) this.customerLeaveAngry(c);
      } else if (c.state === 'pickup') {
        c.patience -= dt * drain;
        if (!c.path.length) {
          const it = s.slots[c.pass] && s.items[s.slots[c.pass]];
          if (it && it.kind === 'tray' && !it.dirty && it.contents.join(',') === c.order.join(',')) this.serve(c, it);
          else { c.state = 'waiting'; c.path = [{ ...WAIT_SPOTS[c.spot ?? 0] }]; }
        }
      } else if (c.state === 'toTable') {
        if (!c.path.length) {
          c.state = 'eating';
          c.eatT = TIMING.eatTime;
          const seat = SEAT_MAP[c.seat];
          c.yaw = seat.id.endsWith('a') ? Math.PI / 2 : -Math.PI / 2;
          const tray = Object.values(s.items).find((i) => i.loc && i.loc.t === 'cust' && i.loc.id === c.id);
          if (tray) this.placeInSlot(tray, c.seat);
        }
      } else if (c.state === 'eating') {
        c.eatT -= dt;
        const tray = s.slots[c.seat] && s.items[s.slots[c.seat]];
        if (tray && c.eatT < TIMING.eatTime * 0.5 && tray.contents.length) tray.contents = tray.contents.slice(0, Math.ceil(tray.contents.length * (c.eatT / (TIMING.eatTime * 0.5))));
        if (c.eatT <= 0) {
          if (tray) { tray.dirty = true; tray.contents = []; this.hint('dirty', 'Un cliente ha finito: porta il vassoio sporco al lavello e pulisci il tavolo (tieni premuto E)'); }
          const seat = SEAT_MAP[c.seat];
          s.tables[seat.table].dirty = true;
          if (Math.random() < 0.3) this.addDirt(Math.random() < 0.3 ? 'puddle' : 'dirt', { x: seat.sx + rand(-0.4, 0.4), z: seat.sz + (Math.random() < 0.5 ? -0.8 : 0.8) });
          c.state = 'leaving';
          c.path = [{ x: seat.sx, z: AISLE_Z }, { ...EXIT_WAYPOINT }, { x: DOOR.x, z: DOOR.z }, { ...OUTSIDE }];
          c.seat = null;
        }
      } else if (c.state === 'inspect') {
        if (!c.path.length) this.inspect(c);
      }
      if (c.state === 'leaving' && !c.path.length) c.gone = true;
    }
    s.customers = s.customers.filter((c) => !c.gone);
  }

  inspect(c) {
    const s = this.s;
    const floorItems = Object.values(s.items).filter((i) => i.loc && i.loc.t === 'floor' && i.kind !== 'box').length;
    const dirtyTables = Object.values(s.tables).filter((t) => t.dirty).length;
    const mess = s.dirt.length + dirtyTables + floorItems;
    if (mess <= 2) {
      s.money += 25; s.dayEarned += 25; s.stats.bonus += 25;
      this.event('cash', '🕵️ Ispezione superata! Bonus +25€');
    } else {
      const fine = Math.min(60, mess * 8);
      s.money = Math.max(0, s.money - fine); s.dayEarned -= fine; s.stats.fines += fine;
      this.event('angry', `🕵️ Locale sporco! Multa di ${fine}€`);
    }
    c.state = 'leaving';
    c.path = [{ x: DOOR.x, z: DOOR.z }, { ...OUTSIDE }];
  }

  // ---------- main tick ----------

  tick(dt) {
    const s = this.s;
    s.t += dt;
    if (s.phase === 'prep') {
      s.phaseTime -= dt;
      if (s.phaseTime <= 0) this.openRestaurant(true);
    } else if (s.phase === 'service') {
      s.phaseTime -= dt;
      this.spawner(dt);
      this.randomEvents(dt);
      if (s.phaseTime <= 0) {
        s.phase = 'closing'; s.open = false; s.phaseTime = TIMING.closingGrace;
        this.event('toast', 'Chiusura! Servite gli ultimi clienti 🕒');
      }
    } else if (s.phase === 'closing') {
      s.phaseTime -= dt;
      if (s.phaseTime <= 0 && !s.closedOut) {
        s.closedOut = true;
        for (const c of [...s.customers]) if (c.state === 'queue' || c.state === 'waiting' || c.state === 'pickup') this.customerLeaveAngry(c);
      }
      if (!s.customers.length || s.phaseTime < -25) this.endDay();
    }
    if (s.phase === 'service' || s.phase === 'closing' || s.phase === 'prep') {
      this.cooking(dt);
      this.fireTick(dt);
      this.flying(dt);
      this.updateCustomers(dt);
      this.matchPass();
    }
  }

  spawner(dt) {
    const s = this.s;
    const elapsed = TIMING.serviceTime - s.phaseTime;
    const np = this.nPlayers();
    let interval = Math.max(6.5, 19 - s.day * 1.3) / (0.6 + 0.4 * np);
    if (s.special === 'rush' && elapsed > 50 && elapsed < 85) interval /= 3;
    s.spawnT -= dt;
    if (s.spawnT <= 0 && s.queue.length < QUEUE_SPOTS.length) {
      s.spawnT = interval * rand(0.75, 1.25);
      this.spawnCustomer();
    }
    if (s.special === 'vip') {
      for (const at of [40, 100]) if (elapsed > at && !s.specialT['vip' + at]) { s.specialT['vip' + at] = 1; this.spawnCustomer('vip'); }
    }
    if (s.special === 'inspector' && elapsed > 70 && !s.specialT.insp) { s.specialT.insp = 1; this.spawnCustomer('inspector'); }
  }

  randomEvents(dt) {
    const s = this.s;
    if (s.day < 2) return;
    const rate = s.special === 'rain' ? 1 / 9 : 1 / 32;
    if (Math.random() < rate * dt) this.addDirt('puddle');
    if (s.special !== 'inspector' && s.day >= 4 && !s.specialT.insp && Math.random() < dt / 900) { s.specialT.insp = 1; this.spawnCustomer('inspector'); }
    if (Math.random() < dt / 70 && s.day >= 3) {
      this.deliver(1);
      this.event('toast', '📦 È arrivata una consegna dal retro!');
    }
  }

  cooking(dt) {
    const s = this.s;
    const timerMult = 1 + lvl(s, 'timer');
    for (const sl of SLOTS) {
      const it = s.slots[sl.id] && s.items[s.slots[sl.id]];
      if (!it) continue;
      if ((sl.type === 'grill' || sl.type === 'fryer') && s.power && !s.fires[sl.station]) {
        const isG = sl.type === 'grill';
        const cookT = (isG ? TIMING.pattyCook : TIMING.friesCook) / (1 + 0.4 * lvl(s, isG ? 'grill' : 'fryer'));
        const burnT = (isG ? TIMING.pattyBurn : TIMING.friesBurn) * timerMult;
        const before = it.cook;
        it.cook = Math.min(2, it.cook + dt / (it.cook < 1 ? cookT : burnT));
        if (before < 1 && it.cook >= 1) this.event('ding', '', { x: sl.x, z: sl.z });
        if (before < 1.6 && it.cook >= 1.6) this.event('warn', '', { x: sl.x, z: sl.z });
        if (it.cook >= 2) {
          if (before < 2) this.event('burnt', isG ? 'Hamburger bruciato! 💨' : 'Patatine bruciate! 💨');
          it.burnT = (it.burnT || 0) + dt;
          if (it.burnT > TIMING.burntToFire) this.startFire(sl.station);
        }
      }
      if (sl.type === 'soda' && it.kind === 'cup' && it.fill < 1) {
        it.fill = Math.min(1, it.fill + dt / TIMING.sodaFill);
        if (it.fill >= 1) this.event('ding', '', { x: sl.x, z: sl.z });
      }
    }
  }

  startFire(station) {
    if (this.s.fires[station]) return;
    this.s.fires[station] = { t: 0, hp: 1 };
    this.event('fire', station === 'grill' ? '🔥 LA PIASTRA HA PRESO FUOCO! Prendete l\'estintore!' : '🔥 LA FRIGGITRICE HA PRESO FUOCO!');
  }

  fireTick(dt) {
    const s = this.s;
    for (const st of ['grill', 'fryer']) {
      const f = s.fires[st];
      if (!f) continue;
      f.t += dt;
      f.hp = Math.min(1, f.hp + dt * 0.05);
      const other = st === 'grill' ? 'fryer' : 'grill';
      if (f.t > TIMING.fireSpread && !s.fires[other]) this.startFire(other);
    }
  }

  flying(dt) {
    const s = this.s;
    for (const it of Object.values(s.items)) {
      const l = it.loc;
      if (!l || l.t !== 'air') continue;
      l.age += dt;
      l.vy -= 12 * dt;
      l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
      if (l.x < ROOM.minX + 0.2 || l.x > ROOM.maxX - 0.2) { l.vx *= -0.4; l.x = Math.max(ROOM.minX + 0.2, Math.min(ROOM.maxX - 0.2, l.x)); }
      if (l.z < ROOM.minZ + 0.2 || l.z > ROOM.maxZ - 0.2) { l.vz *= -0.4; l.z = Math.max(ROOM.minZ + 0.2, Math.min(ROOM.maxZ - 0.2, l.z)); }
      if (l.age > 0.12) {
        for (const [pid, p] of Object.entries(s.players)) {
          if (pid === l.by || p.held) continue;
          if (dist2(p.x, p.z, l.x, l.z) < 0.55 && l.y > 0.5 && l.y < 2.1) {
            this.giveTo(pid, it);
            this.event('catch', `${p.name} l'ha preso al volo! 🙌`, { x: p.x, z: p.z });
            break;
          }
        }
        if (it.loc.t !== 'air') continue;
      }
      if (l.vy < 0) {
        let landed = false;
        for (const sl of SLOTS) {
          if (Math.abs(sl.x - l.x) > 0.45 || Math.abs(sl.z - l.z) > 0.45 || l.y > sl.y + 0.4 || l.y < sl.y - 0.15) continue;
          const S = s.slots[sl.id] && s.items[s.slots[sl.id]];
          if (sl.station && s.fires[sl.station]) continue;
          if (!S && itemAccepts(sl.type, it)) { this.placeInSlot(it, sl.id); landed = true; }
          else if (S && S.kind === 'tray' && !S.dirty) {
            const k = trayKey(it);
            if (k && !S.contents.includes(k)) { S.contents = sortContents([...S.contents, k]); this.deleteItem(it); landed = true; this.event('swish', 'Canestro! 🏀', { x: sl.x, z: sl.z }); }
          }
          if (landed) break;
        }
        if (landed) { if (s.items[it.id]) this.event('place', ''); continue; }
        if (COLLIDERS.some((c) => l.x > c.x1 && l.x < c.x2 && l.z > c.z1 && l.z < c.z2) && l.y < 1.0) {
          l.y = 1.0; l.vy = 0; l.vx *= 0.3; l.vz *= 0.3;
          if (Math.abs(l.vx) + Math.abs(l.vz) < 0.3) { it.loc = { t: 'floor', x: l.x, z: l.z, y: 1.0 }; }
          continue;
        }
      }
      if (l.y <= 0.05) {
        if (it.kind === 'cup' && it.fill > 0.3) {
          this.addDirt('puddle', { x: l.x, z: l.z });
          this.deleteItem(it);
          this.event('splash', 'Splash! Bibita a terra 💦');
          continue;
        }
        it.loc = { t: 'floor', x: l.x, z: l.z };
        this.event('thud', '', { x: l.x, z: l.z });
      }
    }
  }

  endDay() {
    const s = this.s;
    if (s.phase === 'summary' || s.phase === 'gameover') return;
    const st = s.stats;
    const earned = s.dayEarned;
    const stars = earned >= s.target * 1.7 ? 3 : earned >= s.target * 1.35 ? 2 : earned >= s.target ? 1 : 0;
    const ratio = st.served / Math.max(1, st.served + st.lost);
    const mess = s.dirt.length + Object.values(s.tables).filter((t) => t.dirty).length;
    const pool = ratio > 0.8 && mess < 4 ? REVIEWS.good : ratio > 0.5 ? REVIEWS.mid : REVIEWS.bad;
    const reviews = [];
    const used = new Set();
    for (let i = 0; i < 3; i++) {
      const src = i === 2 && st.lost > 0 ? REVIEWS.bad : i === 2 && mess > 4 ? REVIEWS.bad : pool;
      let r;
      for (let k = 0; k < 10; k++) { r = pick(src); if (!used.has(r)) break; }
      used.add(r);
      const sv = src === REVIEWS.good ? 5 : src === REVIEWS.mid ? 3 : 1;
      reviews.push({ text: r, stars: Math.max(1, Math.min(5, sv + Math.round(rand(-0.6, 0.6)))) });
    }
    s.totals.served += st.served; s.totals.lost += st.lost; s.totals.days++; s.totals.earned += Math.max(0, earned);
    let verdict = 'ok';
    if (stars === 0) { s.strikes++; verdict = s.strikes >= 2 ? 'fired' : 'warning'; } else if (s.strikes > 0 && stars >= 2) { s.strikes--; verdict = 'redeemed'; }
    s.summary = { day: s.day, earned, target: s.target, stars, stats: { ...st }, reviews, verdict };
    s.phase = verdict === 'fired' ? 'gameover' : 'summary';
    s.customers = []; s.queue = []; s.tickets = [];
    this.event(verdict === 'fired' ? 'gameover' : 'dayEnd', '');
  }

  buy(id) {
    const s = this.s;
    if (s.phase !== 'summary') return;
    const up = UPGRADES.find((u) => u.id === id);
    if (!up) return;
    const cur = lvl(s, id);
    const cost = upgradeCost(up, cur);
    if (cur >= up.max || s.money < cost) return;
    s.money -= cost;
    s.upgrades[id] = cur + 1;
    if (id === 'trays') s.trays += 2;
    this.event('buy', `${up.icon} ${up.name} acquistato!`);
  }

  handleAction(pid, a) {
    if (!a) return;
    switch (a.t) {
      case 'use': return this.interact(pid, a.target, 'use', false);
      case 'work': return this.interact(pid, a.target, 'work', false);
      case 'throw': return this.throwItem(pid, a);
      case 'slip': return this.playerSlipped(pid);
      case 'buy': return this.buy(a.id);
      default: return null;
    }
  }
}

export function upgradeCost(up, cur) {
  return Math.round(up.cost * (1 + cur * 0.6));
}

export { TABLES, SLOTS, SOURCES, TRAY_RACK, TRASH, REGISTER, SWITCHES };
