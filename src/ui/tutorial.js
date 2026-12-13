// Tutorial curto, só no começo (ou quando o jogador pede para rever).
import * as THREE from 'three';
import gsap from 'gsap';
import { h, $ } from './dom.js';
import { state, save, addCoins } from '../core/state.js';
import { bus } from '../core/events.js';
import { sfx } from '../core/audio.js';

export class Tutorial {
  constructor(game) {
    this.game = game;
    this.el = $('#tutorial');
    this.marker = h('div', { class: 'tut-marker hidden' });
    document.body.append(this.marker);
    this.step = -1;
    this.target = null;
    this.steps = [
      { text: 'Mova o mouse para olhar ao redor', wait: (done) => { let d = 0, lx = null; const f = (e) => { if (lx !== null) d += Math.abs(e.clientX - lx); lx = e.clientX; if (d > 500) { removeEventListener('pointermove', f); done(); } }; addEventListener('pointermove', f); setTimeout(() => { removeEventListener('pointermove', f); done(); }, 6000); } },
      { text: 'Pegue o celular', target: () => game.phone.group, wait: (done) => this.once('mode', (m) => m === 'phone', done) },
      { text: 'Na Loja tem um pacote grátis', wait: (done) => this.once('pack-bought', () => true, done) },
      { text: '', wait: (done) => this.once('pack-opened', () => true, done) },
      { text: 'Aperte Q para ver sua estante', wait: (done) => this.once('turned', () => true, done) },
      { text: 'Aperte Q de novo para voltar', wait: (done) => this.once('turned', () => true, done) },
      { text: 'Pronto! Colecione, exponha e duele ✦', wait: (done) => setTimeout(done, 3500) },
    ];
  }

  once(evt, test, done) {
    const off = bus.on(evt, (p) => {
      if (test(p)) {
        off();
        done();
      }
    });
  }

  start(force = false) {
    if (state.tutorialDone && !force) return;
    this.el.classList.remove('hidden');
    this.step = -1;
    this.next();
  }

  next() {
    this.step++;
    const s = this.steps[this.step];
    if (!s) return this.finish();
    this.target = s.target ? s.target() : null;
    this.render(s);
    s.wait(() => {
      if (this.step >= 0) {
        sfx.notify();
        this.next();
      }
    });
  }

  render(s) {
    this.el.innerHTML = '';
    if (!s.text) {
      gsap.to(this.el, { opacity: 0, duration: 0.3 });
      this.marker.classList.add('hidden');
      return;
    }
    const card = h('div', { class: 'tut-card' },
      h('div', { class: 'tut-dots' }, this.steps.filter((x) => x.text).map((x, i) => h('i', { class: this.steps.indexOf(x) <= this.step ? 'on' : '' }))),
      h('b', {}, s.text),
      h('button', { class: 'link', onclick: () => this.finish() }, 'pular'),
    );
    this.el.append(card);
    gsap.to(this.el, { opacity: 1, duration: 0.3 });
    gsap.fromTo(card, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' });
    this.marker.classList.toggle('hidden', !this.target);
  }

  finish() {
    const first = !state.tutorialDone;
    this.step = -99;
    state.tutorialDone = true;
    save();
    this.marker.classList.add('hidden');
    gsap.to(this.el, { opacity: 0, duration: 0.4, onComplete: () => this.el.classList.add('hidden') });
    if (first) setTimeout(() => addCoins(400, 'tutorial'), 600);
  }

  update() {
    if (!this.target || this.marker.classList.contains('hidden')) return;
    if (this.game.mode !== 'idle') {
      this.marker.style.opacity = 0;
      return;
    }
    const p = new THREE.Vector3();
    this.target.getWorldPosition(p);
    p.y += 0.03;
    p.project(this.game.camera);
    this.marker.style.opacity = 1;
    this.marker.style.transform = `translate(${(p.x * 0.5 + 0.5) * innerWidth}px, ${(-p.y * 0.5 + 0.5) * innerHeight}px)`;
  }
}
