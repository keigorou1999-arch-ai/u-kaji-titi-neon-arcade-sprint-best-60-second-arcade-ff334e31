// Rules of one 60 s run: a grabbed orb pays value x phase and is reborn as a giant numeral wall that
// steers toward you; touch one = lose a shield; the 0 cashes all walls in. TIME UP or CRUSHED ends it,
// and at TIME UP the buzzer pays (value x multiplier, no pile bonus) for the walls still standing.
// Pure simulation: no drawing, no Math.random, no clock.

import { ARENA, RUN_SECONDS, COLORS, PHASES, PLAYER, ORB, CASH, NUMERAL, SHIELDS } from './config.js';
import { GLYPH_ASPECT, glyphStrokes, measureNeonText } from './neonFont.js';

export const EVENT_GRAB = 1; // grab n: +n x mult, n hunts you as an 80+22n px wall; 3 shields
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_PHASE = 8;
export const EVENT_EXPIRE = 16;
/** The cyan 0 was grabbed: every wall on the field was cashed in. */
export const EVENT_CASH = 32;
/** TIME UP with walls still up: the buzzer shattered them and paid value x multiplier (no pile bonus). */
export const EVENT_BUZZER = 64;

/** After TIME UP / CRUSHED the frozen room stays on screen this long (s) before the result screen. */
export const ENDING_SECONDS = 1.0;
/** The result screen ignores Space / Enter / click for this long (s), so a late tap cannot skip it. */
export const RESULT_INPUT_LOCK = 0.6;

const ORB_MARGIN = 16; // extra gap between an orb and the arena wall
const ORB_PLAYER_MIN = 120; // orbs never spawn this close to the player
const ORB_STROKE_GAP = 14; // gap between a fresh orb and any numeral tube
const MOVING_SPEED = 60; // above this (px/s) the player has a heading, so a new wall is placed behind it
const BANNER_SIZE = 52; // the CASH IN +N banner's letter height (px)
const BANNER_RISE = 30; // px/s the banner floats up
const BANNER_LIFE = 1.3;
const BANNER_GAP = 70; // banner baseline sits this far above (or below) the player
// A cash-in or buzzer wall still draws CASH_SHARD_DRAWS shard slots from the run's random (so seeded
// runs replay exactly as before) but keeps only CASH_SHARDS of them: a full room was ~180 shards in one frame.
const CASH_SHARD_DRAWS = 18;
const CASH_SHARDS = 8;
const BUZZER_BANNER_LIFE = 1.6; // outlives the ENDING_SECONDS pause, so it is still bright at the cut
const BUZZER_BANNER_Y = 0.66; // centre of the BUZZER +N line, as a fraction down the arena (below TIME UP)

// ---------------------------------------------------------------- geometry

const unitSegmentCache = new Map();

/** Unit-space segments [x1,y1,x2,y2] of a numeral glyph (height 1, y down). */
function unitSegments(value) {
  const key = String(value);
  let segs = unitSegmentCache.get(key);
  if (segs) return segs;
  segs = [];
  let strokes = [];
  try {
    strokes = glyphStrokes(key) || [];
  } catch (e) {
    strokes = [];
  }
  for (const line of strokes) {
    if (!line || line.length === 0) continue;
    if (line.length === 1) {
      const [x, y] = line[0];
      segs.push([x, y, x, y]);
      continue;
    }
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1];
      const b = line[i];
      segs.push([a[0], a[1], b[0], b[1]]);
    }
  }
  unitSegmentCache.set(key, segs);
  return segs;
}

/** Canvas-space segments [[x1,y1,x2,y2],...] of a numeral, scaled by its height at its top-left x,y. */
export function numeralSegments(numeral) {
  return segmentsAt(numeral.value, numeral.height, numeral.x, numeral.y);
}

function segmentsAt(value, height, ox, oy) {
  const unit = unitSegments(value);
  const out = new Array(unit.length);
  for (let i = 0; i < unit.length; i++) {
    const s = unit[i];
    out[i] = [ox + s[0] * height, oy + s[1] * height, ox + s[2] * height, oy + s[3] * height];
  }
  return out;
}

