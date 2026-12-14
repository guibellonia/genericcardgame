// O quarto: mesa, janela, estante, decoração e iluminação por tema.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { woodTexture, wallTexture, floorTexture, rugTexture, posterTexture } from './textures.js';
import { createSkyMaterial } from './sky.js';
import { CARD_SIZE } from '../cards/card3d.js';

export const DESK_Y = 0.76;
export const ROOM = { minX: -2.4, maxX: 2.4, minZ: -1.0, maxZ: 2.6, h: 2.7 };

const HDRI = {
  apartment: () => import('@pmndrs/assets/hdri/apartment.exr.js'),
  studio: () => import('@pmndrs/assets/hdri/studio.exr.js'),
  night: () => import('@pmndrs/assets/hdri/night.exr.js'),
  forest: () => import('@pmndrs/assets/hdri/forest.exr.js'),
  dawn: () => import('@pmndrs/assets/hdri/dawn.exr.js'),
  sunset: () => import('@pmndrs/assets/hdri/sunset.exr.js'),
  park: () => import('@pmndrs/assets/hdri/park.exr.js'),
  city: () => import('@pmndrs/assets/hdri/city.exr.js'),
  lobby: () => import('@pmndrs/assets/hdri/lobby.exr.js'),
  sky: () => import('@pmndrs/assets/hdri/sky.exr.js'),
};

function scaleUV(geo, sx, sy) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  uv.needsUpdate = true;
  return geo;
}

