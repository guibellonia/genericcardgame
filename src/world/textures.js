// Texturas procedurais (canvas) para paredes, pisos, madeira e tapetes.
import * as THREE from 'three';
import { mix, shade } from '../cards/art.js';
import { mulberry32 } from '../core/rng.js';

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function grain(ctx, w, h, amount, r, alpha = 0.06) {
  for (let i = 0; i < amount; i++) {
    ctx.fillStyle = r() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha * 0.7})`;
    ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

export function woodTexture(c1, c2, { planks = 0, size = 1024, repeat = [1, 1] } = {}) {
  const [c, ctx] = canvas(size);
  const r = mulberry32(planks * 31 + size);
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, size, size);
  const rows = planks || 1;
  const ph = size / rows;
  for (let p = 0; p < rows; p++) {
    const base = mix(c1, c2, r() * 0.6);
    ctx.fillStyle = base;
    ctx.fillRect(0, p * ph, size, ph);
    for (let i = 0; i < 70; i++) {
      const y = p * ph + r() * ph;
      ctx.strokeStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,230,200'},${0.04 + r() * 0.08})`;
      ctx.lineWidth = 0.6 + r() * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= size; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * (2 + r() * 4));
      ctx.stroke();
    }
    if (planks) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, p * ph, size, 2);
      const off = r() * size;
      ctx.fillRect(off, p * ph, 2, ph);
    }
  }
  grain(ctx, size, size, 4000, r, 0.04);
  return toTex(c, repeat);
}

function noiseFill(ctx, w, h, c1, c2, r, n = 6000) {
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = mix(c1, c2, r()) + '44';
    ctx.fillRect(r() * w, r() * h, 2, 2);
  }
}