/** Distance from point (px,py) to segment s. */
export function segmentDistance(px, py, s) {
  const dx = s[2] - s[0];
  const dy = s[3] - s[1];
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 1e-9) {
    t = ((px - s[0]) * dx + (py - s[1]) * dy) / len2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = s[0] + dx * t - px;
  const cy = s[1] + dy * t - py;
  return Math.sqrt(cx * cx + cy * cy);
}

function minDistanceToSegments(px, py, segs) {
  let best = Infinity;
  for (let i = 0; i < segs.length; i++) {
    const d = segmentDistance(px, py, segs[i]);
    if (d < best) best = d;
  }
  return best;
}

/** Tube thickness of a numeral in px. */
export function numeralStroke(numeral) {
  return numeral.height * NUMERAL.strokeRatio;
}

export function numeralHeight(value) {
  return NUMERAL.baseHeight + value * NUMERAL.heightPerValue;
}

export function numeralLife(value) {
  return NUMERAL.baseLife + value * NUMERAL.lifePerValue;
}

/** True while a numeral can still hurt (everything except its final harmless moment). */
export function numeralIsHarmful(numeral) {
  return numeral.age >= NUMERAL.bornGrace && numeral.life - numeral.age > NUMERAL.harmlessSeconds;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function phaseIndexAt(time) {
  let idx = 0;
  for (let i = 0; i < PHASES.length; i++) if (time >= PHASES[i].from) idx = i;
  return idx;
}

// ---------------------------------------------------------------- run

function freshState() {
  return {
    time: 0,
    timeLeft: RUN_SECONDS,
    score: 0,
    shields: SHIELDS,
    combo: 0,
    multiplier: PHASES[0].mult,
    phase: 0,
    player: {
      x: (ARENA.left + ARENA.right) / 2,
      y: (ARENA.top + ARENA.bottom) / 2,
      r: PLAYER.r,
      vx: 0,
      vy: 0,
      invuln: 0,
      trail: [],
    },
    orbs: [],
    numerals: [],
    effects: [],
    stats: {
      grabbed: 0, biggest: 0, peakNumerals: 0, hits: 0, pointsFromNines: 0, cashed: 0, cashPoints: 0,
      buzzerWalls: 0, buzzerPoints: 0, phaseScore: PHASES.map(() => 0),
    },
    over: false,
    endReason: null,
    hitFlash: 0,
  };
}

export function createRun(random) {
  let rng = random;
  const state = freshState();
  let nextId = 1;
  let spawnTimer = 0;
  let lastGrabTime = -Infinity;
  let nextCashAt = CASH.firstAt;
  let cashDue = false; // a cash orb is owed by the schedule but had no clear spot or enough walls yet
  let finalCashDone = false; // the CASH.finalAt orb has been owed

  const run = {
    state,
    lastGrabValue: 0,
    /** Start a fresh run. Pass a random object to swap the generator (e.g. a new seed). */
    reset(newRandom) {
      if (newRandom) rng = newRandom;
      const fresh = freshState();
      for (const k of Object.keys(state)) delete state[k];
      Object.assign(state, fresh);
      nextId = 1;
      spawnTimer = ORB.spawnEvery;
      lastGrabTime = -Infinity;
      nextCashAt = CASH.firstAt;
      cashDue = false;
      finalCashDone = false;
      run.lastGrabValue = 0;
      spawnOrb();
      spawnOrb();
      return state;
    },
    step,
    settle,
  };

  // ------------------------------------------------ orbs

  function pickValue() {
    const [lo, hi] = PHASES[state.phase].values;
    let total = 0;
    const weights = [];
    for (let v = lo; v <= hi; v++) {
      const w = 1 / (1 + 0.22 * (v - lo)); // higher values a bit rarer
      weights.push(w);
      total += w;
    }
    let roll = rng.next() * total;
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (roll < 0) return lo + i;
    }
    return hi;
  }

  function orbSpotIsClear(x, y, r) {
    const p = state.player;
    if (Math.hypot(x - p.x, y - p.y) < ORB_PLAYER_MIN) return false;
    for (const o of state.orbs) {
      if (Math.hypot(x - o.x, y - o.y) < o.r + r + 20) return false;
    }
    for (const n of state.numerals) {
      // quick box reject
      const pad = r + ORB_STROKE_GAP + numeralStroke(n);
      if (x < n.x - pad || x > n.x + n.width + pad || y < n.y - pad || y > n.y + n.height + pad) continue;
      const d = minDistanceToSegments(x, y, numeralSegments(n));
      if (d < r + numeralStroke(n) / 2 + ORB_STROKE_GAP) return false;
    }
    return true;
  }

  /** A random spot for an orb of radius r that passes orbSpotIsClear, or null after 40 tries. */
  function findOrbSpot(r) {
    const m = r + ORB_MARGIN;
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = rng.range(ARENA.left + m, ARENA.right - m);
      const y = rng.range(ARENA.top + m, ARENA.bottom - m);
      if (orbSpotIsClear(x, y, r)) return { x, y };
    }
    return null;
  }

  function spawnOrb() {
    const spot = findOrbSpot(ORB.r);
    if (!spot) return false;
    state.orbs.push({ id: nextId++, x: spot.x, y: spot.y, r: ORB.r, value: pickValue(), kind: 'value', age: 0, life: ORB.life });
    return true;
  }

  function cashOrbOnField() {
    return state.orbs.find((o) => o.kind === 'cash') || null;
  }

  /** Value orbs only: the cash orb is a bonus on top of the phase's orb cap. */
  function valueOrbCount() {
    let count = 0;
    for (const o of state.orbs) if (o.kind !== 'cash') count += 1;
    return count;
  }

  function spawnCashOrb() {
    const spot = findOrbSpot(CASH.r);
    if (!spot) return false;
    state.orbs.push({ id: nextId++, x: spot.x, y: spot.y, r: CASH.r, value: 0, kind: 'cash', age: 0, life: CASH.life });
    return true;
  }

  /** Owe a cash orb now; one already on the floor is refreshed to full life instead. */
  function oweCash() {
    const existing = cashOrbOnField();
    if (existing) existing.age = 0;
    else cashDue = true;
  }

  /**
   * Keep the cash-orb schedule: first at CASH.firstAt, then every CASH.every seconds, and a last one
   * at CASH.finalAt for an end-of-run cash-in. Only one at a time; an owed orb waits until
   * CASH.minWalls walls are up (so the room fills before it can be emptied) and a blocked spawn
   * retries on the next step.
   */
  function updateCashSchedule() {
    // Once the last one (finalAt) is owed, the 10-second beat stops: 0:06 really is the last 0.
    if (!finalCashDone && state.time >= nextCashAt) {
      if (!cashOrbOnField()) cashDue = true;
      nextCashAt += CASH.every;
    }
    if (!finalCashDone && state.time >= CASH.finalAt) {
      finalCashDone = true;
      oweCash();
    }
    // The last one only needs finalMinWalls, so the run nearly always ends on a cash-in; none appears
    // in the closing noSpawnLast seconds, where it could not be reached.
    const needWalls = finalCashDone ? CASH.finalMinWalls : CASH.minWalls;
    const tooLate = state.time > RUN_SECONDS - CASH.noSpawnLast;
    if (cashDue && !tooLate && !cashOrbOnField() && state.numerals.length >= needWalls && spawnCashOrb()) cashDue = false;
  }

  // ------------------------------------------------ numerals

  /**
   * Where the player will be during a new wall's warm-up if it keeps going straight: its position now
   * and every 0.1 s along its current velocity until 0.3 s after the wall turns hot. A wall must clear
   * this whole path, otherwise running straight through an orb walks you into the wall it births.
   */
  function playerPathThroughWarmup() {
    const p = state.player;
    const path = [];
    const until = NUMERAL.bornGrace + 0.3;
    for (let t = 0; t <= until + 1e-9; t += 0.1) {
      path.push({
        x: clamp(p.x + p.vx * t, ARENA.left + PLAYER.edge, ARENA.right - PLAYER.edge),
        y: clamp(p.y + p.vy * t, ARENA.top + PLAYER.edge, ARENA.bottom - PLAYER.edge),
      });
    }
    return path;
  }

  /** How far (px) a wall at x,y stays clear of the path beyond what it needs; >= 0 means fair. */
  function spawnSlack(value, height, x, y, path) {
    const need = state.player.r + (height * NUMERAL.strokeRatio) / 2 + NUMERAL.spawnClearance;
    const segs = segmentsAt(value, height, x, y);
    let worst = Infinity;
    for (const pt of path) worst = Math.min(worst, minDistanceToSegments(pt.x, pt.y, segs) - need);
    return worst;
  }

  /**
   * Which way to search for a clear spot for a new wall. A moving player is about to be where it is
   * heading, so search behind it; a still player just pushes the wall straight away from itself.
   */
  function awayFromPlayer(cx, cy) {
    const p = state.player;
    if (Math.hypot(p.vx, p.vy) > MOVING_SPEED) return Math.atan2(-p.vy, -p.vx);
    return Math.atan2(cy - p.y, cx - p.x);
  }

  /**
   * How much a box at x,y (w x h) would cover other walls' boxes, each grown by NUMERAL.boxGap, as
   * a fraction of the new box's area summed over walls. 0 means it sits clear of every wall.
   */
  function boxCrowding(x, y, w, h) {
    const g = NUMERAL.boxGap;
    let covered = 0;
    for (const n of state.numerals) {
      const ox = Math.min(x + w, n.x + n.width + g) - Math.max(x, n.x - g);
      if (ox <= 0) continue;
      const oy = Math.min(y + h, n.y + n.height + g) - Math.max(y, n.y - g);
      if (oy <= 0) continue;
      covered += ox * oy;
    }
    return covered / (w * h);
  }

  /**
   * Top-left corner for a new wall near cx,cy. Searches outward in rings for a spot that clears the
   * player's path (fair) and, among those, the one that covers other walls' boxes the least, then the
   * closest to the grabbed orb. Stops at the first ring that has a fair spot clear of every wall (or
   * past NUMERAL.spreadReach once any fair spot is known, so a wall is born near its orb). If
   * nothing in the room is fair, it takes the spot with the most room to spare rather than dropping
   * the wall on the player.
   */
  function findNumeralSpot(value, height, width, cx, cy) {
    const minX = ARENA.left;
    const maxX = ARENA.right - width;
    const minY = ARENA.top;
    const maxY = ARENA.bottom - height;
    const baseX = cx - width / 2;
    const baseY = cy - height / 2;
    const path = playerPathThroughWarmup();
    const away = awayFromPlayer(cx, cy);
    let best = null;
    let bestKey = null; // [fair ? 1 : 0, -crowding or slack, -radius]
    const better = (a, b) => (a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2]);
    const consider = (x, y, radius) => {
      const slack = spawnSlack(value, height, x, y, path);
      const fair = slack >= 0;
      // crowding is compared in steps of 2% so a nearer spot wins over a hair-less crowded far one
      const key = fair ? [1, -Math.round(boxCrowding(x, y, width, height) * 50), -radius] : [0, slack, -radius];
      if (!bestKey || better(key, bestKey)) {
        bestKey = key;
        best = { x, y };
      }
    };
    consider(clamp(baseX, minX, maxX), clamp(baseY, minY, maxY), 0);
    const DIRS = 16;
    for (let radius = 24; radius <= 900; radius += 24) {
      if (bestKey[0] === 1 && bestKey[1] === 0) break; // fair and clear of every wall
      if (bestKey[0] === 1 && radius > NUMERAL.spreadReach) break; // fair; don't fling it across the room
      for (let k = 0; k < DIRS; k++) {
        // alternate either side of the away-from-player direction
        const off = k === 0 ? 0 : Math.ceil(k / 2) * (k % 2 ? 1 : -1);
        const a = away + (off * Math.PI * 2) / DIRS;
        consider(clamp(baseX + Math.cos(a) * radius, minX, maxX), clamp(baseY + Math.sin(a) * radius, minY, maxY), radius);
      }
    }
    return best;
  }

  /**
   * A new wall's first heading: random, but never toward the player (within 90 degrees of straight
   * away), so its warm-up is spent drifting off rather than closing in. Hunting turns it back later.
   */
  function initialHeading(x, y, width, height) {
    const p = state.player;
    const away = Math.atan2(y + height / 2 - p.y, x + width / 2 - p.x);
    return away + rng.range(-Math.PI / 2, Math.PI / 2);
  }

  function spawnNumeral(value, cx, cy) {
    const height = numeralHeight(value);
    const width = height * GLYPH_ASPECT;
    const spot = findNumeralSpot(value, height, width, cx, cy);
    const fx = spot.x;
    const fy = spot.y;
    const ang = initialHeading(fx, fy, width, height);
    const speed = PHASES[state.phase].speed;
    const n = {
      id: nextId++,
      value,
      x: fx,
      y: fy,
      height,
      width,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      age: 0,
      life: numeralLife(value),
      spin: 0,
      heat: state.phase, // the renderer colours a wall by the phase it was born in
    };
    state.numerals.push(n);
    if (state.numerals.length > state.stats.peakNumerals) state.stats.peakNumerals = state.numerals.length;
    return n;
  }

  /**
   * Burst a wall into count shards along its tubes. keep < count still draws all count shards' random
   * numbers but only adds keep of them (spread evenly), marked lite: the renderer draws those without
   * shadowBlur (a wide faint stroke under a thin bright one), so a whole-room shatter stays cheap.
   */
  function shatter(n, color, count, keep = count) {
    const segs = numeralSegments(n);
    if (segs.length === 0) return;
    const cx = n.x + n.width / 2;
    const cy = n.y + n.height / 2;
    const lite = keep < count;
    for (let i = 0; i < count; i++) {
      const s = segs[i % segs.length];
      const t = rng.next();
      const x = s[0] + (s[2] - s[0]) * t;
      const y = s[1] + (s[3] - s[1]) * t;
      let dx = x - cx;
      let dy = y - cy;
      const len = Math.hypot(dx, dy) || 1;
      const sp = rng.range(80, 260);
      const jitter = rng.range(-0.6, 0.6);
      dx /= len;
      dy /= len;
      const life = rng.range(0.45, 0.9);
      if (lite && (i * keep) % count >= keep) continue; // dropped, but its random draws are spent
      const shard = {
        kind: 'shard',
        x,
        y,
        vx: (dx + -dy * jitter) * sp + n.vx * 0.5,
        vy: (dy + dx * jitter) * sp + n.vy * 0.5,
        age: 0,
        life,
        color,
        text: '',
      };
      if (lite) shard.lite = true;
      state.effects.push(shard);
    }
  }

  function addEffect(kind, x, y, vx, vy, life, color, text) {
    state.effects.push({ kind, x, y, vx, vy, age: 0, life, color, text: text || '' });
  }

  /**
   * Grabbing the cyan 0: every wall shatters and pays value x multiplier, and every wall beyond
   * CASH.pileFrom adds CASH.pileBonus x multiplier (letting the room fill pays). Returns the total.
   */
  /** Shatter every wall in shardColor with a +N popup (popupColor) on each; returns the sum of value x mult. */
  function shatterAllWalls(shardColor, popupColor) {
    let total = 0;
    for (const n of state.numerals) {
      const pts = n.value * state.multiplier;
      total += pts;
      shatter(n, shardColor, CASH_SHARD_DRAWS, CASH_SHARDS);
      addEffect('popup', n.x + n.width / 2, n.y + n.height / 2, 0, -40, 0.9, popupColor, '+' + pts);
    }
    return total;
  }

  function cashIn() {
    const p = state.player;
    let total = shatterAllWalls(COLORS.cash, COLORS.cash);
    total += Math.max(0, state.numerals.length - CASH.pileFrom) * CASH.pileBonus * state.multiplier;
    state.stats.cashed += state.numerals.length;
    state.stats.cashPoints += total;
    state.numerals.length = 0;
    state.score += total;
    addEffect('burst', p.x, p.y, 0, 0, 0.7, COLORS.cash);
    const text = `CASH IN +${total}`;
    state.effects.push({ kind: 'popup', ...bannerSpot(text), vx: 0, vy: -BANNER_RISE, age: 0, life: BANNER_LIFE, color: COLORS.cash, text, size: BANNER_SIZE });
    return total;
  }

  /**
   * The buzzer at TIME UP: walls still standing shatter like a cash-in and pay value x multiplier,
   * but with no pile bonus (a little less than a 0 would have paid). An ice-white BUZZER +N line sits
   * in the arena under where the TIME UP card is drawn. Returns the total (0 with no walls up).
   */
  function buzzer() {
    if (state.numerals.length === 0) return 0;
    const total = shatterAllWalls(COLORS.points, COLORS.points);
    state.stats.buzzerWalls += state.numerals.length;
    state.stats.buzzerPoints += total;
    state.numerals.length = 0;
    state.score += total;
    const p = state.player;
    addEffect('burst', p.x, p.y, 0, 0, 0.7, COLORS.points);
    const text = `BUZZER +${total}`;
    state.effects.push({
      kind: 'popup',
      x: (ARENA.left + ARENA.right) / 2,
      y: ARENA.top + (ARENA.bottom - ARENA.top) * BUZZER_BANNER_Y + BANNER_SIZE / 2,
      vx: 0,
      vy: -8,
      age: 0,
      life: BUZZER_BANNER_LIFE,
      color: COLORS.points,
      text,
      size: BANNER_SIZE,
      hold: ENDING_SECONDS - 0.1, // full brightness through the closing beat, then it fades
      plate: true, // drawn on a dark plate so the walls' own +N popups never cross it
    });
    return total;
  }

  /**
   * Where the CASH IN banner starts: BANNER_GAP above the player (never under the spark), or below
   * it when that would rise into the HUD, and always wholly inside the arena for its whole rise.
   * y is the text's vertical centre plus half its height (the renderer draws at y - size / 2).
   */
  function bannerSpot(text) {
    const p = state.player;
    const halfW = measureNeonText(text, BANNER_SIZE) / 2 + 8;
    const minY = ARENA.top + 8 + BANNER_SIZE + BANNER_RISE * BANNER_LIFE; // top edge after the full rise
    const maxY = ARENA.bottom - 8;
    let y = p.y - BANNER_GAP;
    if (y < minY) y = p.y + BANNER_GAP + BANNER_SIZE;
    return {
      x: clamp(p.x, ARENA.left + halfW, ARENA.right - halfW),
      y: clamp(y, minY, maxY),
    };
  }

  // ------------------------------------------------ step

  function step(dt, axis) {
    if (state.over) return 0;
    let events = 0;
    const scoreBefore = state.score;

    // time & phase
    state.time += dt;
    if (state.time > RUN_SECONDS) state.time = RUN_SECONDS;
    state.timeLeft = Math.max(0, RUN_SECONDS - state.time);
    const newPhase = phaseIndexAt(state.time);
    const phaseChanged = newPhase !== state.phase;
    if (phaseChanged) {
      state.phase = newPhase;
      const ph = PHASES[newPhase];
      state.multiplier = ph.mult;
      for (const n of state.numerals) {
        const len = Math.hypot(n.vx, n.vy) || 1;
        n.vx = (n.vx / len) * ph.speed;
        n.vy = (n.vy / len) * ph.speed;
      }
      addEffect(
        'popup',
        (ARENA.left + ARENA.right) / 2,
        (ARENA.top + ARENA.bottom) / 2,
        0,
        -20,
        1.6,
        COLORS.phaseHeat[newPhase] || COLORS.score,
        ph.name
      );
      events |= EVENT_PHASE;
    }

    // combo window lapses
    if (state.combo > 0 && state.time - lastGrabTime > ORB.comboWindow) state.combo = 0;

    // player
    const p = state.player;
    let ax = axis ? axis.x || 0 : 0;
    let ay = axis ? axis.y || 0 : 0;
    const alen = Math.hypot(ax, ay);
    if (alen > 1e-6) {
      ax /= alen;
      ay /= alen;
    }
    const k = Math.min(1, PLAYER.smoothing * dt);
    p.vx += (ax * PLAYER.speed - p.vx) * k;
    p.vy += (ay * PLAYER.speed - p.vy) * k;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // one bound for rules and drawing: the centre stays PLAYER.edge inside, so the ring never clips
    const e = PLAYER.edge;
    if (p.x < ARENA.left + e) {
      p.x = ARENA.left + e;
      if (p.vx < 0) p.vx = 0;
    } else if (p.x > ARENA.right - e) {
      p.x = ARENA.right - e;
      if (p.vx > 0) p.vx = 0;
    }
    if (p.y < ARENA.top + e) {
      p.y = ARENA.top + e;
      if (p.vy < 0) p.vy = 0;
    } else if (p.y > ARENA.bottom - e) {
      p.y = ARENA.bottom - e;
      if (p.vy > 0) p.vy = 0;
    }
    p.trail.push({ x: p.x, y: p.y });
    while (p.trail.length > PLAYER.trail) p.trail.shift();
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt);

    // numerals hunt: each turns its heading toward the player a little every step (harder each phase)
    const hunt = PHASES[state.phase].hunt * dt;
    for (const n of state.numerals) {
      const dx = p.x - (n.x + n.width / 2);
      const dy = p.y - (n.y + n.height / 2);
      const heading = Math.atan2(n.vy, n.vx);
      let turn = Math.atan2(dy, dx) - heading;
      while (turn > Math.PI) turn -= 2 * Math.PI;
      while (turn < -Math.PI) turn += 2 * Math.PI;
      const next = heading + Math.max(-hunt, Math.min(hunt, turn));
      const sp = Math.hypot(n.vx, n.vy);
      n.vx = Math.cos(next) * sp;
      n.vy = Math.sin(next) * sp;
    }
    // overlapping numerals push apart along the shallower overlap axis (the quickest way out), and
    // stop heading into each other, so a pile untangles in a second or two instead of riding along
    for (let i = 0; i < state.numerals.length; i++) {
      const a = state.numerals[i];
      for (let j = i + 1; j < state.numerals.length; j++) {
        const b = state.numerals[j];
        const dx = b.x + b.width / 2 - (a.x + a.width / 2);
        const dy = b.y + b.height / 2 - (a.y + a.height / 2);
        const ox = (a.width + b.width) / 2 + NUMERAL.boxGap - Math.abs(dx);
        const oy = (a.height + b.height) / 2 + NUMERAL.boxGap - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        const alongX = ox / (a.width + b.width) < oy / (a.height + b.height);
        const sx = alongX ? (dx < 0 ? -1 : 1) : 0;
        const sy = alongX ? 0 : dy < 0 ? -1 : 1;
        // depth x separation per second, but never slower than separationMin px/s; each takes half
        const depth = alongX ? ox : oy;
        const push = Math.min(depth, Math.max(depth * NUMERAL.separation, NUMERAL.separationMin) * dt) * 0.5;
        a.x -= sx * push;
        a.y -= sy * push;
        b.x += sx * push;
        b.y += sy * push;
        // cancel the closing part of their velocities on that axis (each flips to drift apart)
        if (alongX) {
          if ((b.vx - a.vx) * sx < 0) {
            a.vx = -sx * Math.abs(a.vx);
            b.vx = sx * Math.abs(b.vx);
          }
        } else if ((b.vy - a.vy) * sy < 0) {
          a.vy = -sy * Math.abs(a.vy);
          b.vy = sy * Math.abs(b.vy);
        }
      }
    }

    // numerals drift, bounce, age
    for (let i = state.numerals.length - 1; i >= 0; i--) {
      const n = state.numerals[i];
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      if (n.x < ARENA.left) {
        n.x = ARENA.left;
        n.vx = Math.abs(n.vx);
      } else if (n.x + n.width > ARENA.right) {
        n.x = ARENA.right - n.width;
        n.vx = -Math.abs(n.vx);
      }
      if (n.y < ARENA.top) {
        n.y = ARENA.top;
        n.vy = Math.abs(n.vy);
      } else if (n.y + n.height > ARENA.bottom) {
        n.y = ARENA.bottom - n.height;
        n.vy = -Math.abs(n.vy);
      }
      n.age += dt;
      if (n.age >= n.life) {
        shatter(n, COLORS.dim, 10);
        state.numerals.splice(i, 1);
        events |= EVENT_EXPIRE;
      }
    }

    // orbs age, expire, get grabbed
    for (let i = state.orbs.length - 1; i >= 0; i--) {
      const o = state.orbs[i];
      o.age += dt;
      if (o.age >= o.life) {
        addEffect('ring', o.x, o.y, 0, 0, 0.35, COLORS.dim);
        state.orbs.splice(i, 1);
        continue;
      }
      // grabbed once the orb touches the player's drawn ring (radius p.r * 2)
      if (Math.hypot(o.x - p.x, o.y - p.y) < o.r + p.r * 2) {
        state.orbs.splice(i, 1);
        if (o.kind === 'cash') {
          cashIn();
          events |= EVENT_CASH;
          continue;
        }
        if (state.time - lastGrabTime <= ORB.comboWindow) state.combo += 1;
        else state.combo = 0;
        lastGrabTime = state.time;
        const points = o.value * state.multiplier + state.combo;
        state.score += points;
        state.stats.grabbed += 1;
        if (o.value > state.stats.biggest) state.stats.biggest = o.value;
        if (o.value === 9) state.stats.pointsFromNines += points;
        run.lastGrabValue = o.value;
        // clamped so the +N (34 px tall, rising 63 px) stays below the HUD even for an orb by the top edge
        addEffect('popup', o.x, Math.max(o.y - o.r, ARENA.top + 104), 0, -70, 0.9, COLORS.points, '+' + points);
        addEffect('ring', o.x, o.y, 0, 0, 0.4, COLORS.loot);
        spawnNumeral(o.value, o.x, o.y);
        events |= EVENT_GRAB;
      }
    }

    // orb spawning: the phase sets how many value orbs may wait; the cash orb runs on its own clock
    updateCashSchedule();
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      if (valueOrbCount() < PHASES[state.phase].orbs) {
        spawnTimer = spawnOrb() ? ORB.spawnEvery : 0.1;
      } else {
        spawnTimer = ORB.spawnEvery * 0.5;
      }
    }

    // player vs numerals
    if (p.invuln <= 0) {
      for (let i = 0; i < state.numerals.length; i++) {
        const n = state.numerals[i];
        if (!numeralIsHarmful(n)) continue;
        const half = numeralStroke(n) / 2;
        const reach = p.r + half;
        if (p.x < n.x - reach || p.x > n.x + n.width + reach || p.y < n.y - reach || p.y > n.y + n.height + reach) continue;
        if (minDistanceToSegments(p.x, p.y, numeralSegments(n)) < reach) {
          state.shields = Math.max(0, state.shields - 1);
          p.invuln = PLAYER.invuln;
          state.hitFlash = 0.35;
          state.combo = 0;
          state.stats.hits += 1;
          shatter(n, COLORS.score, 22);
          state.numerals.splice(i, 1);
          events |= EVENT_HIT;
          break;
        }
      }
    }

    // effects
    stepEffects(dt);

    // TIME UP with shields left: the buzzer pays the walls still up (CRUSHED pays nothing)
    const crushed = state.shields <= 0;
    const timeUp = !crushed && state.time >= RUN_SECONDS;
    if (timeUp && buzzer() > 0) events |= EVENT_BUZZER;

    // points this step count toward the phase they were earned in (cash-ins and the buzzer included)
    state.stats.phaseScore[state.phase] += state.score - scoreBefore;

    // end of run
    if (crushed) {
      state.over = true;
      state.endReason = 'crushed';
      events |= EVENT_OVER;
    } else if (timeUp) {
      state.over = true;
      state.endReason = 'time';
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * After the run is over: only the effects (shards, +N popups, bursts) and the hit flash keep
   * playing, so the closing beat shows the room frozen while it breaks apart. No score changes.
   */
  function settle(dt) {
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt);
    stepEffects(dt);
  }

  function stepEffects(dt) {
    for (let i = state.effects.length - 1; i >= 0; i--) {
      const e = state.effects[i];
      e.age += dt;
      if (e.age >= e.life) {
        state.effects.splice(i, 1);
        continue;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.kind === 'shard') {
        e.vx *= 1 - Math.min(1, 2.2 * dt);
        e.vy *= 1 - Math.min(1, 2.2 * dt);
      }
    }
  }

  run.reset();
  return run;
}

// Seeded generator (mulberry32): ?seed=N replays the same 60 s run, orbs and screenshots exactly.

export function createRandom(seed) {
  let s = seed >>> 0;
  function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A float in [a, b). */
    range(a, b) {
      return a + (b - a) * next();
    },
    /** An integer in [a, b], both ends included. */
    int(a, b) {
      return a + Math.floor((b - a + 1) * next());
    },
    pick(list) {
      return list[Math.floor(list.length * next())];
    },
  };
}
