// Álbum: livro 3D na mesa + interface de páginas com todas as cartas (coleção, deck, exposição).
import * as THREE from 'three';
import gsap from 'gsap';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DESK_Y } from '../world/room.js';
import { CATALOG, BY_ID, keyOf, TOTAL_CARDS, battleStats } from '../data/catalog.js';
import { RARITIES, VARIANTS, rarityLabel, cardValue } from '../data/rarities.js';
import { ELEMENTS, ELEMENT_KEYS } from '../data/elements.js';
import { state, save, owned, ownsAny, freeCount, currentDeck } from '../core/state.js';
import { thumbCanvas } from '../cards/cardFace.js';
import { drawGlyph } from '../cards/art.js';
import { sfx } from '../core/audio.js';
import { h, $, openModal, fmt, toast } from '../ui/dom.js';
import { icon3d } from '../ui/icons3d.js';
import { lineIcon } from '../ui/lineIcons.js';
import { Card3D } from '../cards/card3d.js';
import { useHiRes, inspectControls } from '../cards/inspect.js';
import { Binder3D } from './binder3d.js';

const PER_PAGE = 12;

function coverTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 660;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 512, 660);
  g.addColorStop(0, '#2a1d5e');
  g.addColorStop(1, '#120c2a');
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 660);
  x.strokeStyle = '#ffc94d';
  x.lineWidth = 10;
  x.strokeRect(28, 28, 456, 604);
  x.lineWidth = 2;
  x.strokeRect(44, 44, 424, 572);
  x.fillStyle = '#ffc94d';
  x.beginPath();
  x.arc(256, 300, 90, 0, Math.PI * 2);
  x.fill();
  drawGlyph(x, 'bolt', 256, 300, 130, '#2a1d5e');
  x.font = '700 58px "Cormorant Garamond", Georgia, serif';
  x.textAlign = 'center';
  x.fillText('ÁLBUM', 256, 500);
  x.font = '700 22px "Cormorant Garamond", Georgia, serif';
  x.fillText('SUPERPACK', 256, 548);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Album {
  constructor(game) {
    this.game = game;
    const g = new THREE.Group();
    const W = 0.2, D = 0.26, T = 0.035;
    const coverMat = new THREE.MeshPhysicalMaterial({ map: coverTexture(), roughness: 0.55, clearcoat: 0.4 });
    const sideMat = new THREE.MeshStandardMaterial({ color: '#1b1440', roughness: 0.6 });
    const pages = new THREE.Mesh(new THREE.BoxGeometry(W - 0.012, T - 0.008, D - 0.012), new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 0.9 }));
    pages.position.set(0.004, T / 2, 0);
    const bottom = new THREE.Mesh(new RoundedBoxGeometry(W, 0.006, D, 2, 0.003), sideMat);
    bottom.position.y = 0.003;
    this.coverPivot = new THREE.Group();
    this.coverPivot.position.set(-W / 2, T, 0);
    const cover = new THREE.Mesh(new RoundedBoxGeometry(W, 0.006, D, 2, 0.003), [sideMat, sideMat, coverMat, sideMat, sideMat, sideMat]);
    cover.position.set(W / 2, 0, 0);
    this.coverPivot.add(cover);
    const spine = new THREE.Mesh(new RoundedBoxGeometry(0.014, T + 0.004, D, 2, 0.005), sideMat);
    spine.position.set(-W / 2, T / 2, 0);
    // fita marcadora
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.002, 0.05), new THREE.MeshStandardMaterial({ color: '#ff3d6a' }));
    ribbon.position.set(0.03, 0.004, D / 2 + 0.02);
    g.add(pages, bottom, this.coverPivot, spine, ribbon);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(-0.46, DESK_Y, -0.42);
    g.rotation.y = 0.22;
    game.scene.add(g);
    this.group = g;
    this.glow = 0;
    this.coverMat = coverMat;
    game.interaction.add(g, {
      label: 'álbum',
      enabled: () => game.mode === 'idle',
      onHover: (on) => {
        gsap.to(this.coverPivot.rotation, { z: on ? 0.12 : 0, duration: 0.4, ease: 'power2.out' });
        gsap.to(g.position, { y: DESK_Y + (on ? 0.006 : 0), duration: 0.4, ease: 'power2.out' });
      },
      onClick: () => this.open(),
    });
    this.filters = { rarity: -1, el: '', mine: false, q: '' };
    this.page = 0;
    this.view = localStorage.getItem('albumView') === 'grid' ? 'grid' : 'binder';
  }

  // fichário 3D na frente da câmera (padrão) ou grade em tela cheia
  startBinder() {
    if (this.binder) return;
    this.binder = new Binder3D(this.game, { onPick: (c) => this.detail(c) });
    this.binder.onFlip = () => this.binderPager();
    this.binder.setData(this.filtered(), new Set(this.deckMode ? state.deck : []));
    this.binder.attach();
  }

  stopBinder() {
    const b = this.binder;
    if (!b) return;
    this.binder = null;
    b.detach().then(() => b.dispose());
  }

  setView(v) {
    if (v === this.view) return;
    this.view = v;
    localStorage.setItem('albumView', v);
    this.root.closest('.modal')?.classList.toggle('binder-mode', v === 'binder');
    this.root.closest('.modal-wrap')?.classList.toggle('binder-wrap', v === 'binder');
    if (v === 'binder') this.startBinder();
    else this.stopBinder();
    sfx.click();
    this.render();
  }

  binderPager() {
    const b = this.binder;
    if (!b || !this.pager) return;
    const s = b.spread;
    const a = Math.max(1, 2 * s), z = Math.min(b.pages, 2 * s + 1);
    this.pager.innerHTML = '';
    this.pager.append(
      h('button', { disabled: s === 0, onclick: () => b.flip(-1), title: 'Página anterior' }, lineIcon('prev')),
      h('span', {}, a === z ? `página ${a} de ${b.pages}` : `páginas ${a}–${z} de ${b.pages}`),
      h('button', { disabled: s >= b.spreads - 1, onclick: () => b.flip(1), title: 'Próxima página' }, lineIcon('next')),
      h('small', { class: 'pager-tip' }, 'arraste ou use ← → para virar'),
    );
  }

  worldPos() {
    const v = new THREE.Vector3(0, 0.04, 0);
    return this.group.localToWorld(v);
  }

  pulse() {
    this.coverMat.emissive.set('#ffc94d');
    gsap.fromTo(this.coverMat, { emissiveIntensity: 0.6 }, { emissiveIntensity: 0, duration: 1.2, ease: 'power2.out' });
    gsap.fromTo(this.group.scale, { x: 1.06, y: 1.2, z: 1.06 }, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'elastic.out(1, 0.5)' });
    sfx.thud();
  }

  async open({ deckMode = false } = {}) {
    const g = this.game;
    if (g.mode !== 'idle') return;
    g.setMode('album');
    this.deckMode = deckMode;
    gsap.to(this.coverPivot.rotation, { z: 2.2, duration: 0.7, ease: 'power3.inOut' });
    g.rig.setInfluence(0.2, 0.6);
    await new Promise((r) => setTimeout(r, 380));
    this.root = h('div', { class: 'album' });
    const binder = this.view === 'binder';
    this.close = openModal(this.root, {
      cls: 'album-modal' + (binder ? ' binder-mode' : ''),
      onClose: () => {
        this.stopBinder();
        gsap.to(this.coverPivot.rotation, { z: 0, duration: 0.7, ease: 'power3.inOut', delay: 0.1 });
        g.rig.setInfluence(1, 0.8);
        g.setMode('idle');
      },
    });
    if (binder) {
      this.root.closest('.modal-wrap')?.classList.add('binder-wrap');
      this.startBinder();
    }
    this.render();
  }

  filtered() {
    const f = this.filters;
    const q = f.q.trim().toLowerCase();
    return CATALOG.filter((c) =>
      (f.rarity < 0 || c.rarity === f.rarity) && (!f.el || c.el === f.el) && (!f.mine || ownsAny(c.id)) && (!q || (ownsAny(c.id) && c.name.toLowerCase().includes(q))));
  }

  render() {
    const root = this.root;
    root.innerHTML = '';
    const have = state.uniqueCount;
    const list = this.filtered();
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    this.page = Math.min(this.page, pages - 1);
    const head = h('div', { class: 'album-head' },
      h('div', {},
        h('h2', {}, this.deckMode ? 'Montar deck' : 'Álbum'),
        h('div', { class: 'progress' }, h('i', { style: { width: `${(have / TOTAL_CARDS) * 100}%` } })),
        h('small', {}, this.deckMode ? `Escolha até 5 cartas · ${state.deck.length}/5 selecionadas` : `${have} de ${TOTAL_CARDS} cartas (${((have / TOTAL_CARDS) * 100).toFixed(1)}%)`),
      ),
      h('div', { class: 'filters' },
        h('input', { type: 'search', placeholder: 'buscar…', value: this.filters.q, oninput: (e) => { this.filters.q = e.target.value; this.page = 0; this.renderGrid(); } }),
        h('select', { onchange: (e) => { this.filters.rarity = Number(e.target.value); this.page = 0; this.render(); } },
          h('option', { value: -1 }, 'Todas raridades'), RARITIES.map((R) => h('option', { value: R.index, selected: this.filters.rarity === R.index }, R.name))),
        h('select', { onchange: (e) => { this.filters.el = e.target.value; this.page = 0; this.render(); } },
          h('option', { value: '' }, 'Todos elementos'), ELEMENT_KEYS.map((k) => h('option', { value: k, selected: this.filters.el === k }, ELEMENTS[k].name))),
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: this.filters.mine, onchange: (e) => { this.filters.mine = e.target.checked; this.page = 0; this.render(); } }), 'só as minhas'),
        h('div', { class: 'view-toggle' },
          h('button', { class: this.view === 'binder' ? 'on' : '', onclick: () => this.setView('binder') }, 'Fichário'),
          h('button', { class: this.view === 'grid' ? 'on' : '', onclick: () => this.setView('grid') }, 'Grade'),
        ),
        h('button', { class: 'close-x', title: 'Fechar', onclick: () => this.close() }, lineIcon('close')),
      ),
    );
    this.gridWrap = h('div', { class: 'album-book' });
    this.pager = h('div', { class: 'pager' });
    root.append(head, this.gridWrap, this.pager);
    this.renderGrid();
  }

  renderGrid(dir = 0) {
    if (this.binder) {
      this.gridWrap.innerHTML = '';
      const sig = JSON.stringify(this.filters);
      if (sig !== this._binderSig) this.binder.spread = 0;
      this._binderSig = sig;
      this.binder.setData(this.filtered(), new Set(this.deckMode ? state.deck : []));
      this.binderPager();
      return;
    }
    const list = this.filtered();
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    this.page = Math.max(0, Math.min(this.page, pages - 1));
    const slice = list.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE);
    const deck = new Set(this.deckMode ? state.deck : []);
    const grid = h('div', { class: 'album-grid' });
    for (const c of slice) {
      const R = RARITIES[c.rarity];
      const rc = c.rarity === 24 ? '#ffffff' : R.color;
      if (!ownsAny(c.id)) {
        grid.append(h('div', { class: 'album-card empty', style: { '--c': rc } }, h('span', { class: 'q' }, '?'), h('small', {}, `#${String(c.num).padStart(4, '0')}`), h('small', { class: 'rn' }, R.name)));
        continue;
      }
      const best = [4, 3, 2, 1, 0].find((v) => owned(c.id, v) > 0);
      const total = [0, 1, 2, 3, 4].reduce((s, v) => s + owned(c.id, v), 0);
      const inDeck = [0, 1, 2, 3, 4].some((v) => deck.has(keyOf(c.id, v)));
      const cell = h('div', { class: 'album-card' + (best > 0 ? ' foil v' + best : '') + (inDeck ? ' in-deck' : ''), style: { '--c': rc }, onclick: () => this.detail(c) },
        h('div', { class: 'tilt' }, thumbCanvas(c, best, 150), h('div', { class: 'holo-fx' })),
        h('div', { class: 'dots' }, VARIANTS.map((v) => h('i', { class: owned(c.id, v.id) ? 'on v' + v.id : '' }))),
        total > 1 && h('span', { class: 'count' }, 'x' + total),
      );
      cell.addEventListener('pointermove', (e) => {
        const r = cell.getBoundingClientRect();
        const mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height;
        cell.style.setProperty('--mx', mx);
        cell.style.setProperty('--my', my);
        cell.querySelector('.tilt').style.transform = `perspective(600px) rotateY(${(mx - 0.5) * 16}deg) rotateX(${(0.5 - my) * 16}deg)`;
      });
      cell.addEventListener('pointerleave', () => (cell.querySelector('.tilt').style.transform = ''));
      grid.append(cell);
    }
    if (!slice.length) grid.append(h('p', { class: 'empty-msg' }, 'Nenhuma carta aqui ainda.'));
    const old = this.gridWrap.firstChild;
    this.gridWrap.append(grid);
    if (old) {
      if (dir) {
        gsap.set(this.gridWrap, { perspective: 1400 });
        gsap.fromTo(grid, { rotateY: dir * 70, opacity: 0, transformOrigin: dir > 0 ? 'left center' : 'right center' }, { rotateY: 0, opacity: 1, duration: 0.55, ease: 'power3.out' });
        gsap.to(old, { rotateY: -dir * 60, opacity: 0, duration: 0.35, ease: 'power2.in', transformOrigin: dir > 0 ? 'left center' : 'right center', onComplete: () => old.remove(), position: 'absolute' });
        old.style.position = 'absolute';
        old.style.inset = '0';
        sfx.slide();
      } else old.remove();
    }
    this.pager.innerHTML = '';
    this.pager.append(
      h('button', { disabled: this.page === 0, onclick: () => { this.page--; this.renderGrid(-1); }, title: 'Página anterior' }, lineIcon('prev')),
      h('span', {}, `página ${this.page + 1} / ${pages}`),
      h('button', { disabled: this.page >= pages - 1, onclick: () => { this.page++; this.renderGrid(1); }, title: 'Próxima página' }, lineIcon('next')),
    );
  }

  // Carta 3D na frente da câmera, em alta resolução, com zoom e giro. O álbum fica escondido e volta depois.
  async inspect3d(card, variant) {
    const g = this.game;
    if (this.inspecting) return;
    this.inspecting = true;
    const wraps = [...document.querySelectorAll('#overlay-layer .modal-wrap')];
    wraps.forEach((w) => (w.style.visibility = 'hidden'));
    if (this.binder) this.binder.group.visible = false;
    const c3 = new Card3D(card, variant);
    g.packs.hand.add(c3.group);
    c3.group.position.set(0, -0.16, -0.2);
    c3.group.rotation.set(-0.5, 0, 0);
    sfx.whoosh(0.15, 0.5);
    gsap.to(c3.group.rotation, { x: 0, duration: 0.6, ease: 'power3.out' });
    await gsap.to(c3.group.position, { y: 0, duration: 0.6, ease: 'power3.out' });
    const restoreTex = useHiRes(c3);
    const stop = inspectControls(g, c3, { x: 0, y: 0, z: -0.2 });
    const bar = h('div', { class: 'summary-panel' },
      h('p', { class: 'muted', style: { margin: '0 0 10px' } }, 'Arraste para girar · roda do mouse aproxima · duplo clique centraliza'),
      h('button', { class: 'big-btn', onclick: () => close() }, 'Voltar ao álbum'),
    );
    document.body.append(bar);
    bar.style.zIndex = 330;
    gsap.fromTo(bar, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' });
    // Esc fecha só a inspeção (o álbum escuta Esc também, então paramos o evento aqui)
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
    addEventListener('keydown', onKey, true);
    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      removeEventListener('keydown', onKey, true);
      stop();
      restoreTex();
      gsap.to(bar, { opacity: 0, y: 20, duration: 0.25, onComplete: () => bar.remove() });
      gsap.to(c3.group.rotation, { x: -0.5, duration: 0.45, ease: 'power3.in', overwrite: 'auto' });
      await gsap.to(c3.group.position, { y: -0.16, duration: 0.45, ease: 'power3.in', overwrite: 'auto' });
      c3.dispose();
      wraps.forEach((w) => (w.style.visibility = ''));
      if (this.binder) this.binder.group.visible = true;
      this.inspecting = false;
    };
  }

  detail(c) {
    sfx.click();
    let v = [4, 3, 2, 1, 0].find((x) => owned(c.id, x) > 0);
    const R = RARITIES[c.rarity];
    const panel = h('div', { class: 'album-detail' });
    const draw = () => {
      panel.innerHTML = '';
      const key = keyOf(c.id, v);
      const st = battleStats(c, v);
      const el = ELEMENTS[c.el];
      const inDeck = state.deck.includes(key);
      const big = h('div', { class: 'big-card foil v' + v }, h('div', { class: 'tilt' }, thumbCanvas(c, v, 300), h('div', { class: 'holo-fx' })));
      big.addEventListener('pointermove', (e) => {
        const r = big.getBoundingClientRect();
        const mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height;
        big.style.setProperty('--mx', mx);
        big.style.setProperty('--my', my);
        big.querySelector('.tilt').style.transform = `perspective(800px) rotateY(${(mx - 0.5) * 22}deg) rotateX(${(0.5 - my) * 22}deg)`;
      });
      big.addEventListener('pointerleave', () => (big.querySelector('.tilt').style.transform = ''));
      panel.append(
        big,
        h('div', { class: 'det-info' },
          h('small', { style: { color: c.rarity === 24 ? '#fff' : R.color } }, rarityLabel(c.rarity, v)),
          h('h2', {}, c.name),
          h('p', {}, c.desc),
          h('div', { class: 'ins-stats' }, h('span', {}, `ATK ${st.atk}`), h('span', {}, `HP ${st.hp}`), h('span', {}, `VEL ${st.spd}`)),
          h('p', { class: 'muted' }, `${el.name} · ${el.abilityName}: ${el.abilityDesc}`),
          h('div', { class: 'variants' }, VARIANTS.map((vv) => h('button', {
            class: 'vbtn v' + vv.id + (vv.id === v ? ' on' : ''), disabled: !owned(c.id, vv.id),
            onclick: () => { v = vv.id; draw(); },
          }, `${vv.name} ${owned(c.id, vv.id) ? 'x' + owned(c.id, vv.id) : ''}`))),
          h('p', { class: 'muted' }, `Valor: ${fmt(this.game.market.price(c.id, v))} moedas · disponíveis: ${freeCount(key)}`),
          h('div', { class: 'row wrap' },
            h('button', { class: 'big-btn sm', onclick: () => this.expose(key, 'desk') }, icon3d('stand', 20, 'i3d inl'), 'Expor na mesa'),
            h('button', { class: 'big-btn sm', onclick: () => this.expose(key, 'shelf') }, icon3d('shelf', 20, 'i3d inl'), 'Expor na estante'),
            h('button', { class: 'ghost' + (inDeck ? ' on' : ''), onclick: () => { this.toggleDeck(key); draw(); } }, inDeck ? [lineIcon('check', 16), 'No deck'] : '+ Deck'),
            h('button', { class: 'ghost', onclick: () => this.inspect3d(c, v) }, lineIcon('zoom', 16), 'Ver de perto'),
            h('button', { class: 'ghost', onclick: () => closeD() }, 'Voltar'),
          ),
        ),
      );
    };
    draw();
    const closeD = openModal(panel, { cls: 'detail-modal' });
    this.closeDetail = closeD;
  }

  toggleDeck(key) {
    const i = state.deck.indexOf(key);
    if (i >= 0) state.deck.splice(i, 1);
    else {
      if (state.deck.length >= 5) state.deck.shift();
      state.deck.push(key);
    }
    save();
    sfx.click();
    this.renderGrid();
    if (this.deckMode) this.render();
  }

  expose(key, where) {
    this.closeDetail?.();
    this.close?.();
    setTimeout(() => {
      if (this.game.mode !== 'idle') return;
      this.game.setMode('placing');
      this.game.displays.place(key, where).finally(() => {
        setTimeout(() => {
          if (where === 'shelf') toast('Exposta na estante', { sub: 'Aperte Q para olhar para trás', icon: 'shelf' });
          this.game.setMode('idle');
        }, 300);
      });
    }, 700);
  }
}
