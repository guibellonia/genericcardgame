// Duelo na mesa: matchmaking (online ou bot), apresentação 3D, turnos e recompensas.
import * as THREE from 'three';
import gsap from 'gsap';
import { Card3D } from '../cards/card3d.js';
import { DESK_Y } from '../world/room.js';
import { createBattle, act, validate, botChoose, unitBy, actors, alive, canAct, NEEDS_TARGET } from './engine.js';
import { AttackFx, tierOf } from './attackFx.js';
import { BY_ID, BY_RARITY, keyOf, parseKey } from '../data/catalog.js';
import { ELEMENTS } from '../data/elements.js';
import { RARITIES, rarityWeights } from '../data/rarities.js';
import { state, save, addCoins, currentDeck, rankOf, checkAchievements } from '../core/state.js';
import { weightedIndex, rngFrom, pick } from '../core/rng.js';
import { sfx, duckMusic } from '../core/audio.js';
import { h, $, hint, fmt, toast } from '../ui/dom.js';
import { hypeText, flash } from '../fx/hype.js';
import { icon3d } from '../ui/icons3d.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const BOT_NAMES = ['Robô Ricardo', 'DuelBot 3000', 'Sra. Pixel', 'Capitão Bug', 'NPC Nervoso', 'Bot Bolado', 'Aranha.exe', 'Lenda Local', 'Cara do Cartão', 'Vovó Vortex', 'Kid Cometa', 'Mestre Mofo'];
const ROW_Z = [-0.36, -0.7];
const ROW_X = (i) => -0.32 + i * 0.16;

class UnitObj {
  constructor(B, unit, mine) {
    this.B = B;
    this.unit = unit;
    const card = BY_ID.get(unit.id);
    this.c3 = new Card3D(card, unit.variant);
    this.group = this.c3.group;
    const z = ROW_Z[mine ? 0 : 1];
    this.base = new THREE.Vector3(ROW_X(unit.idx), DESK_Y + 0.05, z);
    this.group.rotation.set(-Math.PI / 2 + 0.75, 0, 0);
    this.group.scale.setScalar(1.15);
    this.label = h('div', { class: 'unit-tag' + (mine ? ' mine' : '') },
      h('div', { class: 'ut-name' }, unit.name),
      h('div', { class: 'ut-bar' }, h('i', { class: 'hp' }), h('i', { class: 'sh' })),
      h('div', { class: 'ut-row' }, h('span', { class: 'ut-hp' }), h('span', { class: 'ut-st' })),
    );
    $('#battle-ui').append(this.label);
  }
  worldPos() {
    const v = new THREE.Vector3();
    this.group.getWorldPosition(v);
    return v;
  }
  hitFlash() {
    const g = this.group;
    gsap.fromTo(this.c3.uniforms.hover, { value: 6 }, { value: 0, duration: 0.45, ease: 'power2.out' });
    const b = this.base;
    gsap.fromTo(g.position, { x: b.x + 0.012 }, { x: b.x, duration: 0.4, ease: 'elastic.out(1.2, 0.3)' });
  }
}

export class Battle {
  constructor(game) {
    this.game = game;
    this.objs = new Map();
    this.fx = new AttackFx(game, this);
    const ui = h('div', { id: 'battle-ui', class: 'hidden' });
    document.body.append(ui);
    this.ui = ui;
    this.selected = null;
    this.pendingKind = null;
    this.active = false;
  }

  obj(uid) { return this.objs.get(uid); }

