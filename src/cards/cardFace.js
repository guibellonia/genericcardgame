// Renderiza a face (e o verso) das cartas em canvas.
import { RARITIES, VARIANTS, rarityLabel } from '../data/rarities.js';
import { ELEMENTS } from '../data/elements.js';
import { battleStats } from '../data/catalog.js';
import { drawArt, drawGlyph, roundRectPath, rarityGradient, shade, mix } from './art.js';

export const CARD_W = 512;
export const CARD_H = 716;
export const FULL_ART_FROM = 13;

export function artRect(card) {
  if (card.rarity >= FULL_ART_FROM) return { x: 14, y: 14, w: CARD_W - 28, h: CARD_H - 28 };
  return { x: 30, y: 84, w: CARD_W - 60, h: 326 };
}
export function artRectUV(card) {
  const r = artRect(card);
  return [r.x / CARD_W, 1 - (r.y + r.h) / CARD_H, (r.x + r.w) / CARD_W, 1 - r.y / CARD_H];
}

function fitText(ctx, text, maxW, size, font, weight = '') {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${font}`;
    if (ctx.measureText(text).width <= maxW) break;
    s -= 1;
  } while (s > 10);
  return s;
}

function wrap(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function tierGems(rarity) {
  // 1..5 símbolos indicando a faixa
  return rarity <= 4 ? 1 : rarity <= 12 ? 2 : rarity <= 17 ? 3 : rarity <= 20 ? 4 : 5;
}

export function drawCardFace(ctx, card, variant) {
  const W = CARD_W, H = CARD_H;
  const R = RARITIES[card.rarity];
  const el = ELEMENTS[card.el];
  const full = card.rarity >= FULL_ART_FROM;
  const dark = card.rarity === 23 || card.rarity === 24;
  ctx.clearRect(0, 0, W, H);

  // moldura
  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, 26);
  ctx.fillStyle = rarityGradient(ctx, 0, 0, W, H, card.rarity, variant);
  ctx.fill();
  // textura da moldura
  ctx.clip();
  ctx.globalAlpha = 0.12 + Math.min(0.2, card.rarity * 0.01);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  for (let i = -H; i < W + H; i += 14) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - H, H);
    ctx.stroke();
  }
  if (variant === 2) {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % W, y = (i * 173) % H;
      star(ctx, x, y, 3 + (i % 4));
    }
  }
  ctx.restore();

  // painel interno
  const inset = 14;
  ctx.save();
  roundRectPath(ctx, inset, inset, W - inset * 2, H - inset * 2, 18);
  ctx.fillStyle = dark ? '#050208' : variant === 3 ? '#1a1206' : variant === 4 ? '#0b1626' : '#14121c';
  ctx.fill();
  ctx.restore();

  // arte
  const a = artRect(card);
  ctx.save();
  roundRectPath(ctx, a.x, a.y, a.w, a.h, full ? 18 : 12);
  ctx.clip();
  drawArt(ctx, a.x, a.y, a.w, a.h, card);
  ctx.restore();
  if (!full) {
    ctx.save();
    roundRectPath(ctx, a.x, a.y, a.w, a.h, 12);
    ctx.lineWidth = 4;
    ctx.strokeStyle = rarityGradient(ctx, a.x, a.y, a.x + a.w, a.y + a.h, card.rarity, variant);
    ctx.stroke();
    ctx.restore();
  }

  // cabeçalho
  const glass = (x, y, w, h, r = 12, alpha = 0.6) => {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = full ? `rgba(8,6,14,${alpha})` : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.restore();
  };
  glass(26, 24, W - 52, 52, 14, 0.55);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  const nameSize = fitText(ctx, card.name, W - 140, 34, '"Cormorant Garamond", Georgia, serif', '700');
  ctx.font = `700 ${nameSize}px "Cormorant Garamond", Georgia, serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 6;
  ctx.fillText(card.name, 42, 51);
  ctx.shadowBlur = 0;
  // selo do elemento
  ctx.save();
  ctx.beginPath();
  ctx.arc(W - 58, 50, 21, 0, Math.PI * 2);
  const eg = ctx.createLinearGradient(W - 80, 30, W - 36, 72);
  eg.addColorStop(0, el.colors[0]);
  eg.addColorStop(1, shade(el.colors[1], -0.2));
  ctx.fillStyle = eg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  drawGlyph(ctx, el.glyph, W - 58, 50, 26, '#ffffff', null);
  ctx.restore();

  // faixa de raridade
  const ry = full ? 452 : 422;
  glass(26, ry, W - 52, 40, 12, 0.65);
  ctx.save();
  roundRectPath(ctx, 26, ry, 10, 40, 5);
  ctx.fillStyle = R.color === '#000000' ? '#ffffff' : R.color;
  ctx.fill();
  ctx.restore();
  ctx.font = '700 19px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = card.rarity === 24 ? '#ffffff' : mix(R.color, '#ffffff', 0.35);
  ctx.fillText(R.name.toUpperCase(), 48, ry + 21);
  // gemas
  const gems = tierGems(card.rarity);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < gems; i++) diamondShape(ctx, W - 50 - i * 20, ry + 20, 7);
  if (variant > 0) {
    const v = VARIANTS[variant];
    ctx.font = '700 15px "Cormorant Garamond", Georgia, serif';
    const tw = ctx.measureText(v.short).width + 20;
    const vx = W - 60 - gems * 20 - tw;
    ctx.save();
    roundRectPath(ctx, vx, ry + 8, tw, 24, 12);
    ctx.fillStyle = variant === 3 ? '#ffcf4d' : variant === 4 ? '#bfeaff' : variant === 2 ? '#fff' : '#d9c8ff';
    ctx.fill();
    ctx.fillStyle = '#16121e';
    ctx.fillText(v.short, vx + 10, ry + 21);
    ctx.restore();
  }

  // descrição
  const dy = ry + 50;
  glass(26, dy, W - 52, 130, 12, 0.6);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'italic 21px "Work Sans", system-ui, sans-serif';
  const lines = wrap(ctx, card.desc, W - 84).slice(0, 2);
  lines.forEach((l, i) => ctx.fillText(l, 42, dy + 26 + i * 27));
  ctx.font = '600 16px "Work Sans", system-ui, sans-serif';
  ctx.fillStyle = mix(el.colors[0], '#ffffff', 0.4);
  ctx.save(); ctx.translate(48, dy + 82); ctx.rotate(Math.PI / 4); ctx.fillRect(-4, -4, 8, 8); ctx.restore();
  ctx.fillText(el.abilityName, 62, dy + 88);
  ctx.font = '15px "Work Sans", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText(el.abilityDesc, 42, dy + 110);

  // atributos
  const st = battleStats(card, variant);
  const sy = full ? 642 : 612;
  const stats = [['ATK', st.atk, '#ff6a5c'], ['HP', st.hp, '#5cff9a'], ['VEL', st.spd, '#5cc8ff']];
  const pw = (W - 52 - 20) / 3;
  stats.forEach(([label, val, col], i) => {
    const x = 26 + i * (pw + 10);
    glass(x, sy, pw, 44, 22, 0.65);
    ctx.font = '700 14px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = col;
    ctx.fillText(label, x + 16, sy + 23);
    ctx.font = '700 22px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(String(val), x + pw - 16, sy + 23);
    ctx.textAlign = 'left';
  });

  // rodapé
  if (!full) {
    ctx.font = '13px "Work Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillText(`#${String(card.num).padStart(4, '0')}  ·  ${el.name}`, 30, 680);
    ctx.textAlign = 'right';
    ctx.fillText('SUPERPACK', W - 30, 680);
    ctx.textAlign = 'left';
  }
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 ? r * 0.35 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}
function diamondShape(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.75, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.75, y);
  ctx.closePath();
  ctx.fill();
}

