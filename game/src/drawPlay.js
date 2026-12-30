// In-run picture: hunting numeral walls in their phase heat, solid numbered orbs, the cyan 0, the
// lime spark (you) and the HUD (score, clock, phase bar, shields). Backdrop is a ledger floor.
// Renderers only read the run state; animation follows state.time and object ages, so a paused or
// staged frame is deterministic. Colour meanings: lime = you, ice white = numbered orbs, cyan = the cash-in 0,
// amber / orange / red-pink = numeral walls born in WARM / HOT / OVERFLOW.

import { ARENA, CASH, COLORS, ORB, PHASES, PLAYER, RUN_SECONDS, NUMERAL, SHIELDS } from './config.js';
import { drawNeonText, drawGlyphAt, glyphStrokes, glyphWidth, measureNeonText } from './neonFont.js';

// ---------------------------------------------------------------------------------------------
// Playfield

/** Everything inside the arena: walls, orbs, effects, then the player on top. */
export function drawPlayfield(ctx, state, now) {
  if (!state) return;
  const t = animTime(state, now);
  drawNumeralWalls(ctx, state, t);
  drawOrbs(ctx, state, t);
  drawEffects(ctx, state, false);
  drawPlayer(ctx, state, t);
  // Score popups (+N, CASH IN +90) go over the player so they are never hidden under it.
  drawEffects(ctx, state, true);
}

// ---------------------------------------------------------------------------------------------
// HUD (band y 0..92)

/** Score + combo (left), clock + difficulty + phase bar (centre), shields (right). */
export function drawHud(ctx, state, now) {
  if (!state) return;
  const phase = phaseIndex(state.phase);

  // Left: score in ice white (points colour, never a wall heat) under a small SCORE label.
  drawNeonText(ctx, 'SCORE', 38, HUD_TOP, HUD_LABEL, HUD_LABEL_COLOR, HUD_LABEL_OPTS);
  const scoreW = drawNeonText(ctx, String(state.score | 0), 36, HUD_TOP + HUD_LABEL + 4, 44, COLORS.points, {
    weight: 0.18,
    tracking: 0.14,
    glow: 0.7,
  });
  // Combo sits right after the score (the clock and phase word fill the middle, shields the right).
  if (state.combo > 1) {
    const label = `COMBO ${state.combo}`;
    const size = 30;
    const cx = Math.min(36 + scoreW + 24, 420 - measureNeonText(label, size, { tracking: 0.16 }));
    drawNeonText(ctx, label, cx, HUD_TOP + 34, size, COLORS.loot, { weight: 0.16, tracking: 0.16, glow: 0.8 });
  }

  // Centre: time left.
  const left = Math.max(0, state.timeLeft != null ? state.timeLeft : RUN_SECONDS - (state.time || 0));
  const urgent = left < 10 && !state.over;
  let tAlpha = 1;
  if (urgent) tAlpha = 0.6 + 0.4 * (0.5 + 0.5 * Math.cos(left * TAU));
  drawNeonText(ctx, formatTime(left), 520, HUD_TOP, 50, urgent ? COLORS.hurt : COLORS.loot, {
    align: 'center',
    alpha: tAlpha,
    weight: 0.17,
    tracking: 0.16,
  });

  // The difficulty, said in one big word beside the clock, in that phase's heat colour.
  const ph = PHASES[phase] || PHASES[0];
  drawNeonText(ctx, `${ph.name} x${ph.mult}`, 606, HUD_TOP + 2, 46, heatColor(phase), {
    align: 'left',
    weight: 0.18,
    tracking: 0.12,
    glow: 1,
  });

  drawPhaseBar(ctx, state, phase);

  // Right: SHIELDS label over lime shield crests; a lost one is a cracked, dim hurt-red outline.
  const right = 1242;
  drawNeonText(ctx, 'SHIELDS', right, HUD_TOP, HUD_LABEL, HUD_LABEL_COLOR, { ...HUD_LABEL_OPTS, align: 'right' });
  const pipR = 23;
  const pipGap = 54;
  const total = Math.max(1, SHIELDS | 0 || 3);
  const shields = state.shields | 0;
  for (let i = 0; i < total; i++) {
    const px = right - pipR * 0.8 - (total - 1 - i) * pipGap;
    drawPip(ctx, px, HUD_TOP + HUD_LABEL + 4 + pipR * 0.85, pipR, i < shields);
  }
}

