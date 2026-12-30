// OVERFLOW: title, game-over and pause overlays. Everything is drawn on the 1280x800 logical canvas
// with neon-tube text from neonFont.js over the live room from drawPlay.js. `now` is in seconds.
// The three screen functions come first; the small drawing helpers they share live below them.

import { COLORS, VIEW, PHASES } from './config.js';
import { drawNeonText, measureNeonText, drawNeonPath, glyphStrokes, glyphWidth } from './neonFont.js';
import { drawBackdrop, drawPlayfield } from './drawPlay.js';

/**
 * The cover image: live demo room, the name, the whole twist in one line, then two beats on one
 * grid (grab a number -> it becomes a wall that hunts you; grab the cyan 0 -> every wall pays out),
 * the three phases, the controls and the start prompt.
 */
export function drawTitle(ctx, demoState, now, best) {
  room(ctx, demoState, now);
  veil(ctx, 0.34);
  // Calm behind the name; an almost solid soft panel behind the lesson so the hero glyphs read
  // cleanly. The live room stays visible around the edges.
  band(ctx, 30, 270, 0.5);
  softPanel(ctx, 34, 250, W - 68, 510, 0.95);

  drawBest(ctx, best);

  // Name: huge orange tubes.
  drawNeonText(ctx, 'OVERFLOW', CX, 52, 140, COLORS.score, {
    align: 'center',
    tracking: 0.16,
    weight: 0.1,
    glow: 1.3,
  });

  // The whole twist, one line: the scary half in orange.
  const tagH = 28;
  const tagOpts = { tracking: 0.2, glow: 0.8 };
  drawRuns(
    ctx,
    [
      { text: 'EVERY POINT YOU SCORE BECOMES A WALL', color: COLORS.loot },
      { text: 'THAT HUNTS YOU', color: COLORS.score, gap: tagH * 0.62 },
    ],
    CX,
    222,
    tagH,
    tagOpts,
  );

  // Two beats on one grid: column centres, a shared row centre and shared caption baselines.
  const colA = 344;
  const colB = 936;
  const rowMid = 386;
  const capY = 474;
  const capH = 24;
  const capGap = 34;
  const capOpts = { tracking: 0.22, glow: 0.75 };

  // Faint divider between the beats.
  drawNeonPath(ctx, [[[CX, rowMid - 70], [CX, capY + capGap + capH]]], COLORS.dim, 2, 0.3);

  // Beat 1: [orb 7] -> [wall 7 chasing the spark].
  const orbR = 42;
  drawOrbIcon(ctx, colA - 170, rowMid, orbR, 7, COLORS.loot);
  drawArrow(ctx, colA - 108, colA - 30, rowMid, COLORS.dim);
  const nh = 120;
  const nx = colA - 4;
  ctx.save();
  ctx.setLineDash([2, 12]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.score;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(nx + 84, rowMid - 14);
  ctx.quadraticCurveTo(nx + 140, rowMid - 60, nx + 182, rowMid - 46);
  ctx.stroke();
  ctx.restore();
  drawNeonText(ctx, '7', nx, rowMid - nh / 2, nh, COLORS.score, { align: 'left', weight: 0.11, glow: 1.2 });
  const trail = [];
  for (let i = 0; i <= 14; i++) {
    const k = i / 14;
    trail.push([nx + 120 + 100 * k, rowMid + 56 - 140 * k + 46 * k * k]);
  }
  const head = trail[trail.length - 1];
  drawSpark(ctx, head[0], head[1], 14, trail);

  drawNeonText(ctx, 'GRAB A NUMBER: +7', colA, capY, capH, COLORS.loot, { ...capOpts, align: 'center' });
  drawNeonText(ctx, 'THEN IT HUNTS YOU', colA, capY + capGap, capH, COLORS.score, { ...capOpts, align: 'center' });

  // Beat 2: [cyan 0 orb] -> [walls shattering in a cyan blast].
  drawOrbIcon(ctx, colB - 170, rowMid, orbR, 0, COLORS.cash);
  drawArrow(ctx, colB - 108, colB - 30, rowMid, COLORS.dim);
  drawCashBurst(ctx, colB + 70, rowMid);

  drawNeonText(ctx, 'GRAB THE 0', colB, capY, capH, COLORS.cash, { ...capOpts, align: 'center' });
  drawNeonText(ctx, 'CASH IN EVERY WALL', colB, capY + capGap, capH, COLORS.loot, { ...capOpts, align: 'center' });

  // Structure: the three phases and their multipliers, in the heat each phase gives its walls.
  const ph = 22;
  const phOpts = { tracking: 0.22, glow: 0.7 };
  const runs = [{ text: '3 PHASES', color: COLORS.dim }];
  PHASES.forEach((p, i) => {
    if (i > 0) runs.push({ text: ' ', color: COLORS.dim, dot: true, gap: ph * 0.8 });
    runs.push({ text: `${p.name} ×${p.mult}`, color: COLORS.phaseHeat[i], gap: i === 0 ? ph * 1.6 : ph * 0.8 });
  });
  drawRuns(ctx, runs, CX, 578, ph, phOpts);

  // Controls line.
  const ch = 24;
  drawRuns(
    ctx,
    [
      { text: 'ARROW KEYS', color: COLORS.loot },
      { text: ' ', color: COLORS.dim, dot: true, gap: ch * 0.9 },
      { text: '60 SECONDS', color: COLORS.loot, gap: ch * 0.9 },
      { text: ' ', color: COLORS.dim, dot: true, gap: ch * 0.9 },
      { text: '3 SHIELDS', color: COLORS.player, gap: ch * 0.9 },
    ],
    CX,
    632,
    ch,
    { tracking: 0.24, glow: 0.6 },
  );

  drawNeonText(ctx, 'PRESS SPACE', CX, 690, 34, COLORS.player, { align: 'center', tracking: 0.28, glow: 1.1, alpha: pulseAlpha(now) });
}

/** End of run: the room as it ended, the verdict, the final score and concrete stats. */
export function drawGameOver(ctx, state, now, best, isNewBest) {
  room(ctx, state, now);
  veil(ctx, 0.72);
  band(ctx, 40, 300, 0.45);
  softPanel(ctx, 150, 190, W - 300, 300, 0.9);
  band(ctx, 480, 760, 0.75);

  const s = state || {};
  const crushed = s.endReason !== 'time';
  drawNeonText(ctx, crushed ? 'CRUSHED' : 'TIME UP', CX, 70, 90, crushed ? COLORS.hurt : COLORS.player, {
    align: 'center',
    tracking: 0.2,
    glow: 1.2,
  });

  drawNeonText(ctx, 'FINAL SCORE', CX, 202, 24, COLORS.dim, { align: 'center', tracking: 0.34, glow: 0.5 });
  drawNeonText(ctx, String(Math.floor(s.score || 0)), CX, 244, 170, COLORS.score, {
    align: 'center',
    tracking: 0.16,
    weight: 0.1,
    glow: 1.4,
  });

  if (isNewBest) {
    drawNeonText(ctx, 'NEW BEST', CX, 438, 34, COLORS.player, { align: 'center', tracking: 0.3, glow: 1.1 });
  }

  const st = s.stats || {};
  const sh = 28;
  const num = (v) => String(Math.floor(v || 0));
  const G = sh * 1.4;
  const g = sh * 0.45;
  drawRuns(
    ctx,
    [
      { text: 'ORBS', color: COLORS.dim },
      { text: num(st.grabbed), color: COLORS.loot, gap: g },
      { text: 'BIGGEST', color: COLORS.dim, gap: G },
      { text: num(st.biggest), color: COLORS.score, gap: g },
      { text: 'PEAK WALLS', color: COLORS.dim, gap: G },
      { text: num(st.peakNumerals), color: COLORS.loot, gap: g },
      { text: 'CASHED', color: COLORS.dim, gap: G },
      { text: num(st.cashed ?? 0), color: COLORS.cash, gap: g },
      { text: 'HITS', color: COLORS.dim, gap: G },
      { text: num(st.hits), color: COLORS.hurt, gap: g },
    ],
    CX,
    524,
    sh,
    { tracking: 0.2, glow: 0.7 },
  );

  const bestVal = Math.max(Math.floor(best || 0), isNewBest ? Math.floor(s.score || 0) : 0);
  // A new best is already announced above; only show the standing best when this run did not beat it.
  if (!isNewBest) drawRuns(
    ctx,
    [
      { text: 'BEST', color: COLORS.dim },
      { text: String(bestVal), color: COLORS.score, gap: 24 * 0.5 },
    ],
    CX,
    584,
    24,
    { tracking: 0.22, glow: 0.7 },
  );

  drawNeonText(ctx, 'PRESS SPACE TO RUN IT AGAIN', CX, 676, 34, COLORS.player, { align: 'center', tracking: 0.24, glow: 1.1, alpha: pulseAlpha(now) });
}

/** Pause overlay, drawn over whatever frame is already on the canvas. */
export function drawPaused(ctx) {
  veil(ctx, 0.6);
  band(ctx, 250, 530, 0.7);
  drawNeonText(ctx, 'PAUSED', CX, 300, 110, COLORS.loot, { align: 'center', tracking: 0.22, glow: 1.1 });
  drawNeonText(ctx, 'P / SPACE TO RESUME', CX, 450, 30, COLORS.player, { align: 'center', tracking: 0.28, glow: 0.8 });
}

// ---------------------------------------------------------------------------------------------
// Helpers (only called at draw time, so these declarations may follow the screens above).

const W = VIEW.width;
const H = VIEW.height;
const MARGIN = 64;
const CX = W / 2;

/** A soft breathing prompt that never goes dark, so a still frame always shows it: alpha 0.6..1. */
function pulseAlpha(now, period = 1.2) {
  return 0.8 + 0.2 * Math.sin((now / period) * Math.PI * 2);
}

function veil(ctx, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** A horizontal ink band that fades out at top and bottom (keeps text readable over busy numerals). */
function band(ctx, y0, y1, alpha) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  const c = 'rgba(11,9,18,';
  g.addColorStop(0, c + '0)');
  g.addColorStop(0.18, c + alpha + ')');
  g.addColorStop(0.82, c + alpha + ')');
  g.addColorStop(1, c + '0)');
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, W, y1 - y0);
  ctx.restore();
}

