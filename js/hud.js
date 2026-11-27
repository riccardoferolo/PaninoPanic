import { EMOJI, NAMES, TABLES, UPGRADES, SOURCES, unlockedFor } from './data.js';
import { upgradeCost } from './sim.js';

const $ = (id) => document.getElementById(id);
const fmt = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PHASE_LABEL = { prep: '🧹 Preparazione', service: '🍔 Servizio', closing: '🕒 Chiusura', summary: '📊 Resoconto', gameover: '💀 Game over' };

export function orderIcons(items) {
  return (items.includes('patty') ? EMOJI.burger : '') + items.filter((k) => !['bun', 'patty'].includes(k)).map((k) => EMOJI[k]).join('') || (items.includes('bun') ? EMOJI.bun : '');
}

let lastTicketsKey = '';
let lastChecklistKey = '';

export function updateHUD(state, ctx) {
  $('hudDay').textContent = `Giorno ${state.day}`;
  $('hudPhase').textContent = PHASE_LABEL[state.phase] || '';
  const tEl = $('hudTime');
  tEl.textContent = state.phase === 'prep' ? `Apertura tra ${fmt(state.phaseTime)}` : state.phase === 'service' ? `⏱ ${fmt(state.phaseTime)}` : state.phase === 'closing' ? `Ultimi clienti ${fmt(Math.max(0, state.phaseTime))}` : '';
  tEl.classList.toggle('urgent', (state.phase === 'prep' && state.phaseTime < 15) || (state.phase === 'service' && state.phaseTime < 20));
  $('hudEarned').textContent = `${state.dayEarned}€`;
  $('hudTarget').textContent = `/ ${state.target}€`;
  const bar = $('hudTargetBar');
  bar.style.width = `${Math.max(0, Math.min(100, (state.dayEarned / Math.max(1, state.target)) * 100))}%`;
  bar.classList.toggle('done', state.dayEarned >= state.target);
  $('hudBank').textContent = `💰 ${state.money}€`;
  const comboOn = state.combo && state.combo.n > 1 && state.t - state.combo.last < 22;
  $('hudCombo').classList.toggle('hidden', !comboOn);
  if (comboOn) $('hudCombo').textContent = `🔥 COMBO x${state.combo.n}`;
  $('hudStrike').classList.toggle('hidden', !(state.strikes > 0));

  const prep = state.phase === 'prep';
  $('checklist').classList.toggle('hidden', !prep);
  $('tickets').classList.toggle('hidden', prep);
  if (prep) renderChecklist(state); else renderTickets(state);
  renderStock(state);

  const held = ctx.held;
  $('held').textContent = held ? `In mano: ${held}` : '';
  const p = $('prompt');
  if (ctx.prompt) {
    p.className = ctx.prompt.ok ? '' : 'no';
    p.innerHTML = ctx.prompt.ok ? `<span class="key">${ctx.prompt.work ? 'Tieni E' : 'E'}</span>${esc(ctx.prompt.text)}` : esc(ctx.prompt.text);
  } else p.innerHTML = '';
  $('crosshair').classList.toggle('active', !!(ctx.prompt && ctx.prompt.ok));
  const ring = $('workRing');
  ring.classList.toggle('hidden', ctx.work == null);
  if (ctx.work != null) $('workArc').style.strokeDashoffset = String(100.5 * (1 - Math.max(0, Math.min(1, ctx.work))));
}

function renderChecklist(state) {
  const chairsDown = TABLES.filter((t) => !state.tables[t.id]?.chairsUp).length;
  const boxes = Object.values(state.items).filter((i) => i.kind === 'box').length;
  const dirtyTrays = Object.values(state.items).filter((i) => i.kind === 'tray' && i.dirty).length;
  const dirtyTables = Object.values(state.tables).filter((t) => t.dirty).length;
  const rows = [
    [state.lights, '💡 Accendi le luci (vicino alla porta)'],
    [state.power, '⚡ Accendi il quadro della cucina'],
    [chairsDown === TABLES.length, `🪑 Sedie giù dai tavoli ${chairsDown}/${TABLES.length}`],
    [state.dirt.length === 0, `🧽 Pulisci lo sporco col mocio (${state.dirt.length})`],
    [boxes === 0, `📦 Porta gli scatoloni nelle dispense (${boxes})`],
  ];
  if (dirtyTrays) rows.push([false, `🍽️ Lava i vassoi sporchi (${dirtyTrays})`]);
  if (dirtyTables) rows.push([false, `🧻 Pulisci i tavoli (${dirtyTables})`]);
  rows.push([false, '🚪 Gira il cartello APERTO sulla porta!']);
  const key = rows.map((r) => r[0] + r[1]).join();
  if (key === lastChecklistKey) return;
  lastChecklistKey = key;
  $('checklist').innerHTML = `<h4>Prima di aprire</h4>${rows.map(([d, t]) => `<div class="${d ? 'done' : ''}">${d ? '✅' : '⬜'} ${t}</div>`).join('')}`;
}

