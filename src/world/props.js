// Objetos da mesa e do canto feitos com geometria mais cuidada: luminária articulada, caneca torneada,
// livros com miolo e capa, suculenta em roseta e espada-de-são-jorge num vaso de cerâmica.
import * as THREE from 'three';

const V = (x, y) => new THREE.Vector2(x, y);
const UP = new THREE.Vector3(0, 1, 0);

function shadow(m, cast = true) {
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

// cilindro de a até b
export function rod(a, b, r, mat, seg = 12) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return shadow(m);
}

function lathe(points, mat, seg = 48) {
  return shadow(new THREE.Mesh(new THREE.LatheGeometry(points, seg), mat));
}

// ---------------- luminária ----------------
// Devolve o grupo e a posição (local) da lâmpada; a luz continua sendo criada pela sala.
export function buildLampModel(M) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: '#ece5d8', roughness: 0.42, metalness: 0.25 });
  const steel = new THREE.MeshStandardMaterial({ color: '#b9b6b0', roughness: 0.28, metalness: 0.9 });
  const dark = M.metal;

  // base pesada com borda arredondada
  g.add(lathe([V(0, 0), V(0.072, 0), V(0.077, 0.004), V(0.078, 0.012), V(0.074, 0.02), V(0.062, 0.026), V(0.024, 0.029), V(0.018, 0.034), V(0.018, 0.042), V(0, 0.042)], paint));
  // borracha embaixo
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.003, 40), dark);
  foot.position.y = 0.0015;
  g.add(foot);

  const bulbPos = new THREE.Vector3(0.28, 0.39, 0.13);
  const aim = new THREE.Vector3(0.68, 0, 0.32); // alvo da luz em coordenadas do grupo
  const dir = aim.clone().sub(bulbPos).normalize();
  const back = dir.clone().negate();

  // cúpula: perfil torneado, boca virada para o alvo
  const shadeLen = 0.12;
  const mouth = bulbPos.clone().addScaledVector(dir, 0.03);
  const shadePts = [V(0.088, 0), V(0.086, 0.012), V(0.075, 0.04), V(0.055, 0.075), V(0.036, 0.1), V(0.028, 0.112), V(0.026, shadeLen), V(0.012, shadeLen + 0.004), V(0, shadeLen + 0.004)];
  const shadeMat = paint.clone();
  shadeMat.side = THREE.FrontSide;
  const shade = lathe(shadePts, shadeMat, 48);
  const inner = new THREE.Mesh(
    new THREE.LatheGeometry(shadePts.slice(0, 7).map((p) => V(p.x * 0.965, p.y + 0.002)), 48),
    new THREE.MeshStandardMaterial({ color: '#fff4e2', emissive: '#ffcf8a', emissiveIntensity: 0.55, roughness: 0.6, side: THREE.BackSide }),
  );
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0875, 0.0025, 8, 48), steel);
  rim.rotation.x = Math.PI / 2;
  const sh = new THREE.Group();
  sh.add(shade, inner, rim);
  sh.position.copy(mouth);
  sh.quaternion.setFromUnitVectors(UP, back);
  g.add(sh);
  const shadeTop = mouth.clone().addScaledVector(back, shadeLen + 0.004);

  // lâmpada e soquete
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 20, 14), M.bulb);
  bulb.position.copy(bulbPos);
  g.add(bulb);
  g.add(rod(bulbPos.clone().addScaledVector(back, 0.018), bulbPos.clone().addScaledVector(back, 0.07), 0.013, dark, 16));

  // braço articulado: base -> cotovelo -> cabeça, com hastes duplas e molas
  const j0 = new THREE.Vector3(0, 0.05, 0);
  const j2 = shadeTop.clone().add(new THREE.Vector3(-0.02, 0.025, 0));
  const j1 = new THREE.Vector3(0.05, 0.36, 0.02);
  const side = new THREE.Vector3(0, 0, 1);
  const off = 0.009;
  for (const s of [-1, 1]) {
    const o = side.clone().multiplyScalar(s * off);
    g.add(rod(j0.clone().add(o), j1.clone().add(o), 0.0045, paint));
    g.add(rod(j1.clone().add(o), j2.clone().add(o), 0.0045, paint));
  }
  g.add(rod(j2, shadeTop, 0.006, paint));
  for (const j of [j0, j1, j2]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, off * 2 + 0.012, 18), dark);
    hinge.position.copy(j);
    hinge.rotation.x = Math.PI / 2;
    g.add(shadow(hinge));
  }
  // mola ao longo do primeiro braço
  const springCurve = new THREE.Curve();
  const sa = j0.clone().add(new THREE.Vector3(-0.02, 0.03, 0)), sb = j1.clone().add(new THREE.Vector3(-0.022, -0.06, 0));
  const axis = sb.clone().sub(sa);
  const n1 = new THREE.Vector3(0, 0, 1), n2 = new THREE.Vector3().crossVectors(axis, n1).normalize();
  springCurve.getPoint = (t, target = new THREE.Vector3()) => {
    const a = t * Math.PI * 2 * 26;
    return target.copy(sa).addScaledVector(axis, t).addScaledVector(n1, Math.cos(a) * 0.0045).addScaledVector(n2, Math.sin(a) * 0.0045);
  };
  g.add(shadow(new THREE.Mesh(new THREE.TubeGeometry(springCurve, 420, 0.0011, 5, false), steel)));
  g.add(rod(j0.clone().add(new THREE.Vector3(-0.02, 0.0, 0)), sa, 0.0015, steel, 6));

  // fio saindo da base para trás
  const cord = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.06, 0.01, -0.03), new THREE.Vector3(-0.12, 0.003, -0.06), new THREE.Vector3(-0.16, 0.003, -0.11), new THREE.Vector3(-0.2, 0.003, -0.16),
  ]);
  g.add(shadow(new THREE.Mesh(new THREE.TubeGeometry(cord, 40, 0.0028, 6, false), dark)));

  return { group: g, bulbPos, shadeMat };
}