// HUD labels: 28 px so they still read (~8 px) on a 382 px wide thumbnail; HUD_TOP keeps the band
// off the canvas top edge.
const HUD_TOP = 10;
const HUD_LABEL = 28;
const HUD_LABEL_COLOR = '#D2CAE6';
const HUD_LABEL_OPTS = { weight: 0.19, tracking: 0.14, glow: 0.3 };

/** Three segments, one per phase, each in its own heat colour; the live one is lit and filling. */
function drawPhaseBar(ctx, state, phase) {
  const barX = 400;
  const barW = 480;
  const barY = 66;
  const barH = 16;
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
    // Spent segments stay full so the bar reads as "how far through the run".
    ctx.fillStyle = color;
    ctx.globalAlpha = lit ? 0.4 : i < phase ? 0.8 : 0.3;
    ctx.fillRect(x0, barY, x1 - x0, barH);
    if (lit) {
      ctx.globalAlpha = 1;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      if (fx > x0) ctx.fillRect(x0, barY, Math.min(fx, x1) - x0, barH);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(x0 - 1.5, barY - 1.5, x1 - x0 + 3, barH + 3);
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

/**
 * A solid ice-white disc with its value in dark ink, filling the disc. Walls are hollow glowing
 * tubes; orbs are the only filled light discs, so the two read apart even when shrunk.
 */
function drawLootOrb(ctx, o, t) {
  const grow = clamp01(o.age / 0.2);
  const base = (o.r || ORB.r) * ORB_DRAW_SCALE;
  const r = base * (0.6 + 0.4 * grow) * (1 + 0.03 * Math.sin(t * 5 + (o.id || 0)));
  drawSolidDisc(ctx, o.x, o.y, r, COLORS.loot, 0.22, ORB_HALO);
  drawInkText(ctx, String(o.value), o.x, o.y, r * ORB_INK_H, COLORS.ink, ORB_INK_WEIGHT);
}

/**
 * Orbs are drawn ORB_DRAW_SCALE x their rules radius (ORB.r 30 -> 42, CASH.r 34 -> ~48) so the number
 * reads on a thumbnail. The rules grab an orb at centre distance o.r + PLAYER.r * 2 (66 px for a value
 * orb), so a 42 px disc overlaps the 36 px lime ring by at most ~12 px before it is taken: kept at the
 * low end (1.4) on purpose so "touched but not taken" never shows for more than a frame or two.
 * The digit is ORB_INK_H x the drawn radius tall (~48 px) in a heavy ink stroke.
 */
export const ORB_DRAW_SCALE = 1.4;
const ORB_INK_H = 1.15;
const ORB_INK_WEIGHT = 0.25;

/** Plain solid strokes of the neon glyphs (no halo), centred on (cx, cy): dark print on a light disc. */
export function drawInkText(ctx, text, cx, cy, h, color, weight) {
  const chars = [...text];
  const tracking = 0.08;
  let w = 0;
  for (const ch of chars) w += glyphWidth(ch);
  w = (w + tracking * Math.max(0, chars.length - 1)) * h;
  let x = cx - w / 2;
  const y = cy - h / 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = h * weight;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const ch of chars) {
    for (const pl of glyphStrokes(ch)) {
      for (let k = 0; k < pl.length; k++) {
        const px = x + pl[k][0] * h;
        const py = y + pl[k][1] * h;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    }
    x += (glyphWidth(ch) + tracking) * h;
  }
  ctx.stroke();
  ctx.restore();
}

/** Filled disc with a soft outer glow and a thin dark rim so it stands off whatever is behind. */
export function drawSolidDisc(ctx, x, y, r, color, bloom, halo = 0) {
  ctx.save();
  if (bloom > 0) {
    const g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.7);
    g.addColorStop(0, withRgbaAlpha(color, bloom));
    g.addColorStop(1, withRgbaAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.7, 0, TAU);
    ctx.fill();
  }
  // Solid ink halo (in play): cuts the disc out of any neon tube it sits on.
  if (halo > 0) {
    ctx.fillStyle = COLORS.ink;
    ctx.beginPath();
    ctx.arc(x, y, r + halo, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = COLORS.ink;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

/** The cash-in 0: a solid cyan disc with a dark 0, slow breathing pulse, rotating tick marks. */
function drawCashOrb(ctx, o, t) {
  const c = COLORS.cash;
  const grow = clamp01(o.age / 0.3);
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + (o.id || 0));
  const r = (o.r || CASH.r) * ORB_DRAW_SCALE * (0.6 + 0.4 * grow) * (1 + 0.04 * pulse);
  ctx.save();
  // Soft cyan bloom behind it so it pops from across the room.
  const g = ctx.createRadialGradient(o.x, o.y, r * 0.3, o.x, o.y, r * 2.1);
  g.addColorStop(0, withRgbaAlpha(c, 0.22 + 0.12 * pulse));
  g.addColorStop(1, withRgbaAlpha(c, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(o.x, o.y, r * 2.1, 0, TAU);
  ctx.fill();
  ctx.restore();
  drawSolidDisc(ctx, o.x, o.y, r, c, 0, ORB_HALO);
  ctx.save();
  // Rotating tick marks just outside the disc.
  ctx.strokeStyle = c;
  ctx.shadowColor = c;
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
    ctx.lineTo(o.x + ca * (r + CASH_TICK_OUT), o.y + sa * (r + CASH_TICK_OUT));
  }
  ctx.stroke();
  ctx.restore();
  drawInkText(ctx, '0', o.x, o.y, r * ORB_INK_H, COLORS.ink, ORB_INK_WEIGHT);
}

/** How far (px) past the cash disc its tick marks reach. */
export const CASH_TICK_OUT = 15;

// ---------------------------------------------------------------------------------------------
// Effects

/** popups === false: bursts / shards / rings (under the player); true: text popups only (over it). */
function drawEffects(ctx, state, popups) {
  const list = state.effects || [];
  for (const e of list) {
    if ((e.kind === 'popup') !== popups) continue;
    const k = clamp01(e.age / (e.life || 1));
    const a = 1 - k;
    const color = e.color || COLORS.points;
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
  const c = e.color || COLORS.cash;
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
  ctx.strokeStyle = COLORS.loot;
  ctx.lineWidth = 2 + 4 * a;
  ctx.beginPath();
  ctx.arc(e.x, e.y, R, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Player

/**
 * You: a four-point lime star spark inside a bright lime ring (the pickup reach), wrapped in a wide
 * lime bloom and dragging a glowing comet trail, so it reads as the hero even shrunk to a thumbnail.
 * The shield pips are lime shield crests, a different silhouette, so the spark never looks like UI.
 */
function drawPlayer(ctx, state, t) {
  const p = state.player;
  if (!p) return;
  const r = p.r || PLAYER.r;
  // Halo radius = PLAYER.r * 2: rules take an orb when centres are closer than ORB.r + PLAYER.r * 2,
  // so the orb is taken the moment it touches this ring. The rules keep the centre PLAYER.edge
  // (ring + 4 px) inside the arena, so the spark is drawn exactly where it is.
  const halo = r * 2;
  const x = p.x;
  const y = p.y;
  const R = r * 1.9; // star tip radius, poking just past the ring
  const spin = t * 1.6;
  if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 1) {
    // Blink: still show a faint outline so you never lose yourself.
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = COLORS.player;
    ctx.lineWidth = 3;
    starPath(ctx, x, y, R, spin);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, halo, 0, TAU);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Wide soft bloom: the brightest, biggest light blob on the floor is you.
  const bloom = ctx.createRadialGradient(x, y, halo * 0.8, x, y, halo * 2.5);
  bloom.addColorStop(0, withRgbaAlpha(COLORS.player, 0.5));
  bloom.addColorStop(0.45, withRgbaAlpha(COLORS.player, 0.16));
  bloom.addColorStop(1, withRgbaAlpha(COLORS.player, 0));
  ctx.fillStyle = bloom;
  ctx.beginPath();
  ctx.arc(x, y, halo * 2.5, 0, TAU);
  ctx.fill();
  // Comet trail: a tapering lime ribbon, glowing, widest at the spark.
  const trail = p.trail || [];
  if (trail.length > 1) {
    ctx.shadowColor = COLORS.player;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = COLORS.player;
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      ctx.globalAlpha = 0.85 * k;
      ctx.lineWidth = 3 + r * 1.8 * k;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
  // Dark separation disc so the spark stands off the walls behind it.
  ctx.fillStyle = withRgbaAlpha(COLORS.ink, 0.8);
  ctx.beginPath();
  ctx.arc(x, y, halo, 0, TAU);
  ctx.fill();
  ctx.fillStyle = withRgbaAlpha(COLORS.player, 0.2);
  ctx.fill();
  // Halo ring (the pickup reach): dark outline under a fat, bright lime tube.
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 11;
  ctx.stroke();
  ctx.strokeStyle = COLORS.player;
  ctx.shadowColor = COLORS.player;
  ctx.shadowBlur = 18;
  ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 6);
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  // The spark: a four-point lime star with a thick dark outline and a white-hot core.
  starPath(ctx, x, y, R, spin);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.shadowColor = COLORS.player;
  ctx.shadowBlur = 22;
  ctx.fillStyle = COLORS.player;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.42, 0, TAU);
  ctx.fillStyle = COLORS.loot;
  ctx.fill();
  ctx.restore();
}

/** A four-point star (tips at radius R, waist at 0.3 R), turned by angle a. */
function starPath(ctx, x, y, R, a) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = a + (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? R : R * 0.3;
    const px = x + Math.cos(ang) * rr;
    const py = y + Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// ---------------------------------------------------------------------------------------------
// Backdrop

/**
 * opts.frame === false: skip the arena border. opts.frameTop (number): the border's top edge starts
 * at that y instead of ARENA.top. Omitted: the usual frame.
 */
export function drawBackdrop(ctx, state, now, opts = {}) {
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
  if (opts.frame !== false) {
    const top = Number.isFinite(opts.frameTop) ? opts.frameTop : ARENA.top;
    ctx.strokeRect(ARENA.left + 0.5, top + 0.5, ARENA_W - 1, ARENA.bottom - top - 1);
  }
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
  ctx.lineJoin = 'round';
  shieldPath(ctx, x, y, r);
  if (lit) {
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = COLORS.player;
    ctx.shadowColor = COLORS.player;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    // Lost: a faint red wash, a dim hurt-red outline and a zigzag crack down the middle.
    ctx.fillStyle = withRgbaAlpha(HURT, 0.14);
    ctx.fill();
    ctx.strokeStyle = HURT;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + r * 0.12, y - r * 0.85);
    ctx.lineTo(x - r * 0.22, y - r * 0.3);
    ctx.lineTo(x + r * 0.2, y + r * 0.1);
    ctx.lineTo(x - r * 0.1, y + r * 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

/** A heater-shield crest centred on (x, y), r tall each way: flat top, round sides, pointed foot. */
function shieldPath(ctx, x, y, r) {
  const w = r * 0.78;
  const top = y - r * 0.85;
  ctx.beginPath();
  ctx.moveTo(x - w, top);
  ctx.lineTo(x + w, top);
  ctx.lineTo(x + w, y);
  ctx.quadraticCurveTo(x + w, y + r * 0.6, x, y + r);
  ctx.quadraticCurveTo(x - w, y + r * 0.6, x - w, y);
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
const ORB_HALO = 4; // px of solid ink around every orb
const HURT = COLORS.hurt || '#FF2E55';
