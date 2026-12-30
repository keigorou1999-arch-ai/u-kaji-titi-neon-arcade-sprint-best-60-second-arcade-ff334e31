// In-run picture: hunting numeral walls in their phase heat, solid numbered orbs, the cyan 0, the
// lime spark (you) and the HUD (score, clock, phase bar, shields). Backdrop is a ledger floor.
// Renderers only read the run state; animation follows state.time and object ages, so a paused or
// staged frame is deterministic. Colour meanings: lime = you, ice white = numbered orbs, cyan = the cash-in 0,
// yellow / orange / red-pink = numeral walls born in WARM / HOT / OVERFLOW.

import { ARENA, CASH, COLORS, ORB, PHASES, PLAYER, RUN_SECONDS, NUMERAL, SHIELDS } from './config.js';
import { drawNeonText, drawGlyphAt, glyphStrokes, glyphWidth, measureNeonText } from './neonFont.js';

// ---------------------------------------------------------------------------------------------
// Playfield

/** Everything inside the arena: walls, orbs, effects, then the player on top. */
export function drawPlayfield(ctx, state, now, ending = null) {
  if (!state) return;
  const t = animTime(state, now);
  drawNumeralWalls(ctx, state, t);
  drawOrbs(ctx, state, t);
  drawEffects(ctx, state, false);
  drawPlayer(ctx, state, t);
  // The closing beat: the verdict card goes over the frozen room but under the +N / BUZZER popups.
  if (ending != null) drawEndingCard(ctx, state, ending);
  // Score popups (+N, CASH IN +90) go over the player so they are never hidden under it.
  drawEffects(ctx, state, true);
}

/**
 * The second between the end of a run and the result screen (k = 0..1 through it): the arena dims a
 * little and TIME UP (lime) or CRUSHED (hurt red) lands big in the middle, settling from 1.3x to 1x,
 * in the same colours the result screen uses for its verdict.
 */
function drawEndingCard(ctx, state, k) {
  const crushed = state.endReason === 'crushed';
  const text = crushed ? 'CRUSHED' : 'TIME UP';
  const color = crushed ? COLORS.hurt : COLORS.player;
  const inK = clamp01(k / 0.22);
  const ease = 1 - (1 - inK) * (1 - inK) * (1 - inK);
  const cy = ARENA.top + ARENA_H * 0.42;
  ctx.save();
  ctx.fillStyle = withRgbaAlpha(COLORS.ink, 0.42 * ease);
  ctx.fillRect(ARENA.left, ARENA.top, ARENA_W, ARENA_H);
  // A dark band behind the word so it reads over whatever walls or shards sit under it.
  ctx.fillStyle = withRgbaAlpha(COLORS.ink, 0.6 * ease);
  ctx.fillRect(ARENA.left, cy - ENDING_H * 0.85, ARENA_W, ENDING_H * 1.7);
  ctx.restore();
  const opts = { align: 'center', tracking: 0.2, glow: 1.3, alpha: ease };
  const fit = Math.min(1, (ARENA_W - 80) / measureNeonText(text, ENDING_H, opts));
  const size = ENDING_H * fit * (1.3 - 0.3 * ease);
  drawNeonText(ctx, text, (ARENA.left + ARENA.right) / 2, cy - size / 2, size, color, opts);
}
const ENDING_H = 150;

// ---------------------------------------------------------------------------------------------
// HUD (band y 0..92)

