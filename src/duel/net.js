// Cliente de matchmaking online (opcional). Se não houver servidor, o jogo usa bots.
import { state } from '../core/state.js';
import { bus } from '../core/events.js';

export class Net {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.handlers = {};
    this.connect();
  }

  url() {
    if (state.settings.server) return state.settings.server;
    if (['localhost', '127.0.0.1'].includes(location.hostname)) return `ws://${location.hostname}:8787`;
    return '';
  }

  connect() {
    const url = this.url();
    try { this.ws?.close(); } catch {}
    this.connected = false;
    if (!url) return;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => { this.connected = true; bus.emit('net', true); };
      ws.onclose = () => { this.connected = false; bus.emit('net', false); };
      ws.onerror = () => {};
      ws.onmessage = (e) => {
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        this.handlers[m.t]?.(m);
      };
    } catch {
      this.connected = false;
    }
  }

  send(m) {
    if (this.connected) this.ws.send(JSON.stringify(m));
  }

  on(t, fn) {
    this.handlers[t] = fn;
  }

  // tenta achar partida; resolve com o "match" ou null após o timeout
  findMatch(payload, timeout = 7000) {
    return new Promise((resolve) => {
      if (!this.connected) return resolve(null);
      let done = false;
      const finish = (v) => {
        if (done) return;
        done = true;
        this.handlers.match = null;
        resolve(v);
      };
      this.on('match', (m) => finish(m));
      this.send({ t: 'queue', ...payload });
      setTimeout(() => {
        if (done) return;
        this.send({ t: 'cancel' });
        finish(null);
      }, timeout);
    });
  }
}
