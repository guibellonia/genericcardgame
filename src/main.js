import './style.css';
// só os subconjuntos latinos (português) das fontes
import '@fontsource/work-sans/latin-400.css';
import '@fontsource/work-sans/latin-ext-400.css';
import '@fontsource/work-sans/latin-500.css';
import '@fontsource/work-sans/latin-600.css';
import '@fontsource/work-sans/latin-400-italic.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import '@fontsource/cormorant-garamond/latin-ext-700.css';
import '@fontsource/permanent-marker/latin-400.css';
import * as THREE from 'three';
import gsap from 'gsap';

import { state, save, checkAchievements, addCard } from './core/state.js';
import { bus } from './core/events.js';
import { initAudio, sfx } from './core/audio.js';
import { Room } from './world/room.js';
import { CameraRig, POSES } from './player/cameraRig.js';
import { cursor } from './player/cursor.js';
import { Interaction } from './player/interaction.js';
import { Particles, Ambient } from './fx/particles.js';
import { Post } from './fx/post.js';
import { sharedTime } from './cards/card3d.js';
import { loadArtImages, hasArtImage } from './cards/art.js';
import { SIGNATURES } from './data/powers.js';
import { BY_ID, CATALOG } from './data/catalog.js';
import { THEME_BY_ID } from './data/themes.js';
import { Phone } from './game/phone.js';
import { PackOpening } from './game/packOpening.js';
import { Displays } from './game/displays.js';
import { Album } from './game/album.js';
import { Market } from './game/market.js';
import { Battle } from './duel/battle.js';
import { Net } from './duel/net.js';
import { Hud } from './ui/hud.js';
import { Tutorial } from './ui/tutorial.js';
import { $, hint } from './ui/dom.js';
import { buildIcons } from './ui/icons3d.js';

gsap.ticker.lagSmoothing(500, 33);
// tweens novos no mesmo alvo/propriedade substituem os antigos: evita saltos quando animações se sobrepõem
gsap.defaults({ overwrite: 'auto' });

const loadBar = $('.loading-bar i');
const loadText = $('.loading-text');
const progress = (p, t) => {
  loadBar.style.width = `${Math.round(p * 100)}%`;
  if (t) loadText.textContent = t;
};

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('#app').append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(POSES.desk.fov, innerWidth / innerHeight, 0.02, 40);
scene.add(camera);

const ticks = new Set();
const game = {
  renderer, scene, camera, mode: 'boot',
  onTick: (fn) => ticks.add(fn),
  offTick: (fn) => ticks.delete(fn),
  setMode(m) {
    const prev = this.mode;
    this.mode = m;
    document.body.dataset.mode = m;
    if (m === 'idle' && prev !== 'idle') {
      this.interaction.defaultCursor = 'default';
      this.interaction.defaultLabel = '';
      this.interaction.onEmptyClick = null;
      this.interaction.dragHandlers = null;
      hint('');
    }
    bus.emit('mode', m);
  },
  async setTheme(id, instant = false) {
    const t = THEME_BY_ID[id] || THEME_BY_ID.cozy;
    state.theme = t.id;
    save();
    const fade = $('#fade');
    if (!instant) await gsap.to(fade, { opacity: 1, duration: 0.55, ease: 'power2.in' });
    await this.room.setTheme(t);
    this.ambient.setKind(t.particles, t.fairy[0], t.fairy[1] || '#ffffff');
    if (!instant) gsap.to(fade, { opacity: 0, duration: 0.9, ease: 'power2.out', delay: 0.1 });
  },
  turn() {
    if (this.mode !== 'idle') return;
    sfx.whoosh(0.15, 0.8);
    const to = this.rig.facing === 'shelf' ? 'desk' : 'shelf';
    this.rig.goTo(to, 1.4, 'power2.inOut');
    hint(to === 'shelf' ? 'Sua estante · Q para voltar' : '', to === 'shelf' ? 3 : 0);
    bus.emit('turned', to);
  },
  applyQuality() {
    const q = state.settings.quality;
    renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'high' ? 2 : q === 'medium' ? 1.25 : 1));
    renderer.shadowMap.enabled = q !== 'low';
    if (this.room) {
      const s = q === 'high' ? 2048 : 1024;
      this.room.lamp.shadow.mapSize.set(s, s);
      this.room.lamp.shadow.map?.dispose();
      this.room.lamp.shadow.map = null;
    }
    resize();
  },
};
window.game = game;
window.gsap = gsap;
game.__addCard = addCard;
import('./cards/cardFace.js').then((m) => import('./data/catalog.js').then((c) => (window.__dbg = { ...m, ...c })));