function box(w, h, d, mat, r = 0) {
  const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export class Room {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envCache = new Map();
    this.updaters = [];
    this.themeProps = null;
    RectAreaLightUniformsLib.init();
    this.mats = {
      wall: new THREE.MeshStandardMaterial({ roughness: 0.92 }),
      floor: new THREE.MeshStandardMaterial({ roughness: 0.7 }),
      desk: new THREE.MeshStandardMaterial({ roughness: 0.62 }),
      deskDark: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
      ceiling: new THREE.MeshStandardMaterial({ color: '#e8e0d8', roughness: 1 }),
      frame: new THREE.MeshStandardMaterial({ color: '#f2ede6', roughness: 0.5 }),
      rug: new THREE.MeshStandardMaterial({ roughness: 1 }),
      curtain: new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }),
      metal: new THREE.MeshStandardMaterial({ color: '#2a2a30', roughness: 0.35, metalness: 0.8 }),
      acrylic: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transmission: 0.9, thickness: 0.01, transparent: true, opacity: 0.6 }),
      led: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffb35c', emissiveIntensity: 3 }),
      bulb: new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffd8a0', emissiveIntensity: 6 }),
    };
    this.build();
  }

  build() {
    const R = this.root;
    const M = this.mats;
    const TILE = 1.3;
    // piso
    const fw = ROOM.maxX - ROOM.minX, fd = ROOM.maxZ - ROOM.minZ;
    const floor = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(fw, fd), fw / 2, fd / 2), M.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, (ROOM.minZ + ROOM.maxZ) / 2);
    floor.receiveShadow = true;
    R.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd), M.ceiling);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, ROOM.h, floor.position.z);
    R.add(ceil);

    const wall = (w, h, x, y, z, ry) => {
      const m = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(w, h), w / TILE, h / TILE), M.wall);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      R.add(m);
      return m;
    };
    // parede da frente com abertura da janela
    const win = { x0: -0.65, x1: 0.65, y0: 1.18, y1: 2.08 };
    const fz = ROOM.minZ;
    const half = (ROOM.maxX - ROOM.minX) / 2;
    const leftW = win.x0 - ROOM.minX;
    const lw = wall(leftW, ROOM.h, ROOM.minX + leftW / 2, ROOM.h / 2, fz, 0);
    const rw = wall(leftW, ROOM.h, win.x1 + leftW / 2, ROOM.h / 2, fz, 0);
    wall(win.x1 - win.x0, win.y0, 0, win.y0 / 2, fz, 0);
    wall(win.x1 - win.x0, ROOM.h - win.y1, 0, (ROOM.h + win.y1) / 2, fz, 0);
    // UVs contínuas nas peças laterais (deslocamento)
    lw.geometry.attributes.uv.needsUpdate = true;
    rw.geometry.attributes.uv.needsUpdate = true;
    wall(fd, ROOM.h, ROOM.minX, ROOM.h / 2, floor.position.z, Math.PI / 2);
    wall(fd, ROOM.h, ROOM.maxX, ROOM.h / 2, floor.position.z, -Math.PI / 2);
    wall(fw, ROOM.h, 0, ROOM.h / 2, ROOM.maxZ, Math.PI);
    // rodapé
    const base = new THREE.MeshStandardMaterial({ color: '#f2ede6', roughness: 0.6 });
    this.mats.baseboard = base;
    [[fw, 0, fz + 0.01, 0], [fw, 0, ROOM.maxZ - 0.01, 0], [fd, ROOM.minX + 0.01, floor.position.z, Math.PI / 2], [fd, ROOM.maxX - 0.01, floor.position.z, Math.PI / 2]].forEach(([w, x, z, ry]) => {
      const b = box(w, 0.09, 0.015, base);
      b.position.set(x, 0.045, z);
      b.rotation.y = ry;
      R.add(b);
    });

    // janela
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), createSkyMaterial());
    sky.position.set(0, (win.y0 + win.y1) / 2, fz - 0.12);
    this.sky = sky;
    R.add(sky);
    const fr = M.frame;
    const ww = win.x1 - win.x0, wh = win.y1 - win.y0;
    [[ww + 0.08, 0.05, 0, win.y1], [ww + 0.08, 0.05, 0, win.y0], [0.05, wh, win.x0, (win.y0 + win.y1) / 2], [0.05, wh, win.x1, (win.y0 + win.y1) / 2], [0.025, wh, 0, (win.y0 + win.y1) / 2], [ww, 0.025, 0, (win.y0 + win.y1) / 2 + 0.1]].forEach(([w, h, x, y]) => {
      const b = box(w, h, 0.07, fr);
      b.position.set(x, y, fz);
      R.add(b);
    });
    const sill = box(ww + 0.2, 0.03, 0.16, fr, 0.008);
    sill.position.set(0, win.y0 - 0.025, fz + 0.06);
    R.add(sill);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.08, envMapIntensity: 1.5 }));
    glass.position.set(0, (win.y0 + win.y1) / 2, fz - 0.01);
    R.add(glass);
    // cortinas onduladas
    for (const side of [-1, 1]) {
      const g = new THREE.PlaneGeometry(0.42, 1.55, 24, 8);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 40) * 0.025);
      g.computeVertexNormals();
      const c = new THREE.Mesh(g, M.curtain);
      c.position.set(side * 0.86, 1.6, fz + 0.08);
      c.castShadow = true;
      R.add(c);
    }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.0), M.metal);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 2.38, fz + 0.08);
    R.add(rod);

    // luz da janela
    this.windowLight = new THREE.RectAreaLight('#ffd0a0', 2.5, ww, wh);
    this.windowLight.position.set(0, (win.y0 + win.y1) / 2, fz + 0.02);
    this.windowLight.lookAt(0, 1.0, 1);
    R.add(this.windowLight);

    this.buildDesk();
    this.buildLamp();
    this.buildProps();
    this.buildShelf();
    this.buildBed();
    this.buildFairyLights();

    // tapete
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), M.rug);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.004, 0.35);
    rug.scale.set(1.3, 1, 1);
    rug.receiveShadow = true;
    R.add(rug);

    // pôsteres
    this.posters = [];
    [[ROOM.minX + 0.01, 1.6, -0.2, Math.PI / 2], [ROOM.maxX - 0.01, 1.65, 0.2, -Math.PI / 2], [ROOM.minX + 0.01, 1.5, 0.9, Math.PI / 2]].forEach(([x, y, z, ry], i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ roughness: 0.8 }));
      m.position.set(x, y, z);
      m.rotation.y = ry;
      R.add(m);
      this.posters.push(m);
    });

    // luzes
    this.hemi = new THREE.HemisphereLight('#ffe2c0', '#3a2a20', 0.35);
    R.add(this.hemi);
    this.fairyLight = new THREE.PointLight('#ffd27a', 1.2, 4, 2);
    this.fairyLight.position.set(0, 2.25, -0.75);
    R.add(this.fairyLight);
    this.accentLight = new THREE.PointLight('#ffb35c', 0, 3, 2);
    this.accentLight.position.set(-1.6, 1.2, -0.3);
    R.add(this.accentLight);
    this.shelfLight = new THREE.PointLight('#ffb35c', 1.2, 2.5, 2);
    this.shelfLight.position.set(0, 1.9, 2.0);
    R.add(this.shelfLight);
  }

  buildDesk() {
    const R = this.root, M = this.mats;
    const top = box(1.7, 0.045, 0.82, M.desk, 0.012);
    top.position.set(0, DESK_Y - 0.0225, -0.585);
    R.add(top);
    this.deskTop = top;
    for (const [x, z] of [[-0.8, -0.95], [0.8, -0.95], [-0.8, -0.22], [0.8, -0.22]]) {
      const leg = box(0.05, DESK_Y - 0.045, 0.05, M.deskDark, 0.006);
      leg.position.set(x, (DESK_Y - 0.045) / 2, z);
      R.add(leg);
    }
    const drawer = box(0.45, 0.22, 0.7, M.desk, 0.01);
    drawer.position.set(0.55, DESK_Y - 0.16, -0.6);
    R.add(drawer);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012), M.metal);
    knob.position.set(0.55, DESK_Y - 0.16, -0.245);
    R.add(knob);
    // base para expor cartas na mesa (5)
    this.deskSlots = [];
    for (let i = 0; i < 5; i++) {
      const x = -0.44 + i * 0.22;
      const g = new THREE.Group();
      g.position.set(x, DESK_Y, -0.88);
      const b = box(0.15, 0.012, 0.07, M.acrylic, 0.004);
      b.position.y = 0.006;
      g.add(b);
      const lip = box(0.15, 0.012, 0.006, M.acrylic);
      lip.position.set(0, 0.016, 0.022);
      g.add(lip);
      const glowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(CARD_SIZE.w * 1.25, CARD_SIZE.h * 1.25), glowMat);
      glow.position.set(0, 0.012 + CARD_SIZE.h * 0.6, -0.005);
      glow.rotation.x = -0.22;
      g.add(glow);
      R.add(g);
      const anchor = new THREE.Object3D();
      anchor.position.set(0, 0.014 + (CARD_SIZE.h * 1.4) / 2 * Math.cos(0.22), -0.006);
      anchor.rotation.x = -0.22;
      anchor.scale.setScalar(1.4);
      g.add(anchor);
      this.deskSlots.push({ group: g, anchor, glow, base: b });
    }
  }

  buildLamp() {
    const R = this.root, M = this.mats;
    const g = new THREE.Group();
    g.position.set(-0.68, DESK_Y, -0.82);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 32), M.metal);
    base.position.y = 0.01;
    base.castShadow = true;
    g.add(base);
    const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36), M.metal);
    arm1.position.set(0.03, 0.19, 0);
    arm1.rotation.z = -0.2;
    g.add(arm1);
    const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3), M.metal);
    arm2.position.set(0.15, 0.4, 0.06);
    arm2.rotation.z = -1.1;
    arm2.rotation.x = 0.3;
    g.add(arm2);
    const shadeMat = new THREE.MeshStandardMaterial({ color: '#e8d6b8', roughness: 0.6, side: THREE.DoubleSide });
    this.mats.lampShade = shadeMat;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.12, 32, 1, true), shadeMat);
    shade.position.set(0.27, 0.42, 0.12);
    shade.rotation.z = 0.7;
    shade.rotation.x = -0.35;
    shade.castShadow = true;
    g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), M.bulb);
    bulb.position.set(0.28, 0.39, 0.13);
    g.add(bulb);
    R.add(g);
    this.lampGroup = g;
    const spot = new THREE.SpotLight('#ffc27a', 9, 3.5, 0.95, 0.65, 2);
    spot.position.copy(bulb.position).add(g.position);
    spot.target.position.set(0, DESK_Y, -0.5);
    spot.castShadow = true;
    spot.shadow.mapSize.set(2048, 2048);
    spot.shadow.bias = -0.0004;
    spot.shadow.normalBias = 0.01;
    spot.shadow.camera.near = 0.05;
    spot.shadow.radius = 4;
    R.add(spot, spot.target);
    this.lamp = spot;
    const fill = new THREE.PointLight('#ffc27a', 0.6, 1.4, 2);
    fill.position.copy(spot.position).add(new THREE.Vector3(0, 0.05, 0));
    R.add(fill);
    this.lampFill = fill;
  }

  buildProps() {
    const R = this.root, M = this.mats;
    // caneca
    const mugMat = new THREE.MeshStandardMaterial({ color: '#e85d4a', roughness: 0.35 });
    this.mats.mug = mugMat;
    const mug = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.1, 32, 1, true), mugMat);
    body.position.y = 0.05;
    body.castShadow = true;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.036, 32), mugMat);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = 0.002;
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.038, 32), new THREE.MeshStandardMaterial({ color: '#3a2010', roughness: 0.15 }));
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 0.085;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 12, 24, Math.PI), mugMat);
    handle.position.set(0.04, 0.05, 0);
    handle.rotation.z = -Math.PI / 2;
    mug.add(body, bottom, coffee, handle);
    mug.position.set(0.74, DESK_Y, -0.66);
    mug.rotation.y = -0.6;
    R.add(mug);
    this.mugPos = mug.position.clone().add(new THREE.Vector3(0, 0.1, 0));
    // livros
    const bookColors = ['#3a5a8a', '#8a3a3a', '#d8b04a', '#3a7a5a'];
    for (let i = 0; i < 4; i++) {
      const b = box(0.2 - i * 0.012, 0.035, 0.15 - i * 0.008, new THREE.MeshStandardMaterial({ color: bookColors[i], roughness: 0.7 }), 0.004);
      b.position.set(-0.76, DESK_Y + 0.018 + i * 0.035, -0.45);
      b.rotation.y = (i % 2 ? 0.15 : -0.1) + i * 0.05;
      R.add(b);
    }
    // vasinho com suculenta
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.07, 24), new THREE.MeshStandardMaterial({ color: '#c98a5a', roughness: 0.8 }));
    pot.position.set(0.6, DESK_Y + 0.035, -0.9);
    pot.castShadow = true;
    R.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: '#5aa86a', roughness: 0.6 });
    this.mats.leaf = leafMat;
    for (let i = 0; i < 9; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), leafMat);
      const a = (i / 9) * Math.PI * 2;
      l.scale.set(0.6, 1.6, 0.6);
      l.position.set(0.6 + Math.cos(a) * 0.02, DESK_Y + 0.09 + (i % 3) * 0.01, -0.9 + Math.sin(a) * 0.02);
      l.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
      l.castShadow = true;
      R.add(l);
    }
    // planta grande no chão (canto)
    const bigPot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.35, 24), new THREE.MeshStandardMaterial({ color: '#efe6da', roughness: 0.7 }));
    bigPot.position.set(1.35, 0.175, -0.7);
    bigPot.castShadow = true;
    R.add(bigPot);
    for (let i = 0; i < 14; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), leafMat);
      const a = (i / 14) * Math.PI * 2;
      const h = 0.45 + (i % 4) * 0.12;
      leaf.scale.set(0.5, 1.8, 0.2);
      leaf.position.set(1.35 + Math.cos(a) * 0.12, h, -0.7 + Math.sin(a) * 0.12);
      leaf.rotation.set(Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5);
      leaf.castShadow = true;
      R.add(leaf);
    }
  }

  buildShelf() {
    const R = this.root, M = this.mats;
    const g = new THREE.Group();
    g.position.set(0, 0, ROOM.maxZ - 0.17);
    const w = 1.9;
    const backP = box(w, 1.9, 0.02, M.desk);
    backP.position.set(0, 0.95, 0.15);
    g.add(backP);
    for (const x of [-w / 2, w / 2]) {
      const s = box(0.04, 1.9, 0.32, M.deskDark, 0.006);
      s.position.set(x, 0.95, 0);
      g.add(s);
    }
    this.shelfSlots = [];
    this.leds = [];
    const levels = [0.55, 1.0, 1.45];
    for (const [li, y] of levels.entries()) {
      const board = box(w, 0.03, 0.32, M.desk, 0.006);
      board.position.set(0, y, 0);
      g.add(board);
      const led = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.006, 0.01), M.led);
      led.position.set(0, y + 0.43, -0.12);
      g.add(led);
      this.leds.push(led);
      for (let i = 0; i < 5; i++) {
        const x = -0.68 + i * 0.34;
        const easel = new THREE.Group();
        easel.position.set(x, y + 0.015, -0.02);
        const st = box(0.09, 0.008, 0.05, M.metal, 0.002);
        st.position.y = 0.004;
        easel.add(st);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.16), M.metal);
        leg.position.set(0, 0.075, 0.025);
        leg.rotation.x = 0.25;
        easel.add(leg);
        g.add(easel);
        const anchor = new THREE.Object3D();
        const s = 1.75;
        anchor.scale.setScalar(s);
        anchor.position.set(0, 0.01 + (CARD_SIZE.h * s) / 2, 0.0);
        anchor.rotation.set(0.12, Math.PI, 0);
        easel.add(anchor);
        this.shelfSlots.push({ group: easel, anchor, row: li });
      }
    }
    const topBoard = box(w + 0.04, 0.04, 0.34, M.deskDark, 0.006);
    topBoard.position.set(0, 1.9, 0);
    g.add(topBoard);
    R.add(g);
    this.shelf = g;
  }

  buildBed() {
    const R = this.root;
    const g = new THREE.Group();
    g.position.set(1.7, 0, 1.4);
    const frameMat = this.mats.deskDark;
    const frame = box(1.0, 0.3, 2.0, frameMat, 0.02);
    frame.position.y = 0.15;
    g.add(frame);
    const mattress = box(0.95, 0.16, 1.95, new THREE.MeshStandardMaterial({ color: '#f2ede6', roughness: 0.9 }), 0.05);
    mattress.position.y = 0.38;
    g.add(mattress);
    const blanketMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    this.mats.blanket = blanketMat;
    const blanket = box(0.98, 0.06, 1.3, blanketMat, 0.03);
    blanket.position.set(0, 0.47, -0.3);
    g.add(blanket);
    const pillow = box(0.6, 0.1, 0.3, new THREE.MeshStandardMaterial({ color: '#fff8f0', roughness: 0.9 }), 0.05);
    pillow.position.set(0, 0.52, 0.78);
    g.add(pillow);
    const head = box(1.0, 0.8, 0.06, frameMat, 0.02);
    head.position.set(0, 0.55, 1.0);
    g.add(head);
    R.add(g);
  }

  buildFairyLights() {
    const pts = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      const x = -1.9 + t * 3.8;
      const sag = Math.sin(t * Math.PI * 3) * 0.06;
      pts.push(new THREE.Vector3(x, 2.48 - Math.abs(sag) * 1.5, ROOM.minZ + 0.06));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.002, 4), new THREE.MeshStandardMaterial({ color: '#333' }));
    this.root.add(wire);
    this.fairyBulbs = [];
    for (let i = 0; i < 36; i++) {
      const p = curve.getPoint((i + 0.5) / 36);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffd27a', emissiveIntensity: 4 }));
      m.position.copy(p).add(new THREE.Vector3(0, -0.015, 0));
      this.root.add(m);
      this.fairyBulbs.push(m);
    }
  }

  async loadEnv(name) {
    if (this.envCache.has(name)) return this.envCache.get(name);
    try {
      const mod = await HDRI[name]();
      // decodifica o data-URI direto (sem fetch: funciona mesmo sob CSP restrita)
      const bin = atob(mod.default.slice(mod.default.indexOf(',') + 1));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const tex = new EXRLoader().createDataTexture(bytes.buffer);
      tex.needsUpdate = true;
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const env = this.pmrem.fromEquirectangular(tex).texture;
      tex.dispose();
      this.envCache.set(name, env);
      return env;
    } catch (e) {
      console.warn('HDRI falhou', name, e);
      return null;
    }
  }

  async setTheme(theme) {
    this.theme = theme;
    const M = this.mats;
    const env = await this.loadEnv(theme.hdri);
    this.scene.environment = env;
    this.scene.environmentIntensity = theme.env;
    const swap = (mat, tex) => {
      if (mat.map) mat.map.dispose();
      mat.map = tex;
      mat.needsUpdate = true;
    };
    const wt = wallTexture(theme.wall);
    wt.repeat.set(1, 1);
    swap(M.wall, wt);
    const ft = floorTexture(theme.floor);
    ft.repeat.set(1, 1);
    swap(M.floor, ft);
    swap(M.desk, woodTexture(theme.desk, new THREE.Color(theme.desk).multiplyScalar(0.7).getStyle(), { size: 512, repeat: [2, 1] }));
    M.desk.color.set('#ffffff');
    M.deskDark.color.set(theme.desk).multiplyScalar(0.6);
    swap(M.rug, rugTexture(theme.rug));
    M.curtain.color.set(theme.rug[1]).lerp(new THREE.Color(theme.rug[0]), 0.35);
    M.blanket.color.set(theme.rug[0]);
    M.ceiling.color.set(theme.wall.c2).lerp(new THREE.Color('#ffffff'), 0.4);
    M.led.emissive.set(theme.accent);
    M.bulb.emissive.set(theme.lamp[0]);
    M.lampShade.color.set(theme.lamp[0]).lerp(new THREE.Color('#ffffff'), 0.6);
    M.mug.color.set(theme.accent);
    this.posters.forEach((p, i) => swap(p.material, posterTexture(theme, i)));
    this.hemi.color.set(theme.hemi[0]);
    this.hemi.groundColor.set(theme.hemi[1]);
    this.hemi.intensity = theme.hemi[2];
    this.lamp.color.set(theme.lamp[0]);
    this.lamp.intensity = theme.lamp[1];
    this.lampFill.color.set(theme.lamp[0]);
    this.baseLamp = theme.lamp[1];
    this.fairyLight.color.set(theme.fairy[0]);
    this.fairyBulbs.forEach((b, i) => b.material.emissive.set(theme.fairy[i % theme.fairy.length]));
    this.shelfLight.color.set(theme.accent);
    this.windowLight.color.set(theme.win.bottom);
    const s = this.sky.material.uniforms;
    s.mode.value = theme.win.mode;
    s.top.value.set(theme.win.top);
    s.bottom.value.set(theme.win.bottom);
    s.extra.value.set(theme.win.extra);
    this.loadView(theme.id);
    this.scene.fog = new THREE.Fog(theme.fog, 6, 14);
    this.scene.background = new THREE.Color(theme.fog);
    // objeto temático
    if (this.themeProps) {
      this.themeProps.group.removeFromParent();
      this.updaters = this.updaters.filter((u) => u !== this.themeProps.update);
    }
    this.themeProps = themedProp(theme, this);
    if (this.themeProps) {
      this.root.add(this.themeProps.group);
      if (this.themeProps.update) this.updaters.push(this.themeProps.update);
    }
  }

  // vista da janela: foto do tema em public/views/v-<tema>.webp; sem a foto, fica o shader procedural
  loadView(id) {
    const s = this.sky.material.uniforms;
    this._viewCache ??= new Map();
    this._viewId = id;
    s.usePhoto.value = 0;
    const apply = (tex) => {
      if (this._viewId !== id || !tex) return;
      s.photo.value = tex;
      s.usePhoto.value = 1;
    };
    if (this._viewCache.has(id)) return apply(this._viewCache.get(id));
    new THREE.TextureLoader().load(
      `views/v-${id}.webp`,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        this._viewCache.set(id, tex);
        apply(tex);
      },
      undefined,
      () => this._viewCache.set(id, null),
    );
  }

  // escurecer o quarto (para hype)
  setDim(v) {
    const k = 1 - v;
    this.lamp.intensity = (this.baseLamp ?? 9) * k;
    this.lampFill.intensity = 0.6 * k;
    this.hemi.intensity = (this.theme?.hemi[2] ?? 0.35) * (0.15 + 0.85 * k);
    this.fairyLight.intensity = 1.2 * k;
    this.windowLight.intensity = 2.5 * (0.2 + 0.8 * k);
    this.scene.environmentIntensity = (this.theme?.env ?? 0.5) * (0.2 + 0.8 * k);
    this.fairyBulbs.forEach((b) => (b.material.emissiveIntensity = 4 * (0.25 + 0.75 * k)));
  }

  update(t, dt) {
    this.sky.material.uniforms.time.value = t;
    this.fairyBulbs.forEach((b, i) => {
      if (this.dimmed) return;
      b.material.emissiveIntensity = 3 + Math.sin(t * 1.5 + i * 1.7) * 1.2;
    });
    for (const u of this.updaters) u(t, dt);
  }
}