  // ---------------- matchmaking ----------------
  async queue(mode) {
    const g = this.game;
    const deck = currentDeck();
    if (deck.length < 5) {
      toast('Você precisa de 5 cartas', { icon: 'cross', color: '#b03c35' });
      return;
    }
    g.setMode('duel');
    this.mode = mode;
    const ov = h('div', { class: 'mm-overlay' },
      h('div', { class: 'radar' }, h('i'), h('i'), h('i')),
      h('b', {}, mode === 'ranked' ? 'Partida ranqueada' : 'Partida casual'),
      h('small', { class: 'mm-status' }, 'Procurando oponente…'),
      h('small', { class: 'mm-time' }, '0s'),
      h('button', { class: 'ghost', onclick: () => (this.cancelled = true) }, 'Cancelar'),
    );
    $('#overlay-layer').append(ov);
    gsap.fromTo(ov, { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'power3.out' });
    this.cancelled = false;
    const t0 = Date.now();
    const timer = setInterval(() => (ov.querySelector('.mm-time').textContent = Math.floor((Date.now() - t0) / 1000) + 's'), 250);
    let match = null;
    if (g.net.connected) {
      match = await g.net.findMatch({ mode, mmr: state.mmr, name: state.name, deck }, 8000);
    } else {
      await wait(1800 + Math.random() * 2200);
    }
    clearInterval(timer);
    if (this.cancelled) {
      gsap.to(ov, { opacity: 0, duration: 0.3, onComplete: () => ov.remove() });
      if (match) g.net.send({ t: 'leave' });
      g.setMode('idle');
      return;
    }
    let opp;
    if (match) {
      opp = { name: match.opp.name, mmr: match.opp.mmr, deck: match.opp.deck, online: true, seed: match.seed, mySide: match.you };
    } else {
      opp = this.makeBot(deck);
    }
    ov.querySelector('.mm-status').textContent = 'Oponente encontrado!';
    sfx.notify();
    await wait(500);
    gsap.to(ov, { opacity: 0, scale: 1.05, duration: 0.35, onComplete: () => ov.remove() });
    await this.vsScreen(opp);
    this.start(deck, opp);
  }

  makeBot(myDeck) {
    const r = Math.random;
    const avg = myDeck.reduce((s, k) => s + BY_ID.get(parseKey(k).id).rarity, 0) / myDeck.length;
    const skill = Math.min(0.95, 0.55 + (state.mmr - 900) / 2000);
    const deck = [];
    for (let i = 0; i < 5; i++) {
      const rar = Math.max(0, Math.min(24, Math.round(avg + (r() - 0.55) * 3 + (state.mmr - 1000) / 400)));
      const c = BY_RARITY[rar][Math.floor(r() * BY_RARITY[rar].length)];
      const v = r() < 0.1 ? 1 : r() < 0.03 ? 2 : 0;
      deck.push(keyOf(c.id, v));
    }
    const mmr = Math.max(800, Math.round(state.mmr + (r() - 0.5) * 120));
    return { name: pick(r, BOT_NAMES), mmr, deck, online: false, seed: Math.floor(r() * 2 ** 31), mySide: 0, skill };
  }

  async vsScreen(opp) {
    const me = rankOf(state.mmr), them = rankOf(opp.mmr);
    const el = h('div', { class: 'vs-screen' },
      h('div', { class: 'vs-side me' }, h('b', {}, state.name), h('span', { style: { color: me.color } }, `${me.name} · ${state.mmr}`)),
      h('div', { class: 'vs-mid' }, 'VS'),
      h('div', { class: 'vs-side them' }, h('b', {}, opp.name + (opp.online ? '' : ' (bot)')), h('span', { style: { color: them.color } }, `${them.name} · ${opp.mmr}`)),
    );
    $('#overlay-layer').append(el);
    sfx.boom();
    const tl = gsap.timeline();
    tl.fromTo(el.querySelector('.me'), { xPercent: -120, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.6, ease: 'power4.out' });
    tl.fromTo(el.querySelector('.them'), { xPercent: 120, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.6, ease: 'power4.out' }, 0);
    tl.fromTo(el.querySelector('.vs-mid'), { scale: 3, opacity: 0, rotate: -20 }, { scale: 1, opacity: 1, rotate: 0, duration: 0.5, ease: 'back.out(2)' }, 0.25);
    await wait(1900);
    await gsap.to(el, { opacity: 0, duration: 0.4, ease: 'power2.in' });
    el.remove();
  }

