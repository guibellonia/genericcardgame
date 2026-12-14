// Fichário 3D do álbum: abre na frente da câmera, 9 bolsos por página, páginas viram com curvatura.
import * as THREE from 'three';
import gsap from 'gsap';
import { RARITIES } from '../data/rarities.js';
import { owned, ownsAny } from '../core/state.js';
import { keyOf } from '../data/catalog.js';
import { thumbCanvas } from '../cards/cardFace.js';
import { sfx } from '../core/audio.js';
import { cursor } from '../player/cursor.js';

export const PER_BINDER_PAGE = 9;
const COLS = 3, ROWS = 3;
const CARD_AR = 716 / 512;
const GAP = 0.09; // espaço entre bolsos, em larguras de carta
const PAGE_AR = (COLS + (COLS + 1) * GAP) / (ROWS * CARD_AR + (ROWS + 1) * GAP);
const TEX_W = 768, TEX_H = Math.round(TEX_W / PAGE_AR);
const SEG = 32;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function rarityColor(r) {
  return r === 24 ? '#ffffff' : RARITIES[r].color;
}

// posição de um bolso na página, em pixels da textura
function pocketRect(i) {
  const cw = TEX_W / (COLS + (COLS + 1) * GAP);
  const ch = cw * CARD_AR;
  const g = cw * GAP;
  const col = i % COLS, row = Math.floor(i / COLS);
  return { x: g + col * (cw + g), y: g + row * (ch + g), w: cw, h: ch };
}

