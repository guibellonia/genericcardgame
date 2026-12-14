// Arte procedural das cartas. Cada carta tem uma seed: pose, cores, composição e estilo únicos.
// Estilos: pixel, scribble (rabisco), comic, neon, paint, cosmic, ai (imagem gerada).
import { ELEMENTS } from '../data/elements.js';
import { RARITIES } from '../data/rarities.js';
import { rngFrom, range, pick, irange } from '../core/rng.js';

// ---------- imagens (arte por IA) ----------
const images = new Map();
export const hasArtImage = (p) => images.has(p);
export function loadArtImages(paths) {
  return Promise.all(
    paths.map(
      (p) =>
        new Promise((res) => {
          if (images.has(p)) return res();
          const img = new Image();
          img.onload = () => { images.set(p, img); res(); };
          img.onerror = () => res();
          img.src = (import.meta.env.BASE_URL || '/') + p;
        }),
    ),
  );
}

// ---------- utilitários de cor ----------
function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}
export const shade = (c, t) => (t > 0 ? mix(c, '#ffffff', t) : mix(c, '#000000', -t));
function hueShift(hex, deg) {
  let [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  h = (h + deg / 360 + 1) % 1;
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

// ---------- glifos dos elementos ----------
export function glyphPath(ctx, glyph, cx, cy, s) {
  ctx.beginPath();
  switch (glyph) {
    case 'fist': {
      const w = s * 0.9, h = s * 0.8;
      roundRectPath(ctx, cx - w / 2, cy - h / 2 + s * 0.12, w, h, s * 0.18, false);
      for (let i = 0; i < 4; i++) {
        const fx = cx - w / 2 + (i + 0.5) * (w / 4);
        ctx.moveTo(fx + s * 0.11, cy - h / 2 + s * 0.12);
        ctx.arc(fx, cy - h / 2 + s * 0.12, s * 0.11, 0, Math.PI * 2);
      }
      ctx.moveTo(cx - w / 2 + s * 0.05, cy + s * 0.05);
      ctx.ellipse(cx - w / 2 + s * 0.05, cy + s * 0.05, s * 0.16, s * 0.1, -0.5, 0, Math.PI * 2);
      break;
    }
    case 'flame':
      ctx.moveTo(cx, cy - s * 0.55);
      ctx.bezierCurveTo(cx + s * 0.15, cy - s * 0.25, cx + s * 0.5, cy - s * 0.1, cx + s * 0.38, cy + s * 0.22);
      ctx.bezierCurveTo(cx + s * 0.3, cy + s * 0.48, cx - s * 0.3, cy + s * 0.48, cx - s * 0.38, cy + s * 0.22);
      ctx.bezierCurveTo(cx - s * 0.45, cy - s * 0.02, cx - s * 0.2, cy - s * 0.08, cx - s * 0.12, cy - s * 0.3);
      ctx.bezierCurveTo(cx - s * 0.05, cy - s * 0.18, cx, cy - s * 0.3, cx, cy - s * 0.55);
      break;
    case 'snow':
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const ex = cx + Math.cos(a) * s * 0.5, ey = cy + Math.sin(a) * s * 0.5;
        ctx.moveTo(cx, cy);
        ctx.lineTo(ex, ey);
        const mx = cx + Math.cos(a) * s * 0.3, my = cy + Math.sin(a) * s * 0.3;
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a + 0.7) * s * 0.15, my + Math.sin(a + 0.7) * s * 0.15);
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a - 0.7) * s * 0.15, my + Math.sin(a - 0.7) * s * 0.15);
      }
      break;
    case 'bolt':
      ctx.moveTo(cx + s * 0.12, cy - s * 0.55);
      ctx.lineTo(cx - s * 0.3, cy + s * 0.08);
      ctx.lineTo(cx - s * 0.02, cy + s * 0.08);
      ctx.lineTo(cx - s * 0.14, cy + s * 0.55);
      ctx.lineTo(cx + s * 0.32, cy - s * 0.1);
      ctx.lineTo(cx + s * 0.04, cy - s * 0.1);
      ctx.closePath();
      break;
    case 'wave':
      ctx.moveTo(cx - s * 0.5, cy + s * 0.3);
      ctx.bezierCurveTo(cx - s * 0.45, cy - s * 0.4, cx + s * 0.25, cy - s * 0.55, cx + s * 0.4, cy - s * 0.1);
      ctx.bezierCurveTo(cx + s * 0.2, cy - s * 0.3, cx - s * 0.05, cy - s * 0.15, cx + s * 0.05, cy + s * 0.1);
      ctx.bezierCurveTo(cx + s * 0.15, cy + s * 0.2, cx + s * 0.4, cy + s * 0.15, cx + s * 0.5, cy + s * 0.3);
      ctx.closePath();
      break;
    case 'leaf':
      ctx.moveTo(cx - s * 0.45, cy + s * 0.45);
      ctx.bezierCurveTo(cx - s * 0.5, cy - s * 0.2, cx + s * 0.1, cy - s * 0.55, cx + s * 0.5, cy - s * 0.5);
      ctx.bezierCurveTo(cx + s * 0.5, cy - s * 0.05, cx + s * 0.15, cy + s * 0.45, cx - s * 0.45, cy + s * 0.45);
      ctx.closePath();
      break;
    case 'eye':
      ctx.moveTo(cx - s * 0.55, cy);
      ctx.quadraticCurveTo(cx, cy - s * 0.5, cx + s * 0.55, cy);
      ctx.quadraticCurveTo(cx, cy + s * 0.5, cx - s * 0.55, cy);
      ctx.closePath();
      ctx.moveTo(cx + s * 0.2, cy);
      ctx.arc(cx, cy, s * 0.2, 0, Math.PI * 2);
      break;
    case 'moon':
      ctx.arc(cx, cy, s * 0.48, Math.PI * 0.35, Math.PI * 1.65, false);
      ctx.arc(cx + s * 0.22, cy - s * 0.05, s * 0.4, Math.PI * 1.45, Math.PI * 0.55, true);
      ctx.closePath();
      break;
    case 'sun':
      ctx.arc(cx, cy, s * 0.26, 0, Math.PI * 2);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.moveTo(cx + Math.cos(a - 0.12) * s * 0.33, cy + Math.sin(a - 0.12) * s * 0.33);
        ctx.lineTo(cx + Math.cos(a) * s * 0.55, cy + Math.sin(a) * s * 0.55);
        ctx.lineTo(cx + Math.cos(a + 0.12) * s * 0.33, cy + Math.sin(a + 0.12) * s * 0.33);
      }
      break;
    case 'gear': {
      const n = 8;
      for (let i = 0; i <= n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2;
        const r = i % 2 === 0 ? s * 0.5 : s * 0.38;
        const a2 = a + Math.PI / (n * 2);
        const x1 = cx + Math.cos(a) * r, y1 = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x1, y1);
        else ctx.lineTo(x1, y1);
        ctx.lineTo(cx + Math.cos(a2) * r, cy + Math.sin(a2) * r);
      }
      ctx.closePath();
      ctx.moveTo(cx + s * 0.16, cy);
      ctx.arc(cx, cy, s * 0.16, 0, Math.PI * 2, true);
      break;
    }
    case 'hourglass':
      ctx.moveTo(cx - s * 0.35, cy - s * 0.5);
      ctx.lineTo(cx + s * 0.35, cy - s * 0.5);
      ctx.lineTo(cx + s * 0.06, cy);
      ctx.lineTo(cx + s * 0.35, cy + s * 0.5);
      ctx.lineTo(cx - s * 0.35, cy + s * 0.5);
      ctx.lineTo(cx - s * 0.06, cy);
      ctx.closePath();
      break;
    case 'planet':
    default:
      ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2);
      ctx.moveTo(cx + s * 0.58, cy);
      ctx.ellipse(cx, cy, s * 0.58, s * 0.16, -0.35, 0, Math.PI * 2);
      break;
  }
}
const STROKE_GLYPHS = new Set(['snow']);

