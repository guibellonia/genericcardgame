// Motor de batalha puro e determinístico (mesma seed + mesmas ações = mesmo resultado).
// Usado pelo cliente (bots e online). Sem dependência de DOM/three.
import { BY_ID, battleStats, parseKey } from '../data/catalog.js';
import { ELEMENTS, elementMultiplier } from '../data/elements.js';
import { mulberry32 } from '../core/rng.js';

export const NEEDS_TARGET = new Set(['smash', 'burn', 'freeze', 'weaken', 'drain', 'pierce', 'haste']);
export const SPECIAL_CD = 3;

export function makeUnit(key, side, idx) {
  const { id, variant } = parseKey(key);
  const card = BY_ID.get(id);
  const s = battleStats(card, variant);
  return {
    uid: side * 10 + idx, side, idx, key, id, variant, name: card.name, el: card.el, rarity: card.rarity,
    atk: s.atk, maxHp: s.hp, hp: s.hp, spd: s.spd, cd: 1, burn: 0, frozen: 0, weak: 0, shield: 0, alive: true,
  };
}

export function createBattle({ seed, decks, first = 0 }) {
  return {
    seed, rng: mulberry32(seed), turn: first, round: 1, winner: null,
    teams: decks.map((d, side) => d.map((k, i) => makeUnit(k, side, i))),
  };
}

export const unitBy = (b, uid) => b.teams[Math.floor(uid / 10)][uid % 10];
export const alive = (b, side) => b.teams[side].filter((u) => u.alive);
export const canAct = (u) => u.alive && u.frozen <= 0;
export const actors = (b, side) => b.teams[side].filter(canAct);

function dealDamage(b, from, to, mult, ev, { pierce = false } = {}) {
  const rng = b.rng;
  const elem = elementMultiplier(from.el, to.el);
  const crit = rng() < 0.07 + from.spd * 0.006;
  let dmg = from.atk * (0.9 + rng() * 0.2) * mult * elem * (from.weak > 0 ? 0.7 : 1) * (crit ? 1.5 : 1);
  dmg = Math.max(1, Math.round(dmg));
  let absorbed = 0;
  if (to.shield > 0 && !pierce) {
    absorbed = Math.min(to.shield, dmg);
    to.shield -= absorbed;
    dmg -= absorbed;
  }
  to.hp = Math.max(0, to.hp - dmg);
  const hit = { uid: to.uid, dmg, crit, elem, absorbed, ko: false };
  if (to.hp <= 0 && to.alive) {
    to.alive = false;
    hit.ko = true;
  }
  ev.hits.push(hit);
  return hit;
}

// ação: { actor: uid, kind: 'attack'|'special', target: uid|null }
export function validate(b, side, a) {
  if (b.winner !== null || b.turn !== side) return false;
  const u = unitBy(b, a.actor);
  if (!u || u.side !== side || !canAct(u)) return false;
  if (a.kind === 'special' && u.cd > 0) return false;
  const ab = ELEMENTS[u.el].ability;
  const needs = a.kind === 'attack' || NEEDS_TARGET.has(ab);
  if (needs) {
    const t = unitBy(b, a.target);
    if (!t || !t.alive || t.side === side) return false;
  }
  return true;
}

export function act(b, a) {
  const side = b.turn;
  const events = [];
  const u = unitBy(b, a.actor);
  const ab = ELEMENTS[u.el].ability;
  const ev = { t: 'action', from: u.uid, kind: a.kind, ability: a.kind === 'special' ? ab : 'attack', hits: [], heals: [], status: [], target: a.target ?? null };
  const enemies = alive(b, 1 - side);
  const allies = alive(b, side);
  let extraTurn = false;
  if (a.kind === 'attack') {
    dealDamage(b, u, unitBy(b, a.target), 1, ev);
  } else {
    u.cd = SPECIAL_CD + 1;
    const T = a.target != null ? unitBy(b, a.target) : null;
    switch (ab) {
      case 'smash': dealDamage(b, u, T, 2, ev); break;
      case 'burn': {
        const h = dealDamage(b, u, T, 1, ev);
        if (!h.ko) { T.burn = 3; ev.status.push({ uid: T.uid, s: 'burn' }); }
        break;
      }
      case 'freeze': {
        const h = dealDamage(b, u, T, 0.8, ev);
        if (!h.ko) { T.frozen = 1; ev.status.push({ uid: T.uid, s: 'freeze' }); }
        break;
      }
      case 'chain': for (const e of enemies) dealDamage(b, u, e, 0.6, ev); break;
      case 'heal': {
        const tgt = allies.slice().sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
        const amt = Math.min(tgt.maxHp - tgt.hp, Math.round(tgt.maxHp * 0.38));
        tgt.hp += amt;
        ev.heals.push({ uid: tgt.uid, amt });
        break;
      }
      case 'regen':
        for (const al of allies) {
          const amt = Math.min(al.maxHp - al.hp, Math.round(al.maxHp * 0.16));
          al.hp += amt;
          ev.heals.push({ uid: al.uid, amt });
        }
        break;
      case 'weaken': {
        const h = dealDamage(b, u, T, 1, ev);
        if (!h.ko) { T.weak = 2; ev.status.push({ uid: T.uid, s: 'weak' }); }
        break;
      }
      case 'drain': {
        const h = dealDamage(b, u, T, 1.1, ev);
        const amt = Math.min(u.maxHp - u.hp, Math.round(h.dmg * 0.5));
        u.hp += amt;
        ev.heals.push({ uid: u.uid, amt });
        break;
      }
      case 'shield':
        for (const al of allies) {
          al.shield += Math.round(u.maxHp * 0.25);
          ev.status.push({ uid: al.uid, s: 'shield' });
        }
        break;
      case 'pierce': dealDamage(b, u, T, 1.6, ev, { pierce: true }); break;
      case 'haste': dealDamage(b, u, T, 1, ev); extraTurn = true; break;
      case 'nova': {
        const t = enemies[Math.floor(b.rng() * enemies.length)];
        ev.target = t.uid;
        dealDamage(b, u, t, 2.4, ev);
        break;
      }
    }
  }
  events.push(ev);
  if (checkWin(b, events)) return events;
  endTurn(b, side, extraTurn, events);
  return events;
}