export class Binder3D {
  constructor(game, { onPick }) {
    this.game = game;
    this.onPick = onPick;
    this.list = [];
    this.deck = new Set();
    this.spread = 0;
    this.texCache = new Map();
    this.thumbCache = new Map();
    this.busy = false;

    const g = new THREE.Group();
    this.group = g;
    this.W = 1; // ajustado em fit()
    this.H = 1 / PAGE_AR;

    const leather = new THREE.MeshStandardMaterial({ color: '#2a1d4a', roughness: 0.75, metalness: 0.05 });
    this.board = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), leather);
    this.spine = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#1b1236', roughness: 0.6 }));
    g.add(this.board, this.spine);

    // emissivo baixo garante leitura mesmo com o quarto escuro; o verniz dá o brilho do plástico
    const pageMat = () => new THREE.MeshPhysicalMaterial({ color: '#d8d8d8', roughness: 0.55, clearcoat: 0.45, clearcoatRoughness: 0.28, emissive: '#ffffff', emissiveIntensity: 0.42 });
    this.left = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pageMat());
    this.right = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pageMat());
    g.add(this.left, this.right);

    // página que vira: frente e verso dividem a mesma geometria deformada
    this.turnGeo = new THREE.PlaneGeometry(1, 1, SEG, 1);
    this.turnFront = new THREE.Mesh(this.turnGeo, pageMat());
    this.turnBack = new THREE.Mesh(this.turnGeo, Object.assign(pageMat(), { side: THREE.BackSide }));
    this.turn = new THREE.Group();
    this.turn.add(this.turnFront, this.turnBack);
    this.turn.visible = false;
    g.add(this.turn);

    // argolas
    const ringMat = new THREE.MeshStandardMaterial({ color: '#d9d4cc', metalness: 1, roughness: 0.22 });
    this.rings = [0, 1, 2].map(() => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 10, 32, Math.PI), ringMat);
      g.add(r);
      return r;
    });

    // destaque do bolso sob o mouse
    this.hl = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: '#ffd23d', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.hl.visible = false;
    g.add(this.hl);

    g.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
    g.visible = false;
    this.ray = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
  }

  get pages() {
    return Math.max(1, Math.ceil(this.list.length / PER_BINDER_PAGE));
  }
  get spreads() {
    return Math.ceil((this.pages + 1) / 2);
  }

  // tamanho e posição a partir do campo de visão da câmera
  fit() {
    const cam = this.game.camera;
    const d = 0.3;
    const visH = 2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const visW = visH * cam.aspect;
    let H = visH * 0.66;
    let W = H * PAGE_AR;
    if (2 * W > visW * 0.92) {
      W = (visW * 0.92) / 2;
      H = W / PAGE_AR;
    }
    this.W = W;
    this.H = H;
    this.dist = d;
    this.yOff = -visH * 0.02;
    this.left.scale.set(W, H, 1);
    this.left.position.set(-W / 2, 0, 0);
    this.right.scale.set(W, H, 1);
    this.right.position.set(W / 2, 0, 0);
    const pad = W * 0.04;
    this.board.scale.set(2 * W + pad * 2, H + pad * 2, W * 0.03);
    this.board.position.set(0, 0, -W * 0.015 - 0.0006);
    this.spine.scale.set(W * 0.06, H + pad * 2, W * 0.02);
    this.spine.position.set(0, 0, -W * 0.02);
    const rr = W * 0.045;
    this.rings.forEach((r, i) => {
      r.scale.setScalar(rr);
      r.rotation.set(Math.PI / 2, 0, 0);
      r.position.set(0, (i - 1) * H * 0.34, 0);
    });
    this.hl.scale.set(1, 1, 1);
  }

  // ---------- texturas ----------
  thumb(c, v) {
    const k = c.id + ':' + v;
    let t = this.thumbCache.get(k);
    if (!t) {
      t = thumbCanvas(c, v, 220);
      this.thumbCache.set(k, t);
    }
    return t;
  }

  drawPage(p, mirror = false) {
    const cv = document.createElement('canvas');
    cv.width = TEX_W;
    cv.height = TEX_H;
    const x = cv.getContext('2d');
    if (mirror) {
      x.translate(TEX_W, 0);
      x.scale(-1, 1);
    }
    // papel
    const bg = x.createLinearGradient(0, 0, TEX_W, TEX_H);
    bg.addColorStop(0, '#f7f3ea');
    bg.addColorStop(1, '#ece5d6');
    x.fillStyle = bg;
    x.fillRect(0, 0, TEX_W, TEX_H);
    // sombra perto da lombada
    const left = p % 2 === 0;
    const sh = x.createLinearGradient(left ? TEX_W : 0, 0, left ? TEX_W - 60 : 60, 0);
    sh.addColorStop(0, 'rgba(40,30,20,0.22)');
    sh.addColorStop(1, 'rgba(40,30,20,0)');
    x.fillStyle = sh;
    x.fillRect(0, 0, TEX_W, TEX_H);
    // furos das argolas
    x.fillStyle = 'rgba(30,22,16,0.55)';
    for (let i = -1; i <= 1; i++) {
      x.beginPath();
      x.arc(left ? TEX_W - 16 : 16, TEX_H / 2 + i * TEX_H * 0.34, 7, 0, Math.PI * 2);
      x.fill();
    }
    const start = p * PER_BINDER_PAGE;
    const items = p < this.pages ? this.list.slice(start, start + PER_BINDER_PAGE) : [];
    for (let i = 0; i < PER_BINDER_PAGE; i++) {
      const r = pocketRect(i);
      const c = items[i];
      // bolso de plástico (sempre aparece, mesmo vazio)
      x.fillStyle = 'rgba(255,255,255,0.35)';
      x.strokeStyle = 'rgba(120,110,100,0.35)';
      x.lineWidth = 2;
      x.beginPath();
      x.roundRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8, 8);
      x.fill();
      x.stroke();
      if (!c) continue;
      if (!ownsAny(c.id)) {
        x.save();
        x.setLineDash([8, 6]);
        x.strokeStyle = rarityColor(c.rarity);
        x.globalAlpha = 0.7;
        x.strokeRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
        x.restore();
        x.fillStyle = 'rgba(60,50,40,0.45)';
        x.textAlign = 'center';
        x.font = '500 52px "Cormorant Garamond", Georgia, serif';
        x.fillText('?', r.x + r.w / 2, r.y + r.h / 2 + 10);
        x.font = '15px "Work Sans", system-ui';
        x.fillText('#' + String(c.num).padStart(4, '0'), r.x + r.w / 2, r.y + r.h / 2 + 38);
        x.fillStyle = rarityColor(c.rarity);
        x.fillText(RARITIES[c.rarity].name, r.x + r.w / 2, r.y + r.h / 2 + 58);
        continue;
      }
      const best = [4, 3, 2, 1, 0].find((v) => owned(c.id, v) > 0);
      const total = [0, 1, 2, 3, 4].reduce((s, v) => s + owned(c.id, v), 0);
      x.save();
      x.shadowColor = 'rgba(0,0,0,0.25)';
      x.shadowBlur = 8;
      x.shadowOffsetY = 3;
      x.drawImage(this.thumb(c, best), r.x, r.y, r.w, r.h);
      x.restore();
      // brilho do plástico
      const gl = x.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
      gl.addColorStop(0, 'rgba(255,255,255,0)');
      gl.addColorStop(0.42, 'rgba(255,255,255,0)');
      gl.addColorStop(0.5, 'rgba(255,255,255,0.16)');
      gl.addColorStop(0.58, 'rgba(255,255,255,0)');
      x.fillStyle = gl;
      x.fillRect(r.x, r.y, r.w, r.h);
      if ([0, 1, 2, 3, 4].some((v) => this.deck.has(keyOf(c.id, v)))) {
        x.strokeStyle = '#3ecf7a';
        x.lineWidth = 6;
        x.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
      }
      if (total > 1) {
        x.fillStyle = 'rgba(20,16,30,0.82)';
        x.beginPath();
        x.roundRect(r.x + r.w - 46, r.y + 8, 38, 24, 12);
        x.fill();
        x.fillStyle = '#fff';
        x.textAlign = 'center';
        x.font = '600 14px "Work Sans", system-ui';
        x.fillText('x' + total, r.x + r.w - 27, r.y + 25);
      }
    }
    // número da página
    x.fillStyle = 'rgba(60,50,40,0.5)';
    x.textAlign = 'center';
    x.font = '14px "Work Sans", system-ui';
    if (p < this.pages) x.fillText(String(p + 1), TEX_W / 2, TEX_H - 10);
    return cv;
  }

  tex(p, mirror = false) {
    const k = p + (mirror ? 'm' : '');
    let t = this.texCache.get(k);
    if (!t) {
      t = new THREE.CanvasTexture(this.drawPage(p, mirror));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      this.texCache.set(k, t);
      if (this.texCache.size > 24) {
        const first = this.texCache.keys().next().value;
        this.texCache.get(first).dispose();
        this.texCache.delete(first);
      }
    }
    return t;
  }

  setPage(mesh, p, mirror = false) {
    const m = mesh.material;
    if (p < 0) {
      m.map = m.emissiveMap = null;
      m.color.set('#3a2a62');
      m.emissive.set('#000000');
    } else {
      m.map = m.emissiveMap = this.tex(p, mirror);
      m.color.set('#d8d8d8');
      m.emissive.set('#ffffff');
    }
    m.needsUpdate = true;
  }

  showSpread(s) {
    this.spread = s;
    // capa interna à esquerda do primeiro par de páginas
    this.setPage(this.left, 2 * s - 1);
    this.setPage(this.right, 2 * s);
  }

  // ---------- dados ----------
  setData(list, deck) {
    this.list = list;
    this.deck = deck;
    this.texCache.forEach((t) => t.dispose());
    this.texCache.clear();
    this.spread = Math.min(this.spread, this.spreads - 1);
    this.showSpread(this.spread);
  }

  // ---------- abrir / fechar ----------
  attach() {
    const hand = this.game.packs.hand;
    hand.add(this.group);
    this.fit();
    this.group.visible = true;
    this.group.position.set(0, this.yOff - 0.2, -this.dist);
    this.group.rotation.set(-0.9, 0, 0);
    gsap.to(this.group.position, { y: this.yOff, duration: 0.7, ease: 'power3.out' });
    gsap.to(this.group.rotation, { x: -0.1, duration: 0.7, ease: 'power3.out' });
    this.bind();
    this._resize = () => this.fit();
    addEventListener('resize', this._resize);
    this.game.interaction.blockers++;
  }

  async detach() {
    this.unbind();
    removeEventListener('resize', this._resize);
    this.game.interaction.blockers--;
    cursor.set('default');
    this.hl.visible = false;
    gsap.to(this.group.rotation, { x: -0.9, duration: 0.45, ease: 'power3.in' });
    await gsap.to(this.group.position, { y: this.yOff - 0.22, duration: 0.45, ease: 'power3.in' });
    this.group.visible = false;
    this.group.removeFromParent();
  }

  dispose() {
    this.texCache.forEach((t) => t.dispose());
    this.texCache.clear();
    this.thumbCache.clear();
  }

  // ---------- virar página ----------
  bendTo(t, dir) {
    // t: 0 = página deitada à direita, 1 = deitada à esquerda
    const W = this.W;
    const a = Math.PI * t;
    const lag = 0.85 * Math.sin(Math.PI * t) * dir;
    const pts = [[0, 0]];
    const step = W / SEG;
    for (let i = 1; i <= SEG; i++) {
      const s = (i - 0.5) / SEG;
      const phi = Math.min(Math.PI, Math.max(0, a - lag * Math.pow(s, 1.3)));
      const [px, pz] = pts[i - 1];
      pts.push([px + Math.cos(phi) * step, pz + Math.sin(phi) * step]);
    }
    const pos = this.turnGeo.attributes.position;
    const lift = 0.0012 + Math.sin(Math.PI * t) * W * 0.04;
    for (let v = 0; v < pos.count; v++) {
      const col = v % (SEG + 1);
      const row = Math.floor(v / (SEG + 1));
      pos.setXYZ(v, pts[col][0], (0.5 - row) * this.H, pts[col][1] + lift);
    }
    pos.needsUpdate = true;
    this.turnGeo.computeVertexNormals();
    this.turnGeo.computeBoundingSphere();
  }

  flip(dir) {
    if (this.busy) return false;
    const next = this.spread + dir;
    if (next < 0 || next >= this.spreads) return false;
    this.busy = true;
    this.hl.visible = false;
    const s = this.spread;
    if (dir > 0) {
      // a página da direita vira para a esquerda
      this.setPage(this.turnFront, 2 * s);
      this.setPage(this.turnBack, 2 * next - 1, true);
      this.setPage(this.right, 2 * next);
    } else {
      this.setPage(this.turnFront, 2 * s - 2);
      this.setPage(this.turnBack, 2 * s - 1, true);
      this.setPage(this.left, 2 * next - 1);
    }
    const o = { t: dir > 0 ? 0 : 1 };
    this.bendTo(o.t, dir);
    this.turn.visible = true;
    sfx.slide();
    gsap.to(o, {
      t: dir > 0 ? 1 : 0,
      duration: 0.75,
      ease: 'power2.inOut',
      onUpdate: () => this.bendTo(o.t, dir),
      onComplete: () => {
        this.turn.visible = false;
        this.showSpread(next);
        this.busy = false;
        this.onFlip?.();
      },
    });
    return true;
  }

  // ---------- mouse ----------
  pick(e) {
    if (!this.group.visible) return null;
    const r = this.game.renderer.domElement.getBoundingClientRect();
    this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.mouse, this.game.camera);
    const hit = this.ray.intersectObjects([this.left, this.right], false)[0];
    if (!hit || !hit.uv) return null;
    const p = hit.object === this.left ? 2 * this.spread - 1 : 2 * this.spread;
    if (p < 0 || p >= this.pages) return null;
    const px = hit.uv.x * TEX_W, py = (1 - hit.uv.y) * TEX_H;
    for (let i = 0; i < PER_BINDER_PAGE; i++) {
      const pr = pocketRect(i);
      if (px >= pr.x && px <= pr.x + pr.w && py >= pr.y && py <= pr.y + pr.h) {
        const c = this.list[p * PER_BINDER_PAGE + i];
        if (!c) return null;
        return { card: c, mesh: hit.object, rect: pr };
      }
    }
    return null;
  }

  bind() {
    const el = this.game.renderer.domElement;
    let down = null;
    this._move = (e) => {
      if (this.busy || !this.group.visible) return;
      if (down && Math.abs(e.clientX - down.x) > 50) {
        const dir = e.clientX < down.x ? 1 : -1;
        down = null;
        this.flip(dir);
        return;
      }
      const hit = this.pick(e);
      if (!!hit !== this._hov) cursor.set(hit ? 'hover' : 'default');
      this._hov = !!hit;
      if (!hit) {
        this.hl.visible = false;
        return;
      }
      const m = hit.mesh, pr = hit.rect;
      const cx = (pr.x + pr.w / 2) / TEX_W - 0.5, cy = 0.5 - (pr.y + pr.h / 2) / TEX_H;
      this.hl.visible = true;
      this.hl.position.set(m.position.x + cx * this.W, cy * this.H, 0.0008);
      this.hl.scale.set((pr.w / TEX_W) * this.W * 1.06, (pr.h / TEX_H) * this.H * 1.04, 1);
    };
    this._down = (e) => (down = { x: e.clientX, y: e.clientY });
    this._up = (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 8 || this.busy) return;
      const hit = this.pick(e);
      if (hit && ownsAny(hit.card.id)) this.onPick(hit.card);
    };
    this._key = (e) => {
      if (document.querySelectorAll('#overlay-layer .modal-wrap').length > 1) return;
      if (e.key === 'ArrowRight') this.flip(1);
      if (e.key === 'ArrowLeft') this.flip(-1);
    };
    this._wheel = (e) => {
      if (Math.abs(e.deltaY) > 30 || Math.abs(e.deltaX) > 30) this.flip((e.deltaY || e.deltaX) > 0 ? 1 : -1);
    };
    el.addEventListener('pointermove', this._move);
    el.addEventListener('pointerdown', this._down);
    el.addEventListener('pointerup', this._up);
    el.addEventListener('wheel', this._wheel, { passive: true });
    addEventListener('keydown', this._key);
  }

  unbind() {
    const el = this.game.renderer.domElement;
    el.removeEventListener('pointermove', this._move);
    el.removeEventListener('pointerdown', this._down);
    el.removeEventListener('pointerup', this._up);
    el.removeEventListener('wheel', this._wheel);
    removeEventListener('keydown', this._key);
    this._hov = false;
  }
}
