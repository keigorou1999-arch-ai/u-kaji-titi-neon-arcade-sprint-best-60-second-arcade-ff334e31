// OVERFLOW: the in-run picture. Backdrop (ledger floor), playfield (numeral walls, orbs, effects,
// player last so it is always on top) and the HUD band above the arena. Renderers only read the run
// state. Animation is driven by state.time / per-object ages so a paused or staged frame is
// deterministic. Colour meanings: lime = you, ice white = numbered orbs, cyan = the cash-in 0,
// amber / orange / red-pink = numeral walls born in WARM / HOT / OVERFLOW.

import { ARENA, COLORS, PHASES, RUN_SECONDS, NUMERAL, SHIELDS } from './config.js';
import { drawNeonText, drawGlyphAt } from './neonFont.js';

// ---------------------------------------------------------------------------------------------
// Playfield

/** Everything inside the arena: walls, orbs, effects, then the player on top. */
export function drawPlayfield(ctx, state, now) {
  if (!state) return;
  const t = animTime(state, now);
  drawNumeralWalls(ctx, state, t);
  drawOrbs(ctx, state, t);
  drawEffects(ctx, state);
  drawPlayer(ctx, state, t);
}

// ---------------------------------------------------------------------------------------------
// HUD (band y 0..92)

/** Score (left), clock + difficulty + phase bar (centre), shields + combo (right). */
export function drawHud(ctx, state, now) {
  if (!state) return;
  const phase = phaseIndex(state.phase);

  // Left: score.
  drawNeonText(ctx, 'SCORE', 40, 6, 24, COLORS.loot, { glow: 0, core: false, weight: 0.15, alpha: 0.72 });
  drawNeonText(ctx, String(state.score | 0), 40, 36, 50, COLORS.score, { weight: 0.16, tracking: 0.16 });

  // Centre: time left.
  const left = Math.max(0, state.timeLeft != null ? state.timeLeft : RUN_SECONDS - (state.time || 0));
  const urgent = left < 10 && !state.over;
  let tAlpha = 1;
  if (urgent) tAlpha = 0.6 + 0.4 * (0.5 + 0.5 * Math.cos(left * TAU));
  drawNeonText(ctx, formatTime(left), 520, 12, 44, urgent ? COLORS.hurt : COLORS.loot, {
    align: 'center',
    alpha: tAlpha,
    weight: 0.16,
    tracking: 0.16,
  });

  // The difficulty, said in one big word beside the clock, in that phase's heat colour.
  const ph = PHASES[phase] || PHASES[0];
  drawNeonText(ctx, `${ph.name} x${ph.mult}`, 606, 18, 32, heatColor(phase), {
    align: 'left',
    weight: 0.15,
    tracking: 0.18,
    glow: 1,
  });

  drawPhaseBar(ctx, state, phase);

  // Right: shields as big lime diamonds (lost ones unlit), combo to their left.
  const right = 1240;
  drawNeonText(ctx, 'SHIELDS', right, 6, 24, COLORS.loot, {
    align: 'right',
    glow: 0,
    core: false,
    weight: 0.15,
    alpha: 0.72,
  });
  const total = Math.max(1, SHIELDS | 0 || 3);
  const shields = state.shields | 0;
  for (let i = 0; i < total; i++) {
    const px = right - 18 - (total - 1 - i) * 46;
    drawPip(ctx, px, 62, 20, i < shields);
  }
  if (state.combo > 1) {
    drawNeonText(ctx, `COMBO ${state.combo}`, right - 28 - total * 46, 46, 28, COLORS.loot, {
      align: 'right',
      weight: 0.15,
      glow: 0.8,
    });
  }
}