/** Score + combo (left), clock + difficulty + phase bar (centre), shields (right). */
export function drawHud(ctx, state, now) {
  if (!state) return;
  const phase = phaseIndex(state.phase);
  const heat = heatColor(phase);

  // Centre: the big white clock (the loudest thing in the band), and to its right a column with the
  // smaller phase word on top and the thick phase bar under it, both the same width.
  const left = Math.max(0, state.timeLeft != null ? state.timeLeft : RUN_SECONDS - (state.time || 0));
  const urgent = left < 10 && !state.over;
  let tAlpha = 1;
  if (urgent) tAlpha = 0.6 + 0.4 * (0.5 + 0.5 * Math.cos(left * TAU));
  const ph = PHASES[phase] || PHASES[0];
  const clockText = formatTime(left);
  const phaseText = `${ph.name} x${ph.mult}`;
  const clockOpts = { weight: 0.21, tracking: 0.12, glow: 1.1, alpha: tAlpha };
  const phaseOpts = { weight: 0.18, tracking: 0.1, glow: 0.8 };
  const clockW = measureNeonText(clockText, CLOCK_H, clockOpts);
  // Group width uses the widest phase word so the clock and bar do not jump between phases.
  const nameW = Math.max(...PHASES.map((p) => measureNeonText(`${p.name} x${p.mult}`, PHASE_H, phaseOpts)));
  const groupW = clockW + CENTRE_GAP + nameW;
  const gx = HUD_CENTRE - groupW / 2;


  // Left: the score number itself is the biggest thing in the band (ice white, never a wall heat);
  // a small SCORE label and the combo stack to its right, shrinking only if a long score would push
  // them into the clock group.
  const scoreText = String(state.score | 0);
  const scoreW = drawNeonText(ctx, scoreText, HUD_LEFT, HUD_TOP, SCORE_H, COLORS.points, {
    weight: 0.2,
    tracking: 0.12,
    glow: 0.8,
  });
  const sideX = HUD_LEFT + scoreW + SCORE_SIDE_GAP;
  const room = gx - 16 - sideX;
  drawNeonText(ctx, 'SCORE', sideX, HUD_TOP, HUD_LABEL, HUD_LABEL_COLOR, HUD_LABEL_OPTS);
  if (state.combo > 1) {
    const comboText = `COMBO ${state.combo}`;
    const comboOpts = { weight: 0.19, tracking: 0.12, glow: 0.8 };
    const fullW = measureNeonText(comboText, COMBO_H, comboOpts);
    const ch = fullW > room ? Math.max(20, COMBO_H * (room / fullW)) : COMBO_H;
    drawNeonText(ctx, comboText, sideX, HUD_TOP + SCORE_H - ch, ch, COLORS.loot, comboOpts);
  }

  const colX = gx + clockW + CENTRE_GAP;
  drawNeonText(ctx, clockText, gx, CLOCK_Y, CLOCK_H, urgent ? COLORS.hurt : COLORS.points, clockOpts);
  drawNeonText(ctx, phaseText, colX + (nameW - measureNeonText(phaseText, PHASE_H, phaseOpts)) / 2, PHASE_Y, PHASE_H, heat, phaseOpts);
  drawPhaseBar(ctx, state, phase, colX, nameW);

  // Right: shield crests (lime = still yours, grey cracked = lost). No label: three crests that
  // break one by one read as lives on their own.
  const total = Math.max(1, SHIELDS | 0 || 3);
  const shields = state.shields | 0;
  for (let i = 0; i < total; i++) {
    const px = HUD_RIGHT - PIP_R * 0.8 - (total - 1 - i) * PIP_GAP;
    drawPip(ctx, px, PIP_Y, PIP_R, i < shields);
  }
}

// HUD layout (band y 0..ARENA.top). Sizes are picked so that on a 382 px wide thumbnail (x0.3) the
// score reads ~20 px, clock ~22 px (the loudest), phase word ~10 px, SCORE / combo ~9 px and the
// phase bar ~8 px thick. Everything stays above y ~82 (arena frame at ARENA.top 92).
const HUD_TOP = 10;
const HUD_LEFT = 34;
const HUD_RIGHT = 1244;
const HUD_CENTRE = 640;
const SCORE_H = 68;
const SCORE_SIDE_GAP = 26;
const COMBO_H = 30;
const CLOCK_H = 72;
const CLOCK_Y = 7;
const PHASE_H = 34;
const PHASE_Y = 8;
const CENTRE_GAP = 26;
const HUD_LABEL = 30;
const HUD_LABEL_COLOR = '#D2CAE6';
const HUD_LABEL_OPTS = { weight: 0.2, tracking: 0.14, glow: 0.3 };
const PIP_R = 32;
const PIP_GAP = 70;
const PIP_Y = HUD_TOP + PIP_R * 0.9;
const BAR_Y = 53;
const BAR_H = 26;

/**
 * Run-progress bar under the clock: three segments (WARM / HOT / OVERFLOW) in their heat colours.
 * Spent phases are solid, the live one fills to "now" in full heat with a bright outline, future
 * ones are a faint preview; a white tick marks the exact moment of the run.
 */
function drawPhaseBar(ctx, state, phase, barX, barW) {
  const barY = BAR_Y;
  const barH = BAR_H;
  const seg = barW / PHASES.length;
  const frac = clamp01((state.time || 0) / RUN_SECONDS);
  const fx = barX + frac * barW;
  ctx.save();
  // Dark tray so the whole bar reads as one object even where segments are faint.
  ctx.fillStyle = COLORS.inkLift;
  ctx.fillRect(barX - 3, barY - 3, barW + 6, barH + 6);
  for (let i = 0; i < PHASES.length; i++) {
    const x0 = barX + i * seg + (i ? 3 : 0);
    const x1 = barX + (i + 1) * seg - (i < PHASES.length - 1 ? 3 : 0);
    const color = heatColor(i);
    const lit = i === phase;
    ctx.fillStyle = color;
    ctx.globalAlpha = i < phase ? 0.85 : lit ? 0.34 : 0.2;
    ctx.fillRect(x0, barY, x1 - x0, barH);
    if (lit) {
      ctx.globalAlpha = 1;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      if (fx > x0) ctx.fillRect(x0, barY, Math.min(fx, x1) - x0, barH);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(x0 - 1.5, barY - 1.5, x1 - x0 + 3, barH + 3);
    }
  }
  // "Now" tick.
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.points;
  ctx.shadowColor = COLORS.points;
  ctx.shadowBlur = 8;
  ctx.fillRect(Math.round(fx) - 2, barY - 4, 4, barH + 8);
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
  drawSolidDisc(ctx, o.x, o.y, r, COLORS.loot, ORB_BLOOM, ORB_HALO);
  // A thin glowing white ring just outside the ink halo: a coin / token silhouette that the hollow
  // wall numerals never have, so the pickups read as "things to take" even shrunk.
  ctx.save();
  ctx.strokeStyle = COLORS.loot;
  ctx.shadowColor = COLORS.loot;
  ctx.shadowBlur = 16;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = ORB_RING_W;
  ctx.beginPath();
  ctx.arc(o.x, o.y, r + ORB_HALO + ORB_RING_GAP, 0, TAU);
  ctx.stroke();
  ctx.restore();
  drawInkText(ctx, String(o.value), o.x, o.y, r * ORB_INK_H, COLORS.ink, ORB_INK_WEIGHT);
}
const ORB_BLOOM = 0.38;
const ORB_RING_GAP = 3;
const ORB_RING_W = 4;

