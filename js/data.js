export const ROOM = { minX: -10, maxX: 10, minZ: -8, maxZ: 8, height: 3.6 };

export const TIMING = {
  prepTime: 75,
  serviceTime: 150,
  closingGrace: 45,
  pattyCook: 7,
  pattyBurn: 6,
  friesCook: 6,
  friesBurn: 6,
  sodaFill: 3,
  chopWork: 1.6,
  washWork: 2.2,
  cleanTableWork: 1.4,
  mopWork: 1.2,
  extinguishWork: 1.8,
  powerWork: 0,
  burntToFire: 5,
  fireSpread: 10,
  eatTime: 12,
  workTick: 0.2,
  comboWindow: 22,
};

export const NET = { posHz: 6, stateHz: 5, hostTimeout: 20, clientTimeout: 12 };

export const COUNTER_Y = 1.0;
export const ISLAND_Y = 1.0;
export const TABLE_Y = 0.76;

export const COLLIDERS = [
  { x1: -10, x2: 7, z1: -1.4, z2: -0.6, name: 'frontCounter' },
  { x1: -10, x2: 10, z1: -8, z2: -6.8, name: 'backCounter' },
  { x1: -6.2, x2: 5.2, z1: -4.6, z2: -3.4, name: 'island' },
  { x1: -10, x2: -9.1, z1: -3.6, z2: -1.9, name: 'toolWall' },
  { x1: 9.0, x2: 10, z1: -5.45, z2: -4.55, name: 'trash' },
];

const back = (x) => ({ x, y: COUNTER_Y, z: -7.25 });
const island = (x, side) => ({ x, y: ISLAND_Y, z: side === 'f' ? -3.75 : -4.25 });
const front = (x) => ({ x, y: COUNTER_Y, z: -1.0 });

export const SLOTS = [
  { id: 'grill1', type: 'grill', station: 'grill', ...back(-7.2) },
  { id: 'grill2', type: 'grill', station: 'grill', ...back(-6.2) },
  { id: 'grill3', type: 'grill', station: 'grill', ...back(-5.2) },
  { id: 'fryer1', type: 'fryer', station: 'fryer', ...back(-3.2) },
  { id: 'fryer2', type: 'fryer', station: 'fryer', ...back(-2.2) },
  { id: 'soda1', type: 'soda', station: 'soda', ...back(0.4) },
  { id: 'soda2', type: 'soda', station: 'soda', ...back(1.4) },
  { id: 'sink', type: 'sink', ...back(4.4) },
  { id: 'back1', type: 'plain', ...back(5.8) },
  { id: 'back2', type: 'plain', ...back(7.0) },
  { id: 'board1', type: 'board', ...island(-0.5, 'f') },
  { id: 'board2', type: 'board', ...island(0.7, 'f') },
  { id: 'isl1', type: 'plain', ...island(2.0, 'f') },
  { id: 'isl2', type: 'plain', ...island(3.2, 'f') },
  { id: 'isl3', type: 'plain', ...island(4.4, 'f') },
  { id: 'isl4', type: 'plain', ...island(-0.5, 'b') },
  { id: 'isl5', type: 'plain', ...island(0.7, 'b') },
  { id: 'isl6', type: 'plain', ...island(2.0, 'b') },
  { id: 'isl7', type: 'plain', ...island(3.2, 'b') },
  { id: 'isl8', type: 'plain', ...island(4.4, 'b') },
  { id: 'front1', type: 'plain', ...front(-5.2) },
  { id: 'pass1', type: 'pass', ...front(-3.6) },
  { id: 'pass2', type: 'pass', ...front(-2.2) },
  { id: 'front2', type: 'plain', ...front(0.2) },
  { id: 'front3', type: 'plain', ...front(1.6) },
  { id: 'front4', type: 'plain', ...front(3.0) },
  { id: 'front5', type: 'plain', ...front(4.4) },
  { id: 'front6', type: 'plain', ...front(5.8) },
  { id: 'mopHook', type: 'tool', x: -9.35, y: 0, z: -3.1 },
  { id: 'extHook', type: 'tool', x: -9.35, y: 0, z: -2.3 },
];

