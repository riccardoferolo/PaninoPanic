import * as THREE from 'three';
import { buildItem, itemSignature, updateItemDynamic, buildCharacter, animateCharacter, customerLook, canvasTexture, roundRect } from './models.js';
import { SLOT_MAP, SEAT_MAP } from './sim.js';
import { EMOJI, TABLE_Y } from './data.js';

const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

function makeCanvasSprite(w, h, scaleX, scaleY) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(scaleX, scaleY, 1);
  sp.userData = { canvas: c, tex, key: null };
  return sp;
}

function drawBar(sp, key, fn) {
  if (sp.userData.key === key) return;
  sp.userData.key = key;
  const c = sp.userData.canvas;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  fn(ctx, c.width, c.height);
  sp.userData.tex.needsUpdate = true;
}

function progressDraw(v, mode) {
  return (ctx, w, h) => {
    ctx.fillStyle = '#1b1420';
    roundRect(ctx, 2, 2, w - 4, h - 4, h / 2 - 2); ctx.fill();
    let col = '#3fd16b', fill = v;
    if (mode === 'cook') {
      if (v >= 2) { col = '#111'; fill = 1; } else if (v >= 1) { col = v > 1.55 ? '#ff3b2f' : '#ffb020'; fill = v - 1; ctx.fillStyle = '#3fd16b'; roundRect(ctx, 6, 6, w - 12, h - 12, h / 2 - 6); ctx.fill(); } else fill = v;
    }
    if (mode === 'cook' && v >= 1 && v < 2) { ctx.fillStyle = col; roundRect(ctx, 6, 6, Math.max(h - 12, (w - 12) * fill), h - 12, h / 2 - 6); ctx.fill(); }
    else { ctx.fillStyle = col; roundRect(ctx, 6, 6, Math.max(h - 12, (w - 12) * Math.min(1, fill)), h - 12, h / 2 - 6); ctx.fill(); }
    if (mode === 'cook' && v >= 1) {
      ctx.font = `bold ${h - 10}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(v >= 2 ? '💀' : v > 1.55 ? '⚠️' : '✅', w / 2, h / 2 + 2);
    }
  };
}

export class Renderer {
  constructor(scene, camera, hand) {
    this.scene = scene;
    this.camera = camera;
    this.hand = hand;
    this.items = new Map();
    this.customers = new Map();
    this.players = new Map();
    this.dirt = new Map();
    this.bars = new Map();
    this.particles = [];
    this.floaters = [];
    this.t = 0;
    this.dirtTex = canvasTexture(128, 128, (ctx) => {
      ctx.fillStyle = 'rgba(110,70,35,0.85)';
      for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(64 + Math.cos(i * 2.3) * 28, 64 + Math.sin(i * 1.7) * 28, 18 + (i % 3) * 8, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = 'rgba(60,40,20,0.9)';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(30 + i * 14, 40 + (i % 2) * 50, 5, 0, Math.PI * 2); ctx.fill(); }
    });
    this.puddleMat = new THREE.MeshStandardMaterial({ color: '#4fb7ff', transparent: true, opacity: 0.65, roughness: 0.05, metalness: 0.2 });
    this.dirtMat = new THREE.MeshBasicMaterial({ map: this.dirtTex, transparent: true, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false, transparent: true }));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.renderOrder = 999;
    this.ring.visible = false;
    scene.add(this.ring);
    this.sparkTex = canvasTexture(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    });
  }

  itemWorldPos(it, state, myId) {
    const l = it.loc;
    if (!l) return null;
    if (l.t === 'slot') {
      const s = SLOT_MAP[l.id] || SEAT_MAP[l.id]?.slot;
      if (!s) return null;
      return new THREE.Vector3(s.x, s.y, s.z);
    }
    if (l.t === 'floor') return new THREE.Vector3(l.x, l.y || 0, l.z);
    if (l.t === 'air') return new THREE.Vector3(l.x, l.y, l.z);
    if (l.t === 'cust') {
      const cv = this.customers.get(l.id);
      if (!cv) return null;
      const g = cv.g;
      const sc = g.scale.x;
      return new THREE.Vector3(g.position.x + Math.sin(g.rotation.y) * 0.42 * sc, 0.95 * sc, g.position.z + Math.cos(g.rotation.y) * 0.42 * sc);
    }
    if (l.t === 'player' && l.id !== myId) {
      const pv = this.players.get(l.id);
      if (!pv) return null;
      const g = pv.g;
      return new THREE.Vector3(g.position.x + Math.sin(g.rotation.y) * 0.5, 1.0, g.position.z + Math.cos(g.rotation.y) * 0.5);
    }
    return null;
  }

  syncItems(state, myId, dt) {
    const seen = new Set();
    for (const it of Object.values(state.items)) {
      seen.add(it.id);
      let v = this.items.get(it.id);
      const sig = itemSignature(it);
      if (!v || v.sig !== sig) {
        if (v) v.g.removeFromParent();
        v = { g: buildItem(it), sig, init: false };
        this.items.set(it.id, v);
      }
      updateItemDynamic(v.g, it);
      const g = v.g;
      const mine = it.loc && it.loc.t === 'player' && it.loc.id === myId;
      if (mine) {
        if (g.parent !== this.hand) this.hand.add(g);
        g.position.set(0, 0, 0);
        g.rotation.set(0, 0, 0);
        if (it.kind === 'tray' || it.kind === 'box') g.position.set(-0.28, -0.12, -0.12);
        if (it.kind === 'mop') { g.position.set(0.1, -0.9, 0.1); g.rotation.set(-0.5, 0, 0.3); }
        if (it.kind === 'ext') { g.position.set(0, -0.2, 0); g.rotation.set(-0.6, 0, 0); }
        g.scale.setScalar(it.kind === 'tray' || it.kind === 'box' ? 0.9 : 1.15);
        v.init = false;
        continue;
      }
      if (g.parent !== this.scene) this.scene.add(g);
      g.scale.setScalar(1);
      const p = this.itemWorldPos(it, state, myId);
      if (!p) { g.visible = false; continue; }
      g.visible = true;
      if (it.loc.t === 'slot' && SLOT_MAP[it.loc.id]?.type === 'tool') {
        g.rotation.set(0, 0, it.kind === 'mop' ? -0.18 : 0);
      } else if (it.loc.t === 'air') {
        g.rotation.x += dt * 8; g.rotation.z += dt * 5;
      } else if (it.loc.t === 'floor') {
        g.rotation.set(0, (it.id.charCodeAt(it.id.length - 1) % 7), it.kind === 'mop' ? Math.PI / 2 - 0.05 : 0);
        if (it.kind === 'mop') p.y += 0.05;
      } else if (it.loc.t === 'cust' || it.loc.t === 'player') {
        const owner = it.loc.t === 'cust' ? this.customers.get(it.loc.id) : this.players.get(it.loc.id);
        g.rotation.set(0, owner ? owner.g.rotation.y : 0, 0);
      } else g.rotation.set(0, 0, 0);
      if (!v.init || it.loc.t !== 'air') { g.position.copy(p); v.init = true; } else g.position.lerp(p, Math.min(1, dt * 14));
    }
    for (const [id, v] of this.items) if (!seen.has(id)) { v.g.removeFromParent(); this.items.delete(id); }
  }

  syncBars(state) {
    const want = new Map();
    for (const it of Object.values(state.items)) {
      if (!it.loc || it.loc.t !== 'slot') continue;
      const s = SLOT_MAP[it.loc.id];
      if (!s) continue;
      let val = null, mode = 'progress';
      if ((s.type === 'grill' || s.type === 'fryer') && (it.cook > 0)) { val = it.cook; mode = 'cook'; }
      else if (s.type === 'soda' && it.kind === 'cup' && it.fill > 0 && it.fill < 1) val = it.fill;
      else if (s.type === 'board' && it.chop > 0 && it.chop < 1) val = it.chop;
      else if (s.type === 'sink' && it.dirty && it.wash > 0) val = it.wash;
      if (val != null) want.set(it.id, { val, mode, x: s.x, y: s.y + 0.45, z: s.z });
    }
    for (const [id, w] of want) {
      let sp = this.bars.get(id);
      if (!sp) { sp = makeCanvasSprite(160, 34, 0.5, 0.106); sp.renderOrder = 10; this.scene.add(sp); this.bars.set(id, sp); }
      sp.position.set(w.x, w.y, w.z);
      const q = Math.round(w.val * 20) / 20;
      drawBar(sp, `${w.mode}${q}`, progressDraw(q, w.mode));
      sp.visible = !(w.mode === 'cook' && w.val >= 1 && w.val < 1.55) || Math.floor(this.t * 2) % 2 === 0 || true;
      if (w.mode === 'cook' && w.val > 1.55 && w.val < 2) sp.scale.set(0.5 + Math.sin(this.t * 14) * 0.04, 0.106, 1);
    }
    for (const [id, sp] of this.bars) if (!want.has(id)) { sp.removeFromParent(); this.bars.delete(id); }
  }

  bubbleFor(c, state) {
    const pf = Math.max(0, Math.min(1, c.patience / c.maxPatience));
    const pq = Math.round(pf * 12);
    const ticket = state.tickets.find((k) => k.cid === c.id);
    let icons = '', label = '', showBar = false;
    if (c.type === 'inspector') icons = '🕵️📋';
    else if (c.state === 'queue') { icons = state.queue[0] === c.id && !c.path.length ? '❗' : '💭'; showBar = true; }
    else if ((c.state === 'waiting' || c.state === 'pickup') && ticket) {
      label = `#${ticket.num}`;
      const items = ticket.items;
      icons = (items.includes('patty') ? EMOJI.burger : '') + items.filter((k) => !['bun', 'patty'].includes(k)).map((k) => EMOJI[k]).join('');
      showBar = true;
    } else if (c.state === 'eating') icons = '😋';
    else if (c.state === 'toTable') icons = '😄';
    else if (c.state === 'leaving') icons = c.mood === 'angry' ? '😡' : c.mood === 'happy' ? '😍' : c.mood === 'meh' ? '😒' : '🙂';
    if (c.type === 'vip' && c.state !== 'leaving') icons = '⭐' + icons;
    const key = `${icons}|${label}|${showBar ? pq : ''}`;
    return { key, draw: (ctx, w, h) => {
      const hasLabel = !!label;
      ctx.font = `48px ${EMOJI_FONT}`;
      const tw = Math.min(w - 20, ctx.measureText(icons).width + (hasLabel ? 90 : 0) + 34);
      const x0 = (w - tw) / 2;
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, x0, 6, tw, 76, 26); ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = '#1b1420'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w / 2 - 12, 80); ctx.lineTo(w / 2, 96); ctx.lineTo(w / 2 + 12, 80); ctx.fill();
      ctx.textBaseline = 'middle';
      let x = x0 + 17;
      if (hasLabel) { ctx.fillStyle = '#e2312f'; ctx.font = '900 38px "Baloo 2","Arial Black",sans-serif'; ctx.textAlign = 'left'; ctx.fillText(label, x, 46); x += 88; }
      ctx.font = `46px ${EMOJI_FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = '#000';
      ctx.fillText(icons, x, 48);
      if (showBar) {
        ctx.fillStyle = '#1b1420'; roundRect(ctx, w / 2 - 80, 104, 160, 20, 10); ctx.fill();
        ctx.fillStyle = pf > 0.5 ? '#3fd16b' : pf > 0.25 ? '#ffb020' : '#ff3b2f';
        roundRect(ctx, w / 2 - 77, 107, Math.max(14, 154 * pf), 14, 7); ctx.fill();
      }
    } };
  }

  syncCustomers(state, dt, isHost) {
    const seen = new Set();
    for (const c of state.customers) {
      seen.add(c.id);
      let v = this.customers.get(c.id);
      if (!v) {
        const g = buildCharacter(customerLook(c.type, c.look));
        g.position.set(c.x, 0, c.z);
        g.rotation.y = c.yaw;
        this.scene.add(g);
        const bubble = makeCanvasSprite(384, 132, 1.25, 0.43);
        bubble.renderOrder = 20;
        bubble.material.depthTest = false;
        this.scene.add(bubble);
        v = { g, bubble, last: new THREE.Vector3(c.x, 0, c.z) };
        this.customers.set(c.id, v);
      }
      const g = v.g;
      const target = new THREE.Vector3(c.x, 0, c.z);
      const before = g.position.clone();
      if (isHost) g.position.copy(target); else g.position.lerp(target, Math.min(1, dt * 8));
      if (c.state === 'eating' && c.seat) {
        const seat = SEAT_MAP[c.seat];
        g.position.set(seat.sx, 0, seat.sz);
      }
      let dy = c.yaw - g.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      g.rotation.y += dy * Math.min(1, dt * 10);
      const speed = before.distanceTo(g.position) / Math.max(dt, 1e-4);
      const holding = Object.values(state.items).some((i) => i.loc && i.loc.t === 'cust' && i.loc.id === c.id);
      animateCharacter(g, dt, speed, holding, c.state === 'eating');
      if (c.mood === 'angry' && c.state === 'leaving') g.userData.head.rotation.z = Math.sin(this.t * 20) * 0.15;
      const b = this.bubbleFor(c, state);
      drawBar(v.bubble, b.key, b.draw);
      const sc = g.scale.x;
      v.bubble.position.set(g.position.x, (c.state === 'eating' ? 1.75 : 2.15) * sc + 0.1, g.position.z);
    }
    for (const [id, v] of this.customers) if (!seen.has(id)) { v.g.removeFromParent(); v.bubble.removeFromParent(); this.customers.delete(id); }
  }

  syncPlayers(remote, roster, state, dt) {
    const seen = new Set();
    for (const [pid, r] of Object.entries(remote)) {
      const info = roster[pid];
      if (!info) continue;
      seen.add(pid);
      let v = this.players.get(pid);
      if (!v) {
        const g = buildCharacter({ seed: pid.length * 7 + pid.charCodeAt(1), cap: info.color, shirt: info.color, apron: true });
        this.scene.add(g);
        const tag = makeCanvasSprite(320, 70, 1.1, 0.24);
        tag.material.depthTest = false;
        tag.renderOrder = 21;
        this.scene.add(tag);
        v = { g, tag };
        this.players.set(pid, v);
        g.position.set(r.x, 0, r.z);
      }
      drawBar(v.tag, info.name + info.color, (ctx, w, h) => {
        ctx.font = '900 40px "Baloo 2","Arial Black",sans-serif';
        const tw = ctx.measureText(info.name).width + 40;
        ctx.fillStyle = info.color; roundRect(ctx, (w - tw) / 2, 6, tw, h - 12, 24); ctx.fill();
        ctx.lineWidth = 5; ctx.strokeStyle = '#1b1420'; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.strokeStyle = '#1b1420'; ctx.lineWidth = 6; ctx.strokeText(info.name, w / 2, h / 2 + 3); ctx.fillText(info.name, w / 2, h / 2 + 3);
      });
      const g = v.g;
      const before = g.position.clone();
      g.position.lerp(new THREE.Vector3(r.x, Math.max(0, r.y - 1.6), r.z), Math.min(1, dt * 12));
      let dy = r.yaw + Math.PI - g.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      g.rotation.y += dy * Math.min(1, dt * 12);
      g.rotation.z = r.slip ? Math.sin(this.t * 18) * 0.5 : 0;
      const speed = before.distanceTo(g.position) / Math.max(dt, 1e-4);
      animateCharacter(g, dt, speed, !!(state.players[pid] && state.players[pid].held), false);
      v.tag.position.set(g.position.x, g.position.y + 2.15, g.position.z);
    }
    for (const [id, v] of this.players) if (!seen.has(id)) { v.g.removeFromParent(); v.tag.removeFromParent(); this.players.delete(id); }
  }

  syncDirt(state) {
    const seen = new Set();
    for (const d of state.dirt) {
      seen.add(d.id);
      let m = this.dirt.get(d.id);
      if (!m) {
        m = new THREE.Mesh(new THREE.CircleGeometry(d.r, 20), d.kind === 'puddle' ? this.puddleMat : this.dirtMat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = Math.random() * 6;
        m.position.set(d.x, 0.012 + Math.random() * 0.004, d.z);
        if (d.kind === 'puddle') m.scale.set(1, 0.7 + Math.random() * 0.3, 1);
        this.scene.add(m);
        this.dirt.set(d.id, m);
      }
      m.scale.x = Math.max(0.2, d.hp);
      m.scale.y = Math.max(0.2, d.hp) * (d.kind === 'puddle' ? 0.8 : 1);
    }
    for (const [id, m] of this.dirt) if (!seen.has(id)) { m.removeFromParent(); this.dirt.delete(id); }
  }

  spawnParticle(pos, vel, color, size, life, grow = 1) {
    let p = this.particles.find((x) => !x.alive);
    if (!p) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sparkTex, transparent: true, depthWrite: false, blending: THREE.NormalBlending }));
      this.scene.add(sp);
      p = { sp };
      this.particles.push(p);
    }
    Object.assign(p, { alive: true, vel: vel.clone(), life, max: life, size, grow });
    p.sp.visible = true;
    p.sp.position.copy(pos);
    p.sp.material.color.set(color);
    p.sp.scale.setScalar(size);
  }

  effects(state, dt) {
    const rate = (n) => Math.random() < n * dt;
    for (const [st, cx, w] of [['grill', -6.2, 3], ['fryer', -2.7, 2]]) {
      const f = state.fires[st];
      if (!f) continue;
      for (let i = 0; i < 3; i++) if (rate(25)) this.spawnParticle(new THREE.Vector3(cx + (Math.random() - 0.5) * w, 1.05, -7.3 + (Math.random() - 0.5) * 0.8), new THREE.Vector3(0, 1.6 + Math.random(), 0), Math.random() < 0.5 ? '#ff7a1a' : '#ffd23f', 0.35, 0.7, 0.4);
      if (rate(8)) this.spawnParticle(new THREE.Vector3(cx + (Math.random() - 0.5) * w, 1.8, -7.3), new THREE.Vector3(0, 0.8, 0.2), '#555555', 0.5, 1.6, 2.5);
    }
    for (const it of Object.values(state.items)) {
      if (!it.loc || it.loc.t !== 'slot') continue;
      const s = SLOT_MAP[it.loc.id];
      if (!s || !state.power) continue;
      if (s.type === 'grill' && it.cook != null && it.cook < 2 && rate(3)) this.spawnParticle(new THREE.Vector3(s.x + (Math.random() - 0.5) * 0.2, s.y + 0.1, s.z), new THREE.Vector3(0, 0.6, 0), '#ffffff', 0.12, 0.8, 2);
      if ((s.type === 'grill' || s.type === 'fryer') && it.cook >= 1.6 && rate(6)) this.spawnParticle(new THREE.Vector3(s.x, s.y + 0.15, s.z), new THREE.Vector3(0, 0.7, 0), it.cook >= 2 ? '#222222' : '#777777', 0.2, 1.2, 2.5);
      if (s.type === 'fryer' && it.cook < 1 && rate(5)) this.spawnParticle(new THREE.Vector3(s.x + (Math.random() - 0.5) * 0.4, s.y + 0.03, s.z + (Math.random() - 0.5) * 0.4), new THREE.Vector3(0, 0.25, 0), '#fff3b0', 0.06, 0.4, 1);
    }
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; p.sp.visible = false; continue; }
      p.sp.position.addScaledVector(p.vel, dt);
      const k = p.life / p.max;
      p.sp.material.opacity = Math.min(1, k * 1.5);
      p.sp.scale.setScalar(p.size * (1 + (1 - k) * (p.grow - 1)));
    }
  }

  burst(pos, color, n = 12, speed = 2) {
    for (let i = 0; i < n; i++) this.spawnParticle(pos, new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed), color, 0.12, 0.6, 0.5);
  }

  floatText(text, x, y, z, color = '#3fd16b') {
    const sp = makeCanvasSprite(512, 90, 2.4, 0.42);
    sp.material.depthTest = false;
    sp.renderOrder = 30;
    drawBar(sp, text, (ctx, w, h) => {
      ctx.font = `900 54px "Baloo 2","Arial Black",${EMOJI_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 10; ctx.strokeStyle = '#1b1420'; ctx.strokeText(text, w / 2, h / 2);
      ctx.fillStyle = color; ctx.fillText(text, w / 2, h / 2);
    });
    sp.position.set(x, y, z);
    this.scene.add(sp);
    this.floaters.push({ sp, life: 2 });
  }

  updateFloaters(dt) {
    for (const f of this.floaters) {
      f.life -= dt;
      f.sp.position.y += dt * 0.6;
      f.sp.material.opacity = Math.min(1, f.life);
      if (f.life <= 0) { f.sp.removeFromParent(); f.sp.material.map.dispose(); f.sp.material.dispose(); }
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  setTarget(pos, r, flat) {
    if (!pos) { this.ring.visible = false; return; }
    this.ring.visible = true;
    this.ring.position.set(pos.x, pos.y + 0.02, pos.z);
    if (flat) this.ring.rotation.set(Math.PI / 2, 0, 0); else this.ring.quaternion.copy(this.camera.quaternion);
    const s = Math.max(0.22, Math.min(0.5, r * 0.85)) * (1 + Math.sin(this.t * 8) * 0.06);
    this.ring.scale.set(s / 0.4, s / 0.4, s / 0.4);
  }

  update(state, opts, dt) {
    this.t += dt;
    this.syncCustomers(state, dt, opts.isHost);
    this.syncPlayers(opts.remote, state.players, state, dt);
    this.syncItems(state, opts.myId, dt);
    this.syncBars(state);
    this.syncDirt(state);
    this.effects(state, dt);
    this.updateFloaters(dt);
  }
}

export { TABLE_Y };
