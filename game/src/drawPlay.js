// OVERFLOW: the in-run picture. Backdrop (ledger floor), playfield (numerals, orbs, effects, player
// last so it is always on top) and the HUD band above the arena. Renderers only read the run state.
// Animation is driven by state.time / per-object ages so a paused or staged frame is deterministic.

import { ARENA, COLORS, PHASES, RUN_SECONDS, NUMERAL } from './config.js';
import { drawNeonText, drawGlyphAt } from './neonFont.js';

const TAU = Math.PI * 2;
const ARENA_W = ARENA.right - ARENA.left;
const ARENA_H = ARENA.bottom - ARENA.top;
const LEDGER_GAP = 40;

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

function animTime(state, now) {
  if (state && Number.isFinite(state.time)) return state.time;
  return (now || 0) / 1000;
}

function withRgbaAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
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

  // Border tube: dim normally; orange and slowly pulsing in OVERFLOW.
  const overflow = state && state.phase === 2;
  const pulse = overflow ? 0.55 + 0.45 * Math.sin(t * 2.4) : 0;
  const borderColor = overflow ? COLORS.score : COLORS.dim;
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
// Playfield

function drawNumerals(ctx, state, t) {
  const list = state.numerals || [];
  const dying = NUMERAL.dyingSeconds || 2;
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
    const grace = NUMERAL.bornGrace || 0.7;
    if (n.age < grace) alpha *= 0.3 + 0.7 * (n.age / grace);
    drawGlyphAt(ctx, String(n.value), n.x, n.y, n.height, COLORS.score, {
      weight: NUMERAL.strokeRatio || 0.11,
      glow: 1,
      core: true,
      alpha,
      flicker,
      seed: n.id,
    });
  }
}

function drawOrbs(ctx, state, t) {
  const list = state.orbs || [];
  for (const o of list) {
    const left = o.life - o.age;
    if (left < 1.5 && Math.floor(o.age * 8) % 2 === 1) continue; // blink before vanishing
    let grow = clamp01(o.age / 0.2);
    const r = o.r * (0.6 + 0.4 * grow) * (1 + 0.05 * Math.sin(t * 5 + (o.id || 0)));
    ctx.save();
    // Faint fill so it reads as an object, then the glowing ring.
    ctx.fillStyle = withRgbaAlpha(COLORS.loot, 0.08);
    ctx.beginPath();
    ctx.arc(o.x, o.y, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = COLORS.loot;
    ctx.shadowColor = COLORS.loot;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
    const th = r * 0.95;
    drawNeonText(ctx, String(o.value), o.x, o.y - th / 2, th, COLORS.loot, {
      align: 'center',
      weight: 0.16,
      glow: 0.6,
      tracking: 0,
    });
  }
}

function drawEffects(ctx, state) {
  const list = state.effects || [];
  for (const e of list) {
    const k = clamp01(e.age / (e.life || 1));
    const a = 1 - k;
    const color = e.color || COLORS.score;
    if (e.kind === 'shard') {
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
      const rise = e.vy ? 0 : e.age * 60; // rules may already move it
      drawNeonText(ctx, e.text || '', e.x, e.y - 17 - rise, 34, e.color || COLORS.score, {
        align: 'center',
        alpha: a,
        weight: 0.13,
      });
    }
  }
}

function diamondPath(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.8, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.8, y);
  ctx.closePath();
}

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
  // Dark separation disc so the spark stands off orange behind it.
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

export function drawPlayfield(ctx, state, now) {
  if (!state) return;
  const t = animTime(state, now);
  drawNumerals(ctx, state, t);
  drawOrbs(ctx, state, t);
  drawEffects(ctx, state);
  drawPlayer(ctx, state, t);
}

// ---------------------------------------------------------------------------------------------
// HUD (band y 0..92)

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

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

export function drawHud(ctx, state, now) {
  if (!state) return;
  // Left: score.
  drawNeonText(ctx, 'SCORE', 40, 12, 18, COLORS.dim, { glow: 0, core: false, weight: 0.14 });
  drawNeonText(ctx, String(state.score | 0), 40, 34, 52, COLORS.score, { weight: 0.16, tracking: 0.16 });

  // Centre: time left + phase bar.
  const left = Math.max(0, state.timeLeft != null ? state.timeLeft : RUN_SECONDS - state.time);
  const urgent = left < 10 && !state.over;
  let tAlpha = 1;
  if (urgent) tAlpha = 0.6 + 0.4 * (0.5 + 0.5 * Math.cos(left * TAU));
  drawNeonText(ctx, formatTime(left), 520, 14, 44, urgent ? COLORS.hurt : COLORS.loot, {
    align: 'center',
    alpha: tAlpha,
    weight: 0.16,
    tracking: 0.16,
  });
  // The difficulty, said in one big word beside the clock: WARM x1 / HOT x2 / OVERFLOW x3.
  const ph = PHASES[state.phase | 0];
  drawNeonText(ctx, `${ph.name} x${ph.mult}`, 606, 22, 30, (state.phase | 0) === 2 ? COLORS.score : COLORS.loot, {
    align: 'left',
    weight: 0.15,
    tracking: 0.18,
    glow: 1,
  });

  const barX = 430;
  const barW = 420;
  const barY = 70;
  const seg = barW / PHASES.length;
  const frac = clamp01((state.time || 0) / RUN_SECONDS);
  const phase = state.phase | 0;
  ctx.save();
  for (let i = 0; i < PHASES.length; i++) {
    const x0 = barX + i * seg + (i ? 3 : 0);
    const x1 = barX + (i + 1) * seg - (i < PHASES.length - 1 ? 3 : 0);
    const lit = i === phase;
    const color = i === 2 ? COLORS.score : COLORS.loot;
    // Unlit track.
    ctx.fillStyle = COLORS.dim;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x0, barY, x1 - x0, 9);
    // Filled portion.
    const fx = barX + frac * barW;
    if (fx > x0) {
      ctx.globalAlpha = lit ? 1 : 0.45;
      ctx.fillStyle = lit ? color : COLORS.dim;
      if (lit) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
      }
      ctx.fillRect(x0, barY, Math.min(fx, x1) - x0, 9);
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();

  // Right: shields as big lime diamonds (lost ones unlit), combo to their left.
  const right = 1240;
  drawNeonText(ctx, 'SHIELDS', right, 10, 18, COLORS.dim, { align: 'right', glow: 0, core: false, weight: 0.14 });
  const total = 3;
  const shields = state.shields | 0;
  for (let i = 0; i < total; i++) {
    const px = right - 18 - (total - 1 - i) * 46;
    drawPip(ctx, px, 58, 22, i < shields);
  }
  if (state.combo > 1) {
    drawNeonText(ctx, `COMBO ${state.combo}`, right - 160, 42, 28, COLORS.loot, {
      align: 'right',
      weight: 0.15,
      glow: 0.8,
    });
  }
}
