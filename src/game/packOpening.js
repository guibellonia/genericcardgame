// Fluxo completo do pacote: cai do céu -> pousa na mesa -> pegar -> rasgar -> revelar -> guardar/expor.
import * as THREE from 'three';
import gsap from 'gsap';
import { createPack, PACK } from './pack3d.js';
import { Card3D, CARD_SIZE } from '../cards/card3d.js';
import { DESK_Y } from '../world/room.js';
import { POSES } from '../player/cameraRig.js';
import { PACKS, RARITIES, VARIANTS, rollRarity, rollVariant, hypeLevel, rarityLabel, oddsOneIn, formatOdds, cardValue, effectiveScore } from '../data/rarities.js';
import { BY_RARITY, keyOf } from '../data/catalog.js';
import { ELEMENTS } from '../data/elements.js';
import { state, save, addCard, ownsAny, checkAchievements } from '../core/state.js';
import { sfx, duckMusic } from '../core/audio.js';
import { bus } from '../core/events.js';
import { createRays, createShockwave, hypeText, flash, letterbox, chip } from '../fx/hype.js';
import { h, $, hint, fmt, toast } from '../ui/dom.js';
import { icon3d } from '../ui/icons3d.js';
import { useHiRes, inspectControls } from '../cards/inspect.js';
import { lineIcon } from '../ui/lineIcons.js';

// Faixa (em metros, a partir da linha pontilhada) por onde o rasgo pode passar seguindo o mouse.
const TEAR_UP = 0.012, TEAR_DOWN = 0.018;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LAND = new THREE.Vector3(0.02, DESK_Y, -0.52);
const STACK_Z = -0.27;

function rarityColor(r) {
  return r === 24 ? '#ffffff' : r === 23 ? '#ff4df0' : RARITIES[r].color;
}

export class PackOpening {
  constructor(game) {
    this.game = game;
    this.hand = new THREE.Group();
    game.scene.add(this.hand);
    this.rays = createRays('#ffd23d', 14);
    this.rays.position.set(0, 0, -0.36);
    this.rays.scale.setScalar(0.62);
    this.hand.add(this.rays);
    this.shock = createShockwave();
    this.shock.position.set(0, 0, -0.3);
    this.shock.visible = false;
    this.hand.add(this.shock);
    this.phase = 'idle';
    this.cards = [];
    this.tearProgress = 0;
    window.addEventListener('keydown', (e) => {
      if ((e.code === 'Space' || e.code === 'Enter') && this.phase === 'reveal') {
        e.preventDefault();
        this.advance();
      }
    });
  }

  // ---------- 0. vários pacotes ----------
  // Pacotes comprados e ainda não abertos ficam em state.pendingPacks (ids), para não se perderem.
  // O primeiro cai na frente; os outros caem numa pilha ao lado e são abertos um por um.
  dropMany(packs) {
    if (!packs.length) return;
    const [first, ...rest] = packs;
    return this.drop(first, rest);
  }

  pendingList() {
    return (state.pendingPacks || []).map((id) => PACKS.find((p) => p.id === id)).filter(Boolean);
  }

  consumePending(pack) {
    const list = (state.pendingPacks ||= []);
    const i = list.indexOf(pack.id);
    if (i >= 0) list.splice(i, 1);
  }

  pileSlot(i) {
    return new THREE.Vector3(LAND.x + 0.15, LAND.y + 0.012 + i * 0.023, LAND.z + 0.03);
  }

  async dropPile(rest) {
    this.pile ||= [];
    for (const pack of rest) {
      const P = createPack(pack);
      const slot = this.pileSlot(this.pile.length);
      this.pile.push({ pack, P });
      P.group.position.set(slot.x, 2.15, slot.z);
      P.group.rotation.set(0.6, 0.4, 0.3);
      P.group.scale.setScalar(0.001);
      this.game.scene.add(P.group);
      gsap.to(P.group.scale, { x: 1, y: 1, z: 1, duration: 0.35, ease: 'power2.out' });
      sfx.whoosh(0.2, 0.6);
      this.fall(P.group, slot.y, pack.colors);
      await wait(280);
    }
  }

  // Leva o pacote do topo da pilha para a frente e deixa pronto para abrir.
  async nextFromPile() {
    const g = this.game;
    const { pack, P } = this.pile.pop();
    g.setMode('pack');
    this.phase = 'dropping';
    this.pack = pack;
    this.P = P;
    this.roll(pack);
    g.rig.goTo(POSES.desk, 0.8, 'power2.inOut');
    const grp = P.group;
    sfx.whoosh(0.2, 0.6);
    const tl = gsap.timeline();
    tl.to(grp.position, { y: grp.position.y + 0.06, duration: 0.25, ease: 'power2.out' });
    tl.to(grp.position, { x: LAND.x, z: LAND.z, duration: 0.45, ease: 'power2.inOut' });
    tl.to(grp.position, { y: LAND.y + 0.012, duration: 0.25, ease: 'power2.in' });
    await tl;
    sfx.thud();
    this.waitOnDesk(P, `Clique no pacote · faltam ${this.pile.length}`);
  }

