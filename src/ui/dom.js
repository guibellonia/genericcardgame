// Helpers de DOM: criação de elementos, toasts, modais e contadores.
import gsap from 'gsap';
import { sfx } from '../core/audio.js';
import { icon3d } from './icons3d.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const fmt = (n) => Math.round(n).toLocaleString('pt-BR');

export function toast(text, { sub = '', color = '#a8802c', icon = 'star', dur = 3200 } = {}) {
  const box = $('#toasts');
  const t = h('div', { class: 'toast', style: { '--c': color } }, h('span', { class: 'toast-ico' }, icon3d(icon, 30)), h('div', {}, h('b', {}, text), sub && h('small', {}, sub)));
  box.append(t);
  gsap.fromTo(t, { x: 60, opacity: 0, scale: 0.9 }, { x: 0, opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.6)' });
  gsap.to(t, { x: 40, opacity: 0, duration: 0.45, ease: 'power2.in', delay: dur / 1000, onComplete: () => t.remove() });
}

let modalCount = 0;
export function openModal(content, { cls = '', onClose = null, closable = true } = {}) {
  const layer = $('#overlay-layer');
  const back = h('div', { class: 'modal-back' });
  const card = h('div', { class: 'modal ' + cls }, content);
  const wrap = h('div', { class: 'modal-wrap' }, back, card);
  layer.append(wrap);
  modalCount++;
  document.body.classList.add('modal-open');
  gsap.fromTo(back, { opacity: 0 }, { opacity: 1, duration: 0.4, ease: 'power2.out' });
  gsap.fromTo(card, { opacity: 0, y: 30, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'power3.out' });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    sfx.close();
    modalCount--;
    if (!modalCount) document.body.classList.remove('modal-open');
    window.removeEventListener('keydown', onKey);
    gsap.to(back, { opacity: 0, duration: 0.35, ease: 'power2.in' });
    gsap.to(card, { opacity: 0, y: 20, scale: 0.97, duration: 0.35, ease: 'power2.in', onComplete: () => wrap.remove() });
    onClose?.();
  };
  const onKey = (e) => e.key === 'Escape' && closable && close();
  window.addEventListener('keydown', onKey);
  if (closable) back.addEventListener('click', close);
  sfx.open();
  return close;
}

export function countTo(el, from, to, dur = 0.8) {
  const o = { v: from };
  gsap.to(o, { v: to, duration: dur, ease: 'power2.out', onUpdate: () => (el.textContent = fmt(o.v)) });
}

export function hint(text, dur = 0) {
  const el = $('#hint');
  if (!text) {
    gsap.to(el, { opacity: 0, y: 8, duration: 0.4, ease: 'power2.in' });
    return;
  }
  el.textContent = text;
  gsap.to(el, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' });
  if (dur) gsap.to(el, { opacity: 0, y: 8, duration: 0.4, delay: dur, ease: 'power2.in' });
}
