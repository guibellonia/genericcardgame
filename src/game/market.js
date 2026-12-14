// Mercado de cartas: ofertas de NPCs que mudam com o tempo + vendas do jogador.
import { rngFrom, pick, weightedIndex, range } from '../core/rng.js';
import { BY_RARITY, BY_ID, keyOf, parseKey } from '../data/catalog.js';
import { RARITIES, VARIANTS, cardValue, rarityWeights } from '../data/rarities.js';
import { state, save, addCoins, spend, addCard, removeCard, freeCount, checkAchievements } from '../core/state.js';
import { bus } from '../core/events.js';
import { toast, fmt } from '../ui/dom.js';
import { sfx } from '../core/audio.js';

const BUCKET_MS = 8 * 60 * 1000;
const SELLERS = ['Zé Raio', 'MegaColecionador', 'Tia do Holo', 'xX_Lenda_Xx', 'CartaFanática', 'Prof. Pacotinho', 'Nina Neon', 'Bruno Brilho', 'Capitã Cosmos', 'DuelistaSábio', 'Gui Gacha', 'Lia Lendária'];

export class Market {
  constructor(game) {
    this.game = game;
    state.market.bought ??= {};
    setInterval(() => this.tick(), 4000);
  }

  bucket() {
    return Math.floor(Date.now() / BUCKET_MS);
  }
  nextRefreshIn() {
    return BUCKET_MS - (Date.now() % BUCKET_MS);
  }

  // preço de mercado oscila suavemente ao longo das horas
  price(id, variant, at = Date.now()) {
    const c = BY_ID.get(id);
    const base = cardValue(c.rarity, variant);
    const h = at / 3.6e6;
    const s = (c.seed % 1000) / 1000;
    const f = 1 + 0.22 * Math.sin(h * 0.9 + s * 20) + 0.1 * Math.sin(h * 2.7 + s * 50) + 0.05 * Math.sin(h * 7.1 + s * 9);
    return Math.max(2, Math.round(base * f));
  }
  history(id, variant, n = 16) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push(this.price(id, variant, Date.now() - i * 3.6e6 * 1.5));
    return out;
  }

  listings() {
    const b = this.bucket();
    const r = rngFrom('market-' + b);
    const bought = new Set(state.market.bought[b] || []);
    const list = [];
    const w = rarityWeights(0.42);
    for (let i = 0; i < 24; i++) {
      const rarity = weightedIndex(r, w);
      const variant = weightedIndex(r, [100, 22, 8, 3, 1]);
      const card = pick(r, BY_RARITY[rarity]);
      const price = Math.round(this.price(card.id, variant) * range(r, 0.92, 1.45));
      list.push({ i, card, variant, price, seller: pick(r, SELLERS), sold: bought.has(i) });
    }
    return list.sort((a, b) => b.card.rarity + VARIANTS[b.variant].bonus - (a.card.rarity + VARIANTS[a.variant].bonus));
  }

  buy(l) {
    if (l.sold) return false;
    if (!spend(l.price)) {
      sfx.error();
      toast('Moedas insuficientes', { color: '#b03c35', icon: 'cross' });
      return false;
    }
    const b = this.bucket();
    (state.market.bought[b] ||= []).push(l.i);
    for (const k of Object.keys(state.market.bought)) if (Number(k) < b - 1) delete state.market.bought[k];
    addCard(l.card.id, l.variant);
    sfx.coin();
    toast(`Comprou ${l.card.name}`, { sub: `-${fmt(l.price)} moedas`, color: RARITIES[l.card.rarity].color, icon: 'bag' });
    checkAchievements();
    save();
    return true;
  }

  list(key, price) {
    if (freeCount(key) <= 0) return false;
    state.market.listings.push({ key, price: Math.round(price), t: Date.now() });
    save();
    bus.emit('market');
    return true;
  }
  cancel(idx) {
    state.market.listings.splice(idx, 1);
    save();
    bus.emit('market');
  }
  quickSell(key) {
    if (freeCount(key) <= 0) return 0;
    const { id, variant } = parseKey(key);
    const v = Math.max(1, Math.round(this.price(id, variant) * 0.55));
    removeCard(key);
    addCoins(v, 'sell');
    state.stats.sold++;
    sfx.coin();
    checkAchievements();
    return v;
  }

  tick() {
    const L = state.market.listings;
    if (!L.length) return;
    let changed = false;
    for (let i = L.length - 1; i >= 0; i--) {
      const l = L[i];
      const { id, variant } = parseKey(l.key);
      const mp = this.price(id, variant);
      const ratio = mp / Math.max(1, l.price);
      const age = (Date.now() - l.t) / 1000;
      if (age < 6) continue;
      const p = Math.min(0.5, Math.max(0.003, 0.12 * Math.pow(ratio, 3)));
      if (Math.random() < p) {
        L.splice(i, 1);
        removeCard(l.key);
        const net = Math.round(l.price * 0.95);
        addCoins(net, 'sell');
        state.stats.sold++;
        const c = BY_ID.get(id);
        sfx.coin();
        toast(`Vendida: ${c.name}`, { sub: `+${fmt(net)} moedas (taxa 5%)`, color: '#2e7a52', icon: 'coins' });
        changed = true;
      }
    }
    if (changed) {
      checkAchievements();
      save();
      bus.emit('market');
    }
  }
}

export { keyOf };
