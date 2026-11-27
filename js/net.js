import { CONFIG } from './config.js';

const CONNECT_TIMEOUT_MS = 12000;

class BaseTransport {
  constructor(room, myId) {
    this.room = room;
    this.myId = myId;
    this.handlers = {};
  }

  on(event, cb) {
    (this.handlers[event] ||= []).push(cb);
  }

  emit(event, payload, from) {
    for (const cb of this.handlers[event] || []) cb(payload, from);
  }
}

export class SoloTransport extends BaseTransport {
  async connect() {}
  send() {}
  close() {}
}

export class TabTransport extends BaseTransport {
  async connect() {
    this.bc = new BroadcastChannel(`panino-panic-${this.room}`);
    this.bc.onmessage = (e) => {
      const m = e.data;
      if (!m || m.from === this.myId) return;
      if (m.to && m.to !== this.myId) return;
      this.emit(m.event, m.payload, m.from);
    };
  }

  send(event, payload, to) {
    this.bc?.postMessage({ event, payload, from: this.myId, to });
  }

  close() {
    this.bc?.close();
    this.bc = null;
  }
}

export class SupabaseTransport extends BaseTransport {
  constructor(room, myId, url, key) {
    super(room, myId);
    this.url = url;
    this.key = key;
  }

  async connect() {
    if (!window.supabase?.createClient) throw new Error('Libreria Supabase non caricata (lib/supabase.js)');
    this.client = window.supabase.createClient(this.url, this.key, {
      realtime: { params: { eventsPerSecond: 40 } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    this.channel = this.client.channel(`panino-panic-${this.room}`, { config: { broadcast: { self: false, ack: false } } });
    this.channel.on('broadcast', { event: 'm' }, ({ payload }) => {
      if (!payload || payload.from === this.myId) return;
      if (payload.to && payload.to !== this.myId) return;
      this.emit(payload.event, payload.payload, payload.from);
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout di connessione a Supabase: controlla URL e chiave')), CONNECT_TIMEOUT_MS);
      this.channel.subscribe((status, err) => {
        if (status === 'SUBSCRIBED') { clearTimeout(timer); resolve(); }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(timer); reject(new Error(`Supabase: ${status}${err ? ' - ' + err.message : ''}`)); }
      });
    });
  }

  send(event, payload, to) {
    this.channel?.send({ type: 'broadcast', event: 'm', payload: { event, payload, from: this.myId, to } });
  }

  close() {
    if (this.channel) this.client.removeChannel(this.channel);
    this.channel = null;
  }
}

export function supabaseSettings() {
  let url = CONFIG.SUPABASE_URL;
  let key = CONFIG.SUPABASE_ANON_KEY;
  try {
    url = localStorage.getItem('pp_sb_url') || url;
    key = localStorage.getItem('pp_sb_key') || key;
  } catch { /* storage unavailable */ }
  return { url: (url || '').trim(), key: (key || '').trim() };
}

export function saveSupabaseSettings(url, key) {
  try {
    localStorage.setItem('pp_sb_url', url.trim());
    localStorage.setItem('pp_sb_key', key.trim());
  } catch { /* storage unavailable */ }
}

export function makeTransport(mode, room, myId) {
  if (mode === 'solo') return new SoloTransport(room, myId);
  if (mode === 'tab') return new TabTransport(room, myId);
  const { url, key } = supabaseSettings();
  if (!url || !key) throw new Error('Configura prima Supabase (URL e anon key)');
  return new SupabaseTransport(room, myId, url, key);
}