  // ---------------- início ----------------
  async start(myDeck, opp) {
    const g = this.game;
    this.opp = opp;
    this.mySide = opp.mySide;
    const decks = this.mySide === 0 ? [myDeck, opp.deck] : [opp.deck, myDeck];
    this.b = createBattle({ seed: opp.seed, decks, first: 0 });
    this.active = true;
    this.ui.classList.remove('hidden');
    this.ui.innerHTML = '';
    // tira o celular e o álbum do caminho
    gsap.to(g.phone.deskPos, { x: 0.74, z: -0.2, duration: 0.8, ease: 'power2.inOut' });
    gsap.to(g.album.group.position, { x: -0.72, z: -0.2, duration: 0.8, ease: 'power2.inOut' });
    g.rig.setInfluence(0.35, 1);
    await g.rig.goTo('battle', 1.3);
    // cartas entram
    const albumPos = g.album.worldPos();
    for (const side of [0, 1]) {
      for (const u of this.b.teams[side]) {
        const mine = side === this.mySide;
        const o = new UnitObj(this, u, mine);
        this.objs.set(u.uid, o);
        g.scene.add(o.group);
        const start = mine ? albumPos.clone() : new THREE.Vector3(o.base.x * 1.5, DESK_Y + 0.8, -1.2);
        o.group.position.copy(start);
        o.group.scale.setScalar(0.2);
        const d = u.idx * 0.1 + (mine ? 0 : 0.5);
        gsap.to(o.group.position, { x: o.base.x, y: o.base.y, z: o.base.z, duration: 0.8, delay: d, ease: 'power3.out' });
        gsap.to(o.group.scale, { x: 1.15, y: 1.15, z: 1.15, duration: 0.8, delay: d, ease: 'power3.out' });
        setTimeout(() => sfx.swoosh(), d * 1000);
        o.item = g.interaction.add(o.group, {
          label: '',
          enabled: () => this.active && this.isMyTurn() && !this.busy,
          onHover: (on) => this.onHover(o, on),
          onClick: () => this.onClickUnit(o),
        });
      }
    }
    await wait(1500);
    this.topBar = h('div', { class: 'battle-top' },
      h('span', { class: 'bt-me' }, state.name),
      h('span', { class: 'bt-turn' }, ''),
      h('span', { class: 'bt-opp' }, opp.name),
    );
    this.actionBar = h('div', { class: 'action-bar hidden' });
    this.ui.append(this.topBar, this.actionBar, h('button', { class: 'ghost forfeit', onclick: () => this.forfeit() }, 'Desistir'));
    if (opp.online) {
      g.net.on('action', (m) => this.remoteAction(m.action));
      g.net.on('opp_left', () => this.endBattle(this.mySide, true));
    }
    this.refreshBars();
    this.nextTurn();
  }

  isMyTurn() { return this.b && this.b.winner === null && this.b.turn === this.mySide; }

  nextTurn() {
    if (!this.active) return;
    const mine = this.isMyTurn();
    this.topBar.querySelector('.bt-turn').textContent = mine ? 'SUA VEZ' : 'Vez do oponente';
    this.topBar.classList.toggle('mine', mine);
    this.selected = null;
    this.pendingKind = null;
    this.renderActions();
    if (mine) {
      hint('Escolha uma carta sua');
      sfx.notify();
    } else {
      hint('');
      if (!this.opp.online) {
        setTimeout(() => {
          if (!this.active) return;
          const a = botChoose(this.b, 1 - this.mySide, this.opp.skill);
          if (a) this.perform(a);
        }, 900 + Math.random() * 700);
      }
    }
  }

  // ---------------- seleção ----------------
  onHover(o, on) {
    const mine = o.unit.side === this.mySide;
    const valid = mine ? canAct(o.unit) && !this.pendingKind : this.pendingKind && o.unit.alive;
    if (!valid) return;
    o.c3.hover = on ? 1.2 : 0;
    if (o !== this.selected) gsap.to(o.group.position, { y: o.base.y + (on ? 0.012 : 0), duration: 0.25, ease: 'power2.out' });
    this.game.interaction.hovered && (this.game.interaction.hovered.cursor = mine ? 'hover' : 'target');
  }

