// Carta 3D com shader de variantes (holo, shiny, dourada, diamante) e arte animada para raridades altas.
import * as THREE from 'three';
import { cardCanvas, cardBackCanvas, artRectUV, CARD_W, CARD_H } from './cardFace.js';
import { RARITIES } from '../data/rarities.js';

export const CARD_SIZE = { w: 0.09, h: 0.09 * (CARD_H / CARD_W) };
export const sharedTime = { value: 0 };

const texCache = new Map();
function faceTexture(card, variant) {
  const key = card.id + ':' + variant;
  let t = texCache.get(key);
  if (t) {
    texCache.delete(key);
    texCache.set(key, t);
    return t;
  }
  t = new THREE.CanvasTexture(cardCanvas(card, variant));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  texCache.set(key, t);
  if (texCache.size > 70) {
    const [k, old] = texCache.entries().next().value;
    texCache.delete(k);
    old.dispose();
  }
  return t;
}

let backTex = null;
function backTexture() {
  if (backTex) return backTex;
  backTex = new THREE.CanvasTexture(cardBackCanvas());
  backTex.colorSpace = THREE.SRGBColorSpace;
  backTex.anisotropy = 8;
  return backTex;
}

const geo = new THREE.PlaneGeometry(CARD_SIZE.w, CARD_SIZE.h);

