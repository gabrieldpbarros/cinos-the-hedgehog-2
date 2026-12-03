import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const POST_COLOR = 0xe53935;
const DARK_COLOR = 0x171717;
const LIGHT_COLOR = 0xffffff;
const ROWS = 12;
const COLUMNS = 2;
const SQUARE = 0.38;

function paint(geometry, color) {
  const tint = new THREE.Color(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Pórtico de chegada com os postes e a faixa quadriculada fundidos em uma única malha.
 * Antes eram 26 meshes (e 26 chamadas de desenho); as cores agora vêm dos vértices,
 * com o mesmo material padrão de antes, então o visual não muda.
 */
export function createFinishLine(x, groundY) {
  const parts = [];

  for (const z of [-3.5, 3.5]) {
    const post = new THREE.BoxGeometry(0.3, 4.5, 0.3);
    post.translate(0, 2.25, z);
    parts.push(paint(post, POST_COLOR));
  }

  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const square = new THREE.BoxGeometry(0.22, SQUARE, SQUARE);
      square.translate(0, 4.37 - row * SQUARE, (column - 0.5) * 0.4);
      parts.push(paint(square, (row + column) % 2 === 0 ? LIGHT_COLOR : DARK_COLOR));
    }
  }

  const geometry = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true }),
  );
  mesh.name = 'finish-line';
  mesh.position.set(x, groundY, 0);
  // O pórtico nunca se move depois de criado.
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}