export function wallTexture({ pattern, c1, c2 }) {
  const size = 1024;
  const [c, ctx] = canvas(size);
  const r = mulberry32(pattern.length * 977);
  let repeat = [4, 2];
  switch (pattern) {
    case 'stripes': {
      noiseFill(ctx, size, size, c1, c2, r);
      for (let x = 0; x < size; x += 64) {
        ctx.fillStyle = c2;
        ctx.fillRect(x, 0, 26, size);
        ctx.fillStyle = shade(c2, -0.05);
        ctx.fillRect(x + 30, 0, 3, size);
      }
      break;
    }
    case 'panels': {
      ctx.fillStyle = c1;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 256)
        for (let x = 0; x < size; x += 256) {
          const g = ctx.createLinearGradient(x, y, x + 256, y + 256);
          g.addColorStop(0, shade(c1, 0.06));
          g.addColorStop(1, c2);
          ctx.fillStyle = g;
          ctx.fillRect(x + 6, y + 6, 244, 244);
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.fillRect(x, y, 256, 4);
          ctx.fillRect(x, y, 4, 256);
        }
      repeat = [3, 2];
      break;
    }
    case 'stars': {
      const g = ctx.createLinearGradient(0, 0, 0, size);
      g.addColorStop(0, c1);
      g.addColorStop(1, c2);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 500; i++) {
        const a = r();
        ctx.fillStyle = `rgba(255,${220 + r() * 35},255,${0.2 + a * 0.6})`;
        const s = a > 0.96 ? 4 : 1.6;
        ctx.fillRect(r() * size, r() * size, s, s);
      }
      repeat = [3, 2];
      break;
    }
    case 'logs': {
      const lh = 128;
      for (let y = 0; y < size; y += lh) {
        const g = ctx.createLinearGradient(0, y, 0, y + lh);
        g.addColorStop(0, shade(c2, -0.4));
        g.addColorStop(0.2, c1);
        g.addColorStop(0.6, shade(c1, 0.08));
        g.addColorStop(1, shade(c2, -0.5));
        ctx.fillStyle = g;
        ctx.fillRect(0, y, size, lh);
        for (let i = 0; i < 20; i++) {
          ctx.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`;
          ctx.beginPath();
          const yy = y + 15 + r() * (lh - 30);
          ctx.moveTo(0, yy);
          ctx.lineTo(size, yy + (r() - 0.5) * 8);
          ctx.stroke();
        }
      }
      repeat = [3, 2.5];
      break;
    }
    case 'planks': {
      const pw = 128;
      for (let x = 0; x < size; x += pw) {
        ctx.fillStyle = mix(c1, c2, r());
        ctx.fillRect(x, 0, pw, size);
        for (let i = 0; i < 25; i++) {
          ctx.strokeStyle = `rgba(0,0,0,${0.04 + r() * 0.07})`;
          ctx.beginPath();
          const xx = x + r() * pw;
          ctx.moveTo(xx, 0);
          ctx.lineTo(xx + (r() - 0.5) * 10, size);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x, 0, 3, size);
      }
      repeat = [4, 2];
      break;
    }
    case 'shoji': {
      ctx.fillStyle = c1;
      ctx.fillRect(0, 0, size, size);
      grain(ctx, size, size, 3000, r, 0.03);
      ctx.fillStyle = c2;
      const cell = 128;
      for (let x = 0; x <= size; x += cell) ctx.fillRect(x - 5, 0, 10, size);
      for (let y = 0; y <= size; y += cell * 1.5) ctx.fillRect(0, y - 5, size, 10);
      ctx.fillRect(0, size - 140, size, 140);
      repeat = [3, 1.6];
      break;
    }
    case 'brick': {
      ctx.fillStyle = shade(c2, -0.3);
      ctx.fillRect(0, 0, size, size);
      const bw = 128, bh = 56;
      for (let y = 0, row = 0; y < size; y += bh, row++)
        for (let x = row % 2 ? -bw / 2 : 0; x < size; x += bw) {
          ctx.fillStyle = mix(c1, c2, r());
          ctx.fillRect(x + 4, y + 4, bw - 8, bh - 8);
        }
      grain(ctx, size, size, 5000, r, 0.05);
      repeat = [4, 3];
      break;
    }
    case 'marble': {
      ctx.fillStyle = c1;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 26; i++) {
        ctx.strokeStyle = `${c2}${['33', '55', '22'][i % 3]}`;
        ctx.lineWidth = 1 + r() * 4;
        ctx.beginPath();
        let x = r() * size, y = 0;
        ctx.moveTo(x, y);
        while (y < size) {
          x += (r() - 0.5) * 60;
          y += 20 + r() * 40;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(201,151,31,0.9)';
      ctx.fillRect(0, size - 24, size, 10);
      repeat = [3, 2];
      break;
    }
    case 'plain':
    default:
      noiseFill(ctx, size, size, c1, c2, r, 12000);
      repeat = [3, 2];
  }
  return toTex(c, repeat);
}

export function floorTexture({ type, c1, c2 }) {
  const size = 1024;
  const r = mulberry32(type.length * 131);
  if (type === 'wood') return woodTexture(c1, c2, { planks: 8, repeat: [3, 3] });
  const [c, ctx] = canvas(size);
  let repeat = [4, 4];
  switch (type) {
    case 'carpet':
      noiseFill(ctx, size, size, c1, c2, r, 60000);
      break;
    case 'tiles':
      ctx.fillStyle = c2;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 256)
        for (let x = 0; x < size; x += 256) {
          ctx.fillStyle = mix(c1, c2, r() * 0.3);
          ctx.fillRect(x + 3, y + 3, 250, 250);
        }
      break;
    case 'metal':
      ctx.fillStyle = c1;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 64)
        for (let x = (y / 64) % 2 ? 32 : 0; x < size; x += 64) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = shade(c1, 0.12);
          ctx.fillRect(-14, -4, 28, 8);
          ctx.restore();
        }
      grain(ctx, size, size, 6000, r, 0.05);
      break;
    case 'tatami':
      for (let y = 0; y < size; y += 512)
        for (let x = 0; x < size; x += 256) {
          ctx.fillStyle = mix(c1, c2, r() * 0.4);
          ctx.fillRect(x, y, 256, 512);
          for (let k = y; k < y + 512; k += 6) {
            ctx.fillStyle = 'rgba(0,0,0,0.06)';
            ctx.fillRect(x, k, 256, 2);
          }
          ctx.fillStyle = '#2a3a2a';
          ctx.fillRect(x, y, 6, 512);
          ctx.fillRect(x + 250, y, 6, 512);
        }
      repeat = [3, 3];
      break;
    case 'marble':
      return wallTexture({ pattern: 'marble', c1, c2 });
    default:
      noiseFill(ctx, size, size, c1, c2, r);
  }
  return toTex(c, repeat);
}

export function rugTexture([a, b]) {
  const size = 512;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 9; i++) {
    ctx.strokeStyle = i % 2 ? b : shade(a, -0.15);
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.ellipse(size / 2, size / 2, size * 0.47 - i * 26, size * 0.47 - i * 26, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  grain(ctx, size, size, 20000, mulberry32(7), 0.08);
  return toTex(c, [1, 1]);
}

export function posterTexture(theme, idx) {
  const [c, ctx] = canvas(256, 360);
  const r = mulberry32(idx * 99 + theme.id.length);
  const g = ctx.createLinearGradient(0, 0, 256, 360);
  g.addColorStop(0, theme.accent);
  g.addColorStop(1, shade(theme.rug[0], -0.4));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 360);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(128, 150, 60 + r() * 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade(theme.accent, -0.5);
  ctx.font = '700 34px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(['POWER', 'HERO', 'ZAP!', 'COSMOS', 'HYPE'][idx % 5], 128, 300);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 340);
  return toTex(c, [1, 1]);
}
