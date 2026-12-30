// Game loop: title -> one 60 s run -> TIME UP or CRUSHED (a 1 s closing beat over the frozen room)
// -> result screen -> Space runs it again. Input is read every
// frame, the run advances in fixed 1/60 s steps, and the screen (title/play/paused/over) is painted. The title screen is a still card
// over a calm floor; a demo run steered by the autopilot keeps ticking behind it, unseen.
//
// ?seed=N fixes the run. ?shot=title|play|over stages that scene for a screenshot, paints it twice
// and sets window.__shotReady (shot=over goes straight to the result screen, no closing beat).
import { BEST_KEY, STEP, VIEW } from './config.js';
import {
  createRandom, createRun, ENDING_SECONDS, EVENT_BUZZER, EVENT_CASH, EVENT_EXPIRE, EVENT_GRAB, EVENT_HIT, EVENT_OVER, EVENT_PHASE,
  RESULT_INPUT_LOCK,
} from './rules.js';
import { autopilotAxis, stageShotRun } from './autopilot.js';
import { drawBackdrop, drawHud, drawPlayfield } from './drawPlay.js';
import { drawGameOver, drawPaused, drawTitle } from './screens.js';
import { createSound } from './audio.js';

const SCREEN_TITLE = 'title'; // 60s, arrows > TIME UP|CRUSHED (3 hits) > Space restarts
const SCREEN_PLAY = 'play';
const SCREEN_PAUSED = 'paused';
const SCREEN_ENDING = 'ending'; // the run is over; the room holds still for ENDING_SECONDS
const SCREEN_OVER = 'over';
const MAX_FRAME = 0.25;

// Arrow keys (or WASD) steer; Space / Enter / a click start and restart; P or Escape pauses.
// One-shot presses are queued as bit flags so a press between two frames is never lost.

const ACTION_CONFIRM = 1;
const ACTION_PAUSE = 2;

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

function createInput(target) {
  const held = { left: false, right: false, up: false, down: false };
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    const dir = KEYS[event.code];
    if (dir) held[dir] = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const dir = KEYS[event.code];
    if (dir) held[dir] = false;
  });
  window.addEventListener('blur', () => {
    held.left = held.right = held.up = held.down = false;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The steering axis, each of x and y -1, 0 or 1. */
    axis() {
      return { x: (held.right ? 1 : 0) - (held.left ? 1 : 0), y: (held.down ? 1 : 0) - (held.up ? 1 : 0) };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

/** Size the backing store to the window and map the 1280x800 logical view into it, letterboxed. */
function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const scale = Math.min(w / VIEW.width, h / VIEW.height) * dpr;
  const ox = (canvas.width - VIEW.width * scale) / 2;
  const oy = (canvas.height - VIEW.height * scale) / 2;
  return { scale, ox, oy };
}
let view = fitCanvas();
window.addEventListener('resize', () => {
  view = fitCanvas();
});

/** Clear the whole canvas to ink, then set the transform so drawing code works in logical px. */
function beginFrame() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0B0912';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW.width, VIEW.height);
  ctx.clip();
}
function endFrame() {
  ctx.restore();
}

function paintPlay(state, now, ending = null) {
  drawBackdrop(ctx, state, now);
  drawPlayfield(ctx, state, now, ending);
  drawHud(ctx, state, now);
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}
function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off; the best then lasts this visit only.
  }
}