// ---------- objetos temáticos ----------
function themedProp(theme, room) {
  const g = new THREE.Group();
  const accent = new THREE.Color(theme.accent);
  let update = null;
  const glowMat = (c, i = 3) => new THREE.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: i });
  room.accentLight.color.copy(accent);
  room.accentLight.intensity = 0;
  switch (theme.id) {
    case 'cozy': {
      const mat = room.mats.deskDark;
      const sh = box(0.8, 1.8, 0.3, mat, 0.01);
      sh.position.set(-1.9, 0.9, -0.6);
      g.add(sh);
      const colors = ['#8a3a3a', '#3a5a8a', '#d8b04a', '#3a7a5a', '#6a3a8a', '#c86a3a'];
      for (let row = 0; row < 4; row++)
        for (let i = 0; i < 9; i++) {
          const h = 0.18 + ((i * 7 + row) % 5) * 0.015;
          const b = box(0.05, h, 0.2, new THREE.MeshStandardMaterial({ color: colors[(i + row) % 6], roughness: 0.7 }));
          b.position.set(-1.9 + 0.17, 0.25 + row * 0.42 + h / 2, -0.95 + i * 0.075 + 0.05);
          g.add(b);
        }
      g.children.slice(1).forEach((b) => (b.position.x = -1.9 + 0.1));
      break;
    }
    case 'futurista': {
      const ped = box(0.3, 0.8, 0.3, new THREE.MeshStandardMaterial({ color: '#e8eef5', roughness: 0.3 }), 0.02);
      ped.position.set(-1.7, 0.4, -0.55);
      const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), new THREE.MeshBasicMaterial({ color: accent, wireframe: true }));
      globe.position.set(-1.7, 1.1, -0.55);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 24, 16), glowMat(accent, 4));
      core.position.copy(globe.position);
      g.add(ped, globe, core);
      room.accentLight.position.copy(globe.position);
      room.accentLight.intensity = 1.5;
      update = (t) => { globe.rotation.y = t * 0.4; globe.rotation.x = Math.sin(t * 0.3) * 0.3; globe.position.y = 1.1 + Math.sin(t) * 0.03; };
      break;
    }
    case 'universal': {
      const planet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 48, 32), new THREE.MeshStandardMaterial({ color: '#7a4aff', emissive: '#3a1a8a', emissiveIntensity: 0.8, roughness: 0.6 }));
      planet.position.set(-1.6, 1.5, -0.4);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.015, 8, 96), glowMat('#ff4df0', 3));
      ring.rotation.x = 1.2;
      ring.position.copy(planet.position);
      const moon = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 16), new THREE.MeshStandardMaterial({ color: '#ddd', roughness: 0.8 }));
      g.add(planet, ring, moon);
      room.accentLight.position.copy(planet.position);
      room.accentLight.intensity = 1.2;
      update = (t) => {
        planet.rotation.y = t * 0.2;
        planet.position.y = 1.5 + Math.sin(t * 0.6) * 0.05;
        ring.position.y = planet.position.y;
        moon.position.set(planet.position.x + Math.cos(t * 0.7) * 0.5, planet.position.y + Math.sin(t * 0.7) * 0.15, planet.position.z + Math.sin(t * 0.7) * 0.5);
      };
      break;
    }
    case 'floresta': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.3, 12), new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.9 }));
      trunk.position.set(-1.8, 0.65, -0.5);
      g.add(trunk);
      for (let i = 0; i < 9; i++) {
        const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 + (i % 3) * 0.05, 1), new THREE.MeshStandardMaterial({ color: i % 2 ? '#3b7a3a' : '#4f9a4a', roughness: 0.8, flatShading: true }));
        f.position.set(-1.8 + Math.cos(i * 2.1) * 0.25, 1.35 + Math.sin(i * 1.3) * 0.2, -0.5 + Math.sin(i * 2.1) * 0.25);
        f.castShadow = true;
        g.add(f);
      }
      break;
    }
    case 'inverno': {
      const stone = new THREE.MeshStandardMaterial({ color: '#8a8580', roughness: 0.95 });
      const fp = box(0.9, 1.0, 0.4, stone, 0.02);
      fp.position.set(-2.15, 0.5, 0.3);
      const hole = box(0.5, 0.45, 0.1, new THREE.MeshStandardMaterial({ color: '#100806' }));
      hole.position.set(-1.98, 0.3, 0.3);
      hole.rotation.y = Math.PI / 2;
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 12), glowMat('#ff6a1f', 6));
      fire.position.set(-1.98, 0.22, 0.3);
      g.add(fp, hole, fire);
      fp.rotation.y = Math.PI / 2;
      room.accentLight.position.set(-1.8, 0.4, 0.3);
      room.accentLight.color.set('#ff7a2a');
      update = (t) => {
        room.accentLight.intensity = 2.2 + Math.sin(t * 13) * 0.3 + Math.sin(t * 7.3) * 0.3;
        fire.scale.y = 1 + Math.sin(t * 11) * 0.12;
      };
      break;
    }
    case 'praia': {
      const board = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 1.3, 8, 24), new THREE.MeshStandardMaterial({ color: '#5cc9c9', roughness: 0.3 }));
      board.scale.z = 0.15;
      board.position.set(-2.2, 0.85, -0.5);
      board.rotation.z = 0.15;
      board.rotation.y = Math.PI / 2;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.4, 0.05), new THREE.MeshStandardMaterial({ color: '#ff8a7a' }));
      stripe.position.copy(board.position);
      stripe.rotation.copy(board.rotation);
      g.add(board, stripe);
      break;
    }
    case 'sakura': {
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.4, 24), glowMat('#ffd8a8', 2.2));
      lantern.position.set(-1.6, 2.1, -0.3);
      const cordo = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.4), room.mats.metal);
      cordo.position.set(-1.6, 2.5, -0.3);
      g.add(lantern, cordo);
      room.accentLight.position.copy(lantern.position);
      room.accentLight.color.set('#ffb88a');
      room.accentLight.intensity = 1.5;
      const tbl = box(0.5, 0.25, 0.4, room.mats.deskDark, 0.01);
      tbl.position.set(-1.8, 0.125, -0.5);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.25), new THREE.MeshStandardMaterial({ color: '#4a2e22' }));
      trunk.position.set(-1.8, 0.37, -0.5);
      g.add(tbl, trunk);
      for (let i = 0; i < 7; i++) {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 1), new THREE.MeshStandardMaterial({ color: '#ff9ac4', roughness: 0.7, flatShading: true }));
        b.position.set(-1.8 + Math.cos(i) * 0.09, 0.52 + Math.sin(i * 2) * 0.04, -0.5 + Math.sin(i) * 0.09);
        g.add(b);
      }
      update = (t) => { lantern.rotation.z = Math.sin(t * 0.8) * 0.04; };
      break;
    }
    case 'cyberpunk': {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 160;
      const x = c.getContext('2d');
      x.font = '700 96px "Cormorant Garamond", Georgia, serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.shadowColor = '#ff2d8a';
      x.shadowBlur = 24;
      x.fillStyle = '#ff7ad0';
      x.fillText('SUPER', 256, 84);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: new THREE.Color(2.5, 2.5, 2.5) }));
      sign.position.set(ROOM.minX + 0.02, 1.95, -0.3);
      sign.rotation.y = Math.PI / 2;
      g.add(sign);
      room.accentLight.position.set(ROOM.minX + 0.3, 1.9, -0.3);
      room.accentLight.color.set('#ff2d8a');
      update = (t) => {
        const f = Math.sin(t * 20) > 0.97 ? 0.3 : 1;
        sign.material.color.setScalar(2.5 * f);
        room.accentLight.intensity = 1.6 * f;
      };
      break;
    }
    case 'oceano': {
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.35), new THREE.MeshPhysicalMaterial({ color: '#5cf0ff', transparent: true, opacity: 0.25, roughness: 0.05, emissive: '#0a4a5a', emissiveIntensity: 1.2 }));
      tank.position.set(-1.9, 0.95, -0.4);
      tank.rotation.y = Math.PI / 2;
      const stand = box(0.45, 0.7, 1.0, room.mats.deskDark, 0.01);
      stand.position.set(-1.9, 0.35, -0.4);
      g.add(stand, tank);
      const fish = [];
      for (let i = 0; i < 5; i++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), glowMat(['#ff8a3d', '#ffd23d', '#5cf0ff'][i % 3], 2));
        f.scale.set(1.6, 1, 0.6);
        g.add(f);
        fish.push(f);
      }
      room.accentLight.position.set(-1.7, 1.0, -0.4);
      room.accentLight.color.set('#5cf0ff');
      room.accentLight.intensity = 1.6;
      update = (t) => fish.forEach((f, i) => {
        const a = t * (0.4 + i * 0.1) + i;
        f.position.set(-1.9 + Math.sin(a * 1.3) * 0.1, 0.9 + Math.sin(a * 2 + i) * 0.1, -0.4 + Math.cos(a) * 0.35);
        f.rotation.y = -a + Math.PI / 2;
      });
      break;
    }
    case 'celestial': {
      const orbs = [];
      const gold = new THREE.MeshStandardMaterial({ color: '#ffc94d', metalness: 1, roughness: 0.15 });
      for (let i = 0; i < 6; i++) {
        const o = new THREE.Mesh(new THREE.SphereGeometry(0.06 + (i % 3) * 0.02, 32, 16), gold);
        g.add(o);
        orbs.push(o);
      }
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 16), glowMat('#fff0c0', 5));
      core.position.set(-1.6, 1.4, -0.4);
      g.add(core);
      room.accentLight.position.copy(core.position);
      room.accentLight.color.set('#ffd27a');
      room.accentLight.intensity = 2;
      update = (t) => orbs.forEach((o, i) => {
        const a = t * 0.5 + (i / 6) * Math.PI * 2;
        o.position.set(-1.6 + Math.cos(a) * 0.35, 1.4 + Math.sin(a * 2) * 0.1, -0.4 + Math.sin(a) * 0.35);
      });
      break;
    }
    default:
      return null;
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group: g, update };
}
