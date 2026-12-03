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
      <span class="keys"><kbd>A</kbd><kbd>D</kbd><em>ou</em><kbd class="arrow">←</kbd><kbd class="arrow">→</kbd></span>
    </div>
    <div class="control">
      <span>Pular / girar</span>
      <span class="keys"><kbd>Espaço</kbd></span>
    </div>
    <div class="control">
      <span>Agachar</span>
      <span class="keys"><kbd>S</kbd><em>ou</em><kbd class="arrow">↓</kbd></span>
    </div>
    <div class="control">
      <span>Olhar para cima</span>
      <span class="keys"><kbd>W</kbd><em>ou</em><kbd class="arrow">↑</kbd></span>
    </div>
    <div class="control">
      <span>Câmera</span>
      <span class="keys"><kbd>C</kbd></span>
    </div>
    <div class="control">
      <span>Pausar</span>
      <span class="keys"><kbd>P</kbd><em>ou</em><kbd>Esc</kbd></span>
    </div>
    <div class="control">
      <span>Reiniciar partida</span>
      <span class="keys"><kbd>R</kbd><em>ou</em><kbd>Espaço</kbd><em>no fim</em></span>
    </div>
    <div class="control">
      <span>Derrotar inimigo</span>
      <span class="keys"><kbd>Espaço</kbd><em>no ar</em></span>
    </div>
    <div class="control">
      <span>Coletar anéis</span>
      <span class="keys"><em>encoste no anel</em></span>
    </div>
    <div class="control">
      <span>Som</span>
      <span class="keys"><kbd>M</kbd><em>na pausa</em></span>
    </div>`;
}

function renderPause(distance) {
  const muted = game.audio?.muted ?? false;
  const musicVolume = Math.round((game.audio?.musicVolume ?? 0.7) * 100);
  const sfxVolume = Math.round((game.audio?.sfxVolume ?? 0.7) * 100);
  return `
    <section class="overlay-panel" role="dialog" aria-modal="true" aria-labelledby="overlay-title">
      <p class="eyebrow">Pausa · ${distance} m · ${formatTime(game.getElapsedTime())}</p>
      <h1 class="panel-title" id="overlay-title">Jogo pausado</h1>
      <p class="panel-subtitle">Respire, ajuste a rota e volte quando quiser. Os controles também estão logo abaixo.</p>

      <div class="controls-heading">
        <h2>Controles</h2>
        <span>Teclado</span>
      </div>
      <div class="control-grid">${renderControls()}</div>

      <div class="mixer" aria-label="Mixer">
        <div class="mixer-heading">Mixer</div>
        <div class="volume-control">
          <label for="music-volume">Música</label>
          <input id="music-volume" type="range" min="0" max="100" step="1" value="${musicVolume}" aria-valuetext="${musicVolume}%" data-volume="music">
          <output for="music-volume" data-volume-output="music">${musicVolume}%</output>
        </div>
        <div class="volume-control">
          <label for="sfx-volume">Efeitos sonoros</label>
          <input id="sfx-volume" type="range" min="0" max="100" step="1" value="${sfxVolume}" aria-valuetext="${sfxVolume}%" data-volume="sfx">
          <output for="sfx-volume" data-volume-output="sfx">${sfxVolume}%</output>
        </div>
      </div>

      <div class="panel-actions">
        <button class="btn btn-primary" type="button" data-action="resume">Continuar <kbd>P</kbd></button>
        <button class="btn btn-ghost" type="button" data-action="restart">Reiniciar <kbd>R</kbd></button>
        <button class="btn btn-ghost" type="button" data-action="toggle-audio" aria-pressed="${muted}">${muted ? 'Som desligado' : 'Som ligado'} <kbd>M</kbd></button>
      </div>

      <p class="panel-footnote"><strong>Dica:</strong> pule sobre BuzzBombers para derrotá-los. Com anéis, um impacto custa o saldo, mas não encerra a corrida.</p>
    </section>`;
}

function renderMenu() {
  return `
    <section class="main-menu" role="dialog" aria-modal="true" aria-labelledby="menu-title">
      <div class="menu-orbit menu-orbit-one" aria-hidden="true"></div>
      <div class="menu-orbit menu-orbit-two" aria-hidden="true"></div>
      <div class="menu-card">
        <p class="menu-kicker"><span></span> Uma aventura em alta velocidade</p>
        <h1 class="menu-title" id="menu-title"><span>CINOS</span><small>THE HEDGEHOG 2</small></h1>
        <div class="menu-stage"><span class="menu-stage-icon">★</span><div><small>PRÓXIMA FASE</small><strong>Green Hill</strong></div><span class="menu-stage-badge">01</span></div>
        <p class="menu-copy">Corra, salte e colete anéis. A linha de chegada está logo ali.</p>
        <button class="btn btn-primary menu-play" type="button" data-action="play">Jogar <span aria-hidden="true">➜</span></button>
        <div class="menu-controls"><span><kbd>A</kbd> <kbd>D</kbd> mover</span><span><kbd>ESPAÇO</kbd> pular</span></div>
        <p class="menu-credit">Prepare-se para acelerar</p>
      </div>
    </section>`;
}

function renderLoading() {
  return `
    <section class="main-menu" role="status" aria-live="polite">
      <div class="menu-card menu-loading"><div class="loading-ring" aria-hidden="true"></div><h1 class="panel-title">Preparando a fase...</h1></div>
    </section>`;
}

function renderLose(distance) {
  const balance = game.level?.ringBalance ?? 0;
  const total = game.level?.ringsCollected ?? 0;
  return `
    <section class="overlay-panel" role="dialog" aria-modal="true" aria-labelledby="overlay-title">
      <p class="eyebrow">Fim da corrida</p>
      <h1 class="panel-title" id="overlay-title">Derrota!</h1>
      <p class="panel-subtitle">Você ficou sem anéis. Colete mais na próxima tentativa e use o giro para abrir caminho.</p>

      <div class="results">
        <div class="result-card score">
          <span>Pontos</span>
          <strong>${formatScore(game.getScore())}</strong>
          <small>sem bônus de tempo</small>
        </div>
        <div class="result-card">
          <span>Distância</span>
          <strong>${distance} m</strong>
        </div>
        <div class="result-card">
          <span>Tempo</span>
          <strong>${formatTime(game.getElapsedTime())}</strong>
        </div>
        <div class="result-card">
          <span>Anéis</span>
          <strong>${balance}<span class="result-total"> / ${total}</span></strong>
          <small>saldo / total coletado</small>
        </div>
      </div>

      <div class="panel-actions">
        <button class="btn btn-primary" type="button" data-action="restart">Jogar de novo <kbd>Espaço</kbd></button>
        <button class="btn btn-ghost" type="button" data-action="menu">Menu principal</button>
      </div>

      <p class="panel-footnote">Pressione <strong>Espaço</strong> ou <strong>R</strong> para recomeçar.</p>
    </section>`;
}

function renderWin(distance) {
  const results = game.getResults();
  const balance = game.level?.ringBalance ?? 0;
  return `
    <section class="overlay-panel" role="dialog" aria-modal="true" aria-labelledby="overlay-title">
      <p class="eyebrow">Objetivo concluído</p>
      <h1 class="panel-title" id="overlay-title">Fase concluída!</h1>
      <p class="panel-subtitle">Você cruzou a linha de chegada. Confira sua pontuação e tente superá-la.</p>

      <div class="results">
        <div class="result-card score">
          <span>Pontos</span>
          <strong>${formatScore(results.score)}</strong>
          <small>inclui ${formatScore(results.timeBonus)} de bônus de tempo</small>
        </div>
        <div class="result-card">
          <span>Distância</span>
          <strong>${distance} m</strong>
        </div>
        <div class="result-card">
          <span>Tempo</span>
          <strong>${formatTime(results.time)}</strong>
        </div>
        <div class="result-card">
          <span>Anéis</span>
          <strong>${balance}<span class="result-total"> / ${results.rings}</span></strong>
          <small>saldo / total coletado · ${results.ringsPerMinute.toFixed(1)} por minuto</small>
        </div>
        <div class="result-card grade">
          <span>Nota</span>
          <strong>${results.grade}</strong>
        </div>
      </div>

      <div class="panel-actions">
        <button class="btn btn-primary" type="button" data-action="menu">Voltar ao menu</button>
      </div>

      <p class="panel-footnote">Pressione <strong>Enter</strong> para voltar ao menu principal.</p>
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
  else if (game.state === 'win') overlay.innerHTML = renderWin(distance);
  else overlay.innerHTML = renderPause(distance);
}

function updateAudioButton() {
  const button = overlay.querySelector('[data-action="toggle-audio"]');
  if (!button) return;
  const muted = game.audio?.muted ?? false;
  button.setAttribute('aria-pressed', String(muted));
  button.innerHTML = `${muted ? 'Som desligado' : 'Som ligado'} <kbd>M</kbd>`;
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
  if (e.target instanceof Element &&
      e.target.closest('input, button, select, textarea')) return;

  if (e.code === 'KeyC') {
    game.switchCamera();
    game.audio?.play('camera');
  }
  if (e.code === 'KeyP' && !e.repeat) game.togglePause();
  if (e.code === 'KeyR' && game.state === 'paused') window.location.reload();
  if (e.code === 'KeyM' && game.state === 'paused') {
    e.preventDefault();
    toggleAudio();
  }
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

  const distance = game.getDistance().toFixed(1);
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