  onClickUnit(o) {
    if (!this.isMyTurn() || this.busy) return;
    const u = o.unit;
    if (u.side === this.mySide) {
      if (!canAct(u)) { sfx.error(); return; }
      if (this.selected && this.selected !== o) gsap.to(this.selected.group.position, { y: this.selected.base.y, z: this.selected.base.z, duration: 0.3 });
      this.selected = o;
      this.pendingKind = null;
      gsap.to(o.group.position, { y: o.base.y + 0.03, z: o.base.z + 0.02, duration: 0.35, ease: 'back.out(2)' });
      this.renderActions();
      hint('Escolha a ação');
    } else if (this.pendingKind && u.alive) {
      this.perform({ actor: this.selected.unit.uid, kind: this.pendingKind, target: u.uid });
    }
  }

  renderActions() {
    const bar = this.actionBar;
    if (!bar) return;
    bar.innerHTML = '';
    if (!this.isMyTurn() || !this.selected) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    const u = this.selected.unit;
    const el = ELEMENTS[u.el];
    bar.append(
      h('div', { class: 'ab-info' }, h('b', {}, u.name), h('small', {}, `ATK ${u.atk} · VEL ${u.spd}`)),
      h('button', { class: 'ab-btn' + (this.pendingKind === 'attack' ? ' on' : ''), onclick: () => this.choose('attack') }, icon3d('swords', 20, 'i3d inl'), 'Atacar'),
      h('button', { class: 'ab-btn special' + (this.pendingKind === 'special' ? ' on' : ''), disabled: u.cd > 0, onclick: () => this.choose('special'), title: el.abilityDesc },
        icon3d('star', 20, 'i3d inl'), el.abilityName, u.cd > 0 ? h('small', {}, ` (${u.cd})`) : h('small', {}, ' ' + el.abilityDesc)),
    );
    gsap.fromTo(bar, { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'power3.out' });
  }

  choose(kind) {
    if (!this.selected) return;
    sfx.click();
    const u = this.selected.unit;
    const ab = ELEMENTS[u.el].ability;
    if (kind === 'special' && !NEEDS_TARGET.has(ab)) {
      this.perform({ actor: u.uid, kind, target: null });
      return;
    }
    this.pendingKind = kind;
    this.renderActions();
    hint('Escolha o alvo');
  }

  // ---------------- execução ----------------
  async perform(a, remote = false) {
    const side = this.b.turn;
    if (!validate(this.b, side, a)) return;
    if (!remote && this.opp.online && side === this.mySide) this.game.net.send({ t: 'action', action: a });
    this.busy = true;
    this.actionBar?.classList.add('hidden');
    hint('');
    const unit = unitBy(this.b, a.actor);
    const events = act(this.b, a);
    for (const o of this.objs.values()) o.c3.hover = 0;
    for (const ev of events) {
      if (ev.t === 'action') {
        await this.fx.play(ev, unit);
      } else if (ev.t === 'burn') {
        const o = this.obj(ev.uid);
        this.game.particles.emit({ position: o.worldPos(), count: 30, colors: ['#ff6a00', '#ffd000'], speed: 0.2, dir: new THREE.Vector3(0, 0.5, 0), spread: 0.4, gravity: 0.3, life: 0.7, size: 0.008 });
        sfx.hit(0.6);
        o.hitFlash();
        this.onHit({ uid: ev.uid, dmg: ev.dmg, ko: ev.ko, crit: false, elem: 1 });
        await wait(450);
      } else if (ev.t === 'extra') {
        this.floatText(a.actor, 'Turno extra!', 'status');
      } else if (ev.t === 'skip') {
        toast(ev.side === this.mySide ? 'Seu time está congelado!' : 'Oponente congelado!', { icon: 'snow', color: '#5d8fb5' });
      } else if (ev.t === 'win') {
        this.refreshBars();
        await wait(500);
        this.endBattle(ev.side);
        return;
      }
    }
    // devolve selecionado
    if (this.selected) gsap.to(this.selected.group.position, { y: this.selected.base.y, z: this.selected.base.z, duration: 0.3 });
    this.refreshBars();
    this.busy = false;
    this.nextTurn();
  }

