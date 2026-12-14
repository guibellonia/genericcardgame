// Interface do celular: loja, mercado, duelo, temas, conquistas e ajustes.
import gsap from 'gsap';
import { h, $, fmt, toast } from './dom.js';
import { state, save, spend, addCoins, currentDeck, rankOf, RANKS, ownedKeys, freeCount, resetSave } from '../core/state.js';
import { PACKS, RARITIES, VARIANTS, rarityWeights, cardValue } from '../data/rarities.js';
import { THEMES } from '../data/themes.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { BY_ID, parseKey, TOTAL_CARDS } from '../data/catalog.js';
import { thumbCanvas } from '../cards/cardFace.js';
import { sfx, applyVolume } from '../core/audio.js';
import { bus } from '../core/events.js';
import { icon3d } from './icons3d.js';
import { lineIcon } from './lineIcons.js';

const APPS = [
  { id: 'shop', name: 'Loja', ico: 'bag', color: '#f1e3d3' },
  { id: 'market', name: 'Mercado', ico: 'chart', color: '#dcebe1' },
  { id: 'duel', name: 'Duelo', ico: 'swords', color: '#ecdcda' },
  { id: 'album', name: 'Álbum', ico: 'book', color: '#dce3ee' },
  { id: 'themes', name: 'Quarto', ico: 'sofa', color: '#e6e0ee' },
  { id: 'achievements', name: 'Conquistas', ico: 'trophy', color: '#f0e6cf' },
  { id: 'settings', name: 'Ajustes', ico: 'gear', color: '#e4e5e8' },
];

