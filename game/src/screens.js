// OVERFLOW: title, game-over and pause overlays. Everything is drawn on the 1280x800 logical canvas
// with neon-tube text from neonFont.js over the live room from drawPlay.js. `now` is in seconds.

import { COLORS, VIEW } from './config.js';
import { drawNeonText, measureNeonText, drawNeonPath } from './neonFont.js';
import { drawBackdrop, drawPlayfield } from './drawPlay.js';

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

function drawOrbIcon(ctx, cx, cy, r, value) {
  ctx.save();
  ctx.strokeStyle = COLORS.loot;
  ctx.shadowColor = COLORS.loot;
  ctx.shadowBlur = 18;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = COLORS.loot;
  ctx.fill();
  ctx.restore();
  const th = r * 1.05;
  drawNeonText(ctx, String(value), cx, cy - th / 2, th, COLORS.loot, { align: 'center', weight: 0.14 });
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
  const head = 18;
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

/** The cover image: live demo room, the name, the one-line rule, and a three-step pictogram. */
export function drawTitle(ctx, demoState, now, best) {
  room(ctx, demoState, now);
  veil(ctx, 0.3);
  // Extra calm behind the blocks of text; the room stays visible between them.
  band(ctx, 40, 320, 0.4);
  band(ctx, 330, 610, 0.86);
  band(ctx, 610, 790, 0.55);

  drawBest(ctx, best);

  // Name: huge orange tubes, upper third.
  drawNeonText(ctx, 'OVERFLOW', CX, 82, 150, COLORS.score, {
    align: 'center',
    tracking: 0.16,
    weight: 0.1,
    glow: 1.3,
  });
  // Tagline.
  drawNeonText(ctx, 'EVERY POINT YOU SCORE BECOMES A WALL', CX, 268, 30, COLORS.loot, {
    align: 'center',
    tracking: 0.24,
    glow: 0.8,
  });

  // Pictogram row: [orb 7] -> [numeral 7 + spark dodging].
  const rowMid = 450;
  const orbX = 400;
  drawOrbIcon(ctx, orbX, rowMid, 50, 7);
  drawArrow(ctx, 500, 610, rowMid, COLORS.dim);

  const nh = 128;
  const nx = 680;
  const ny = rowMid - nh / 2;
  // The hunt: a faint orange dotted curve from the numeral toward the fleeing spark.
  ctx.save();
  ctx.setLineDash([2, 12]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.score;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(nx + 90, rowMid - 10);
  ctx.quadraticCurveTo(nx + 150, rowMid - 60, nx + 196, rowMid - 46);
  ctx.stroke();
  ctx.restore();
  drawNeonText(ctx, '7', nx, ny, nh, COLORS.score, { align: 'left', weight: 0.11, glow: 1.2 });
  // Spark slipping away from the numeral, with a curved trail.
  const trail = [];
  for (let i = 0; i <= 14; i++) {
    const k = i / 14;
    trail.push([nx + 150 + 110 * k, rowMid + 60 - 150 * k + 50 * k * k]);
  }
  const head = trail[trail.length - 1];
  drawSpark(ctx, head[0], head[1], 15, trail);

  // Labels, one baseline under the row.
  const labelY = 534;
  drawNeonText(ctx, 'GRAB', orbX, labelY, 24, COLORS.loot, { align: 'center', tracking: 0.26, glow: 0.7 });
  const col3 = 800;
  drawNeonText(ctx, '+7 POINTS...', col3, labelY, 24, COLORS.score, { align: 'center', tracking: 0.22, glow: 0.8 });
  drawNeonText(ctx, 'THEN IT HUNTS YOU', col3, labelY + 36, 24, COLORS.loot, { align: 'center', tracking: 0.22, glow: 0.7 });

  // Controls line.
  const ch = 24;
  const dimOpts = { tracking: 0.24, glow: 0.6 };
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
    646,
    ch,
    dimOpts,
  );

  drawNeonText(ctx, 'PRESS SPACE', CX, 702, 34, COLORS.player, { align: 'center', tracking: 0.28, glow: 1.1, alpha: pulseAlpha(now) });
}

/** End of run: the room as it ended, the verdict, the final score and concrete stats. */
export function drawGameOver(ctx, state, now, best, isNewBest) {
  room(ctx, state, now);
  veil(ctx, 0.65);
  band(ctx, 60, 470, 0.4);
  band(ctx, 480, 760, 0.7);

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
  const sh = 32;
  const num = (v) => String(Math.floor(v || 0));
  const G = sh * 1.5;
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
      { text: 'HITS', color: COLORS.dim, gap: G },
      { text: num(st.hits), color: COLORS.hurt, gap: g },
    ],
    CX,
    522,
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
  drawNeonText(ctx, 'P TO RESUME', CX, 450, 30, COLORS.player, { align: 'center', tracking: 0.28, glow: 0.8 });
}
