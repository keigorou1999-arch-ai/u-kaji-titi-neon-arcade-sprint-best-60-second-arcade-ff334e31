// Title (the twist in two beats: grab 7 -> it hunts you; grab 0 -> walls shatter into points), game
// over (TIME UP / CRUSHED, points per phase as bars, Space to run again) and pause, over the live room.
// The three screen functions come first; the small drawing helpers they share live below them.

import { COLORS, VIEW, PHASES } from './config.js';
import { drawNeonText, measureNeonText, drawNeonPath } from './neonFont.js';
import { drawBackdrop, drawPlayfield, drawSolidDisc, drawInkText } from './drawPlay.js';

/**
 * The cover image: live demo room, the name, the whole twist in one line, then two beats on one
 * grid (grab a number -> it becomes a wall that hunts you; grab the cyan 0 -> every wall shatters
 * into points), then two short lines: the 60-second phase ladder, and controls around the prompt.
 */
export function drawTitle(ctx, demoState, now, best) {
  // No arena frame here: its top edge would cut straight through the name.
  room(ctx, demoState, now, { frame: false });
  veil(ctx, 0.34);
  // Calm behind the name; an almost solid soft panel behind the lesson so the hero glyphs read
  // cleanly. The live room stays visible around the edges.
  band(ctx, 30, 280, 0.8);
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
  drawRuns(
    ctx,
    [
      { text: 'EVERY NUMBER YOU GRAB COMES BACK', color: COLORS.loot },
      { text: 'TO HUNT YOU', color: COLORS.score, gap: tagH * 0.62 },
    ],
    CX,
    222,
    tagH,
    { tracking: 0.2, glow: 0.8 },
  );

  // Two beats on one grid: column centres, a shared row centre and shared caption baselines.
  const colA = 330;
  const colB = 950;
  const rowMid = 384;
  const capY = 484;
  const capH = 24;
  const capGap = 34;
  const capOpts = { tracking: 0.22, glow: 0.75, align: 'center' };

  // Faint divider between the beats.
  drawNeonPath(ctx, [[[CX, rowMid - 84], [CX, capY + capGap + capH]]], COLORS.dim, 2, 0.3);

  // Beat 1: [orb 7] -> [wall 7 lunging at the fleeing spark].
  drawOrbIcon(ctx, 116, rowMid, 42, 7, COLORS.loot);
  drawArrow(ctx, 176, 234, rowMid, COLORS.dim);
  drawHunt(ctx, 300, rowMid);
  drawNeonText(ctx, 'GRAB A NUMBER: +7', colA, capY, capH, COLORS.loot, capOpts);
  drawNeonText(ctx, 'THEN IT HUNTS YOU', colA, capY + capGap, capH, COLORS.score, capOpts);

  // Beat 2: [cyan 0 orb] -> [the walls burst into point chips that add up to one big cyan total].
  drawOrbIcon(ctx, 736, rowMid, 42, 0, COLORS.cash);
  drawArrow(ctx, 796, 854, rowMid, COLORS.dim);
  drawCashOut(ctx, 1026, rowMid);
  drawNeonText(ctx, 'GRAB THE 0', colB, capY, capH, COLORS.cash, capOpts);
  drawNeonText(ctx, 'WALLS SHATTER INTO POINTS', colB, capY + capGap, capH, COLORS.loot, capOpts);

  // Line 1: the run's shape. Sixty seconds that heat up through three phases (each in its heat).
  const ph = 26;
  const ladder = [{ text: '60 SECONDS', color: COLORS.loot }];
  PHASES.forEach((p, i) => {
    ladder.push({ text: ' ', color: i === 0 ? COLORS.loot : COLORS.phaseHeat[i], chev: true, gap: ph * 0.7 });
    ladder.push({ text: `${p.name} ×${p.mult}`, color: COLORS.phaseHeat[i], gap: ph * 0.7 });
  });
  drawRuns(ctx, ladder, CX, 606, ph, { tracking: 0.22, glow: 0.8 });

  // Line 2: the prompt, flanked by the controls and the shields, all on one centre line.
  const pH = 36;
  const pY = 664;
  const pOpts = { tracking: 0.28, glow: 1.1 };
  const pW = measureNeonText('PRESS SPACE', pH, pOpts);
  drawNeonText(ctx, 'PRESS SPACE', CX, pY, pH, COLORS.player, { ...pOpts, align: 'center', alpha: pulseAlpha(now) });
  const sH = 26;
  const sY = pY + (pH - sH) / 2;
  const sOpts = { tracking: 0.22, glow: 0.7 };
  drawNeonText(ctx, 'ARROW KEYS', CX - pW / 2 - 56, sY, sH, COLORS.loot, { ...sOpts, align: 'right' });
  drawNeonText(ctx, '3 SHIELDS', CX + pW / 2 + 56, sY, sH, COLORS.player, { ...sOpts, align: 'left' });
}

