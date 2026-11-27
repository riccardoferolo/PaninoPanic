import * as THREE from 'three';
import { Sim } from './sim.js';
import { NET, PLAYER_COLORS, TIMING } from './data.js';
import { buildWorld } from './world.js';
import { Renderer } from './render.js';
import { PlayerController } from './player.js';
import * as HUD from './hud.js';
import { initAudio, play, toggleMusic, isMusicOn } from './audio.js';
import { makeTransport, supabaseSettings, saveSupabaseSettings } from './net.js';

const $ = (id) => document.getElementById(id);
const myId = 'p' + Math.random().toString(36).slice(2, 9);
const MAX_PLAYERS = 4;
const PLAY_PHASES = new Set(['prep', 'service', 'closing']);
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};

// ---------- three.js ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 160);
scene.add(camera);
const hand = new THREE.Group();
hand.position.set(0.3, -0.34, -0.62);
camera.add(hand);
const world = buildWorld(scene);
const view = new Renderer(scene, camera, hand);
const player = new PlayerController(camera, renderer.domElement);
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- menu ----------
let myColor = store.get('pp_color', PLAYER_COLORS[Math.floor(Math.random() * 4)]);
$('name').value = store.get('pp_name', '');
for (const c of PLAYER_COLORS) {
  const b = document.createElement('button');
  b.style.background = c;
  b.className = c === myColor ? 'sel' : '';
  b.onclick = () => { myColor = c; store.set('pp_color', c); [...$('colors').children].forEach((x) => x.classList.toggle('sel', x === b)); };
  $('colors').appendChild(b);
}
const sb = supabaseSettings();
$('sbUrl').value = sb.url;
$('sbKey').value = sb.key;
$('tabMode').checked = store.get('pp_tab', '0') === '1';
$('tabMode').onchange = () => store.set('pp_tab', $('tabMode').checked ? '1' : '0');
$('sbStatus').textContent = sb.url ? '✅ configurato' : '⚠️ non configurato';
$('btnSaveSb').onclick = () => { saveSupabaseSettings($('sbUrl').value, $('sbKey').value); $('sbStatus').textContent = '✅ salvato'; };
const best = +store.get('pp_best', '0');
$('record').textContent = best ? `🏆 Record: ${best} giorni senza farsi licenziare` : '';
const flash = sessionStorage.getItem('pp_msg');
if (flash) { $('menuError').textContent = flash; sessionStorage.removeItem('pp_msg'); }

const myName = () => ($('name').value.trim() || 'Chef').slice(0, 12);
const randomCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('');

