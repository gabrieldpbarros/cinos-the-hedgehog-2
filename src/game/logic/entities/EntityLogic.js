import { CONFIG } from "../../constants.js";

export class EntityLogic {
  constructor(initialX, initialY, initialZ, type, gravityAffects, groundAt = null) {
    this.position       = { x: initialX, y: initialY, z: initialZ }; // ponto material
    this.type           = type;
    this.gravityAffects = gravityAffects;
    this.groundAt       = groundAt;
    this.inEventRegion  = new Set();
    this.speed          = { x: 0, y: 0, z: 0 };

    if (gravityAffects) 
      this.onGround = true;
    else
      this.onGround = false;

    this.currentActions = new Set();
    this.jumpSpeed      = CONFIG.jumpVelocity;
  }

  getPosition() {
    return this.position;
  }

  setPosition(x, y, z) {
    this.position.x = x;
    this.position.y = y;
    this.position.z = z;
  }

  setMinX(minX) {
    this.minX = minX;
  }

  setEventRegionMargin(marginX, marginY, marginZ) {
    this.eventRegionMargin = { x: marginX, y: marginY, z: marginZ };
  }

  getSpeed() {
    return this.speed;
  }

  setSpeed(x, y, z) {
    this.speed.x = x;
    this.speed.y = y;
    this.speed.z = z;
  }

  setHitbox(length, heigth, depth) {
    this.hitboxDim = { length, heigth, depth };
    this.setEventRegionMargin(2, 2 ,2);
  }

  setJumpSpeed(jumpSpeed) {
    this.jumpSpeed = jumpSpeed;
  }
    
  insertOnEventRegion(entity) {
    this.inEventRegion.add(entity);
  }
    
  removeFromEventRegion(entity) {
    this.inEventRegion.delete(entity);
  }
  
  // regiao de evento define se colisao entre as entidades esta ativa
  checkEventRegion(otherEntity) {
    const own           = this.hitboxDim;
    const other         = otherEntity.hitboxDim;
    const margin        = this.eventRegionMargin;
    const isInXInterval = Math.abs(this.position.x - otherEntity.position.x) <= (own.length + other.length) / 2 + margin.x;
    const isInYInterval = Math.abs(this.position.y - otherEntity.position.y) <= (own.heigth + other.heigth) / 2 + margin.y;
    const isInZInterval = Math.abs(this.position.z - otherEntity.position.z) <= (own.depth  + other.depth)  / 2 + margin.z;

    return isInXInterval && isInYInterval && isInZInterval;
  }

  checkCollision(otherEntity) {
    if (this.hitboxActive === false || otherEntity.hitboxActive === false) return false;
    const from = this.previousPosition ?? this.position;
    return segmentHitsBox(from, this.position, this.hitboxDim, otherEntity);
  }

  jump() {
    if (!this.onGround) return;
    this.onGround = false;
    this.speed.y = this.jumpSpeed;
  }

  moveHorizontal(dt) {
    const nextX = this.position.x + this.speed.x * dt;
    if (this.minX !== undefined && nextX < this.minX) {
      this.position.x = this.minX;
      this.speed.x = 0;
      return;
    }
    this.position.x = nextX;
  }

  moveVertical(dt) {
    if (!this.gravityAffects) {
      this.position.y += this.speed.y * dt;
    } else {
      const surface = this.groundAt?.(this.position.x) ?? null;

      if (this.onGround && surface !== null) {
        this.position.y = surface.height + this.hitboxDim.heigth / 2;
        this.speed.y = -this.speed.x * surface.normal.x / surface.normal.y;
      } else {
        this.onGround = false;
        this.position.y += this.speed.y * dt;
        this.speed.y += CONFIG.gravity * dt;

        if (surface !== null && this.speed.y <= 0 &&
            this.position.y <= surface.height + this.hitboxDim.heigth / 2) {
          this.position.y = surface.height + this.hitboxDim.heigth / 2;
          this.speed.y = 0;
          this.onGround = true;
        }
      }
    }
  }

  moveDepth(dt) {
    this.position.z += this.speed.z * dt;
  }

  clearActions() {
    this.currentActions.clear();
  }

  do(action) {
    this.currentActions.add(action);
  }

  stop(action) {
    this.currentActions.delete(action);
  }

  updateHorizontalSpeed() {}

  update(dt) {
    this.previousPosition = {
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
    };
    if (this.currentActions.has("JUMP")) this.jump();
    this.updateHorizontalSpeed(dt);

    this.moveHorizontal(dt);
    this.moveVertical(dt);
    this.moveDepth(dt);
  }
}

/**
 * Interseção segmento-caixa sem alocar arrays temporários.
 * Roda para anéis, inimigos e obstáculos; remover esses objetos reduz GC sem
 * mudar a matemática da colisão nem a imagem.
 */
function segmentHitsBox(from, to, own, otherEntity) {
  const other = otherEntity.hitboxDim;
  const otherPos = otherEntity.position;
  let tMin = 0;
  let tMax = 1;
  let origin;
  let delta;
  let center;
  let reach;
  let min;
  let max;
  let enter;
  let exit;
  let swap;

  // Eixo X.
  origin = from.x;
  delta = to.x - from.x;
  center = otherPos.x;
  reach = (own.length + other.length) / 2;
  min = center - reach;
  max = center + reach;
  if (Math.abs(delta) < 1e-9) {
    if (origin < min || origin > max) return false;
  } else {
    enter = (min - origin) / delta;
    exit = (max - origin) / delta;
    if (enter > exit) {
      swap = enter;
      enter = exit;
      exit = swap;
    }
    tMin = Math.max(tMin, enter);
    tMax = Math.min(tMax, exit);
    if (tMin > tMax) return false;
  }

  // Eixo Y.
  origin = from.y;
  delta = to.y - from.y;
  center = otherPos.y;
  reach = (own.heigth + other.heigth) / 2;
  min = center - reach;
  max = center + reach;
  if (Math.abs(delta) < 1e-9) {
    if (origin < min || origin > max) return false;
  } else {
    enter = (min - origin) / delta;
    exit = (max - origin) / delta;
    if (enter > exit) {
      swap = enter;
      enter = exit;
      exit = swap;
    }
    tMin = Math.max(tMin, enter);
    tMax = Math.min(tMax, exit);
    if (tMin > tMax) return false;
  }

  // Eixo Z.
  origin = from.z;
  delta = to.z - from.z;
  center = otherPos.z;
  reach = (own.depth + other.depth) / 2;
  min = center - reach;
  max = center + reach;
  if (Math.abs(delta) < 1e-9) {
    if (origin < min || origin > max) return false;
  } else {
    enter = (min - origin) / delta;
    exit = (max - origin) / delta;
    if (enter > exit) {
      swap = enter;
      enter = exit;
      exit = swap;
    }
    tMin = Math.max(tMin, enter);
    tMax = Math.min(tMax, exit);
    if (tMin > tMax) return false;
  }

  return true;
}
