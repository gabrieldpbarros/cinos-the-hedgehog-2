import { CONFIG } from "../../constants.js";
import { EntityLogic } from "./EntityLogic.js";

const SPIN_HITBOX_HEIGHT_SCALE = 0.6;
// Abaixo disso o Sonic está parado e pode agachar ou olhar para cima.
const STILL_SPEED = 0.01;

export class Sonic extends EntityLogic {
  constructor(...args) {
    super(...args);
    this.brakeStartSpeed = 0;
    this.brakeElapsed = 0;
    this.brakeScale = 1;
    this.brakeAnimationDirection = 0;
    this.invulnerabilityRemaining = 0;
    this.recovering = false;
    this.jumpHoldRemaining = 0;
  }

  setHitbox(length, height, depth) {
    super.setHitbox(length, height, depth);
    this.standingHitboxHeight = height;
  }

  isSpinning() {
    return !this.onGround || this.currentActions.has('JUMP');
  }

  isBraking() {
    return this.brakeAnimationDirection !== 0;
  }

  // Segurar S ou W no chão trava o movimento; a pose só começa quando ele para.
  holdsStill() {
    return this.onGround &&
      (this.currentActions.has("CROUCH") || this.currentActions.has("LOOK_UP"));
  }

  isCrouching() {
    return this.holdsStill() && !this.isSpinning() && this.currentActions.has("CROUCH") &&
      Math.abs(this.speed.x) < STILL_SPEED;
  }

  isLookingUp() {
    return this.holdsStill() && !this.isSpinning() && !this.currentActions.has("CROUCH") &&
      Math.abs(this.speed.x) < STILL_SPEED;
  }

  takeHit(enemyX) {
    const away = Math.sign(this.position.x - enemyX) || -Math.sign(this.speed.x) || -1;
    this.clearActions();
    this.brakeStartSpeed = 0;
    this.brakeAnimationDirection = 0;
    this.recovering = true;
    this.jumpHoldRemaining = 0;
    this.onGround = false;
    this.invulnerabilityRemaining = 2;
    this.setSpeed(away * 4, 8, 0);
  }

  jump() {
    if (!this.onGround || this.recovering) return;
    super.jump();
    this.jumpHoldRemaining = CONFIG.jumpHoldTime;
  }

  bounce(speed) {
    this.jumpHoldRemaining = 0;
    this.speed.y = speed;
  }

  moveVertical(dt) {
    if (this.jumpHoldRemaining > 0 && this.speed.y > 0) {
      if (this.currentActions.has('JUMP')) {
        const held = Math.min(dt, this.jumpHoldRemaining);
        this.speed.y -= CONFIG.gravity * (1 - CONFIG.jumpHoldGravityFactor) * held;
        this.jumpHoldRemaining -= held;
        if (this.jumpHoldRemaining < 1e-9) this.jumpHoldRemaining = 0;
      } else {
        const heldFraction = 1 - this.jumpHoldRemaining / CONFIG.jumpHoldTime;
        const releaseFactor = CONFIG.jumpReleaseSpeedFactor +
          (1 - CONFIG.jumpReleaseSpeedFactor) * heldFraction;
        this.speed.y *= releaseFactor;
        this.jumpHoldRemaining = 0;
      }
    }
    super.moveVertical(dt);
    if (this.onGround || this.speed.y <= 0) this.jumpHoldRemaining = 0;
  }

  isDamageVisible() {
    return this.invulnerabilityRemaining === 0 ||
      Math.floor((2 - this.invulnerabilityRemaining + 1e-9) / (2 / 60)) % 2 === 0;
  }

  update(dt) {
    this.invulnerabilityRemaining = Math.max(0, this.invulnerabilityRemaining - dt);
    if (this.invulnerabilityRemaining < 1e-9) this.invulnerabilityRemaining = 0;
    super.update(dt);
    if (this.onGround) this.recovering = false;
    const height = this.isSpinning()
      ? this.standingHitboxHeight * SPIN_HITBOX_HEIGHT_SCALE
      : this.standingHitboxHeight;
    if (height === this.hitboxDim.heigth) return;
    if (this.onGround) this.position.y += (height - this.hitboxDim.heigth) / 2;
    this.hitboxDim.heigth = height;
  }

  updateHorizontalSpeed(dt) {
    if (this.recovering) return;
    const direction = this.holdsStill() ? 0 : Number(this.currentActions.has("MOVE_RIGHT")) -
      Number(this.currentActions.has("MOVE_LEFT"));
    if (this.onGround && !this.brakeAnimationDirection &&
        Math.abs(this.speed.x) > 7 && direction * this.speed.x < 0) {
      this.brakeAnimationDirection = Math.sign(this.speed.x);
    }
    const speedLimit = CONFIG.runSpeedLimit;

    if (this.speed.x === 0 || direction * this.speed.x > 0) {
      this.brakeStartSpeed = 0;
      this.brakeElapsed = 0;
      this.brakeScale = 1;
    }

    const opposing = direction !== 0 && direction * this.speed.x < 0;
    if (this.speed.x !== 0 && direction * this.speed.x <= 0) {
      if (this.brakeStartSpeed === 0 || (opposing && this.brakeScale !== CONFIG.reverseBrakeScale)) {
        this.brakeStartSpeed = this.speed.x;
        this.brakeElapsed = 0;
        this.brakeScale = opposing ? CONFIG.reverseBrakeScale : 1;
      }
      // O ar tem a frenagem mais lenta; seu tempo total ainda deve caber no limite.
      const duration = Math.min(
        CONFIG.maxBrakeTime * CONFIG.airBrakeFactor,
        CONFIG.brakeTime * this.brakeScale * Math.abs(this.brakeStartSpeed) / CONFIG.runSpeedLimit,
      );
      const previousProgress = this.brakeElapsed / duration;
      this.brakeElapsed = Math.min(
        duration,
        this.brakeElapsed + dt * (this.onGround ? 1 : CONFIG.airBrakeFactor),
      );
      if (duration - this.brakeElapsed < 1e-9) this.brakeElapsed = duration;
      const progress = this.brakeElapsed / duration;
      const brakeLoss = Math.abs(this.brakeStartSpeed) * (progress - previousProgress);
      this.speed.x = Math.sign(this.speed.x) *
        Math.max(0, Math.abs(this.speed.x) - brakeLoss);
      if (progress === 1) this.speed.x = 0;
    }

    if (direction !== 0 && direction * this.speed.x < speedLimit) {
      const ratio = Math.min(1, Math.abs(this.speed.x) / speedLimit);
      const acceleration = CONFIG.launchAcceleration
        + (CONFIG.runAcceleration - CONFIG.launchAcceleration) * ratio;
      const nextSpeed = this.speed.x + direction * acceleration * dt;
      this.speed.x = direction > 0
        ? Math.min(nextSpeed, speedLimit)
        : Math.max(nextSpeed, -speedLimit);
    }

    // Em repouso, o atrito estático impede a rampa de iniciar o deslizamento.
    if (this.onGround && (this.speed.x !== 0 || direction !== 0)) {
      const normal = this.groundAt?.(this.position.x)?.normal;
      // Projeta a gravidade na tangente da rampa e usa sua componente horizontal.
      if (normal) this.speed.x -= CONFIG.gravity * normal.x * normal.y * dt;
    }

    if (this.brakeAnimationDirection &&
        (!this.onGround || this.speed.x * this.brakeAnimationDirection <= 0 ||
          direction * this.brakeAnimationDirection > 0)) {
      this.brakeAnimationDirection = 0;
    }
  }
}