function renderTickets(state) {
  const list = state.tickets.map((k) => {
    const c = state.customers.find((x) => x.id === k.cid);
    const pf = c ? Math.max(0, c.patience / c.maxPatience) : 0;
    return { k, c, pf: Math.round(pf * 20) / 20 };
  });
  const key = list.map((x) => `${x.k.id}:${x.pf}:${x.c && x.c.state}`).join('|');
  if (key === lastTicketsKey) return;
  lastTicketsKey = key;
  $('tickets').innerHTML = list.map(({ k, c, pf }) => {
    const col = pf > 0.5 ? '#3fd16b' : pf > 0.25 ? '#ffb020' : '#ff3b2f';
    const names = k.items.filter((i) => i !== 'bun').map((i) => NAMES[i]).join(', ');
    return `<div class="ticket ${c && c.type === 'vip' ? 'vip' : ''} ${c && c.state === 'pickup' ? 'coming' : ''}">
      <div class="num">#${k.num}${c && c.type === 'vip' ? ' ⭐VIP' : ''}${c && c.state === 'pickup' ? ' 🚶' : ''}</div>
      <div class="items" title="${esc(names)}">${orderIcons(k.items)}</div>
      <div class="pbar"><div style="width:${pf * 100}%;background:${col}"></div></div></div>`;
  }).join('');
}

let lastStockKey = '';
function renderStock(state) {
  const unl = unlockedFor(state.day);
  const parts = SOURCES.filter((s) => (s.give === 'cup' ? unl.has('drink') : unl.has(s.give))).map((s) => [s.give, state.stock[s.give] ?? 0]);
  parts.push(['tray', state.trays]);
  const key = parts.join();
  if (key === lastStockKey) return;
  lastStockKey = key;
  const icon = { bun: '🍞', patty: '🥩', cheese: '🧀', lettuce: '🥬', tomato: '🍅', fries: '🍟', cup: '🥤', tray: '🍽️' };
  $('stock').innerHTML = parts.map(([k, n]) => `<span class="${n <= 2 ? 'low' : ''}">${icon[k]} ${n}</span>`).join('');
}

let toastCount = 0;
export function toast(text, kind = '') {
  if (!text) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  const box = $('toasts');
  box.appendChild(el);
  toastCount++;
  while (box.children.length > 5) box.firstChild.remove();
  setTimeout(() => el.remove(), kind === 'err' ? 1800 : 4200);
}

let bigTimer = null;
export function bigMessage(text, sub = '') {
  const el = $('bigMsg');
  el.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
  el.classList.add('show');
  clearTimeout(bigTimer);
  bigTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

export function renderSummary(state, isHost, onBuy) {
  const s = state.summary;
  if (!s) return;
  $('sumTitle').textContent = `Fine del giorno ${s.day}`;
  $('sumStars').innerHTML = [0, 1, 2].map((i) => `<span class="${i < s.stars ? '' : 'off'}">★</span>`).join('');
  const v = $('sumVerdict');
  const msgs = {
    ok: s.stars >= 3 ? 'Il capo vi offre un caffè. Giornata perfetta!' : s.stars === 2 ? 'Ottimo lavoro, il capo è soddisfatto.' : 'Obiettivo raggiunto. Per un pelo.',
    warning: '⚠️ Obiettivo mancato! Un\'altra giornata così e siete LICENZIATI.',
    redeemed: '💪 Vi siete riscattati: avvertimento cancellato!',
  };
  v.textContent = msgs[s.verdict] || '';
  v.className = `verdict ${s.verdict === 'warning' ? 'bad' : 'good'}`;
  const st = s.stats;
  $('sumStats').innerHTML = [
    ['Incasso del giorno', `${s.earned}€ / ${s.target}€`],
    ['Clienti serviti', st.served], ['Clienti persi', st.lost], ['Mance', `${st.tips}€`],
    ...(st.bonus ? [['Bonus ispezione', `+${st.bonus}€`]] : []),
    ...(st.fines ? [['Multe', `-${st.fines}€`]] : []),
    ['Cibo sprecato', st.wasted], ['Scivoloni', st.slips],
  ].map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('');
  $('sumReviews').innerHTML = s.reviews.map((r) => `<div class="review"><b>${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</b> ${esc(r.text)}</div>`).join('');
  renderShop(state, onBuy);
  $('btnNext').classList.toggle('hidden', !isHost);
  $('sumWait').classList.toggle('hidden', isHost);
}

export function renderShop(state, onBuy) {
  $('sumMoney').textContent = `💰 ${state.money}€`;
  const shop = $('shop');
  const key = JSON.stringify([state.money, state.upgrades]);
  if (shop.dataset.key === key) return;
  shop.dataset.key = key;
  shop.innerHTML = '';
  for (const up of UPGRADES) {
    const cur = state.upgrades[up.id] || 0;
    const cost = upgradeCost(up, cur);
    const maxed = cur >= up.max;
    const el = document.createElement('div');
    el.className = 'up';
    el.innerHTML = `<div class="t">${up.icon} ${esc(up.name)}</div><div class="d">${esc(up.desc)}</div><div class="lv">Livello ${cur}/${up.max}</div>`;
    const b = document.createElement('button');
    b.className = 'btn green';
    b.textContent = maxed ? 'Al massimo' : `Compra ${cost}€`;
    b.disabled = maxed || state.money < cost;
    b.onclick = () => onBuy(up.id);
    el.appendChild(b);
    shop.appendChild(el);
  }
}

export function renderGameOver(state, best) {
  const t = state.totals;
  $('goStats').innerHTML = [
    ['Giorni sopravvissuti', Math.max(0, state.day - 1)], ['Clienti serviti', t.served], ['Clienti persi', t.lost], ['Incasso totale', `${t.earned}€`], ['Record personale', `${best} giorni`],
  ].map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('');
}

export function renderLobby(players, isHost, code) {
  $('roomCode').textContent = code;
  $('lobbyPlayers').innerHTML = Object.entries(players).map(([, p]) => `<li><span class="dot" style="background:${esc(p.color)}"></span>${esc(p.name)}</li>`).join('');
  $('btnStart').classList.toggle('hidden', !isHost);
  $('lobbyWait').classList.toggle('hidden', isHost);
}