export function drawGlyph(ctx, glyph, cx, cy, s, fill, stroke, lw = s * 0.06) {
  glyphPath(ctx, glyph, cx, cy, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (STROKE_GLYPHS.has(glyph) || glyph === 'planet') {
    ctx.strokeStyle = stroke || fill;
    ctx.lineWidth = glyph === 'snow' ? s * 0.09 : lw * 1.4;
    if (glyph === 'planet') {
      ctx.fillStyle = fill;
      ctx.fill('evenodd');
    }
    ctx.stroke();
    return;
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.fillStyle = fill;
  ctx.fill('evenodd');
}

function roundRectPath(ctx, x, y, w, h, r, newPath = true) {
  if (newPath) ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export { roundRectPath };

// ---------- herói (silhueta articulada) ----------
const POSES = ['power', 'punch', 'cast', 'stand', 'leap', 'fly'];

function heroJoints(pose, cx, cy, s) {
  const P = (x, y) => [cx + x * s, cy + y * s];
  const base = {
    head: P(0, -0.4), neck: P(0, -0.3), hip: P(0, 0.02),
    lHand: P(-0.2, -0.05), lElbow: P(-0.17, -0.15), rHand: P(0.2, -0.05), rElbow: P(0.17, -0.15),
    lFoot: P(-0.14, 0.45), lKnee: P(-0.1, 0.24), rFoot: P(0.14, 0.45), rKnee: P(0.1, 0.24),
    focus: P(0, -0.62),
  };
  switch (pose) {
    case 'power':
      return { ...base, lElbow: P(-0.2, -0.42), lHand: P(-0.22, -0.6), rElbow: P(0.2, -0.42), rHand: P(0.22, -0.6), focus: P(0, -0.68) };
    case 'punch':
      return { ...base, rElbow: P(0.2, -0.24), rHand: P(0.42, -0.26), lElbow: P(-0.18, -0.14), lHand: P(-0.06, -0.2), lFoot: P(-0.24, 0.45), lKnee: P(-0.16, 0.24), rKnee: P(0.16, 0.22), rFoot: P(0.2, 0.45), focus: P(0.5, -0.26) };
    case 'cast':
      return { ...base, lElbow: P(-0.15, -0.2), lHand: P(-0.05, -0.32), rElbow: P(0.15, -0.2), rHand: P(0.05, -0.32), focus: P(0, -0.33) };
    case 'leap':
      return { ...base, rElbow: P(0.16, -0.42), rHand: P(0.26, -0.58), lElbow: P(-0.22, -0.2), lHand: P(-0.34, -0.24), lKnee: P(-0.22, 0.14), lFoot: P(-0.3, 0.32), rKnee: P(0.12, 0.26), rFoot: P(0.26, 0.4), focus: P(0.3, -0.66) };
    case 'fly':
      return { ...base, head: P(0.06, -0.42), rElbow: P(0.18, -0.48), rHand: P(0.2, -0.66), lElbow: P(-0.2, -0.16), lHand: P(-0.2, -0.0), lKnee: P(-0.06, 0.26), lFoot: P(-0.12, 0.5), rKnee: P(0.06, 0.28), rFoot: P(0.02, 0.52), focus: P(0.2, -0.72) };
    case 'stand':
    default:
      return { ...base, lElbow: P(-0.22, -0.12), lHand: P(-0.09, -0.01), rElbow: P(0.22, -0.12), rHand: P(0.09, -0.01), focus: P(0, -0.66) };
  }
}

function heroStrokes(ctx, j, s, cape, capeColor) {
  if (cape) {
    ctx.beginPath();
    ctx.moveTo(j.neck[0] - s * 0.08, j.neck[1]);
    ctx.quadraticCurveTo(j.hip[0] - s * 0.3, j.hip[1] + s * 0.2, j.hip[0] - s * 0.28, j.hip[1] + s * 0.42);
    ctx.lineTo(j.hip[0] + s * 0.18, j.hip[1] + s * 0.38);
    ctx.quadraticCurveTo(j.hip[0] + s * 0.1, j.hip[1], j.neck[0] + s * 0.08, j.neck[1]);
    ctx.closePath();
    ctx.fillStyle = capeColor;
    ctx.fill();
  }
}

export function drawHero(ctx, cx, cy, s, pose, { body, accent, outline, outlineW = 0.035, cape = false, capeColor = '#a00', glowColor = null, glow = 0 }) {
  const j = heroJoints(pose, cx, cy, s);
  ctx.save();
  if (glowColor && glow) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glow;
  }
  heroStrokes(ctx, j, s, cape, capeColor);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const limbs = [
    [j.neck, j.lElbow, j.lHand], [j.neck, j.rElbow, j.rHand],
    [j.hip, j.lKnee, j.lFoot], [j.hip, j.rKnee, j.rFoot],
  ];
  const pass = (color, extra) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = s * 0.075 + extra;
    for (const l of limbs) {
      ctx.beginPath();
      ctx.moveTo(l[0][0], l[0][1]);
      ctx.lineTo(l[1][0], l[1][1]);
      ctx.lineTo(l[2][0], l[2][1]);
      ctx.stroke();
    }
    ctx.lineWidth = s * 0.17 + extra;
    ctx.beginPath();
    ctx.moveTo(j.neck[0], j.neck[1] + s * 0.03);
    ctx.lineTo(j.hip[0], j.hip[1] - s * 0.02);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(j.head[0], j.head[1], s * 0.085 + extra / 2, 0, Math.PI * 2);
    ctx.fill();
  };
  if (outline) pass(outline, s * outlineW * 2);
  ctx.shadowBlur = 0;
  pass(body, 0);
  // detalhes: cinto + máscara
  if (accent) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = s * 0.03;
    ctx.beginPath();
    ctx.moveTo(j.hip[0] - s * 0.08, j.hip[1] - s * 0.04);
    ctx.lineTo(j.hip[0] + s * 0.08, j.hip[1] - s * 0.04);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(j.head[0], j.head[1] - s * 0.01, s * 0.07, s * 0.025, 0, 0, Math.PI * 2);
    ctx.fill();
    // emblema genérico (losango)
    const ex = (j.neck[0] + j.hip[0]) / 2, ey = j.neck[1] + (j.hip[1] - j.neck[1]) * 0.35;
    ctx.beginPath();
    ctx.moveTo(ex, ey - s * 0.045);
    ctx.lineTo(ex + s * 0.04, ey);
    ctx.lineTo(ex, ey + s * 0.045);
    ctx.lineTo(ex - s * 0.04, ey);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  return j;
}

// ---------- cena base (usada por vários estilos) ----------
function sceneParams(card) {
  const r = rngFrom(card.seed ^ 0x9e3779b9);
  const el = ELEMENTS[card.el];
  const hue = range(r, -25, 25);
  return {
    r,
    el,
    c1: hueShift(el.colors[0], hue),
    c2: hueShift(el.colors[1], hue),
    body: pick(r, ['#1d2140', '#2a1d40', '#40201d', '#1d4033', '#f2f2f2', '#2b2b2b', '#3a2a6a', '#6a1d2a']),
    accent: pick(r, ['#ffd23d', '#ff3d6a', '#3dffd2', '#ffffff', '#ff8a3d', '#9a5cff']),
    cape: r() < 0.55,
    capeColor: pick(r, ['#c41d3a', '#1d5ac4', '#6a1dc4', '#1d1d1d', '#c49a1d', '#1dc48a']),
    pose: pick(r, POSES),
    heroX: range(r, 0.38, 0.62),
    heroScale: range(r, 0.78, 0.95),
    word: pick(r, WORDS[card.el] || ['POW!']),
    rays: irange(r, 10, 22),
    flip: r() < 0.5,
  };
}

const WORDS = {
  forca: ['POW!', 'BAM!', 'KRAK!', 'SMASH!'], fogo: ['FWOOSH!', 'KABOOM!', 'FSHH!'], gelo: ['KRSSH!', 'TSING!', 'FREEZE!'],
  raio: ['ZAP!', 'KZZT!', 'VRRAK!'], agua: ['SPLASH!', 'WHOOSH!', 'SPLOOSH!'], natureza: ['SHHRK!', 'BLOOM!', 'RRRT!'],
  mente: ['VWOOM!', 'HMMMM!', 'ZWING!'], sombra: ['SHHH...', 'VOOP!', 'GHH!'], luz: ['SHING!', 'FLASH!', 'BZZING!'],
  tecnologia: ['BEEP!', 'VRRRM!', 'CLANK!'], tempo: ['TIC TAC', 'WHIRR!', 'DONG!'], cosmos: ['VMMM!', 'BOOOM!', 'WARP!'],
};

// ---------- estilos ----------
function bgComic(ctx, w, h, p) {
  const g = ctx.createRadialGradient(w * p.heroX, h * 0.4, 0, w * p.heroX, h * 0.4, w * 0.9);
  g.addColorStop(0, shade(p.c2, 0.4));
  g.addColorStop(1, p.c1);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w * p.heroX, h * 0.4);
  ctx.fillStyle = shade(p.c2, 0.25);
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < p.rays; i++) {
    const a = (i / p.rays) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * w * 1.5, Math.sin(a) * w * 1.5);
    ctx.lineTo(Math.cos(a + Math.PI / p.rays) * w * 1.5, Math.sin(a + Math.PI / p.rays) * w * 1.5);
    ctx.fill();
  }
  ctx.restore();
}

