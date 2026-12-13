// Raycasting: objetos registrados recebem hover/click; o cursor reage.
import * as THREE from 'three';
import { cursor } from './cursor.js';
import { sfx } from '../core/audio.js';

export class Interaction {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2(-10, -10);
    this.items = new Set();
    this.hovered = null;
    this.enabled = true;
    this.blockers = 0; // >0 quando UI DOM cobre a cena
    this.dragHandlers = null;
    dom.addEventListener('pointermove', (e) => {
      this.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      this.lastEvent = e;
      if (this.dragHandlers) this.dragHandlers.move?.(e);
    });
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (this.dragHandlers?.down) {
        this.dragHandlers.down(e);
        return;
      }
      if (!this.active) return;
      const h = this.hovered;
      if (h?.onDown) h.onDown(e);
    });
    dom.addEventListener('pointerup', (e) => {
      if (this.dragHandlers?.up) this.dragHandlers.up(e);
    });
    dom.addEventListener('click', (e) => {
      if (!this.active) return;
      const h = this.hovered;
      if (h?.onClick) {
        sfx.click();
        h.onClick(e);
      } else this.onEmptyClick?.(e);
    });
  }

  get active() {
    return this.enabled && this.blockers === 0;
  }

  add(object, opts) {
    const item = { object, cursor: 'hover', label: '', ...opts };
    object.traverse((o) => (o.userData.interactive = item));
    this.items.add(item);
    return item;
  }
  remove(item) {
    if (!item) return;
    this.items.delete(item);
    if (this.hovered === item) this.setHover(null);
  }

  setHover(item) {
    if (this.hovered === item) return;
    this.hovered?.onHover?.(false);
    this.hovered = item;
    if (item) {
      item.onHover?.(true);
      cursor.set(item.cursor, item.label);
    } else cursor.set(this.defaultCursor || 'default', this.defaultLabel || '');
  }

  update() {
    if (!this.active) {
      if (this.hovered) this.setHover(null);
      return;
    }
    const objs = [];
    for (const it of this.items) if (it.object.visible !== false && (!it.enabled || it.enabled())) objs.push(it.object);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hits = this.ray.intersectObjects(objs, true);
    let found = null;
    for (const h of hits) {
      const it = h.object.userData.interactive;
      if (it && this.items.has(it)) {
        found = it;
        this.hit = h;
        break;
      }
    }
    this.setHover(found);
  }
}
