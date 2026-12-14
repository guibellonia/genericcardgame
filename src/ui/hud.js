// HUD: moedas, rank, som, botão de virar, conquistas.
import gsap from 'gsap';
import { $, countTo, toast, fmt } from './dom.js';
import { state, save, rankOf } from '../core/state.js';
import { bus } from '../core/events.js';
import { sfx, applyVolume } from '../core/audio.js';
import { THEME_BY_ID } from '../data/themes.js';

export class Hud {
  constructor(game) {
    this.game = game;
    this.el = $('#hud');
    this.coinEl = $('#coin-count');
    this.coinEl.textContent = fmt(state.coins);
    this.shown = state.coins;
    bus.on('coins', ({ delta }) => {
      countTo(this.coinEl, this.shown, state.coins, 0.9);
      this.shown = state.coins;
      const pill = this.coinEl.parentElement;
      gsap.fromTo(pill, { scale: delta > 0 ? 1.15 : 0.92 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.5)' });
      if (delta > 0) sfx.coin();
    });
    bus.on('achievement', (a) => {
      sfx.fanfare(659);
      toast(`Conquista: ${a.name}`, { sub: `${a.desc} · +${fmt(a.reward)}`, icon: 'trophy', color: '#a8802c', dur: 4200 });
    });
    bus.on('theme-unlocked', (id) => toast(`Tema desbloqueado: ${THEME_BY_ID[id].name}`, { sub: 'Troque no app Quarto do celular', icon: 'sofa', color: '#7a6798', dur: 4500 }));
    $('#btn-mute').addEventListener('click', () => {
      state.settings.muted = !state.settings.muted;
      $('#btn-mute').classList.toggle('off', state.settings.muted);
      applyVolume();
      save();
    });
    $('#btn-mute').classList.toggle('off', state.settings.muted);
    $('#btn-turn').addEventListener('click', () => game.turn());
    this.updateRank();
    bus.on('coins', () => this.updateRank());
  }
  updateRank() {
    const r = rankOf(state.mmr);
    const pill = $('#rank-pill');
    pill.textContent = `${r.name} · ${state.mmr}`;
    pill.style.setProperty('--c', r.color);
  }
  show() {
    this.el.classList.remove('hidden');
    gsap.fromTo(this.el, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power2.out' });
  }
}
