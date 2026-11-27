import * as THREE from 'three';
import { ROOM, COLLIDERS, TABLES, SLOTS, SOURCES, TRAY_RACK, TRASH, REGISTER, SWITCHES, TABLE_Y } from './data.js';
import { SLOT_MAP, SEAT_MAP } from './sim.js';

const EYE = 1.6;
const RADIUS = 0.32;
const REACH = 2.7;
const STATIC_BLOCKS = [
  ...COLLIDERS,
  ...TABLES.map((t) => ({ x1: t.x - 0.55, x2: t.x + 0.55, z1: t.z - 0.38, z2: t.z + 0.38 })),
  { x1: -10, x2: -4.05, z1: 7.95, z2: 8.4 }, { x1: -1.95, x2: 10, z1: 7.95, z2: 8.4 },
];

export class PlayerController {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.pos = new THREE.Vector3(0, EYE, -5.5);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;
    this.pitch = -0.15;
    this.keys = {};
    this.locked = false;
    this.slipT = 0;
    this.slipCooldown = 0;
    this.bob = 0;
    this.onGround = true;
    this.speedMult = 1;
    this.enabled = true;
    document.addEventListener('keydown', (e) => { this.keys[e.code] = true; });
    document.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      const sens = 0.0022 * (window.__ppSens || 1);
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = Math.max(-1.45, Math.min(1.35, this.pitch));
    });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === this.dom; });
    window.addEventListener('blur', () => { this.keys = {}; });
  }

  lock() {
    if (!this.locked) this.dom.requestPointerLock?.();
  }

  forward() {
    return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  collide(nx, nz) {
    nx = Math.max(ROOM.minX + RADIUS, Math.min(ROOM.maxX - RADIUS, nx));
    nz = Math.max(ROOM.minZ + RADIUS, Math.min(ROOM.maxZ - RADIUS + (Math.abs(nx + 3) < 0.7 ? 0 : 0), nz));
    for (const b of STATIC_BLOCKS) {
      const cx = Math.max(b.x1, Math.min(b.x2, nx));
      const cz = Math.max(b.z1, Math.min(b.z2, nz));
      const dx = nx - cx, dz = nz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < RADIUS * RADIUS) {
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          nx = cx + (dx / d) * RADIUS;
          nz = cz + (dz / d) * RADIUS;
        } else {
          const pushes = [[b.x1 - RADIUS - nx, 0], [b.x2 + RADIUS - nx, 0], [0, b.z1 - RADIUS - nz], [0, b.z2 + RADIUS - nz]];
          pushes.sort((a, c) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(c[0]) - Math.abs(c[1]));
          nx += pushes[0][0]; nz += pushes[0][1];
        }
      }
    }
    return [nx, nz];
  }

  update(dt, state, myId, onSlip) {
    const k = this.keys;
    const shoes = 1 + 0.15 * ((state.upgrades && state.upgrades.shoes) || 0);
    let ix = 0, iz = 0;
    if (this.enabled) {
      if (k.KeyW || k.ArrowUp) iz -= 1;
      if (k.KeyS || k.ArrowDown) iz += 1;
      if (k.KeyA || k.ArrowLeft) ix -= 1;
      if (k.KeyD || k.ArrowRight) ix += 1;
    }
    const sprint = k.ShiftLeft || k.ShiftRight;
    const maxSpeed = (sprint ? 6.2 : 4.3) * shoes;
    const len = Math.hypot(ix, iz) || 1;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = (ix * cos + iz * sin) / len;
    const wz = (-ix * sin + iz * cos) / len;
    this.slipCooldown -= dt;
    if (this.slipT > 0) {
      this.slipT -= dt;
      this.yaw += dt * 9;
      this.vel.multiplyScalar(Math.pow(0.4, dt));
    } else {
      const accel = 40;
      this.vel.x += (wx * maxSpeed - this.vel.x) * Math.min(1, accel * dt / maxSpeed);
      this.vel.z += (wz * maxSpeed - this.vel.z) * Math.min(1, accel * dt / maxSpeed);
      if (!ix && !iz) this.vel.multiplyScalar(Math.pow(0.0001, dt));
    }
    if (this.enabled && k.Space && this.onGround) { this.vel.y = 4.6; this.onGround = false; }
    this.vel.y -= 14 * dt;
    let ny = this.pos.y + this.vel.y * dt;
    if (ny <= EYE) { ny = EYE; this.vel.y = 0; this.onGround = true; }
    const [nx, nz] = this.collide(this.pos.x + this.vel.x * dt, this.pos.z + this.vel.z * dt);
    this.pos.set(nx, ny, nz);

    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (!(state.upgrades && state.upgrades.antislip) && this.slipT <= 0 && this.slipCooldown <= 0 && speed > 2.6 && this.onGround) {
      const puddle = (state.dirt || []).find((d) => d.kind === 'puddle' && (d.x - nx) ** 2 + (d.z - nz) ** 2 < (d.r * 0.85) ** 2);
      if (puddle) {
        this.slipT = 0.9;
        this.slipCooldown = 2.5;
        this.vel.x *= 1.6; this.vel.z *= 1.6;
        onSlip?.();
      }
    }
    this.bob += dt * speed * 2.2;
    const bobY = this.onGround ? Math.sin(this.bob) * 0.035 * Math.min(1, speed / 4) : 0;
    this.camera.position.set(this.pos.x, this.pos.y + bobY, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, this.slipT > 0 ? Math.sin(this.slipT * 20) * 0.3 : 0, 'YXZ');
  }

  interactables(state) {
    const list = [];
    for (const s of SLOTS) {
      const it = state.slots[s.id] && state.items[state.slots[s.id]];
      if (s.type === 'tool') { list.push({ k: 'slot', id: s.id, x: s.x, y: 0.6, z: s.z, r: 0.45 }); continue; }
      list.push({ k: 'slot', id: s.id, x: s.x, y: s.y + (it ? 0.08 : 0.03), z: s.z, r: 0.34 });
    }
    for (const t of TABLES) {
      for (const se of t.seats) if (state.slots[se.id]) list.push({ k: 'slot', id: se.id, x: se.slot.x, y: TABLE_Y + 0.05, z: se.slot.z, r: 0.3 });
      list.push({ k: 'table', id: t.id, x: t.x, y: TABLE_Y, z: t.z, r: 0.6 });
    }
    for (const s of SOURCES) list.push({ k: 'source', id: s.id, x: s.x, y: s.y + 0.08, z: s.z, r: s.r });
    list.push({ k: 'rack', id: 'rack', x: TRAY_RACK.x, y: TRAY_RACK.y + 0.2, z: TRAY_RACK.z, r: TRAY_RACK.r });
    list.push({ k: 'trash', id: 'trash', x: TRASH.x, y: TRASH.y, z: TRASH.z, r: TRASH.r });
    list.push({ k: 'register', id: 'register', x: REGISTER.x, y: REGISTER.y, z: REGISTER.z, r: REGISTER.r });
    for (const s of SWITCHES) list.push({ k: 'switch', id: s.id, x: s.x, y: s.y, z: s.z, r: s.r });
    for (const it of Object.values(state.items)) if (it.loc && it.loc.t === 'floor') list.push({ k: 'floor', id: it.id, x: it.loc.x, y: (it.loc.y || 0) + 0.12, z: it.loc.z, r: it.kind === 'box' ? 0.45 : 0.3 });
    for (const d of state.dirt || []) list.push({ k: 'dirt', id: d.id, x: d.x, y: 0.02, z: d.z, r: d.r });
    if (state.fires?.grill) list.push({ k: 'fire', id: 'grill', x: -6.2, y: 1.2, z: -7.25, r: 1.3 });
    if (state.fires?.fryer) list.push({ k: 'fire', id: 'fryer', x: -2.7, y: 1.2, z: -7.25, r: 0.9 });
    return list;
  }

  findTarget(state, filter) {
    const o = this.camera.position;
    const d = this.forward();
    let best = null, bestScore = Infinity;
    for (const c of this.interactables(state)) {
      const vx = c.x - o.x, vy = c.y - o.y, vz = c.z - o.z;
      const t = vx * d.x + vy * d.y + vz * d.z;
      if (t < 0.1 || t > REACH + c.r * 0.5) continue;
      const perp2 = vx * vx + vy * vy + vz * vz - t * t;
      if (perp2 > c.r * c.r) continue;
      if (filter && !filter(c)) continue;
      const score = t + Math.sqrt(Math.max(0, perp2)) * 1.5;
      if (score < bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  posPayload() {
    return { x: +this.pos.x.toFixed(2), y: +this.pos.y.toFixed(2), z: +this.pos.z.toFixed(2), yaw: +this.yaw.toFixed(2), slip: this.slipT > 0 ? 1 : 0 };
  }
}

export { SLOT_MAP, SEAT_MAP };
