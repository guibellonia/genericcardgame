// Câmera em primeira pessoa: olhar limitado pelo mouse, virar para a estante, focos e tremidas.
import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from '../world/room.js';

export const POSES = {
  desk: { x: 0, y: 1.2, z: 0.22, yaw: 0, pitch: -0.42, fov: 58 },
  shelf: { x: 0, y: 1.28, z: 0.55, yaw: Math.PI, pitch: -0.1, fov: 60 },
  battle: { x: 0, y: 1.36, z: 0.02, yaw: 0, pitch: -0.82, fov: 55 },
};

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.pose = { ...POSES.desk };
    this.look = { x: 0, y: 0 }; // offsets suavizados
    this.target = { x: 0, y: 0 };
    this.mouse = { x: 0, y: 0 };
    this.lookRange = { yaw: 0.34, pitch: 0.2 };
    this.lookInfluence = 1;
    this.shakeAmp = 0;
    this.shakeT = 0;
    this.breath = 1;
    this.calm = false;
    this.facing = 'desk';
    this.locked = false;
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    window.addEventListener('pointermove', (e) => {
      this.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      this.mouse.y = (e.clientY / innerHeight) * 2 - 1;
    });
  }

  goTo(name, dur = 1.4, ease = 'power2.inOut') {
    const p = typeof name === 'string' ? POSES[name] : name;
    if (typeof name === 'string') this.facing = name;
    // caminho mais curto de yaw
    let yaw = p.yaw;
    const d = yaw - this.pose.yaw;
    if (Math.abs(d) > Math.PI) yaw = this.pose.yaw + (d > 0 ? d - Math.PI * 2 : d + Math.PI * 2);
    return gsap.to(this.pose, { ...p, yaw, duration: dur, ease, overwrite: true });
  }

  setInfluence(v, dur = 0.8) {
    gsap.to(this, { lookInfluence: v, duration: dur, ease: 'power2.out', overwrite: 'auto' });
  }

  shake(amp = 0.01, dur = 0.5) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    gsap.to(this, { shakeAmp: 0, duration: dur, ease: 'power2.out', overwrite: 'auto' });
  }

  update(dt, t) {
    const k = 1 - Math.exp(-dt * 4.5);
    this.target.x = -this.mouse.x * this.lookRange.yaw * this.lookInfluence;
    this.target.y = -this.mouse.y * this.lookRange.pitch * this.lookInfluence;
    this.look.x += (this.target.x - this.look.x) * k;
    this.look.y += (this.target.y - this.look.y) * k;
    const p = this.pose;
    this.breath += ((this.calm ? 0 : 1) - this.breath) * k * 0.5;
    const breathe = Math.sin(t * 0.9) * 0.0025 * this.breath;
    let sx = 0, sy = 0, sr = 0;
    if (this.shakeAmp > 0.0001) {
      this.shakeT += dt * 40;
      sx = (Math.sin(this.shakeT * 1.3) + Math.sin(this.shakeT * 2.7) * 0.5) * this.shakeAmp;
      sy = (Math.cos(this.shakeT * 1.7) + Math.sin(this.shakeT * 3.1) * 0.5) * this.shakeAmp;
      sr = Math.sin(this.shakeT * 2.1) * this.shakeAmp * 0.6;
    }
    this.camera.position.set(p.x + sx * 0.3, p.y + breathe + sy * 0.3, p.z);
    this.euler.set(p.pitch + this.look.y + sy, p.yaw + this.look.x + sx, sr);
    this.camera.quaternion.setFromEuler(this.euler);
    if (Math.abs(this.camera.fov - p.fov) > 0.01) {
      this.camera.fov = p.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // ponto à frente da câmera (para segurar objetos)
  holdPoint(dist = 0.3, down = 0, right = 0, out = new THREE.Vector3()) {
    const c = this.camera;
    out.set(right, -down, -dist).applyQuaternion(c.quaternion).add(c.position);
    return out;
  }
  // quaternion "olhando para a câmera" sem o tremor do mouse (estável)
  stableQuat(out = new THREE.Quaternion()) {
    const e = new THREE.Euler(this.pose.pitch, this.pose.yaw, 0, 'YXZ');
    return out.setFromEuler(e);
  }
  stableHoldPoint(dist = 0.3, down = 0, right = 0, out = new THREE.Vector3()) {
    const q = this.stableQuat();
    out.set(right, -down, -dist).applyQuaternion(q).add(new THREE.Vector3(this.pose.x, this.pose.y, this.pose.z));
    return out;
  }
}

export { DESK_Y };
