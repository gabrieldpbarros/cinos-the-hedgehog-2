import * as THREE from 'three';
import { Game } from './game/Game.js';
import { Input } from './game/logic/Input.js';
import { CONFIG } from './game/constants.js';
import { formatHudSpeed, formatHudTime, formatScore, formatTime } from './ui/hudFormat.js';

const canvas = document.getElementById('canvas');
const stage = document.getElementById('stage');
const hudScore = document.getElementById('hud-score');
const hudDistance = document.getElementById('hud-distance');
const hudSpeed = document.getElementById('hud-speed');
const hudRings = document.getElementById('hud-rings');
const hudTime = document.getElementById('hud-time');
const overlay = document.getElementById('overlay');
const debugElement = document.getElementById('debug');
const debugEnabled = new URLSearchParams(window.location.search).has('debug');
if (debugEnabled && debugElement) debugElement.hidden = false;

const input = new Input();
input.attach(window);

const game = new Game(canvas, input);
let restartReady = false;
let overlayState = null;

function renderControls() {
  return `
    <div class="control">
      <span>Mover</span>
      <span class="keys"><kbd>A</kbd><kbd>D</kbd><span>/</span><kbd class="arrow">←</kbd><kbd class="arrow">→</kbd></span>
    </div>
    <div class="control">
      <span>Pular / girar</span>
      <span class="keys"><kbd>Espaço</kbd></span>
    </div>
    <div class="control">
      <span>Agachar</span>
      <span class="keys"><kbd>S</kbd><span>/</span><kbd class="arrow">↓</kbd></span>
    </div>
    <div class="control">
      <span>Olhar para cima</span>
      <span class="keys"><kbd>W</kbd><span>/</span><kbd class="arrow">↑</kbd></span>
    </div>
    <div class="control">
      <span>Câmera</span>
      <span class="keys"><kbd>C</kbd></span>
    </div>
    <div class="control">
      <span>Pausar / continuar</span>
      <span class="keys"><kbd>Esc</kbd></span>
    </div>
    <div class="control">
      <span>Reiniciar na pausa</span>
      <span class="keys"><kbd>R</kbd></span>
    </div>`;
}

function renderSoundIcon(muted) {
  const waves = muted
    ? '<path d="M17 9l5 6m0-6l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    : '<path d="M16 8.5a4.5 4.5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M18.5 5.5a8.5 8.5 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  return `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/>${waves}</svg>`;
}

function renderSoundButton(muted) {
  const label = muted ? 'Ativar som' : 'Mutar som';
  return `<button class="menu-sound" type="button" data-action="toggle-audio" aria-pressed="${muted}" aria-label="${label}" title="${label}">${renderSoundIcon(muted)}</button>`;
}

function renderPause(distance) {
  const muted = game.audio?.muted ?? false;
  const musicVolume = Math.round((game.audio?.musicVolume ?? 0.7) * 100);
  const sfxVolume = Math.round((game.audio?.sfxVolume ?? 0.7) * 100);
  return `
    <section class="overlay-panel sonic-menu pause-menu" role="dialog" aria-modal="true" aria-labelledby="overlay-title">
      <header class="menu-header">
        <p class="menu-kicker">Green Hill</p>
        <h1 class="panel-title" id="overlay-title">Pausado</h1>
        <p class="menu-status">${distance} m · ${formatTime(game.getElapsedTime())}</p>
      </header>

      <div class="panel-actions sonic-actions" aria-label="Menu de pausa">
        <button class="btn btn-primary menu-action" type="button" data-action="resume"><span>Continuar</span></button>
        <button class="btn btn-ghost menu-action" type="button" data-action="restart"><kbd>R</kbd><span>Reiniciar</span></button>
      </div>

      <div class="menu-toolbar">${renderSoundButton(muted)}</div>
      <details class="menu-controls">
        <summary>Controles</summary>
        <div class="control-grid">${renderControls()}</div>
      </details>

      <div class="mixer" aria-label="Volume">
        <div class="volume-control">
          <label for="music-volume">Música</label>
          <input id="music-volume" type="range" min="0" max="100" step="1" value="${musicVolume}" aria-valuetext="${musicVolume}%" data-volume="music">
          <output for="music-volume" data-volume-output="music">${musicVolume}%</output>
        </div>
        <div class="volume-control">
          <label for="sfx-volume">Efeitos</label>
          <input id="sfx-volume" type="range" min="0" max="100" step="1" value="${sfxVolume}" aria-valuetext="${sfxVolume}%" data-volume="sfx">
          <output for="sfx-volume" data-volume-output="sfx">${sfxVolume}%</output>
        </div>
      </div>
    </section>`;
}

