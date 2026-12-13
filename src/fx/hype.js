// Blocos de "hype": raios de luz, texto gigante, flash, letterbox.
import * as THREE from 'three';
import gsap from 'gsap';
import { h, $ } from '../ui/dom.js';

const raysFrag = /* glsl */ `
  uniform float time;
  uniform vec3 color;
  uniform float opacity;
  uniform float count;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv - 0.5;
    float a = atan(p.y, p.x);
    float r = length(p);
    float rays = pow(0.5 + 0.5 * sin(a * count + time * 0.8), 6.0) + pow(0.5 + 0.5 * sin(a * count * 0.5 - time * 0.5 + 1.0), 8.0) * 0.6;
    float fall = smoothstep(0.5, 0.05, r);
    float core = smoothstep(0.25, 0.0, r);
    vec3 c = color * (rays * fall + core * 0.8);
    gl_FragColor = vec4(c * opacity, 1.0);
  }
`;

export function createRays(color = '#ffd23d', count = 12) {
  const m = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, color: { value: new THREE.Color(color) }, opacity: { value: 0 }, count: { value: count } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: raysFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  mesh.renderOrder = -1;
  return mesh;
}

// Anel de choque (onda) em plano
export function createShockwave(color = '#ffffff') {
  const m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, progress: { value: 0 }, opacity: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 color; uniform float progress; uniform float opacity; varying vec2 vUv;
      void main(){ float r = length(vUv-0.5)*2.0; float w = 0.06 + progress*0.1; float ring = smoothstep(w,0.0,abs(r-progress));
      gl_FragColor = vec4(color*ring*opacity*(1.0-progress), 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
}

export function hypeText(title, { sub = '', color = '#ffd23d', level = 3, dur = 2.6 } = {}) {
  const layer = $('#hype-layer');
  const letters = [...title].map((ch) => h('span', { class: 'ht-l' }, ch === ' ' ? ' ' : ch));
  const el = h('div', { class: `hype-text lv${level}`, style: { '--c': color } }, h('div', { class: 'ht-title' }, letters), sub && h('div', { class: 'ht-sub' }, sub));
  layer.append(el);
  const tl = gsap.timeline({ onComplete: () => el.remove() });
  tl.fromTo(letters, { opacity: 0, scale: level >= 4 ? 3 : 2, y: -30, filter: 'blur(12px)' }, {
    opacity: 1, scale: 1, y: 0, filter: 'blur(0px)', duration: level >= 4 ? 0.7 : 0.5, ease: 'back.out(2.2)', stagger: level >= 4 ? 0.06 : 0.035,
  });
  if (sub) tl.fromTo(el.querySelector('.ht-sub'), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, '-=0.2');
  tl.to(el, { opacity: 0, y: -24, scale: 0.96, duration: 0.6, ease: 'power2.in' }, `+=${dur}`);
  return el;
}

export function flash(color = '#ffffff', peak = 0.9, dur = 0.9) {
  const el = h('div', { class: 'flash', style: { background: color } });
  $('#hype-layer').append(el);
  gsap.fromTo(el, { opacity: peak }, { opacity: 0, duration: dur, ease: 'power2.out', onComplete: () => el.remove() });
}

export function letterbox(on) {
  document.getElementById('letterbox').classList.toggle('on', on);
}

export function chip(text, color) {
  const el = h('div', { class: 'reveal-chip', style: { '--c': color } }, text);
  $('#hype-layer').append(el);
  gsap.fromTo(el, { opacity: 0, y: 20, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(2)' });
  return () => gsap.to(el, { opacity: 0, y: -10, duration: 0.3, ease: 'power2.in', onComplete: () => el.remove() });
}
