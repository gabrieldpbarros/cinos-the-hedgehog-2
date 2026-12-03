import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Chunk, chunkStrategies } from '../src/game/logic/terrain/Chunk.js';
import { BridgeChunkModel, getBridgeGeometry } from '../src/game/rendering/terrain/BridgeChunkModel.js';
import { createFinishLine } from '../src/game/rendering/FinishLine.js';
import { RENDERER_OPTIONS, SceneView } from '../src/game/rendering/SceneView.js';

test('pontes compartilham a mesma geometria e só mudam de posição', () => {
  const low = new BridgeChunkModel(new Chunk(0, chunkStrategies.bridge, 0));
  const high = new BridgeChunkModel(new Chunk(40, chunkStrategies.bridge, 3));
  const lowMesh = low.getChunkModel();
  const highMesh = high.getChunkModel();

  assert.equal(lowMesh.geometry, highMesh.geometry);
  assert.equal(lowMesh.geometry, getBridgeGeometry());
  assert.deepEqual(highMesh.position.toArray(), [40, 3, 0]);

  const lowBox = new THREE.Box3().setFromObject(lowMesh);
  const highBox = new THREE.Box3().setFromObject(highMesh);
  assert.ok(Math.abs(highBox.min.y - lowBox.min.y - 3) < 1e-6);
  assert.ok(Math.abs(highBox.max.y - lowBox.max.y - 3) < 1e-6);
});

test('remover uma ponte não descarta a geometria compartilhada', () => {
  const geometry = getBridgeGeometry();
  let disposed = false;
  const onDispose = () => { disposed = true; };
  geometry.addEventListener('dispose', onDispose);

  const bridge = new BridgeChunkModel(new Chunk(0, chunkStrategies.bridge, 0));
  bridge.getChunkModel();
  bridge.destroyChunk();

  geometry.removeEventListener('dispose', onDispose);
  assert.equal(disposed, false);
  assert.equal(bridge.model, null);
});

test('a linha de chegada é uma única malha com postes e quadriculado', () => {
  const finish = createFinishLine(100, 2);
  finish.updateMatrixWorld(true);

  assert.ok(finish.isMesh);
  assert.ok(finish.material.vertexColors);
  // 2 postes + 12 × 2 quadrados, 24 vértices por caixa.
  assert.equal(finish.geometry.attributes.position.count, 26 * 24);
  assert.equal(finish.geometry.attributes.color.count, 26 * 24);

  const box = new THREE.Box3().setFromObject(finish);
  assert.ok(Math.abs(box.min.y - 2) < 1e-6, 'os postes partem do chão');
  assert.ok(Math.abs(box.max.y - 6.56) < 1e-6, 'o quadriculado termina no topo do pórtico');
  assert.ok(Math.abs(box.min.z + 3.65) < 1e-6 && Math.abs(box.max.z - 3.65) < 1e-6);
  assert.ok(Math.abs(box.min.x - 99.85) < 1e-6 && Math.abs(box.max.x - 100.15) < 1e-6);
});

test('o aquecimento compila numa camada oculta e desenha o quadro de sombra em 1x1', async () => {
  const fakeContext = new Proxy({ measureText: () => ({ width: 10 }) }, {
    get: (target, key) => (key in target ? target[key] : () => {}),
    set: () => true,
  });
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => fakeContext }),
  };
  const previousWarn = console.warn;
  console.warn = () => {};

  try {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    let compiled = null;
    let rendered = null;
    const view = Object.create(SceneView.prototype);
    Object.assign(view, {
      scene,
      activeCamera: camera,
      renderer: {
        viewport: new THREE.Vector4(0, 0, 800, 600),
        compileAsync: async (target) => {
          const types = [];
          target.getObjectByName('shader-warm-up').traverse((object) => {
            if (object.isSprite) types.push('sprite');
            else if (object.isMesh) types.push(object.material.type);
          });
          compiled = types;
        },
        getViewport(target) { return target.copy(this.viewport); },
        setViewport(x, y, w, h) {
          if (x.isVector4) this.viewport.copy(x);
          else this.viewport.set(x, y, w, h);
        },
        render(target, renderCamera) {
          const group = target.getObjectByName('shader-warm-up');
          let seen = true;
          group.traverse((object) => {
            if (object.isMesh || object.isSprite) seen &&= object.layers.test(renderCamera.layers);
          });
          rendered = { viewport: this.viewport.toArray(), seen };
        },
      },
    });

    await view.warmUp();

    assert.ok(compiled.includes('sprite'), 'popup de pontos');
    assert.ok(compiled.includes('MeshBasicMaterial'), 'fumaça');
    assert.ok(compiled.includes('MeshStandardMaterial'), 'ponte e linha de chegada');
    assert.deepEqual(rendered, { viewport: [0, 0, 1, 1], seen: true }, 'quadro de sombra em 1x1 com a camada ativa');
    assert.deepEqual(view.renderer.viewport.toArray(), [0, 0, 800, 600], 'viewport restaurado');

    // As cópias continuam na cena, mas nenhuma câmera do jogo as enxerga.
    const gameCamera = new THREE.Layers();
    assert.equal(view.warmUpGroup.parent, scene);
    assert.ok(camera.layers.test(gameCamera) && camera.layers.mask === gameCamera.mask, 'câmera volta ao normal');
    view.warmUpGroup.traverse((object) => {
      assert.equal(object.layers.test(gameCamera), false);
    });
  } finally {
    globalThis.document = previousDocument;
    console.warn = previousWarn;
  }
});

test('o renderer pede a GPU dedicada sem mudar o antialiasing', () => {
  assert.equal(RENDERER_OPTIONS.powerPreference, 'high-performance');
  assert.equal(RENDERER_OPTIONS.antialias, true);
});
