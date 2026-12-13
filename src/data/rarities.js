// Raridades, variantes e pacotes.
import { weightedIndex } from '../core/rng.js';

// [nome, cor principal, cor secundária]
const RAW = [
  ['Common', '#9aa4b1', '#6b7380'],
  ['Uncommon', '#4cc38a', '#2b8f60'],
  ['Rare', '#3d8bff', '#1d55c4'],
  ['Super Rare', '#5b6cff', '#3340c9'],
  ['Ultra Rare', '#8a5cff', '#5a2fd6'],
  ['Epic', '#b44cff', '#7a1fc4'],
  ['Super Epic', '#d63cff', '#9a18c4'],
  ['Ultra Epic', '#ff3ca6', '#c41873'],
  ['Legendary', '#ff9a1f', '#d16a00'],
  ['Super Legendary', '#ffb31f', '#e07b00'],
  ['Ultra Legendary', '#ffd21f', '#e09a00'],
  ['Extra Legendary', '#ffe45c', '#ffa31f'],
  ['Hyper Legendary', '#fff1a8', '#ff8a1f'],
  ['Mythical', '#ff3b3b', '#a3001b'],
  ['Super Mythical', '#ff2d6f', '#a3002f'],
  ['Ultra Mythical', '#ff1fb4', '#9a0070'],
  ['Extra Mythical', '#c21fff', '#5d00a3'],
  ['Hyper Mythical', '#7a1fff', '#2b00a3'],
  ['Extreme', '#00e5ff', '#0077a3'],
  ['Super Extreme', '#00ffc3', '#00a37a'],
  ['Ultra Extreme', '#6dff3b', '#2ba300'],
  ['Godlike', '#fff8e0', '#ffc94d'],
  ['Super Godlike', '#ffffff', '#ffe08a'],
  ['Impossible', '#1a0b2e', '#ff4df0'],
  ['Unobtainable', '#000000', '#ffffff'],
];

export const RARITIES = RAW.map(([name, color, color2], i) => ({ index: i, name, color, color2 }));
export const RARITY_COUNT = RARITIES.length;

// Variantes: cada uma aumenta a raridade efetiva.
export const VARIANTS = [
  { id: 0, key: 'normal', name: 'Normal', short: '', bonus: 0, valueMult: 1, statMult: 1, weight: 100 },
  { id: 1, key: 'holo', name: 'Holográfica', short: 'HOLO', bonus: 1.5, valueMult: 2.5, statMult: 1.05, weight: 11 },
  { id: 2, key: 'shiny', name: 'Shiny', short: 'SHINY', bonus: 3, valueMult: 6, statMult: 1.1, weight: 3.6 },
  { id: 3, key: 'golden', name: 'Dourada', short: 'GOLD', bonus: 4.5, valueMult: 15, statMult: 1.16, weight: 1.1 },
  { id: 4, key: 'diamond', name: 'Diamante', short: 'DIAMANTE', bonus: 6, valueMult: 40, statMult: 1.25, weight: 0.28 },
];

export const effectiveScore = (rarity, variant) => rarity + VARIANTS[variant].bonus;

export function cardValue(rarity, variant) {
  return Math.round(4 * Math.pow(1.72, rarity) * VARIANTS[variant].valueMult);
}

// Nível de "hype" da revelação (0..5)
export function hypeLevel(rarity, variant) {
  const s = effectiveScore(rarity, variant);
  if (s >= 19) return 5;
  if (s >= 13) return 4;
  if (s >= 8) return 3;
  if (s >= 5) return 2;
  if (s >= 2) return 1;
  return 0;
}

export function rarityLabel(rarity, variant) {
  const v = VARIANTS[variant];
  return v.id === 0 ? RARITIES[rarity].name : `${RARITIES[rarity].name} · ${v.name}`;
}

export const PACKS = [
  {
    id: 'basico', name: 'Pacote Básico', price: 100, cards: 5, k: 0.6, minLast: 1, variantBoost: 1,
    colors: ['#ff8a3d', '#ffd23d'], desc: '5 cartas',
  },
  {
    id: 'heroi', name: 'Pacote Herói', price: 380, cards: 6, k: 0.47, minLast: 3, variantBoost: 1.5,
    colors: ['#3d8bff', '#9a5cff'], desc: '6 cartas · 1 Super Rare+',
  },
  {
    id: 'lendario', name: 'Pacote Lendário', price: 1400, cards: 7, k: 0.37, minLast: 6, variantBoost: 2.2,
    colors: ['#ffb31f', '#ff3ca6'], desc: '7 cartas · 1 Super Epic+',
  },
  {
    id: 'cosmico', name: 'Pacote Cósmico', price: 6000, cards: 8, k: 0.29, minLast: 9, variantBoost: 3.2,
    colors: ['#00e5ff', '#7a1fff'], desc: '8 cartas · 1 Super Legendary+',
  },
];

// Probabilidade de uma raridade (para mostrar odds)
export function rarityWeights(k, min = 0) {
  return RARITIES.map((_, i) => (i < min ? 0 : Math.exp(-k * (i - min))));
}

export function rollRarity(r, pack, slotIsLast) {
  const min = slotIsLast ? pack.minLast : 0;
  return weightedIndex(r, rarityWeights(pack.k, min));
}

export function rollVariant(r, pack) {
  const w = VARIANTS.map((v, i) => (i === 0 ? v.weight : v.weight * pack.variantBoost));
  return weightedIndex(r, w);
}

// "1 em X" aproximado para cartas por pacote
export function oddsOneIn(rarity, variant, pack = PACKS[0]) {
  const w = rarityWeights(pack.k);
  const total = w.reduce((a, b) => a + b, 0);
  const pr = w[rarity] / total;
  const vw = VARIANTS.map((v, i) => (i === 0 ? v.weight : v.weight * pack.variantBoost));
  const pv = vw[variant] / vw.reduce((a, b) => a + b, 0);
  const p = pr * pv * pack.cards;
  return Math.max(1, Math.round(1 / p));
}

export function formatOdds(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace('.0', '') + ' bi';
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + ' mi';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace('.0', '') + ' mil';
  return String(n);
}
