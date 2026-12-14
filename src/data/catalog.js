// Gera o catálogo completo de forma determinística (mesmo em qualquer máquina / servidor).
import { rngFrom, pick, range, irange } from '../core/rng.js';
import { RARITIES, VARIANTS } from './rarities.js';
import { BASIC_POWERS, HERO_POWERS, COSMIC_POWERS, MODIFIERS, SIGNATURES, bandOfRarity } from './powers.js';

const COUNTS = (r) => (r <= 4 ? 64 : r <= 12 ? 44 : r <= 17 ? 32 : r <= 20 ? 24 : [10, 8, 6, 4][r - 21]);

const STYLES = (r) =>
  r <= 2 ? ['pixel', 'scribble', 'pixel', 'comic', 'scribble']
  : r <= 7 ? ['comic', 'pixel', 'scribble', 'paint', 'paint']
  : r <= 12 ? ['comic', 'paint', 'paint', 'pixel', 'paint']
  : r <= 17 ? ['paint', 'paint', 'cosmic', 'comic']
  : ['cosmic', 'paint', 'paint', 'cosmic'];

function poolFor(r, rnd) {
  const x = rnd();
  if (r <= 4) return x < 0.8 ? BASIC_POWERS : HERO_POWERS;
  if (r <= 12) return x < 0.7 ? HERO_POWERS : BASIC_POWERS;
  if (r <= 17) return x < 0.55 ? HERO_POWERS : COSMIC_POWERS;
  return x < 0.75 ? COSMIC_POWERS : HERO_POWERS;
}

function applyModifier(base, gender, mod) {
  if (!mod) return base;
  if (Array.isArray(mod)) return `${base} ${gender === 'f' ? mod[0] : mod[1]}`;
  return base + mod;
}

function statsFor(r, rnd) {
  return {
    atk: Math.round((12 + r * 7.5) * range(rnd, 0.85, 1.15)),
    hp: Math.round((40 + r * 16) * range(rnd, 0.85, 1.15)),
    spd: irange(rnd, 1, 10),
  };
}

function build() {
  const rnd = rngFrom('superpack-catalog-v1');
  const cards = [];
  const used = new Set(SIGNATURES.map((s) => s.name));
  let num = 1;
  for (let r = 0; r < RARITIES.length; r++) {
    const total = COUNTS(r);
    const sigs = SIGNATURES.filter((s) => s.rarity === r);
    for (const s of sigs) {
      used.add(s.name);
      cards.push({
        num: num++, name: s.name, power: s.name, el: s.el, rarity: r, desc: s.desc, art: s.art || null, signature: true,
        style: s.art ? 'ai' : pick(rnd, STYLES(r)), ...statsFor(r, rnd),
      });
    }
    const band = bandOfRarity(r);
    let guard = 0;
    while (cards.filter((c) => c.rarity === r).length < total && guard++ < 5000) {
      const pool = poolFor(r, rnd);
      const [base, g, el, desc] = pick(rnd, pool);
      const mod = pick(rnd, MODIFIERS[band]);
      const name = applyModifier(base, g, mod);
      if (used.has(name)) continue;
      used.add(name);
      cards.push({ num: num++, name, power: base, el, rarity: r, desc, art: null, signature: false, style: pick(rnd, STYLES(r)), ...statsFor(r, rnd) });
    }
  }
  for (const c of cards) {
    c.id = 'c' + String(c.num).padStart(4, '0');
    c.seed = (c.num * 2654435761) >>> 0;
    const rr = rngFrom(c.seed);
    c.anim = c.rarity >= 8 ? 0.35 + 0.65 * Math.min(1, (c.rarity - 8) / 12) : c.rarity >= 5 && rr() < 0.4 ? 0.25 : 0;
  }
  return cards;
}

export const CATALOG = build();
export const TOTAL_CARDS = CATALOG.length;
export const BY_ID = new Map(CATALOG.map((c) => [c.id, c]));
export const BY_RARITY = RARITIES.map((_, r) => CATALOG.filter((c) => c.rarity === r));

export const keyOf = (id, variant) => `${id}:${variant}`;
export const parseKey = (k) => {
  const [id, v] = k.split(':');
  return { id, variant: Number(v) };
};

export function battleStats(card, variant) {
  const m = VARIANTS[variant].statMult;
  return { atk: Math.round(card.atk * m), hp: Math.round(card.hp * m), spd: card.spd };
}

export const powerScore = (card, variant) => {
  const s = battleStats(card, variant);
  return s.atk * 2 + s.hp * 0.6 + s.spd * 3;
};
