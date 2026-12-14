// Ícones 3D do jogo: pequenos modelos montados aqui e renderizados uma vez no boot
// para imagens (dataURL). Substituem os emojis da interface. Controles simples
// (fechar, voltar, som, virar) usam linhas SVG em lineIcons.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SIZE = 192;
const urls = new Map();

// ---------- materiais ----------
const metal = (c, r = 0.32) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: r });
const plastic = (c, r = 0.42) => new THREE.MeshStandardMaterial({ color: c, metalness: 0, roughness: r });
const glow = (c, e = 0.8) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.5 });
const GOLD = '#d9a93f', STEEL = '#c9ccd1', WOOD = '#8a5a35', PAPER = '#efe6d2';

// ---------- formas ----------
const mesh = (g, m) => new THREE.Mesh(g, m);
const box = (w, h, d, m, r = 0) => mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, seg = 48) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
function extrude(shape, depth, m, bevel = 0.04) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 24 });
  g.center();
  return mesh(g, m);
}
const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const group = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };

function starShape(n = 5, ro = 1, ri = 0.45) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro, a = Math.PI / 2 + (i * Math.PI) / n;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}

// ---------- modelos ----------
const MODELS = {
  coin() {
    const m = metal(GOLD, 0.28);
    const face = cyl(0.8, 0.8, 0.16, m);
    const rimA = at(mesh(new THREE.TorusGeometry(0.68, 0.045, 12, 64), m), 0, 0.085, 0, Math.PI / 2);
    const rimB = at(mesh(new THREE.TorusGeometry(0.68, 0.045, 12, 64), m), 0, -0.085, 0, Math.PI / 2);
    const st = at(extrude(starShape(5, 0.38, 0.17), 0.04, m, 0.02), 0, 0.1, 0, -Math.PI / 2);
    return at(group(face, rimA, rimB, st), 0, 0, 0, Math.PI / 2 - 0.35, 0, 0.25);
  },
  coins() {
    const one = () => MODELS.coin();
    const a = at(one(), -0.35, -0.25, 0), b = at(one(), 0.35, -0.1, -0.2), c = at(one(), 0, 0.35, 0.2);
    b.rotation.z = -0.3; c.rotation.z = 0.5;
    return group(a, b, c);
  },
  trophy() {
    const m = metal(GOLD, 0.25);
    const pts = [[0, 0], [0.55, 0.05], [0.62, 0.35], [0.6, 0.7], [0.55, 0.95], [0.5, 1]].map(([x, y]) => new THREE.Vector2(x, y));
    const cup = mesh(new THREE.LatheGeometry(pts, 48), m);
    cup.material.side = THREE.DoubleSide;
    const hl = at(mesh(new THREE.TorusGeometry(0.22, 0.05, 12, 32, Math.PI * 1.2), m), -0.6, 0.62, 0, 0, 0, Math.PI * 0.4);
    const hr = at(mesh(new THREE.TorusGeometry(0.22, 0.05, 12, 32, Math.PI * 1.2), m), 0.6, 0.62, 0, 0, Math.PI, Math.PI * 0.4);
    const stem = at(cyl(0.08, 0.12, 0.35, m), 0, -0.15, 0);
    const base = at(box(0.7, 0.18, 0.5, plastic('#2b2a28', 0.5), 0.04), 0, -0.4, 0);
    return at(group(cup, hl, hr, stem, base), 0, -0.2, 0, 0.15, 0.3, 0);
  },
  swords() {
    const blade = () => {
      const s = new THREE.Shape();
      s.moveTo(-0.07, 0); s.lineTo(0.07, 0); s.lineTo(0.07, 1.3); s.lineTo(0, 1.48); s.lineTo(-0.07, 1.3); s.closePath();
      const b = extrude(s, 0.02, metal(STEEL, 0.18), 0.015);
      const guard = at(box(0.5, 0.07, 0.1, metal(GOLD), 0.02), 0, -0.76, 0);
      const grip = at(cyl(0.05, 0.05, 0.32, plastic(WOOD, 0.6), 16), 0, -0.95, 0);
      const pom = at(mesh(new THREE.SphereGeometry(0.075, 20, 16), metal(GOLD)), 0, -1.13, 0);
      b.position.y = 0;
      return group(b, guard, grip, pom);
    };
    return at(group(at(blade(), 0, 0, 0.06, 0, 0, Math.PI / 4.2), at(blade(), 0, 0, -0.06, 0, 0, -Math.PI / 4.2)), 0, 0.15, 0, 0.2, 0.25, 0);
  },
  book() {
    const cover = plastic('#3d5a8a', 0.5);
    const back = at(box(1.0, 1.32, 0.06, cover, 0.02), 0, 0, -0.17);
    const front = at(box(1.0, 1.32, 0.06, cover, 0.02), 0, 0, 0.17);
    const spine = at(box(0.08, 1.32, 0.4, cover, 0.03), -0.48, 0, 0);
    const pages = at(box(0.94, 1.24, 0.29, plastic(PAPER, 0.8), 0.01), 0.02, 0, 0);
    const band = at(box(1.01, 0.08, 0.06, metal(GOLD)), 0, 0.42, 0.18);
    return at(group(back, front, spine, pages, band), 0, 0, 0, 0.25, 0.65, 0.05);
  },
  bag() {
    const body = box(1.0, 1.0, 0.5, plastic('#d27a3e', 0.6), 0.04);
    const fold = at(box(1.0, 0.08, 0.5, plastic('#b9642d', 0.6), 0.03), 0, 0.46, 0);
    const handle = at(mesh(new THREE.TorusGeometry(0.24, 0.035, 12, 32, Math.PI), plastic('#2b2a28', 0.5)), 0, 0.5, 0.18);
    const handle2 = at(mesh(new THREE.TorusGeometry(0.24, 0.035, 12, 32, Math.PI), plastic('#2b2a28', 0.5)), 0, 0.5, -0.18);
    return at(group(body, fold, handle, handle2), 0, -0.15, 0, 0.2, 0.55, 0);
  },
  chart() {
    const base = at(box(1.5, 0.08, 0.7, plastic('#e7e3da', 0.6), 0.03), 0, -0.5, 0);
    const c = plastic('#3c9a6a', 0.4);
    const b1 = at(box(0.32, 0.45, 0.32, c, 0.04), -0.48, -0.24, 0);
    const b2 = at(box(0.32, 0.75, 0.32, c, 0.04), 0, -0.09, 0);
    const b3 = at(box(0.32, 1.1, 0.32, c, 0.04), 0.48, 0.09, 0);
    const arr = new THREE.Shape();
    arr.moveTo(-0.7, -0.05); arr.lineTo(0.35, 0.55); arr.lineTo(0.3, 0.4); arr.lineTo(0.55, 0.62); arr.lineTo(0.22, 0.7); arr.lineTo(0.28, 0.6); arr.lineTo(-0.72, 0.05); arr.closePath();
    const a = at(extrude(arr, 0.05, plastic('#2b2a28', 0.4), 0.015), -0.05, 0.55, 0.3);
    return at(group(base, b1, b2, b3, a), 0, 0, 0, 0.3, -0.5, 0);
  },
  sofa() {
    const f = plastic('#8a6fae', 0.75), leg = plastic('#3a2a1e', 0.5);
    const seat = at(box(1.5, 0.3, 0.7, f, 0.1), 0, -0.15, 0.05);
    const back = at(box(1.5, 0.6, 0.22, f, 0.1), 0, 0.2, -0.28);
    const armL = at(box(0.22, 0.5, 0.75, f, 0.09), -0.78, 0, 0.03);
    const armR = at(box(0.22, 0.5, 0.75, f, 0.09), 0.78, 0, 0.03);
    const cu1 = at(box(0.66, 0.14, 0.6, plastic('#9b80bf', 0.8), 0.06), -0.35, 0.05, 0.08);
    const cu2 = at(box(0.66, 0.14, 0.6, plastic('#9b80bf', 0.8), 0.06), 0.35, 0.05, 0.08);
    const legs = [[-0.7, 0.3], [0.7, 0.3], [-0.7, -0.25], [0.7, -0.25]].map(([x, z]) => at(cyl(0.04, 0.03, 0.14, leg, 12), x, -0.36, z));
    return at(group(seat, back, armL, armR, cu1, cu2, ...legs), 0, 0, 0, 0.3, -0.55, 0);
  },
  gear() {
    const s = new THREE.Shape(), n = 9;
    for (let i = 0; i < n * 4; i++) {
      const a = (i / (n * 4)) * Math.PI * 2, r = (i % 4 < 2) ? 0.95 : 0.74;
      i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const hole = new THREE.Path(); hole.absarc(0, 0, 0.3, 0, Math.PI * 2, true); s.holes.push(hole);
    return at(extrude(s, 0.22, metal('#9aa1ab', 0.3), 0.04), 0, 0, 0, 0.35, 0.45, 0.1);
  },
  flame() {
    const drop = (h, w) => {
      const s = new THREE.Shape();
      s.moveTo(0, h); s.bezierCurveTo(w * 0.5, h * 0.55, w, h * 0.2, w * 0.8, -h * 0.25);
      s.bezierCurveTo(w * 0.6, -h * 0.6, -w * 0.6, -h * 0.6, -w * 0.8, -h * 0.25);
      s.bezierCurveTo(-w, h * 0.2, -w * 0.5, h * 0.55, 0, h);
      return s;
    };
    const outer = extrude(drop(1, 0.75), 0.25, glow('#e5592b', 0.55), 0.1);
    const inner = at(extrude(drop(0.6, 0.42), 0.2, glow('#ffc54a', 0.8), 0.08), 0, -0.18, 0.2);
    return at(group(outer, inner), 0, 0, 0, 0.1, 0.35, 0);
  },
  snow() {
    const m = new THREE.MeshStandardMaterial({ color: '#a8d4ef', emissive: '#4f8fc0', emissiveIntensity: 0.35, metalness: 0.2, roughness: 0.25 });
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Group();
      arm.add(at(box(0.12, 0.95, 0.12, m, 0.04), 0, 0.47, 0));
      arm.add(at(box(0.08, 0.32, 0.08, m, 0.03), 0.12, 0.62, 0, 0, 0, -0.8));
      arm.add(at(box(0.08, 0.32, 0.08, m, 0.03), -0.12, 0.62, 0, 0, 0, 0.8));
      arm.rotation.z = (i / 6) * Math.PI * 2;
      g.add(arm);
    }
    return at(g, 0, 0, 0, 0.3, 0.4, 0);
  },
  shield() {
    const s = new THREE.Shape();
    s.moveTo(-0.8, 0.85); s.lineTo(0.8, 0.85); s.lineTo(0.8, 0.15);
    s.quadraticCurveTo(0.75, -0.65, 0, -1.05); s.quadraticCurveTo(-0.75, -0.65, -0.8, 0.15); s.closePath();
    const rim = extrude(s, 0.16, metal(STEEL, 0.25), 0.05);
    const inner = at(extrude(s, 0.08, plastic('#3d5a8a', 0.45), 0.03), 0, 0, 0.11);
    inner.scale.set(0.8, 0.8, 1);
    const stripe = at(box(0.16, 1.4, 0.06, metal(GOLD)), 0, -0.05, 0.17);
    return at(group(rim, inner, stripe), 0, 0, 0, 0.15, 0.4, 0);
  },
  gift() {
    const red = plastic('#b5453c', 0.5), rib = metal(GOLD, 0.35);
    const body = at(box(1.0, 0.8, 1.0, red, 0.04), 0, -0.2, 0);
    const lid = at(box(1.1, 0.22, 1.1, red, 0.04), 0, 0.3, 0);
    const r1 = at(box(0.16, 1.06, 1.12, rib), 0, 0, 0);
    const r2 = at(box(1.12, 1.06, 0.16, rib), 0, 0, 0);
    const bowL = at(mesh(new THREE.TorusGeometry(0.18, 0.06, 12, 24), rib), -0.17, 0.55, 0, 0, 0, 0.6);
    const bowR = at(mesh(new THREE.TorusGeometry(0.18, 0.06, 12, 24), rib), 0.17, 0.55, 0, 0, 0, -0.6);
    return at(group(body, lid, r1, r2, bowL, bowR), 0, -0.05, 0, 0.35, 0.6, 0);
  },
  lock() {
    const body = at(box(0.95, 0.8, 0.36, metal('#8c8f95', 0.35), 0.08), 0, -0.3, 0);
    const shackle = at(mesh(new THREE.TorusGeometry(0.3, 0.08, 16, 32, Math.PI), metal(STEEL, 0.2)), 0, 0.12, 0);
    const legL = at(cyl(0.08, 0.08, 0.2, metal(STEEL, 0.2), 16), -0.3, 0.06, 0);
    const legR = at(cyl(0.08, 0.08, 0.2, metal(STEEL, 0.2), 16), 0.3, 0.06, 0);
    const hole = at(cyl(0.07, 0.07, 0.05, plastic('#222'), 16), 0, -0.25, 0.18, Math.PI / 2);
    return at(group(body, shackle, legL, legR, hole), 0, 0.1, 0, 0.2, 0.45, 0);
  },
  megaphone() {
    const horn = at(cyl(0.55, 0.18, 1.0, plastic('#e0c24a', 0.45), 40), 0, 0, 0, 0, 0, -Math.PI / 2);
    horn.material.side = THREE.DoubleSide;
    const rim = at(mesh(new THREE.TorusGeometry(0.55, 0.05, 12, 48), plastic('#2b2a28')), 0.5, 0, 0, 0, Math.PI / 2, 0);
    const back = at(cyl(0.2, 0.2, 0.25, plastic('#2b2a28'), 24), -0.6, 0, 0, 0, 0, Math.PI / 2);
    const handle = at(box(0.14, 0.45, 0.14, plastic('#2b2a28'), 0.04), -0.25, -0.35, 0);
    return at(group(horn, rim, back, handle), 0, 0.08, 0, 0.2, -0.6, 0.15);
  },
  star() {
    return at(extrude(starShape(5, 1, 0.45), 0.22, metal(GOLD, 0.25), 0.07), 0, 0, 0, 0.2, 0.45, 0);
  },
  package() {
    const card = plastic('#c49a63', 0.8);
    const b = box(1.1, 0.8, 0.9, card, 0.03);
    const tape = at(box(0.24, 0.82, 0.92, plastic('#e8d9b8', 0.6)), 0, 0, 0);
    tape.scale.set(1, 1.002, 1.002);
    return at(group(b, tape), 0, 0, 0, 0.4, 0.6, 0);
  },
  shelf() {
    const w = plastic(WOOD, 0.6);
    const parts = [at(box(1.2, 0.07, 0.45, w, 0.02), 0, 0.6, 0), at(box(1.2, 0.07, 0.45, w, 0.02), 0, 0, 0), at(box(1.2, 0.07, 0.45, w, 0.02), 0, -0.6, 0),
      at(box(0.07, 1.27, 0.45, w, 0.02), -0.6, 0, 0), at(box(0.07, 1.27, 0.45, w, 0.02), 0.6, 0, 0)];
    const cols = ['#3d5a8a', '#b5453c', '#3c9a6a', '#d9a93f'];
    const books = cols.map((c, i) => at(box(0.12, 0.42, 0.32, plastic(c, 0.6), 0.015), -0.4 + i * 0.15, 0.25, 0.02, 0, 0, i === 3 ? 0.25 : 0));
    const card = at(box(0.34, 0.46, 0.03, plastic('#f2efe8', 0.5), 0.015), 0.2, -0.33, 0.05, -0.15);
    return at(group(...parts, ...books, card), 0, 0, 0, 0.2, 0.5, 0);
  },
  stand() {
    const card = at(box(0.8, 1.1, 0.05, plastic('#f2efe8', 0.5), 0.03), 0, 0.2, 0.05, -0.2);
    const art = at(box(0.64, 0.6, 0.01, plastic('#3d5a8a', 0.5)), 0, 0.32, 0.085, -0.2);
    const foot = at(box(0.9, 0.08, 0.5, plastic('#2b2a28', 0.4), 0.03), 0, -0.42, 0.05);
    const leg = at(box(0.06, 0.8, 0.06, plastic('#2b2a28', 0.4)), 0, -0.05, -0.18, 0.35);
    return at(group(card, art, foot, leg), 0, 0, 0, 0.15, 0.5, 0);
  },
  moon() {
    // lua crescente: arco do círculo grande por fora, arco do círculo deslocado por dentro
    const R = 0.9, cx = 0.42, cy = 0.22, r = 0.74;
    const d = Math.hypot(cx, cy), a = (R * R - r * r + d * d) / (2 * d), hh = Math.sqrt(R * R - a * a);
    const mx = (a * cx) / d, my = (a * cy) / d;
    const p1 = [mx + (hh * cy) / d, my - (hh * cx) / d], p2 = [mx - (hh * cy) / d, my + (hh * cx) / d];
    const ang = (p, ox, oy) => Math.atan2(p[1] - oy, p[0] - ox);
    const s = new THREE.Shape();
    s.absarc(0, 0, R, ang(p2, 0, 0), ang(p1, 0, 0) + Math.PI * 2, false);
    s.absarc(cx, cy, r, ang(p1, cx, cy), ang(p2, cx, cy), true);
    return at(extrude(s, 0.2, plastic('#c9c3e8', 0.4), 0.06), 0, 0, 0, 0.1, 0.35, 0);
  },
  check() {
    const s = new THREE.Shape();
    s.moveTo(-0.85, 0.05); s.lineTo(-0.55, 0.35); s.lineTo(-0.25, 0.05); s.lineTo(0.6, 0.85); s.lineTo(0.9, 0.55); s.lineTo(-0.25, -0.6); s.closePath();
    return at(extrude(s, 0.18, plastic('#3c9a6a', 0.4), 0.06), 0, 0, 0, 0.15, 0.4, 0);
  },
  cross() {
    const m = plastic('#b5453c', 0.4);
    return at(group(at(box(1.6, 0.34, 0.3, m, 0.1), 0, 0, 0, 0, 0, Math.PI / 4), at(box(1.6, 0.34, 0.3, m, 0.1), 0, 0, 0, 0, 0, -Math.PI / 4)), 0, 0, 0, 0.2, 0.4, 0);
  },
  bolt() {
    const s = new THREE.Shape();
    s.moveTo(0.15, 1); s.lineTo(-0.55, -0.1); s.lineTo(-0.05, -0.1); s.lineTo(-0.2, -1); s.lineTo(0.55, 0.15); s.lineTo(0.05, 0.15); s.closePath();
    return at(extrude(s, 0.18, glow('#f0b93a', 0.35), 0.05), 0, 0, 0, 0.15, 0.4, 0);
  },
};
export const ICON_NAMES = Object.keys(MODELS);
export { MODELS as ICON_MODELS };

