// Celular sobre a mesa: ao clicar, levanta devagar até a frente da câmera e vira o foco.
import * as THREE from 'three';
import gsap from 'gsap';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DESK_Y } from '../world/room.js';
import { sfx } from '../core/audio.js';
import { state } from '../core/state.js';
import { $ } from '../ui/dom.js';
import { PhoneApps } from '../ui/phoneApps.js';
import { bus } from '../core/events.js';

const PW = 0.082, PH = 0.172, PD = 0.009;
const UI_W = 390, UI_H = 830;

function lockscreen(theme) {
  const c = document.createElement('canvas');
  c.width = 390;
  c.height = 830;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 390, 830);
  g.addColorStop(0, '#1b1440');
  g.addColorStop(0.6, '#3a1d6a');
  g.addColorStop(1, '#ff7a5c');
  x.fillStyle = g;
  x.fillRect(0, 0, 390, 830);
  for (let i = 0; i < 6; i++) {
    const rg = x.createRadialGradient(80 + i * 50, 600 - i * 60, 0, 80 + i * 50, 600 - i * 60, 160);
    rg.addColorStop(0, 'rgba(255,200,120,0.18)');
    rg.addColorStop(1, 'rgba(255,200,120,0)');
    x.fillStyle = rg;
    x.fillRect(0, 0, 390, 830);
  }
  const d = new Date();
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.font = '600 96px "Work Sans", system-ui';
  x.fillText(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, 195, 250);
  x.font = '22px "Work Sans", system-ui';
  x.globalAlpha = 0.75;
  x.fillText('toque para abrir', 195, 300);
  x.globalAlpha = 1;
  // notificação
  x.fillStyle = 'rgba(255,255,255,0.16)';
  x.beginPath();
  x.roundRect(30, 380, 330, 90, 22);
  x.fill();
  x.fillStyle = '#ffd23d';
  x.font = '700 18px "Cormorant Garamond", Georgia, serif';
  x.textAlign = 'left';
  x.fillText('SUPERPACK', 54, 418);
  x.fillStyle = '#fff';
  x.font = '18px "Work Sans", system-ui';
  x.fillText(state.freePack ? 'Seu pacote grátis chegou!' : 'Novos pacotes na loja', 54, 448);
  return c;
}

