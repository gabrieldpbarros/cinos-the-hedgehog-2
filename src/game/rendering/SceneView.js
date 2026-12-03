import * as THREE from 'three';
import { TerrainModel } from './terrain/TerrainModel.js';
import { getTerrainMaterials } from './terrain/GreenHillChunkModel.js';
import { SceneLighting } from './SceneLighting.js';
import { Backdrop } from './background/Backdrop.js';
import { RingInstances } from './entities/RingInstances.js';
import { SmokePuff } from './effects/SmokePuff.js';
import { ScorePopup } from './effects/ScorePopup.js';
import { createFinishLine } from './FinishLine.js';
import { getBridgeGeometry, getBridgeMaterial } from './terrain/BridgeChunkModel.js';
import { createFishModel } from './entities/FishModel.js';

// Em notebooks com duas GPUs, o navegador costuma criar o contexto WebGL na integrada.
// "high-performance" pede a dedicada; é só um pedido (o navegador e o sistema decidem),
// e não muda nada na imagem.
export const RENDERER_OPTIONS = Object.freeze({
  antialias: true,
  powerPreference: 'high-performance',
});

// Camada usada só pelas cópias do aquecimento de shaders.
const WARM_UP_LAYER = 31;

export class SceneView {
  constructor(canvas) {
    this.canvas = canvas;

    this.scene = new THREE.Scene();

    this.cameras = {
      side: new THREE.PerspectiveCamera(60, 1, 0.1, 1000),
      oneQuarter: new THREE.PerspectiveCamera(60, 1, 0.1, 1000),
    };
    this.cameras.side.position.set(0, 3, 12);
    this.cameras.oneQuarter.position.set(-9, 4, 8); // editar para 1/4

    this.activeCamera = this.cameras.side;

    this.renderer = new THREE.WebGLRenderer({ canvas, ...RENDERER_OPTIONS });
    // Em telas Retina, 2x multiplica a área de pixels por quatro. 1,5x preserva a
    // nitidez sem dobrar o custo de preenchimento da cena.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.lighting = new SceneLighting(this.scene);

    // Céu, água, colinas e nuvens procedurais (low poly)
    this.backdrop = new Backdrop(this.scene, getTerrainMaterials());
    this.ringInstances = new RingInstances(this.scene);
    this.effects = [];

    this.resize(window.innerWidth, window.innerHeight);
  }

  drawChunks(chunks) {
    // Ground
    this.terrainModel = new TerrainModel("green_hill");
    this.terrainModel.createGround(chunks);
    this.scene.add(this.terrainModel.getGround());
  }

  updateChunks(chunks) {
    this.terrainModel.updateGround(chunks);
  }

  drawFinishLine(x, groundY) {
    this.finishLine = createFinishLine(x, groundY);
    this.scene.add(this.finishLine);
  }

  /**
   * Compila de antemão os shaders de tudo o que só aparece no meio da corrida (fumaça,
   * popup de pontos, ponte, peixe e linha de chegada). Sem isso, a primeira ocorrência de
   * cada um compila o programa na hora e o jogo engasga, justamente ao derrotar o primeiro
   * inimigo.
   *
   * As cópias ficam numa camada própria, que as câmeras do jogo não enxergam. Assim o
   * aquecimento roda em segundo plano, sem atrasar o início da corrida, e as cópias nunca
   * aparecem. Elas também nunca são descartadas: descartar o material liberaria o
   * programa compilado.
   */
  async warmUp() {
    const group = new THREE.Group();
    group.name = 'shader-warm-up';
    group.add(new SmokePuff(0, 0, 0).object);
    group.add(new ScorePopup(0, 0, 0, '0').object);
    group.add(createFinishLine(0, 0));
    // receiveShadow entra na chave do programa: as cópias precisam das mesmas flags
    // que a ponte e o peixe recebem na cena real.
    const shadowed = [new THREE.Mesh(getBridgeGeometry(), getBridgeMaterial())];
    try {
      shadowed.push((await createFishModel()).getObject3D());
    } catch (error) {
      console.warn('Peixe fora do aquecimento de shaders:', error);
    }
    for (const object of shadowed) {
      object.traverse((child) => {
        if (child.isMesh) child.castShadow = child.receiveShadow = true;
      });
      group.add(object);
    }
    group.traverse((object) => {
      object.layers.set(WARM_UP_LAYER);
      // Desenhadas sempre que a camada estiver ativa, mesmo fora do frustum.
      object.frustumCulled = false;
    });
    this.scene.add(group);
    this.warmUpGroup = group;

    try {
      await this.renderer.compileAsync(this.scene, this.activeCamera);
      this.renderWarmUpFrame();
    } catch (error) {
      console.warn('Falha no aquecimento de shaders:', error);
    }
  }

