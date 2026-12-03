import * as THREE from 'three';

const DEFAULT_CAPACITY = 256;

// Janela de segurança quando não há câmera disponível. Com câmera, o corte usa
// o frustum real e mantém também os anéis dentro do alcance da sombra.
export const RING_CULL_RANGE = 48;
const RING_SHADOW_RANGE = 20;

/**
 * Desenha os anéis visíveis com uma única InstancedMesh. Cada anel mantém seu próprio
 * modelo lógico (rotação, coleta e faíscas), mas a malha visível é compartilhada.
 */
export class RingInstances {
  constructor(scene, capacity = DEFAULT_CAPACITY) {
    this.scene = scene;
    this.capacity = capacity;
    this.mesh = null;
    this.entries = [];
    this.frustum = new THREE.Frustum();
    this.projection = new THREE.Matrix4();
    this.sphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
  }

  add(entity) {
    const visual = entity.model?.model;
    if (!visual) return false;
    if (this.entries.some((entry) => entry.entity === entity)) return true;

    let template = null;
    visual.traverse((object) => {
      if (!template && object.isMesh) template = object;
    });
    if (!template) return false;
    // Um anel especial com outra geometria/material não pode entrar neste lote;
    // nesse caso a cena desenha o modelo individualmente.
    if (this.mesh && (template.geometry !== this.mesh.geometry ||
        template.material !== this.mesh.material)) return false;

    if (!this.mesh) {
      this.mesh = new THREE.InstancedMesh(template.geometry, template.material, this.capacity);
      this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.mesh.frustumCulled = false;
      // A malha instanciada entra no shadow map como um único objeto; os anéis
      // visíveis continuam projetando sombra sem voltar a custar 72 draw calls.
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = true;
      this.mesh.name = 'instanced-rings';
      this.scene.add(this.mesh);
    }

    // O visual original fica só como fonte de transformação; as faíscas continuam
    // presas à raiz da entidade, que permanece na cena.
    visual.visible = false;
    this.entries.push({ entity, template });
    this.scene.add(entity.getModel3D().getObject3D());
    return true;
  }

  remove(entity) {
    const index = this.entries.findIndex((entry) => entry.entity === entity);
    if (index === -1) return false;
    this.entries.splice(index, 1);
    entity.getModel3D().getObject3D().removeFromParent();
    return true;
  }

  update(camera = null, playerX = null, range = RING_CULL_RANGE) {
    if (!this.mesh) return;
    if (camera) {
      camera.updateMatrixWorld();
      this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.frustum.setFromProjectionMatrix(this.projection);
    }
    const total = Math.min(this.entries.length, this.capacity);
    let visible = 0;
    // Uma atualização para toda a cena em vez de uma por anel.
    this.scene.updateMatrixWorld();
    for (let i = 0; i < total; i++) {
      const { entity, template } = this.entries[i];
      if (entity.logic.active === false) continue;
      // Anéis fora do frustum continuam na cena lógica, mas não entram no lote
      // instanciado. A janela de sombra evita perder sombras na borda da tela.
      if (camera) {
        const position = entity.logic.getPosition();
        this.sphere.center.set(position.x, position.y, position.z);
        const inView = this.frustum.intersectsSphere(this.sphere);
        const inShadow = playerX !== null &&
          Math.abs(position.x - playerX) <= RING_SHADOW_RANGE;
        if (!inView && !inShadow) continue;
      } else if (playerX !== null &&
          Math.abs(entity.logic.getPosition().x - playerX) > range) continue;
      this.mesh.setMatrixAt(visible, template.matrixWorld);
      visible++;
    }
    this.mesh.count = visible;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh = null;
    this.entries = [];
  }
}
