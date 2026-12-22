// Emberline GP entry point: input, game loop, menus and screenshot staging.
import { DIFFICULTIES, SEG_LEN, START_Z, TRACKS } from './config.js';
import { createRace, setMessage, updateRace } from './race.js';
import {
  RACE_BUTTONS, RESULT_BUTTONS, TITLE_BUTTONS,
  drawCountdown, drawHUD, drawPause, drawResults, drawScene, drawTitle,
} from './render.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const selection = { trackIndex: 0, difficultyIndex: 0 };
let state = createRace(TRACKS[0], DIFFICULTIES[0]);
let mode = 'title'; // title | race | results (state.phase refines 'race')
let elapsed = 0;

const input = {
  left: false, right: false, gas: false, brake: false, drift: false, itemPressed: false,
};
const heldButtons = new Set();

function rebuild(phase) {
  state = createRace(TRACKS[selection.trackIndex], DIFFICULTIES[selection.difficultyIndex]);
  state.phase = phase;
  if (phase === 'countdown') {
    state.countdown = 3.4;
    state.lastCount = 4;
  }
  mode = phase === 'grid' ? 'title' : 'race';
}

function startRace() {
  sound.ensure();
  sound.startEngine();
  rebuild('countdown');
}

function toMenu() {
  rebuild('grid');
}

function playEvents() {
  for (const event of state.events.splice(0)) {
    if (event === 'count') sound.countBeep(false);
    else if (event === 'go') sound.countBeep(true);
    else if (event === 'pickup' || event === 'itemReady') sound.pickup();
    else if (event === 'coin') sound.coin();
    else if (event === 'boost') sound.boost();
    else if (event === 'zap' || event === 'zapWarn') sound.zap();
    else if (event === 'shieldUp') sound.shieldUp();
    else if (event === 'shieldPop') sound.shieldPop();
    else if (event === 'bump') sound.bump();
    else if (event === 'spin') sound.spin();
    else if (event === 'lap') sound.lap();
    else if (event === 'fanfare') sound.fanfare();
  }
}

// ---------------------------------------------------------- screenshot scenes
// ?shot=grid|race|drift|finish stages a real moment of the game, frozen,
// so the entry screenshots are honest renders of this exact code.
function stageShot(name) {
  document.body.classList.add('shot');
  if (name === 'grid') {
    mode = 'title';
    return;
  }
  mode = 'race';
  state.phase = 'racing';
  const lapLen = state.track.length;
  if (name === 'race') {
    state.player.dist = lapLen + 108 * SEG_LEN - START_Z;
    state.player.x = -0.18;
    state.player.speed = 5920;
    state.raceTime = 48.6;
    state.lap = 2;
    state.lapStart = 46.9;
    state.bestLap = 46.9;
    state.coins = 9;
    state.item = 'static';
    const offsets = [1050, 2450, -950, -2250, -3900, -6100, -9200];
    state.rivals.forEach((rival, i) => {
      rival.dist = state.player.dist + offsets[i];
      rival.x = [-0.42, 0.44, 0.3, -0.5, 0.12, -0.3, 0.5][i];
      rival.speed = 5800;
    });
    state.position = 3;
    setMessage(state, 'LAP 2 OF 3', 'Pico and Juno are just ahead — zap range!', 9);
  } else if (name === 'drift') {
    const cutSeg = (state.track.cutStart || 300) + 30;
    state.player.dist = lapLen + cutSeg * SEG_LEN - START_Z;
    state.player.x = state.track.cutSide * 1.68;
    state.player.speed = 6140;
    state.player.steerVisual = state.track.cutSide;
    state.raceTime = 91.2;
    state.lap = 2;
    state.bestLap = 45.8;
    state.coins = 14;
    state.item = 'comet';
    state.boost = 0.9;
    state.shield = 0;
    state.drift = { active: true, dir: state.track.cutSide, charge: 1.18 };
    const offsets = [2150, 3400, -1100, -2600, -4300, -6600, -9800];
    state.rivals.forEach((rival, i) => {
      rival.dist = state.player.dist + offsets[i];
      rival.x = [-1.05, -0.45, 0.42, -0.2, 0.5, -0.5, 0.2][i];
      rival.speed = 5600;
    });
    state.rivals[0].spin = 0.9;
    state.effects.push({ type: 'lightning', rival: state.rivals[0], ttl: 9 });
    state.position = 3;
    setMessage(state, 'CANYON CUT!', 'Drifting the shortcut — turbo nearly charged', 9);
    for (let i = 0; i < 46; i++) {
      state.particles.push({
        x: 400 + Math.random() * 180, y: 452 + Math.random() * 34,
        vx: 0, vy: 0, life: 9, maxLife: 9,
        size: 2.5 + Math.random() * 4,
        color: ['#ffd23e', '#ff9a3d', '#fff3b0'][i % 3], grav: 0,
      });
    }
  } else if (name === 'finish') {
    mode = 'results';
    state.phase = 'finished';
    state.player.dist = lapLen * 3;
    state.player.speed = 0;
    state.raceTime = 138.4;
    state.bestLap = 45.8;
    state.coins = 17;
    state.finishPlace = 1;
    const order = [0, 1, 2, 4, 3, 6, 5, 7];
    const racers = [state.player.racer, ...state.rivals.map(r => r.racer)];
    state.standings = order.map((racerIdx, i) => ({
      racer: racers[racerIdx],
      time: 138.4 + i * 2.35 + (i > 2 ? 1.4 : 0),
      you: racerIdx === 0,
    }));
    state.rivals.forEach((rival, i) => { rival.dist = lapLen * 3 - 1400 - i * 900; });
    for (let i = 0; i < 120; i++) {
      state.particles.push({
        x: 60 + Math.random() * 520, y: 40 + Math.random() * 330,
        vx: 0, vy: 0, life: 9, maxLife: 9,
        size: 3 + Math.random() * 5,
        color: ['#e63b3b', '#ffd23e', '#12b5a5', '#7c4dff', '#ff5fa2'][i % 5], grav: 0,
      });
    }
  }
}
if (shot) stageShot(shot);

