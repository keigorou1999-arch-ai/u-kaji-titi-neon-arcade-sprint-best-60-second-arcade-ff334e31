// Title (the twist in two beats: grab 7 -> it hunts you; grab 0 -> they all shatter into points), game
// over (TIME UP / CRUSHED, points per phase as bars, Space to run again) and pause, over the live room.
// The three screen functions come first; the small drawing helpers they share live below them.

import { COLORS, VIEW, PHASES, NUMERAL } from './config.js';
import { drawNeonText, measureNeonText, drawNeonPath } from './neonFont.js';
import { drawSolidDisc, drawInkText } from './drawPlay.js';

/**
 * The cover image: a calm empty floor (no live room, so no ghost digits), the name, the whole twist in one line, then two beats on one
 * grid (grab a number -> it becomes a wall that hunts you; grab the cyan 0 -> every wall shatters
 * into points), then two short lines: the 60-second phase ladder, and controls around the prompt.
 */
export function drawTitle(ctx, demoState, now, best) {
  // No arena frame here: its top edge would cut straight through the name.
  // Only the empty floor behind the title: no live orbs or walls, so no stray ghost digits show
  // through the lesson. No ledger rules either: the cover is busy enough, and they cost ~12 KB of JPEG.
  calmFloor(ctx, false);

  drawBest(ctx, best);

  // Name: huge tubes in the OVERFLOW phase's red-pink heat (the colour the run ends in).
  drawNeonText(ctx, 'OVERFLOW', CX, 16, 132, COLORS.phaseHeat[2], {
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
    162,
    tagH,
    { tracking: 0.2, glow: 0.8 },
  );

  // Two beats on one grid: column centres, a shared row centre and shared caption baselines.
  const colA = 330;
  const colB = 950;
  const rowMid = 316;
  const capY = 404;
  const capH = 24;
  const capGap = 30;
  const capOpts = { tracking: 0.22, glow: 0.75, align: 'center' };

  // Faint divider between the beats.
  drawNeonPath(ctx, [[[CX, rowMid - 84], [CX, capY + capGap + capH]]], COLORS.dim, 2, 0.3);

  // Beat 1: [orb 7] -> [wall 7 lunging at the fleeing spark].
  drawOrbIcon(ctx, 116, rowMid, 42, 7, COLORS.loot);
  drawArrow(ctx, 176, 234, rowMid, COLORS.dim);
  drawHunt(ctx, 300, rowMid);
  // Truthful numbers: a 7 only spawns from HOT on, so it pays 7 x 2.
  drawRuns(
    ctx,
    [
      { text: 'GRAB A 7:', color: COLORS.loot },
      { text: '+14', color: COLORS.loot, gap: capH * 0.7 },
      { text: '(', color: COLORS.phaseHeat[1], paren: -1, gap: capH * 0.9 },
      ...multRuns('HOT', 2, COLORS.phaseHeat[1], capH, capH * 0.35),
      { text: ')', color: COLORS.phaseHeat[1], paren: 1, gap: capH * 0.35 },
    ],
    colA,
    capY,
    capH,
    { tracking: 0.22, glow: 0.75 },
  );
  drawNeonText(ctx, 'THEN IT HUNTS YOU', colA, capY + capGap, capH, COLORS.score, capOpts);

  // Beat 2: [cyan 0 orb] -> [the walls burst into point chips that add up to one big cyan total].
  drawOrbIcon(ctx, 736, rowMid, 42, 0, COLORS.cash);
  drawArrow(ctx, 796, 854, rowMid, COLORS.dim);
  drawCashOut(ctx, 1026, rowMid - 4);
  drawNeonText(ctx, 'GRAB THE 0', colB, capY, capH, COLORS.cash, capOpts);
  drawNeonText(ctx, 'THEY ALL SHATTER INTO POINTS', colB, capY + capGap, capH, COLORS.loot, capOpts);

  // The run's shape on one line (sixty seconds heating up through three phases, each in its heat),
  // with the size ladder standing on it: walls 1..9 at their true relative heights over the phase
  // they first show up in, under one readable line of the rule (bigger number = more points + bigger wall).
  const ph = 30;
  const ladder = [{ text: '60 SECONDS', color: COLORS.loot }];
  PHASES.forEach((p, i) => {
    ladder.push({ text: '  ', color: i === 0 ? COLORS.loot : COLORS.phaseHeat[i], chev: true, gap: ph * 0.8 });
    ladder.push(...multRuns(p.name, p.mult, COLORS.phaseHeat[i], ph, ph * 0.8));
  });
  const ladderY = 633;
  const spans = drawRuns(ctx, ladder, CX, ladderY, ph, { tracking: 0.2, glow: 0.8 });
  drawWallScale(ctx, spans, ladderY - 14, 490);

  // Line 2: the prompt, flanked by the controls and the shields, all on one centre line.
  // PRESS SPACE is the loudest thing below the name: biggest, brightest, inside a lit lime frame.
  const pH = 48;
  const pY = 701;
  const pOpts = { tracking: 0.26, glow: 1.7, weight: 0.1 };
  const pW = measureNeonText('PRESS SPACE', pH, pOpts);
  const bx = CX - pW / 2 - 30;
  const bw = pW + 60;
  const by = pY - 16;
  const bh = pH + 32;
  ctx.save();
  ctx.fillStyle = 'rgba(184,255,61,0.10)';
  ctx.strokeStyle = COLORS.player;
  ctx.shadowColor = COLORS.player;
  ctx.shadowBlur = 22;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.85 + 0.15 * Math.sin((now / 1.2) * Math.PI * 2);
  roundRect(ctx, bx, by, bw, bh, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  drawNeonText(ctx, 'PRESS SPACE', CX, pY, pH, COLORS.player, { ...pOpts, align: 'center' });
  // Controls (left) and shields (right): readable white, but smaller and calmer than the prompt.
  const sH = 28;
  const sY = pY + (pH - sH) / 2;
  const sOpts = { tracking: 0.2, glow: 0.5, alpha: 0.95 };
  drawNeonText(ctx, 'ARROW KEYS', bx - 28, sY, sH, COLORS.loot, { ...sOpts, align: 'right' });
  const sw = drawNeonText(ctx, '3 SHIELDS', bx + bw + 24, sY, sH, COLORS.loot, { ...sOpts, align: 'left' });
  // Three lime crests, the same silhouette the HUD uses for your shields, big enough to read as shields.
  for (let i = 0; i < 3; i++) drawCrest(ctx, bx + bw + 24 + sw + 34 + i * 42, sY + sH / 2, 21);
}

/**
 * End of run: a calm empty floor, the verdict, the final score, the score each phase earned as
 * three heat bars (the run getting hotter, at a glance), four big stats in two rows and the retry prompt.
 */
export function drawGameOver(ctx, state, now, best, isNewBest) {
  // No arena frame: its top edge would cut through the verdict.
  // Only the empty floor: the run's leftover walls and orbs would show through as ghost digits.
  calmFloor(ctx);

  const s = state || {};
  const st = s.stats || {};
  const num = (v) => String(Math.floor(v || 0));
  const crushed = s.endReason === 'crushed';
  // Laid out in units 10% larger than pixels, scaled about the centre line, so the block fills more
  // of the frame (it survives a 382px thumbnail) with even top and bottom margins.
  ctx.save();
  ctx.translate(CX, 0);
  ctx.scale(OVER_K, OVER_K);
  ctx.translate(-CX, 0);
  drawNeonText(ctx, crushed ? 'CRUSHED' : 'TIME UP', CX, 32, 76, crushed ? COLORS.hurt : COLORS.player, {
    align: 'center',
    tracking: 0.2,
    glow: 1.2,
  });

  drawNeonText(ctx, 'FINAL SCORE', CX, 122, 32, COLORS.loot, { align: 'center', tracking: 0.3, glow: 0.7 });
  drawNeonText(ctx, num(s.score), CX, 168, 118, COLORS.points, {
    align: 'center',
    tracking: 0.16,
    weight: 0.1,
    glow: 1.4,
  });

  // One row under the score: how long you lasted (only when crushed early), then NEW BEST as a lit
  // lime badge, or the standing best.
  const bestVal = Math.max(Math.floor(best || 0), isNewBest ? Math.floor(s.score || 0) : 0);
  const rowY = 306;
  const rh = 36;
  const parts = [];
  if (crushed) parts.push({ kind: 'runs', runs: [
    { text: 'SURVIVED', color: COLORS.loot },
    { text: clock(s.time), color: COLORS.hurt, gap: rh * 0.5 },
  ] });
  if (isNewBest) parts.push({ kind: 'badge', text: 'NEW BEST' });
  else parts.push({ kind: 'runs', runs: [
    { text: 'BEST', color: COLORS.loot },
    { text: String(bestVal), color: COLORS.points, gap: rh * 0.5 },
  ] });
  const rOpts = { tracking: 0.22, glow: 0.7 };
  const bOpts = { tracking: 0.28, glow: 1.2, weight: 0.13 };
  const padX = 26;
  for (const p of parts) {
    p.w = p.kind === 'badge'
      ? measureNeonText(p.text, rh, bOpts) + padX * 2
      : p.runs.reduce((a, r) => a + measureNeonText(r.text, rh, rOpts) + (r.gap || 0), 0);
  }
  const partGap = 56;
  let px = CX - (parts.reduce((a, p) => a + p.w, 0) + partGap * (parts.length - 1)) / 2;
  for (const p of parts) {
    if (p.kind === 'badge') {
      ctx.save();
      ctx.fillStyle = 'rgba(184,255,61,0.22)';
      ctx.strokeStyle = COLORS.player;
      ctx.shadowColor = COLORS.player;
      ctx.shadowBlur = 20;
      ctx.lineWidth = 4;
      roundRect(ctx, px, rowY - 12, p.w, rh + 24, (rh + 24) / 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawNeonText(ctx, p.text, px + p.w / 2, rowY, rh, COLORS.player, { ...bOpts, align: 'center' });
    } else {
      drawRuns(ctx, p.runs, px + p.w / 2, rowY, rh, rOpts);
    }
    px += p.w + partGap;
  }

  // Points per phase: WARM / HOT / OVERFLOW, each bar in its phase heat, length in proportion.
  drawPhaseBars(ctx, st.phaseScore, 374);

  // Four stats as a 2x2 grid of big label/value pairs, so each survives a thumbnail.
  const sh = 38;
  const sOpts = { tracking: 0.2, glow: 0.8 };
  const cells = [
    ['GRABBED', num(st.grabbed), COLORS.loot],
    ['BIGGEST', num(st.biggest), COLORS.phaseHeat[firstHeat(st.biggest)]],
    ['WALLS SHATTERED', num(st.cashed), COLORS.cash],
    ['HITS', num(st.hits), COLORS.hurt],
  ];
  for (let row = 0; row < 2; row++) {
    const runs = [];
    for (let k = 0; k < 2; k++) {
      const [label, value, color] = cells[row * 2 + k];
      if (k) runs.push({ text: ' ', color: COLORS.dim, dot: true, gap: sh * 0.8 });
      runs.push({ text: label, color: COLORS.loot, gap: k ? sh * 0.8 : 0 });
      runs.push({ text: value, color, gap: sh * 0.45 });
    }
    drawRuns(ctx, runs, CX, 538 + row * 50, sh, sOpts);
  }

  drawNeonText(ctx, 'PRESS SPACE TO RUN IT AGAIN', CX, 654, 40, COLORS.player, { align: 'center', tracking: 0.22, glow: 1.3, alpha: pulseAlpha(now) });
  ctx.restore();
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
/** Width of the drawn multiplier sign as a fraction of the text height (the cross spans 0.8 of it). */
const TIMES_K = 0.78;
/** Space between a phase name and its × (fraction of height), so "WARM ×1" never reads as one word. */
const MULT_GAP = 0.6;
/** Game-over layout scale (see drawGameOver). */
const OVER_K = 1.1;

/** "NAME ×N" as runs: the name, a big drawn ×, then the number, all in one colour. */
function multRuns(name, mult, color, h, gap = 0) {
  return [
    { text: name, color, gap },
    { text: '', color, times: true, gap: h * MULT_GAP },
    { text: String(mult), color, gap: h * 0.2 },
  ];
}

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

/**
 * The menu floor: plain ink with the room's faint ledger rules across the whole screen (no arena
 * box, no live orbs or walls), darkened at the corners so the content sits in a soft pool of light.
 */
function calmFloor(ctx, rules = true) {
  ctx.save();
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, W, H);
  if (rules) {
    ctx.strokeStyle = COLORS.loot;
    ctx.globalAlpha = 0.035;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 40; y < H; y += 40) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const g = ctx.createRadialGradient(CX, H / 2, 260, CX, H / 2, 860);
  g.addColorStop(0, 'rgba(11,9,18,0)');
  g.addColorStop(1, 'rgba(11,9,18,0.8)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** Elapsed seconds as m:ss, the same clock format the HUD uses. */
function clock(sec) {
  const t = Math.max(0, Math.floor(sec || 0));
  const r = t % 60;
  return `${Math.floor(t / 60)}:${r < 10 ? '0' : ''}${r}`;
}

/** A small lit lime shield crest (flat top, round sides, pointed foot), r tall each way, as in the HUD. */
function drawCrest(ctx, x, y, r, inner = r >= 18) {
  const path = (rr) => {
    const w = rr * 0.78;
    const top = y - rr * 0.85;
    ctx.beginPath();
    ctx.moveTo(x - w, top);
    ctx.lineTo(x + w, top);
    ctx.lineTo(x + w, y);
    ctx.quadraticCurveTo(x + w, y + rr * 0.6, x, y + rr);
    ctx.quadraticCurveTo(x - w, y + rr * 0.6, x - w, y);
    ctx.closePath();
  };
  ctx.save();
  ctx.lineJoin = 'round';
  path(r);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = COLORS.player;
  ctx.shadowColor = COLORS.player;
  ctx.shadowBlur = 10;
  ctx.fill();
  if (inner) {
    // A big crest gets an inset dark rim, so it reads as a shield badge rather than a blob.
    ctx.shadowBlur = 0;
    path(r * 0.6);
    ctx.strokeStyle = COLORS.ink;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = Math.max(2, r * 0.13);
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/**
 * Draw a row of runs centred on cx, using the same height/opts for all.
 * run.gap is extra space (px) before the run; run.dot draws a dot and run.chev a small chevron
 * in place of the text; run.alpha overrides the alpha for that run.
 */
function drawRuns(ctx, runs, cx, y, h, opts = {}) {
  const widths = runs.map((r) => (r.times || r.eq ? h * TIMES_K : measureNeonText(r.text, h, opts)));
  const total = widths.reduce((a, b, i) => a + b + (runs[i].gap || 0), 0);
  let x = cx - total / 2;
  const spans = [];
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
      // Big enough to survive a thumbnail (a 0.09h dot vanished at 382px wide).
      ctx.arc(mx, my, h * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (r.times) {
      // The font's lower-case x is under half the cap height: draw the multiplier sign big instead.
      const k = h * TIMES_K * 0.4;
      const ty = y + h * 0.54;
      drawNeonPath(
        ctx,
        [[[mx - k, ty - k], [mx + k, ty + k]], [[mx + k, ty - k], [mx - k, ty + k]]],
        r.color,
        h * (opts.weight ?? 0.11),
        opts.glow ?? 0.8,
      );
    } else if (r.eq) {
      // The neon font has no '=': two short tubes.
      const k = h * TIMES_K * 0.4;
      const ty = y + h * 0.54;
      drawNeonPath(ctx, [[[mx - k, ty - h * 0.17], [mx + k, ty - h * 0.17]], [[mx - k, ty + h * 0.17], [mx + k, ty + h * 0.17]]], r.color, h * (opts.weight ?? 0.11), opts.glow ?? 0.8);
    } else if (r.paren) {
      // The neon font has no brackets: a short bent tube, opening towards the text it encloses.
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const a = -0.9 + (1.8 * k) / 8;
        pts.push([mx + r.paren * h * 0.22 * (Math.cos(a) - 0.6), my + h * 0.6 * Math.sin(a)]);
      }
      drawNeonPath(ctx, [pts], r.color, h * 0.09, opts.glow ?? 0.8);
    } else if (r.chev) {
      // Big enough to read as a step at 768px wide (a 0.2h chevron shrank to a speck).
      const k = h * 0.32;
      drawNeonPath(ctx, [[[mx - k * 0.55, my - k], [mx + k * 0.55, my], [mx - k * 0.55, my + k]]], r.color, h * 0.12, 0.8);
    } else {
      const o = { ...opts, align: 'left' };
      if (r.alpha != null) o.alpha = r.alpha;
      drawNeonText(ctx, r.text, x, y, h, r.color, o);
    }
    spans.push([x, x + widths[i]]);
    x += widths[i];
  });
  return spans;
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
  drawSpark(ctx, sx, sy, 18, trail);
  // Name the diamond so "it hunts you" reads at a glance.
  drawNeonText(ctx, 'YOU', sx + 44, sy - 18, 36, COLORS.player, { align: 'left', tracking: 0.2, glow: 0.9 });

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
 * Beat 2's picture: the cash-in. A cyan blast ring around one big cyan total (+57); the walls'
 * pieces fly out of it as point chips, all at OVERFLOW ×3 (4, 9 and 6 walls: +12 +27 +18 = 57). Three walls
 * is below CASH.pileFrom's pile bonus, so the sum is exactly what rules.js cashIn() pays.
 */
function drawCashOut(ctx, cx, cy) {
  ctx.save();
  ctx.strokeStyle = COLORS.cash;
  ctx.shadowColor = COLORS.cash;
  ctx.shadowBlur = 14;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 5;
  ctx.setLineDash([10, 16]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const chips = [
    [-132, -60, '+12', 2],
    [128, -62, '+27', 2],
    // The lower chip sits higher than the upper two, so its shards stay clear of the caption below.
    [136, 42, '+18', 2],
  ];
  const ch = 30;
  for (const [dx, dy, text, heat] of chips) {
    // The flying shards are wall pieces (wall heat); the numbers they pay are points (ice white).
    const color = COLORS.phaseHeat[heat];
    const d = Math.hypot(dx, dy);
    const ux = dx / d;
    const uy = dy / d;
    // Motion streak from the ring out towards the chip, and two broken tube shards beside it.
    const streak = [[cx + ux * 88, cy + uy * 88], [cx + ux * (d - 40), cy + uy * (d - 40)]];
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
    drawNeonText(ctx, text, bx, by - ch / 2, ch, COLORS.points, { align: 'center', tracking: 0.1, weight: 0.14, glow: 0.9 });
  }

  const th = 72;
  drawNeonText(ctx, '+57', cx, cy - th / 2, th, COLORS.cash, { align: 'center', tracking: 0.1, weight: 0.11, glow: 1.4 });
}

/**
 * Points earned in each phase as three bars in that phase's heat, longest = best phase. `scores` is
 * stats.phaseScore ([WARM, HOT, OVERFLOW]); while it is missing only the labels and tracks are shown.
 */
function drawPhaseBars(ctx, scores, y0) {
  const has = Array.isArray(scores);
  const vals = PHASES.map((_, i) => Math.max(0, Math.floor((has && scores[i]) || 0)));
  const max = Math.max(1, ...vals);
  const h = 38;
  const step = 50;
  const labelRight = 540;
  const barX = 570;
  const barMax = 360;
  const barMin = 44; // a scored phase never shrinks to a dot
  PHASES.forEach((p, i) => {
    const y = y0 + i * step;
    const mid = y + h / 2;
    const c = COLORS.phaseHeat[i];
    const lOpts = { tracking: 0.2, glow: 0.8 };
    const label = multRuns(p.name, p.mult, c, h);
    const lw = measureNeonText(p.name, h, lOpts) + h * (MULT_GAP + TIMES_K + 0.2) + measureNeonText(String(p.mult), h, lOpts);
    drawRuns(ctx, label, labelRight - lw / 2, y, h, lOpts);
    if (has) {
      const len = vals[i] > 0 ? Math.max(barMin, (barMax * vals[i]) / max) : 0;
      // Round caps add half the tube width at each end, so inset the path to keep the drawn length true.
      if (len > 0) drawNeonPath(ctx, [[[barX + 9, mid], [barX + len - 9, mid]]], c, 18, 1);
      drawNeonText(ctx, String(vals[i]), barX + len + 22, y, h, c, { tracking: 0.16, glow: 0.9, align: 'left' });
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

/**
 * The player exactly as in play (drawPlayer in drawPlay.js): fading lime trail, dark separation disc,
 * lime halo ring, then a bright lime diamond with a dark outline and a white-hot core.
 */
function drawSpark(ctx, x, y, r, trail) {
  const halo = r * 2;
  const R = r * 1.75;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (trail && trail.length > 1) {
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      ctx.strokeStyle = COLORS.player;
      ctx.globalAlpha = 0.55 * k;
      ctx.lineWidth = 2 + r * 0.9 * k;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1][0], trail[i - 1][1]);
      ctx.lineTo(trail[i][0], trail[i][1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(11,9,18,0.75)';
  ctx.beginPath();
  ctx.arc(x, y, halo, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(184,255,61,0.16)';
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = COLORS.player;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.globalAlpha = 1;
  starPath(ctx, x, y, R * 1.05, 0.35);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.shadowColor = COLORS.player;
  ctx.shadowBlur = 20;
  ctx.fillStyle = COLORS.player;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.35, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.loot;
  ctx.fill();
  ctx.restore();
}

// The same four-point star the player is drawn as in play (drawPlay.js drawPlayer).
function starPath(ctx, x, y, R, a) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = a + (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? R : R * 0.3;
    if (i === 0) ctx.moveTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
    else ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
  }
  ctx.closePath();
}

/** Wall height for value n, as in play (NUMERAL.baseHeight + heightPerValue x n), times k. */
function wallH(n, k) {
  return k * (NUMERAL.baseHeight + NUMERAL.heightPerValue * n);
}

/**
 * The heat a digit is shown in: the first phase whose orbs can carry it. rules.js pickValue() draws
 * from values[0]..values[1] inclusive, so with the current PHASES that is 1-4 WARM, 5-7 HOT, 8-9 OVERFLOW.
 */
function firstHeat(n) {
  const i = PHASES.findIndex((p) => n >= p.values[0] && n <= p.values[1]);
  return i < 0 ? PHASES.length - 1 : i;
}

/**
 * The title's size ladder, standing on the phase line just drawn (`spans` are its runs' [x0, x1]):
 * neon walls 1..9 on one floor line at `base`, each at its true relative height in the heat of the
 * phase it first shows up in, grouped over that phase's name, and the rule as one readable line at
 * `ruleY` over the digits.
 */
function drawWallScale(ctx, spans, base, ruleY) {
  const k = 0.3;
  const wOpts = { tracking: 0, weight: NUMERAL.strokeRatio, glow: 0.6 };
  const air = 30;
  // Ladder runs: 0 = 60 SECONDS, then per phase i: chevron 1 + 4i, name 2 + 4i, ×, multiplier 4 + 4i.
  PHASES.forEach((p, i) => {
    const digits = [];
    for (let n = 1; n <= 9; n++) {
      if (firstHeat(n) !== i) continue;
      const h = wallH(n, k);
      digits.push({ n, h, w: measureNeonText(String(n), h, wOpts) });
    }
    // Each group stays between its own chevrons (the gap to the next group is never tighter than
    // the air inside it), centred over the phase name.
    const lo = spans[1 + 4 * i][1];
    const hi = i + 1 < PHASES.length ? spans[5 + 4 * i][0] : spans[4 + 4 * i][1] + air;
    const sumW = digits.reduce((a, d) => a + d.w, 0);
    const gap = digits.length > 1 ? Math.min(air, (hi - lo - sumW) / (digits.length - 1)) : 0;
    const groupW = sumW + gap * (digits.length - 1);
    let x = Math.max(lo, Math.min(hi - groupW, (spans[2 + 4 * i][0] + spans[4 + 4 * i][1] - groupW) / 2));
    for (const d of digits) {
      drawNeonText(ctx, String(d.n), x, base - d.h, d.h, COLORS.phaseHeat[i], { ...wOpts, align: 'left' });
      x += d.w + gap;
    }
  });
  // The rule, one line over the whole ladder.
  const lh = 24;
  const g = lh * 0.7;
  drawRuns(
    ctx,
    [
      { text: 'BIGGER NUMBER', color: COLORS.loot },
      { text: '', color: COLORS.loot, eq: true, gap: g },
      { text: 'MORE POINTS', color: COLORS.points, gap: g },
      { text: '+', color: COLORS.loot, gap: g },
      { text: 'BIGGER WALL', color: COLORS.phaseHeat[2], gap: g },
    ],
    CX,
    ruleY,
    lh,
    { tracking: 0.2, glow: 0.7 },
  );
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
  drawNeonText(ctx, num, right, 40, h, COLORS.points, { ...opts, align: 'right', glow: 0.6, alpha: 0.85 });
  drawNeonText(ctx, 'BEST', right - wNum - h * 0.7, 40, h, COLORS.dim, { ...opts, align: 'right', glow: 0.6 });
}
