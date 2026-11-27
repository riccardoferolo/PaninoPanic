import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, SLOT_MAP } from '../js/sim.js';
import { trayKey, TABLES } from '../js/data.js';

const PID = 'p1';

function makeBot(sim) {
  const s = sim.s;
  const act = (t, target) => sim.handleAction(PID, { t, target });
  const slot = (id) => ({ k: 'slot', id });
  const itemAt = (id) => (s.slots[id] ? s.items[s.slots[id]] : null);
  const cookedOn = (type, kind) => Object.keys(SLOT_MAP).find((id) => SLOT_MAP[id].type === type && itemAt(id)?.kind === kind && itemAt(id).cook >= 1 && itemAt(id).cook < 2);
  const freeSlot = (type) => Object.keys(SLOT_MAP).find((id) => SLOT_MAP[id].type === type && !s.slots[id]);
  const srcFor = { bun: 'src_bun', patty: 'src_patty', cheese: 'src_cheese', lettuce: 'src_lettuce', tomato: 'src_tomato', fries: 'src_fries', drink: 'src_cup' };

  return function step() {
    const p = s.players[PID];
    const H = p.held ? s.items[p.held] : null;
    if (s.phase === 'prep') {
      if (!s.lights) return act('use', { k: 'switch', id: 'lights' });
      if (!s.power) return act('use', { k: 'switch', id: 'power' });
      const up = TABLES.find((t) => s.tables[t.id].chairsUp);
      if (up) return act('use', { k: 'table', id: up.id });
      const box = Object.values(s.items).find((i) => i.kind === 'box' && i.loc?.t === 'floor');
      if (s.dirt.length) {
        if (!H) return act('use', slot('mopHook'));
        return act('work', { k: 'dirt', id: s.dirt[0].id });
      }
      if (H && H.kind === 'mop') return act('use', slot('mopHook'));
      if (box && !H) return act('use', { k: 'floor', id: box.id });
      if (H && H.kind === 'box') return act('use', { k: 'source', id: srcFor[H.content === 'cup' ? 'drink' : H.content] });
      return act('use', { k: 'switch', id: 'sign' });
    }
    if (s.phase !== 'service' && s.phase !== 'closing') return;
    const tray = itemAt('isl1');
    const ticket = s.tickets.find((k) => s.customers.find((c) => c.id === k.cid)?.state === 'waiting');
    if (H) {
      if (H.kind === 'mop') return s.dirt.length ? act('work', { k: 'dirt', id: s.dirt[0].id }) : act('use', slot('mopHook'));
      if (H.kind === 'tray') {
        if (H.dirty) return act('use', slot('sink'));
        if (ticket && H.contents.join() === ticket.items.join()) return act('use', slot(freeSlot('pass') || 'pass1'));
        if (!H.contents.length && (!ticket || tray)) return act('use', { k: 'rack' });
        return act('use', slot('isl1'));
      }
      const k = trayKey(H);
      if (k) return act('use', slot('isl1'));
      if (H.kind === 'patty' || H.kind === 'fries') return H.cook >= 2 ? act('use', { k: 'trash' }) : act('use', slot(freeSlot(H.kind === 'patty' ? 'grill' : 'fryer')));
      if (H.kind === 'cup') return act('use', slot(freeSlot('soda')));
      if (H.kind === 'lettuce' || H.kind === 'tomato') return act('use', slot('board1'));
      return act('use', { k: 'trash' });
    }
    if (sim.frontCustomer()) return act('use', { k: 'register' });
    for (const id of ['grill1', 'grill2', 'grill3', 'fryer1', 'fryer2']) if (itemAt(id)?.cook >= 2) return act('use', slot(id));
    const board = itemAt('board1');
    if (board && board.chop < 1) return act('work', slot('board1'));
    if (board && tray) return act('use', slot('board1'));
    const sinkT = itemAt('sink');
    if (sinkT && sinkT.dirty) return act('work', slot('sink'));
    if (sinkT && !sinkT.dirty) return act('use', slot('sink'));
    if (ticket && !tray) {
      if (s.trays > 0) { act('use', { k: 'rack' }); return act('use', slot('isl1')); }
    }
    if (ticket && tray) {
      const need = ticket.items.filter((k) => !tray.contents.includes(k));
      if (tray.contents.some((k) => !ticket.items.includes(k))) { act('use', slot('isl1')); return act('use', { k: 'trash' }); }
      if (!need.length) return act('use', slot('isl1'));
      for (const k of need) {
        if (k === 'bun' || k === 'cheese') return act('use', { k: 'source', id: srcFor[k] });
        if (k === 'patty') { const g = cookedOn('grill', 'patty'); if (g) return act('use', slot(g)); if (!Object.keys(SLOT_MAP).some((id) => SLOT_MAP[id].type === 'grill' && itemAt(id))) return act('use', { k: 'source', id: srcFor.patty }); }
        if (k === 'fries') { const g = cookedOn('fryer', 'fries'); if (g) return act('use', slot(g)); if (!itemAt('fryer1') && !itemAt('fryer2')) return act('use', { k: 'source', id: srcFor.fries }); }
        if (k === 'drink') { const g = ['soda1', 'soda2'].find((id) => itemAt(id)?.fill >= 1); if (g) return act('use', slot(g)); if (!itemAt('soda1') && !itemAt('soda2')) return act('use', { k: 'source', id: srcFor.drink }); }
        if (k === 'lettuce' || k === 'tomato') { if (!board) return act('use', { k: 'source', id: srcFor[k] }); }
      }
    }
    const dirty = TABLES.flatMap((t) => t.seats).find((se) => itemAt(se.id)?.dirty);
    if (dirty && !sim.seatBusy(dirty.id)) return act('use', slot(dirty.id));
    const dt = TABLES.find((t) => s.tables[t.id].dirty);
    if (dt) return act('work', { k: 'table', id: dt.id });
    if (s.dirt.length && s.dirt[0]) { if (!H) act('use', slot('mopHook')); act('work', { k: 'dirt', id: s.dirt[0].id }); if (s.dirt.length === 0) act('use', slot('mopHook')); }
  };
}

