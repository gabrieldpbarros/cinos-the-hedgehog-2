import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../src/game/Game.js';
import { Score } from '../src/game/logic/Score.js';

test('contact with Buzz Bomber ends play after updating entities', () => {
  const game = new Game(null, null);
  let collided = false;
  let updateCount = 0;
  const audioCalls = [];
  game.state = 'playing';
  game.audio = {
    stopMusic: () => audioCalls.push('stop'),
    startMusic: (track) => audioCalls.push(`music:${track}`),
  };
  game.level = {
    startPosX: 0,
    sonic: { logic: {
      getPosition: () => ({ x: 5, y: 2 }),
      checkCollision: () => collided,
    } },
    enemies: [{ logic: {} }],
    terrain: { getHeightAt: () => 0 },
    update: () => { updateCount++; collided = true; return { chunks: [], removed: [], defeated: collided }; },
  };
  game.scene = {
    updateChunks: () => {},
    drawFinishLine: () => {},
    sync: () => {},
    render: () => {},
    removeEntity: () => {},
  };

  game.update(0.05);
  assert.equal(game.state, 'lose');
  assert.equal(updateCount, 1);
  assert.deepEqual(audioCalls, ['stop', 'music:lose']);
  game.update(0.05);
  assert.equal(updateCount, 1);
  assert.deepEqual(audioCalls, ['stop', 'music:lose']);
});

test('pause toggles only between playing and paused and freezes updates', () => {
  const game = new Game(null, null);
  let updates = 0;
  game.state = 'playing';
  game.level = {
    startPosX: 0,
    sonic: { logic: {
      getPosition: () => ({ x: 0, y: 0 }),
      checkCollision: () => false,
    } },
    enemies: [],
    terrain: { getHeightAt: () => 0 },
    update: () => { updates++; return { chunks: [], removed: [] }; },
  };
  game.scene = {
    updateChunks: () => {},
    drawFinishLine: () => {},
    sync: () => {},
    render: () => {},
    removeEntity: () => {},
  };

  game.togglePause();
  assert.equal(game.state, 'paused');
  game.update(0.05);
  assert.equal(updates, 0);

  game.togglePause();
  assert.equal(game.state, 'playing');
  game.update(0.05);
  assert.equal(updates, 1);

  game.state = 'lose';
  game.togglePause();
  assert.equal(game.state, 'lose');

  game.state = 'menu';
  game.togglePause();
  assert.equal(game.state, 'menu');
});

test('win distance uses the finish line instead of physics overshoot', () => {
  const game = new Game(null, null);
  game.state = 'win';
  game.level = {
    startPosX: 0,
    finishX: 1000,
    sonic: { logic: { getPosition: () => ({ x: 1000.01, y: 0 }) } },
  };

  assert.equal(game.getDistance(), 1000);
});

test('finishing queues result music based on the final grade', () => {
  for (const [points, time, resultTrack] of [
    [3500, 45, 'goodResult'], // A após o bônus de tempo
    [1500, 45, 'goodResult'], // B após o bônus de tempo
    [4800, 121, 'averageResult'], // C sem bônus
  ]) {
    const game = new Game(null, null);
    const calls = [];
    const score = new Score();
    score.points = points;
    game.elapsedTime = time;
    game.state = 'playing';
    game.audio = {
      stopMusic: () => calls.push('stop'),
      queueNextMusic: (track) => calls.push(`queue:${track}`),
      startMusic: (track) => calls.push(`music:${track}`),
      play: (sound) => calls.push(`sfx:${sound}`),
    };
    game.level = {
      score,
      finishX: 10,
      sonic: { logic: { getPosition: () => ({ x: 10, y: 0 }) } },
      terrain: { getHeightAt: () => 0 },
      update: () => ({ chunks: [], removed: [] }),
    };
    game.scene = {
      updateChunks: () => {},
      drawFinishLine: () => {},
      sync: () => {},
      render: () => {},
    };

    game.update(0.05);

    assert.equal(game.state, 'win');
    assert.deepEqual(calls, ['stop', `queue:${resultTrack}`, 'music:win', 'sfx:win']);
  }
});

test('contact with a later enemy ends play and a removed enemy leaves the scene', () => {
  const game = new Game(null, null);
  const far = { logic: {} };
  const near = { logic: {} };
  const gone = { logic: {} };
  let removedFromScene = null;
  game.state = 'playing';
  game.level = {
    sonic: { logic: {
      getPosition: () => ({ x: 5, y: 2 }),
      checkCollision: (other) => other === near.logic,
    } },
    enemies: [far, near],
    terrain: { getHeightAt: () => 0 },
    update: () => ({ chunks: [], removed: [gone], defeated: true }),
  };
  game.scene = {
    updateChunks: () => {},
    drawFinishLine: () => {},
    sync: () => {},
    render: () => {},
    removeEntity: (enemy) => { removedFromScene = enemy; },
  };

  game.update(0.05);
  assert.equal(game.state, 'lose');
  assert.equal(removedFromScene, gone);
});
