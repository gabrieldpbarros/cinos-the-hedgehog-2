import { AUDIO_MANIFEST } from './audioManifest.js';

const STORAGE_KEY = 'cinos.muted';
const VOLUME_KEY = 'cinos.volume';
const MUSIC_VOLUME_KEY = 'cinos.musicVolume';
const SFX_VOLUME_KEY = 'cinos.sfxVolume';
const DEFAULT_VOLUME = 0.7;
const MUSIC_BUS_BASE = 0.16;
const SFX_BUS_BASE = 0.55;
const DEFAULT_TRACK = 'level1';

/**
 * Audio baseado em arquivos.
 *
 * Todo som exige um caminho valido no manifesto e um arquivo que decodifique.
 * Nao ha sintetizador, fallback chiptune ou som opcional.
 */
export class AudioManager {
  constructor() {
    this.muted = this.readMuted();
    this.volume = this.readStoredVolume(VOLUME_KEY, DEFAULT_VOLUME);
    this.musicVolume = this.readStoredVolume(MUSIC_VOLUME_KEY, DEFAULT_VOLUME);
    this.sfxVolume = this.readStoredVolume(SFX_VOLUME_KEY, DEFAULT_VOLUME);
    this.context = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.musicEnabled = false;
    this.musicSource = null;
    this.currentTrack = null;
    this.pendingTrack = DEFAULT_TRACK;
    this.nextTrack = null;

    this.musicAssets = new Map();
    this.sfxAssets = new Map();
    this.assetLoadPromise = null;
    this.assetsReady = false;
    this.assetLoadError = null;

    if (typeof window !== 'undefined') {
      this.unlockHandler = () => this.unlock();
      window.addEventListener('keydown', this.unlockHandler);
      window.addEventListener('pointerdown', this.unlockHandler);
    }
  }

