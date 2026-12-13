// Servidor de matchmaking + relay de duelos (WebSocket).
// Uso: npm run server  (porta 8787, ou PORT=xxxx)
// O servidor roda o mesmo motor de regras do cliente e só repassa ações válidas (anti-trapaça).
import { WebSocketServer } from 'ws';
import { createBattle, validate, act } from '../src/duel/engine.js';
import { BY_ID, parseKey } from '../src/data/catalog.js';

const PORT = Number(process.env.PORT || 8787);
const wss = new WebSocketServer({ port: PORT });
const queue = []; // { ws, mode, mmr, name, deck, since }
const matches = new Map(); // ws -> match

const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const validDeck = (d) => Array.isArray(d) && d.length === 5 && d.every((k) => typeof k === 'string' && BY_ID.has(parseKey(k).id) && parseKey(k).variant >= 0 && parseKey(k).variant <= 4);

function tryMatch() {
  const now = Date.now();
  for (let i = 0; i < queue.length; i++) {
    for (let j = i + 1; j < queue.length; j++) {
      const a = queue[i], b = queue[j];
      if (a.mode !== b.mode) continue;
      const wait = Math.min(now - a.since, now - b.since) / 1000;
      const window = 60 + wait * 40;
      if (a.mode === 'ranked' && Math.abs(a.mmr - b.mmr) > window) continue;
      queue.splice(j, 1);
      queue.splice(i, 1);
      const seed = Math.floor(Math.random() * 2 ** 31);
      const players = Math.random() < 0.5 ? [a, b] : [b, a];
      const battle = createBattle({ seed, decks: [players[0].deck, players[1].deck], first: 0 });
      const match = { players, battle };
      players.forEach((p, side) => {
        matches.set(p.ws, { match, side });
        const o = players[1 - side];
        send(p.ws, { t: 'match', seed, you: side, opp: { name: o.name, mmr: o.mmr, deck: o.deck } });
      });
      console.log(`[match] ${players[0].name} vs ${players[1].name} (${a.mode})`);
      return tryMatch();
    }
  }
}
setInterval(tryMatch, 1000);

function leave(ws) {
  const qi = queue.findIndex((q) => q.ws === ws);
  if (qi >= 0) queue.splice(qi, 1);
  const m = matches.get(ws);
  if (m) {
    const other = m.match.players[1 - m.side].ws;
    send(other, { t: 'opp_left' });
    matches.delete(ws);
    matches.delete(other);
  }
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'queue') {
      if (!validDeck(m.deck)) return send(ws, { t: 'error', msg: 'deck inválido' });
      leave(ws);
      queue.push({ ws, mode: m.mode === 'ranked' ? 'ranked' : 'casual', mmr: Number(m.mmr) || 1000, name: String(m.name || 'Jogador').slice(0, 18), deck: m.deck, since: Date.now() });
      tryMatch();
    } else if (m.t === 'cancel') {
      const qi = queue.findIndex((q) => q.ws === ws);
      if (qi >= 0) queue.splice(qi, 1);
    } else if (m.t === 'action') {
      const mm = matches.get(ws);
      if (!mm) return;
      const b = mm.match.battle;
      if (!validate(b, mm.side, m.action)) return;
      act(b, m.action);
      send(mm.match.players[1 - mm.side].ws, { t: 'action', action: m.action });
      if (b.winner !== null) {
        mm.match.players.forEach((p) => matches.delete(p.ws));
      }
    } else if (m.t === 'leave') {
      leave(ws);
    }
  });
  ws.on('close', () => leave(ws));
});

console.log(`SUPERPACK servidor de duelos em ws://localhost:${PORT}`);