const vert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */ `
  uniform sampler2D map;
  uniform float time;
  uniform int variant;
  uniform float rarity;
  uniform float anim;
  uniform vec4 artRect;
  uniform vec3 rColor;
  uniform float glow;
  uniform float opacity;
  uniform float hover;
  uniform float light;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;

  vec3 hsv2rgb(vec3 c) {
    vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0);
    return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
  vec2 voronoi(vec2 x) {
    vec2 n = floor(x); vec2 f = fract(x);
    float md = 8.0; vec2 mc = vec2(0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash2(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) { md = d; mc = n + g; }
    }
    // distância até a borda aproximada
    float md2 = 8.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash2(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d > md + 0.0001 && d < md2) md2 = d;
    }
    return vec2(sqrt(md2) - sqrt(md), hash(mc));
  }

  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(vV);
    float facing = dot(N, V);
    vec2 tilt = (V - N * facing).xy;
    vec2 uv = vUv;
    float inArt = step(artRect.x, uv.x) * step(uv.x, artRect.z) * step(artRect.y, uv.y) * step(uv.y, artRect.w);
    vec2 suv = uv;
    vec2 size = artRect.zw - artRect.xy;
    if (anim > 0.0) {
      vec2 local = (uv - artRect.xy) / size;
      vec2 c = local - 0.5;
      float z = 1.0 - anim * 0.035 * (0.5 + 0.5 * sin(time * 1.3));
      vec2 l2 = 0.5 + c * z * 0.97 + tilt * anim * 0.04;
      l2 += anim * 0.0035 * vec2(sin(local.y * 30.0 + time * 2.0), cos(local.x * 26.0 + time * 1.7));
      if (rarity > 23.5) {
        float gl = step(0.92, hash(vec2(floor(local.y * 40.0), floor(time * 12.0))));
        l2.x += gl * 0.04 * (hash(vec2(time)) - 0.5);
      }
      suv = mix(uv, artRect.xy + clamp(l2, 0.0, 1.0) * size, inArt);
    }
    vec4 tex = texture2D(map, suv);
    if (tex.a < 0.5) discard;
    vec3 col = tex.rgb;
    if (rarity > 23.5 && inArt > 0.5) {
      col.r = texture2D(map, suv + vec2(0.004 * sin(time * 7.0), 0.0)).r;
      col.b = texture2D(map, suv - vec2(0.004 * sin(time * 5.0), 0.0)).b;
    }
    if (anim > 0.0) {
      float sweep = pow(0.5 + 0.5 * sin((uv.x * 1.2 + uv.y) * 9.0 - time * 2.5), 14.0);
      col += inArt * anim * rColor * sweep * 0.3;
      vec2 g = vec2(uv.x * 34.0, uv.y * 26.0 - time * (0.6 + anim * 1.4));
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float h = hash(id);
      float spark = step(0.88, h) * smoothstep(0.2, 0.0, length(f + vec2(sin(h * 40.0 + time) * 0.25, 0.0)));
      col += inArt * anim * spark * mix(rColor, vec3(1.0), 0.5) * 1.3;
    }
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    float frame = 1.0 - inArt;
    float ang = tilt.x * 2.5 + tilt.y * 1.8;
    if (variant == 1) {
      vec3 rb = hsv2rgb(vec3(fract(uv.x * 0.8 + uv.y * 1.2 + ang * 0.9 + time * 0.03), 0.65, 1.0));
      float stripes = 0.55 + 0.45 * sin((uv.x - uv.y) * 60.0 + ang * 12.0);
      float m = mix(0.2, 0.5, frame) * stripes;
      col = mix(col, col * 0.55 + rb * 0.75 * (0.35 + lum), m);
    } else if (variant == 2) {
      vec2 g = uv * vec2(90.0, 126.0);
      vec2 id = floor(g);
      float h = hash(id);
      float tw = pow(max(0.0, sin(h * 60.0 + ang * 22.0 + time * 3.0)), 18.0);
      float sp = step(0.78, h) * tw * smoothstep(0.5, 0.0, length(fract(g) - 0.5));
      col += sp * hsv2rgb(vec3(fract(h + ang), 0.35, 1.0)) * 1.8;
      col += hsv2rgb(vec3(fract(uv.y + ang * 0.5), 0.5, 1.0)) * 0.08;
    } else if (variant == 3) {
      vec3 g = mix(vec3(0.42, 0.28, 0.05), vec3(1.0, 0.86, 0.45), lum);
      col = mix(col, g * 1.1, mix(0.22, 0.85, frame));
      float band = pow(max(0.0, 1.0 - abs(uv.x + uv.y * 0.6 - 0.8 - ang * 1.2 - sin(time * 0.4) * 0.2) * 3.0), 3.0);
      col += band * vec3(1.0, 0.88, 0.55) * 0.55;
    } else if (variant == 4) {
      vec2 vr = voronoi(uv * vec2(8.0, 11.2));
      vec3 rb = hsv2rgb(vec3(fract(vr.y * 3.1 + ang * 1.5), 0.45, 1.0));
      float edge = smoothstep(0.04, 0.0, vr.x);
      float flash = pow(max(0.0, sin(vr.y * 50.0 + ang * 14.0 + time * 1.5)), 16.0);
      col = mix(col, col * 0.8 + rb * 0.4, mix(0.14, 0.5, frame));
      col += (rb * flash * 0.6 + edge * 0.22 * vec3(0.8, 0.95, 1.0)) * mix(0.45, 1.0, frame);
    }
    float glint = pow(max(0.0, 1.0 - abs(uv.x + uv.y * 0.3 - 0.65 - tilt.x * 3.0) * 2.2), 6.0) * 0.1;
    col += glint;
    float ed = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    col += rColor * smoothstep(0.035, 0.0, ed) * glow * (0.65 + 0.35 * sin(time * 3.0)) * 1.6;
    col = col * light + hover * 0.06;
    gl_FragColor = vec4(col, opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function hexToVec3(hex) {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
}

export class Card3D {
  constructor(card, variant, { light = 1 } = {}) {
    this.card = card;
    this.variant = variant;
    this.group = new THREE.Group();
    this.group.name = 'card';
    const R = RARITIES[card.rarity];
    const glowCol = card.rarity === 24 ? '#ffffff' : card.rarity === 23 ? '#ff4df0' : R.color;
    this.uniforms = {
      map: { value: faceTexture(card, variant) },
      time: sharedTime,
      variant: { value: variant },
      rarity: { value: card.rarity },
      anim: { value: card.anim + (variant >= 3 ? 0.15 : 0) },
      artRect: { value: new THREE.Vector4(...artRectUV(card)) },
      rColor: { value: hexToVec3(glowCol) },
      glow: { value: card.rarity >= 13 ? 0.35 : 0 },
      opacity: { value: 1 },
      hover: { value: 0 },
      light: { value: light },
    };
    if (this.uniforms.anim.value > 1) this.uniforms.anim.value = 1;
    this.frontMat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vert, fragmentShader: frag, transparent: true });
    this.front = new THREE.Mesh(geo, this.frontMat);
    this.front.position.z = 0.0004;
    this.backMat = new THREE.MeshStandardMaterial({ map: backTexture(), roughness: 0.45, metalness: 0.2, alphaTest: 0.5, transparent: true });
    this.back = new THREE.Mesh(geo, this.backMat);
    this.back.rotation.y = Math.PI;
    this.back.position.z = -0.0004;
    this.front.castShadow = this.back.castShadow = true;
    this.group.add(this.front, this.back);
    this.group.userData.card3d = this;
    this.front.userData.card3d = this;
    this.back.userData.card3d = this;
  }
  set opacity(v) {
    this.uniforms.opacity.value = v;
    this.backMat.opacity = v;
  }
  get opacity() {
    return this.uniforms.opacity.value;
  }
  set glow(v) {
    this.uniforms.glow.value = v;
  }
  get glow() {
    return this.uniforms.glow.value;
  }
  set hover(v) {
    this.uniforms.hover.value = v;
  }
  dispose() {
    this.group.removeFromParent();
    this.frontMat.dispose();
    this.backMat.dispose();
  }
}