$('btnSolo').onclick = () => startSession('solo', 'SOLO');
$('btnHost').onclick = () => startSession('host', randomCode());
$('btnJoin').onclick = () => {
  const code = $('joinCode').value.trim().toUpperCase();
  if (code.length !== 4) { $('menuError').textContent = 'Il codice è di 4 lettere'; return; }
  startSession('client', code);
};
$('joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });
$('btnLeave').onclick = () => leave();
$('btnQuit').onclick = () => leave();
$('btnGoMenu').onclick = () => leave();
$('btnResume').onclick = () => { $('pause').classList.add('hidden'); player.lock(); };
$('btnMusic').onclick = () => { initAudio(); const on = toggleMusic(); $('btnMusic').textContent = on ? '🎵 Musica: ON' : '🔇 Musica: OFF'; };
$('sens').value = store.get('pp_sens', '1');
window.__ppSens = +$('sens').value;
$('sens').oninput = () => { window.__ppSens = +$('sens').value; store.set('pp_sens', $('sens').value); };
$('btnStart').onclick = () => { if (S && S.mode === 'host') { S.sim.startGame(); S.started = true; broadcastLobby(); enterGame(); } };
$('btnNext').onclick = () => { if (S && S.sim) S.sim.nextDay(); };
$('btnRestart').onclick = () => { if (S && S.sim) S.sim.startGame(); };
$('clickToPlay').onclick = () => player.lock();
renderer.domElement.addEventListener('click', () => { if (S && S.inGame && PLAY_PHASES.has(curState()?.phase)) player.lock(); });

// ---------- session ----------
let S = null;
const curState = () => (S ? (S.sim ? S.sim.s : S.state) : null);

async function startSession(mode, code) {
  initAudio();
  store.set('pp_name', $('name').value.trim());
  $('menuError').textContent = mode === 'solo' ? '' : 'Connessione...';
  let transport;
  try {
    const tmode = mode === 'solo' ? 'solo' : $('tabMode').checked ? 'tab' : 'supabase';
    transport = makeTransport(tmode, code, myId);
    await transport.connect();
  } catch (err) {
    $('menuError').textContent = err.message;
    return;
  }
  $('menuError').textContent = '';
  S = {
    mode, code, t: transport, remote: {}, lastSeen: {}, hostId: mode === 'client' ? null : myId, state: null, sim: null,
    lastEv: 0, lastHostMsg: performance.now(), posAcc: 0, stateAcc: 0, lobbyAcc: 0, helloAcc: 1, inGame: false, started: false, prevPhase: null,
  };
  if (mode !== 'client') {
    S.sim = new Sim();
    S.sim.addPlayer(myId, myName(), myColor);
  }
  wireTransport();
  if (mode === 'solo') {
    S.sim.startGame();
    S.started = true;
    enterGame();
  } else {
    $('menu').classList.add('hidden');
    $('lobby').classList.remove('hidden');
    HUD.renderLobby(mode === 'host' ? S.sim.s.players : {}, mode === 'host', code);
  }
}

function broadcastLobby() {
  if (!S || S.mode !== 'host') return;
  S.t.send('lobby', { players: S.sim.s.players, started: S.started, code: S.code });
  if (!S.inGame) HUD.renderLobby(S.sim.s.players, true, S.code);
}

function wireTransport() {
  const t = S.t;
  if (S.mode === 'host') {
    t.on('hello', (p, from) => {
      const players = S.sim.s.players;
      if (!players[from] && Object.keys(players).length >= MAX_PLAYERS) { t.send('full', {}, from); return; }
      const isNew = !players[from];
      S.sim.addPlayer(from, String(p.name || 'Chef').slice(0, 12), String(p.color || '#fff').slice(0, 9));
      S.lastSeen[from] = performance.now();
      if (isNew) { broadcastLobby(); if (S.inGame) HUD.toast(`👋 ${players[from].name} è entrato nel locale`, 'good'); }
    });
    t.on('pos', (p, from) => {
      if (!S.sim.s.players[from]) return;
      S.lastSeen[from] = performance.now();
      S.remote[from] = p;
      S.sim.updatePlayer(from, p);
    });
    t.on('act', (a, from) => {
      if (!S.sim.s.players[from]) return;
      S.lastSeen[from] = performance.now();
      S.sim.handleAction(from, a);
    });
    t.on('bye', (_, from) => dropPlayer(from));
  } else if (S.mode === 'client') {
    t.on('lobby', (p, from) => {
      S.hostId = from;
      S.lastHostMsg = performance.now();
      if (!S.inGame) HUD.renderLobby(p.players, false, S.code);
    });
    t.on('state', (st, from) => {
      S.hostId = from;
      S.lastHostMsg = performance.now();
      S.state = st;
      if (!S.inGame && st.players[myId]) enterGame();
    });
    t.on('pos', (p, from) => { S.remote[from] = p; });
    t.on('bye', (_, from) => { if (from === S.hostId) leave('L\'host ha chiuso la stanza.'); else delete S.remote[from]; });
    t.on('full', () => leave('La stanza è piena (massimo 4 cuochi).'));
  }
}

function dropPlayer(pid) {
  const p = S.sim.s.players[pid];
  if (!p) return;
  S.sim.removePlayer(pid);
  delete S.remote[pid];
  delete S.lastSeen[pid];
  HUD.toast(`🚪 ${p.name} ha lasciato il locale`, 'bad');
  broadcastLobby();
}

function enterGame() {
  S.inGame = true;
  $('menu').classList.add('hidden');
  $('lobby').classList.add('hidden');
  $('hud').classList.remove('hidden');
  const ids = Object.keys(curState().players).sort();
  const idx = Math.max(0, ids.indexOf(myId));
  player.pos.set(-1.5 + idx * 1.2, 1.6, -5.6);
  player.yaw = Math.PI;
  player.pitch = -0.1;
  $('clickToPlay').classList.remove('hidden');
}

function leave(message) {
  if (S) {
    try { S.t.send('bye', {}); } catch { /* ignore */ }
    setTimeout(() => { try { S.t.close(); } catch { /* ignore */ } }, 100);
  }
  if (message) sessionStorage.setItem('pp_msg', message);
  setTimeout(() => location.reload(), 150);
}
window.addEventListener('beforeunload', () => { if (S) try { S.t.send('bye', {}); } catch { /* ignore */ } });

function sendAction(a) {
  if (!S) return;
  if (S.mode === 'client') { if (S.hostId) S.t.send('act', a, S.hostId); } else S.sim.handleAction(myId, a);
}

function buy(id) {
  initAudio();
  sendAction({ t: 'buy', id });
}

// ---------- host / network loop (runs even in background tabs) ----------
let lastNet = performance.now();
setInterval(() => {
  const now = performance.now();
  const realDt = (now - lastNet) / 1000;
  let dt = Math.min(30, realDt);
  lastNet = now;
  if (!S) return;
  if (S.mode !== 'client' && S.started) {
    S.sim.updatePlayer(myId, player.posPayload());
    while (dt > 0) { const step = Math.min(0.1, dt); S.sim.tick(step); dt -= step; }
  }
  if (S.mode === 'host') {
    S.stateAcc += realDt;
    if (S.started && S.stateAcc >= 1 / NET.stateHz) { S.stateAcc = 0; S.t.send('state', S.sim.s); }
    S.lobbyAcc += realDt;
    if (S.lobbyAcc > 1.5) { S.lobbyAcc = 0; broadcastLobby(); }
    for (const [pid, seen] of Object.entries(S.lastSeen)) if (now - seen > NET.hostTimeout * 1000) dropPlayer(pid);
  }
  if (S.mode === 'client') {
    S.helloAcc += realDt;
    if (S.helloAcc > (S.inGame ? 3 : 1)) { S.helloAcc = 0; S.t.send('hello', { name: myName(), color: myColor }, S.hostId || undefined); }
    if (now - S.lastHostMsg > NET.clientTimeout * 1000 + (S.hostId ? 0 : 6000)) leave(S.hostId ? 'Connessione con l\'host persa.' : `Nessuna stanza trovata con il codice ${S.code}.`);
  }
  if (S.mode !== 'solo' && S.inGame) {
    S.posAcc += realDt;
    if (S.posAcc >= 1 / NET.posHz) { S.posAcc = 0; S.t.send('pos', player.posPayload()); }
  }
}, 33);

// ---------- input ----------
let interactHeld = false;
let workTarget = null;
let workAcc = 0;
let target = null;
let viewSim = new Sim();

const playing = () => S && S.inGame && player.locked && PLAY_PHASES.has(curState()?.phase);
const stripTarget = (t) => ({ k: t.k, id: t.id });
const sameTarget = (a, b) => a && b && a.k === b.k && a.id === b.id;

function onInteractDown() {
  interactHeld = true;
  if (!target) return;
  const u = viewSim.interact(myId, target, 'use', true);
  if (u && u.ok) { sendAction({ t: 'use', target: stripTarget(target) }); return; }
  const w = viewSim.interact(myId, target, 'work', true);
  if (w && w.ok) { workTarget = stripTarget(target); workAcc = TIMING.workTick; return; }
  if (u && u.text) { HUD.toast(u.text, 'err'); play('error'); }
}

function onInteractUp() {
  interactHeld = false;
  workTarget = null;
}

function throwHeld(drop) {
  const st = curState();
  if (!st || !st.players[myId] || !st.players[myId].held) return;
  const f = player.forward();
  const o = camera.position.clone().addScaledVector(f, 0.45);
  o.y -= 0.15;
  sendAction({ t: 'throw', drop: !!drop, pos: [+o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2)], dir: [+f.x.toFixed(3), +f.y.toFixed(3), +f.z.toFixed(3)] });
}

