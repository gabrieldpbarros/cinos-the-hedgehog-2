import assert from 'node:assert/strict';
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
      for (const path of Object.values(entries)) assert.ok(path, 'audio obrigatorio');
    }
    assert.ok(AUDIO_MANIFEST.sfx.ring);
    assert.ok(AUDIO_MANIFEST.sfx.brake);
    assert.ok(AUDIO_MANIFEST.sfx.camera);
  } finally {
    delete globalThis.localStorage;
  }
});