// ---------------- caneca ----------------
export function buildMug() {
  const glaze = new THREE.MeshPhysicalMaterial({ color: '#e85d4a', roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  const clay = new THREE.MeshStandardMaterial({ color: '#d8c8b4', roughness: 0.95 });
  const mug = new THREE.Group();
  // parede com espessura: fora, borda e dentro
  mug.add(lathe([
    V(0.0, 0.004), V(0.031, 0.004), V(0.035, 0.008), V(0.038, 0.02), V(0.04, 0.06), V(0.0405, 0.094), V(0.0398, 0.099), V(0.0385, 0.1),
    V(0.0368, 0.099), V(0.0362, 0.095), V(0.0355, 0.03), V(0.033, 0.014), V(0.026, 0.0115), V(0, 0.0115),
  ], glaze, 56));
  // pé sem esmalte
  mug.add(lathe([V(0, 0), V(0.029, 0), V(0.031, 0.002), V(0.031, 0.0045), V(0, 0.0045)], clay, 40));
  // café
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.0356, 40), new THREE.MeshPhysicalMaterial({ color: '#2a160a', roughness: 0.08, clearcoat: 1 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.083;
  const crema = new THREE.Mesh(new THREE.RingGeometry(0.031, 0.0356, 40), new THREE.MeshStandardMaterial({ color: '#7a4a24', roughness: 0.6 }));
  crema.rotation.x = -Math.PI / 2;
  crema.position.y = 0.0832;
  mug.add(coffee, crema);
  // alça em curva
  const handle = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.037, 0.082, 0), new THREE.Vector3(0.058, 0.084, 0), new THREE.Vector3(0.068, 0.066, 0),
    new THREE.Vector3(0.066, 0.04, 0), new THREE.Vector3(0.054, 0.025, 0), new THREE.Vector3(0.038, 0.024, 0),
  ]);
  mug.add(shadow(new THREE.Mesh(new THREE.TubeGeometry(handle, 40, 0.0062, 12, false), glaze)));
  return { group: mug, mat: glaze };
}