// Renderiza todos os ícones uma vez. Usa um renderer próprio e o libera no fim.
export function buildIcons() {
  if (urls.size) return;
  let r;
  try {
    const canvas = document.createElement('canvas');
    r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch { return; }
  r.setPixelRatio(1);
  r.setSize(SIZE, SIZE, false);
  r.setClearColor(0x000000, 0);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(r);
  const env = new RoomEnvironment();
  scene.environment = pmrem.fromScene(env, 0.04).texture;
  scene.environmentIntensity = 0.9;
  const key = new THREE.DirectionalLight('#fff6ea', 1.6); key.position.set(-2, 3, 4);
  const rim = new THREE.DirectionalLight('#dfe8ff', 0.8); rim.position.set(3, 1, -2);
  scene.add(key, rim, new THREE.AmbientLight('#ffffff', 0.25));
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  cam.position.set(0, 0, 8);
  const tmpBox = new THREE.Box3(), size = new THREE.Vector3(), center = new THREE.Vector3();
  for (const [name, make] of Object.entries(MODELS)) {
    const obj = make();
    const holder = new THREE.Group(); holder.add(obj);
    tmpBox.setFromObject(holder); tmpBox.getSize(size); tmpBox.getCenter(center);
    obj.position.sub(center);
    const s = 2.7 / Math.max(size.x, size.y, size.z * 0.8);
    holder.scale.setScalar(s);
    scene.add(holder);
    r.render(scene, cam);
    urls.set(name, r.domElement.toDataURL('image/png'));
    scene.remove(holder);
    holder.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }
  scene.environment.dispose(); pmrem.dispose(); env.dispose?.();
  r.dispose(); r.forceContextLoss();
}

export const iconURL = (name) => urls.get(name) || '';

// <img> do ícone; se o ícone não existir (sem WebGL), devolve um espaço vazio do mesmo tamanho.
export function icon3d(name, size = 24, cls = 'i3d') {
  const url = urls.get(name);
  if (!url) return Object.assign(document.createElement('span'), { className: cls });
  const img = new Image(size, size);
  img.src = url; img.alt = ''; img.className = cls; img.draggable = false;
  return img;
}

// Para canvas 2D: imagem pronta para drawImage (ou null).
const imgCache = new Map();
export function iconImage(name) {
  if (imgCache.has(name)) return imgCache.get(name);
  const url = urls.get(name);
  if (!url) return null;
  const img = new Image(); img.src = url;
  imgCache.set(name, img);
  return img;
}
