// Modelo do pacote: embalagem "almofadada" de alumínio com tira superior que rasga.
import * as THREE from 'three';
import { shade } from '../cards/art.js';

export const PACK = { w: 0.112, h: 0.175, puff: 0.011, tearY: 0.175 / 2 - 0.024 };

function packCanvas(pack) {
  const W = 512, H = 800;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const [a, b] = pack.colors;
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, shade(a, -0.2));
  g.addColorStop(0.5, a);
  g.addColorStop(1, b);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // raios
  x.save();
  x.translate(W / 2, H * 0.45);
  for (let i = 0; i < 28; i++) {
    x.rotate((Math.PI * 2) / 28);
    x.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)';
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(70, 900);
    x.lineTo(-70, 900);
    x.fill();
  }
  x.restore();
  // círculo central
  x.fillStyle = 'rgba(255,255,255,0.92)';
  x.beginPath();
  x.arc(W / 2, H * 0.45, 150, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = shade(b, -0.35);
  x.beginPath();
  x.arc(W / 2, H * 0.45, 136, 0, Math.PI * 2);
  x.fill();
  // raio
  x.fillStyle = '#ffd23d';
  x.beginPath();
  const cx = W / 2, cy = H * 0.45, s = 220;
  x.moveTo(cx + s * 0.12, cy - s * 0.5);
  x.lineTo(cx - s * 0.28, cy + s * 0.08);
  x.lineTo(cx - s * 0.02, cy + s * 0.08);
  x.lineTo(cx - s * 0.14, cy + s * 0.5);
  x.lineTo(cx + s * 0.3, cy - s * 0.1);
  x.lineTo(cx + s * 0.04, cy - s * 0.1);
  x.closePath();
  x.fill();
  x.lineWidth = 6;
  x.strokeStyle = '#1b1440';
  x.stroke();
  // título
  x.textAlign = 'center';
  x.font = '700 86px "Cormorant Garamond", Georgia, serif';
  x.lineJoin = 'round';
  x.lineWidth = 14;
  x.strokeStyle = '#1b1440';
  x.strokeText('SUPER', W / 2, H * 0.17);
  x.fillStyle = '#fff';
  x.fillText('SUPER', W / 2, H * 0.17);
  x.strokeText('PACK', W / 2, H * 0.78);
  x.fillStyle = '#ffd23d';
  x.fillText('PACK', W / 2, H * 0.78);
  x.font = '700 30px "Cormorant Garamond", Georgia, serif';
  x.fillStyle = '#fff';
  x.fillText(pack.name.toUpperCase(), W / 2, H * 0.86);
  x.font = '600 24px "Work Sans", system-ui';
  x.fillText(`${pack.cards} CARTAS DE SUPER PODERES`, W / 2, H * 0.91);
  // serrilhado das pontas
  const seal = (y0, y1) => {
    x.fillStyle = 'rgba(255,255,255,0.25)';
    x.fillRect(0, y0, W, y1 - y0);
    x.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < W; i += 10) x.fillRect(i, y0, 4, y1 - y0);
  };
  seal(0, 40);
  seal(H - 40, H);
  // linha pontilhada de rasgo
  const ty = ((PACK.h / 2 - PACK.tearY) / PACK.h) * H;
  x.setLineDash([12, 10]);
  x.strokeStyle = 'rgba(255,255,255,0.7)';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(0, ty);
  x.lineTo(W, ty);
  x.stroke();
  return c;
}

// superfície com "almofada": z = sign * puff * perfil(x) * perfil(y)
// y0 e y1 podem ser números ou funções de x (a borda do rasgo é uma linha qualquer).
function surface(x0, x1, y0, y1, sign, segX = 18, segY = 10) {
  const { w, h, puff } = PACK;
  const Y0 = typeof y0 === 'function' ? y0 : () => y0;
  const Y1 = typeof y1 === 'function' ? y1 : () => y1;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= segY; j++) {
    for (let i = 0; i <= segX; i++) {
      const x = x0 + (x1 - x0) * (i / segX);
      const a = Y0(x), b = Y1(x);
      const y = a + (b - a) * (j / segY);
      const px = 1 - Math.pow(Math.abs((2 * x) / w), 6);
      const sealDist = h / 2 - Math.abs(y);
      const py = Math.min(1, Math.max(0, (sealDist - 0.006) / 0.03));
      const z = sign * puff * px * Math.sin((py * Math.PI) / 2);
      pos.push(x, y, z);
      uv.push(sign > 0 ? x / w + 0.5 : 0.5 - x / w, y / h + 0.5);
    }
  }
  for (let j = 0; j < segY; j++)
    for (let i = 0; i < segX; i++) {
      const a = j * (segX + 1) + i, b = a + 1, c = a + segX + 1, d = c + 1;
      if (sign > 0) idx.push(a, b, d, a, d, c);
      else idx.push(a, d, b, a, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createPack(pack) {
  const tex = new THREE.CanvasTexture(packCanvas(pack));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex, metalness: 0.55, roughness: 0.26, iridescence: 0.7, iridescenceIOR: 1.5,
    clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide, transparent: true,
  });
  const { w, h, tearY } = PACK;
  mat.side = THREE.FrontSide;
  const inner = new THREE.MeshStandardMaterial({ color: '#d9dde6', metalness: 1, roughness: 0.32, side: THREE.BackSide });
  const group = new THREE.Group();
  const body = new THREE.Group();
  // pivô da tira no lado direito
  const stripPivot = new THREE.Group();
  const strip = new THREE.Group();
  stripPivot.add(strip);
  group.add(body, stripPivot);
  // cada face: malha da frente + malha interna (metálica) com a mesma geometria
  const face = (parent) => {
    const f = new THREE.Mesh(undefined, mat), b = new THREE.Mesh(undefined, inner);
    for (const m of [f, b]) { m.castShadow = true; m.receiveShadow = true; }
    parent.add(f, b);
    return (geom) => { f.geometry.dispose(); f.geometry = geom; b.geometry = geom; };
  };
  const bodyF = face(body), bodyB = face(body), stripF = face(strip), stripB = face(strip);
  // Refaz as malhas com o rasgo seguindo cut(x) (coordenadas locais do pacote).
  const setCut = (cut) => {
    bodyF(surface(-w / 2, w / 2, -h / 2, cut, 1, 28, 18));
    bodyB(surface(-w / 2, w / 2, -h / 2, cut, -1, 28, 18));
    stripF(surface(-w / 2, w / 2, cut, h / 2, 1, 28, 4));
    stripB(surface(-w / 2, w / 2, cut, h / 2, -1, 28, 4));
    const yR = cut(w / 2);
    stripPivot.position.set(w / 2, yR, 0);
    strip.position.set(-w / 2, -yR, 0);
  };
  setCut(() => tearY);
  // brilho de borda (para "segure aqui")
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const tearGlow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.02, 0.006), glowMat);
  tearGlow.position.set(0, tearY, PACK.puff + 0.001);
  group.add(tearGlow);
  return { group, body, stripPivot, strip, mat, tearGlow, setCut, dispose: () => { tex.dispose(); mat.dispose(); inner.dispose(); } };
}