function halftone(ctx, w, h, color, alpha = 0.25, step = 9) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let y = 0; y < h + step; y += step) {
    for (let x = (y / step) % 2 ? step / 2 : 0; x < w + step; x += step) {
      const rr = (step * 0.42) * (y / h);
      if (rr < 0.4) continue;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function styleComic(ctx, w, h, card, p) {
  bgComic(ctx, w, h, p);
  halftone(ctx, w, h, shade(p.c1, -0.5), 0.22, Math.max(6, w / 50));
  const s = h * p.heroScale;
  const cx = w * p.heroX, cy = h * 0.56;
  // glifo grande ao fundo
  drawGlyph(ctx, p.el.glyph, w * (p.flip ? 0.24 : 0.76), h * 0.3, h * 0.42, shade(p.c2, 0.5), '#111', h * 0.018);
  const j = drawHero(ctx, cx, cy, s, p.pose, { body: p.body, accent: p.accent, outline: '#0b0b10', cape: p.cape, capeColor: p.capeColor });
  // energia no foco
  energyBurst(ctx, j.focus[0], j.focus[1], h * 0.09, p.c2, p.r);
  // onomatopeia
  ctx.save();
  ctx.translate(w * (p.flip ? 0.7 : 0.28), h * 0.82);
  ctx.rotate(range(p.r, -0.25, 0.15));
  ctx.font = `${Math.round(h * 0.11)}px Bungee, Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = h * 0.025;
  ctx.strokeStyle = '#0b0b10';
  ctx.strokeText(p.word, 0, 0);
  ctx.fillStyle = p.accent === '#ffffff' ? '#ffe14d' : p.accent;
  ctx.fillText(p.word, 0, 0);
  ctx.restore();
}

function energyBurst(ctx, x, y, s, color, r) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, s * 1.6);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.3, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, s * 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, s * 0.08);
  ctx.lineCap = 'round';
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.3;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.9);
    ctx.lineTo(x + Math.cos(a) * s * (1.4 + r() * 0.6), y + Math.sin(a) * s * (1.4 + r() * 0.6));
    ctx.stroke();
  }
  ctx.restore();
}

function stylePixel(ctx, w, h, card, p) {
  const pw = 64, ph = Math.round(64 * (h / w));
  const off = document.createElement('canvas');
  off.width = pw;
  off.height = ph;
  const o = off.getContext('2d');
  // céu em faixas
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    o.fillStyle = mix(shade(p.c1, -0.3), shade(p.c2, 0.3), i / (bands - 1));
    o.fillRect(0, Math.floor((i * ph) / bands), pw, Math.ceil(ph / bands) + 1);
  }
  // prédios / montanhas
  o.fillStyle = shade(p.c1, -0.55);
  let x = 0;
  while (x < pw) {
    const bw = irange(p.r, 5, 11), bh = irange(p.r, ph * 0.15, ph * 0.4);
    o.fillRect(x, ph - bh, bw, bh);
    o.fillStyle = p.r() < 0.5 ? shade(p.c1, -0.5) : shade(p.c1, -0.6);
    x += bw;
  }
  o.fillStyle = shade(p.c2, 0.3);
  for (let i = 0; i < 18; i++) o.fillRect(irange(p.r, 0, pw), irange(p.r, ph * 0.65, ph - 2), 1, 1);
  drawGlyph(o, p.el.glyph, pw * (p.flip ? 0.22 : 0.78), ph * 0.25, ph * 0.3, shade(p.c2, 0.4), '#111', 1.2);
  const j = drawHero(o, pw * p.heroX, ph * 0.58, ph * p.heroScale * 0.9, p.pose, { body: p.body, accent: p.accent, outline: '#0a0a14', outlineW: 0.03, cape: p.cape, capeColor: p.capeColor });
  o.fillStyle = '#fff';
  o.fillRect(Math.round(j.focus[0]) - 1, Math.round(j.focus[1]) - 1, 3, 3);
  o.fillStyle = p.c2;
  o.fillRect(Math.round(j.focus[0]) - 3, Math.round(j.focus[1]), 1, 1);
  o.fillRect(Math.round(j.focus[0]) + 3, Math.round(j.focus[1]), 1, 1);
  o.fillRect(Math.round(j.focus[0]), Math.round(j.focus[1]) - 3, 1, 1);
  // quantiza: remove anti-aliasing e reduz paleta
  const img = o.getImageData(0, 0, pw, ph);
  const d = img.data;
  const q = 48;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.round(d[i] / q) * q;
    d[i + 1] = Math.round(d[i + 1] / q) * q;
    d[i + 2] = Math.round(d[i + 2] / q) * q;
    d[i + 3] = 255;
  }
  o.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, 0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  // scanlines suaves
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < h; y += Math.max(2, h / ph)) ctx.fillRect(0, y, w, Math.max(1, h / ph / 3));
}

function wobble(ctx, pts, jit, r, passes = 2) {
  for (let p = 0; p < passes; p++) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      const jx = x + (r() - 0.5) * jit, jy = y + (r() - 0.5) * jit;
      if (i === 0) ctx.moveTo(jx, jy);
      else ctx.lineTo(jx, jy);
    });
    ctx.stroke();
  }
}

function styleScribble(ctx, w, h, card, p) {
  ctx.fillStyle = '#fbf7ea';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(80,130,220,0.35)';
  ctx.lineWidth = Math.max(1, h / 300);
  for (let y = h * 0.08; y < h; y += h / 14) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(230,80,80,0.45)';
  ctx.beginPath();
  ctx.moveTo(w * 0.1, 0);
  ctx.lineTo(w * 0.1, h);
  ctx.stroke();
  const r = p.r;
  const crayon = (c, lw) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };
  // glifo rabiscado com hachura
  const gx = w * (p.flip ? 0.25 : 0.75), gy = h * 0.3, gs = h * 0.4;
  ctx.save();
  glyphPath(ctx, p.el.glyph, gx, gy, gs);
  ctx.clip('evenodd');
  crayon(p.c1, h * 0.012);
  for (let i = -h; i < w + h; i += h * 0.03) {
    ctx.beginPath();
    ctx.moveTo(i + (r() - 0.5) * 4, 0);
    ctx.lineTo(i - h + (r() - 0.5) * 4, h);
    ctx.stroke();
  }
  ctx.restore();
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.translate((r() - 0.5) * 3, (r() - 0.5) * 3);
    glyphPath(ctx, p.el.glyph, gx, gy, gs);
    crayon('#2a2a3a', h * 0.008);
    ctx.stroke();
    ctx.restore();
  }
  // herói em traços
  const s = h * p.heroScale;
  const j = heroJoints(p.pose, w * p.heroX, h * 0.57, s);
  crayon(shade(p.body === '#f2f2f2' ? '#3a5aff' : p.body, 0.1), h * 0.02);
  const limbs = [[j.neck, j.lElbow, j.lHand], [j.neck, j.rElbow, j.rHand], [j.hip, j.lKnee, j.lFoot], [j.hip, j.rKnee, j.rFoot], [j.neck, j.hip]];
  for (const l of limbs) wobble(ctx, l, h * 0.012, r, 3);
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.ellipse(j.head[0] + (r() - 0.5) * 3, j.head[1] + (r() - 0.5) * 3, s * 0.085, s * 0.09, r(), 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.cape) {
    crayon(p.capeColor, h * 0.012);
    for (let k = 0; k < 6; k++) wobble(ctx, [j.neck, [j.hip[0] - s * 0.25 - k * 2, j.hip[1] + s * 0.38]], h * 0.02, r, 1);
  }
  // rabisco de energia
  crayon(p.c2 === '#e8fbff' ? '#5ab8ff' : p.c2, h * 0.01);
  for (let k = 0; k < 14; k++) {
    const a = r() * Math.PI * 2, d1 = s * 0.04, d2 = s * (0.1 + r() * 0.12);
    wobble(ctx, [[j.focus[0] + Math.cos(a) * d1, j.focus[1] + Math.sin(a) * d1], [j.focus[0] + Math.cos(a) * d2, j.focus[1] + Math.sin(a) * d2]], 2, r, 1);
  }
  ctx.font = `${Math.round(h * 0.09)}px "Permanent Marker", cursive`;
  ctx.fillStyle = '#2a2a3a';
  ctx.save();
  ctx.translate(w * (p.flip ? 0.68 : 0.3), h * 0.88);
  ctx.rotate(-0.08);
  ctx.textAlign = 'center';
  ctx.fillText(p.word.toLowerCase(), 0, 0);
  ctx.restore();
}

function styleNeon(ctx, w, h, card, p) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#05020f');
  g.addColorStop(0.62, shade(p.c1, -0.75));
  g.addColorStop(1, '#05020f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // sol listrado
  const sx = w * (p.flip ? 0.3 : 0.7), sy = h * 0.45, sr = h * 0.22;
  const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
  sg.addColorStop(0, p.c2);
  sg.addColorStop(1, p.c1);
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = sg;
  ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  ctx.fillStyle = '#05020f';
  for (let i = 0; i < 6; i++) ctx.fillRect(sx - sr, sy + i * sr * 0.17, sr * 2, sr * 0.04 + i * sr * 0.012);
  ctx.restore();
  // grid
  ctx.save();
  ctx.strokeStyle = p.c2;
  ctx.shadowColor = p.c2;
  ctx.shadowBlur = h * 0.02;
  ctx.lineWidth = Math.max(1, h * 0.004);
  const hz = h * 0.66;
  for (let i = -12; i <= 12; i++) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + i * w * 0.02, hz);
    ctx.lineTo(w / 2 + i * w * 0.2, h);
    ctx.stroke();
  }
  for (let k = 0; k < 8; k++) {
    const y = hz + Math.pow(k / 8, 2) * (h - hz);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
  // herói neon
  const s = h * p.heroScale;
  ctx.save();
  const j = drawHero(ctx, w * p.heroX, h * 0.55, s, p.pose, { body: '#07040f', outline: p.c1, outlineW: 0.02, cape: p.cape, capeColor: shade(p.capeColor, -0.6), glowColor: p.c1, glow: h * 0.05 });
  ctx.restore();
  ctx.save();
  ctx.shadowColor = p.c2;
  ctx.shadowBlur = h * 0.05;
  glyphPath(ctx, p.el.glyph, j.focus[0], j.focus[1], h * 0.16);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = h * 0.012;
  ctx.stroke();
  ctx.strokeStyle = p.c2;
  ctx.lineWidth = h * 0.006;
  ctx.stroke();
  ctx.restore();
}

function stylePaint(ctx, w, h, card, p) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, shade(p.c1, -0.2));
  g.addColorStop(1, shade(p.c2, -0.1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const r = p.r;
  for (let i = 0; i < 140; i++) {
    const x = r() * w, y = r() * h, rad = (0.03 + r() * 0.12) * h;
    const gg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const c = pick(r, [p.c1, p.c2, shade(p.c1, 0.4), shade(p.c2, -0.4), '#ffffff']);
    gg.addColorStop(0, c + '55');
    gg.addColorStop(1, c + '00');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // luz central
  const s = h * p.heroScale;
  const cx = w * p.heroX, cy = h * 0.56;
  const lg = ctx.createRadialGradient(cx, cy - s * 0.4, 0, cx, cy - s * 0.4, s * 0.8);
  lg.addColorStop(0, 'rgba(255,255,255,0.75)');
  lg.addColorStop(0.4, p.c2 + '66');
  lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = 0.35;
  drawGlyph(ctx, p.el.glyph, w * (p.flip ? 0.25 : 0.75), h * 0.32, h * 0.45, '#ffffff');
  ctx.restore();
  // silhueta com luz de recorte
  ctx.save();
  ctx.translate(-h * 0.008, -h * 0.006);
  drawHero(ctx, cx, cy, s, p.pose, { body: shade(p.c2, 0.6), cape: p.cape, capeColor: shade(p.c2, 0.5) });
  ctx.restore();
  const j = drawHero(ctx, cx, cy, s, p.pose, { body: shade(p.c1, -0.75), cape: p.cape, capeColor: shade(p.capeColor, -0.5) });
  energyBurst(ctx, j.focus[0], j.focus[1], h * 0.08, p.c2, r);
  // textura de tela
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < 1400; i++) ctx.fillRect(r() * w, r() * h, 1.5, 1.5);
}

function styleCosmic(ctx, w, h, card, p) {
  ctx.fillStyle = '#04010c';
  ctx.fillRect(0, 0, w, h);
  const r = p.r;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const x = r() * w, y = r() * h, rad = (0.25 + r() * 0.4) * h;
    const gg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const c = pick(r, [p.c1, p.c2, '#3a1fff', '#ff1f8a']);
    gg.addColorStop(0, c + '66');
    gg.addColorStop(1, c + '00');
    ctx.fillStyle = gg;
    ctx.fillRect(0, 0, w, h);
  }
  for (let i = 0; i < 260; i++) {
    const a = r();
    ctx.fillStyle = `rgba(255,255,255,${0.3 + a * 0.7})`;
    const sz = a > 0.97 ? 2.5 : 1.2;
    ctx.fillRect(r() * w, r() * h, sz, sz);
  }
  // espiral galáctica
  const gx = w * (p.flip ? 0.3 : 0.7), gy = h * 0.3;
  for (let i = 0; i < 600; i++) {
    const t = i / 600;
    const arm = i % 2 ? Math.PI : 0;
    const ang = t * 9 + arm;
    const rad = t * h * 0.26;
    ctx.fillStyle = mix(p.c2, '#ffffff', 1 - t) + 'cc';
    ctx.fillRect(gx + Math.cos(ang) * rad + (r() - 0.5) * 6, gy + Math.sin(ang) * rad * 0.5 + (r() - 0.5) * 4, 1.6, 1.6);
  }
  ctx.restore();
  // geometria sagrada
  const s = h * p.heroScale;
  const cx = w * p.heroX, cy = h * 0.56;
  ctx.save();
  ctx.strokeStyle = p.c2 + 'aa';
  ctx.lineWidth = Math.max(1, h * 0.003);
  ctx.shadowColor = p.c2;
  ctx.shadowBlur = h * 0.02;
  for (let k = 1; k <= 3; k++) {
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.2, s * 0.22 * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * s * 0.66, y = cy - s * 0.2 + Math.sin(a) * s * 0.66;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  const j = drawHero(ctx, cx, cy, s, p.pose, { body: '#000000', outline: shade(p.c2, 0.6), outlineW: 0.012, cape: p.cape, capeColor: '#000', glowColor: p.c2, glow: h * 0.07 });
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = h * 0.06;
  drawGlyph(ctx, p.el.glyph, j.focus[0], j.focus[1], h * 0.14, '#ffffff');
  ctx.restore();
}

function styleAI(ctx, w, h, card, p) {
  const img = images.get(card.art);
  if (!img) return styleComic(ctx, w, h, card, p);
  const ir = img.width / img.height, br = w / h;
  let sw = img.width, sh = img.height, sx = 0, sy = 0;
  if (ir > br) { sw = img.height * br; sx = (img.width - sw) / 2; }
  else { sh = img.width / br; sy = (img.height - sh) * 0.3; }
  ctx.imageSmoothingEnabled = !card.art.includes('pixel');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
}

const STYLE_FNS = { comic: styleComic, pixel: stylePixel, scribble: styleScribble, neon: styleNeon, paint: stylePaint, cosmic: styleCosmic, ai: styleAI };

export function drawArt(ctx, x, y, w, h, card) {
  const p = sceneParams(card);
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  (STYLE_FNS[card.style] || styleComic)(ctx, w, h, card, p);
  // vinheta
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function rarityGradient(ctx, x0, y0, x1, y1, rarity, variant) {
  const R = RARITIES[rarity];
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  if (variant === 3) {
    ['#7a5a12', '#ffe9a0', '#c9971f', '#fff4c8', '#8a6414'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  } else if (variant === 4) {
    ['#9ad8ff', '#ffffff', '#c8b8ff', '#e8fbff', '#7ab8ff'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  } else if (rarity === 23) {
    ['#ff4df0', '#4df0ff', '#fff04d', '#ff4d6a', '#7a4dff'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  } else if (rarity === 24) {
    ['#ffffff', '#000000', '#ffffff', '#000000', '#ffffff'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  } else {
    g.addColorStop(0, shade(R.color, 0.25));
    g.addColorStop(0.5, R.color);
    g.addColorStop(1, R.color2);
  }
  return g;
}