  readMuted() {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  writeMuted() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
      }
    } catch { /* localStorage pode estar indisponivel. */ }
  }

  readStoredVolume(key, fallback) {
    try {
      if (typeof localStorage === 'undefined') return fallback;
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const value = Number(raw);
      if (!Number.isFinite(value)) return fallback;
      return Math.min(1, Math.max(0, value));
    } catch {
      return fallback;
    }
  }

  writeStoredVolume(key, value) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, String(value));
    } catch { /* localStorage pode estar indisponivel. */ }
  }

  clampVolume(volume) {
    return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : DEFAULT_VOLUME;
  }

  setVolume(volume) {
    this.volume = this.clampVolume(volume);
    this.writeStoredVolume(VOLUME_KEY, this.volume);
    this.applyMasterVolume();
    return this.volume;
  }

  setMusicVolume(volume) {
    this.musicVolume = this.clampVolume(volume);
    this.writeStoredVolume(MUSIC_VOLUME_KEY, this.musicVolume);
    this.applyMusicVolume();
    return this.musicVolume;
  }

  setSfxVolume(volume) {
    this.sfxVolume = this.clampVolume(volume);
    this.writeStoredVolume(SFX_VOLUME_KEY, this.sfxVolume);
    this.applySfxVolume();
    return this.sfxVolume;
  }

  applyMasterVolume() {
    if (!this.master || !this.context) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.01);
  }

  applyMusicVolume() {
    if (!this.musicBus || !this.context) return;
    const now = this.context.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(this.musicVolume * MUSIC_BUS_BASE, now, 0.01);
  }

  applySfxVolume() {
    if (!this.sfxBus || !this.context) return;
    const now = this.context.currentTime;
    this.sfxBus.gain.cancelScheduledValues(now);
    this.sfxBus.gain.setTargetAtTime(this.sfxVolume * SFX_BUS_BASE, now, 0.01);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.writeMuted();
    if (!this.muted) this.unlock().catch(() => {});
    this.applyMasterVolume();
    return this.muted;
  }

  toggleMuted() {
    return this.setMuted(!this.muted);
  }

  removeUnlockListeners() {
    if (typeof window === 'undefined' || !this.unlockHandler) return;
    window.removeEventListener('keydown', this.unlockHandler);
    window.removeEventListener('pointerdown', this.unlockHandler);
    this.unlockHandler = null;
  }

  setupBuses() {
    if (!this.context || this.master) return;
    this.master = this.context.createGain();
    this.sfxBus = this.context.createGain();
    this.musicBus = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.sfxBus.gain.value = this.sfxVolume * SFX_BUS_BASE;
    this.musicBus.gain.value = this.musicVolume * MUSIC_BUS_BASE;
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.master.connect(this.context.destination);
  }

  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
      if (this.context.state === 'running') {
        this.removeUnlockListeners();
        if (this.musicEnabled) this.startMusic();
      }
      return this.loadAssets();
    }

    if (typeof window === 'undefined') return Promise.resolve();
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextClass) return Promise.resolve();

    try {
      this.context = new AudioContextClass();
      this.setupBuses();
      return Promise.resolve(this.context.resume())
        .then(() => {
          this.removeUnlockListeners();
          if (this.musicEnabled) this.startMusic();
          return this.loadAssets();
        })
        .catch((error) => {
          this.assetLoadError = error;
          return Promise.reject(error);
        });
    } catch (error) {
      this.assetLoadError = error;
      return Promise.reject(error);
    }
  }

  assetUrl(path) {
    const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '');
    return `${base}/${String(path).replace(/^\//, '')}`;
  }

  hasMusic(name) {
    return Boolean(name && AUDIO_MANIFEST.music?.[name]);
  }

  loadAssets() {
    if (this.assetLoadPromise) return this.assetLoadPromise;
    if (!this.context) return Promise.reject(new Error('AudioContext indisponivel.'));

    const entries = [];
    for (const [name, path] of Object.entries(AUDIO_MANIFEST.music ?? {})) {
      if (!path) throw new Error(`Audio obrigatorio ausente para musica "${name}".`);
      entries.push({ assets: this.musicAssets, name, path });
    }
    for (const [name, path] of Object.entries(AUDIO_MANIFEST.sfx ?? {})) {
      if (!path) throw new Error(`Audio obrigatorio ausente para efeito "${name}".`);
      entries.push({ assets: this.sfxAssets, name, path });
    }

    if (entries.length === 0) throw new Error('Manifesto de audio vazio.');

    this.assetLoadPromise = Promise.all(entries.map(({ assets, name, path }) =>
      this.loadAsset(assets, name, path),
    )).then(() => {
      this.assetsReady = true;
      if (this.musicEnabled) this.startMusic(this.pendingTrack);
    }).catch((error) => {
      this.assetsReady = false;
      this.assetLoadError = error;
      this.assetLoadPromise = null;
      throw error;
    });

    return this.assetLoadPromise;
  }

  async loadAsset(assets, name, path) {
    const response = await fetch(this.assetUrl(path));
    if (!response.ok) throw new Error(`Falha ao carregar audio "${name}": ${response.status}`);
    const data = await response.arrayBuffer();
    const buffer = await this.context.decodeAudioData(data);
    assets.set(name, buffer);
  }

  play(name) {
    if (this.muted) return;
    this.unlock().catch(() => {});
    const manifest = AUDIO_MANIFEST.sfx ?? {};
    if (!manifest[name]) throw new Error(`Audio obrigatorio ausente para efeito "${name}".`);

    const context = this.context;
    const buffer = this.sfxAssets.get(name);
    if (!context || context.state !== 'running' || !this.sfxBus) return;
    if (!this.assetsReady || !buffer) return;

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.sfxBus);
    source.onended = () => source.disconnect();
    source.start();
  }

  startMusic(track = this.pendingTrack) {
    if (track) this.pendingTrack = track;
    this.musicEnabled = true;
    if (!this.context) {
      this.unlock().catch(() => {});
    } else {
      this.loadAssets().catch(() => {});
      if (this.context.state === 'suspended') {
        this.context.resume()
          .then(() => {
            if (this.musicEnabled) this.startMusic(this.pendingTrack);
          })
          .catch(() => {});
      }
    }

    const wanted = this.pendingTrack;
    if (!this.assetsReady) return;
    if (this.currentTrack === wanted && this.musicSource) return;

    const buffer = this.musicAssets.get(wanted);
    if (buffer) this.playMusicBuffer(buffer, wanted);
  }

  queueNextMusic(track) {
    this.nextTrack = track;
  }

  playMusicBuffer(buffer, name) {
    this.stopMusicSource();
    if (!this.context || !this.musicBus) return;

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = name !== 'win';
    source.connect(this.musicBus);
    source.onended = () => {
      if (this.musicSource !== source || !this.musicEnabled || !this.nextTrack) return;
      const next = this.nextTrack;
      this.nextTrack = null;
      source.disconnect();
      this.musicSource = null;
      this.currentTrack = null;
      this.startMusic(next);
    };
    source.start();
    this.musicSource = source;
    this.currentTrack = name;
  }

  stopMusic() {
    this.musicEnabled = false;
    this.nextTrack = null;
    this.stopMusicSource();
    this.currentTrack = null;
  }

  stopMusicSource() {
    if (!this.musicSource) return;
    const source = this.musicSource;
    this.musicSource = null;
    try { source.stop(); } catch { /* ja parado */ }
    source.disconnect();
  }
}