/**
 * End of run: the room as it ended, the verdict, the final score, the score each phase earned as
 * three heat bars (the run getting hotter, at a glance), four big stats and the retry prompt.
 */
export function drawGameOver(ctx, state, now, best, isNewBest) {
  // No arena frame: its top edge would cut through the verdict.
  room(ctx, state, now, { frame: false });
  veil(ctx, 0.74);
  band(ctx, 10, 380, 0.5);
  softPanel(ctx, 150, 340, W - 300, 330, 0.9);
  band(ctx, 520, 720, 0.6);

  const s = state || {};
  const st = s.stats || {};
  const num = (v) => String(Math.floor(v || 0));
  const crushed = s.endReason !== 'time';
  drawNeonText(ctx, crushed ? 'CRUSHED' : 'TIME UP', CX, 26, 84, crushed ? COLORS.hurt : COLORS.player, {
    align: 'center',
    tracking: 0.2,
    glow: 1.2,
  });

  drawNeonText(ctx, 'FINAL SCORE', CX, 134, 30, COLORS.loot, { align: 'center', tracking: 0.3, glow: 0.6 });
  drawNeonText(ctx, num(s.score), CX, 178, 136, COLORS.score, {
    align: 'center',
    tracking: 0.16,
    weight: 0.1,
    glow: 1.4,
  });
  const bestVal = Math.max(Math.floor(best || 0), isNewBest ? Math.floor(s.score || 0) : 0);
  if (isNewBest) {
    drawNeonText(ctx, 'NEW BEST', CX, 326, 32, COLORS.player, { align: 'center', tracking: 0.3, glow: 1.1 });
  } else {
    drawRuns(
      ctx,
      [
        { text: 'BEST', color: COLORS.loot },
        { text: String(bestVal), color: COLORS.score, gap: 32 * 0.5 },
      ],
      CX,
      326,
      32,
      { tracking: 0.22, glow: 0.7 },
    );
  }

  // Points per phase: WARM / HOT / OVERFLOW, each bar in its phase heat, length in proportion.
  drawPhaseBars(ctx, st.phaseScore, 392);

  // Four stats, big enough to survive a thumbnail.
  const sh = 32;
  const G = sh * 1.1;
  const g = sh * 0.4;
  drawRuns(
    ctx,
    [
      { text: 'ORBS', color: COLORS.loot },
      { text: num(st.grabbed), color: COLORS.player, gap: g },
      { text: ' ', color: COLORS.dim, dot: true, gap: G / 2 },
      { text: 'BIGGEST', color: COLORS.loot, gap: G / 2 },
      { text: num(st.biggest), color: COLORS.score, gap: g },
      { text: ' ', color: COLORS.dim, dot: true, gap: G / 2 },
      { text: 'CASHED', color: COLORS.loot, gap: G / 2 },
      { text: num(st.cashed), color: COLORS.cash, gap: g },
      { text: ' ', color: COLORS.dim, dot: true, gap: G / 2 },
      { text: 'HITS', color: COLORS.loot, gap: G / 2 },
      { text: num(st.hits), color: COLORS.hurt, gap: g },
    ],
    CX,
    580,
    sh,
    { tracking: 0.2, glow: 0.7 },
  );

  drawNeonText(ctx, 'PRESS SPACE TO RUN IT AGAIN', CX, 674, 36, COLORS.player, { align: 'center', tracking: 0.24, glow: 1.1, alpha: pulseAlpha(now) });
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

function room(ctx, state, now, opts) {
  // drawPlay.js reads opts.frame / opts.frameTop; an older drawBackdrop simply ignores the extra arg.
  drawBackdrop(ctx, state, now, opts);
  if (state) drawPlayfield(ctx, state, now);
}

/**
 * Draw a row of runs centred on cx, using the same height/opts for all.
 * run.gap is extra space (px) before the run; run.dot draws a dot and run.chev a small chevron
 * in place of the text; run.alpha overrides the alpha for that run.
 */
function drawRuns(ctx, runs, cx, y, h, opts = {}) {
  const widths = runs.map((r) => measureNeonText(r.text, h, opts));
  const total = widths.reduce((a, b, i) => a + b + (runs[i].gap || 0), 0);
  let x = cx - total / 2;
  runs.forEach((r, i) => {
    x += r.gap || 0;
    const mx = x + widths[i] / 2;
    const my = y + h / 2;
    if (r.dot) {
      ctx.save();
      ctx.fillStyle = r.color;
      ctx.shadowColor = r.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(mx, my, h * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (r.chev) {
      const k = h * 0.2;
      drawNeonPath(ctx, [[[mx - k * 0.6, my - k], [mx + k * 0.6, my], [mx - k * 0.6, my + k]]], r.color, h * 0.09, 0.8);
    } else {
      const o = { ...opts, align: 'left' };
      if (r.alpha != null) o.alpha = r.alpha;
      drawNeonText(ctx, r.text, x, y, h, r.color, o);
    }
    x += widths[i];
  });
}

/** The same solid disc with a dark printed digit that the orbs wear in play, so the lesson matches the room. */
function drawOrbIcon(ctx, cx, cy, r, value, color) {
  drawSolidDisc(ctx, cx, cy, r, color, 0.3);
  drawInkText(ctx, String(value), cx, cy, r * 1.3, COLORS.ink, 0.2);
}

/**
 * Beat 1's picture: a big orange 7 wall (left edge at x) lunging up-right, with speed lines and a
 * fading after-image behind it and a pursuit arrow aimed at the lime spark, which flees leaving a trail.
 */
function drawHunt(ctx, x, cy) {
  const h = 120;
  const top = cy - h / 2;
  // Speed lines behind the wall (kept clear of the beat arrow on the centre line).
  const speed = [
    [-40, 40],
    [-18, 58],
    [22, 50],
    [44, 32],
  ].map(([dy, len]) => [[x - 6 - len, cy + dy], [x - 6, cy + dy]]);
  drawNeonPath(ctx, speed, COLORS.score, 3, 0.5);
  // After-image a step behind, then the wall itself.
  drawNeonText(ctx, '7', x - 14, top + 4, h, COLORS.score, { align: 'left', weight: 0.11, glow: 0, alpha: 0.22 });
  drawNeonText(ctx, '7', x, top, h, COLORS.score, { align: 'left', weight: 0.11, glow: 1.2 });

  // The spark escaping up and to the right, its trail sweeping up from below.
  const sx = x + 262;
  const sy = cy - 50;
  const trail = [];
  for (let i = 0; i <= 16; i++) {
    const k = i / 16;
    trail.push([x + 150 + (sx - x - 150) * k, cy + 58 - (cy + 58 - sy) * (2 * k - k * k)]);
  }
  drawSpark(ctx, sx, sy, 14, trail);

  // Pursuit: a dashed orange arrow from the wall towards the spark.
  const ax0 = x + 92;
  const ay0 = cy - 20;
  const ax1 = sx - 40;
  const ay1 = sy - 4;
  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.score;
  ctx.shadowColor = COLORS.score;
  ctx.shadowBlur = 10;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ax0, ay0);
  ctx.quadraticCurveTo((ax0 + ax1) / 2, ay1 - 26, ax1, ay1);
  ctx.stroke();
  ctx.restore();
  const a = Math.atan2(ay1 - (ay1 - 26), ax1 - (ax0 + ax1) / 2);
  const hd = 14;
  drawNeonPath(
    ctx,
    [[
      [ax1 - hd * Math.cos(a - 0.6), ay1 - hd * Math.sin(a - 0.6)],
      [ax1, ay1],
      [ax1 - hd * Math.cos(a + 0.6), ay1 - hd * Math.sin(a + 0.6)],
    ]],
    COLORS.score,
    4,
    0.8,
  );
}

/**
 * Beat 2's picture: the cash-in. A cyan blast ring around one big cyan total (+63); the walls'
 * pieces fly out of it as small point chips in their phase heat (+4 +18 +27 +14 = 63).
 */
function drawCashOut(ctx, cx, cy) {
  ctx.save();
  ctx.strokeStyle = COLORS.cash;
  ctx.shadowColor = COLORS.cash;
  ctx.shadowBlur = 16;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 3;
  ctx.setLineDash([3, 14]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const chips = [
    [-128, -74, '+4', 0],
    [124, -78, '+18', 1],
    [132, 66, '+27', 2],
    [-122, 70, '+14', 1],
  ];
  const ch = 26;
  for (const [dx, dy, text, heat] of chips) {
    const color = COLORS.phaseHeat[heat];
    const d = Math.hypot(dx, dy);
    const ux = dx / d;
    const uy = dy / d;
    // Motion streak from the ring out towards the chip, and two broken tube shards beside it.
    const streak = [[cx + ux * 92, cy + uy * 92], [cx + ux * (d - 40), cy + uy * (d - 40)]];
    const px = -uy;
    const py = ux;
    const bx = cx + dx;
    const by = cy + dy;
    const shards = [
      [[bx + px * 34 + ux * 4, by + py * 34 + uy * 4], [bx + px * 42 + ux * 14, by + py * 42 + uy * 14]],
      [[bx - px * 36 + ux * 8, by - py * 36 + uy * 8], [bx - px * 40 + ux * 20, by - py * 40 + uy * 20]],
    ];
    drawNeonPath(ctx, [streak], color, 3, 0.6);
    drawNeonPath(ctx, shards, color, 4, 0.7);
    drawNeonText(ctx, text, bx, by - ch / 2, ch, color, { align: 'center', tracking: 0.1, glow: 0.9 });
  }

  const th = 72;
  drawNeonText(ctx, '+63', cx, cy - th / 2, th, COLORS.cash, { align: 'center', tracking: 0.1, weight: 0.11, glow: 1.4 });
}

/**
 * Points earned in each phase as three bars in that phase's heat, longest = best phase. `scores` is
 * stats.phaseScore ([WARM, HOT, OVERFLOW]); while it is missing only the labels and tracks are shown.
 */
function drawPhaseBars(ctx, scores, y0) {
  const has = Array.isArray(scores);
  const vals = PHASES.map((_, i) => Math.max(0, Math.floor((has && scores[i]) || 0)));
  const max = Math.max(1, ...vals);
  const h = 32;
  const step = 52;
  const labelRight = 530;
  const barX = 560;
  const barMax = 360;
  PHASES.forEach((p, i) => {
    const y = y0 + i * step;
    const mid = y + h / 2;
    const c = COLORS.phaseHeat[i];
    drawNeonText(ctx, `${p.name} ×${p.mult}`, labelRight, y, h, c, { tracking: 0.2, glow: 0.8, align: 'right' });
    if (has) {
      const len = (barMax * vals[i]) / max;
      // Round caps add half the tube width at each end, so inset the path to keep the drawn length true.
      if (len >= 2) drawNeonPath(ctx, [[[barX + 8, mid], [barX + Math.max(8.5, len - 8), mid]]], c, 16, 1);
      drawNeonText(ctx, String(vals[i]), barX + Math.max(len, 0) + 20, y, h, c, { tracking: 0.16, glow: 0.9, align: 'left' });
      return;
    }
    // No scores yet: an unlit track for scale.
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = COLORS.dim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(barX, mid + 0.5);
    ctx.lineTo(barX + barMax, mid + 0.5);
    ctx.stroke();
    ctx.restore();
  });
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