// ---------------- livros ----------------
function pageTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#efe6d2';
  x.fillRect(0, 0, 16, 128);
  for (let y = 0; y < 128; y += 2) {
    x.fillStyle = `rgba(120,100,70,${0.05 + Math.random() * 0.08})`;
    x.fillRect(0, y, 16, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildBook(w, h, d, color, box, pagesMat) {
  // w: comprimento (x), h: espessura (y), d: largura (z). Lombada no lado -z.
  const g = new THREE.Group();
  const cover = new THREE.MeshStandardMaterial({ color, roughness: 0.62 });
  const t = 0.0035;
  const top = box(w, t, d, cover, 0.0012);
  top.position.y = h / 2 - t / 2;
  const bot = box(w, t, d, cover, 0.0012);
  bot.position.y = -h / 2 + t / 2;
  const spine = box(w, h, t * 1.3, cover, 0.0015);
  spine.position.z = -d / 2 + t * 0.65;
  const pages = box(w - 0.006, h - 2 * t + 0.0004, d - 0.005, pagesMat);
  pages.position.z = 0.0002;
  g.add(top, bot, spine, pages);
  // faixas douradas na lombada
  const gold = new THREE.MeshStandardMaterial({ color: '#d8b46a', roughness: 0.3, metalness: 0.9 });
  for (const xo of [-w * 0.32, w * 0.32]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.004, h * 0.7, 0.0008), gold);
    band.position.set(xo, 0, -d / 2 - 0.0004);
    g.add(band);
  }
  return g;
}

export function bookPagesMaterial() {
  return new THREE.MeshStandardMaterial({ map: pageTexture(), roughness: 0.92 });
}

// ---------------- suculenta ----------------
export function buildSucculent() {
  const g = new THREE.Group();
  const terracotta = new THREE.MeshStandardMaterial({ color: '#c98a5a', roughness: 0.85 });
  g.add(lathe([V(0, 0), V(0.033, 0), V(0.035, 0.003), V(0.041, 0.056), V(0.046, 0.058), V(0.047, 0.07), V(0.044, 0.072), V(0.0405, 0.068), V(0.037, 0.062), V(0, 0.062)], terracotta, 40));
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.039, 32), new THREE.MeshStandardMaterial({ color: '#3b2a1e', roughness: 1 }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.064;
  g.add(soil);
  // roseta em espiral áurea; folhas carnudas, mais deitadas por fora
  const leafGeo = new THREE.SphereGeometry(1, 14, 10);
  leafGeo.scale(0.42, 0.16, 1);
  leafGeo.translate(0, 0, 0.92);
  const pos = leafGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    // ponta afinando e base mais estreita
    const z = pos.getZ(i);
    const k = 1 - Math.pow(Math.max(0, (z - 1.2) / 0.75), 2) * 0.55 - Math.max(0, (0.4 - z) / 0.4) * 0.45;
    pos.setX(i, pos.getX(i) * k);
    // dobra para cima na ponta
    pos.setY(i, pos.getY(i) + Math.pow(Math.max(0, z - 0.8), 2) * 0.18);
  }
  leafGeo.computeVertexNormals();
  const leafMat = new THREE.MeshStandardMaterial({ color: '#86b9a2', roughness: 0.5 });
  const N = 26;
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1);
    const a = i * 2.39996;
    const len = 0.011 + f * 0.019;
    const l = new THREE.Mesh(leafGeo, leafMat);
    l.scale.setScalar(len);
    l.position.set(0, 0.066 + (1 - f) * 0.008, 0);
    l.rotation.order = 'YXZ';
    l.rotation.y = a;
    l.rotation.x = -(1.25 - f * 1.05); // de quase em pé (dentro) para quase deitada (fora)
    g.add(shadow(l));
  }
  return g;
}

