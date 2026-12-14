// Estado persistente do jogador (localStorage).
import { bus } from './events.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { keyOf, parseKey, BY_ID, powerScore } from '../data/catalog.js';

const SAVE_KEY = 'superpack-save-v1';

function fresh() {
  return {
    v: 1,
    coins: 600,
    collection: {}, // 'c0001:0' -> quantidade
    seen: {}, // id -> true (para "NOVA!")
    display: { desk: [null, null, null, null, null], shelf: Array(15).fill(null) },
    deck: [], // chaves
    theme: 'cozy',
    themes: ['cozy'],
    achievements: {},
    mmr: 1000,
    stats: { packs: 0, best: -1, variants: [0, 0, 0, 0, 0], wins: 0, losses: 0, sold: 0, cards: 0 },
    market: { listings: [], seed: 0 },
    settings: { volume: 0.7, music: 0.35, muted: false, quality: 'high' },
    tutorialDone: false,
    freePack: true,
    pendingPacks: [], // ids de pacotes comprados e ainda não abertos
    lastDaily: 0,
    name: 'Jogador' + Math.floor(Math.random() * 9000 + 1000),
  };
}

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw);
    const f = fresh();
    return { ...f, ...s, stats: { ...f.stats, ...s.stats }, settings: { ...f.settings, ...s.settings }, display: { ...f.display, ...s.display } };
  } catch {
    return fresh();
  }
}

export const state = load();

Object.defineProperty(state, 'uniqueCount', {
  enumerable: false,
  get() {
    const ids = new Set();
    for (const k in state.collection) if (state.collection[k] > 0) ids.add(parseKey(k).id);
    return ids.size;
  },
});

let saveTimer = 0;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('save failed', e);
    }
  }, 150);
}

export function resetSave() {
  localStorage.removeItem(SAVE_KEY);
  location.reload();
}

export function addCoins(n, reason) {
  state.coins = Math.max(0, Math.round(state.coins + n));
  bus.emit('coins', { delta: n, reason });
  save();
}

export function spend(n) {
  if (state.coins < n) return false;
  addCoins(-n);
  return true;
}

export const owned = (id, variant) => state.collection[keyOf(id, variant)] || 0;
export const ownsAny = (id) => [0, 1, 2, 3, 4].some((v) => owned(id, v) > 0);

export function addCard(id, variant) {
  const k = keyOf(id, variant);
  const isNew = !ownsAny(id);
  state.collection[k] = (state.collection[k] || 0) + 1;
  state.stats.cards++;
  const c = BY_ID.get(id);
  if (c.rarity > state.stats.best) state.stats.best = c.rarity;
  state.stats.variants[variant]++;
  save();
  bus.emit('collection');
  return isNew;
}

// Quantas cópias estão "presas" (expostas, no deck ou à venda)
export function lockedCount(key) {
  let n = 0;
  for (const k of state.display.desk) if (k === key) n++;
  for (const k of state.display.shelf) if (k === key) n++;
  for (const l of state.market.listings) if (l.key === key) n++;
  return n;
}
export const freeCount = (key) => (state.collection[key] || 0) - lockedCount(key);

export function removeCard(key) {
  if (!state.collection[key]) return false;
  state.collection[key]--;
  if (state.collection[key] <= 0) {
    delete state.collection[key];
    state.deck = state.deck.filter((k) => k !== key);
  }
  save();
  bus.emit('collection');
  return true;
}

export function ownedKeys() {
  return Object.keys(state.collection).filter((k) => state.collection[k] > 0);
}

export function autoDeck() {
  const keys = ownedKeys().sort((a, b) => {
    const A = parseKey(a), B = parseKey(b);
    return powerScore(BY_ID.get(B.id), B.variant) - powerScore(BY_ID.get(A.id), A.variant);
  });
  return keys.slice(0, 5);
}

export function currentDeck() {
  const valid = state.deck.filter((k) => state.collection[k] > 0);
  if (valid.length >= 5) return valid.slice(0, 5);
  const extra = autoDeck().filter((k) => !valid.includes(k));
  return [...valid, ...extra].slice(0, 5);
}

export function checkAchievements() {
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (state.achievements[a.id]) continue;
    if (a.test(state)) {
      state.achievements[a.id] = Date.now();
      unlocked.push(a);
    }
  }
  if (unlocked.length) {
    save();
    unlocked.forEach((a, i) => setTimeout(() => {
      addCoins(a.reward, 'achievement');
      bus.emit('achievement', a);
      if (a.theme && !state.themes.includes(a.theme)) {
        state.themes.push(a.theme);
        save();
        bus.emit('theme-unlocked', a.theme);
      }
    }, 900 * i));
  }
}

export const RANKS = [
  { name: 'Bronze', min: 0, color: '#c98a5a' },
  { name: 'Prata', min: 1100, color: '#c9d4e0' },
  { name: 'Ouro', min: 1250, color: '#ffd23d' },
  { name: 'Platina', min: 1400, color: '#5cf0d8' },
  { name: 'Diamante', min: 1600, color: '#7ab8ff' },
  { name: 'Mestre', min: 1800, color: '#c25cff' },
  { name: 'Lenda', min: 2000, color: '#ff4d6a' },
];
export const rankOf = (mmr) => [...RANKS].reverse().find((r) => mmr >= r.min);
