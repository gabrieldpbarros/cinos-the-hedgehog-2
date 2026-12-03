import { PlayerController } from "./logic/controllers/PlayerController.js";
import { StaticController } from "./logic/controllers/StaticController.js";
import { Terrain } from "./logic/terrain/Terrain.js";
import { Sonic } from "./logic/entities/Sonic.js";
import { BuzzBomber } from "./logic/entities/BuzzBomber.js";
import { Obstacle } from "./logic/entities/Obstacle.js";
import { Fish } from "./logic/entities/Fish.js";
import { createSonicModel } from "./rendering/entities/SonicModel.js";
import { createBuzzBomberModel } from "./rendering/entities/BuzzBomberModel.js";
import { createObstacleModel } from "./rendering/entities/ObstacleModel.js";
import { createFishModel } from "./rendering/entities/FishModel.js";
import { FISH_SPAWN_X, FISH_SPAWN_Z } from "./rendering/terrain/BridgeChunkModel.js";
import { FISH } from "./constants.js";
import { Score } from "./logic/Score.js";
import { Entity } from "./entities/Entity.js";
import { Ring, RING } from './logic/entities/Ring.js';
import { RingModel, loadRingTemplate } from './rendering/entities/RingModel.js';

async function makeSonic(groundAt) {
  const sonicLogic = new Sonic(
    0, 0, 0,
    'player',
    true,
    groundAt,
  );
  const sonicModel = await createSonicModel();

  return new Entity(
    sonicLogic,
    sonicModel
  );
}

async function makeBuzzBomber(x = 5, y = 3) {
  const buzzBomberLogic = new BuzzBomber(
    x, y, 0,
    'enemy',
    false,
  );
  const buzzBomberModel = await createBuzzBomberModel();

  const buzzBomber = new Entity(
    buzzBomberLogic,
    buzzBomberModel
  );
  const { length, heigth, depth } = buzzBomber.logic.hitboxDim;
  buzzBomber.setHitbox(length * 0.8, heigth, depth);
  return buzzBomber;
}

function makeObstacle(x, groundY) {
  const obstacle = new Entity(
    new Obstacle(x, groundY, 0),
    createObstacleModel(),
  );
  const { length, heigth, depth } = obstacle.logic.hitboxDim;
  obstacle.setHitbox(length * 0.85, heigth * 0.85, depth * 0.85);
  obstacle.setOnGround(groundY);
  return obstacle;
}

async function makeFish(x = 0, y = 0, z = FISH_SPAWN_Z) {
  const fishLogic = new Fish(x, y, z);
  const fishModel = await createFishModel();
  const fish = new Entity(fishLogic, fishModel);
  const { length, heigth, depth } = fish.logic.hitboxDim;
  fish.setHitbox(length * 0.8, heigth * 0.8, depth * 0.8);
  return fish;
}

export class Level {
  constructor(mainInput, finishDistance = 1000, options = {}) {
    this.mainInput = mainInput;
    this.finishDistance = finishDistance;
    this.finishX = null;
    this.ringsCollected = 0;
    this.ringBalance = 0;
    this.score = new Score();
    this.rings = [];
    this.ringLayouts = new Map();
    this.bridgeFishLayouts = new Map();
    this.hitboxesVisible = false;
    this.scatterSequence = 0;

    this.random = options.random ?? Math.random;
    this.audio = options.audio ?? null;
    this.spawnHazards = options.spawnHazards ?? true;
    // Maior que a área visível da segunda câmera; evita hazards "nascendo" na tela.
    this.spawnAheadDistance = 140;
    this.minSpawnGap = 10;
    this.maxSpawnGap = 20;
    this.nextSpawnX = 14;
    this.spawnedEntities = [];
    this.spawnPromise = null;
    this.spawnBridgePromise = null;
    this.enemies = [];
    this.obstacles = [];
  }

  overlapsHazard(x, y, width, height) {
    return [...this.enemies, ...this.obstacles].some(({ logic }) => {
      const position = logic.getPosition();
      const hitbox = logic.hitboxDim;
      return Math.abs(x - position.x) < (width + hitbox.length) / 2 &&
        Math.abs(y - position.y) < (height + hitbox.heigth) / 2;
    });
  }

  overlapsStaticRing(x, y, width, height) {
    return this.rings.some(({ logic }) => {
      if (!logic.active || logic.scattered) return false;
      const position = logic.getPosition();
      const hitbox = logic.hitboxDim;
      return Math.abs(x - position.x) < (width + hitbox.length) / 2 &&
        Math.abs(y - position.y) < (height + hitbox.heigth) / 2;
    });
  }