  remoteAction(a) {
    if (!this.active || this.b.turn === this.mySide) return;
    this.perform(a, true);
  }

  onHit(hit) {
    const o = this.obj(hit.uid);
    const txt = (hit.crit ? 'CRÍTICO! ' : '') + '-' + hit.dmg;
    this.floatText(hit.uid, txt, hit.crit ? 'crit' : 'dmg');
    if (hit.elem > 1) this.floatText(hit.uid, 'SUPER EFETIVO!', 'eff', 300);
    if (hit.elem < 1) this.floatText(hit.uid, 'pouco efetivo', 'weak', 300);
    if (hit.absorbed) this.floatText(hit.uid, `escudo -${hit.absorbed}`, 'status', 150);
    this.refreshBars();
    if (hit.ko) {
      sfx.boom();
      this.game.particles.emit({ position: o.worldPos(), count: 80, colors: ['#ffffff', '#888888', RARITIES[o.unit.rarity].color], speed: 0.5, gravity: -0.8, life: 1, size: 0.008, shape: 2 });
      gsap.to(o.group.rotation, { x: -Math.PI / 2, z: (Math.random() - 0.5) * 0.6, duration: 0.7, delay: 0.2, ease: 'bounce.out' });
      gsap.to(o.group.position, { y: DESK_Y + 0.003, duration: 0.7, delay: 0.2, ease: 'bounce.out' });
      gsap.to(o.c3.uniforms.light, { value: 0.35, duration: 0.8, delay: 0.2 });
      o.label.classList.add('ko');
    }
  }

  floatText(uid, text, cls = 'dmg', delay = 0) {
    const o = this.obj(uid);
    if (!o) return;
    setTimeout(() => {
      const p = o.worldPos().add(new THREE.Vector3(0, 0.06, 0)).project(this.game.camera);
      const el = h('div', { class: 'float-text ' + cls, style: { left: (p.x * 0.5 + 0.5) * innerWidth + 'px', top: (-p.y * 0.5 + 0.5) * innerHeight + 'px' } }, text);
      this.ui.append(el);
      gsap.fromTo(el, { y: 0, opacity: 0, scale: 0.6 }, { y: -50, opacity: 1, scale: cls === 'crit' ? 1.4 : 1, duration: 0.5, ease: 'back.out(2)' });
      gsap.to(el, { opacity: 0, y: -80, duration: 0.5, delay: 1, ease: 'power2.in', onComplete: () => el.remove() });
    }, delay);
  }

  refreshBars() {
    for (const o of this.objs.values()) {
      const u = o.unit;
      o.label.querySelector('.hp').style.width = `${(u.hp / u.maxHp) * 100}%`;
      o.label.querySelector('.sh').style.width = `${Math.min(100, (u.shield / u.maxHp) * 100)}%`;
      o.label.querySelector('.ut-hp').textContent = `${u.hp}/${u.maxHp}`;
      const st = o.label.querySelector('.ut-st');
      const want = [u.burn && 'flame', u.frozen && 'snow', u.weak && 'moon', u.shield && 'shield', u.side === this.mySide && u.cd === 0 && u.alive && 'star'].filter(Boolean);
      if (st.dataset.k !== want.join()) { st.dataset.k = want.join(); st.replaceChildren(...want.map((n) => icon3d(n, 14, 'i3d st'))); }
    }
  }

  update() {
    if (!this.active) return;
    const cam = this.game.camera;
    for (const o of this.objs.values()) {
      const p = o.worldPos().add(new THREE.Vector3(0, -0.085, 0.02)).project(cam);
      o.label.style.transform = `translate(${(p.x * 0.5 + 0.5) * innerWidth}px, ${(-p.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, 0)`;
    }
  }