/**
 * Orbs are drawn ORB_DRAW_SCALE x their rules radius (ORB.r 30 -> 54) so the number reads on a 382 px
 * thumbnail (~33 px disc, ~19 px digit). The cash 0 is scaled back by CASH_DRAW_TRIM so it stays at its
 * old ~48 px (it was already the loudest orb); autopilot.js reads ORB_DRAW_SCALE for both kinds, so its
 * clearance for the cash orb is a little generous, never short. The rules grab an orb at centre
 * distance o.r + PLAYER.r * 2 (66 px for a value orb), so the drawn disc overlaps the 36 px lime ring
 * by up to ~24 px before it is taken (a pickup happens within a frame or two of touching).
 * The digit is ORB_INK_H x the drawn radius tall (~62 px) in a heavy ink stroke.
 */
export const ORB_DRAW_SCALE = 1.8;
const CASH_DRAW_TRIM = 1.4 / 1.8;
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
  const r = (o.r || CASH.r) * ORB_DRAW_SCALE * CASH_DRAW_TRIM * (0.6 + 0.4 * grow) * (1 + 0.04 * pulse);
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
    // hold: the effect stays at full strength for that many seconds, then fades over the rest of its life
    const hold = e.hold > 0 ? Math.min(e.hold, (e.life || 1) * 0.9) : 0;
    const k = clamp01((e.age - hold) / ((e.life || 1) - hold));
    const a = 1 - k;
    const color = e.color || COLORS.points;
    if (e.kind === 'burst') {
      drawBurst(ctx, e, k);
    } else if (e.kind === 'shard' && e.lite) {
      // Cash-in / buzzer shards: no shadowBlur (a full room breaks at once), the glow is faked by a
      // wide faint stroke under a thin bright one.
      const sp = Math.hypot(e.vx || 0, e.vy || 0) || 1;
      const len = 12 + 10 * a;
      const x2 = e.x - ((e.vx || 0) / sp) * len;
      const y2 = e.y - ((e.vy || 0) / sp) * len;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = color;
      ctx.globalAlpha = a * 0.3;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.globalAlpha = a;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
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
      const top = e.y - size / 2 - rise;
      const textOpts = { align: 'center', alpha: a, weight: 0.13 };
      if (e.plate) {
        // A dark plate under the line (BUZZER +N), so the wall +N popups under it never cross it.
        const w = measureNeonText(e.text || '', size, textOpts) + 56;
        ctx.save();
        ctx.globalAlpha = 0.95 * a;
        ctx.fillStyle = COLORS.ink;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(e.x - w / 2, top - 16, w, size + 32, 14);
        ctx.fill();
        ctx.globalAlpha = 0.35 * a;
        ctx.stroke();
        ctx.restore();
      }
      drawNeonText(ctx, e.text || '', e.x, top, size, color, textOpts);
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
    // Lost: a grey (dim) outline broken by a zigzag crack; no red, so it never reads as a hazard.
    ctx.fillStyle = withRgbaAlpha(LOST, 0.12);
    ctx.fill();
    ctx.strokeStyle = LOST;
    ctx.lineWidth = 4;
    ctx.stroke();
    const crack = () => {
      ctx.beginPath();
      ctx.moveTo(x + r * 0.12, y - r * 0.95);
      ctx.lineTo(x - r * 0.22, y - r * 0.3);
      ctx.lineTo(x + r * 0.2, y + r * 0.1);
      ctx.lineTo(x - r * 0.1, y + r * 1.05);
    };
    ctx.lineCap = 'round';
    // Split the crest: an ink gap through the outline, then a thin grey crack line inside it.
    crack();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 8;
    ctx.stroke();
    crack();
    ctx.strokeStyle = LOST;
    ctx.lineWidth = 2.5;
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

/** Heat colour of a phase: WARM yellow, HOT orange, OVERFLOW red-pink (falls back to orange). */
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
const LOST = '#8C8499'; // a touch lighter than COLORS.dim so the lost crest still shows on ink