  async buildLevel() {
    // terreno
    this.startPosX = 0;
    this.finishX = this.startPosX + this.finishDistance;
    this.terrain   = new Terrain(this.startPosX);
    this.startPosY = this.terrain.getHeightAt(this.startPosX);

    // entidades
    this.entities   = [];
    this.sonic      = await makeSonic((x) => {
      const height = this.terrain.getHeightAt(x);
      if (height === null) return null;

      return { height, normal: this.terrain.getNormalVectorAt(x) };
    });
    this.buzzBomber = await makeBuzzBomber();

    this.entities.push(this.sonic);
    this.enemies = [this.buzzBomber];
    this.obstacles = [];
    this.spawnedEntities = [];
    this.sonic.setOnGround(this.startPosY);
    for (const enemy of this.enemies) {
      enemy.controller = new StaticController(enemy);
      enemy.setOnGround(this.terrain.getHeightAt(enemy.logic.getPosition().x) + 0.5);
      this.entities.push(enemy);
    }

    // controladores
    this.player = new PlayerController(this.sonic, this.mainInput);
    this.ringTemplate = await loadRingTemplate();
    this.syncRingChunks();
    if (this.spawnHazards) {
      await this.spawnAhead(this.startPosX);
      await this.spawnBridgeFish();
      // O jogo desenha todas as entidades ao iniciar; só as futuras viram "added".
      this.spawnedEntities = [];
    }
  }

  syncRingChunks() {
    const added = [];
    const activeChunks = new Set(this.terrain.chunks.map((chunk) => chunk.initialX));
    const removed = this.rings.filter((ring) =>
      !ring.logic.scattered && !activeChunks.has(ring.logic.chunkX));
    const gone = new Set(removed);
    this.rings = this.rings.filter((ring) => !gone.has(ring));
    this.entities = this.entities.filter((entity) => !gone.has(entity));
    for (const x of this.ringLayouts.keys()) {
      if (!activeChunks.has(x)) this.ringLayouts.delete(x);
    }
    for (const chunk of this.terrain.chunks) {
      if (this.ringLayouts.has(chunk.initialX)) continue;
      this.ringLayouts.set(chunk.initialX, new Set());
      // O primeiro trio (x=1, 2, 3) antecede o inimigo em x=5 em qualquer rampa.
      const offsets = [11, 12, 13, 22, 24, 26, 32, 34, 36];
      offsets.forEach((offset, index) => {
        const x = chunk.initialX + offset;
        if (x < this.startPosX || x >= this.finishX) return;
        const y = chunk.getHeightAtX(x) + (index >= 6 ? 2.8 : 0.7);
        // Não cria anel dentro de um inimigo ou espinho já existente.
        if (this.overlapsHazard(x, y, RING.hitbox, RING.hitbox)) return;
        const logic = new Ring(x, y, `${chunk.initialX}:${index}`, chunk.initialX);
        const ring = new Entity(logic, new RingModel(this.ringTemplate));
        ring.setHitbox(RING.hitbox, RING.hitbox, RING.depth);
        if (this.hitboxesVisible) ring.toggleHitboxVisual();
        this.rings.push(ring);
        this.entities.push(ring);
        added.push(ring);
      });
    }
    return { added, removed };
  }

  collectRings() {
    for (const ring of this.rings) {
      if (!ring.logic.active || ring.logic.hitboxActive === false ||
          !this.sonic.logic.checkCollision(ring.logic)) continue;
      ring.logic.collect();
      this.ringBalance = Math.min(999, this.ringBalance + 1);
      this.ringsCollected++;
      this.score.addRing();
      this.ringLayouts.get(ring.logic.chunkX)?.add(ring.logic.id);
      ring.model.update(0, ring.logic);
      this.audio?.play('ring');
    }
  }

  removeRings(rings) {
    const gone = new Set(rings);
    this.rings = this.rings.filter((ring) => !gone.has(ring));
    this.entities = this.entities.filter((entity) => !gone.has(entity));
  }