function renderMenu() {
  const muted = game.audio?.muted ?? false;
  return `
    <section class="main-menu sonic-menu" role="dialog" aria-modal="true" aria-labelledby="menu-title">
      <div class="menu-card">
        <header class="menu-header">
          <p class="menu-kicker">Green Hill Zone</p>
          <h1 class="menu-title" id="menu-title"><span>CINOS</span><small>THE HEDGEHOG 2</small></h1>
        </header>
        <nav class="panel-actions sonic-actions" aria-label="Menu principal">
          <button class="btn btn-primary menu-action menu-play" type="button" data-action="play" autofocus><kbd>Enter</kbd><span>Iniciar</span></button>
        </nav>
        <div class="menu-toolbar">${renderSoundButton(muted)}</div>
        <details class="menu-controls">
          <summary>Controles</summary>
          <div class="control-grid">${renderControls()}</div>
        </details>
        <p class="menu-status">1-1 Green Hill · 1000 m</p>
        <details class="menu-controls menu-credits">
          <summary>Créditos</summary>
          <p><strong>Modelos:</strong> <a href="https://sketchfab.com/3d-models/sonic-lost-world-sonic-model-animator-fan-fb39590ebb7843bf8aac39773c0260ff" target="_blank" rel="noopener noreferrer">Sonic</a>, <a href="https://sketchfab.com/sliderm" target="_blank" rel="noopener noreferrer">BuzzBomber</a>, <a href="https://sketchfab.com/3d-models/sonic-ring-e4929fb428bb4c128f820b0bcd08848c" target="_blank" rel="noopener noreferrer">Anel</a>, <a href="https://sketchfab.com/3d-models/sonic-generations-chopper-9fc0519412de4433807010ba5912d70f" target="_blank" rel="noopener noreferrer">Chopper</a> (lavareefescape, CC BY 4.0).</p>
          <p><strong>Fontes:</strong> <a href="https://fonts.google.com/specimen/Bungee" target="_blank" rel="noopener noreferrer">Bungee</a> e <a href="https://fonts.google.com/specimen/Chakra+Petch" target="_blank" rel="noopener noreferrer">Chakra Petch</a>, SIL OFL 1.1.</p>
        </details>
      </div>
    </section>`;
}

function renderLoading() {
  return `
    <section class="main-menu" role="status" aria-live="polite">
      <div class="menu-card menu-loading"><div class="loading-ring" aria-hidden="true"></div><h1 class="panel-title">Preparando a fase...</h1></div>
    </section>`;
}

function formatDistance(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  const rounded = Math.round(number);
  return Math.abs(number - rounded) < 0.05 ? String(rounded) : number.toFixed(1);
}

function renderLose(distance) {
  const balance = game.level?.ringBalance ?? 0;
  const total = game.level?.ringsCollected ?? 0;
  return `
    <section class="overlay-panel sonic-menu pause-menu" role="dialog" aria-modal="true" aria-labelledby="overlay-title">
      <header class="menu-header">
        <p class="menu-kicker">Fim da corrida</p>
        <h1 class="panel-title" id="overlay-title">Derrota</h1>
      </header>

      <div class="menu-results">
        <div class="result-card score">
          <span>Pontos</span>
          <strong>${formatScore(game.getScore())}</strong>
        </div>
        <div class="result-card">
          <span>Distância</span>
          <strong>${formatDistance(distance)} m</strong>
        </div>
        <div class="result-card">
          <span>Tempo</span>
          <strong>${formatTime(game.getElapsedTime())}</strong>
        </div>
        <div class="result-card">
          <span>Anéis</span>
          <strong>${balance}<span class="result-total"> / ${total}</span></strong>
        </div>
      </div>

      <div class="panel-actions sonic-actions" aria-label="Derrota">
        <button class="btn btn-primary menu-action" type="button" data-action="restart"><kbd>Espaço</kbd><span>Jogar de novo</span></button>
        <button class="btn btn-ghost menu-action" type="button" data-action="menu"><span>Menu principal</span></button>
      </div>
    </section>`;
}

