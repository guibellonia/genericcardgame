// Inspeção de perto de uma carta 3D: textura em alta resolução, zoom com a roda
// e girar arrastando (dá para virar e ver o verso). Duplo clique volta ao centro.
import * as THREE from 'three';
import gsap from 'gsap';
import { cardCanvasHiRes } from './cardFace.js';

export const INSPECT = { near: -0.1, far: -0.26, base: -0.2 };

// Troca a textura da frente por uma 2x; devolve a função que restaura a original.
export function useHiRes(c3) {
  const u = c3.uniforms.map;
  const old = u.value;
  let tex;
  try {
    tex = new THREE.CanvasTexture(cardCanvasHiRes(c3.card, c3.variant));
  } catch {
    return () => {};
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  u.value = tex;
  return () => {
    if (u.value === tex) u.value = old;
    tex.dispose();
  };
}

// Liga os controles na carta (que já deve estar presa na "mão" da câmera).
// Devolve a função que desliga tudo.
export function inspectControls(game, c3, { x = -0.045, y = 0, z = INSPECT.base } = {}) {
  const grp = c3.group;
  const rot = { x: 0, y: 0 };
  const pos = { x, y, z };
  let drag = null;
  const apply = (d = 0.25) => {
    gsap.to(grp.rotation, { x: rot.x, y: rot.y, z: 0, duration: d, ease: 'power2.out', overwrite: 'auto' });
  };
  const zoomTo = (nz) => {
    pos.z = Math.min(INSPECT.near, Math.max(INSPECT.far, nz));
    // aproximando, a carta vai para o centro da tela
    const t = (pos.z - z) / (INSPECT.near - z);
    const cx = x * (1 - Math.max(0, t));
    gsap.to(grp.position, { x: cx, y, z: pos.z, duration: 0.35, ease: 'power2.out', overwrite: 'auto' });
  };
  const prevHandlers = game.interaction.dragHandlers;
  game.interaction.dragHandlers = {
    down: (e) => (drag = { x: e.clientX, y: e.clientY, rx: rot.x, ry: rot.y }),
    move: (e) => {
      if (!drag) {
        const mx = e.clientX / innerWidth - 0.5, my = e.clientY / innerHeight - 0.5;
        gsap.to(grp.rotation, { x: rot.x + my * 0.3, y: rot.y + mx * 0.45, duration: 0.6, ease: 'power2.out', overwrite: 'auto' });
        return;
      }
      rot.y = drag.ry + (e.clientX - drag.x) / 140;
      rot.x = Math.max(-1.1, Math.min(1.1, drag.rx + (e.clientY - drag.y) / 200));
      apply();
    },
    up: () => {
      drag = null;
      // solta perto de frente ou verso: assenta
      const k = Math.round(rot.y / Math.PI);
      if (Math.abs(rot.y - k * Math.PI) < 0.35) { rot.y = k * Math.PI; apply(0.5); }
    },
  };
  const onWheel = (e) => {
    e.preventDefault();
    zoomTo(pos.z + (e.deltaY > 0 ? -1 : 1) * 0.018 * Math.min(3, Math.abs(e.deltaY) / 60 || 1));
  };
  const onDbl = () => { rot.x = 0; rot.y = Math.round(rot.y / (Math.PI * 2)) * Math.PI * 2; apply(0.5); zoomTo(z); };
  const onKey = (e) => {
    if (e.key === '+' || e.key === '=') zoomTo(pos.z + 0.02);
    if (e.key === '-') zoomTo(pos.z - 0.02);
  };
  addEventListener('wheel', onWheel, { passive: false });
  addEventListener('dblclick', onDbl);
  addEventListener('keydown', onKey);
  return () => {
    removeEventListener('wheel', onWheel);
    removeEventListener('dblclick', onDbl);
    removeEventListener('keydown', onKey);
    game.interaction.dragHandlers = prevHandlers;
  };
}