// --------------------------------------------------------------------- input
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
  ShiftLeft: 'drift', ShiftRight: 'drift',
};

window.addEventListener('keydown', (event) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code))
    event.preventDefault();
  if (event.repeat) return;
  sound.ensure();
  if (KEYMAP[event.code]) input[KEYMAP[event.code]] = true;
  if (event.code === 'Space') {
    if (mode === 'title') startRace();
    else if (mode === 'results') startRace();
    else input.itemPressed = true;
  }
  if (event.code === 'Enter') {
    if (mode === 'title' || mode === 'results') startRace();
  }
  if (mode === 'title') {
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight' || event.code === 'KeyA' || event.code === 'KeyD') {
      selection.trackIndex = (selection.trackIndex + 1) % TRACKS.length;
      rebuild('grid');
    }
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown' || event.code === 'Tab') {
      event.preventDefault();
      selection.difficultyIndex = (selection.difficultyIndex + 1) % DIFFICULTIES.length;
      rebuild('grid');
    }
  }
  if (event.code === 'KeyM') {
    const muted = sound.toggleMute();
    setMessage(state, muted ? 'Sound off' : 'Sound on', '', 1.1);
  }
  if (mode === 'race' && (event.code === 'KeyP' || event.code === 'Escape')) {
    if (state.phase === 'racing' || state.phase === 'countdown') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'racing';
  }
  if (mode === 'results' && event.code === 'Escape') toMenu();
  if (mode === 'race' && event.code === 'KeyR' && state.phase !== 'countdown') startRace();
  if (mode === 'race' && event.code === 'KeyQ' && state.phase === 'paused') toMenu();
});
window.addEventListener('keyup', (event) => {
  if (KEYMAP[event.code]) input[KEYMAP[event.code]] = false;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'race' && state.phase === 'racing') state.phase = 'paused';
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * canvas.width,
    y: (event.clientY - rect.top) / rect.height * canvas.height,
  };
}
const inside = (point, rect) =>
  point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;

canvas.addEventListener('pointerdown', (event) => {
  sound.ensure();
  const point = canvasPoint(event);
  canvas.setPointerCapture(event.pointerId);
  if (mode === 'title') {
    if (inside(point, TITLE_BUTTONS.track0)) { selection.trackIndex = 0; rebuild('grid'); }
    else if (inside(point, TITLE_BUTTONS.track1)) { selection.trackIndex = 1; rebuild('grid'); }
    else if (inside(point, TITLE_BUTTONS.rookie)) { selection.difficultyIndex = 0; rebuild('grid'); }
    else if (inside(point, TITLE_BUTTONS.pro)) { selection.difficultyIndex = 1; rebuild('grid'); }
    else if (inside(point, TITLE_BUTTONS.start)) startRace();
  } else if (mode === 'results') {
    if (inside(point, RESULT_BUTTONS.again)) startRace();
    else if (inside(point, RESULT_BUTTONS.menu)) toMenu();
  } else if (mode === 'race') {
    for (const [key, rect] of Object.entries(RACE_BUTTONS)) {
      if (!inside(point, rect)) continue;
      heldButtons.add(key);
      if (key === 'item') input.itemPressed = true;
      else input[key] = true;
    }
    // Holding the middle of the screen is the drift pedal for mouse players.
    if (point.y > 300 && point.x > 240 && point.x < 720) {
      heldButtons.add('drift');
      input.drift = true;
    }
  }
});
function releasePointer() {
  for (const key of heldButtons) {
    if (key !== 'item') input[key] = false;
  }
  heldButtons.clear();
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);

// ---------------------------------------------------------------------- loop
let lastTimestamp = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (!shot) elapsed += dt;
  const time = shot ? 12.34 : elapsed;

  if (!shot && mode !== 'title' && state.phase !== 'paused') {
    updateRace(state, input, dt);
    input.itemPressed = false;
    playEvents();
    if (state.phase === 'finished' && mode === 'race') mode = 'results';
  }
  sound.updateEngine(
    state.player.speed / 6250,
    mode === 'race' && (state.phase === 'racing' || state.phase === 'countdown'),
  );

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (mode === 'title') {
    drawTitle(ctx, state, selection, time);
  } else if (mode === 'results') {
    drawResults(ctx, state, time);
  } else {
    drawScene(ctx, state, time);
    drawHUD(ctx, state, time);
    if (state.phase === 'countdown') drawCountdown(ctx, state);
    if (state.phase === 'paused') drawPause(ctx, state);
  }
}
requestAnimationFrame(frame);

// A small handle for automated play-testing in a browser console.
window.__emberline = {
  get state() { return state; },
  get mode() { return mode; },
  startRace,
  selection,
};