  // ---------- 1. cair do céu ----------
  async drop(pack, rest = []) {
    const g = this.game;
    g.setMode('pack');
    this.phase = 'dropping';
    this.pack = pack;
    this.roll(pack);
    const P = createPack(pack);
    this.P = P;
    const grp = P.group;
    const start = new THREE.Vector3(LAND.x, 2.15, LAND.z);
    grp.position.copy(start);
    grp.scale.setScalar(0.001);
    grp.rotation.set(0.6, 0.4, 0.3);
    g.scene.add(grp);

    // portal no "céu"
    const portal = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pack.colors[0]).multiplyScalar(3), transparent: true, opacity: 0.95 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.008, 12, 64), ringMat);
    ring.rotation.x = Math.PI / 2;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.16, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(pack.colors[1]).multiplyScalar(1.6), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    disc.rotation.x = Math.PI / 2;
    const beamMat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(pack.colors[0]).multiplyScalar(1.6) }, opacity: { value: 0 }, time: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec3 n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 color; uniform float opacity; uniform float time; varying vec2 vUv; varying float vF; void main(){ float edge = pow(vF, 2.5); float v = smoothstep(0.0, 0.35, vUv.y) * (0.75 + 0.25 * sin(vUv.y * 40.0 - time * 6.0)); gl_FragColor = vec4(color * edge * v * opacity, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    this.beamMat = beamMat;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.15 - DESK_Y, 32, 1, true), beamMat);
    beam.position.y = -(2.15 - DESK_Y) / 2;
    portal.add(ring, disc, beam);
    portal.position.copy(start).add(new THREE.Vector3(0, 0.05, 0));
    portal.scale.setScalar(0.001);
    g.scene.add(portal);
    this.portal = portal;

    // câmera olha para cima
    g.rig.setInfluence(0.25, 0.6);
    g.rig.goTo({ ...POSES.desk, pitch: 0.36 }, 1.0, 'power2.inOut');
    sfx.magic();
    await wait(500);
    gsap.to(portal.scale, { x: 1, y: 1, z: 1, duration: 0.7, ease: 'back.out(1.8)' });
    gsap.to(ring.rotation, { z: Math.PI * 4, duration: 4, ease: 'none' });
    gsap.to(beamMat.uniforms.opacity, { value: 0.5, duration: 0.6, delay: 0.3 });
    g.particles.emit({ position: start, count: 60, colors: pack.colors, speed: 0.6, gravity: 0, life: 1.2, size: 0.012, drag: 2, shape: 1 });
    await wait(700);
    gsap.to(grp.scale, { x: 1, y: 1, z: 1, duration: 0.45, ease: 'power2.out' });
    sfx.whoosh(0.3, 0.7);
    // queda física
    gsap.to(g.rig.pose, { pitch: POSES.desk.pitch, duration: 1.25, ease: 'power2.inOut', delay: 0.15 });
    const pileDone = rest.length ? wait(250).then(() => this.dropPile(rest)) : null;
    await this.fall(grp);
    gsap.to(portal.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.5, ease: 'back.in(2)', delay: 0.2, onComplete: () => portal.removeFromParent() });
    gsap.to(beamMat.uniforms.opacity, { value: 0, duration: 0.6 });
    g.rig.setInfluence(1, 1);
    await pileDone;
    this.waitOnDesk(P, rest.length ? `Clique no pacote · mais ${rest.length} na pilha` : 'Clique no pacote');
  }

  waitOnDesk(P, text) {
    const g = this.game, grp = P.group;
    this.phase = 'onDesk';
    hint(text);
    this.packItem = g.interaction.add(grp, {
      label: 'pegar',
      onHover: (on) => {
        gsap.to(grp.position, { y: LAND.y + 0.012 + (on ? 0.02 : 0), duration: 0.35, ease: 'power2.out' });
        gsap.to(P.tearGlow.material, { opacity: on ? 0.5 : 0, duration: 0.3 });
      },
      onClick: () => this.pickUp(),
    });
  }

  roll(pack) {
    const list = [];
    const seenNow = new Set();
    for (let i = 0; i < pack.cards; i++) {
      const rarity = rollRarity(Math.random, pack, i === pack.cards - 1);
      const variant = rollVariant(Math.random, pack);
      const pool = BY_RARITY[rarity];
      const card = pool[Math.floor(Math.random() * pool.length)];
      const isNew = !ownsAny(card.id) && !seenNow.has(card.id);
      seenNow.add(card.id);
      list.push({ card, variant, isNew, level: hypeLevel(rarity, variant), score: effectiveScore(rarity, variant) });
    }
    list.sort((a, b) => a.score - b.score);
    for (const r of list) addCard(r.card.id, r.variant);
    this.consumePending(pack);
    state.stats.packs++;
    save();
    this.results = list;
  }

  fall(grp, restY = LAND.y + 0.012, colors = null) {
    return new Promise((resolve) => {
      let v = 0;
      let y = grp.position.y;
      const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, (Math.random() - 0.5) * 0.5));
      const startQ = grp.quaternion.clone();
      const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4);
      let bounces = 0;
      let wob = 0;
      let landed = false;
      const startY = y;
      const tick = (dt) => {
        dt = Math.min(dt, 1 / 30);
        v -= 5.4 * dt;
        y += v * dt;
        if (y <= restY) {
          y = restY;
          if (!landed) {
            landed = true;
            this.onImpact(grp.position, colors);
          }
          if (Math.abs(v) > 0.25 && bounces < 3) {
            v = -v * 0.32;
            bounces++;
            wob = 0.18 / bounces;
            if (bounces > 1) sfx.thud();
          } else {
            v = 0;
          }
        }
        grp.position.y = y;
        const fallT = Math.min(1, (startY - y) / (startY - restY));
        const q = startQ.clone().slerp(flatQ, 1 - Math.pow(1 - fallT, 2.2));
        if (!landed) {
          const extra = new THREE.Quaternion().setFromEuler(new THREE.Euler(spin.x * (1 - fallT) * 0.2, spin.y * (1 - fallT) * 0.3, spin.z * (1 - fallT) * 0.2));
          q.multiply(extra);
        }
        wob *= Math.exp(-dt * 5);
        const t = performance.now() / 1000;
        q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(t * 18) * wob, 0, Math.cos(t * 15) * wob)));
        grp.quaternion.copy(q);
        if (landed && v === 0 && wob < 0.002) {
          this.game.offTick(tick);
          grp.quaternion.copy(flatQ);
          resolve();
        }
      };
      this.game.onTick(tick);
    });
  }

  onImpact(pos, colors = null) {
    const g = this.game;
    sfx.thud();
    g.rig.shake(0.006, 0.4);
    g.particles.ring({ position: pos.clone().add(new THREE.Vector3(0, 0.005, 0)), count: 48, radius: 0.05, speed: 0.35, color: '#fff3d8', size: 0.008, life: 0.7 });
    g.particles.emit({ position: pos, count: 30, colors: colors || this.pack.colors, speed: 0.5, gravity: -1.2, life: 0.9, size: 0.008, shape: 1 });
  }

  // ---------- 2. pegar ----------
  pickUp() {
    if (this.phase !== 'onDesk') return;
    const g = this.game;
    this.phase = 'lifting';
    g.interaction.remove(this.packItem);
    hint('');
    sfx.whoosh(0.2, 0.6);
    const grp = this.P.group;
    gsap.killTweensOf(grp.position);
    this.hand.attach(grp);
    g.rig.setInfluence(0.22, 1);
    const tl = gsap.timeline({ onComplete: () => this.tearReady() });
    tl.to(grp.position, { x: 0, y: -0.004, z: -0.255, duration: 1.1, ease: 'power3.inOut' }, 0);
    tl.to(grp.quaternion, { x: 0, y: 0, z: 0, w: 1, duration: 1.1, ease: 'power3.inOut', onUpdate: () => grp.quaternion.normalize() }, 0);
  }

  tearReady() {
    const g = this.game;
    this.phase = 'tear';
    this.tearProgress = 0;
    hint('Arraste para rasgar');
    g.interaction.defaultCursor = 'tear';
    g.interaction.defaultLabel = 'rasgar';
    g.interaction.setHover(null);
    this.glowTween = gsap.to(this.P.tearGlow.material, { opacity: 0.7, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    let lastX = null, moved = 0, lastSound = 0;
    // O rasgo segue o caminho do mouse: o avanço vem do arrasto na horizontal e a
    // altura de cada trecho vem de onde o ponteiro está sobre o pacote.
    this.tearPath = [];
    g.interaction.dragHandlers = {
      down: (e) => { lastX = e.clientX; moved = 0; this.tearPath.length || this.tearPath.push([-PACK.w / 2, this.pointerTearY(e)]); },
      move: (e) => {
        if (lastX === null || this.phase !== 'tear') return;
        const dx = Math.abs(e.clientX - lastX);
        lastX = e.clientX;
        moved += dx;
        if (moved > 6 && this.glowTween) { this.glowTween.kill(); this.glowTween = null; gsap.to(this.P.tearGlow.material, { opacity: 0, duration: 0.2 }); }
        const inc = dx / (innerWidth * 0.32);
        this.setTear(this.tearProgress + inc, false, this.pointerTearY(e));
        if (this.tearProgress - lastSound > 0.07) {
          lastSound = this.tearProgress;
          sfx.tear(Math.min(1.5, 0.6 + dx / 20));
        }
      },
      up: () => {
        if (this.phase === 'tear' && moved < 6) this.autoTear();
        lastX = null;
      },
    };
  }

  autoTear() {
    this.phase = 'autotear';
    const o = { p: this.tearProgress };
    gsap.to(o, {
      p: 1, duration: 0.75, ease: 'power2.in',
      onUpdate: () => {
        this.setTear(o.p, true);
        if (Math.random() < 0.35) sfx.tear(0.8);
      },
    });
  }

  // Altura (local do pacote) onde o ponteiro cruza o plano do pacote, presa numa faixa perto do topo.
  pointerTearY(e) {
    const g = this.game, grp = this.P.group;
    const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, g.camera);
    grp.updateMatrixWorld();
    const n = new THREE.Vector3(0, 0, 1).transformDirection(grp.matrixWorld);
    const o = new THREE.Vector3().setFromMatrixPosition(grp.matrixWorld);
    const hit = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, o), new THREE.Vector3());
    const last = this.tearPath?.at(-1)?.[1] ?? PACK.tearY;
    if (!hit) return last;
    const y = grp.worldToLocal(hit).y;
    return Math.min(PACK.tearY + TEAR_UP, Math.max(PACK.tearY - TEAR_DOWN, y));
  }

  // Linha do rasgo como função de x: segmentos entre os pontos do caminho; depois do último, reto.
  tearCut() {
    const pts = this.tearPath;
    if (!pts?.length) return () => PACK.tearY;
    return (x) => {
      if (x <= pts[0][0]) return pts[0][1];
      for (let i = 1; i < pts.length; i++) {
        if (x <= pts[i][0]) {
          const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
          return y0 + (y1 - y0) * ((x - x0) / Math.max(1e-6, x1 - x0));
        }
      }
      return pts[pts.length - 1][1];
    };
  }

  setTear(p, auto = false, py = undefined) {
    if (this.phase !== 'tear' && !auto) return;
    p = Math.min(1, p);
    const fx = -PACK.w / 2 + p * PACK.w;
    const path = (this.tearPath ||= []);
    if (!path.length) path.push([-PACK.w / 2, py ?? PACK.tearY]);
    const [lx, ly] = path[path.length - 1];
    if (fx - lx > 0.0025 || p >= 1) {
      // suaviza a mão e deixa a borda irregular como papel rasgado
      let ty = py === undefined ? ly + Math.sin(fx * 260) * 0.0012 : ly + (py - ly) * 0.55;
      ty += (Math.random() - 0.5) * 0.0014;
      ty = Math.min(PACK.tearY + TEAR_UP, Math.max(PACK.tearY - TEAR_DOWN, ty));
      path.push([p >= 1 ? PACK.w / 2 : fx, ty]);
      this.P.setCut(this.tearCut());
    }
    this.tearProgress = p;
    const sp = this.P.stripPivot;
    sp.rotation.z = -p * 0.55;
    sp.rotation.x = -p * 0.25;
    sp.position.z = p * 0.004;
    const wp = new THREE.Vector3(fx, this.tearCut()(fx), PACK.puff * 0.6);
    this.P.group.localToWorld(wp);
    if (Math.random() < 0.6) this.game.particles.emit({ position: wp, count: 2, colors: [...this.pack.colors, '#ffffff'], speed: 0.25, gravity: -0.6, life: 0.7, size: 0.004, shape: 2, drag: 1 });
    this.P.group.position.x = Math.sin(p * 40) * 0.0012 * (1 - p);
    if (p >= 1) this.completeTear();
  }

  // ---------- 3. rasgou! ----------
  async completeTear() {
    if (this.phase === 'opened') return;
    const g = this.game;
    this.phase = 'opened';
    g.interaction.dragHandlers = null;
    g.interaction.defaultCursor = 'default';
    g.interaction.defaultLabel = '';
    g.interaction.setHover(null);
    this.glowTween?.kill();
    this.P.tearGlow.material.opacity = 0;
    hint('');
    sfx.rip();
    g.rig.shake(0.004, 0.3);
    const sp = this.P.stripPivot;
    this.hand.attach(sp);
    gsap.to(sp.position, { x: '+=0.12', y: '+=0.09', z: '+=0.03', duration: 0.9, ease: 'power2.out' });
    gsap.to(sp.rotation, { z: -2.8, x: -1.2, y: 0.8, duration: 0.9, ease: 'power2.out' });
    gsap.to(sp.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.5, delay: 0.5, ease: 'power2.in', onComplete: () => sp.removeFromParent() });
    const wp = new THREE.Vector3(0, this.tearCut()(0), 0);
    this.P.group.localToWorld(wp);
    g.particles.emit({ position: wp, count: 40, colors: [...this.pack.colors, '#ffffff'], speed: 0.4, gravity: -0.8, life: 1, size: 0.005, shape: 2, box: new THREE.Vector3(PACK.w, 0.005, 0.01) });
    await wait(250);
    await this.cardsOut();
  }

  async cardsOut() {
    const g = this.game;
    const grp = this.P.group;
    this.cards = this.results.map((r, i) => {
      const c3 = new Card3D(r.card, r.variant);
      c3.group.rotation.y = Math.PI; // verso para a câmera
      c3.group.position.set(0, -0.03, (this.results.length - i) * 0.0012 - 0.004);
      grp.add(c3.group);
      return { ...r, c3, revealed: false };
    });
    sfx.slide();
    // brilho saindo do pacote se houver carta boa
    const best = this.results[this.results.length - 1];
    if (best.level >= 3) {
      const wp = new THREE.Vector3(0, PACK.tearY, 0);
      grp.localToWorld(wp);
      g.particles.emit({ position: wp, count: 50, color: rarityColor(best.card.rarity), speed: 0.3, dir: new THREE.Vector3(0, 0.5, 0.1), spread: 0.5, gravity: 0.2, life: 1.4, size: 0.008, shape: 1 });
    }
    const tl = gsap.timeline();
    this.cards.forEach((c, i) => {
      tl.to(c.c3.group.position, { y: 0.115 + i * 0.002, duration: 0.85, ease: 'power3.out' }, i * 0.05);
    });
    await tl;
    // move cartas para a mão; pacote cai
    this.cards.forEach((c) => this.hand.attach(c.c3.group));
    gsap.to(grp.position, { y: '-=0.28', duration: 0.9, ease: 'power3.in' });
    gsap.to(grp.rotation, { x: 0.6, z: 0.3, duration: 0.9, ease: 'power2.in', onComplete: () => { grp.removeFromParent(); this.P.dispose(); } });
    const tl2 = gsap.timeline();
    this.cards.forEach((c, i) => {
      const z = STACK_Z - i * 0.0028;
      tl2.to(c.c3.group.position, { x: 0, y: 0.005, z, duration: 0.9, ease: 'power3.inOut' }, 0);
      tl2.to(c.c3.group.rotation, { x: 0, y: Math.PI, z: (i % 2 ? 1 : -1) * 0.012, duration: 0.9, ease: 'power3.inOut' }, 0);
    });
    await tl2;
    this.index = 0;
    this.phase = 'reveal';
    this.busy = false;
    hint(`Clique para revelar · ${this.cards.length} cartas`);
    g.interaction.defaultCursor = 'reveal';
    g.interaction.defaultLabel = '';
    g.interaction.onEmptyClick = () => this.advance();
    g.interaction.setHover(null);
  }

  // ---------- 4. revelar ----------
  async advance() {
    if (this.phase !== 'reveal' || this.busy) return;
    const cur = this.cards[this.index];
    if (!cur) return;
    this.busy = true;
    hint('');
    if (!cur.revealed) {
      await this.reveal(cur);
      cur.revealed = true;
      this.busy = false;
      return;
    }
    // envia a carta revelada para a fileira de baixo
    this.chipOff?.();
    sfx.swoosh();
    const n = this.cards.length;
    const slotX = (this.index - (n - 1) / 2) * 0.034;
    const grp = cur.c3.group;
    gsap.to(grp.position, { x: slotX, y: -0.118, z: -0.3, duration: 0.65, ease: 'power3.inOut' });
    gsap.to(grp.scale, { x: 0.3, y: 0.3, z: 0.3, duration: 0.65, ease: 'power3.inOut' });
    gsap.to(grp.rotation, { x: 0, y: 0, z: 0, duration: 0.65, ease: 'power3.inOut' });
    gsap.to(this.rays.material.uniforms.opacity, { value: 0, duration: 0.5 });
    cur.c3.glow = cur.card.rarity >= 13 ? 0.35 : 0;
    this.index++;
    if (this.index >= n) {
      await wait(450);
      this.summary();
      return;
    }
    // próxima carta avança um pouco
    const next = this.cards[this.index];
    gsap.to(next.c3.group.position, { z: STACK_Z + 0.004, duration: 0.5, ease: 'power2.out' });
    await wait(260);
    this.busy = false;
  }

  async reveal(c) {
    const g = this.game;
    const grp = c.c3.group;
    const lvl = c.level;
    const col = rarityColor(c.card.rarity);
    const R = RARITIES[c.card.rarity];
    this.rays.material.uniforms.color.value.set(col);
    const center = () => {
      const v = new THREE.Vector3();
      grp.getWorldPosition(v);
      return v;
    };
    // ---------- antecipação ----------
    if (lvl >= 2) {
      c.c3.backMat.emissive.set(col);
      c.c3.backMat.emissiveIntensity = 0;
      gsap.to(c.c3.backMat, { emissiveIntensity: lvl >= 3 ? 0.9 : 0.5, duration: 0.8, ease: 'power2.in' });
    }
    if (lvl === 2) {
      sfx.charge(0.8);
      await gsap.to(grp.position, { z: STACK_Z + 0.03, duration: 0.8, ease: 'power2.inOut' });
    } else if (lvl === 3) {
      sfx.riser(1.5);
      duckMusic(0.2, 4);
      gsap.to(g.post.state, { vig: 0.9, duration: 1.2 });
      this.dim(0.65, 1.2);
      const shake = { a: 0 };
      gsap.to(shake, { a: 0.006, duration: 1.5, ease: 'power2.in', onUpdate: () => { grp.position.x = (Math.random() - 0.5) * shake.a; grp.position.y = 0.005 + (Math.random() - 0.5) * shake.a; } });
      const iv = setInterval(() => g.particles.emit({ position: center(), count: 6, color: col, speed: 0.15, gravity: 0.3, life: 0.8, size: 0.006, box: new THREE.Vector3(0.12, 0.15, 0.01), shape: 1 }), 60);
      await gsap.to(grp.position, { z: STACK_Z + 0.04, duration: 1.5, ease: 'power2.inOut' });
      clearInterval(iv);
    } else if (lvl >= 4) {
      letterbox(true);
      duckMusic(0.05, lvl === 5 ? 9 : 6);
      this.dim(lvl === 5 ? 1 : 0.92, 1.0);
      gsap.to(g.post.state, { vig: 1.1, duration: 1.2 });
      if (lvl === 5) gsap.to(g.post.state, { bright: -0.25, duration: 1.4 });
      sfx.heartbeat();
      await wait(900);
      sfx.heartbeat();
      if (lvl === 5) {
        await wait(1000);
        sfx.heartbeat();
        await wait(1300);
      } else await wait(700);
      sfx.riser(lvl === 5 ? 2.4 : 1.8);
      const riseDur = lvl === 5 ? 2.4 : 1.8;
      gsap.to(g.post.state, { chroma: 0.003, duration: riseDur, ease: 'power2.in' });
      g.rig.shake(0.002, riseDur);
      const iv = setInterval(() => {
        const p = center();
        g.particles.emit({ position: p, count: lvl === 5 ? 14 : 8, colors: [col, '#ffffff', R.color2], speed: 0.35, gravity: 0.15, life: 1.0, size: 0.008, box: new THREE.Vector3(0.3, 0.3, 0.05), drag: 0.5, shape: 1 });
        if (Math.random() < 0.25) { sfx.zap(); flash(col, 0.15, 0.25); }
      }, 70);
      const spin = { r: 0 };
      gsap.to(grp.position, { z: STACK_Z + 0.05, y: 0.012, duration: riseDur, ease: 'power2.inOut' });
      await gsap.to(spin, { r: 1, duration: riseDur, ease: 'power2.in', onUpdate: () => { grp.rotation.z = Math.sin(spin.r * 30) * 0.03 * spin.r; } });
      clearInterval(iv);
      grp.rotation.z = 0;
      flash(lvl === 5 ? '#ffffff' : col, lvl === 5 ? 1 : 0.7, lvl === 5 ? 1.6 : 1.0);
    }

    // ---------- virada ----------
    const flipDur = [0.45, 0.5, 0.6, 0.75, 0.9, 1.0][lvl];
    sfx.flip();
    const tl = gsap.timeline();
    tl.to(grp.position, { z: STACK_Z + 0.07, y: 0.008, duration: flipDur, ease: 'power3.out' }, 0);
    tl.to(grp.rotation, { y: lvl >= 3 ? -Math.PI * 2 : 0, duration: flipDur, ease: lvl >= 3 ? 'power3.out' : 'power2.inOut' }, 0);
    tl.to(grp.rotation, { x: -0.18, duration: flipDur * 0.5, ease: 'sine.out', yoyo: true, repeat: 1 }, 0);
    if (lvl >= 2) gsap.to(c.c3.backMat, { emissiveIntensity: 0, duration: 0.4 });
    await wait(flipDur * 550);

    // ---------- explosão / celebração ----------
    const p = center();
    const label = rarityLabel(c.card.rarity, c.variant);
    if (c.variant > 0 && lvl < 2) sfx.sparkle(8);
    if (lvl === 0) {
      if (c.variant > 0) g.particles.emit({ position: p, count: 25, colors: ['#ffffff', col], speed: 0.25, gravity: 0, life: 0.7, size: 0.006, shape: 1 });
    } else if (lvl === 1) {
      sfx.chime(880);
      g.particles.emit({ position: p, count: 45, colors: [col, '#ffffff'], speed: 0.35, gravity: -0.2, life: 0.9, size: 0.007, shape: 'mix' });
    } else if (lvl === 2) {
      sfx.fanfare(523);
      g.post.pulse({ bloom: 1.8, chroma: 0, dur: 1 });
      gsap.fromTo(this.rays.material.uniforms.opacity, { value: 0 }, { value: 0.55, duration: 0.5 });
      g.particles.emit({ position: p, count: 110, colors: [col, R.color2, '#ffffff'], speed: 0.55, gravity: -0.3, life: 1.2, size: 0.008, shape: 'mix' });
      hypeText(c.card.rarity >= 5 ? R.name.toUpperCase() + '!' : R.name.toUpperCase(), { color: col, level: 2, dur: 1.2 });
    } else {
      sfx.boom();
      sfx.fanfare(lvl >= 4 ? 392 : 523);
      setTimeout(() => sfx.chime(1046), 300);
      g.rig.shake(lvl === 3 ? 0.012 : lvl === 4 ? 0.02 : 0.03, 1.0);
      g.post.pulse({ bloom: lvl === 5 ? 6 : 4, chroma: lvl >= 4 ? 0.008 : 0.003, dur: 1.6 });
      gsap.to(g.post.state, { vig: 0.55, bright: 0, duration: 1.5, delay: 0.3 });
      gsap.fromTo(this.rays.material.uniforms.opacity, { value: 0 }, { value: lvl >= 4 ? 1 : 0.8, duration: 0.4 });
      this.rays.scale.setScalar(0.4);
      gsap.to(this.rays.scale, { x: lvl >= 4 ? 0.85 : 0.65, y: lvl >= 4 ? 0.85 : 0.65, duration: 0.8, ease: 'power3.out' });
      this.shock.visible = true;
      this.shock.material.uniforms.color.value.set(col);
      this.shock.scale.setScalar(lvl >= 4 ? 0.9 : 0.6);
      gsap.fromTo(this.shock.material.uniforms.progress, { value: 0 }, { value: 1, duration: 1.0, ease: 'power2.out', onComplete: () => (this.shock.visible = false) });
      const count = lvl === 3 ? 260 : lvl === 4 ? 420 : 600;
      g.particles.emit({ position: p, count, colors: [col, R.color2, '#ffffff', '#ffd23d'], speed: lvl >= 4 ? 1.1 : 0.8, gravity: -0.5, life: 1.8, size: 0.009, shape: 'mix', drag: 1.2 });
      // confete caindo
      const conf = () => g.particles.emit({ position: p.clone().add(new THREE.Vector3(0, 0.25, 0)), count: 60, colors: ['#ff4d6a', '#ffd23d', '#4dd2ff', '#7aff6a', '#ff7ad0', col], speed: 0.6, dir: new THREE.Vector3(0, 0.3, 0), spread: 1, gravity: -0.6, life: 2.5, size: 0.007, shape: 2, drag: 1.8 });
      conf();
      if (lvl >= 4) { setTimeout(conf, 400); setTimeout(conf, 900); }
      const odds = oddsOneIn(c.card.rarity, c.variant, this.pack);
      hypeText(label.toUpperCase() + '!', { color: col, level: lvl, sub: `${c.card.name} · 1 em ${formatOdds(odds)} cartas`, dur: lvl >= 4 ? 3.2 : 2.2 });
      if (lvl >= 4) {
        // luzes do quarto voltam na cor da raridade
        const lamp = g.room.lamp;
        const orig = lamp.color.clone();
        lamp.color.set(col);
        gsap.to(lamp.color, { r: orig.r, g: orig.g, b: orig.b, duration: 4, delay: 1.5 });
        c.c3.glow = 1;
        gsap.to(c.c3, { glow: 0.5, duration: 3, delay: 1 });
      }
      this.dim(0, 1.4, 0.5);
      letterbox(false);
      bus.emit('big-pull', c);
    }
    if (lvl >= 1 || c.variant > 0 || c.isNew) {
      const parts = [label];
      if (c.isNew) parts.unshift('NOVA!');
      this.chipOff = chip(parts.join(' · '), col);
    }
    checkAchievements();
    await wait(lvl >= 3 ? 900 : 150);
    hint(this.index < this.cards.length - 1 ? 'Clique para a próxima' : 'Clique para continuar');
  }

  dim(v, dur, delay = 0) {
    const room = this.game.room;
    const o = { v: room._dimV ?? 0 };
    room.dimmed = v > 0.01;
    gsap.to(o, { v, duration: dur, delay, ease: 'power2.inOut', onUpdate: () => { room._dimV = o.v; room.setDim(o.v); } });
  }

  // ---------- 5. resumo ----------
  summary() {
    const g = this.game;
    this.phase = 'summary';
    g.interaction.onEmptyClick = null;
    g.interaction.defaultCursor = 'default';
    g.interaction.setHover(null);
    hint('Clique numa carta para ver de perto ou expor');
    const n = this.cards.length;
    this.cards.forEach((c, i) => {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      const grp = c.c3.group;
      const x = t * Math.min(0.28, n * 0.042);
      gsap.to(grp.position, { x, y: 0.006 - Math.abs(t) * 0.02, z: -0.3 - Math.abs(t) * 0.01 + i * 0.0015, duration: 0.8, ease: 'power3.inOut', delay: i * 0.04 });
      gsap.to(grp.scale, { x: 0.62, y: 0.62, z: 0.62, duration: 0.8, ease: 'power3.inOut', delay: i * 0.04 });
      gsap.to(grp.rotation, { z: -t * 0.25, duration: 0.8, ease: 'power3.inOut', delay: i * 0.04 });
      c.item = g.interaction.add(grp, {
        label: 'carta',
        onHover: (on) => {
          c.c3.hover = on ? 1 : 0;
          gsap.to(grp.position, { y: 0.006 - Math.abs(t) * 0.02 + (on ? 0.02 : 0), duration: 0.3, ease: 'power2.out' });
        },
        onClick: (e) => this.exposeMenu(c, e),
      });
    });
    const newCount = this.results.filter((r) => r.isNew).length;
    const total = this.results.reduce((s, r) => s + cardValue(r.card.rarity, r.variant), 0);
    const panel = h('div', { class: 'summary-panel' },
      h('div', { class: 'sum-stats' },
        h('span', {}, h('b', {}, newCount), ' novas'),
        h('span', {}, h('b', {}, fmt(total)), ' em valor'),
      ),
      h('button', { class: 'big-btn', onclick: () => this.storeAll() }, icon3d('book', 22, 'i3d inl'), 'Guardar no álbum'),
    );
    $('#overlay-layer').append(panel);
    gsap.fromTo(panel, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out', delay: 0.4 });
    this.panel = panel;
  }

  exposeMenu(c, e) {
    if (this.phase !== 'summary') return;
    document.querySelector('.expose-menu')?.remove();
    const key = keyOf(c.card.id, c.variant);
    const close = () => menu.remove();
    const go = (where) => {
      close();
      this.game.interaction.remove(c.item);
      this.cards = this.cards.filter((x) => x !== c);
      this.game.displays.place(key, where, c.c3);
      if (!this.cards.length) this.storeAll();
    };
    const menu = h('div', { class: 'expose-menu', style: { left: e.clientX + 'px', top: e.clientY + 'px' } },
      h('b', {}, c.card.name),
      h('button', { onclick: () => { close(); this.inspectCard(c); } }, lineIcon('zoom', 18), 'Ver de perto'),
      h('button', { onclick: () => go('desk') }, icon3d('stand', 20, 'i3d inl'), 'Expor na mesa'),
      h('button', { onclick: () => go('shelf') }, icon3d('shelf', 20, 'i3d inl'), 'Expor na estante'),
      h('button', { class: 'ghost', onclick: close }, 'Cancelar'),
    );
    document.body.append(menu);
    gsap.fromTo(menu, { opacity: 0, scale: 0.9, y: 8 }, { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: 'back.out(2)' });
  }

  // Ver uma carta revelada de perto e depois devolvê-la ao leque.
  async inspectCard(c) {
    if (this.phase !== 'summary') return;
    const g = this.game, grp = c.c3.group;
    this.phase = 'inspecting';
    hint('');
    const back = { p: grp.position.clone(), r: grp.rotation.clone(), s: grp.scale.x };
    if (this.panel) gsap.to(this.panel, { opacity: 0, y: 20, duration: 0.3 });
    c.c3.hover = 0;
    sfx.whoosh(0.15, 0.5);
    gsap.to(grp.scale, { x: 1, y: 1, z: 1, duration: 0.7, ease: 'power3.inOut' });
    gsap.to(grp.rotation, { x: 0, y: 0, z: 0, duration: 0.7, ease: 'power3.inOut' });
    await gsap.to(grp.position, { x: 0, y: 0, z: -0.2, duration: 0.7, ease: 'power3.inOut' });
    const restoreTex = useHiRes(c.c3);
    const stop = inspectControls(g, c.c3, { x: 0, y: 0, z: -0.2 });
    const bar = h('div', { class: 'summary-panel' },
      h('p', { class: 'muted', style: { margin: '0 0 10px' } }, 'Arraste para girar · roda do mouse aproxima · duplo clique centraliza'),
      h('button', { class: 'big-btn', onclick: () => close() }, 'Voltar'),
    );
    $('#overlay-layer').append(bar);
    gsap.fromTo(bar, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' });
    const onKey = (e) => e.key === 'Escape' && close();
    addEventListener('keydown', onKey);
    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      removeEventListener('keydown', onKey);
      stop();
      restoreTex();
      gsap.to(bar, { opacity: 0, y: 20, duration: 0.25, onComplete: () => bar.remove() });
      gsap.to(grp.scale, { x: back.s, y: back.s, z: back.s, duration: 0.6, ease: 'power3.inOut' });
      gsap.to(grp.rotation, { x: back.r.x, y: back.r.y, z: back.r.z, duration: 0.6, ease: 'power3.inOut', overwrite: 'auto' });
      await gsap.to(grp.position, { x: back.p.x, y: back.p.y, z: back.p.z, duration: 0.6, ease: 'power3.inOut', overwrite: 'auto' });
      if (this.panel) gsap.to(this.panel, { opacity: 1, y: 0, duration: 0.3 });
      this.phase = 'summary';
      hint('Clique numa carta para ver de perto ou expor');
    };
  }

  async storeAll() {
    if (this.phase !== 'summary') return;
    const g = this.game;
    this.phase = 'storing';
    hint('');
    document.querySelector('.expose-menu')?.remove();
    if (this.panel) gsap.to(this.panel, { y: 30, opacity: 0, duration: 0.35, ease: 'power2.in', onComplete: () => this.panel?.remove() });
    const albumPos = g.album.worldPos();
    g.rig.setInfluence(1, 1);
    this.cards.forEach((c, i) => {
      g.interaction.remove(c.item);
      const grp = c.c3.group;
      g.scene.attach(grp);
      const delay = i * 0.08;
      const tl = gsap.timeline({ delay, onComplete: () => c.c3.dispose() });
      const mid = grp.position.clone().lerp(albumPos, 0.5).add(new THREE.Vector3(0, 0.12, 0));
      tl.to(grp.position, { x: mid.x, y: mid.y, z: mid.z, duration: 0.35, ease: 'power2.out' });
      tl.to(grp.position, { x: albumPos.x, y: albumPos.y + 0.02, z: albumPos.z, duration: 0.4, ease: 'power2.in' });
      tl.to(grp.scale, { x: 0.25, y: 0.25, z: 0.25, duration: 0.75, ease: 'power2.in' }, 0);
      tl.to(grp.rotation, { x: -Math.PI / 2, y: 0, z: 0.3, duration: 0.75, ease: 'power2.inOut' }, 0);
      setTimeout(() => sfx.swoosh(), delay * 1000 + 300);
    });
    await wait(this.cards.length * 80 + 800);
    g.album.pulse();
    this.cards = [];
    this.finish();
  }

  finish() {
    const g = this.game;
    this.phase = 'idle';
    this.chipOff?.();
    gsap.to(this.rays.material.uniforms.opacity, { value: 0, duration: 0.4 });
    checkAchievements();
    bus.emit('pack-opened', this.results);
    if (this.pile?.length) {
      setTimeout(() => this.nextFromPile(), 350);
      return;
    }
    g.setMode('idle');
    if (state.stats.packs === 1) toast('Primeiro pacote!', { sub: 'Experimente expor cartas raras na mesa', icon: 'package' });
  }

  update(dt, t) {
    const rig = this.game.rig;
    this.hand.position.set(rig.pose.x, rig.pose.y, rig.pose.z);
    rig.stableQuat(this.hand.quaternion);
    this.rays.material.uniforms.time.value = t;
    if (this.beamMat) this.beamMat.uniforms.time.value = t;
  }
}