  scatterRings(balance) {
    const count = Math.min(balance, RING.scatterLimit);
    const scattered = this.rings.filter((ring) => ring.logic.scattered && ring.logic.active && !ring.logic.finished);
    const removed = scattered.slice(0, Math.max(0, scattered.length + count - RING.scatterLimit));
    this.removeRings(removed);
    const added = [];
    const { x, y } = this.sonic.logic.getPosition();
    for (let i = 0; i < count; i++) {
      const pair = Math.floor((i % 16) / 2);
      const angle = (101.25 + pair * 22.5) * Math.PI / 180;
      const magnitude = RING.scatterSpeed * (i < 16 ? 1 : 0.5);
      // O leque do GDD é refletido para o semiplano superior do nosso X/Y.
      const vx = (i % 2 === 0 ? -1 : 1) * Math.abs(Math.cos(angle)) * magnitude;
      const vy = Math.abs(Math.sin(angle)) * magnitude;
      const logic = new Ring(x, y, `scatter:${this.scatterSequence++}`, null);
      logic.scatter(vx, vy, this.terrain);
      const ring = new Entity(logic, new RingModel(this.ringTemplate));
      ring.setHitbox(RING.hitbox, RING.hitbox, RING.depth);
      if (this.hitboxesVisible) ring.toggleHitboxVisual();
      this.rings.push(ring);
      this.entities.push(ring);
      added.push(ring);
    }
    return { added, removed };
  }

  spawnAhead(playerX) {
    if (!this.spawnHazards || this.finishX === null) return Promise.resolve();
    if (this.spawnPromise) return this.spawnPromise;
    this.spawnPromise = this.fillAhead(playerX)
      .catch((error) => {
        // Uma falha de carregamento não pode interromper a corrida.
        console.error('Falha ao gerar inimigo ou obstáculo:', error);
      })
      .finally(() => {
        this.spawnPromise = null;
      });
    return this.spawnPromise;
  }

  async fillAhead(playerX) {
    const maxX = Math.min(playerX + this.spawnAheadDistance, this.finishX);
    while (this.nextSpawnX < maxX) {
      const x = this.nextSpawnX;
      const groundY = this.terrain.getHeightAt(x);
      if (groundY !== null) {
        const roll = this.random();
        if (roll < 0.45) {
          await this.spawnEnemy(x, groundY);
        } else if (roll < 0.85) {
          this.spawnObstacle(x, groundY);
        }
      }
      this.nextSpawnX += this.minSpawnGap +
        this.random() * (this.maxSpawnGap - this.minSpawnGap);
    }
  }

  async spawnEnemy(x, groundY) {
    const flyHeight = groundY + 0.8 + this.random() * 2.4;
    const enemy = await makeBuzzBomber(x, flyHeight);
    enemy.controller = new StaticController(enemy);
    enemy.setOnGround(flyHeight);
    if (this.overlapsStaticRing(
      enemy.logic.position.x,
      enemy.logic.position.y,
      enemy.logic.hitboxDim.length,
      enemy.logic.hitboxDim.heigth,
    )) return;
    this.enemies.push(enemy);
    this.entities.push(enemy);
    this.spawnedEntities.push(enemy);
  }

  spawnObstacle(x, groundY) {
    const obstacle = makeObstacle(x, groundY);
    obstacle.controller = new StaticController(obstacle);
    if (this.overlapsStaticRing(
      obstacle.logic.position.x,
      obstacle.logic.position.y,
      obstacle.logic.hitboxDim.length,
      obstacle.logic.hitboxDim.heigth,
    )) {
      obstacle.model.dispose?.();
      return;
    }
    this.obstacles.push(obstacle);
    this.entities.push(obstacle);
    this.spawnedEntities.push(obstacle);
  }

  spawnBridgeFish() {
    if (!this.spawnHazards || this.finishX === null) return Promise.resolve();
    if (this.spawnBridgePromise) return this.spawnBridgePromise;
    this.spawnBridgePromise = this.fillBridgeFish()
      .catch((error) => {
        console.error('Falha ao gerar peixe da ponte:', error);
      })
      .finally(() => {
        this.spawnBridgePromise = null;
      });
    return this.spawnBridgePromise;
  }

  async fillBridgeFish() {
    const activeChunks = new Set(this.terrain.chunks.map((chunk) => chunk.initialX));
    for (const x of this.bridgeFishLayouts.keys()) {
      if (!activeChunks.has(x)) this.bridgeFishLayouts.delete(x);
    }

    for (const chunk of this.terrain.chunks) {
      if (chunk.chunkTypeName !== 'bridge') continue;
      if (this.bridgeFishLayouts.has(chunk.initialX)) continue;
      this.bridgeFishLayouts.set(chunk.initialX, new Set());

      for (const offset of FISH_SPAWN_X) {
        const x = chunk.initialX + offset;
        if (x < this.startPosX || x >= this.finishX) continue;
        const groundY = chunk.getHeightAtX(x);
        const y = groundY - FISH.spawnDepth;
        if (this.overlapsHazard(x, y, 0.8, 0.6) ||
            this.overlapsStaticRing(x, y, 0.8, 0.6)) continue;

        const enemy = await makeFish(x, y);
        enemy.controller = new StaticController(enemy);
        this.enemies.push(enemy);
        this.entities.push(enemy);
        this.spawnedEntities.push(enemy);
      }
    }
  }