function runDays(n) {
  const sim = new Sim();
  sim.addPlayer(PID, 'Bot', '#f00');
  sim.startGame();
  const bot = makeBot(sim);
  const results = [];
  let guard = 0;
  while (results.length < n && guard++ < 200000) {
    for (let i = 0; i < 2; i++) sim.tick(0.1);
    bot();
    if (sim.s.phase === 'summary' || sim.s.phase === 'gameover') {
      results.push({ ...sim.s.summary, money: sim.s.money });
      if (sim.s.phase === 'gameover') break;
      for (const u of ['grill', 'jukebox', 'knife', 'trays']) sim.buy(u);
      sim.nextDay();
    }
  }
  return { sim, results };
}

test('a bot can run full days and serve customers', () => {
  const { results } = runDays(4);
  for (const r of results) console.log(`day ${r.day}: earned ${r.earned}/${r.target} stars ${r.stars} served ${r.stats.served} lost ${r.stats.lost} ${r.verdict}`);
  assert.ok(results.length >= 2, 'at least two days completed');
  assert.ok(results[0].stats.served >= 4, 'served customers on day 1');
  assert.ok(results[0].stars >= 1, 'day 1 is beatable');
});

test('tray assembly rejects raw items and accepts cooked ones', () => {
  const sim = new Sim();
  sim.addPlayer(PID, 'Bot', '#f00');
  sim.startGame();
  const s = sim.s;
  sim.handleAction(PID, { t: 'use', target: { k: 'rack' } });
  sim.handleAction(PID, { t: 'use', target: { k: 'slot', id: 'isl1' } });
  sim.handleAction(PID, { t: 'use', target: { k: 'source', id: 'src_patty' } });
  const r = sim.interact(PID, { k: 'slot', id: 'isl1' }, 'use', true);
  assert.equal(r.ok, false);
  sim.handleAction(PID, { t: 'use', target: { k: 'slot', id: 'grill1' } });
  s.power = true;
  for (let i = 0; i < 80; i++) sim.tick(0.1);
  assert.ok(s.items[s.slots.grill1].cook >= 1);
  sim.handleAction(PID, { t: 'use', target: { k: 'slot', id: 'grill1' } });
  sim.handleAction(PID, { t: 'use', target: { k: 'slot', id: 'isl1' } });
  assert.deepEqual(s.items[s.slots.isl1].contents, ['patty']);
});

test('burnt patty left on grill starts a fire that an extinguisher puts out', () => {
  const sim = new Sim();
  sim.addPlayer(PID, 'Bot', '#f00');
  sim.startGame();
  const s = sim.s;
  s.power = true;
  sim.handleAction(PID, { t: 'use', target: { k: 'source', id: 'src_patty' } });
  sim.handleAction(PID, { t: 'use', target: { k: 'slot', id: 'grill2' } });
  for (let i = 0; i < 250; i++) sim.tick(0.1);
  assert.ok(s.fires.grill);
  sim.handleAction(PID, { t: 'use', target: { k: 'slot', id: 'extHook' } });
  for (let i = 0; i < 30 && s.fires.grill; i++) sim.handleAction(PID, { t: 'work', target: { k: 'fire', id: 'grill' } });
  assert.equal(s.fires.grill, null);
});

test('thrown full cup spills into a puddle', () => {
  const sim = new Sim();
  sim.addPlayer(PID, 'Bot', '#f00');
  sim.startGame();
  const s = sim.s;
  const n = s.dirt.length;
  const cup = sim.newItem('cup', { fill: 1 });
  sim.giveTo(PID, cup);
  sim.handleAction(PID, { t: 'throw', pos: [0, 1.5, 3], dir: [0, 0, 1] });
  for (let i = 0; i < 30; i++) sim.tick(0.05);
  assert.equal(s.dirt.length, n + 1);
});