/** An ink panel whose edges melt into the room on all four sides (no visible card border). */
function softPanel(ctx, x, y, w, h, alpha) {
  const f = 46; // feather in px
  ctx.save();
  ctx.fillStyle = `rgba(11,9,18,${alpha})`;
  ctx.filter = `blur(${f / 2}px)`;
  ctx.fillRect(x + f / 2, y + f / 2, w - f, h - f);
  ctx.filter = 'none';
  ctx.restore();
}

function room(ctx, state, now) {
  drawBackdrop(ctx, state, now);
  if (state) drawPlayfield(ctx, state, now);
}

/**
 * Draw a row of [text, color] runs centred on cx, using the same height/opts for all.
 * `gaps[i]` is extra space (in px) placed before run i.
 */
function drawRuns(ctx, runs, cx, y, h, opts = {}) {
  const widths = runs.map((r) => measureNeonText(r.text, h, opts));
  const total = widths.reduce((a, b, i) => a + b + (runs[i].gap || 0), 0);
  let x = cx - total / 2;
  runs.forEach((r, i) => {
    x += r.gap || 0;
    if (r.dot) {
      ctx.save();
      ctx.fillStyle = r.color;
      ctx.shadowColor = r.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(x + widths[i] / 2, y + h / 2, h * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      drawNeonText(ctx, r.text, x, y, h, r.color, { ...opts, align: 'left' });
    }
    x += widths[i];
  });
}

function drawOrbIcon(ctx, cx, cy, r, value, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  const th = r * 1.05;
  drawNeonText(ctx, String(value), cx, cy - th / 2, th, color, { align: 'center', weight: 0.14 });
}

/**
 * One numeral wall breaking apart: its tube strokes cut into short pieces, each pushed outward from
 * the glyph centre, drawn in the wall's phase heat.
 */
function drawShatteredGlyph(ctx, ch, cx, cy, h, color, spread, seed) {
  const gw = glyphWidth(ch);
  const step = 0.42; // piece length in glyph units
  const pieces = [];
  let n = 0;
  for (const pl of glyphStrokes(ch)) {
    // Resample the stroke into even points, then keep 60% of each piece so gaps show the cracks.
    const pts = [pl[0]];
    for (let i = 1; i < pl.length; i++) {
      const [x0, y0] = pl[i - 1];
      const [x1, y1] = pl[i];
      const k = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / (step / 3)));
      for (let j = 1; j <= k; j++) pts.push([x0 + ((x1 - x0) * j) / k, y0 + ((y1 - y0) * j) / k]);
    }
    for (let i = 0; i + 2 < pts.length; i += 3) {
      const seg = [pts[i], pts[i + 1], pts[i + 2]];
      const mx = seg[1][0] - gw / 2;
      const my = seg[1][1] - 0.5;
      const len = Math.hypot(mx, my) || 1;
      const j = 0.5 + frac(Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453);
      const dx = (mx / len) * spread * j;
      const dy = (my / len) * spread * j;
      const tw = (frac(Math.sin(seed * 3.1 + n * 9.7) * 9631.1) - 0.5) * 0.3; // small twist
      const c = seg[1];
      pieces.push(
        [seg[0], seg[2]].map(([px, py]) => {
          const rx = (px - c[0]) * 0.88;
          const ry = (py - c[1]) * 0.88;
          const qx = c[0] + rx * Math.cos(tw) - ry * Math.sin(tw);
          const qy = c[1] + rx * Math.sin(tw) + ry * Math.cos(tw);
          return [cx + (qx - gw / 2) * h + dx, cy + (qy - 0.5) * h + dy];
        }),
      );
      n++;
    }
  }
  drawNeonPath(ctx, pieces, color, h * 0.1, 0.9);
}

