import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Entity } from '../src/game/entities/Entity.js';
import { Sonic } from '../src/game/logic/entities/Sonic.js';
import { Chunk, chunkStrategies } from '../src/game/logic/terrain/Chunk.js';
import { EntityModel } from '../src/game/rendering/entities/EntityModel.js';

const groundAt = () => ({ height: 0, normal: { x: 0, y: 1 } });

function makeSonic(surfaceAt = groundAt) {
  const sonic = new Sonic(0, 1, 0, 'player', true, surfaceAt);
  sonic.setHitbox(1, 2, 1);
  return sonic;
}

test('holding jump longer raises Sonic higher, with a capped hold window', () => {
  function peakAfterHolding(frames, dt = 0.05) {
    const sonic = makeSonic();
    sonic.do('JUMP');
    let peak = sonic.position.y;
    for (let i = 0; i < 100; i++) {
      if (i === frames) sonic.stop('JUMP');
      sonic.update(dt);
      peak = Math.max(peak, sonic.position.y);
      if (sonic.onGround) break;
    }
    return peak;
  }

  const tap = peakAfterHolding(1);
  const partial = peakAfterHolding(3);
  const full = peakAfterHolding(5);
  const extra = peakAfterHolding(10);
  assert.ok(tap < partial && partial < full);
  assert.equal(full, extra);
  assert.ok(full > 5.2 && full < 5.8, 'maximum height stays near the previous 5.4 units');

  const framePeaks = Array.from({ length: 15 }, (_, i) => peakAfterHolding(i + 1, 1 / 60));
  for (let i = 1; i < framePeaks.length; i++) {
    assert.ok(framePeaks[i] > framePeaks[i - 1]);
    assert.ok(framePeaks[i] - framePeaks[i - 1] < 0.5, 'one frame must not double jump height');
  }
});

test('enemy bounce and damage do not inherit held-jump gravity', () => {
  const sonic = makeSonic();
  sonic.do('JUMP');
  sonic.update(0.05);
  sonic.bounce(8);
  sonic.update(0.05);
  assert.ok(Math.abs(sonic.speed.y - 7.1) < 1e-9);

  sonic.takeHit(1);
  sonic.update(0.05);
  assert.ok(Math.abs(sonic.speed.y - 7.1) < 1e-9);
});

test('spin shortens only Sonic hitbox height and restores it on landing', () => {
  const logic = new Sonic(0, 0, 0, 'player', true, groundAt);
  const model = new EntityModel(new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1)));
  const sonic = new Entity(logic, model);
  sonic.setOnGround(0);

  logic.jump();
  sonic.update(0);
  assert.equal(logic.hitboxDim.heigth, 1.2);
  assert.equal(model.hitboxHelper.box.getSize(new THREE.Vector3()).y, 1.2);
  assert.equal(logic.hitboxDim.length, 1);
  assert.equal(logic.hitboxDim.depth, 1);

  logic.onGround = true;
  logic.setSpeed(0, 0, 0);
  sonic.update(0);
  assert.equal(logic.hitboxDim.heigth, 2);
  assert.equal(model.hitboxHelper.box.getSize(new THREE.Vector3()).y, 2);
  assert.equal(logic.position.y - logic.hitboxDim.heigth / 2, 0);
});

test('holding run from rest is quick and still eases near the limit', () => {
  const sonic = makeSonic();
  sonic.do('MOVE_RIGHT');
  for (let i = 0; i < 20; i++) sonic.update(0.05);
  assert.ok(sonic.getSpeed().x > 8);
  assert.ok(sonic.getSpeed().x < 12);

  for (let i = 0; i < 60; i++) sonic.update(0.05);
  assert.ok(sonic.getSpeed().x > 19);
  assert.ok(sonic.getSpeed().x <= 20);
});

test('movement input reaches 20 u/s without cutting off existing momentum', () => {
  const sonic = makeSonic();
  sonic.setSpeed(19.95, 0, 0);
  sonic.do('MOVE_RIGHT');
  sonic.update(0.05);
  assert.equal(sonic.getSpeed().x, 20);

  sonic.setSpeed(25, 0, 0);
  sonic.update(0.05);
  assert.equal(sonic.getSpeed().x, 25);

  sonic.stop('MOVE_RIGHT');
  sonic.do('MOVE_LEFT');
  sonic.setSpeed(-19.95, 0, 0);
  sonic.update(0.05);
  assert.equal(sonic.getSpeed().x, -20);
});

test('holding crouch or look up on the ground ignores movement until Sonic stops', () => {
  for (const action of ['CROUCH', 'LOOK_UP']) {
    const sonic = makeSonic();
    sonic.onGround = true;
    sonic.do(action);
    sonic.do('MOVE_RIGHT');
    sonic.updateHorizontalSpeed(0.05);
    assert.equal(sonic.getSpeed().x, 0, `${action} blocks walking`);
    assert.equal(action === 'CROUCH' ? sonic.isCrouching() : sonic.isLookingUp(), true);

    sonic.setSpeed(10, 0, 0);
    assert.equal(sonic.isCrouching() || sonic.isLookingUp(), false, 'no pose while still moving');
    for (let i = 0; i < 100 && sonic.getSpeed().x > 0; i++) sonic.updateHorizontalSpeed(0.05);
    assert.equal(sonic.getSpeed().x, 0, `${action} brakes to a stop`);
  }
});

test('crouch wins over look up and neither applies in the air', () => {
  const sonic = makeSonic();
  sonic.onGround = true;
  sonic.do('CROUCH');
  sonic.do('LOOK_UP');
  assert.equal(sonic.isCrouching(), true);
  assert.equal(sonic.isLookingUp(), false);

  sonic.onGround = false;
  sonic.do('MOVE_RIGHT');
  sonic.updateHorizontalSpeed(0.05);
  assert.ok(sonic.getSpeed().x > 0, 'air control still works');
  assert.equal(sonic.isCrouching(), false);
});

