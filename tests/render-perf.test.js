import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createFinishLine } from '../src/game/rendering/FinishLine.js';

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