document.addEventListener('keydown', (e) => {
  if (!S || !S.inGame) return;
  if (e.code === 'KeyM') { initAudio(); toggleMusic(); HUD.toast(isMusicOn() ? '🎵 Musica ON' : '🔇 Musica OFF'); }
  if (!playing()) return;
  if (e.code === 'KeyE' && !e.repeat) onInteractDown();
  if (e.code === 'KeyQ' && !e.repeat) throwHeld(false);
  if (e.code === 'Tab') e.preventDefault();
});
document.addEventListener('keyup', (e) => { if (e.code === 'KeyE') onInteractUp(); });
document.addEventListener('mousedown', (e) => { if (playing() && e.button === 0) onInteractDown(); if (playing() && e.button === 2) throwHeld(false); });
document.addEventListener('mouseup', (e) => { if (e.button === 0) onInteractUp(); });
document.addEventListener('contextmenu', (e) => { if (S && S.inGame) e.preventDefault(); });
document.addEventListener('pointerlockchange', () => {
  if (!S || !S.inGame) return;
  const locked = document.pointerLockElement === renderer.domElement;
  $('clickToPlay').classList.add('hidden');
  if (locked) { $('pause').classList.add('hidden'); return; }
  onInteractUp();
  if (PLAY_PHASES.has(curState()?.phase)) { $('pause').classList.remove('hidden'); $('btnMusic').textContent = isMusicOn() ? '🎵 Musica: ON' : '🔇 Musica: OFF'; }
});