export const SOURCES = [
  { id: 'src_patty', give: 'patty', label: 'Frigo hamburger', x: -9.0, y: 1.1, z: -7.1, r: 0.7 },
  { id: 'src_fries', give: 'fries', label: 'Patatine surgelate', x: -1.0, y: COUNTER_Y, z: -7.25, r: 0.45 },
  { id: 'src_cup', give: 'cup', label: 'Bicchieri', x: 2.6, y: COUNTER_Y, z: -7.25, r: 0.45 },
  { id: 'src_bun', give: 'bun', label: 'Panini', ...island(-5.5, 'f'), r: 0.45 },
  { id: 'src_lettuce', give: 'lettuce', label: 'Insalata', ...island(-4.3, 'f'), r: 0.45 },
  { id: 'src_tomato', give: 'tomato', label: 'Pomodori', ...island(-3.1, 'f'), r: 0.45 },
  { id: 'src_cheese', give: 'cheese', label: 'Formaggio', ...island(-1.9, 'f'), r: 0.45 },
];

export const TRAY_RACK = { id: 'rack', x: 8.6, y: COUNTER_Y, z: -7.25, r: 0.55 };
export const TRASH = { id: 'trash', x: 9.45, y: 0.9, z: -5.0, r: 0.6 };
export const REGISTER = { id: 'register', x: -7.0, y: 1.25, z: -1.0, r: 0.55 };
export const SWITCHES = [
  { id: 'lights', label: 'Interruttore luci', x: -5.0, y: 1.45, z: 7.92, r: 0.4 },
  { id: 'power', label: 'Quadro cucina', x: -4.3, y: 1.55, z: -7.95, r: 0.45 },
  { id: 'sign', label: 'Cartello APERTO/CHIUSO', x: -3.0, y: 1.6, z: 7.9, r: 0.55 },
];

export const DOOR = { x: -3.0, z: 7.5 };
export const DELIVERY_SPOTS = [
  { x: -8.6, z: -5.6 }, { x: -7.6, z: -5.6 }, { x: -8.6, z: -4.9 }, { x: -7.6, z: -4.9 }, { x: -8.6, z: -6.1 }, { x: -7.6, z: -6.1 },
];

export const QUEUE_SPOTS = [
  { x: -7.0, z: 0.0 }, { x: -7.0, z: 1.0 }, { x: -7.0, z: 2.0 }, { x: -7.0, z: 3.0 }, { x: -7.0, z: 4.0 }, { x: -7.0, z: 5.0 }, { x: -7.6, z: 6.0 }, { x: -8.4, z: 6.8 },
];
export const WAIT_SPOTS = [];
for (const z of [1.4, 2.6]) for (const x of [-5.4, -4.2, -3.0, -1.8, -0.6]) WAIT_SPOTS.push({ x, z });

export const AISLE_Z = 1.9;
export const EXIT_WAYPOINT = { x: -0.6, z: 1.9 };

export const TABLES = [];
{
  let n = 0;
  for (const z of [3.7, 6.4]) for (const x of [1.8, 4.9, 8.0]) {
    n++;
    TABLES.push({
      id: 't' + n, x, z,
      seats: [
        { id: `t${n}a`, sx: x - 0.85, sz: z, slot: { x: x - 0.28, y: TABLE_Y, z } },
        { id: `t${n}b`, sx: x + 0.85, sz: z, slot: { x: x + 0.28, y: TABLE_Y, z } },
      ],
    });
  }
}

export const INGREDIENT_ORDER = ['bun', 'patty', 'cheese', 'lettuce', 'tomato', 'fries', 'drink'];