  // compileAsync não cobre o passe de sombra nem envia as geometrias à GPU. Um quadro
  // com a camada de aquecimento ativa, desenhado na própria tela com viewport de 1×1,
  // resolve os dois e usa os mesmos programas da tela (um alvo fora da tela criaria
  // variantes que nunca seriam usadas). O pixel é sobrescrito no quadro seguinte.
  renderWarmUpFrame() {
    const camera = this.activeCamera;
    const viewport = this.renderer.getViewport(new THREE.Vector4());
    camera.layers.enable(WARM_UP_LAYER);
    this.renderer.setViewport(0, 0, 1, 1);
    try {
      this.renderer.render(this.scene, camera);
    } finally {
      this.renderer.setViewport(viewport);
      camera.layers.disable(WARM_UP_LAYER);
    }
  }

  drawEntity(entity) {
    if (entity.logic?.type === 'ring' && this.ringInstances.add(entity)) return;

    const model = entity.getModel3D().getObject3D();
    // Projéteis não entram no shadow map. Anéis normalmente são instanciados, mas
    // um anel especial que caia no caminho individual também deve projetar sombra.
    const castsShadow = entity.logic?.type !== 'projectile';
    model.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = castsShadow;
      object.receiveShadow = true;
    });
    this.scene.add(model);
  }

  removeEntity(entity) {
    if (entity.logic?.type === 'ring' && this.ringInstances.remove(entity)) {
      entity.model.dispose?.();
      return;
    }
    entity.getModel3D().getObject3D().removeFromParent();
    entity.model.dispose?.();
  }

  spawnEffect(effect) {
    let item = null;
    if (effect.type === 'smoke') {
      item = new SmokePuff(effect.x, effect.y, effect.z);
    } else if (effect.type === 'score') {
      item = new ScorePopup(effect.x, effect.y, effect.z, effect.text);
    }
    if (!item) return;
    this.effects.push(item);
    this.scene.add(item.object);
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      if (!this.effects[i].update(dt)) continue;
      this.effects[i].dispose();
      this.effects.splice(i, 1);
    }
  }

  resize(w, h) {
    Object.values(this.cameras).forEach((cam) => {
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    });
    this.renderer.setSize(w, h);
  }

  switchCamera() {
    this.activeCamera =
      this.activeCamera === this.cameras.side
        ? this.cameras.oneQuarter
        : this.cameras.side;
  }

  sync(playerPosition, terrainY, dt = 0) {
    const { x } = playerPosition;
    this.cameras.side.position.set(x, terrainY + 4.5, 12);
    this.cameras.side.lookAt(x, terrainY + 1, 0);
    this.cameras.oneQuarter.position.set(x - 8, terrainY + 6, 8);
    this.cameras.oneQuarter.lookAt(x, terrainY + 1, 0);

    this.lighting.followTerrain(x, terrainY);
    this.ringInstances.update(this.activeCamera, x);
    this.updateEffects(dt);
    this.backdrop.advance(dt);
  }

  render() {
    this.backdrop.follow(this.activeCamera);
    this.renderer.render(this.scene, this.activeCamera);
  }
}