function sparkline(values, w = 120, hgt = 32, color = '#2e7a52') {
  const min = Math.min(...values), max = Math.max(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${hgt - ((v - min) / Math.max(1, max - min)) * (hgt - 4) - 2}`).join(' ');
  const up = values[values.length - 1] >= values[0];
  const c = up ? color : '#b03c35';
  const svg = `<svg width="${w}" height="${hgt}" viewBox="0 0 ${w} ${hgt}"><polyline fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/></svg>`;
  return h('span', { class: 'spark', html: svg });
}

export class PhoneApps {
  constructor(game, phone) {
    this.game = game;
    this.phone = phone;
    this.root = $('#phone-screen');
    this.root.innerHTML = '';
    this.status = h('div', { class: 'ph-status' });
    this.view = h('div', { class: 'ph-view' });
    this.homeBar = h('div', { class: 'ph-homebar clickable', onclick: () => this.phone.close() });
    this.root.append(this.status, this.view, this.homeBar);
    this.current = null;
    this.updateStatus();
    setInterval(() => this.updateStatus(), 10000);
    bus.on('coins', () => this.updateStatus());
    bus.on('market', () => this.current === 'market' && this.refresh());
  }

  updateStatus() {
    const d = new Date();
    this.status.innerHTML = '';
    this.status.append(
      h('span', {}, `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`),
      h('span', { class: 'ph-coins' }, h('i', { class: 'coin-ico' }), fmt(state.coins)),
    );
  }

  refresh() {
    if (this.current) this.show(this.current, false);
  }

  show(app, animate = true) {
    if (app === 'album') {
      this.phone.close(() => this.game.album.open());
      return;
    }
    const prev = this.current;
    this.current = app;
    const page = h('div', { class: 'ph-page' });
    const fn = this['app_' + app];
    if (app !== 'home') {
      const meta = APPS.find((a) => a.id === app);
      page.append(h('div', { class: 'ph-top' }, h('button', { class: 'ph-back', title: 'Voltar', onclick: () => { sfx.click(); this.show('home'); } }, lineIcon('back', 20)), h('b', {}, meta?.name || '')));
    }
    const body = h('div', { class: 'ph-body' });
    page.append(body);
    fn.call(this, body);
    const old = this.view.firstChild;
    this.view.append(page);
    if (old) {
      if (animate && prev !== app) {
        const dir = app === 'home' ? -1 : 1;
        gsap.fromTo(page, { xPercent: 30 * dir, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.42, ease: 'power3.out' });
        gsap.to(old, { xPercent: -20 * dir, opacity: 0, duration: 0.3, ease: 'power2.in', onComplete: () => old.remove() });
      } else {
        page.scrollTop = 0;
        body.scrollTop = old.querySelector('.ph-body')?.scrollTop || 0;
        old.remove();
      }
    }
  }

  // ---------------- HOME ----------------
  app_home(body) {
    const r = rankOf(state.mmr);
    const daily = Date.now() - state.lastDaily > 20 * 3600 * 1000;
    body.append(
      h('div', { class: 'ph-hello' }, h('small', {}, 'Olá,'), h('b', {}, state.name), h('span', { class: 'rank-chip', style: { '--c': r.color } }, `${r.name} · ${state.mmr}`)),
      daily && h('button', {
        class: 'ph-banner', onclick: (e) => {
          state.lastDaily = Date.now();
          addCoins(250, 'daily');
          sfx.coin();
          toast('Bônus diário!', { sub: '+250 moedas', icon: 'gift' });
          save();
          e.currentTarget.remove();
        },
      }, icon3d('gift', 22, 'i3d inl'), 'Pegar bônus diário (+250)'),
      state.freePack && h('button', { class: 'ph-banner gold', onclick: () => this.show('shop') }, icon3d('package', 22, 'i3d inl'), 'Você tem 1 pacote grátis!'),
      state.pendingPacks?.length > 0 && h('button', { class: 'ph-banner gold', onclick: () => this.openPending() }, icon3d('package', 22, 'i3d inl'),
        state.pendingPacks.length === 1 ? 'Abrir o pacote guardado' : `Abrir os ${state.pendingPacks.length} pacotes guardados`),
      h('div', { class: 'ph-grid' }, APPS.map((a) =>
        h('button', { class: 'app-icon', style: { '--c': a.color }, onclick: () => { sfx.click(); this.show(a.id); } }, h('span', { class: 'ai' }, icon3d(a.ico, 46)), h('small', {}, a.name)),
      )),
      h('div', { class: 'ph-stats' },
        h('div', {}, h('b', {}, state.uniqueCount), h('small', {}, `/ ${TOTAL_CARDS} cartas`)),
        h('div', {}, h('b', {}, state.stats.packs), h('small', {}, 'pacotes')),
        h('div', {}, h('b', {}, state.stats.wins), h('small', {}, 'vitórias')),
      ),
    );
  }

  // ---------------- LOJA ----------------
  app_shop(body) {
    PACKS.forEach((p, idx) => {
      const free = idx === 0 && state.freePack;
      const w = rarityWeights(p.k);
      const tot = w.reduce((a, b) => a + b, 0);
      const odds = h('div', { class: 'odds hidden' },
        RARITIES.filter((_, i) => i % 3 === 0 || i >= 21).map((R) => {
          const pr = (w[R.index] / tot) * 100;
          return h('div', { class: 'odd-row' }, h('span', { style: { color: R.color === '#000000' ? '#fff' : R.color } }, R.name), h('small', {}, pr >= 0.01 ? pr.toFixed(pr < 1 ? 3 : 1) + '%' : '< 0.01%'));
        }),
      );
      let qty = 1;
      const qtyLabel = h('b', { class: 'qty-n' }, '1');
      const priceLabel = h('span', {}, h('i', { class: 'coin-ico' }), fmt(p.price));
      const buyBtn = h('button', {
        class: 'buy' + (free ? ' free' : ''),
        disabled: !free && state.coins < p.price,
        onclick: () => this.buyPack(p, free, free ? 1 : qty),
      }, free ? 'GRÁTIS' : priceLabel);
      const setQty = (n) => {
        qty = Math.max(1, Math.min(10, n));
        qtyLabel.textContent = qty;
        priceLabel.lastChild.textContent = fmt(p.price * qty);
        buyBtn.disabled = state.coins < p.price * qty;
      };
      const stepper = !free && h('div', { class: 'qty' },
        h('button', { title: 'Menos', onclick: () => { sfx.click(); setQty(qty - 1); } }, '−'),
        qtyLabel,
        h('button', { title: 'Mais', onclick: () => { sfx.click(); setQty(qty + 1); } }, '+'),
      );
      const card = h('div', { class: 'pack-card', style: { '--a': p.colors[0], '--b': p.colors[1] } },
        h('div', { class: 'pack-art' }, h('span', {}, 'SUPER'), h('span', {}, 'PACK'), h('i', {}, p.name.replace('Pacote ', ''))),
        h('div', { class: 'pack-info' },
          h('b', {}, p.name),
          h('small', {}, p.desc),
          h('button', { class: 'link', onclick: () => odds.classList.toggle('hidden') }, 'ver chances'),
          h('div', { class: 'buy-row' }, stepper, buyBtn),
        ),
      );
      body.append(card, odds);
    });
    body.append(h('p', { class: 'ph-note' }, 'Variantes: Holográfica · Shiny · Dourada · Diamante — cada uma aumenta a raridade.'));
  }

  buyPack(p, free, qty = 1) {
    if (this.game.mode !== 'phone') return;
    if (!free && !spend(p.price * qty)) {
      sfx.error();
      return;
    }
    if (free) state.freePack = false;
    (state.pendingPacks ||= []).push(...Array(qty).fill(p.id));
    save();
    sfx.coin();
    for (let i = 0; i < qty; i++) bus.emit('pack-bought', p);
    this.openPending();
  }

  // Fecha o celular e derruba na mesa todos os pacotes comprados e ainda não abertos.
  openPending() {
    if (this.game.mode !== 'phone') return;
    const packs = this.game.packs.pendingList();
    if (!packs.length) return;
    this.phone.close(() => this.game.packs.dropMany(packs));
  }

  // ---------------- MERCADO ----------------
  app_market(body) {
    const tabs = h('div', { class: 'tabs' });
    const content = h('div', { class: 'tab-content' });
    const m = this.game.market;
    this.marketTab ??= 'buy';
    const setTab = (t) => {
      this.marketTab = t;
      [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.t === t));
      content.innerHTML = '';
      if (t === 'buy') {
        const mins = Math.ceil(m.nextRefreshIn() / 60000);
        content.append(h('p', { class: 'ph-note' }, `Novas ofertas em ${mins} min`));
        for (const l of m.listings()) {
          const R = RARITIES[l.card.rarity];
          const th = thumbCanvas(l.card, l.variant, 64);
          content.append(h('div', { class: 'm-row' + (l.sold ? ' sold' : '') },
            th,
            h('div', { class: 'm-info' },
              h('b', {}, l.card.name),
              h('small', { style: { color: R.color === '#000000' ? '#fff' : R.color } }, R.name + (l.variant ? ' · ' + VARIANTS[l.variant].name : '')),
              h('small', { class: 'muted' }, l.seller),
            ),
            h('div', { class: 'm-side' },
              sparkline(m.history(l.card.id, l.variant), 54, 20),
              h('button', { class: 'buy sm', disabled: l.sold || state.coins < l.price, onclick: () => { if (m.buy(l)) this.refresh(); } }, l.sold ? 'vendida' : fmt(l.price)),
            ),
          ));
        }
      } else if (t === 'sell') {
        const keys = ownedKeys().filter((k) => freeCount(k) > 0).sort((a, b) => {
          const A = parseKey(a), B = parseKey(b);
          return m.price(B.id, B.variant) - m.price(A.id, A.variant);
        });
        if (!keys.length) content.append(h('p', { class: 'ph-note' }, 'Nenhuma carta disponível para vender.'));
        for (const k of keys.slice(0, 60)) {
          const { id, variant } = parseKey(k);
          const c = BY_ID.get(id);
          const price = m.price(id, variant);
          const row = h('div', { class: 'm-row' },
            thumbCanvas(c, variant, 64),
            h('div', { class: 'm-info' }, h('b', {}, c.name), h('small', {}, `x${freeCount(k)} · mercado: ${fmt(price)}`), sparkline(m.history(id, variant), 90, 20)),
            h('div', { class: 'm-side col' },
              h('button', { class: 'buy sm', onclick: () => this.listDialog(k, price) }, 'Anunciar'),
              h('button', { class: 'ghost sm', onclick: () => { const v = m.quickSell(k); toast(`Vendida por ${fmt(v)}`, { icon: 'coins', color: '#2e7a52' }); this.refresh(); } }, `Rápida ${fmt(price * 0.55)}`),
            ),
          );
          content.append(row);
        }
      } else {
        const L = state.market.listings;
        if (!L.length) content.append(h('p', { class: 'ph-note' }, 'Você não tem anúncios. Anuncie abaixo do preço de mercado para vender rápido.'));
        L.forEach((l, i) => {
          const { id, variant } = parseKey(l.key);
          const c = BY_ID.get(id);
          const mp = m.price(id, variant);
          content.append(h('div', { class: 'm-row' },
            thumbCanvas(c, variant, 64),
            h('div', { class: 'm-info' }, h('b', {}, c.name), h('small', {}, `Seu preço: ${fmt(l.price)}`), h('small', { class: l.price <= mp ? 'good' : 'muted' }, `Mercado: ${fmt(mp)}`)),
            h('div', { class: 'm-side' }, h('button', { class: 'ghost sm', onclick: () => { m.cancel(i); this.refresh(); } }, 'Cancelar')),
          ));
        });
      }
    };
    [['buy', 'Comprar'], ['sell', 'Vender'], ['mine', 'Anúncios']].forEach(([t, n]) => tabs.append(h('button', { 'data-t': t, onclick: () => { sfx.click(); setTab(t); } }, n)));
    body.append(tabs, content);
    setTab(this.marketTab);
  }

  listDialog(key, mp) {
    const { id, variant } = parseKey(key);
    const c = BY_ID.get(id);
    let price = mp;
    const out = h('b', {}, fmt(price));
    const range = h('input', { type: 'range', min: Math.round(mp * 0.5), max: Math.round(mp * 2.5), value: mp, oninput: (e) => { price = Number(e.target.value); out.textContent = fmt(price); speed.textContent = price <= mp ? 'venda rápida' : price <= mp * 1.4 ? 'venda normal' : 'venda lenta'; } });
    const speed = h('small', {}, 'venda rápida');
    const dlg = h('div', { class: 'ph-dialog' },
      h('b', {}, `Anunciar ${c.name}`),
      h('div', { class: 'row' }, 'Preço: ', out),
      range, speed,
      h('div', { class: 'row' },
        h('button', { class: 'ghost', onclick: () => dlg.remove() }, 'Cancelar'),
        h('button', { class: 'buy', onclick: () => { this.game.market.list(key, price); sfx.coin(); toast('Anúncio publicado', { icon: 'megaphone' }); dlg.remove(); this.marketTab = 'mine'; this.refresh(); } }, 'Publicar'),
      ),
    );
    this.root.append(dlg);
    gsap.fromTo(dlg, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'power3.out' });
  }

  // ---------------- DUELO ----------------
  app_duel(body) {
    const deck = currentDeck();
    const r = rankOf(state.mmr);
    const next = RANKS.find((x) => x.min > state.mmr);
    body.append(
      h('div', { class: 'rank-card', style: { '--c': r.color } },
        h('small', {}, 'RANK'), h('b', {}, r.name), h('span', {}, `${state.mmr} MMR`),
        next && h('div', { class: 'bar' }, h('i', { style: { width: `${Math.max(4, ((state.mmr - r.min) / (next.min - r.min)) * 100)}%` } })),
        h('small', {}, `${state.stats.wins}V · ${state.stats.losses}D`),
      ),
      h('div', { class: 'ph-sub' }, 'Seu deck', h('button', { class: 'link', onclick: () => this.phone.close(() => this.game.album.open({ deckMode: true })) }, 'editar')),
      h('div', { class: 'deck-row' }, deck.map((k) => { const { id, variant } = parseKey(k); return thumbCanvas(BY_ID.get(id), variant, 62); })),
      deck.length < 5 && h('p', { class: 'ph-note warn' }, 'Você precisa de 5 cartas para duelar. Abra mais pacotes!'),
      h('button', { class: 'big-btn ranked', disabled: deck.length < 5, onclick: () => this.startDuel('ranked') }, icon3d('swords', 22, 'i3d inl'), 'Ranqueada'),
      h('button', { class: 'big-btn', disabled: deck.length < 5, onclick: () => this.startDuel('casual') }, 'Casual'),
      h('p', { class: 'ph-note' }, this.game.net?.connected ? [h('span', { class: 'on-dot' }), 'Servidor online conectado'] : 'Se nenhum jogador for encontrado, você enfrenta um bot do seu nível.'),
    );
  }
  startDuel(mode) {
    sfx.click();
    this.phone.close(() => this.game.duel.queue(mode));
  }

  // ---------------- TEMAS ----------------
  app_themes(body) {
    for (const t of THEMES) {
      const owned = state.themes.includes(t.id);
      const active = state.theme === t.id;
      const ach = t.unlock && ACHIEVEMENTS.find((a) => a.id === t.unlock);
      body.append(h('div', { class: 'theme-row' + (active ? ' active' : '') },
        h('div', { class: 'swatch', style: { background: `linear-gradient(135deg, ${t.wall.c1}, ${t.win.top} 55%, ${t.accent})` } }),
        h('div', { class: 'm-info' }, h('b', {}, t.name), h('small', {}, t.desc), !owned && ach && h('small', { class: 'muted' }, `ou conquista: ${ach.name}`)),
        active ? h('span', { class: 'tag' }, 'em uso')
          : owned ? h('button', { class: 'ghost sm', onclick: () => { this.game.setTheme(t.id); this.refresh(); } }, 'Usar')
            : h('button', { class: 'buy sm', disabled: state.coins < t.price, onclick: () => { if (spend(t.price)) { state.themes.push(t.id); save(); sfx.coin(); this.game.setTheme(t.id); this.refresh(); } } }, fmt(t.price)),
      ));
    }
  }

  // ---------------- CONQUISTAS ----------------
  app_achievements(body) {
    const done = ACHIEVEMENTS.filter((a) => state.achievements[a.id]).length;
    body.append(h('p', { class: 'ph-note' }, `${done} de ${ACHIEVEMENTS.length} desbloqueadas`));
    for (const a of ACHIEVEMENTS) {
      const ok = !!state.achievements[a.id];
      body.append(h('div', { class: 'ach' + (ok ? ' ok' : '') }, h('span', { class: 'ach-ico' }, icon3d(ok ? 'trophy' : 'lock', 32)), h('div', { class: 'm-info' }, h('b', {}, a.name), h('small', {}, a.desc)), h('small', { class: 'reward' }, '+' + fmt(a.reward))));
    }
  }

  // ---------------- AJUSTES ----------------
  app_settings(body) {
    const slider = (label, key) => h('label', { class: 'set-row' }, label, h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: state.settings[key], oninput: (e) => { state.settings[key] = Number(e.target.value); applyVolume(); save(); } }));
    const nameIn = h('input', { type: 'text', value: state.name, maxlength: 18, onchange: (e) => { state.name = e.target.value.trim() || state.name; save(); } });
    const srvIn = h('input', { type: 'text', value: state.settings.server || '', placeholder: 'ws://localhost:8787', onchange: (e) => { state.settings.server = e.target.value.trim(); save(); this.game.net?.connect(); } });
    body.append(
      h('label', { class: 'set-row' }, 'Nome', nameIn),
      slider('Efeitos', 'volume'),
      slider('Música', 'music'),
      h('label', { class: 'set-row' }, 'Qualidade', h('select', { onchange: (e) => { state.settings.quality = e.target.value; save(); this.game.applyQuality(); } },
        ['high', 'medium', 'low'].map((q) => h('option', { value: q, selected: state.settings.quality === q }, { high: 'Alta', medium: 'Média', low: 'Baixa' }[q])))),
      h('label', { class: 'set-row col' }, 'Servidor de duelos online', srvIn),
      h('button', { class: 'ghost', onclick: () => { this.phone.close(() => this.game.tutorial.start(true)); } }, 'Rever tutorial'),
      h('button', { class: 'danger', onclick: (e) => { if (e.currentTarget.dataset.c) resetSave(); else { e.currentTarget.dataset.c = 1; e.currentTarget.textContent = 'Toque de novo para apagar tudo'; } } }, 'Apagar progresso'),
    );
  }
}