export const NAMES = {
  bun: 'panino', patty: 'hamburger', cheese: 'formaggio', lettuce: 'insalata', tomato: 'pomodoro',
  fries: 'patatine', cup: 'bicchiere', drink: 'bibita', tray: 'vassoio', mop: 'mocio', ext: 'estintore', box: 'scatolone',
};

export const EMOJI = { bun: '🍞', patty: '🥩', cheese: '🧀', lettuce: '🥬', tomato: '🍅', fries: '🍟', drink: '🥤', burger: '🍔' };

export const PRICES = { base: 5, extra: 1, fries: 3, drink: 2 };

export const CUSTOMER_TYPES = {
  normal: { label: 'Cliente', patience: 70, tip: 1, speed: 1.6, fromDay: 1, weight: 6 },
  kid: { label: 'Bambino', patience: 75, tip: 0.6, speed: 2.0, fromDay: 2, weight: 2, scale: 0.7 },
  manager: { label: 'Manager', patience: 45, tip: 2, speed: 2.0, fromDay: 2, weight: 2 },
  nonna: { label: 'Nonna', patience: 100, tip: 1.6, speed: 0.9, fromDay: 3, weight: 2 },
  vip: { label: 'VIP', patience: 55, tip: 3, speed: 1.5, fromDay: 99, weight: 0 },
  inspector: { label: 'Ispettore', patience: 999, tip: 0, speed: 1.4, fromDay: 99, weight: 0 },
};

export const UNLOCKS = [
  { day: 1, items: ['drink'], text: 'Menu base: hamburger e bibite' },
  { day: 2, items: ['fries', 'cheese'], text: 'Nuovo nel menu: patatine e formaggio!' },
  { day: 3, items: ['lettuce'], text: 'Nuovo nel menu: insalata (va tagliata)!' },
  { day: 4, items: ['tomato'], text: 'Nuovo nel menu: pomodoro (va tagliato)!' },
];

export const SPECIALS = [
  { id: 'rush', fromDay: 3, title: 'Ora di punta', text: 'Arriva un pullman di turisti: clienti a raffica!' },
  { id: 'hot', fromDay: 2, title: 'Giornata torrida', text: 'Tutti vogliono una bibita fresca.' },
  { id: 'kids', fromDay: 3, title: 'Festa dei bambini', text: 'Tanti bambini, pazienti ma tirchi.' },
  { id: 'vip', fromDay: 3, title: 'Arriva un VIP', text: 'Un cliente famoso: mance da capogiro.' },
  { id: 'inspector', fromDay: 3, title: 'Ispezione sanitaria', text: 'Oggi passa l\'ispettore: locale pulito!' },
  { id: 'rain', fromDay: 2, title: 'Pioggia', text: 'I clienti entrano bagnati: pozzanghere ovunque.' },
  { id: 'none', fromDay: 1, title: 'Giornata normale', text: 'Niente di strano... per ora.' },
];

export const UPGRADES = [
  { id: 'grill', name: 'Piastra turbo', desc: 'Cottura hamburger +40% più veloce', cost: 60, max: 2, icon: '🔥' },
  { id: 'fryer', name: 'Olio nuovo', desc: 'Patatine +40% più veloci', cost: 45, max: 2, icon: '🍟' },
  { id: 'knife', name: 'Coltelli affilati', desc: 'Si taglia il doppio più in fretta', cost: 35, max: 2, icon: '🔪' },
  { id: 'shoes', name: 'Scarpe da corsa', desc: 'Tutti corrono +15%', cost: 50, max: 2, icon: '👟' },
  { id: 'jukebox', name: 'Jukebox', desc: 'Clienti +25% pazienti', cost: 70, max: 2, icon: '🎵' },
  { id: 'antislip', name: 'Pavimento antiscivolo', desc: 'Niente più scivoloni', cost: 55, max: 1, icon: '🧽' },
  { id: 'timer', name: 'Timer anti-bruciatura', desc: 'Il cibo brucia il doppio più tardi', cost: 50, max: 1, icon: '⏲️' },
  { id: 'trays', name: 'Vassoi extra', desc: '+2 vassoi', cost: 30, max: 3, icon: '🍽️' },
  { id: 'sign', name: 'Insegna luminosa', desc: 'Mance +25%', cost: 80, max: 2, icon: '💡' },
  { id: 'dish', name: 'Lavastoviglie', desc: 'Lavaggio vassoi 2x più veloce', cost: 40, max: 1, icon: '🫧' },
];