  removeHazard(entity) {
    this.enemies = this.enemies.filter((enemy) => enemy !== entity);
    this.obstacles = this.obstacles.filter((obstacle) => obstacle !== entity);
    this.entities = this.entities.filter((item) => item !== entity);
  }

  resolveHazardContact() {
    if (this.sonic.logic.invulnerabilityRemaining > 0) return { added: [], removed: [] };
    for (const enemy of [...this.enemies]) {
      if (!this.sonic.logic.checkCollision(enemy.logic)) continue;
      if (this.sonic.logic.isSpinning()) {
        // Pular/girar sobre o inimigo o derrota e dá um pequeno impulso.
        this.sonic.logic.bounce(Math.abs(this.sonic.logic.jumpSpeed) * 0.65);
        this.audio?.play('stomp');
        const gained = this.score.defeatEnemy();
        const position = enemy.logic.getPosition();
        this.removeHazard(enemy);
        return {
          added: [],
          removed: [enemy],
          effects: [
            { type: 'smoke', x: position.x, y: position.y, z: position.z },
            { type: 'score', x: position.x, y: position.y + 0.9, z: position.z, text: String(gained) },
          ],
        };
      }
      return this.damageOrLose(enemy);
    }
    for (const obstacle of [...this.obstacles]) {
      if (!this.sonic.logic.checkCollision(obstacle.logic)) continue;
      return this.damageOrLose(obstacle);
    }
    return { added: [], removed: [] };
  }

  damageOrLose(hazard) {
    if (this.ringBalance === 0) return { defeated: true, added: [], removed: [] };
    this.audio?.play('hit');
    const previousBalance = this.ringBalance;
    this.ringBalance = 0;
    this.score.loseRings(previousBalance);
    this.sonic.logic.takeHit(hazard.logic.getPosition().x);
    this.sonic.model.update(0, this.sonic.logic);
    return this.scatterRings(previousBalance);
  }

  update(dt) {
    this.score.tick(dt);
    // O limite esquerdo é o penhasco no início do primeiro chunk; o corpo do Sonic encosta nele.
    this.sonic.logic.setMinX(this.terrain.chunks[0].initialX + this.sonic.logic.hitboxDim.length / 2);
    const wasOnGround = this.sonic.logic.onGround;
    const wasBraking = this.sonic.logic.isBraking?.() ?? false;
    this.player.updateEntity(dt);
    if (wasOnGround && !this.sonic.logic.onGround && this.sonic.logic.getSpeed().y > 0) {
      this.audio?.play('jump');
    }
    if (!wasOnGround && this.sonic.logic.onGround) this.audio?.play('land');
    if (!wasBraking && this.sonic.logic.isBraking?.()) this.audio?.play('brake');
    for (const enemy of this.enemies) enemy.controller.updateEntity(dt);
    for (const obstacle of this.obstacles) obstacle.controller.updateEntity(dt);

    const playerX = this.sonic.logic.getPosition().x;
    const chunks = this.terrain.update(playerX);
    this.spawnAhead(playerX);
    this.spawnBridgeFish();
    const ringChanges = this.syncRingChunks();
    for (const ring of this.rings) ring.update(dt);
    const finished = this.rings.filter((ring) => ring.logic.finished);
    this.removeRings(finished);
    this.collectRings();

    const minX = this.terrain.chunks[0].initialX;
    const removed = [...ringChanges.removed, ...finished];
    for (const enemy of [...this.enemies]) {
      if (enemy.logic.getPosition().x >= minX) continue;
      this.removeHazard(enemy);
      removed.push(enemy);
    }
    for (const obstacle of [...this.obstacles]) {
      if (obstacle.logic.getPosition().x >= minX) continue;
      this.removeHazard(obstacle);
      removed.push(obstacle);
    }

    const impact = this.resolveHazardContact();
    const added = [...ringChanges.added, ...impact.added];
    if (this.spawnedEntities.length > 0) {
      added.push(...this.spawnedEntities);
      this.spawnedEntities = [];
    }
    return {
      chunks,
      removed: [...removed, ...impact.removed],
      added,
      defeated: impact.defeated ?? false,
      effects: impact.effects ?? [],
    };
  }

  toggleHitboxes() {
    this.hitboxesVisible = !this.hitboxesVisible;
    for (let entity of this.entities) {
      entity.toggleHitboxVisual();
    }
  }
}