/** Three segments, one per phase, each in its own heat colour; the live one is lit and filling. */
function drawPhaseBar(ctx, state, phase) {
  const barX = 430;
  const barW = 420;
  const barY = 70;
  const barH = 12;
  const seg = barW / PHASES.length;
  const frac = clamp01((state.time || 0) / RUN_SECONDS);
  const fx = barX + frac * barW;
  ctx.save();
  for (let i = 0; i < PHASES.length; i++) {
    const x0 = barX + i * seg + (i ? 3 : 0);
    const x1 = barX + (i + 1) * seg - (i < PHASES.length - 1 ? 3 : 0);
    const color = heatColor(i);
    const lit = i === phase;
    // Track: every segment shows its heat, dimly, so the escalation reads before you get there.
    // Spent and future segments stay dim; only the live one is bright, outlined and filling.
    ctx.fillStyle = color;
    ctx.globalAlpha = lit ? 0.4 : 0.32;
    ctx.fillRect(x0, barY, x1 - x0, barH);
    if (lit) {
      ctx.globalAlpha = 1;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      if (fx > x0) ctx.fillRect(x0, barY, Math.min(fx, x1) - x0, barH);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 - 1, barY - 1, x1 - x0 + 2, barH + 2);
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Numeral walls

/** Each wall glows in the heat of the phase it was born in, so a late room is a mix of colours. */
function drawNumeralWalls(ctx, state, t) {
  const list = state.numerals || [];
  const dying = NUMERAL.dyingSeconds || 2;
  const grace = NUMERAL.bornGrace || 0.7;
  for (const n of list) {
    const left = n.life - n.age;
    let alpha = 1;
    let flicker = 0;
    if (left < dying) {
      const k = clamp01(left / dying); // 1 -> 0 as it burns out
      flicker = 1 - k;
      alpha = 0.6 + 0.4 * k;
      // Dying tube: deterministic dropouts that get more frequent as it fades.
      const r = hash(n.id | 0, Math.floor(t * 18));
      if (r < flicker * 0.4) alpha *= 0.45;
    }
    // Warm-up: a newborn tube brightens over NUMERAL.bornGrace, the time it cannot hurt yet.
    if (n.age < grace) alpha *= 0.3 + 0.7 * (n.age / grace);
    const heat = Number.isFinite(n.heat) ? n.heat : state.phase;
    drawGlyphAt(ctx, String(n.value), n.x, n.y, n.height, heatColor(heat), {
      weight: NUMERAL.strokeRatio || 0.11,
      glow: 1,
      core: true, // neonFont tints the core toward white from the tube colour
      alpha,
      flicker,
      seed: n.id,
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Orbs

function drawOrbs(ctx, state, t) {
  const list = state.orbs || [];
  for (const o of list) {
    const left = o.life - o.age;
    if (left < 1.5 && Math.floor(o.age * 8) % 2 === 1) continue; // blink before vanishing
    if (o.kind === 'cash') drawCashOrb(ctx, o, t);
    else drawLootOrb(ctx, o, t);
  }
}

/** Ice-white ring with its value inside. */
function drawLootOrb(ctx, o, t) {
  const grow = clamp01(o.age / 0.2);
  const r = o.r * (0.6 + 0.4 * grow) * (1 + 0.05 * Math.sin(t * 5 + (o.id || 0)));
  ctx.save();
  ctx.fillStyle = withRgbaAlpha(COLORS.loot, 0.08);
  ctx.beginPath();
  ctx.arc(o.x, o.y, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = COLORS.loot;
  ctx.shadowColor = COLORS.loot;
  ctx.shadowBlur = 14;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();
  const th = r * 0.95;
  drawNeonText(ctx, String(o.value), o.x, o.y - th / 2, th, COLORS.loot, {
    align: 'center',
    weight: 0.16,
    glow: 0.6,
    tracking: 0,
  });
}

/** The cash-in 0: cyan, double ring, slow breathing pulse, rotating tick marks around it. */
function drawCashOrb(ctx, o, t) {
  const c = COLORS.cash || '#3DE8FF';
  const grow = clamp01(o.age / 0.3);
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + (o.id || 0));
  const r = (o.r || 34) * (0.6 + 0.4 * grow) * (1 + 0.06 * pulse);
  ctx.save();
  // Soft cyan bloom behind it so it pops from across the room.
  const g = ctx.createRadialGradient(o.x, o.y, r * 0.3, o.x, o.y, r * 2.1);
  g.addColorStop(0, withRgbaAlpha(c, 0.22 + 0.12 * pulse));
  g.addColorStop(1, withRgbaAlpha(c, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(o.x, o.y, r * 2.1, 0, TAU);
  ctx.fill();
  // Dark disc so the 0 reads over walls.
  ctx.fillStyle = withRgbaAlpha(COLORS.ink, 0.7);
  ctx.beginPath();
  ctx.arc(o.x, o.y, r, 0, TAU);
  ctx.fill();
  // Double ring.
  ctx.strokeStyle = c;
  ctx.shadowColor = c;
  ctx.shadowBlur = 16 + 10 * pulse;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(o.x, o.y, r, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(o.x, o.y, r * 0.8, 0, TAU);
  ctx.stroke();
  // Rotating tick marks just outside the outer ring.
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.shadowBlur = 8;
  const ticks = 8;
  const spin = t * 1.2;
  ctx.beginPath();
  for (let i = 0; i < ticks; i++) {
    const a = spin + (i * TAU) / ticks;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    ctx.moveTo(o.x + ca * (r + 7), o.y + sa * (r + 7));
    ctx.lineTo(o.x + ca * (r + 17), o.y + sa * (r + 17));
  }
  ctx.stroke();
  ctx.restore();
  const th = r * 1.2;
  drawNeonText(ctx, '0', o.x, o.y - th / 2, th, c, {
    align: 'center',
    weight: 0.22,
    glow: 1,
    tracking: 0,
  });
}

// ---------------------------------------------------------------------------------------------
// Effects

function drawEffects(ctx, state) {
  const list = state.effects || [];
  for (const e of list) {
    const k = clamp01(e.age / (e.life || 1));
    const a = 1 - k;
    const color = e.color || COLORS.score;
    if (e.kind === 'burst') {
      drawBurst(ctx, e, k);
    } else if (e.kind === 'shard') {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const sp = Math.hypot(e.vx || 0, e.vy || 0) || 1;
      const len = 10 + 8 * a;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x - ((e.vx || 0) / sp) * len, e.y - ((e.vy || 0) / sp) * len);
      ctx.stroke();
      ctx.restore();
    } else if (e.kind === 'ring') {
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2 + 3 * a;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 12 + 80 * Math.sqrt(k), 0, TAU);
      ctx.stroke();
      ctx.restore();
    } else if (e.kind === 'popup') {
      const size = e.size || 34;
      const rise = e.vy ? 0 : e.age * 60; // rules may already move it
      drawNeonText(ctx, e.text || '', e.x, e.y - size / 2 - rise, size, color, {
        align: 'center',
        alpha: a,
        weight: 0.13,
      });
    }
  }
}

/** Cash-in blast: a faint cyan wash over the arena and a fat shockwave racing out to ~900 px. */
function drawBurst(ctx, e, k) {
  const c = e.color || COLORS.cash || '#3DE8FF';
  const a = 1 - k;
  const ease = 1 - (1 - k) * (1 - k) * (1 - k); // fast out, slow settle
  const R = 30 + 870 * ease;
  ctx.save();
  // Screen wash: brief, strongest at the start.
  const wash = 0.22 * Math.pow(a, 2.2);
  if (wash > 0.005) {
    ctx.fillStyle = withRgbaAlpha(c, wash);
    ctx.fillRect(ARENA.left, ARENA.top, ARENA_W, ARENA_H);
  }
  ctx.beginPath();
  ctx.rect(ARENA.left, ARENA.top, ARENA_W, ARENA_H);
  ctx.clip();
  ctx.strokeStyle = c;
  ctx.shadowColor = c;
  ctx.shadowBlur = 24;
  // Main ring.
  ctx.globalAlpha = 0.95 * a;
  ctx.lineWidth = 4 + 16 * a;
  ctx.beginPath();
  ctx.arc(e.x, e.y, R, 0, TAU);
  ctx.stroke();
  // Thin trailing echo.
  ctx.globalAlpha = 0.5 * a;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(e.x, e.y, R * 0.78, 0, TAU);
  ctx.stroke();
  // White-hot leading edge.
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.8 * a;
  ctx.strokeStyle = '#E8FDFF';
  ctx.lineWidth = 2 + 4 * a;
  ctx.beginPath();
  ctx.arc(e.x, e.y, R, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Player

function drawPlayer(ctx, state, t) {
  const p = state.player;
  if (!p) return;
  const r = p.r || 18;
  if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 1) {
    // Blink: still show a faint outline so you never lose yourself.
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = COLORS.player;
    ctx.lineWidth = 2;
    diamondPath(ctx, p.x, p.y, r * 1.25);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Trail: fading lime ribbon, oldest first.
  const trail = p.trail || [];
  if (trail.length > 1) {
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      ctx.globalAlpha = 0.55 * k;
      ctx.strokeStyle = COLORS.player;
      ctx.lineWidth = 2 + r * 0.9 * k;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // Dark separation disc so the spark stands off the walls behind it.
  ctx.fillStyle = withRgbaAlpha(COLORS.ink, 0.65);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r + 22, 0, TAU);
  ctx.fill();
  // Halo ring.
  ctx.strokeStyle = COLORS.player;
  ctx.globalAlpha = 0.6 + 0.15 * Math.sin(t * 6);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r + 22, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // The spark: a bold lime diamond with a dark outline and a white-hot core.
  const R = r * 2.0;
  diamondPath(ctx, p.x, p.y, R);
  ctx.shadowColor = COLORS.player;
  ctx.shadowBlur = 18;
  ctx.fillStyle = COLORS.player;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  diamondPath(ctx, p.x, p.y, R * 0.36);
  ctx.fillStyle = '#F4FFE0';
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Backdrop

export function drawBackdrop(ctx, state, now) {
  const t = animTime(state, now);
  ctx.save();
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, 1280, 800);

  // Arena floor, slightly lifted.
  ctx.fillStyle = COLORS.inkLift;
  ctx.fillRect(ARENA.left, ARENA.top, ARENA_W, ARENA_H);

  // Ledger texture: ruled lines like an accounts book, plus a double margin rule on the left.
  ctx.strokeStyle = COLORS.loot;
  ctx.globalAlpha = 0.05;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = ARENA.top + LEDGER_GAP; y < ARENA.bottom; y += LEDGER_GAP) {
    ctx.moveTo(ARENA.left, y + 0.5);
    ctx.lineTo(ARENA.right, y + 0.5);
  }
  ctx.stroke();
  // Margin and amount columns (ledger style): a double rule near the left, a single near the right.
  ctx.globalAlpha = 0.07;
  ctx.strokeStyle = COLORS.score;
  ctx.beginPath();
  ctx.moveTo(ARENA.left + 96.5, ARENA.top);
  ctx.lineTo(ARENA.left + 96.5, ARENA.bottom);
  ctx.moveTo(ARENA.left + 101.5, ARENA.top);
  ctx.lineTo(ARENA.left + 101.5, ARENA.bottom);
  ctx.moveTo(ARENA.right - 160.5, ARENA.top);
  ctx.lineTo(ARENA.right - 160.5, ARENA.bottom);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Border tube: dim normally; in OVERFLOW it takes that phase's heat and slowly pulses.
  const overflow = state && phaseIndex(state.phase) === 2;
  const pulse = overflow ? 0.55 + 0.45 * Math.sin(t * 2.4) : 0;
  const borderColor = overflow ? heatColor(2) : COLORS.dim;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = overflow ? 3 : 2;
  ctx.globalAlpha = overflow ? 0.55 + 0.45 * pulse : 0.55;
  ctx.shadowColor = borderColor;
  ctx.shadowBlur = overflow ? 10 + 14 * pulse : 6;
  ctx.strokeRect(ARENA.left + 0.5, ARENA.top + 0.5, ARENA_W - 1, ARENA_H - 1);
  ctx.shadowBlur = 0;
  ctx.restore();

  // Hit: red vignette pulse.
  if (state && state.hitFlash > 0) {
    const k = clamp01(state.hitFlash / 0.4);
    ctx.save();
    const g = ctx.createRadialGradient(640, 440, 220, 640, 440, 820);
    g.addColorStop(0, withRgbaAlpha(COLORS.hurt, 0));
    g.addColorStop(1, withRgbaAlpha(COLORS.hurt, 0.55 * k));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 800);
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------------------------
// Small helpers (function declarations hoist; the consts below are only read at draw time)

function drawPip(ctx, x, y, r, lit) {
  ctx.save();
  diamondPath(ctx, x, y, r);
  if (lit) {
    ctx.fillStyle = COLORS.player;
    ctx.shadowColor = COLORS.player;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    ctx.strokeStyle = COLORS.dim;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function diamondPath(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.8, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.8, y);
  ctx.closePath();
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

/** Phase index clamped to the PHASES table. */
function phaseIndex(p) {
  const i = p | 0;
  return i < 0 ? 0 : i >= PHASES.length ? PHASES.length - 1 : i;
}

/** Heat colour of a phase: WARM amber, HOT orange, OVERFLOW red-pink (falls back to orange). */
function heatColor(p) {
  const heat = COLORS.phaseHeat;
  return (heat && heat[phaseIndex(p)]) || COLORS.score;
}

function animTime(state, now) {
  if (state && Number.isFinite(state.time)) return state.time;
  return (now || 0) / 1000;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Small deterministic hash -> [0,1). */
function hash(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function withRgbaAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const TAU = Math.PI * 2;
const ARENA_W = ARENA.right - ARENA.left;
const ARENA_H = ARENA.bottom - ARENA.top;
const LEDGER_GAP = 40;