function checkWin(b, events) {
  for (const s of [0, 1]) {
    if (alive(b, s).length === 0) {
      b.winner = 1 - s;
      events.push({ t: 'win', side: 1 - s });
      return true;
    }
  }
  return false;
}

function endTurn(b, side, extra, events) {
  for (const u of b.teams[side]) {
    if (u.cd > 0) u.cd--;
    if (u.frozen > 0) u.frozen--;
    if (u.weak > 0) u.weak--;
  }
  if (extra && actors(b, side).length) {
    events.push({ t: 'extra', side });
    return;
  }
  let next = 1 - side;
  b.round++;
  // queimaduras no início do turno do próximo lado
  for (const u of b.teams[next]) {
    if (u.alive && u.burn > 0) {
      const dmg = Math.max(1, Math.round(u.maxHp * 0.08));
      u.hp = Math.max(0, u.hp - dmg);
      u.burn--;
      const ko = u.hp <= 0;
      if (ko) u.alive = false;
      events.push({ t: 'burn', uid: u.uid, dmg, ko });
    }
  }
  if (checkWin(b, events)) return;
  if (!actors(b, next).length) {
    events.push({ t: 'skip', side: next });
    for (const u of b.teams[next]) if (u.frozen > 0) u.frozen--;
    next = side;
  }
  b.turn = next;
  events.push({ t: 'turn', side: next });
}

// ---------- IA ----------
export function botChoose(b, side, skill = 0.8) {
  const rng = Math.random;
  const opts = [];
  const enemies = alive(b, 1 - side);
  const allies = alive(b, side);
  for (const u of actors(b, side)) {
    for (const t of enemies) {
      const m = elementMultiplier(u.el, t.el);
      const dmg = u.atk * m * (u.weak ? 0.7 : 1) - Math.min(t.shield, u.atk);
      let s = dmg + (dmg >= t.hp ? 150 + t.atk : 0) + t.atk * 0.2;
      opts.push({ a: { actor: u.uid, kind: 'attack', target: t.uid }, s });
    }
    if (u.cd === 0) {
      const ab = ELEMENTS[u.el].ability;
      const dmgAll = enemies.reduce((s, e) => s + u.atk * 0.6 * elementMultiplier(u.el, e.el), 0);
      const hurt = allies.reduce((s, a) => s + (a.maxHp - a.hp), 0);
      const lowest = allies.slice().sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
      if (NEEDS_TARGET.has(ab)) {
        for (const t of enemies) {
          const mult = { smash: 2, burn: 1.4, freeze: 1.3, weaken: 1.3, drain: 1.6, pierce: 1.7, haste: 1.9 }[ab];
          const dmg = u.atk * mult * elementMultiplier(u.el, t.el);
          opts.push({ a: { actor: u.uid, kind: 'special', target: t.uid }, s: dmg + (dmg >= t.hp ? 160 + t.atk : 0) + 10 });
        }
      } else {
        let s = 0;
        if (ab === 'chain') s = dmgAll;
        if (ab === 'nova') s = u.atk * 2.2;
        if (ab === 'heal') s = Math.min(lowest.maxHp - lowest.hp, lowest.maxHp * 0.38) * 1.2;
        if (ab === 'regen') s = Math.min(hurt, allies.length * 30) * 0.9;
        if (ab === 'shield') s = allies.length * u.maxHp * 0.12 * (hurt > 0 ? 1.4 : 0.7);
        opts.push({ a: { actor: u.uid, kind: 'special', target: null }, s });
      }
    }
  }
  for (const o of opts) o.s *= 1 + (rng() - 0.5) * (1 - skill) * 1.2;
  opts.sort((x, y) => y.s - x.s);
  return opts[0]?.a;
}