// ---------- events from simulation ----------
const TOAST_KIND = { angry: 'bad', fire: 'bad', burnt: 'bad', slip: 'bad', splash: 'bad', unlock: 'good', fireOut: 'good', catch: 'good', swish: 'good', buy: 'good', restock: 'good', wash: 'good', door: 'good', error: 'err' };

function handleEvent(e) {
  if (e.to && e.to !== myId) return;
  let vol = 1;
  if (e.x != null && e.z != null) vol = Math.max(0.2, Math.min(1, 1.25 - Math.hypot(camera.position.x - e.x, camera.position.z - e.z) / 14));
  play(e.type, vol);
  switch (e.type) {
    case 'day': HUD.bigMessage(e.text, e.sub); break;
    case 'open': HUD.bigMessage('APERTI!', 'Arrivano i clienti'); if (e.text.includes('capo')) HUD.toast(e.text, 'bad'); break;
    case 'cash':
      if (e.x != null) view.floatText(e.text, e.x, 2.5, e.z, '#3fd16b'); else HUD.toast(e.text, 'good');
      break;
    case 'angry':
      if (e.x != null) view.floatText('😡', e.x, 2.6, e.z, '#ff3b2f');
      HUD.toast(e.text, 'bad');
      break;
    case 'splash': if (e.text) HUD.toast(e.text, 'bad'); break;
    case 'dayEnd': case 'gameover': break;
    case 'error': break;
    default:
      if (e.text) HUD.toast(e.text, TOAST_KIND[e.type] || '');
  }
}

// ---------- main render loop ----------
const clock = new THREE.Clock();
let menuT = 0;
let summaryShownFor = 0;

