import assert from 'node:assert/strict';
import test from 'node:test';
import { GameAudio } from '../src/game/audio/GameAudio.js';

test('audio mute toggles and persists without an AudioContext', () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };

  try {
    const audio = new GameAudio();
    assert.equal(audio.muted, false);
    assert.equal(audio.toggleMuted(), true);
    assert.equal(values.get('cinos.muted'), '1');
    assert.equal(audio.toggleMuted(), false);
    assert.equal(values.get('cinos.muted'), '0');
    assert.equal(new GameAudio().muted, false);

    assert.equal(audio.musicVolume, 0.7);
    assert.equal(audio.sfxVolume, 0.7);
    assert.equal(audio.setMusicVolume(0.3), 0.3);
    assert.equal(values.get('cinos.musicVolume'), '0.3');
    assert.equal(audio.setSfxVolume(0.5), 0.5);
    assert.equal(values.get('cinos.sfxVolume'), '0.5');
    assert.equal(audio.setMusicVolume(2), 1);
    assert.equal(audio.setSfxVolume(-1), 0);

    audio.startMusic();
    assert.equal(audio.musicEnabled, true);
    audio.stopMusic();
    assert.equal(audio.musicEnabled, false);
    audio.play('ring');
    audio.play('land');
    audio.play('brake');
    audio.play('camera');
  } finally {
    delete globalThis.localStorage;
  }
});
