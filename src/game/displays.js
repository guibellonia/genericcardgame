// Exposição de cartas: 5 lugares na mesa + 15 na estante atrás do jogador. Clique para inspecionar.
import * as THREE from 'three';
import gsap from 'gsap';
import { Card3D } from '../cards/card3d.js';
import { BY_ID, parseKey } from '../data/catalog.js';
import { RARITIES, VARIANTS, rarityLabel, effectiveScore, cardValue } from '../data/rarities.js';
import { ELEMENTS } from '../data/elements.js';
import { battleStats } from '../data/catalog.js';
import { state, save, checkAchievements } from '../core/state.js';
import { sfx } from '../core/audio.js';
import { h, $, toast, fmt, hint } from '../ui/dom.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Displays {
  constructor(game) {
    this.game = game;
    this.objs = { desk: Array(5).fill(null), shelf: Array(15).fill(null) };
    this.rebuild();
  }

  slots(where) {
    return where === 'desk' ? this.game.room.deskSlots : this.game.room.shelfSlots;
  }

  rebuild() {
    for (const where of ['desk', 'shelf']) {
      state.display[where].forEach((key, i) => {
        if (!key) return;
        if (!state.collection[key]) {
          state.display[where][i] = null;
          return;
        }
        this.mount(where, i, key);
      });
    }
  }

  mount(where, i, key, c3 = null) {
    const { id, variant } = parseKey(key);
    const card = BY_ID.get(id);
    c3 = c3 || new Card3D(card, variant);
    c3.uniforms.light.value = where === 'desk' ? 0.92 : 0.96;
    const slot = this.slots(where)[i];
    slot.anchor.add(c3.group);
    c3.group.position.set(0, 0, 0);
    c3.group.rotation.set(0, 0, 0);
    c3.group.scale.setScalar(1);
    const obj = { c3, key, where, i };
    obj.item = this.game.interaction.add(c3.group, {
      label: 'ver',
      enabled: () => this.game.mode === 'idle',
      onHover: (on) => {
        c3.hover = on ? 1 : 0;
        gsap.to(c3.group.position, { y: on ? 0.012 : 0, z: on ? 0.006 : 0, duration: 0.35, ease: 'power2.out' });
      },
      onClick: () => this.inspect(obj),
    });
    this.objs[where][i] = obj;
    return obj;
  }

  unmount(where, i) {
    const o = this.objs[where][i];
    if (!o) return null;
    this.game.interaction.remove(o.item);
    this.objs[where][i] = null;
    return o;
  }

  // coloca uma carta exposta; fromC3 = carta 3D já existente (voa dela até o lugar)
  async place(key, where, fromC3 = null) {
    const g = this.game;
    // a mesma cópia não pode estar exposta duas vezes se não houver cópias suficientes
    const used = [...state.display.desk, ...state.display.shelf].filter((k) => k === key).length;
    if (used >= (state.collection[key] || 0)) {
      toast('Todas as cópias desta carta já estão expostas', { icon: 'cross', color: '#b03c35' });
      if (fromC3) this.flyToAlbum(fromC3);
      return;
    }
    const arr = state.display[where];
    let i = arr.findIndex((k) => !k);
    if (i < 0) {
      // substitui a menos rara
      let worst = 0, ws = Infinity;
      arr.forEach((k, idx) => {
        const { id, variant } = parseKey(k);
        const s = effectiveScore(BY_ID.get(id).rarity, variant);
        if (s < ws) { ws = s; worst = idx; }
      });
      i = worst;
      const old = this.unmount(where, i);
      if (old) {
        toast(`${BY_ID.get(parseKey(old.key).id).name} voltou ao álbum`, { icon: 'book', color: '#3d5a8a' });
        this.flyToAlbum(old.c3);
      }
    }
    arr[i] = key;
    save();
    const slot = this.slots(where)[i];
    const { id, variant } = parseKey(key);
    const c3 = fromC3 || new Card3D(BY_ID.get(id), variant);
    const wasMode = g.mode;
    if (where === 'shelf' && g.rig.facing !== 'shelf') {
      g.rig.goTo('shelf', 1.3);
      await wait(500);
    }
    g.scene.attach(c3.group);
    if (!fromC3) {
      // vem do álbum
      const ap = g.album.worldPos();
      c3.group.position.copy(ap);
      c3.group.scale.setScalar(0.3);
      c3.group.rotation.set(-Math.PI / 2, 0, 0);
    }
    const targetPos = new THREE.Vector3();
    const targetQuat = new THREE.Quaternion();
    const targetScale = new THREE.Vector3();
    slot.anchor.updateWorldMatrix(true, false);
    slot.anchor.matrixWorld.decompose(targetPos, targetQuat, targetScale);
    const start = c3.group.position.clone();
    const startQ = c3.group.quaternion.clone();
    const startS = c3.group.scale.x;
    const mid = start.clone().lerp(targetPos, 0.5).add(new THREE.Vector3(0, 0.25, 0));
    const o = { t: 0 };
    sfx.whoosh(0.18, 0.7);
    await gsap.to(o, {
      t: 1, duration: 1.15, ease: 'power2.inOut',
      onUpdate: () => {
        const t = o.t;
        // bezier quadrática
        const a = start.clone().lerp(mid, t), b = mid.clone().lerp(targetPos, t);
        c3.group.position.copy(a.lerp(b, t));
        c3.group.quaternion.copy(startQ).slerp(targetQuat, t);
        const spin = Math.sin(t * Math.PI) * 0.6;
        c3.group.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spin, 0)));
        c3.group.scale.setScalar(startS + (targetScale.x - startS) * t);
      },
    });
    sfx.click();
    const pos = targetPos.clone();
    g.particles.emit({ position: pos, count: 26, colors: [RARITIES[BY_ID.get(id).rarity].color, '#ffffff'], speed: 0.25, gravity: -0.3, life: 0.8, size: 0.006, shape: 1 });
    this.mount(where, i, key, c3);
    checkAchievements();
    if (where === 'shelf' && wasMode !== 'idle') {
      await wait(900);
      g.rig.goTo('desk', 1.3);
    }
  }

  flyToAlbum(c3) {
    const g = this.game;
    g.scene.attach(c3.group);
    const ap = g.album.worldPos();
    gsap.to(c3.group.position, { x: ap.x, y: ap.y + 0.02, z: ap.z, duration: 0.9, ease: 'power2.inOut' });
    gsap.to(c3.group.scale, { x: 0.2, y: 0.2, z: 0.2, duration: 0.9, ease: 'power2.in', onComplete: () => { c3.dispose(); g.album.pulse(); } });
    sfx.swoosh();
  }

  remove(where, i) {
    const o = this.unmount(where, i);
    state.display[where][i] = null;
    save();
    if (o) this.flyToAlbum(o.c3);
  }

  removeKeyEverywhere(key) {
    for (const where of ['desk', 'shelf']) state.display[where].forEach((k, i) => { if (k === key) this.remove(where, i); });
  }

  // ---------- inspeção ----------
  async inspect(o) {
    const g = this.game;
    if (g.mode !== 'idle') return;
    g.setMode('inspect');
    const c3 = o.c3;
    const hand = g.packs.hand;
    gsap.killTweensOf(c3.group.position);
    c3.hover = 0;
    hand.attach(c3.group);
    g.rig.setInfluence(0.15, 0.8);
    sfx.whoosh(0.15, 0.5);
    await gsap.to(c3.group.position, { x: -0.045, y: 0, z: -0.2, duration: 0.9, ease: 'power3.inOut' });
    gsap.to(c3.group.rotation, { x: 0, y: 0, z: 0, duration: 0.9, ease: 'power3.inOut' });
    gsap.to(c3.group.scale, { x: 1, y: 1, z: 1, duration: 0.9, ease: 'power3.inOut' });
    const { id, variant } = parseKey(o.key);
    const card = BY_ID.get(id);
    const st = battleStats(card, variant);
    const el = ELEMENTS[card.el];
    const R = RARITIES[card.rarity];
    const panel = h('div', { class: 'inspect-panel' },
      h('small', { style: { color: R.color === '#000000' ? '#fff' : R.color } }, rarityLabel(card.rarity, variant)),
      h('h2', {}, card.name),
      h('p', {}, card.desc),
      h('div', { class: 'ins-stats' }, h('span', {}, `ATK ${st.atk}`), h('span', {}, `HP ${st.hp}`), h('span', {}, `VEL ${st.spd}`)),
      h('p', { class: 'muted' }, `${el.name} · ${el.abilityName}: ${el.abilityDesc}`),
      h('p', { class: 'muted' }, `Valor estimado: ${fmt(cardValue(card.rarity, variant))}`),
      h('small', { class: 'muted' }, 'Arraste para girar a carta'),
      h('div', { class: 'row' },
        h('button', { class: 'ghost', onclick: () => done(true) }, 'Retirar'),
        h('button', { class: 'big-btn sm', onclick: () => done(false) }, 'Fechar'),
      ),
    );
    $('#overlay-layer').append(panel);
    gsap.fromTo(panel, { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' });
    // girar com arraste
    let drag = null;
    const rot = { x: 0, y: 0 };
    g.interaction.dragHandlers = {
      down: (e) => (drag = { x: e.clientX, y: e.clientY, rx: rot.x, ry: rot.y }),
      move: (e) => {
        if (!drag) {
          // leve inclinação seguindo o mouse
          const mx = (e.clientX / innerWidth - 0.5), my = (e.clientY / innerHeight - 0.5);
          gsap.to(c3.group.rotation, { x: rot.x + my * 0.35, y: rot.y + mx * 0.5, duration: 0.6, ease: 'power2.out', overwrite: 'auto' });
          return;
        }
        rot.y = drag.ry + (e.clientX - drag.x) / 150;
        rot.x = drag.rx + (e.clientY - drag.y) / 220;
        rot.x = Math.max(-0.8, Math.min(0.8, rot.x));
        gsap.to(c3.group.rotation, { x: rot.x, y: rot.y, duration: 0.25, ease: 'power2.out', overwrite: 'auto' });
      },
      up: () => (drag = null),
    };
    const onKey = (e) => e.key === 'Escape' && done(false);
    window.addEventListener('keydown', onKey);
    let closed = false;
    const done = async (removeIt) => {
      if (closed) return;
      closed = true;
      window.removeEventListener('keydown', onKey);
      g.interaction.dragHandlers = null;
      gsap.to(panel, { opacity: 0, x: 20, duration: 0.3, ease: 'power2.in', onComplete: () => panel.remove() });
      g.rig.setInfluence(1, 0.8);
      if (removeIt) {
        this.remove(o.where, o.i);
        await wait(300);
        g.setMode('idle');
        return;
      }
      const slot = this.slots(o.where)[o.i];
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      slot.anchor.updateWorldMatrix(true, false);
      slot.anchor.matrixWorld.decompose(p, q, s);
      g.scene.attach(c3.group);
      const sp = c3.group.position.clone(), sq = c3.group.quaternion.clone(), ss = c3.group.scale.x;
      const t = { v: 0 };
      await gsap.to(t, {
        v: 1, duration: 0.9, ease: 'power3.inOut',
        onUpdate: () => {
          c3.group.position.copy(sp).lerp(p, t.v);
          c3.group.quaternion.copy(sq).slerp(q, t.v);
          c3.group.scale.setScalar(ss + (s.x - ss) * t.v);
        },
      });
      slot.anchor.attach(c3.group);
      c3.group.position.set(0, 0, 0);
      c3.group.rotation.set(0, 0, 0);
      c3.group.scale.setScalar(1);
      g.setMode('idle');
    };
  }
}