// --------- cache ---------
const cache = new Map();
const MAX = 48;
export function cardCanvas(card, variant) {
  const key = card.id + ':' + variant;
  if (cache.has(key)) {
    const c = cache.get(key);
    cache.delete(key);
    cache.set(key, c);
    return c;
  }
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  drawCardFace(c.getContext('2d'), card, variant);
  cache.set(key, c);
  if (cache.size > MAX) cache.delete(cache.keys().next().value);
  return c;
}

// Versão em alta resolução (2x) para a inspeção de perto. Não entra no cache.
export function cardCanvasHiRes(card, variant, scale = 2) {
  const c = document.createElement('canvas');
  c.width = CARD_W * scale;
  c.height = CARD_H * scale;
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  drawCardFace(ctx, card, variant);
  return c;
}

export function thumbCanvas(card, variant, width = 200) {
  const src = cardCanvas(card, variant);
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round(width * (CARD_H / CARD_W));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

let backCanvas = null;
export function cardBackCanvas() {
  if (backCanvas) return backCanvas;
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const ctx = c.getContext('2d');
  roundRectPath(ctx, 0, 0, CARD_W, CARD_H, 26);
  const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  g.addColorStop(0, '#1b1440');
  g.addColorStop(0.5, '#2a1a5e');
  g.addColorStop(1, '#120c2a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.translate(CARD_W / 2, CARD_H / 2);
  for (let i = 0; i < 36; i++) {
    ctx.rotate(Math.PI / 18);
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(255,200,80,0.05)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(60, 900);
    ctx.lineTo(-60, 900);
    ctx.fill();
  }
  ctx.restore();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#ffc94d';
  roundRectPath(ctx, 18, 18, CARD_W - 36, CARD_H - 36, 18);
  ctx.stroke();
  ctx.lineWidth = 2;
  roundRectPath(ctx, 34, 34, CARD_W - 68, CARD_H - 68, 12);
  ctx.stroke();
  ctx.save();
  ctx.translate(CARD_W / 2, CARD_H / 2);
  ctx.fillStyle = '#ffc94d';
  ctx.beginPath();
  ctx.arc(0, 0, 112, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b1440';
  ctx.beginPath();
  ctx.arc(0, 0, 100, 0, Math.PI * 2);
  ctx.fill();
  drawGlyph(ctx, 'bolt', 0, 0, 150, '#ffc94d');
  ctx.font = '700 46px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUPER', 0, -190);
  ctx.fillText('PACK', 0, 190);
  ctx.restore();
  backCanvas = c;
  return c;
}