export class Phone {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    const body = new THREE.Mesh(new RoundedBoxGeometry(PW, PH, PD, 4, 0.008), new THREE.MeshPhysicalMaterial({ color: '#1a1a22', roughness: 0.25, metalness: 0.6, clearcoat: 1 }));
    body.castShadow = true;
    this.screenTex = new THREE.CanvasTexture(lockscreen());
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenMat = new THREE.MeshPhysicalMaterial({ color: '#000', emissive: '#ffffff', emissiveMap: this.screenTex, emissiveIntensity: 0.9, roughness: 0.08, clearcoat: 1 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.006, PH - 0.008), this.screenMat);
    screen.position.z = PD / 2 + 0.0003;
    this.screen = screen;
    const cam = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.03, 0.003, 2, 0.006), new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.8, roughness: 0.3 }));
    cam.position.set(-0.018, 0.055, -PD / 2 - 0.0012);
    this.group.add(body, screen, cam);
    this.deskPos = new THREE.Vector3(0.47, DESK_Y + PD / 2 + 0.001, -0.4);
    this.deskQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.32));
    this.group.position.copy(this.deskPos);
    this.group.quaternion.copy(this.deskQuat);
    game.scene.add(this.group);
    this.t = 0; // 0 = na mesa, 1 = na mão
    this.isOpen = false;
    this.busy = false;
    this.hoverAmt = 0;
    this.notify = 0;

    game.interaction.add(this.group, {
      label: 'celular',
      enabled: () => !this.isOpen && !this.busy && game.mode === 'idle',
      onHover: (on) => gsap.to(this, { hoverAmt: on ? 1 : 0, duration: 0.35, ease: 'power2.out' }),
      onClick: () => this.open(),
    });

    this.dom = $('#phone-screen');
    this.apps = new PhoneApps(game, this);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen && !document.body.classList.contains('modal-open')) this.close();
    });
    setInterval(() => this.refreshLock(), 30000);
  }

  refreshLock() {
    const c = lockscreen();
    this.screenTex.image = c;
    this.screenTex.needsUpdate = true;
  }

  open(app = 'home') {
    if (this.isOpen || this.busy) return;
    const g = this.game;
    this.isOpen = true;
    this.busy = true;
    g.setMode('phone');
    sfx.whoosh(0.15, 0.6);
    g.rig.setInfluence(0, 1);
    g.rig.calm = true;
    g.post.focus(true, 0.26);
    this.apps.show(app);
    g.interaction.onEmptyClick = () => this.close();
    gsap.to(this, {
      t: 1, duration: 1.25, ease: 'power3.inOut',
      onComplete: () => {
        this.busy = false;
        this.showDom();
      },
    });
  }

  close(after) {
    if (!this.isOpen || this.busy) return;
    const g = this.game;
    this.busy = true;
    g.interaction.onEmptyClick = null;
    this.hideDom();
    g.post.focus(false);
    sfx.whoosh(0.12, 0.5);
    gsap.to(this, {
      t: 0, duration: 1.05, ease: 'power3.inOut', delay: 0.12,
      onComplete: () => {
        this.isOpen = false;
        this.busy = false;
        g.rig.setInfluence(1, 1);
        g.rig.calm = false;
        g.setMode('idle');
        after?.();
      },
    });
  }

  showDom() {
    this.dom.classList.remove('hidden');
    gsap.fromTo(this.dom, { opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.35, ease: 'power2.out' });
    gsap.to(this.screenMat, { emissiveIntensity: 0.15, duration: 0.3 });
  }
  hideDom() {
    gsap.to(this.screenMat, { emissiveIntensity: 0.9, duration: 0.3 });
    gsap.to(this.dom, { opacity: 0, filter: 'blur(4px)', duration: 0.2, ease: 'power2.in', onComplete: () => this.dom.classList.add('hidden') });
  }

  update(dt, t) {
    const g = this.game;
    // pose interpolada mesa <-> mão, com arco
    const hold = g.rig.stableHoldPoint(0.25, 0.004, 0);
    const holdQ = g.rig.stableQuat();
    const p = this.t;
    const pos = this.deskPos.clone().lerp(hold, p);
    pos.y += Math.sin(p * Math.PI) * 0.09 + this.hoverAmt * 0.012 * (1 - p);
    if (p < 0.001) pos.y += Math.sin(t * 2) * 0.0015 * this.notify;
    this.group.position.copy(pos);
    this.group.quaternion.copy(this.deskQuat).slerp(holdQ, p);
    // leve inclinação no hover
    if (this.hoverAmt > 0 && p < 0.01) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.hoverAmt * 0.12, 0, 0));
      this.group.quaternion.multiply(q);
    }
    if (p > 0.01 && p < 0.99) {
      const wob = Math.sin(p * Math.PI) * 0.08;
      this.group.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, wob, -wob * 0.6)));
    }
    if (this.isOpen && !this.dom.classList.contains('hidden')) this.placeDom();
  }

  // encaixa a tela DOM nos 4 cantos projetados da tela 3D (homografia via matrix3d),
  // assim a UI acompanha a perspectiva e a inclinação do aparelho
  placeDom() {
    const cam = this.game.camera;
    // ordem: topo-esq, topo-dir, baixo-dir, baixo-esq (igual aos cantos da DOM)
    const q = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => {
      const v = new THREE.Vector3(sx * (PW - 0.006) / 2, sy * (PH - 0.008) / 2, PD / 2);
      this.group.localToWorld(v);
      v.project(cam);
      return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight];
    });
    const key = q.map((c) => `${Math.round(c[0] * 2)},${Math.round(c[1] * 2)}`).join(';');
    if (key === this._domKey) return;
    this._domKey = key;
    this.dom.style.transform = quadMatrix(q, UI_W, UI_H);
  }
}

// matrix3d que leva o retângulo (0,0)-(w,h) para o quadrilátero q (Heckbert, quadrado → quad)
function quadMatrix(q, w, h) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, k = 0;
  const den = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(dx3) > 1e-6 || Math.abs(dy3) > 1e-6) {
    if (Math.abs(den) > 1e-9) {
      g = (dx3 * dy2 - dx2 * dy3) / den;
      k = (dx1 * dy3 - dx3 * dy1) / den;
    }
  }
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, c = x0;
  const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3, f = y0;
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, c, f, 0, 1];
  return `matrix3d(${m.map((n) => +n.toPrecision(10)).join(',')})`;
}