function frame() {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.5, clock.getDelta());
  const dt = Math.min(0.05, rawDt);
  const st = curState();
  if (!S || !S.inGame || !st || st.phase === 'lobby') {
    menuT += dt;
    world.setLights(true, 'service');
    world.setPower(true);
    world.setSign(true);
    world.setMenu(4);
    camera.position.set(Math.sin(menuT * 0.12) * 6, 2.6, 2.5 + Math.cos(menuT * 0.12) * 3.5);
    camera.lookAt(-1, 1, -4);
    renderer.render(scene, camera);
    return;
  }

  viewSim = S.sim || new Sim(st);
  for (const e of st.events) if (e.id > S.lastEv) { S.lastEv = e.id; handleEvent(e); }

  if (st.phase !== S.prevPhase) onPhaseChange(S.prevPhase, st.phase, st);
  if (st.phase === 'summary') HUD.renderShop(st, buy);

  player.enabled = PLAY_PHASES.has(st.phase) && player.locked;
  player.update(dt, st, myId, () => {
    sendAction({ t: 'slip' });
    if (st.players[myId]?.held) throwHeld(true);
  });

  target = playing() ? player.findTarget(st, (c) => {
    const u = viewSim.interact(myId, c, 'use', true);
    if (u && (u.ok || u.text)) return true;
    const w = viewSim.interact(myId, c, 'work', true);
    return !!(w && (w.ok || w.text));
  }) : null;

  let prompt = null;
  if (target) {
    const u = viewSim.interact(myId, target, 'use', true);
    const w = viewSim.interact(myId, target, 'work', true);
    prompt = u && u.ok ? u : w && w.ok ? w : (u && u.text ? u : w);
  }
  if (workTarget) {
    if (!interactHeld || !sameTarget(workTarget, target) || !(viewSim.interact(myId, workTarget, 'work', true)?.ok)) workTarget = null;
  }
  if (interactHeld && !workTarget && target) {
    const w = viewSim.interact(myId, target, 'work', true);
    const u = viewSim.interact(myId, target, 'use', true);
    if (w && w.ok && !(u && u.ok)) { workTarget = stripTarget(target); workAcc = TIMING.workTick; }
  }
  let workVal = null;
  if (workTarget) {
    workAcc += rawDt;
    while (workAcc >= TIMING.workTick) {
      workAcc -= TIMING.workTick;
      sendAction({ t: 'work', target: workTarget });
      const held = st.players[myId]?.held && st.items[st.players[myId].held];
      play(held && held.kind === 'ext' ? 'spray' : held && held.kind === 'mop' ? 'scrub' : workTarget.k === 'slot' && workTarget.id === 'sink' ? 'wash' : workTarget.k === 'table' ? 'scrub' : 'chop', 0.8);
      if (held && held.kind === 'ext') {
        const f = player.forward();
        for (let i = 0; i < 6; i++) view.spawnParticle(camera.position.clone().addScaledVector(f, 0.6).add(new THREE.Vector3(0, -0.3, 0)), f.clone().multiplyScalar(5).add(new THREE.Vector3((Math.random() - 0.5) * 1.5, (Math.random() - 0.5), (Math.random() - 0.5) * 1.5)), '#ffffff', 0.25, 0.5, 3);
      }
    }
    workVal = workValue(st, workTarget);
  }

  view.setTarget(target ? { x: target.x, y: target.k === 'dirt' ? 0.02 : target.y, z: target.z } : null, target ? Math.min(target.r, 0.6) : 0, target && (target.k === 'dirt' || target.k === 'table'));
  const myHeld = st.players[myId]?.held && st.items[st.players[myId].held];
  HUD.updateHUD(st, { prompt, work: workVal, held: myHeld ? viewSim.itemName(myHeld) : '' });

  world.setLights(st.lights, st.phase);
  world.setPower(st.power);
  world.setSign(st.open);
  world.setMenu(st.day);
  world.setTables(st.tables);
  world.setTrays(st.trays);
  world.setStock(st.stock, st.day);
  world.setUpgrades(st.upgrades);
  world.update(dt, view.t, st.fires);

  const remote = {};
  for (const [pid, p] of Object.entries(S.remote)) if (pid !== myId && st.players[pid]) remote[pid] = p;
  view.update(st, { myId, remote, isHost: !!S.sim }, dt);
  hand.position.y = -0.34 + Math.sin(player.bob) * 0.01;
  renderer.render(scene, camera);
}

function workValue(st, t) {
  if (t.k === 'slot') {
    const it = st.slots[t.id] && st.items[st.slots[t.id]];
    if (!it) return null;
    if (it.kind === 'tray') return it.wash || 0;
    return it.chop ?? null;
  }
  if (t.k === 'table') return st.tables[t.id]?.clean ?? null;
  if (t.k === 'dirt') { const d = st.dirt.find((x) => x.id === t.id); return d ? 1 - d.hp : null; }
  if (t.k === 'fire') { const f = st.fires[t.id]; return f ? 1 - f.hp : null; }
  return null;
}

function onPhaseChange(prev, phase, st) {
  S.prevPhase = phase;
  const isHost = !!S.sim;
  $('summary').classList.toggle('hidden', phase !== 'summary');
  $('gameover').classList.toggle('hidden', phase !== 'gameover');
  if (phase === 'summary' || phase === 'gameover') {
    document.exitPointerLock?.();
    $('pause').classList.add('hidden');
    $('clickToPlay').classList.add('hidden');
  }
  if (phase === 'summary') HUD.renderSummary(st, isHost, buy);
  if (phase === 'gameover') {
    const days = Math.max(0, st.day - 1);
    const b = Math.max(+store.get('pp_best', '0'), days);
    store.set('pp_best', String(b));
    HUD.renderGameOver(st, b);
    $('btnRestart').classList.toggle('hidden', !isHost);
    play('gameover');
  }
  if (phase === 'prep' && (prev === 'summary' || prev === 'gameover')) {
    if (!player.locked) $('clickToPlay').classList.remove('hidden');
    player.pos.set(player.pos.x, 1.6, player.pos.z);
  }
}

requestAnimationFrame(frame);

window.__pp = { get S() { return S; }, player, view, sendAction, camera, get target() { return target; } };
