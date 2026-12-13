// Animações de ataque geradas por carta: cada carta tem combinação única (arquétipo, cores, trajetória, impacto).
// Raridades altas ganham mais camadas; as mais raras ganham uma "cutscene".
import * as THREE from 'three';
import gsap from 'gsap';
import { ELEMENTS } from '../data/elements.js';
import { RARITIES } from '../data/rarities.js';
import { BY_ID } from '../data/catalog.js';
import { rngFrom, pick, range, irange } from '../core/rng.js';
import { sfx } from '../core/audio.js';
import { hypeText, flash, letterbox } from '../fx/hype.js';
import { POSES } from '../player/cameraRig.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const ARCHETYPES = {
  forca: ['dash', 'meteor'], fogo: ['fireball', 'wave'], gelo: ['shards', 'beam'], raio: ['lightning', 'shards'],
  agua: ['wave', 'fireball'], natureza: ['vines', 'shards'], mente: ['rings', 'beam'], sombra: ['blackhole', 'vines'],
  luz: ['beam', 'rings'], tecnologia: ['laser', 'lightning'], tempo: ['clock', 'rings'], cosmos: ['meteor', 'blackhole'],
};

export function tierOf(rarity) {
  return rarity <= 4 ? 0 : rarity <= 12 ? 1 : rarity <= 17 ? 2 : 3;
}

export function fxParams(unit) {
  const card = BY_ID.get(unit.id);
  const r = rngFrom(card.seed ^ 0x5bd1e995);
  const el = ELEMENTS[unit.el];
  const tier = tierOf(unit.rarity);
  return {
    tier,
    arch: pick(r, ARCHETYPES[unit.el]),
    c1: new THREE.Color(el.colors[0]).offsetHSL(range(r, -0.04, 0.04), 0, 0),
    c2: new THREE.Color(el.colors[1]),
    count: 1 + irange(r, 0, 1) + tier,
    arc: range(r, 0.04, 0.22),
    spin: r() < 0.5 ? 1 : -1,
    speed: range(r, 0.85, 1.25),
    size: range(r, 0.8, 1.3) * (1 + tier * 0.25),
    rarityColor: new THREE.Color(unit.rarity >= 23 ? '#ff4df0' : RARITIES[unit.rarity].color),
  };
}

const hex = (c) => '#' + c.getHexString();

function glowMat(color, k = 3, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(k), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
}

function bezier(a, c, b, t, out = new THREE.Vector3()) {
  const u = 1 - t;
  return out.set(
    u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    u * u * a.z + 2 * u * t * c.z + t * t * b.z,
  );
}

export class AttackFx {
  constructor(game, B) {
    this.game = game;
    this.B = B; // apresentação da batalha
  }
  get scene() { return this.game.scene; }
  get P() { return this.game.particles; }

  async play(ev, unit) {
    const fx = fxParams(unit);
    const g = this.game;
    const attacker = this.B.obj(unit.uid);
    const from = attacker.worldPos();
    const special = ev.kind === 'special';
    const cutscene = (fx.tier === 3 && special) || (unit.rarity >= 21);
    const focus = !cutscene && fx.tier >= 2 && special;
    const mult = special ? 1.5 : 1;

    if (cutscene) await this.cutsceneIntro(unit, ev, fx);
    else if (focus) {
      g.rig.goTo({ ...POSES.battle, x: from.x * 0.5, z: POSES.battle.z - 0.08, fov: 48 }, 0.6, 'power2.inOut');
      hypeText(special ? ELEMENTS[unit.el].abilityName.toUpperCase() : unit.name.toUpperCase(), { color: hex(fx.rarityColor), level: 2, dur: 0.6 });
    }

    // preparação: carta levanta e inclina
    sfx.charge(0.35 + fx.tier * 0.15);
    const base = attacker.base.clone();
    await gsap.to(attacker.group.position, { y: base.y + 0.03 + fx.tier * 0.01, duration: 0.3 + fx.tier * 0.06, ease: 'power2.out' });
    this.P.emit({ position: from, count: 12 + fx.tier * 14, colors: [hex(fx.c1), hex(fx.c2)], speed: 0.15, gravity: 0.2, life: 0.6, size: 0.006 * fx.size, shape: 1 });

    // entrega
    const targets = ev.hits.map((hh) => ({ hit: hh, obj: this.B.obj(hh.uid) }));
    const heals = ev.heals.map((hh) => ({ heal: hh, obj: this.B.obj(hh.uid) }));
    const statusOnly = !targets.length && !heals.length;
    if (targets.length) {
      const arch = ev.kind === 'attack' && fx.tier === 0 ? (fx.arch === 'dash' ? 'dash' : fx.arch) : fx.arch;
      await Promise.all(targets.map((t, i) => wait(i * 110).then(() => this.deliver(arch, attacker, t, fx, mult * (cutscene ? 1.8 : 1)))));
    }
    if (heals.length) await Promise.all(heals.map((hh, i) => wait(i * 90).then(() => this.healFx(attacker, hh, fx))));
    if (statusOnly || ev.ability === 'shield') {
      for (const s of ev.status) {
        if (s.s === 'shield') this.shieldFx(this.B.obj(s.uid), fx);
      }
      sfx.magic();
      await wait(500);
    }
    for (const s of ev.status) if (s.s !== 'shield') this.B.floatText(s.uid, { burn: '🔥 Queimando', freeze: '❄ Congelado', weak: '💤 Enfraquecido' }[s.s], 'status');

    await gsap.to(attacker.group.position, { y: base.y, x: base.x, z: base.z, duration: 0.35, ease: 'power2.inOut' });
    if (cutscene) await this.cutsceneOutro();
    else if (focus) g.rig.goTo('battle', 0.6);
  }

