import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Chunk, bridgeSagAt } from '../../logic/terrain/Chunk.js';
import { WATER_Y } from '../../constants.js';

// Ponte de corda sobre a agua: troncos horizontais atravessam a pista e cordas
// na altura do tabuleiro os mantem unidos. Um unico tronco e omitido em cada
// ponto de salto, deixando um vao estreito por onde o peixe passa sem recortar
// a madeira. As cordas continuam cobrindo o vao sob os pes do Sonic.
export const FISH_SPAWN_X = [8, 20, 32];
export const FISH_SPAWN_Z = 0.1;

const LOG_SPACING = 0.8;
const LOG_RADIUS = 0.40;
const SINGLE_LOG_GAP = 0.1;
const LOG_COLORS = [0x9a6333, 0xa9703c, 0x87542a];

// A ponte e mais estreita que o chunk de terra, como no original.
const BRIDGE_DEPTH = 7;
const ROPE_Z = [-3.2, 0, 3.2];
const ROPE_RADIUS = 0.07;
const ROPE_COLOR = 0x5b3b22;

// Vigas longitudinais e travessas escuras dao volume a estrutura.
const BEAM_RADIUS = 0.18;
const BEAM_COLOR = 0x5a3518;
const BEAM_Z = BRIDGE_DEPTH / 2 - 0.45;
const CROSS_BEAM_X = [4, 16, 28, 36];
const CROSS_BEAM_RADIUS = 0.12;
const CROSS_BEAM_COLOR = 0x4a2b14;

// Postes de amarração nas pontas, ligados às cordas do tabuleiro.
const POST_OFFSET = 0.6;
const POST_RADIUS = 0.24;
const POST_HEIGHT = 2.2;
const POST_COLOR = 0x5c361b;
const BAND_COLOR = 0xffc23d;
const ANCHOR_INSET = 5;
const BRACE_RADIUS = 0.09;

let bridgeMaterial;
export function getBridgeMaterial() {
  bridgeMaterial ??= new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    flatShading: true,
  });
  return bridgeMaterial;
}

function paint(geometry, color) {
  const tint = new THREE.Color(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = tint.r;
    colors[i * 3 + 1] = tint.g;
    colors[i * 3 + 2] = tint.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function ropeBetween(a, b, radius, color) {
  const direction = new THREE.Vector3().subVectors(b, a);
  const geometry = new THREE.CylinderGeometry(radius, radius, direction.length(), 6);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), direction.clone().normalize(),
  ));
  const middle = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  geometry.translate(middle.x, middle.y, middle.z);
  return paint(geometry, color);
}

function ropeGeometry(z, height, length, radius) {
  const points = [];
  for (let x = 0; x <= length; x++) {
    points.push(new THREE.Vector3(x, height - bridgeSagAt(x, length) + 0.01, z));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, length, radius, 6, false);
}

// Toda a ponte depende da altura do tabuleiro só como deslocamento em Y. Por isso a
// geometria é montada uma única vez em Y = 0 e compartilhada por todos os chunks de
// ponte; cada chunk só posiciona o mesh na sua altura. Isso evita refazer e reenviar
// à GPU cerca de 60 cilindros fundidos sempre que uma ponte nova aparece.
let sharedBridgeGeometry;
export function getBridgeGeometry() {
  sharedBridgeGeometry ??= buildBridgeGeometry();
  return sharedBridgeGeometry;
}

function buildBridgeGeometry() {
  const length = Chunk.length;
  const width = BRIDGE_DEPTH;
  const height = 0;
  const parts = [];

  let logIndex = 0;
  for (let x = 0; x < length; x += LOG_SPACING) {
    if (FISH_SPAWN_X.some((spawn) => Math.abs(x - spawn) < SINGLE_LOG_GAP)) continue;

    const log = new THREE.CylinderGeometry(LOG_RADIUS, LOG_RADIUS, width - 0.4, 8);
    log.rotateX(Math.PI / 2);
    log.translate(x, height - bridgeSagAt(x, length) - LOG_RADIUS, 0);
    parts.push(paint(log, LOG_COLORS[logIndex % LOG_COLORS.length]));
    logIndex += 1;
  }

  // Vigas longitudinais logo abaixo dos troncos.
  for (const z of [-BEAM_Z, BEAM_Z]) {
    parts.push(paint(
      ropeGeometry(z, height - 0.88, length, BEAM_RADIUS),
      BEAM_COLOR,
    ));
  }

  // Travessas escuras entre as vigas, exceto nos vaos dos peixes.
  for (const x of CROSS_BEAM_X) {
    const y = height - bridgeSagAt(x, length) - 0.82;
    parts.push(ropeBetween(
      new THREE.Vector3(x, y, -width / 2 + 0.3),
      new THREE.Vector3(x, y, width / 2 - 0.3),
      CROSS_BEAM_RADIUS,
      CROSS_BEAM_COLOR,
    ));
  }

  // Cordas mais grossas e escuras para contrastar com a madeira.
  for (const z of ROPE_Z) {
    parts.push(paint(ropeGeometry(z, height, length, ROPE_RADIUS), ROPE_COLOR));
  }

  // Postes nas duas bordas das pontas e cordas que os ligam ao tabuleiro.
  for (const x of [POST_OFFSET, length - POST_OFFSET]) {
    for (const z of ROPE_Z.filter((value) => value !== 0)) {
      const postZ = Math.sign(z) * (width / 2 - 0.3);
      // O poste desce ate a agua para sustentar tambem o chunk de ponte
      // seguinte quando dois chunks se encontram.
      const postTop = height - 0.3 + POST_HEIGHT;
      const postBottom = height + WATER_Y - 0.5;
      const post = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, postTop - postBottom, 8);
      post.translate(x, (postTop + postBottom) / 2, postZ);
      parts.push(paint(post, POST_COLOR));

      for (const bandY of [height + 0.4, height + 1.4]) {
        const band = new THREE.CylinderGeometry(POST_RADIUS + 0.03, POST_RADIUS + 0.03, 0.12, 8);
        band.translate(x, bandY, postZ);
        parts.push(paint(band, BAND_COLOR));
      }

      const innerX = x < length / 2 ? x + ANCHOR_INSET : x - ANCHOR_INSET;
      parts.push(ropeBetween(
        new THREE.Vector3(x, height - 0.3 + POST_HEIGHT, postZ),
        new THREE.Vector3(innerX, height - bridgeSagAt(innerX, length) + 0.05, z),
        BRACE_RADIUS,
        ROPE_COLOR,
      ));
    }
  }

  const geometry = mergeGeometries(parts, false);
  geometry.computeVertexNormals();
  for (const part of parts) part.dispose();
  return geometry;
}

export class BridgeChunkModel {
  constructor(chunk) {
    this.chunk = chunk;
    this.initialX = chunk.initialX;
    this.materials = [getBridgeMaterial()];
    this.model = null;
  }

  getChunkModel() {
    if (this.model) return this.model;

    this.model = new THREE.Mesh(getBridgeGeometry(), getBridgeMaterial());
    this.model.position.set(this.initialX, this.chunk.baseY, 0);
    this.model.matrixAutoUpdate = false;
    this.model.updateMatrix();
    this.model.receiveShadow = true;
    this.model.castShadow = true;
    return this.model;
  }

  destroyChunk() {
    if (!this.model) return;
    // A geometria é compartilhada entre as pontes: não pode ser descartada aqui.
    this.model.removeFromParent();
    this.model = null;
  }
}
