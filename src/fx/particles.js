// Sistema de partículas (CPU) para explosões, brilhos, rastros e confete.
import * as THREE from 'three';

const vert = /* glsl */ `
  attribute float size;
  attribute vec4 pcolor;
  attribute float shape;
  varying vec4 vColor;
  varying float vShape;
  uniform float scale;
  void main() {
    vColor = pcolor;
    vShape = shape;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = min(160.0, size * scale / max(0.05, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;
const frag = /* glsl */ `
  varying vec4 vColor;
  varying float vShape;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float a;
    if (vShape < 0.5) {
      a = smoothstep(0.5, 0.0, d);
      a = a * a;
    } else if (vShape < 1.5) {
      float cross = max(smoothstep(0.06, 0.0, abs(p.x)) * smoothstep(0.5, 0.0, abs(p.y)), smoothstep(0.06, 0.0, abs(p.y)) * smoothstep(0.5, 0.0, abs(p.x)));
      a = max(cross, smoothstep(0.18, 0.0, d));
    } else {
      a = step(abs(p.x), 0.3) * step(abs(p.y), 0.18);
    }
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor.rgb, vColor.a * a);
    #include <colorspace_fragment>
  }
`;

export class Particles {
  constructor(scene, capacity = 5000, { additive = true } = {}) {
    this.cap = capacity;
    this.n = 0;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 4);
    this.baseCol = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.baseSize = new Float32Array(capacity);
    this.shape = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.spin = new Float32Array(capacity);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('shape', new THREE.BufferAttribute(this.shape, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 300 } },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
    this.tmpColor = new THREE.Color();
  }

  setViewport(h) {
    this.mat.uniforms.scale.value = h * 0.5;
  }

  emit(o) {
    const {
      position, count = 30, color = '#ffffff', colors = null, speed = 1, spread = 1, dir = null,
      gravity = -1, life = 1, lifeVar = 0.4, size = 0.02, sizeVar = 0.5, drag = 1.5, shape = 0, box = null,
    } = o;
    for (let k = 0; k < count; k++) {
      if (this.n >= this.cap) return;
      const i = this.n++;
      const i3 = i * 3;
      let px = position.x, py = position.y, pz = position.z;
      if (box) {
        px += (Math.random() - 0.5) * box.x;
        py += (Math.random() - 0.5) * box.y;
        pz += (Math.random() - 0.5) * box.z;
      }
      this.pos[i3] = px;
      this.pos[i3 + 1] = py;
      this.pos[i3 + 2] = pz;
      // direção aleatória numa esfera, opcionalmente enviesada
      let vx = Math.random() * 2 - 1, vy = Math.random() * 2 - 1, vz = Math.random() * 2 - 1;
      const l = Math.hypot(vx, vy, vz) || 1;
      vx /= l; vy /= l; vz /= l;
      if (dir) {
        vx = dir.x + vx * spread;
        vy = dir.y + vy * spread;
        vz = dir.z + vz * spread;
      }
      const sp = speed * (0.4 + Math.random() * 0.6);
      this.vel[i3] = vx * sp;
      this.vel[i3 + 1] = vy * sp;
      this.vel[i3 + 2] = vz * sp;
      this.tmpColor.set(colors ? colors[Math.floor(Math.random() * colors.length)] : color);
      this.baseCol[i3] = this.tmpColor.r;
      this.baseCol[i3 + 1] = this.tmpColor.g;
      this.baseCol[i3 + 2] = this.tmpColor.b;
      this.baseSize[i] = size * (1 - sizeVar / 2 + Math.random() * sizeVar);
      this.maxLife[i] = this.life[i] = life * (1 - lifeVar / 2 + Math.random() * lifeVar);
      this.grav[i] = gravity;
      this.drag[i] = drag;
      this.shape[i] = shape === 'mix' ? Math.floor(Math.random() * 2) : shape;
    }
  }

  // anel que se expande num plano
  ring({ position, normal = new THREE.Vector3(0, 1, 0), count = 60, radius = 0.01, speed = 1, color = '#fff', size = 0.02, life = 0.8 }) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().normalize());
    const v = new THREE.Vector3();
    for (let k = 0; k < count; k++) {
      if (this.n >= this.cap) return;
      const a = (k / count) * Math.PI * 2;
      v.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q);
      const i = this.n;
      this.emit({ position: position.clone().addScaledVector(v, radius), count: 1, color, size, life, lifeVar: 0.1, gravity: 0, drag: 2, speed: 0, sizeVar: 0.2 });
      this.vel[i * 3] = v.x * speed;
      this.vel[i * 3 + 1] = v.y * speed;
      this.vel[i * 3 + 2] = v.z * speed;
    }
  }

  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.n--;
        this.copy(this.n, i);
        continue;
      }
      const i3 = i * 3;
      const dr = Math.exp(-this.drag[i] * dt);
      this.vel[i3] *= dr;
      this.vel[i3 + 1] = this.vel[i3 + 1] * dr + this.grav[i] * dt;
      this.vel[i3 + 2] *= dr;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      const fade = Math.min(1, t * 3) * Math.min(1, (1 - t) * 12 + 0.2);
      this.col[i * 4] = this.baseCol[i3];
      this.col[i * 4 + 1] = this.baseCol[i3 + 1];
      this.col[i * 4 + 2] = this.baseCol[i3 + 2];
      this.col[i * 4 + 3] = fade;
      this.size[i] = this.baseSize[i] * (0.5 + 0.5 * t);
      i++;
    }
    for (let k = this.n; k < Math.min(this.n + 64, this.cap); k++) this.col[k * 4 + 3] = 0;
    const g = this.geo;
    g.setDrawRange(0, this.n);
    g.attributes.position.needsUpdate = true;
    g.attributes.pcolor.needsUpdate = true;
    g.attributes.size.needsUpdate = true;
    g.attributes.shape.needsUpdate = true;
  }

  copy(from, to) {
    const f3 = from * 3, t3 = to * 3;
    for (let k = 0; k < 3; k++) {
      this.pos[t3 + k] = this.pos[f3 + k];
      this.vel[t3 + k] = this.vel[f3 + k];
      this.baseCol[t3 + k] = this.baseCol[f3 + k];
    }
    for (let k = 0; k < 4; k++) this.col[to * 4 + k] = this.col[from * 4 + k];
    this.size[to] = this.size[from];
    this.baseSize[to] = this.baseSize[from];
    this.shape[to] = this.shape[from];
    this.life[to] = this.life[from];
    this.maxLife[to] = this.maxLife[from];
    this.grav[to] = this.grav[from];
    this.drag[to] = this.drag[from];
  }
}

// Partículas ambiente do quarto (GPU, sem custo de CPU)
const ambVert = /* glsl */ `
  attribute vec4 rnd;
  uniform float time;
  uniform int kind;
  uniform vec3 boxMin;
  uniform vec3 boxSize;
  uniform float scale;
  varying float vAlpha;
  varying float vKind;
  varying float vRnd;
  void main() {
    vec3 p = position;
    float t = time;
    float a = 1.0;
    if (kind == 0) { // poeira
      p += vec3(sin(t * 0.1 + rnd.x * 20.0), sin(t * 0.07 + rnd.y * 20.0) * 0.5 - t * 0.01, cos(t * 0.08 + rnd.z * 20.0)) * 0.15;
      a = 0.35 + 0.35 * sin(t * 0.5 + rnd.w * 30.0);
    } else if (kind == 1) { // vaga-lumes
      p += vec3(sin(t * 0.4 + rnd.x * 30.0), sin(t * 0.3 + rnd.y * 30.0), cos(t * 0.35 + rnd.z * 30.0)) * 0.25;
      a = pow(max(0.0, sin(t * (0.8 + rnd.w) + rnd.x * 50.0)), 4.0);
    } else if (kind == 2) { // pétalas (caem)
      p.y -= t * (0.06 + rnd.y * 0.05);
      p.x += sin(t * 0.8 + rnd.x * 20.0) * 0.15 + t * 0.02;
      a = 0.9;
    } else if (kind == 3) { // bolhas (sobem)
      p.y += t * (0.08 + rnd.y * 0.08);
      p.x += sin(t * 1.5 + rnd.x * 20.0) * 0.04;
      a = 0.55;
    } else { // estrelas / faíscas
      p += vec3(sin(t * 0.15 + rnd.x * 20.0), cos(t * 0.12 + rnd.y * 20.0), sin(t * 0.1 + rnd.z * 20.0)) * 0.08;
      a = pow(0.5 + 0.5 * sin(t * (1.0 + rnd.w * 2.0) + rnd.x * 60.0), 6.0);
    }
    p = boxMin + mod(p - boxMin, boxSize);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    gl_PointSize = min(22.0, (kind == 2 ? 7.0 : kind == 3 ? 6.0 : kind == 1 ? 5.0 : 2.5) * (0.6 + rnd.w) * scale / max(0.1, dist) * 0.004);
    gl_Position = projectionMatrix * mv;
    vAlpha = a * smoothstep(0.35, 0.9, dist);
    vKind = float(kind);
    vRnd = rnd.x;
  }