  async cutsceneIntro(unit, ev, fx) {
    const g = this.game;
    const att = this.B.obj(unit.uid);
    const p = att.worldPos();
    letterbox(true);
    g.room.setDim(0.85);
    g.post.tweenTo({ vig: 1.0 }, 0.6);
    // câmera fecha na carta
    await g.rig.goTo({ x: p.x * 0.8, y: p.y + 0.2, z: p.z + 0.26, yaw: 0, pitch: -0.62, fov: 42 }, 0.9, 'power3.inOut');
    sfx.riser(1.3);
    const col = hex(fx.rarityColor);
    hypeText(unit.name.toUpperCase(), { color: col, level: 4, sub: ev.kind === 'special' ? `✦ ${ELEMENTS[unit.el].abilityName}` : 'ATAQUE FINAL', dur: 1.1 });
    const grp = att.group;
    const base = att.base.clone();
    gsap.to(grp.position, { y: base.y + 0.09, z: base.z + 0.05, duration: 1.3, ease: 'power2.inOut' });
    gsap.to(grp.rotation, { y: grp.rotation.y + Math.PI * 2 * fx.spin, duration: 1.3, ease: 'power3.inOut' });
    const iv = setInterval(() => {
      const c = att.worldPos();
      // energia convergindo
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const pos = c.clone().add(new THREE.Vector3(Math.cos(a) * 0.18, (Math.random() - 0.5) * 0.12, Math.sin(a) * 0.18));
        const dir = c.clone().sub(pos).multiplyScalar(2.2);
        this.P.emit({ position: pos, count: 1, colors: [col, hex(fx.c1), '#ffffff'], speed: 0, gravity: 0, life: 0.45, size: 0.008, shape: 1 });
        const i3 = (this.P.n - 1) * 3;
        this.P.vel[i3] = dir.x; this.P.vel[i3 + 1] = dir.y; this.P.vel[i3 + 2] = dir.z;
        this.P.drag[this.P.n - 1] = 0;
      }
    }, 40);
    g.post.tweenTo({ chroma: 0.003, bloom: 2.2 }, 1.2, 'power2.in');
    await wait(1300);
    clearInterval(iv);
    flash(col, 0.6, 0.5);
    sfx.boom();
    g.post.tweenTo({ chroma: 0, bloom: 0.7 }, 0.8);
    await g.rig.goTo({ ...POSES.battle, fov: 50 }, 0.5, 'power2.out');
  }

  async cutsceneOutro() {
    const g = this.game;
    letterbox(false);
    const o = { v: 0.85 };
    gsap.to(o, { v: 0, duration: 1, ease: 'power2.out', onUpdate: () => g.room.setDim(o.v) });
    g.post.tweenTo({ vig: 0.55 }, 1);
    await g.rig.goTo('battle', 0.7);
  }

  async deliver(arch, attacker, { hit, obj }, fx, mult) {
    const from = attacker.worldPos();
    const to = obj.worldPos();
    const col = hex(fx.c1), col2 = hex(fx.c2);
    const n = Math.min(6, Math.round(fx.count * (mult > 1.2 ? 1.5 : 1)));
    switch (arch) {
      case 'dash': {
        sfx.whoosh(0.25, 0.3);
        const grp = attacker.group;
        const back = grp.position.clone();
        const local = grp.parent.worldToLocal(to.clone().lerp(from, 0.25));
        await gsap.to(grp.position, { x: local.x, y: local.y + 0.02, z: local.z, duration: 0.22 / fx.speed, ease: 'power3.in' });
        this.impact(obj, hit, fx, mult);
        await gsap.to(grp.position, { x: back.x, y: back.y, z: back.z, duration: 0.3, ease: 'power2.out' });
        return;
      }
      case 'fireball':
      case 'meteor': {
        const shots = [];
        for (let i = 0; i < n; i++) {
          const start = arch === 'meteor' ? to.clone().add(new THREE.Vector3((i - n / 2) * 0.04, 0.5, 0.15)) : from.clone();
          shots.push(wait(i * 120).then(() => this.projectile(start, to, { color: fx.c1, color2: fx.c2, size: 0.016 * fx.size, arc: arch === 'meteor' ? 0 : fx.arc + i * 0.02, dur: (arch === 'meteor' ? 0.35 : 0.5) / fx.speed, trail: 3 + fx.tier })));
        }
        await shots[0];
        this.impact(obj, hit, fx, mult);
        await Promise.all(shots);
        return;
      }
      case 'shards': {
        const shots = [];
        for (let i = 0; i < n + 2; i++) {
          const off = new THREE.Vector3((Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04);
          shots.push(wait(i * 60).then(() => this.projectile(from.clone().add(off), to.clone().add(off.multiplyScalar(0.4)), { color: fx.c1, color2: fx.c2, size: 0.009 * fx.size, arc: fx.arc * 0.5, dur: 0.35 / fx.speed, shard: true, trail: 1 })));
        }
        await shots[0];
        this.impact(obj, hit, fx, mult);
        await Promise.all(shots);
        return;
      }
      case 'lightning':
      case 'laser': {
        for (let i = 0; i < (arch === 'laser' ? n + 1 : 3); i++) {
          sfx.zap();
          this.bolt(from, to, fx, arch === 'laser');
          if (i === 0) this.impact(obj, hit, fx, mult);
          await wait(arch === 'laser' ? 90 : 120);
        }
        return;
      }
      case 'beam': {
        sfx.charge(0.3);
        await this.beam(from, to, fx, mult);
        this.impact(obj, hit, fx, mult);
        await wait(250);
        return;
      }
      case 'wave':
      case 'vines': {
        sfx.whoosh(0.3, 0.6);
        const steps = 18;
        const ctrl = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, fx.arc + 0.05, 0));
        const p = new THREE.Vector3();
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          bezier(from, ctrl, to, t, p);
          if (arch === 'vines') p.add(new THREE.Vector3(Math.sin(t * 18) * 0.02, Math.cos(t * 18) * 0.02, 0));
          this.P.emit({ position: p, count: 4 + fx.tier * 2, colors: [col, col2, '#ffffff'], speed: 0.08, gravity: arch === 'wave' ? -0.4 : 0, life: 0.5, size: 0.009 * fx.size, shape: arch === 'vines' ? 2 : 0 });
          await wait(16 / fx.speed);
        }
        this.impact(obj, hit, fx, mult);
        return;
      }
      case 'rings': {
        for (let i = 0; i < n; i++) {
          this.ringTravel(from, to, fx);
          sfx.magic();
          await wait(110);
        }
        await wait(260);
        this.impact(obj, hit, fx, mult);
        return;
      }
      case 'clock': {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.003, 8, 48), glowMat(fx.c1, 3));
        ring.position.copy(to);
        ring.rotation.x = -Math.PI / 2 + 0.4;
        this.scene.add(ring);
        const hand = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.05, 0.002), glowMat(fx.c2, 4));
        hand.position.y = 0.025;
        const hp = new THREE.Group();
        hp.add(hand);
        ring.add(hp);
        hp.rotation.x = Math.PI / 2;
        ring.scale.setScalar(0.01);
        sfx.magic();
        await gsap.to(ring.scale, { x: 1, y: 1, z: 1, duration: 0.3, ease: 'back.out(2)' });
        await gsap.to(hp.rotation, { y: Math.PI * 4 * fx.spin, duration: 0.6, ease: 'power2.in' });
        this.impact(obj, hit, fx, mult);
        gsap.to(ring.scale, { x: 2, y: 2, z: 2, duration: 0.3, onComplete: () => { ring.removeFromParent(); ring.geometry.dispose(); } });
        gsap.to(ring.material, { opacity: 0, duration: 0.3 });
        return;
      }
      case 'blackhole': {
        const bh = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 16), new THREE.MeshBasicMaterial({ color: '#000' }));
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.006, 8, 48), glowMat(fx.c1, 4));
        halo.rotation.x = Math.PI / 2 - 0.3;
        bh.add(halo);
        bh.position.copy(to).add(new THREE.Vector3(0, 0.08, 0));
        bh.scale.setScalar(0.01);
        this.scene.add(bh);
        sfx.charge(0.6);
        gsap.to(halo.rotation, { z: Math.PI * 6, duration: 1.2 });
        await gsap.to(bh.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'back.out(1.5)' });
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          const pos = bh.position.clone().add(new THREE.Vector3(Math.cos(a) * 0.12, Math.sin(a) * 0.06, Math.sin(a) * 0.12));
          this.P.emit({ position: pos, count: 4, colors: [col, col2], speed: 0, gravity: 0, life: 0.4, size: 0.006, shape: 1 });
          const v = bh.position.clone().sub(pos).multiplyScalar(2.5);
          for (let k = 1; k <= 4; k++) {
            const i3 = (this.P.n - k) * 3;
            this.P.vel[i3] = v.x; this.P.vel[i3 + 1] = v.y; this.P.vel[i3 + 2] = v.z;
            this.P.drag[this.P.n - k] = 0;
          }
          await wait(40);
        }
        await gsap.to(bh.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.2, ease: 'power3.in' });
        bh.removeFromParent();
        this.impact(obj, hit, fx, mult * 1.2);
        return;
      }
      default:
        this.impact(obj, hit, fx, mult);
    }
  }

  projectile(from, to, { color, color2, size, arc, dur, trail = 2, shard = false }) {
    return new Promise((resolve) => {
      const geo = shard ? new THREE.ConeGeometry(size * 0.5, size * 3, 6) : new THREE.SphereGeometry(size, 16, 12);
      const m = new THREE.Mesh(geo, glowMat(color, 4));
      const core = new THREE.Mesh(new THREE.SphereGeometry(size * 0.55, 12, 8), glowMat(new THREE.Color('#ffffff'), 3));
      if (!shard) m.add(core);
      m.position.copy(from);
      this.scene.add(m);
      const ctrl = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, arc, 0));
      const o = { t: 0 };
      const prev = from.clone();
      const ccol = '#' + color.getHexString(), ccol2 = '#' + color2.getHexString();
      sfx.whoosh(0.12, dur);
      gsap.to(o, {
        t: 1, duration: dur, ease: 'power1.in',
        onUpdate: () => {
          bezier(from, ctrl, to, o.t, m.position);
          if (shard) {
            const d = m.position.clone().sub(prev).normalize();
            if (d.lengthSq() > 0) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
          }
          prev.copy(m.position);
          this.P.emit({ position: m.position, count: trail, colors: [ccol, ccol2], speed: 0.05, gravity: 0.1, life: 0.35, size: size * 0.9, shape: 0 });
        },
        onComplete: () => {
          m.removeFromParent();
          geo.dispose();
          resolve();
        },
      });
    });
  }

  bolt(from, to, fx, straight) {
    const pts = [];
    const seg = straight ? 2 : 10;
    for (let i = 0; i <= seg; i++) {
      const p = from.clone().lerp(to, i / seg);
      if (!straight && i > 0 && i < seg) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05 + 0.02, (Math.random() - 0.5) * 0.03));
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', straight ? 0 : 0.1);
    const geo = new THREE.TubeGeometry(curve, seg * 4, straight ? 0.0025 : 0.002, 5);
    const m = new THREE.Mesh(geo, glowMat(straight ? fx.c1 : fx.c2.clone().lerp(new THREE.Color('#ffffff'), 0.4), 5));
    this.scene.add(m);
    gsap.to(m.material, { opacity: 0, duration: 0.22, ease: 'power2.in', onComplete: () => { m.removeFromParent(); geo.dispose(); m.material.dispose(); } });
  }

  async beam(from, to, fx, mult) {
    const len = from.distanceTo(to);
    const geo = new THREE.CylinderGeometry(0.008 * fx.size * mult, 0.012 * fx.size * mult, len, 16, 1, true);
    geo.translate(0, len / 2, 0);
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, glowMat(fx.c1, 3.5, 0.9));
    m.position.copy(from);
    m.lookAt(to);
    m.scale.set(0.01, 0.01, 1);
    this.scene.add(m);
    await gsap.to(m.scale, { x: 1, y: 1, duration: 0.18, ease: 'power3.out' });
    for (let i = 0; i < 5; i++) {
      this.P.emit({ position: to, count: 8, colors: ['#ffffff', '#' + fx.c2.getHexString()], speed: 0.3, gravity: 0, life: 0.4, size: 0.006, shape: 1 });
      await wait(50);
    }
    gsap.to(m.scale, { x: 0.01, y: 0.01, duration: 0.25, ease: 'power2.in', onComplete: () => { m.removeFromParent(); geo.dispose(); } });
  }

  ringTravel(from, to, fx) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0025, 8, 40), glowMat(fx.c1, 3.5));
    ring.position.copy(from);
    ring.lookAt(to);
    this.scene.add(ring);
    gsap.to(ring.position, { x: to.x, y: to.y, z: to.z, duration: 0.4, ease: 'power1.inOut' });
    gsap.to(ring.scale, { x: 2.4, y: 2.4, z: 2.4, duration: 0.4, ease: 'power1.in' });
    gsap.to(ring.material, { opacity: 0, duration: 0.2, delay: 0.3, onComplete: () => { ring.removeFromParent(); ring.geometry.dispose(); } });
  }

  impact(obj, hit, fx, mult = 1) {
    const g = this.game;
    const p = obj.worldPos();
    const col = '#' + fx.c1.getHexString();
    const big = mult > 1.3 || hit.crit;
    sfx.hit(big ? 1.4 : 1);
    g.particles.emit({ position: p, count: Math.round((25 + fx.tier * 25) * mult), colors: [col, '#' + fx.c2.getHexString(), '#ffffff'], speed: 0.4 + fx.tier * 0.15, gravity: -0.4, life: 0.7, size: 0.007 * fx.size, shape: 'mix' });
    if (fx.tier >= 1) g.particles.ring({ position: p, normal: new THREE.Vector3(0, 1, 0.4), count: 30 + fx.tier * 15, radius: 0.01, speed: 0.4 + fx.tier * 0.1, color: col, size: 0.006, life: 0.5 });
    g.rig.shake(0.002 + fx.tier * 0.002 + (big ? 0.004 : 0), 0.35);
    if (fx.tier >= 2) g.post.pulse({ bloom: 1.6 + fx.tier * 0.4, chroma: fx.tier >= 3 ? 0.004 : 0.0015, dur: 0.7 });
    obj.hitFlash();
    this.B.onHit(hit);
  }

  healFx(attacker, { heal, obj }, fx) {
    const p = obj.worldPos();
    sfx.chime(990);
    for (let i = 0; i < 3; i++) setTimeout(() => this.P.emit({ position: p.clone().add(new THREE.Vector3(0, -0.03, 0)), count: 16, colors: ['#7aff9a', '#ffffff', '#' + fx.c2.getHexString()], speed: 0.12, dir: new THREE.Vector3(0, 0.4, 0), spread: 0.4, gravity: 0.25, life: 0.9, size: 0.006, shape: 1 }), i * 120);
    this.B.floatText(heal.uid, '+' + heal.amt, 'heal');
    this.B.refreshBars();
    return wait(450);
  }

  shieldFx(obj, fx) {
    const p = obj.worldPos();
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), glowMat(fx.c1, 1.2, 0.35));
    s.position.copy(p);
    s.scale.setScalar(0.01);
    this.scene.add(s);
    gsap.to(s.scale, { x: 1, y: 1, z: 1, duration: 0.4, ease: 'back.out(2)' });
    gsap.to(s.material, { opacity: 0, duration: 0.6, delay: 0.5, onComplete: () => { s.removeFromParent(); s.geometry.dispose(); } });
    this.B.floatText(obj.unit.uid, '🛡 Escudo', 'status');
    this.B.refreshBars();
  }
}