game.rig = new CameraRig(camera);
game.rig.pose = { x: 0, y: 1.55, z: 1.15, yaw: 0, pitch: -0.25, fov: 62 };
game.interaction = new Interaction(camera, renderer.domElement);
game.particles = new Particles(scene, 6000);
game.ambient = new Ambient(scene, 700);
game.post = new Post(renderer, scene, camera);

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  game.post.setSize(innerWidth, innerHeight);
  game.particles.setViewport(innerHeight * renderer.getPixelRatio());
}
addEventListener('resize', resize);

window.addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, textarea, select')) return;
  if (e.code === 'KeyQ') game.turn();
});

async function boot() {
  progress(0.05, 'carregando fontes…');
  await Promise.all([
    document.fonts.load('700 40px "Cormorant Garamond"'), document.fonts.load('600 40px "Cormorant Garamond"'),
    document.fonts.load('20px "Work Sans"'), document.fonts.load('600 20px "Work Sans"'),
    document.fonts.load('italic 20px "Work Sans"'), document.fonts.load('20px "Permanent Marker"'),
  ]).catch(() => {});
  progress(0.2, 'carregando artes…');
  // artes extras: public/art/manifest.json  { "c0001": "art/x.webp", "Nome da Carta": "art/y.webp", "poder:Voo": "art/p-voo.webp" }
  // Só troca a arte quando a imagem carrega; se o arquivo ainda não existe, a carta fica com a arte de antes.
  const manifest = await fetch('art/manifest.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const entries = Object.entries(manifest).filter(([k]) => !k.startsWith('_'));
  await loadArtImages([...SIGNATURES.filter((s) => s.art).map((s) => s.art), ...entries.map(([, p]) => p)]);
  const byPower = entries.filter(([k]) => k.startsWith('poder:')).map(([k, p]) => [k.slice(6), p]);
  const direct = entries.filter(([k]) => !k.startsWith('poder:'));
  for (const [power, path] of byPower) {
    if (!hasArtImage(path)) continue;
    for (const c of CATALOG) if (c.power === power) { c.art = path; c.style = 'ai'; }
  }
  for (const [k, path] of direct) {
    if (!hasArtImage(path)) continue;
    const cards = BY_ID.get(k) ? [BY_ID.get(k)] : CATALOG.filter((c) => c.name === k);
    for (const c of cards) { c.art = path; c.style = 'ai'; }
  }
  progress(0.3, 'desenhando ícones…');
  buildIcons();
  progress(0.35, 'montando o quarto…');
  game.room = new Room(scene, renderer);
  await game.setTheme(state.theme, true);
  progress(0.7, 'arrumando a mesa…');
  game.market = new Market(game);
  game.net = new Net();
  game.phone = new Phone(game);
  game.packs = new PackOpening(game);
  game.album = new Album(game);
  game.displays = new Displays(game);
  game.duel = new Battle(game);
  game.hud = new Hud(game);
  game.tutorial = new Tutorial(game);
  game.applyQuality();
  resize();
  progress(0.9, 'aquecendo shaders…');
  // pré-compila shaders para evitar engasgos
  renderer.compile(scene, camera);
  progress(1, 'pronto');
  const btn = $('.start-btn');
  btn.classList.remove('hidden');
  gsap.fromTo(btn, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' });
  gsap.to('.loading', { opacity: 0, duration: 0.4 });
  btn.addEventListener('click', enter, { once: true });
}

function enter() {
  initAudio();
  sfx.open();
  const ss = $('#start-screen');
  gsap.to(ss, { opacity: 0, duration: 1.2, ease: 'power2.inOut', onComplete: () => ss.remove() });
  game.rig.goTo('desk', 2.6, 'power2.inOut').then(() => {
    game.setMode('idle');
    game.tutorial.start();
    checkAchievements();
  });
  game.hud.show();
}

// ---------- loop ----------
const clock = new THREE.Timer();
let elapsed = 0;
function frame() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  sharedTime.value = elapsed;
  game.rig.update(dt, elapsed);
  for (const fn of ticks) fn(dt);
  game.phone?.update(dt, elapsed);
  game.packs?.update(dt, elapsed);
  game.room?.update(elapsed, dt);
  game.ambient.update(elapsed, innerHeight * renderer.getPixelRatio());
  game.particles.update(dt);
  game.interaction.update();
  game.duel?.update();
  game.tutorial?.update();
  cursor.update(dt);
  game.post.render(dt);
  requestAnimationFrame(frame);
}

resize();
boot().catch((e) => {
  console.error(e);
  loadText.textContent = 'Erro ao carregar: ' + e.message;
});
requestAnimationFrame(frame);
