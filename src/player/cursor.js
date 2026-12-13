// Cursor customizado com estados (padrão, hover, arrastar, rasgar).
import { sfx } from '../core/audio.js';

const el = document.getElementById('cursor');
const label = el.querySelector('.c-label');
let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y;
let mode = 'default';
let domHover = false;
let worldMode = 'default';
let lastHoverEl = null;

window.addEventListener('pointermove', (e) => {
  x = e.clientX;
  y = e.clientY;
});
window.addEventListener('pointerdown', () => el.classList.add('down'));
window.addEventListener('pointerup', () => el.classList.remove('down'));
document.addEventListener('mouseleave', () => el.classList.add('out'));
document.addEventListener('mouseenter', () => el.classList.remove('out'));

const CLICKABLE = 'button, a, .clickable, input, select, [data-click], .album-card, .app-icon';
document.addEventListener('pointerover', (e) => {
  const t = e.target.closest?.(CLICKABLE);
  domHover = !!t && !t.disabled;
  if (t && t !== lastHoverEl && !t.disabled) sfx.hover();
  lastHoverEl = t;
  apply();
});

function apply() {
  const m = domHover ? 'hover' : worldMode;
  if (m === mode) return;
  el.classList.remove('m-' + mode);
  mode = m;
  el.classList.add('m-' + mode);
}

export const cursor = {
  set(m, text = '') {
    worldMode = m || 'default';
    label.textContent = text;
    el.classList.toggle('has-label', !!text);
    apply();
  },
  get pos() {
    return { x, y };
  },
  update(dt) {
    const k = 1 - Math.exp(-dt * 22);
    rx += (x - rx) * k;
    ry += (y - ry) * k;
    el.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    el.querySelector('.c-dot').style.transform = `translate3d(${x - rx}px, ${y - ry}px, 0)`;
  },
};
