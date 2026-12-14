// Vista da janela: um único shader com 10 cenários (um por tema).
import * as THREE from 'three';

const frag = /* glsl */ `
  uniform float time;
  uniform int mode;
  uniform vec3 top;
  uniform vec3 bottom;
  uniform vec3 extra;
  uniform sampler2D photo;
  uniform float usePhoto;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
  float stars(vec2 uv, float density) {
    vec2 g = uv * density;
    vec2 id = floor(g);
    float h = hash(id);
    float tw = 0.6 + 0.4 * sin(time * (1.0 + h * 3.0) + h * 40.0);
    return step(0.985, h) * smoothstep(0.12, 0.0, length(fract(g) - 0.5)) * tw;
  }
  float city(vec2 uv, float scale, float seed, float height) {
    float x = floor(uv.x * scale + seed);
    float h = height * (0.3 + 0.7 * hash(vec2(x, seed)));
    return step(uv.y, h);
  }
  float windows(vec2 uv, float scale, float seed) {
    vec2 g = uv * vec2(scale * 4.0, 60.0);
    float h = hash(floor(g) + seed);
    vec2 f = fract(g);
    return step(0.62, h) * step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.7);
  }
  float snowLayer(vec2 uv, float s, float speed) {
    vec2 p = uv * s;
    p.y += time * speed;
    p.x += sin(p.y * 0.7 + time) * 0.3;
    vec2 id = floor(p);
    float h = hash(id);
    vec2 f = fract(p) - 0.5 + (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.6;
    return step(0.6, h) * smoothstep(0.12, 0.0, length(f));
  }

  void main() {
    vec2 uv = vUv;
    vec3 col = mix(bottom, top, smoothstep(0.0, 1.0, uv.y));
    if (mode == 0) { // pôr do sol + cidade
      vec2 sp = vec2(0.68, 0.42);
      float d = length((uv - sp) * vec2(1.6, 1.0));
      col += vec3(1.0, 0.85, 0.6) * smoothstep(0.12, 0.0, d) + vec3(1.0, 0.6, 0.4) * 0.35 * smoothstep(0.5, 0.0, d);
      float cl = fbm(vec2(uv.x * 3.0 + time * 0.01, uv.y * 6.0));
      col = mix(col, mix(top, vec3(1.0, 0.8, 0.7), 0.5), smoothstep(0.55, 0.8, cl) * smoothstep(0.4, 0.8, uv.y) * 0.6);
      float c1 = city(uv, 14.0, 1.0, 0.32);
      float c2 = city(uv, 22.0, 7.0, 0.22);
      col = mix(col, extra * 1.2, c1);
      col = mix(col, extra * 0.7, c2);
      col += (c1 + c2) * windows(uv, 22.0, 3.0) * vec3(1.0, 0.8, 0.45) * 0.8;
    } else if (mode == 1) { // cidade futurista
      col += stars(uv, 80.0) * 0.7;
      float c1 = city(uv, 9.0, 2.0, 0.75);
      float c2 = city(uv, 16.0, 5.0, 0.5);
      col = mix(col, vec3(0.04, 0.05, 0.12), c1);
      col = mix(col, vec3(0.02, 0.02, 0.06), c2);
      col += (c1 + c2) * windows(uv, 16.0, 1.0) * extra * 0.9;
      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        float y = 0.45 + fi * 0.09;
        float x = fract(time * (0.04 + fi * 0.015) + fi * 0.3);
        float car = smoothstep(0.004, 0.0, abs(uv.y - y)) * smoothstep(0.08, 0.0, x - uv.x) * step(uv.x, x);
        col += car * mix(extra, vec3(1.0, 0.3, 0.6), mod(fi, 2.0)) * 2.0;
      }
    } else if (mode == 2) { // espaço
      col = vec3(0.01, 0.0, 0.03);
      float n = fbm(uv * 3.0 + vec2(time * 0.005, 0.0));
      col += mix(top * 3.0, extra, n) * smoothstep(0.35, 0.9, n) * 0.9;
      col += bottom * fbm(uv * 5.0 - 3.0) * 0.6;
      col += stars(uv, 90.0) + stars(uv + 0.3, 140.0) * 0.6;
      vec2 pp = uv - vec2(0.3, 0.62);
      float pd = length(pp * vec2(1.3, 1.0));
      float planet = smoothstep(0.13, 0.125, pd);
      vec3 pc = mix(vec3(0.9, 0.5, 0.3), vec3(0.4, 0.2, 0.6), fbm(pp * 20.0 + time * 0.02)) * (0.4 + 0.8 * smoothstep(0.2, -0.1, pp.x + pp.y));
      col = mix(col, pc, planet);
      float ring = smoothstep(0.012, 0.0, abs(length(pp * vec2(1.3, 4.0)) - 0.2)) * (1.0 - planet * step(0.0, pp.y));
      col += ring * vec3(0.9, 0.8, 0.7) * 0.7;
    } else if (mode == 3) { // floresta
      vec2 sp = vec2(0.5, 0.75);
      col += vec3(1.0, 0.95, 0.7) * smoothstep(0.35, 0.0, length(uv - sp)) * 0.5;
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float x = uv.x * (6.0 + fi * 5.0) + fi * 3.7;
        float tri = abs(fract(x) - 0.5) * 2.0;
        float h = 0.25 + 0.3 * hash(vec2(floor(x), fi)) + (1.0 - tri) * (0.25 - fi * 0.04) - fi * 0.08;
        float tree = step(uv.y, h);
        col = mix(col, extra * (0.6 + fi * 0.3), tree);
      }
      col += smoothstep(0.02, 0.0, abs(fract(uv.x * 3.0 + uv.y * 1.2 - time * 0.02) - 0.5) - 0.48) * 0.04;
    } else if (mode == 4) { // neve noturna
      col += stars(uv, 70.0) * 0.5;
      float m = step(uv.y, 0.3 + 0.12 * (1.0 - abs(fract(uv.x * 2.2) - 0.5) * 2.0) + 0.04 * noise(uv * 10.0));
      col = mix(col, vec3(0.75, 0.82, 0.95) * 0.7, m);
      float m2 = step(uv.y, 0.18 + 0.05 * noise(uv * 6.0));
      col = mix(col, vec3(0.85, 0.9, 1.0) * 0.85, m2);
      col += snowLayer(uv, 18.0, 0.25) * 0.9 + snowLayer(uv + 0.37, 30.0, 0.15) * 0.6 + snowLayer(uv + 0.71, 50.0, 0.1) * 0.4;
    } else if (mode == 5) { // praia
      float horizon = 0.38;
      vec2 sp = vec2(0.5, horizon + 0.06);
      float d = length((uv - sp) * vec2(1.4, 1.0));
      col += vec3(1.0, 0.9, 0.6) * smoothstep(0.1, 0.09, d) + vec3(1.0, 0.6, 0.4) * smoothstep(0.5, 0.0, d) * 0.4;
      if (uv.y < horizon) {
        vec3 sea = mix(extra * 0.5, extra, uv.y / horizon);
        float shimmer = smoothstep(0.15, 0.0, abs(uv.x - 0.5)) * step(0.6, noise(vec2(uv.x * 40.0, uv.y * 200.0 + time * 2.0)));
        col = sea + shimmer * vec3(1.0, 0.8, 0.5) * 0.8;
      }
      float cl = fbm(vec2(uv.x * 4.0 + time * 0.01, uv.y * 8.0));
      col = mix(col, vec3(1.0, 0.75, 0.75), smoothstep(0.6, 0.8, cl) * step(horizon + 0.1, uv.y) * 0.5);
    } else if (mode == 6) { // sakura
      float mtn = step(uv.y, 0.55 - abs(uv.x - 0.55) * 0.9);
      col = mix(col, vec3(0.42, 0.36, 0.6), mtn);
      col = mix(col, vec3(1.0), mtn * step(0.47 - abs(uv.x - 0.55) * 0.9, uv.y) * 0.85);
      col = mix(col, vec3(0.25, 0.18, 0.3), step(uv.y, 0.12 + 0.03 * noise(uv * 8.0)));
      for (int i = 0; i < 2; i++) {
        vec2 p = uv * (10.0 + float(i) * 8.0);
        p += vec2(time * 0.3, time * 0.5);
        vec2 id = floor(p);
        vec2 f = fract(p) - 0.5;
        float h = hash(id + float(i));
        f += vec2(sin(time + h * 10.0), cos(time * 0.7 + h * 8.0)) * 0.2;
        col = mix(col, extra, step(0.8, h) * smoothstep(0.1, 0.05, length(f * vec2(1.0, 1.6))));
      }
    } else if (mode == 7) { // neon chuvoso
      float c1 = city(uv, 7.0, 4.0, 0.8);
      col = mix(col, vec3(0.03, 0.02, 0.06), c1);
      for (int i = 0; i < 6; i++) {
        float fi = float(i);
        vec2 p = vec2(hash(vec2(fi, 1.0)), 0.2 + hash(vec2(fi, 2.0)) * 0.6);
        vec3 nc = mod(fi, 2.0) < 1.0 ? extra : vec3(1.0, 0.2, 0.6);
        col += nc * smoothstep(0.12, 0.0, length((uv - p) * vec2(1.0, 2.0))) * (0.6 + 0.4 * sin(time * 3.0 + fi));
      }
      vec2 rp = uv * vec2(60.0, 8.0);
      rp.y += time * 6.0;
      float rain = step(0.93, hash(floor(rp))) * smoothstep(0.5, 0.0, abs(fract(rp.x) - 0.5));
      col += rain * 0.35;
      vec2 dp = uv * 16.0;
      vec2 did = floor(dp);
      float dh = hash(did);
      float drop = step(0.8, dh) * smoothstep(0.15, 0.08, length(fract(dp) - 0.5 + vec2(0.0, fract(time * 0.1 + dh) - 0.5)));
      col += drop * 0.25;
    } else if (mode == 8) { // submarino
      float rays = pow(max(0.0, sin(uv.x * 14.0 + uv.y * 4.0 + time * 0.4) * sin(uv.x * 9.0 - time * 0.3)), 3.0) * uv.y;
      col += extra * rays * 0.35;
      vec2 cp = uv * 8.0 + vec2(time * 0.1, time * 0.07);
      col += extra * pow(abs(sin(fbm(cp) * 12.0)), 8.0) * 0.2;
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float x = fract(time * (0.02 + fi * 0.01) + fi * 0.37) * 1.4 - 0.2;
        vec2 fp = (uv - vec2(x, 0.3 + fi * 0.18)) * vec2(1.0, 2.2);
        float fish = smoothstep(0.035, 0.03, length(fp)) + smoothstep(0.02, 0.0, abs(fp.y) - (fp.x + 0.05) * 0.6) * step(fp.x, -0.02) * step(-0.08, fp.x);
        col = mix(col, vec3(0.0, 0.08, 0.12), clamp(fish, 0.0, 1.0) * 0.8);
      }
      vec2 bp = uv * vec2(20.0, 10.0);
      bp.y -= time * 0.6;
      vec2 bid = floor(bp);
      float bh = hash(bid);
      col += step(0.9, bh) * smoothstep(0.2, 0.12, abs(length(fract(bp) - 0.5) - 0.12)) * 0.5;
    } else if (mode == 9) { // celestial
      float cl = fbm(vec2(uv.x * 3.0 + time * 0.008, uv.y * 4.0));
      col = mix(col, vec3(1.0, 0.98, 0.92), smoothstep(0.45, 0.75, cl) * 0.9);
      col += extra * pow(max(0.0, 1.0 - abs(uv.x - 0.5) * 2.0), 3.0) * (0.5 + 0.5 * sin(uv.x * 40.0 + time * 0.3)) * 0.25;
      col += stars(uv, 60.0) * 0.6 * extra;
    }
    if (usePhoto > 0.5) {
      // foto do tema: leve deriva (parallax lento) + clima animado por cima
      vec2 pu = 0.5 + (uv - 0.5) * 0.94 + vec2(sin(time * 0.04) * 0.012, cos(time * 0.03) * 0.006);
      vec3 ph = texture2D(photo, pu).rgb * 1.08;
      if (mode == 4) {
        ph += snowLayer(uv, 18.0, 0.25) * 0.8 + snowLayer(uv + 0.37, 30.0, 0.15) * 0.5;
      } else if (mode == 7) {
        vec2 rp2 = uv * vec2(60.0, 8.0);
        rp2.y += time * 6.0;
        ph += step(0.93, hash(floor(rp2))) * smoothstep(0.5, 0.0, abs(fract(rp2.x) - 0.5)) * 0.25;
      } else if (mode == 8) {
        vec2 bp2 = uv * vec2(20.0, 10.0);
        bp2.y -= time * 0.6;
        ph += step(0.92, hash(floor(bp2))) * smoothstep(0.2, 0.12, abs(length(fract(bp2) - 0.5) - 0.12)) * 0.4;
      } else if (mode == 1 || mode == 2 || mode == 9) {
        ph += stars(uv, 70.0) * 0.25 * step(0.55, uv.y);
      }
      col = ph;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      mode: { value: 0 },
      top: { value: new THREE.Color() },
      bottom: { value: new THREE.Color() },
      extra: { value: new THREE.Color() },
      photo: { value: null },
      usePhoto: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: frag,
  });
}