  forfeit() {
    if (!this.active) return;
    if (this.opp.online) this.game.net.send({ t: 'leave' });
    this.endBattle(1 - this.mySide);
  }

  // ---------------- fim ----------------
  async endBattle(winner, oppLeft = false) {
    if (!this.active) return;
    this.active = false;
    const g = this.game;
    const won = winner === this.mySide;
    const ranked = this.mode === 'ranked';
    let delta = 0;
    if (ranked) {
      const exp = 1 / (1 + Math.pow(10, (this.opp.mmr - state.mmr) / 400));
      delta = Math.round(32 * ((won ? 1 : 0) - exp));
      state.mmr = Math.max(0, state.mmr + delta);
    }
    const coins = won ? (ranked ? 180 : 120) : 40;
    if (won) state.stats.wins++;
    else state.stats.losses++;
    addCoins(coins, 'duel');
    save();
    this.actionBar?.remove();
    hint('');
    if (won) {
      sfx.fanfare(523);
      flash('#ffd23d', 0.4, 0.8);
      hypeText('VITÓRIA!', { color: '#ffd23d', level: 4, sub: oppLeft ? 'o oponente saiu' : '', dur: 1.6 });
      for (const o of this.objs.values()) if (o.unit.side === this.mySide) g.particles.emit({ position: o.worldPos(), count: 40, colors: ['#ffd23d', '#ffffff', '#ff7ad0'], speed: 0.5, gravity: -0.6, life: 1.5, size: 0.008, shape: 2 });
    } else {
      sfx.error();
      hypeText('DERROTA', { color: '#ff5c6a', level: 3, dur: 1.4 });
    }
    await wait(1800);
    const r = rankOf(state.mmr);
    const panel = h('div', { class: 'result-panel' },
      h('h2', {}, won ? 'Vitória!' : 'Derrota'),
      h('p', {}, `+${fmt(coins)} moedas`),
      ranked && h('p', { class: delta >= 0 ? 'good' : 'bad' }, `${delta >= 0 ? '+' : ''}${delta} MMR · ${r.name} (${state.mmr})`),
      h('button', { class: 'big-btn', onclick: () => close() }, 'Voltar ao quarto'),
    );
    $('#overlay-layer').append(panel);
    gsap.fromTo(panel, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
    const close = async () => {
      gsap.to(panel, { opacity: 0, y: 20, duration: 0.3, onComplete: () => panel.remove() });
      await this.cleanup();
    };
    checkAchievements();
  }

  async cleanup() {
    const g = this.game;
    const ap = g.album.worldPos();
    let i = 0;
    for (const o of this.objs.values()) {
      g.interaction.remove(o.item);
      gsap.to(o.label, { opacity: 0, duration: 0.3, onComplete: () => o.label.remove() });
      const d = i++ * 0.05;
      gsap.to(o.group.position, { x: o.unit.side === this.mySide ? ap.x : o.base.x, y: o.unit.side === this.mySide ? ap.y : DESK_Y + 0.8, z: o.unit.side === this.mySide ? ap.z : -1.3, duration: 0.7, delay: d, ease: 'power2.in' });
      gsap.to(o.group.scale, { x: 0.15, y: 0.15, z: 0.15, duration: 0.7, delay: d, ease: 'power2.in', onComplete: () => o.c3.dispose() });
    }
    this.objs.clear();
    this.ui.querySelector('.forfeit')?.remove();
    this.topBar?.remove();
    await wait(800);
    this.ui.classList.add('hidden');
    gsap.to(g.phone.deskPos, { x: 0.47, z: -0.4, duration: 0.8, ease: 'power2.inOut' });
    gsap.to(g.album.group.position, { x: -0.46, z: -0.42, duration: 0.8, ease: 'power2.inOut' });
    g.rig.setInfluence(1, 1);
    await g.rig.goTo('desk', 1.3);
    g.setMode('idle');
  }
}