function runShot(name) {
  const run = createRun(createRandom(seed));
  // Take k of the staging bots replays from createRandom(seed + 7 + k), so shot=play and shot=over
  // with the same seed pick the same take: the result screen is the run the gameplay still came from.
  const staged = stageShotRun(name, run, (k) => createRandom(seed + 7 + k));
  const best = staged.state.score;
  let painted = 0;
  function paint() {
    const now = staged.state.time;
    beginFrame();
    if (staged.screen === SCREEN_TITLE) drawTitle(ctx, staged.state, now, 0);
    else if (staged.screen === SCREEN_OVER) drawGameOver(ctx, staged.state, now, best, true);
    else paintPlay(staged.state, now);
    endFrame();
    painted += 1;
    if (painted >= 2) window.__shotReady = true;
    // Keep painting: a resize (headless capture does one) clears the canvas, and the staged scene is still.
    requestAnimationFrame(paint);
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const sound = createSound();
  let run = createRun(createRandom(seed));
  let demo = createRun(createRandom(seed ^ 0x5eed));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let newBest = false;
  let accumulator = 0;
  let last = performance.now();
  let lastTick = 99;
  let endingTime = 0; // seconds into the closing beat
  let overSince = 0; // performance.now() when the result screen came up

  function announce(message) {
    status.textContent = message;
  }

  function startRun() {
    // With ?seed=N every run replays the same orbs; without it each run gets a fresh pattern.
    const runSeed = Number.isInteger(seedParam) ? seed : (seed + Math.floor(performance.now())) >>> 0;
    run = createRun(createRandom(runSeed));
    accumulator = 0;
    lastTick = 99;
    newBest = false;
    screen = SCREEN_PLAY;
    announce('Run started. 60 seconds. 3 shields.');
  }

  /** The run just ended: hold the room for the closing beat; the result screen follows in showResult. */
  function endRun() {
    screen = SCREEN_ENDING;
    endingTime = 0;
    if (run.state.score > best) {
      best = run.state.score;
      newBest = true;
      saveBest(best);
    }
    sound.over(run.state.endReason);
    const buzz = run.state.stats.buzzerPoints;
    const buzzText = buzz > 0 ? ` Buzzer paid ${buzz}.` : '';
    announce(`${run.state.endReason === 'time' ? 'Time up' : 'Crushed'}.${buzzText} Score ${run.state.score}. Best ${best}.`);
  }

  function showResult() {
    screen = SCREEN_OVER;
    run.state.hitFlash = 0; // the last hit's red tint must not freeze onto the result screen
    overSince = performance.now();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions) sound.unlock();
    // Taps during the closing beat and the first RESULT_INPUT_LOCK s of the result screen are dropped,
    // so a key mashed at the buzzer cannot skip straight past the score.
    const resultReady = screen === SCREEN_OVER && performance.now() - overSince >= RESULT_INPUT_LOCK * 1000;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || resultReady)) startRun();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function stepDemo() {
    demo.step(STEP, autopilotAxis(demo.state, { greedy: true }));
    if (demo.state.over) demo = createRun(createRandom((demo.state.score * 7919 + 13) >>> 0));
  }

  function stepPlay() {
    const events = run.step(STEP, input.axis());
    if (events & EVENT_GRAB) sound.grab(run.lastGrabValue);
    if (events & EVENT_HIT) {
      sound.hit();
      const left = run.state.shields;
      announce(`Hit. ${left} ${left === 1 ? 'shield' : 'shields'} left.`);
    }
    if (events & EVENT_CASH) {
      sound.cashIn(run.state.effects.filter((e) => e.kind === 'popup' && e.age < 0.02).length - 1);
      announce(`Cash in: ${run.state.score} points so far.`);
    }
    if (events & EVENT_BUZZER) sound.cashIn(run.state.stats.buzzerWalls);
    if (events & EVENT_PHASE) sound.phase(run.state.phase);
    if (events & EVENT_EXPIRE) sound.expire();
    const whole = Math.ceil(run.state.timeLeft);
    if (whole >= 1 && whole <= 10 && whole < lastTick) {
      lastTick = whole;
      sound.tick();
    }
    if (events & EVENT_OVER) endRun();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      if (screen === SCREEN_TITLE) stepDemo();
      else if (screen === SCREEN_PLAY) stepPlay();
      else if (screen === SCREEN_ENDING) {
        run.settle(STEP);
        endingTime += STEP;
        if (endingTime >= ENDING_SECONDS) showResult();
      }
      accumulator -= STEP;
    }
    const t = now / 1000;
    beginFrame();
    if (screen === SCREEN_TITLE) drawTitle(ctx, demo.state, t, best);
    else if (screen === SCREEN_OVER) drawGameOver(ctx, run.state, t, best, newBest);
    else if (screen === SCREEN_ENDING) paintPlay(run.state, t, Math.min(1, endingTime / ENDING_SECONDS));
    else {
      paintPlay(run.state, t);
      if (screen === SCREEN_PAUSED) drawPaused(ctx);
    }
    endFrame();
  }

  // Leaving the tab or the window pauses a running game rather than letting numerals hunt unseen.
  function pauseIfPlaying() {
    if (screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseIfPlaying();
  });
  window.addEventListener('blur', pauseIfPlaying);

  announce('OVERFLOW. Every number you grab comes back as a giant neon digit that hunts you; grab the 0 to cash them all in. Press Space to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
