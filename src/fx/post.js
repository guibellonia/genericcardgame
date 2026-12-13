// Pós-processamento: bloom, profundidade de campo (foco no celular), aberração cromática, vinheta, SMAA.
import * as THREE from 'three';
import gsap from 'gsap';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, SMAAPreset, VignetteEffect,
  ToneMappingEffect, ToneMappingMode, ChromaticAberrationEffect, DepthOfFieldEffect, BrightnessContrastEffect,
} from 'postprocessing';

export class Post {
  constructor(renderer, scene, camera) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(scene, camera));
    this.dof = new DepthOfFieldEffect(camera, { focusDistance: 0.3, focusRange: 0.15, bokehScale: 0 });
    this.dofPass = new EffectPass(camera, this.dof);
    this.dofPass.enabled = false;
    this.composer.addPass(this.dofPass);
    this.bloom = new BloomEffect({ intensity: 0.7, luminanceThreshold: 1.0, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.7 });
    this.vignette = new VignetteEffect({ offset: 0.3, darkness: 0.55 });
    this.bc = new BrightnessContrastEffect({ brightness: 0, contrast: 0.04 });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    this.composer.addPass(new EffectPass(camera, this.bloom, this.vignette, this.bc, this.tone));
    this.chroma = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.2 });
    this.chromaPass = new EffectPass(camera, this.chroma);
    this.composer.addPass(this.chromaPass);
    this.composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.HIGH })));
    this.state = { bloom: 0.7, chroma: 0, dof: 0, vig: 0.55, bright: 0 };
  }

  setSize(w, h) {
    this.composer.setSize(w, h);
  }

  tweenTo(props, dur = 0.6, ease = 'power2.inOut') {
    return gsap.to(this.state, { ...props, duration: dur, ease, overwrite: 'auto' });
  }

  focus(on, dist = 0.26) {
    if (on) {
      this.dofPass.enabled = true;
      if (this.dof.cocMaterial) {
        this.dof.cocMaterial.focusDistance = dist;
        this.dof.cocMaterial.focusRange = 0.12;
      }
    }
    gsap.to(this.state, {
      dof: on ? 4 : 0, duration: on ? 0.9 : 0.6, ease: 'power2.inOut', overwrite: 'auto',
      onComplete: () => { if (!on) this.dofPass.enabled = false; },
    });
  }

  pulse({ bloom = 3, chroma = 0.004, dur = 1.2 } = {}) {
    gsap.fromTo(this.state, { bloom, chroma }, { bloom: 0.7, chroma: 0, duration: dur, ease: 'power3.out', overwrite: 'auto' });
  }

  render(dt) {
    const s = this.state;
    this.bloom.intensity = s.bloom;
    this.chroma.offset.set(s.chroma, s.chroma * 0.6);
    this.chromaPass.enabled = s.chroma > 0.00005;
    this.dof.bokehScale = s.dof;
    this.vignette.darkness = s.vig;
    this.bc.brightness = s.bright;
    this.composer.render(dt);
  }
}