`;
const ambFrag = /* glsl */ `
  uniform vec3 color;
  uniform vec3 color2;
  varying float vAlpha;
  varying float vKind;
  varying float vRnd;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float a;
    if (vKind > 1.5 && vKind < 2.5) {
      a = smoothstep(0.5, 0.35, length(p * vec2(1.0, 1.8)));
    } else if (vKind > 2.5 && vKind < 3.5) {
      a = smoothstep(0.5, 0.42, d) * (0.4 + smoothstep(0.3, 0.45, d));
    } else {
      a = smoothstep(0.5, 0.0, d);
      a *= a;
    }
    vec3 c = mix(color, color2, vRnd);
    gl_FragColor = vec4(c, a * vAlpha);
    #include <colorspace_fragment>
  }
`;

const KIND = { dust: 0, fireflies: 1, petals: 2, bubbles: 3, stars: 4, sparkles: 4 };

export class Ambient {
  constructor(scene, count = 700) {
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = Math.random() * 4 - 2;
      pos[i * 3 + 1] = Math.random() * 2.5 + 0.1;
      pos[i * 3 + 2] = Math.random() * 3.4 - 0.95;
      for (let k = 0; k < 4; k++) rnd[i * 4 + k] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 4));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 }, kind: { value: 0 }, scale: { value: 300 },
        boxMin: { value: new THREE.Vector3(-2.2, 0.05, -0.95) }, boxSize: { value: new THREE.Vector3(4.4, 2.6, 3.5) },
        color: { value: new THREE.Color('#ffe0b0') }, color2: { value: new THREE.Color('#ffffff') },
      },
      vertexShader: ambVert,
      fragmentShader: ambFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  setKind(kind, c1, c2) {
    this.mat.uniforms.kind.value = KIND[kind] ?? 0;
    this.mat.blending = kind === 'petals' ? THREE.NormalBlending : THREE.AdditiveBlending;
    this.mat.needsUpdate = true;
    this.mat.uniforms.color.value.set(c1);
    this.mat.uniforms.color2.value.set(c2);
  }
  update(t, h) {
    this.mat.uniforms.time.value = t;
    this.mat.uniforms.scale.value = h * 0.5;
  }
}
