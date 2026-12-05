import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { AudioManager } from '../src/game/audio/AudioManager.js';
import { AUDIO_MANIFEST } from '../src/game/audio/audioManifest.js';

test('audio manager persists volumes and requires audio for every sound', () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };

  try {
    const audio = new AudioManager();
    assert.equal(audio.volume, 0.7);
    assert.equal(audio.musicVolume, 0.7);
    assert.equal(audio.sfxVolume, 0.7);

    assert.equal(audio.setVolume(0.4), 0.4);
    assert.equal(values.get('cinos.volume'), '0.4');
    assert.equal(audio.setMusicVolume(0.3), 0.3);
    assert.equal(values.get('cinos.musicVolume'), '0.3');
    assert.equal(audio.setSfxVolume(0.5), 0.5);
    assert.equal(values.get('cinos.sfxVolume'), '0.5');
    assert.equal(audio.setVolume(2), 1);
    assert.equal(audio.setMusicVolume(-1), 0);
    assert.equal(audio.setSfxVolume(2), 1);
    assert.equal(new AudioManager().volume, 1);

    audio.toggleMuted();
    assert.equal(audio.muted, true);
    audio.toggleMuted();
    assert.equal(audio.muted, false);

    audio.startMusic('level1');
    assert.equal(audio.musicEnabled, true);
    audio.stopMusic();
    assert.equal(audio.musicEnabled, false);

    for (const entries of [AUDIO_MANIFEST.music, AUDIO_MANIFEST.sfx]) {
      for (const path of Object.values(entries)) {
        assert.ok(path, 'audio obrigatorio');
        assert.ok(existsSync(new URL(`../public/${path}`, import.meta.url)), `arquivo ausente: ${path}`);
      }
    }
    assert.ok(AUDIO_MANIFEST.sfx.ring);
    assert.ok(AUDIO_MANIFEST.sfx.brake);
    assert.ok(AUDIO_MANIFEST.sfx.camera);
  } finally {
    delete globalThis.localStorage;
  }
});

test('Act Clear plays once while level music loops', () => {
  const audio = new AudioManager();
  const sources = [];
  audio.context = {
    createBufferSource: () => {
      const source = { connect() {}, disconnect() {}, start() {}, stop() {} };
      sources.push(source);
      return source;
    },
  };
  audio.musicBus = {};

  audio.playMusicBuffer({}, 'level1');
  audio.playMusicBuffer({}, 'win');

  assert.equal(sources[0].loop, true);
  assert.equal(sources[1].loop, false);
});

test('playing the win sound keeps Act Clear as the selected music', () => {
  const audio = new AudioManager();
  const played = [];
  audio.context = {
    state: 'running',
    createBufferSource: () => ({
      connect() {},
      disconnect() {},
      start() { played.push(this.buffer); },
      stop() {},
    }),
  };
  audio.musicBus = {};
  audio.sfxBus = {};
  audio.assetsReady = true;
  audio.assetLoadPromise = Promise.resolve();
  audio.musicAssets.set('level1', 'level music');
  audio.musicAssets.set('win', 'Act Clear');
  audio.sfxAssets.set('win', 'win sound');

  audio.startMusic('win');
  audio.play('win');

  assert.equal(audio.pendingTrack, 'win');
  assert.equal(audio.currentTrack, 'win');
  assert.deepEqual(played, ['Act Clear', 'win sound']);
});

test('Act Clear advances to the queued result only when it ends naturally', () => {
  const audio = new AudioManager();
  const sources = [];
  audio.context = {
    state: 'running',
    createBufferSource: () => {
      const source = { connect() {}, disconnect() {}, start() {}, stop() { this.onended?.(); } };
      sources.push(source);
      return source;
    },
  };
  audio.musicBus = {};
  audio.assetsReady = true;
  audio.assetLoadPromise = Promise.resolve();
  audio.musicAssets.set('win', 'Act Clear');
  audio.musicAssets.set('goodResult', 'Good Result');

  audio.queueNextMusic('goodResult');
  audio.startMusic('win');
  sources[0].onended();

  assert.equal(audio.currentTrack, 'goodResult');
  assert.equal(sources[1].buffer, 'Good Result');
  assert.equal(sources[1].loop, true);
  assert.equal(audio.nextTrack, null);

  audio.stopMusic();
  audio.queueNextMusic('goodResult');
  audio.startMusic('win');
  audio.stopMusic();
  sources[2].onended();
  assert.equal(sources.length, 3);
  assert.equal(audio.currentTrack, null);
});