export const REVIEWS = {
  good: [
    'Panino da urlo, torno domani!', 'Servizio rapidissimo, sembravano in 10.', 'Il miglior fast food di Cerano.',
    'Patatine croccanti come piacciono a me.', 'Il cameriere mi ha lanciato il vassoio al volo. Spettacolo.',
    'Pulito, veloce, buono. Cinque stelle.', 'Mio figlio ha chiesto di festeggiarci il compleanno.',
  ],
  mid: [
    'Buono, ma ho aspettato un po\'.', 'Il panino era ok, il tavolo un po\' meno.', 'Ci sta. Niente di che.',
    'Bibita annacquata ma simpatici.', 'Qualcuno è scivolato davanti a me. Divertente però.',
  ],
  bad: [
    'Ho aspettato così tanto che mi è cresciuta la barba.', 'Ho visto un incendio in cucina. Normale?',
    'Pavimento appiccicoso, panino inesistente.', 'Me ne sono andato a stomaco vuoto.',
    'Il cuoco correva in cerchio urlando.', 'Tavoli sporchi ovunque, mai più.',
  ],
};

export const PLAYER_COLORS = ['#ff4d4d', '#3aa0ff', '#3fd16b', '#ffb020', '#b46bff', '#ff6fb5', '#2ee6d6', '#f2f2f2'];

export function itemAccepts(slotType, item) {
  if (!item) return false;
  switch (slotType) {
    case 'grill': return item.kind === 'patty';
    case 'fryer': return item.kind === 'fries';
    case 'soda': return item.kind === 'cup';
    case 'board': return item.kind === 'lettuce' || item.kind === 'tomato';
    case 'sink': return item.kind === 'tray';
    case 'pass': return item.kind === 'tray' && !item.dirty;
    case 'tool': return item.kind === 'mop' || item.kind === 'ext';
    case 'plain': return true;
    default: return false;
  }
}

export function trayKey(item) {
  if (item.kind === 'bun' || item.kind === 'cheese') return item.kind;
  if (item.kind === 'patty') return item.cook >= 1 && item.cook < 2 ? 'patty' : null;
  if (item.kind === 'fries') return item.cook >= 1 && item.cook < 2 ? 'fries' : null;
  if (item.kind === 'lettuce' || item.kind === 'tomato') return item.chop >= 1 ? item.kind : null;
  if (item.kind === 'cup') return item.fill >= 1 ? 'drink' : null;
  return null;
}

export function sortContents(list) {
  return [...list].sort((a, b) => INGREDIENT_ORDER.indexOf(a) - INGREDIENT_ORDER.indexOf(b));
}

export function orderPrice(items) {
  let p = 0;
  const burger = items.includes('patty');
  if (burger) p += PRICES.base + items.filter((k) => ['cheese', 'lettuce', 'tomato'].includes(k)).length * PRICES.extra;
  if (items.includes('fries')) p += PRICES.fries;
  if (items.includes('drink')) p += PRICES.drink;
  return p;
}

export function unlockedFor(day) {
  const set = new Set(['bun', 'patty']);
  for (const u of UNLOCKS) if (u.day <= day) u.items.forEach((i) => set.add(i));
  return set;
}

export function dayTarget(day, nPlayers) {
  return Math.round((25 + 15 * day) * (0.6 + 0.4 * Math.max(1, nPlayers)));
}
