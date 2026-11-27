import * as THREE from 'three';

const gradientMap = (() => {
  const data = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const matCache = new Map();
export function mat(color, opts = {}) {
  const { unique, ...params } = opts;
  const key = (color instanceof THREE.Color ? color.getHexString() : color) + JSON.stringify(params);
  if (!unique && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap, ...params });
  if (!unique) matCache.set(key, m);
  return m;
}

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1b1420, side: THREE.BackSide });

export function mesh(geo, color, opts = {}) {
  const m = new THREE.Mesh(geo, color instanceof THREE.Material ? color : mat(color, opts.mat || {}));
  m.castShadow = opts.shadow !== false;
  m.receiveShadow = true;
  return m;
}

export function box(w, h, d, color, opts) {
  return mesh(new THREE.BoxGeometry(w, h, d), color, opts);
}

export function cyl(rt, rb, h, color, seg = 16, opts) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), color, opts);
}

export function sph(r, color, opts) {
  return mesh(new THREE.SphereGeometry(r, 16, 12), color, opts);
}

export function at(obj, x, y, z) {
  obj.position.set(x, y, z);
  return obj;
}

export function addOutline(root, thickness = 0.06) {
  const list = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.noOutline) list.push(o); });
  for (const o of list) {
    const ol = new THREE.Mesh(o.geometry, outlineMat);
    ol.scale.setScalar(1 + thickness / Math.max(0.05, o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere.radius)) * 0.5);
    ol.userData.noOutline = true;
    ol.castShadow = false;
    o.add(ol);
  }
  return root;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function labelPlane(text, w, h, opts = {}) {
  const tex = canvasTexture(512, Math.round(512 * h / w), (ctx, cw, ch) => {
    ctx.fillStyle = opts.bg || '#ffd23f';
    roundRect(ctx, 4, 4, cw - 8, ch - 8, 26); ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = opts.border || '#1b1420'; ctx.stroke();
    ctx.fillStyle = opts.fg || '#1b1420';
    ctx.font = `900 ${opts.size || Math.round(ch * 0.55)}px "Baloo 2", "Arial Black", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, cw / 2, ch / 2 + 4);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  return m;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const COLORS = {
  bun: '#e8a54b', bunTop: '#d98c32', sesame: '#fff4d6', raw: '#f08a8a', cooked: '#6b3a1f', burnt: '#231a16',
  cheese: '#ffd23f', lettuce: '#5bd25b', tomato: '#ef3b36', friesRaw: '#f6e7a8', fries: '#ffc93c', friesBurnt: '#4a3420',
  carton: '#e2312f', cup: '#ffffff', cupBand: '#e2312f', tray: '#ff7a2f', trayDirty: '#8c6a4a', steel: '#b9c2cc', darkSteel: '#5c6670',
};

function pattyColor(cook) {
  const a = new THREE.Color(COLORS.raw), b = new THREE.Color(COLORS.cooked), c = new THREE.Color(COLORS.burnt);
  if (cook < 1) return a.lerp(b, cook);
  return b.lerp(c, Math.min(1, (cook - 1) * 1.1));
}

function bunBottom() { return cyl(0.13, 0.12, 0.05, COLORS.bun, 18); }
function bunTop() {
  const g = new THREE.Group();
  const top = mesh(new THREE.SphereGeometry(0.13, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), COLORS.bunTop);
  top.scale.y = 0.65;
  g.add(top);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1, r = 0.06 + (i % 2) * 0.02;
    const s = sph(0.012, COLORS.sesame, { shadow: false });
    s.scale.set(1, 0.5, 1.6);
    g.add(at(s, Math.cos(a) * r, 0.075 - r * 0.25, Math.sin(a) * r));
  }
  return g;
}

function patty(cook = 1) {
  const m = cyl(0.12, 0.12, 0.04, pattyColor(cook), 18, { mat: { unique: true } });
  m.userData.patty = true;
  return m;
}

function cheeseSlice() {
  const m = box(0.25, 0.012, 0.25, COLORS.cheese);
  m.rotation.y = 0.6;
  return m;
}

function lettuceLeaf() {
  const m = cyl(0.145, 0.145, 0.014, COLORS.lettuce, 9);
  m.rotation.y = 0.3;
  return m;
}

function tomatoSlices() {
  const g = new THREE.Group();
  g.add(at(cyl(0.06, 0.06, 0.014, COLORS.tomato, 14), -0.05, 0, 0));
  g.add(at(cyl(0.06, 0.06, 0.014, COLORS.tomato, 14), 0.05, 0.002, 0.02));
  return g;
}

export function burgerStack(parts) {
  const g = new THREE.Group();
  let y = 0;
  const push = (obj, h) => { obj.position.y = y + h / 2; g.add(obj); y += h; };
  if (parts.includes('bun')) push(bunBottom(), 0.05);
  if (parts.includes('patty')) push(patty(1), 0.04);
  if (parts.includes('cheese')) push(cheeseSlice(), 0.012);
  if (parts.includes('lettuce')) push(lettuceLeaf(), 0.014);
  if (parts.includes('tomato')) push(tomatoSlices(), 0.014);
  if (parts.includes('bun')) { const t = bunTop(); t.position.y = y; g.add(t); }
  return g;
}

function friesCarton(state) {
  const g = new THREE.Group();
  if (state === 'raw') {
    const basket = box(0.2, 0.08, 0.16, COLORS.darkSteel);
    g.add(at(basket, 0, 0.04, 0));
    for (let i = 0; i < 9; i++) g.add(at(box(0.02, 0.1, 0.02, COLORS.friesRaw, { shadow: false }), -0.07 + (i % 3) * 0.07, 0.09, -0.05 + Math.floor(i / 3) * 0.05));
    return g;
  }
  const c = cyl(0.08, 0.06, 0.13, COLORS.carton, 4);
  c.rotation.y = Math.PI / 4;
  g.add(at(c, 0, 0.065, 0));
  const col = state === 'burnt' ? COLORS.friesBurnt : COLORS.fries;
  for (let i = 0; i < 8; i++) {
    const f = box(0.018, 0.12, 0.018, col, { shadow: false });
    f.rotation.z = (i - 4) * 0.08;
    g.add(at(f, -0.045 + (i % 4) * 0.03, 0.16, (i < 4 ? -0.015 : 0.015)));
  }
  return g;
}

function cup(full) {
  const g = new THREE.Group();
  g.add(at(cyl(0.065, 0.05, 0.17, COLORS.cup, 16), 0, 0.085, 0));
  g.add(at(cyl(0.066, 0.06, 0.05, COLORS.cupBand, 16, { shadow: false }), 0, 0.1, 0));
  if (full) {
    g.add(at(cyl(0.07, 0.07, 0.015, '#f2f2f2', 16), 0, 0.177, 0));
    const straw = cyl(0.008, 0.008, 0.16, '#ff4d8d', 6, { shadow: false });
    straw.rotation.z = 0.2;
    g.add(at(straw, 0.02, 0.25, 0));
  }
  return g;
}

function trayModel(it) {
  const g = new THREE.Group();
  g.add(at(box(0.52, 0.03, 0.38, it.dirty ? COLORS.trayDirty : COLORS.tray), 0, 0.015, 0));
  g.add(at(box(0.44, 0.005, 0.3, it.dirty ? '#a07c58' : '#fff3df', { shadow: false }), 0, 0.033, 0));
  if (it.dirty) {
    for (let i = 0; i < 5; i++) g.add(at(sph(0.02 + Math.random() * 0.015, '#5a3b22', { shadow: false }), -0.18 + Math.random() * 0.36, 0.035, -0.12 + Math.random() * 0.24));
    const crumpled = sph(0.05, '#e8e0cc');
    crumpled.scale.set(1, 0.7, 0.9);
    g.add(at(crumpled, 0.12, 0.06, 0.05));
    return g;
  }
  const c = it.contents || [];
  const burgerParts = c.filter((k) => ['bun', 'patty', 'cheese', 'lettuce', 'tomato'].includes(k));
  if (burgerParts.length) g.add(at(burgerStack(burgerParts), -0.1, 0.035, 0));
  if (c.includes('fries')) g.add(at(friesCarton('cooked'), 0.14, 0.035, -0.08));
  if (c.includes('drink')) g.add(at(cup(true), 0.15, 0.035, 0.09));
  return g;
}

function mop() {
  const g = new THREE.Group();
  g.add(at(cyl(0.02, 0.02, 1.3, '#d9a066', 8), 0, 0.75, 0));
  g.add(at(box(0.36, 0.05, 0.1, '#3aa0ff'), 0, 0.1, 0));
  for (let i = 0; i < 7; i++) g.add(at(box(0.03, 0.12, 0.08, '#e8e8f0', { shadow: false }), -0.15 + i * 0.05, 0.04, 0));
  return g;
}

function extinguisher() {
  const g = new THREE.Group();
  g.add(at(cyl(0.09, 0.09, 0.42, '#e2312f', 16), 0, 0.21, 0));
  g.add(at(sph(0.09, '#e2312f'), 0, 0.42, 0));
  g.add(at(box(0.04, 0.08, 0.14, '#222'), 0, 0.5, 0.03));
  const hose = cyl(0.015, 0.02, 0.22, '#222', 8);
  hose.rotation.x = 1.2;
  g.add(at(hose, 0, 0.47, 0.17));
  return g;
}

const boxLabelCache = {};
function cardboard(content) {
  const g = new THREE.Group();
  g.add(at(box(0.5, 0.36, 0.42, '#c9965a'), 0, 0.18, 0));
  g.add(at(box(0.5, 0.02, 0.06, '#d8c39a', { shadow: false }), 0, 0.365, 0));
  const emoji = { bun: '🍞', patty: '🥩', cheese: '🧀', lettuce: '🥬', tomato: '🍅', fries: '🍟', cup: '🥤' }[content] || '📦';
  boxLabelCache[emoji] ||= canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#f7ecd4'; ctx.fillRect(0, 0, 128, 128);
    ctx.font = '84px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(emoji, 64, 70);
  });
  for (const [x, ry] of [[0.251, Math.PI / 2], [-0.251, -Math.PI / 2]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: boxLabelCache[emoji] }));
    p.position.set(x, 0.18, 0);
    p.rotation.y = ry;
    g.add(p);
  }
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: boxLabelCache[emoji] }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.372;
  g.add(top);
  return g;
}

export function itemSignature(it) {
  switch (it.kind) {
    case 'patty': return 'patty';
    case 'fries': return 'fries' + (it.cook >= 2 ? 'b' : it.cook >= 1 ? 'c' : 'r');
    case 'lettuce': case 'tomato': return it.kind + (it.chop >= 1 ? 'c' : 'w');
    case 'cup': return 'cup' + (it.fill >= 1 ? 'f' : 'e');
    case 'tray': return 'tray' + (it.dirty ? 'd' : '') + (it.contents || []).join(',');
    case 'box': return 'box' + it.content;
    default: return it.kind;
  }
}

export function buildItem(it) {
  let g;
  switch (it.kind) {
    case 'bun': g = new THREE.Group(); g.add(bunBottom()); g.add(at(bunTop(), 0, 0.04, 0)); g.children[0].position.y = 0.025; break;
    case 'patty': g = new THREE.Group(); g.add(at(patty(it.cook || 0), 0, 0.02, 0)); break;
    case 'cheese': g = new THREE.Group(); g.add(at(cheeseSlice(), 0, 0.01, 0)); break;
    case 'lettuce':
      if (it.chop >= 1) { g = new THREE.Group(); g.add(at(lettuceLeaf(), 0, 0.01, 0)); g.add(at(lettuceLeaf(), 0.03, 0.025, 0.02)); }
      else { g = new THREE.Group(); const s = sph(0.11, COLORS.lettuce); s.scale.y = 0.85; g.add(at(s, 0, 0.09, 0)); g.add(at(sph(0.08, '#8ee88e'), 0.02, 0.15, 0.02)); }
      break;
    case 'tomato':
      if (it.chop >= 1) { g = new THREE.Group(); g.add(at(tomatoSlices(), 0, 0.01, 0)); g.add(at(tomatoSlices(), 0.01, 0.025, 0.04)); }
      else { g = new THREE.Group(); g.add(at(sph(0.08, COLORS.tomato), 0, 0.08, 0)); g.add(at(cyl(0.01, 0.01, 0.04, '#2e8b2e', 6), 0, 0.165, 0)); }
      break;
    case 'fries': g = friesCarton(it.cook >= 2 ? 'burnt' : it.cook >= 1 ? 'cooked' : 'raw'); break;
    case 'cup': g = cup(it.fill >= 1); break;
    case 'tray': g = trayModel(it); break;
    case 'mop': g = mop(); break;
    case 'ext': g = extinguisher(); break;
    case 'box': g = cardboard(it.content); break;
    default: g = new THREE.Group(); g.add(sph(0.1, '#ff00ff'));
  }
  if (it.kind !== 'mop') addOutline(g, 0.025);
  g.userData.sig = itemSignature(it);
  return g;
}

export function updateItemDynamic(g, it) {
  if (it.kind === 'patty') {
    g.traverse((o) => { if (o.userData.patty) o.material.color.copy(pattyColor(it.cook || 0)); });
  }
}

const SKIN = ['#ffd7b5', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffe0c4'];
const HAIR = ['#2b1b10', '#6b3a1f', '#d9a441', '#1b1b1b', '#b5462b', '#eae3d2'];
const SHIRT = ['#3aa0ff', '#3fd16b', '#ff6fb5', '#b46bff', '#2ee6d6', '#ff8c42', '#9be15d', '#f25f5c', '#4d6cfa'];

export function buildCharacter(opts) {
  const g = new THREE.Group();
  const seed = opts.seed || 0;
  const skin = opts.skin || SKIN[seed % SKIN.length];
  const shirt = opts.shirt || SHIRT[(seed >> 2) % SHIRT.length];
  const hair = opts.hair || HAIR[(seed >> 4) % HAIR.length];
  const pants = opts.pants || ['#2d3a6b', '#3b3b3b', '#5a4632'][seed % 3];

  const body = new THREE.Group();
  g.add(body);
  const torso = mesh(new THREE.CapsuleGeometry(0.27, 0.42, 6, 14), shirt);
  torso.position.y = 0.98;
  body.add(torso);
  if (opts.apron) { const ap = box(0.4, 0.5, 0.05, '#ffffff'); ap.position.set(0, 0.88, 0.25); body.add(ap); }
  if (opts.tie) { const tie = box(0.07, 0.3, 0.03, '#e2312f'); tie.position.set(0, 1.08, 0.27); body.add(tie); }
  if (opts.coat) { const c = cyl(0.3, 0.33, 0.7, '#f4f4f4', 14); c.position.y = 0.85; body.add(c); }

  const head = new THREE.Group();
  head.position.y = 1.55;
  body.add(head);
  head.add(sph(0.24, skin));
  for (const sx of [-0.085, 0.085]) {
    const e = sph(0.035, '#1b1420', { shadow: false });
    e.position.set(sx, 0.03, 0.21);
    e.scale.z = 0.6;
    head.add(e);
    const w = sph(0.012, '#ffffff', { shadow: false });
    w.position.set(sx + 0.012, 0.045, 0.235);
    head.add(w);
  }
  const mouth = box(0.09, 0.02, 0.02, '#8a2b2b', { shadow: false });
  mouth.position.set(0, -0.08, 0.225);
  head.add(mouth);
  head.userData.mouth = mouth;

  if (opts.cap) {
    const cap = mesh(new THREE.SphereGeometry(0.25, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), opts.cap);
    cap.position.y = 0.06;
    head.add(cap);
    const brim = cyl(0.17, 0.17, 0.025, opts.cap, 16);
    brim.scale.z = 0.7;
    brim.position.set(0, 0.07, 0.2);
    head.add(brim);
  } else if (opts.hat) {
    head.add(at(cyl(0.2, 0.22, 0.04, opts.hat, 16), 0, 0.17, 0));
    head.add(at(cyl(0.15, 0.16, 0.16, opts.hat, 16), 0, 0.26, 0));
  } else if (opts.crown) {
    const cr = cyl(0.16, 0.14, 0.12, '#ffd23f', 8);
    cr.position.y = 0.27;
    head.add(cr);
  } else {
    const hr = mesh(new THREE.SphereGeometry(0.255, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), hair);
    hr.position.y = 0.02;
    hr.rotation.x = -0.25;
    head.add(hr);
    if (opts.bun) head.add(at(sph(0.1, hair), 0, 0.22, -0.12));
  }
  if (opts.glasses) {
    for (const sx of [-0.085, 0.085]) {
      const gl = cyl(0.055, 0.055, 0.015, opts.glasses, 12, { shadow: false });
      gl.rotation.x = Math.PI / 2;
      gl.position.set(sx, 0.03, 0.235);
      head.add(gl);
    }
  }

  const arms = [];
  for (const sx of [-0.33, 0.33]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.2, 0);
    const arm = mesh(new THREE.CapsuleGeometry(0.075, 0.36, 4, 8), shirt);
    arm.position.y = -0.22;
    pivot.add(arm);
    const hand = sph(0.08, skin);
    hand.position.y = -0.47;
    pivot.add(hand);
    body.add(pivot);
    arms.push(pivot);
  }
  const legs = [];
  for (const sx of [-0.12, 0.12]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.55, 0);
    const leg = mesh(new THREE.CapsuleGeometry(0.09, 0.34, 4, 8), pants);
    leg.position.y = -0.27;
    pivot.add(leg);
    const shoe = box(0.15, 0.09, 0.24, '#1b1420');
    shoe.position.set(0, -0.5, 0.04);
    pivot.add(shoe);
    g.add(pivot);
    legs.push(pivot);
  }
  addOutline(g, 0.03);
  if (opts.scale) g.scale.setScalar(opts.scale);
  g.userData = { body, head, arms, legs, phase: Math.random() * 6 };
  return g;
}

export function animateCharacter(g, dt, speed, holding, sitting) {
  const u = g.userData;
  u.phase += dt * (6 + speed * 3);
  const swing = Math.min(1, speed / 1.5) * 0.7;
  const s = Math.sin(u.phase) * swing;
  if (sitting) {
    u.legs[0].rotation.x = u.legs[1].rotation.x = -1.4;
    u.body.position.y = -0.4;
  } else {
    u.legs[0].rotation.x = s;
    u.legs[1].rotation.x = -s;
    u.body.position.y = Math.abs(Math.cos(u.phase)) * 0.05 * swing;
  }
  if (holding) {
    u.arms[0].rotation.x = u.arms[1].rotation.x = -1.3;
  } else {
    u.arms[0].rotation.x = -s * 0.8;
    u.arms[1].rotation.x = s * 0.8;
  }
}

export function customerLook(type, seed) {
  switch (type) {
    case 'kid': return { seed, scale: 0.72, cap: seed % 2 ? '#ffd23f' : null };
    case 'manager': return { seed, shirt: '#2f3542', pants: '#2f3542', tie: true };
    case 'nonna': return { seed, hair: '#d9d9d9', bun: true, glasses: '#7a5c3a', shirt: '#b46bff' };
    case 'vip': return { seed, shirt: '#ffd23f', glasses: '#111111', crown: true, pants: '#111111' };
    case 'inspector': return { seed, coat: true, hat: '#2f3542', glasses: '#333333', shirt: '#f4f4f4' };
    default: return { seed };
  }
}
