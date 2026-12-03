import * as THREE from 'three';

const DURATION = 0.9;
const CANVAS_HEIGHT = 96;

export class ScorePopup {
  constructor(x, y, z, text) {
    this.age = 0;
    const pixelRatio = Math.min(globalThis.devicePixelRatio ?? 1, 2);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const font = '700 64px Bungee, monospace';
    context.font = font;
    const width = Math.ceil(context.measureText(text).width) + 32;
    canvas.width = Math.ceil(width * pixelRatio);
    canvas.height = Math.ceil(CANVAS_HEIGHT * pixelRatio);

    context.font = font;
    context.scale(pixelRatio, pixelRatio);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = 10;
    context.strokeStyle = '#111111';
    context.strokeText(text, width / 2, CANVAS_HEIGHT / 2);
    context.fillStyle = '#ffe14d';
    context.fillText(text, width / 2, CANVAS_HEIGHT / 2);

    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.SpriteMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.object = new THREE.Sprite(this.material);
    this.object.position.set(x, y, z);
    this.object.scale.set((width / CANVAS_HEIGHT) * 0.9, 0.9, 1);
    this.object.renderOrder = 1000;
  }

  update(dt) {
    this.age += dt;
    const progress = Math.min(1, this.age / DURATION);
    this.object.position.y += dt * 1.4;
    this.material.opacity = progress < 0.55 ? 1 : 1 - (progress - 0.55) / 0.45;
    return progress >= 1;
  }

  dispose() {
    this.object.removeFromParent();
    this.texture.dispose();
    this.material.dispose();
  }
}