function frac(v) {
  return v - Math.floor(v);
}

/** The cash-in: a cyan blast ring with sparks, and two walls of different phases shattering in it. */
function drawCashBurst(ctx, cx, cy) {
  ctx.save();
  ctx.strokeStyle = COLORS.cash;
  ctx.shadowColor = COLORS.cash;
  ctx.shadowBlur = 16;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.setLineDash([3, 14]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, 67, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  const rays = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    rays.push([
      [cx + Math.cos(a) * 80, cy + Math.sin(a) * 76],
      [cx + Math.cos(a) * 87, cy + Math.sin(a) * 87],
    ]);
  }
  drawNeonPath(ctx, rays, COLORS.cash, 3, 0.8);
  drawShatteredGlyph(ctx, '4', cx - 30, cy + 2, 84, COLORS.phaseHeat[0], 6, 3);
  drawShatteredGlyph(ctx, '9', cx + 30, cy - 2, 90, COLORS.phaseHeat[2], 8, 2);
}

function drawSpark(ctx, x, y, r, trail) {
  ctx.save();
  if (trail && trail.length > 1) {
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      ctx.strokeStyle = COLORS.player;
      ctx.globalAlpha = 0.12 + 0.5 * k;
      ctx.lineWidth = r * (0.3 + 0.9 * k);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(trail[i - 1][0], trail[i - 1][1]);
      ctx.lineTo(trail[i][0], trail[i][1]);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.shadowColor = COLORS.player;
  ctx.shadowBlur = 26;
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#F4FFE0';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawArrow(ctx, x0, x1, y, color) {
  const head = 16;
  drawNeonPath(
    ctx,
    [
      [[x0, y], [x1, y]],
      [[x1 - head, y - head], [x1, y], [x1 - head, y + head]],
    ],
    color,
    5,
    1,
  );
}

function drawBest(ctx, best) {
  if (!(best > 0)) return;
  const h = 22;
  const num = String(Math.floor(best));
  const opts = { tracking: 0.22 };
  const wNum = measureNeonText(num, h, opts);
  const right = W - MARGIN;
  drawNeonText(ctx, num, right, 40, h, COLORS.score, { ...opts, align: 'right' });
  drawNeonText(ctx, 'BEST', right - wNum - h * 0.7, 40, h, COLORS.dim, { ...opts, align: 'right', glow: 0.6 });
}