// ---------------- espada-de-são-jorge ----------------
function bladeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#2f5a35';
  x.fillRect(0, 0, 128, 512);
  // faixas onduladas claras
  for (let y = 6; y < 512; y += 14 + Math.random() * 10) {
    x.strokeStyle = `rgba(170,200,140,${0.25 + Math.random() * 0.25})`;
    x.lineWidth = 3 + Math.random() * 4;
    x.beginPath();
    for (let u = 0; u <= 128; u += 8) x.lineTo(u, y + Math.sin(u * 0.08 + y) * 5);
    x.stroke();
  }
  // bordas amarelas
  const edge = (u0, u1) => {
    const gr = x.createLinearGradient(u0, 0, u1, 0);
    gr.addColorStop(0, '#d9c45a');
    gr.addColorStop(1, 'rgba(217,196,90,0)');
    x.fillStyle = gr;
    x.fillRect(Math.min(u0, u1), 0, Math.abs(u1 - u0), 512);
  };
  edge(0, 12);
  edge(128, 116);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function bladeGeometry(H, W, bend, twist) {
  const S = 14;
  const cols = [-1, 0, 1];
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= S; j++) {
    const t = j / S;
    const w = W * (1 - Math.pow(t, 3)) * (0.85 + 0.15 * Math.sin(Math.PI * t)) + 0.0004;
    const ang = twist * t;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const zc = bend * t * t;
    for (const c of cols) {
      const lx = (c * w) / 2;
      const lz = c === 0 ? -w * 0.12 : 0; // nervura central em V
      pos.push(lx * ca - lz * sa, t * H, zc + lx * sa + lz * ca);
      uv.push((c + 1) / 2, t);
    }
  }
  for (let j = 0; j < S; j++)
    for (let c = 0; c < 2; c++) {
      const a = j * 3 + c, b = a + 1, d = a + 3, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function buildSnakePlant() {
  const g = new THREE.Group();
  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#efe6da', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  g.add(lathe([
    V(0, 0), V(0.11, 0), V(0.118, 0.008), V(0.13, 0.08), V(0.15, 0.25), V(0.158, 0.33), V(0.163, 0.345), V(0.16, 0.352),
    V(0.15, 0.35), V(0.146, 0.335), V(0, 0.335),
  ], ceramic, 48));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1515, 0.147, 0.03, 48, 1, true), new THREE.MeshStandardMaterial({ color: '#b98a64', roughness: 0.9 }));
  band.position.y = 0.27;
  g.add(band);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.146, 40), new THREE.MeshStandardMaterial({ color: '#33241a', roughness: 1 }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.336;
  g.add(soil);
  const mat = new THREE.MeshStandardMaterial({ map: bladeTexture(), roughness: 0.55, side: THREE.DoubleSide });
  const N = 12;
  for (let i = 0; i < N; i++) {
    const a = i * 2.39996 + 0.3;
    const r = 0.015 + (i / N) * 0.075;
    const H = 0.42 + ((i * 37) % 11) / 11 * 0.38 - (i / N) * 0.12;
    const W = 0.05 + ((i * 13) % 7) / 7 * 0.025;
    const blade = new THREE.Mesh(bladeGeometry(H, W, 0.03 + (i / N) * 0.06, (((i * 7) % 5) - 2) * 0.25), mat);
    blade.position.set(Math.cos(a) * r, 0.33, Math.sin(a) * r);
    blade.rotation.order = 'YXZ';
    blade.rotation.y = -a + Math.PI / 2; // a curva (+z local) aponta para fora
    blade.rotation.x = 0.04 + (i / N) * 0.2;
    g.add(shadow(blade));
  }
  return g;
}