test('opposite input above 7 u/s keeps braking animation until Sonic stops', () => {
  const sonic = makeSonic();
  sonic.do('MOVE_LEFT');
  sonic.setSpeed(7, 0, 0);
  sonic.updateHorizontalSpeed(0);
  assert.equal(sonic.isBraking(), false);

  sonic.setSpeed(8, 0, 0);
  sonic.updateHorizontalSpeed(0);
  assert.equal(sonic.isBraking(), true);

  sonic.stop('MOVE_LEFT');
  sonic.setSpeed(3, 0, 0);
  sonic.updateHorizontalSpeed(0);
  assert.equal(sonic.isBraking(), true);

  sonic.setSpeed(0, 0, 0);
  sonic.updateHorizontalSpeed(0);
  assert.equal(sonic.isBraking(), false);
});

test('ground braking stops from 20 u/s in four seconds and sheds speed immediately', () => {
  const sonic = makeSonic();
  sonic.setSpeed(20, 0, 0);

  sonic.update(0.05);
  const firstLoss = 20 - sonic.getSpeed().x;
  for (let i = 1; i < 79; i++) sonic.update(0.05);
  const lateSpeed = sonic.getSpeed().x;
  sonic.update(0.05);

  assert.ok(firstLoss > 0.2);
  assert.ok(lateSpeed > 0);
  assert.equal(sonic.getSpeed().x, 0);
});

test('reversing sheds speed in the first moments', () => {
  const sonic = makeSonic();
  sonic.setSpeed(20, 0, 0);
  sonic.do('MOVE_LEFT');

  for (let i = 0; i < 4; i++) sonic.update(0.05);

  assert.ok(20 - sonic.getSpeed().x > 1.5);
});

test('air braking is lighter than ground braking', () => {
  const grounded = makeSonic();
  const airborne = makeSonic();
  grounded.setSpeed(20, 0, 0);
  airborne.setSpeed(20, 0, 0);
  airborne.onGround = false;

  grounded.updateHorizontalSpeed(1);
  airborne.updateHorizontalSpeed(1);
  assert.ok(airborne.getSpeed().x < 20);
  assert.ok(airborne.getSpeed().x > grounded.getSpeed().x);
});

test('opposite movement adds to braking before accelerating in reverse', () => {
  const coasting = makeSonic();
  const reversing = makeSonic();
  coasting.setSpeed(20, 0, 0);
  reversing.setSpeed(20, 0, 0);
  reversing.do('MOVE_LEFT');

  coasting.updateHorizontalSpeed(1);
  reversing.updateHorizontalSpeed(1);
  assert.ok(reversing.getSpeed().x < coasting.getSpeed().x);

  for (let i = 0; i < 80; i++) reversing.updateHorizontalSpeed(0.05);
  assert.ok(reversing.getSpeed().x < 0);
});

test('higher speed stops within 60 seconds even if airborne throughout', () => {
  const grounded = makeSonic();
  const airborne = makeSonic();
  grounded.setSpeed(400, 0, 0);
  airborne.setSpeed(400, 0, 0);
  airborne.onGround = false;
  for (let i = 0; i < 1200; i++) {
    grounded.updateHorizontalSpeed(0.05);
    airborne.updateHorizontalSpeed(0.05);
  }
  assert.equal(grounded.getSpeed().x, 0);
  assert.equal(airborne.getSpeed().x, 0);
});

test('ramp gravity slows uphill movement and accelerates downhill beyond input limit', () => {
  const up = new Chunk(0, chunkStrategies.rampUp, 0);
  const down = new Chunk(0, chunkStrategies.rampDown, 0);
  const onChunk = (chunk) => (x) => ({
    height: chunk.getHeightAtX(x),
    normal: chunk.getNormalVector(x),
  });
  const uphill = makeSonic(onChunk(up));
  const downhill = makeSonic(onChunk(down));
  const flat = makeSonic();

  for (const sonic of [uphill, downhill, flat]) {
    sonic.setSpeed(20, 0, 0);
    sonic.do('MOVE_RIGHT');
    sonic.update(0.05);
  }

  assert.ok(uphill.getSpeed().x < flat.getSpeed().x);
  assert.ok(downhill.getSpeed().x > 20);
  downhill.update(0.05);
  assert.ok(downhill.getSpeed().x > 20);
});

test('ramp gravity does not change horizontal speed while airborne', () => {
  const up = new Chunk(0, chunkStrategies.rampUp, 0);
  const onUp = (x) => ({ height: up.getHeightAtX(x), normal: up.getNormalVector(x) });
  const sonic = makeSonic(onUp);
  sonic.setSpeed(20, 0, 0);
  sonic.setPosition(0, 10, 0);
  sonic.onGround = false;
  sonic.do('MOVE_RIGHT');
  sonic.update(0.05);
  assert.equal(sonic.getSpeed().x, 20);
});

test('Sonic stays still on ramps without movement input', () => {
  for (const strategy of [chunkStrategies.rampUp, chunkStrategies.rampDown]) {
    const chunk = new Chunk(0, strategy, 0);
    const onChunk = (x) => ({ height: chunk.getHeightAtX(x), normal: chunk.getNormalVector(x) });
    const sonic = makeSonic(onChunk);
    const startX = 5;
    sonic.setPosition(startX, chunk.getHeightAtX(startX) + 1, 0);
    sonic.setSpeed(0.01, 0, 0);

    for (let i = 0; i < 100; i++) sonic.update(0.05);

    assert.equal(sonic.getSpeed().x, 0);
    assert.equal(sonic.getPosition().x, startX);
  }
});
