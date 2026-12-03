import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Chunk, chunkStrategies } from '../src/game/logic/terrain/Chunk.js';
import { BridgeChunkModel, getBridgeGeometry } from '../src/game/rendering/terrain/BridgeChunkModel.js';
import { createFinishLine } from '../src/game/rendering/FinishLine.js';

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