function renderWin() {
  const results = game.getResults();
  const balance = game.level?.ringBalance ?? 0;
  const startPosX = game.level?.startPosX ?? 0;
  const finishX = game.level?.finishX ?? startPosX + (game.level?.finishDistance ?? 1000);
  const winDistance = finishX - startPosX;
  return `
    <section class="overlay-panel sonic-menu pause-menu" role="dialog" aria-modal="true" aria-labelledby="overlay-title">
      <header class="menu-header">
        <p class="menu-kicker">Objetivo concluído</p>
        <h1 class="panel-title" id="overlay-title">Fase concluída</h1>
      </header>

      <div class="menu-results">
        <div class="result-card score">
          <span>Pontos</span>
          <strong>${formatScore(results.score)}</strong>
          <small>inclui ${formatScore(results.timeBonus)} de bônus de tempo</small>
        </div>
        <div class="result-card">
          <span>Distância</span>
          <strong>${formatDistance(winDistance)} m</strong>
        </div>
        <div class="result-card">
          <span>Tempo</span>
          <strong>${formatTime(results.time)}</strong>
        </div>
        <div class="result-card">
          <span>Anéis</span>
          <strong>${balance}<span class="result-total"> / ${results.rings}</span></strong>
          <small>${results.ringsPerMinute.toFixed(1)} por minuto</small>
        </div>
        <div class="result-card grade">
          <span>Nota</span>
          <strong>${results.grade}</strong>
        </div>
      </div>

      <div class="panel-actions sonic-actions" aria-label="Vitória">
        <button class="btn btn-primary menu-action" type="button" data-action="menu"><kbd>Enter</kbd><span>Voltar ao menu</span></button>
      </div>
    </section>`;
}

function setHudText(element, text) {
  text = String(text);
  if (element.textContent !== text) element.textContent = text;
}

function updateHud(distance, speed) {
  setHudText(hudScore, formatScore(game.getScore()));
  setHudText(hudDistance, distance);
  setHudText(hudSpeed, formatHudSpeed(speed));
  setHudText(hudRings, game.level?.ringBalance ?? 0);
  setHudText(hudTime, formatHudTime(game.getElapsedTime()));
}

function updateOverlay(distance) {
  if (game.state === overlayState) return;
  overlayState = game.state;

  const visible = game.state === 'menu' || game.state === 'loading' || game.state === 'lose' || game.state === 'paused' || game.state === 'win';
  stage.classList.toggle('is-menu', game.state === 'menu' || game.state === 'loading');
  overlay.classList.toggle('is-open', visible);
  overlay.setAttribute('aria-hidden', String(!visible));

  if (!visible) {
    overlay.innerHTML = '';
    return;
  }

  if (game.state === 'menu') overlay.innerHTML = renderMenu();
  else if (game.state === 'loading') overlay.innerHTML = renderLoading();
  else if (game.state === 'lose') overlay.innerHTML = renderLose(distance);
  else if (game.state === 'win') overlay.innerHTML = renderWin();
  else overlay.innerHTML = renderPause(distance);
}

function updateAudioButton() {
  const button = overlay.querySelector('[data-action="toggle-audio"]');
  if (!button) return;
  const muted = game.audio?.muted ?? false;
  const label = muted ? 'Ativar som' : 'Mutar som';
  button.setAttribute('aria-pressed', String(muted));
  button.setAttribute('aria-label', label);
  button.setAttribute('title', label);
  button.innerHTML = renderSoundIcon(muted);
}

function toggleAudio() {
  if (!game.audio) return;
  game.audio.toggleMuted();
  updateAudioButton();
  game.audio.play('click');
}

window.addEventListener('keydown', (e) => {
  if (game.state === 'win' && e.code === 'Enter' && !e.repeat) {
    window.location.reload();
    return;
  }
  if (game.state === 'menu' && (e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
    e.preventDefault();
    game.startGame();
    return;
  }
  // Escape abre e fecha a pausa, inclusive com o slider de volume focado.
  if (e.code === 'Escape' && !e.repeat) {
    game.togglePause();
    return;
  }
  if (e.code === 'KeyM' && !e.repeat && (game.state === 'menu' || game.state === 'paused')) {
    e.preventDefault();
    toggleAudio();
    return;
  }
  if (e.target instanceof Element &&
      e.target.closest('input, button, select, textarea')) return;

  if (e.code === 'KeyC') {
    game.switchCamera();
    game.audio?.play('camera');
  }
  if (e.code === 'KeyR' && game.state === 'paused') window.location.reload();
  if ((e.code === 'Space' || e.code === 'KeyR') &&
      (game.state === 'lose' || game.state === 'win') && restartReady) {
    window.location.reload();
  }
});

overlay.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  if (button.dataset.action === 'play') game.startGame();
  else if (button.dataset.action === 'menu') window.location.reload();
  else if (button.dataset.action === 'resume') game.togglePause();
  else if (button.dataset.action === 'restart') window.location.reload();
  else if (button.dataset.action === 'toggle-audio') toggleAudio();
});

overlay.addEventListener('input', (event) => {
  if (!(event.target instanceof HTMLInputElement)) return;
  const kind = event.target.dataset.volume;
  if (kind !== 'music' && kind !== 'sfx') return;
  const value = Number(event.target.value);
  if (kind === 'music') game.audio?.setMusicVolume(value / 100);
  else game.audio?.setSfxVolume(value / 100);
  const output = overlay.querySelector(`[data-volume-output="${kind}"]`);
  if (output) output.textContent = `${value}%`;
  event.target.setAttribute('aria-valuetext', `${value}%`);
});

window.addEventListener('resize', () => {
  game.resizeWindow(window.innerWidth, window.innerHeight);
});

if (debugEnabled) {
  window.__game = game;
  window.__ui = { updateOverlay, updateHud };
}
const clock = new THREE.Timer();
let hudAccumulator = 0;
let debugFrames = 0;
let debugSince = performance.now();

function updateDebug() {
  if (!debugEnabled || !debugElement) return;
  debugFrames++;
  const now = performance.now();
  if (now - debugSince < 250) return;

  const info = game.scene?.renderer?.info;
  const render = info?.render;
  const memory = info?.memory;
  const fps = debugFrames * 1000 / (now - debugSince);
  debugElement.textContent =
    `${fps.toFixed(0)} fps · ${render?.calls ?? 0} calls · ` +
    `${((render?.triangles ?? 0) / 1000).toFixed(0)}k tris · ` +
    `${memory?.geometries ?? 0}g/${memory?.textures ?? 0}t · ` +
    `${game.level?.entities?.length ?? 0} entities · ${game.state}`;
  debugFrames = 0;
  debugSince = now;
}

function loop() {
  requestAnimationFrame(loop);
  clock.update();
  const dt = Math.min(clock.getDelta(), CONFIG.maxDt);
  game.update(dt);
  if ((game.state === 'lose' || game.state === 'win') &&
      !input.isDown('Space')) restartReady = true;

  const distance = formatDistance(game.getDistance());
  const speed = Math.abs(game.level?.sonic?.logic.getSpeed().x ?? 0);
  hudAccumulator += dt;
  if (hudAccumulator >= 0.1) {
    hudAccumulator = 0;
    updateHud(distance, speed);
  }
  updateOverlay(distance);
  updateDebug();
}
loop();
