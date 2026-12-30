// OVERFLOW rules: one 60-second run. Pure simulation, no drawing, no Math.random, no clock.
// Every grabbed orb adds points AND births a giant numeral of that value that drifts around the room.

import { ARENA, RUN_SECONDS, COLORS, PHASES, PLAYER, ORB, CASH, NUMERAL, SHIELDS } from './config.js';
import { GLYPH_ASPECT, glyphStrokes } from './neonFont.js';

export const EVENT_GRAB = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_PHASE = 8;
export const EVENT_EXPIRE = 16;
/** The cyan 0 was grabbed: every wall on the field was cashed in. */
export const EVENT_CASH = 32;

const POPUP_COLOR = '#FF5A1F';
const ORB_MARGIN = 16; // extra gap between an orb and the arena wall
const ORB_PLAYER_MIN = 120; // orbs never spawn this close to the player
const ORB_STROKE_GAP = 14; // gap between a fresh orb and any numeral tube
const MOVING_SPEED = 60; // above this (px/s) the player has a heading, so a new wall is placed behind it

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
    stats: { grabbed: 0, biggest: 0, peakNumerals: 0, hits: 0, pointsFromNines: 0, cashed: 0, cashPoints: 0 },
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
  let cashDue = false; // a cash orb is owed (schedule or phase change) but had no clear spot yet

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
      run.lastGrabValue = 0;
      spawnOrb();
      spawnOrb();
      return state;
    },
    step,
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

  /**
   * Keep the cash-orb schedule: first at CASH.firstAt, then every CASH.every seconds, plus one at each
   * phase change (phaseChanged). Only one at a time; a blocked spawn retries on the next step.
   */
  function updateCashSchedule(phaseChanged) {
    if (phaseChanged) {
      const existing = cashOrbOnField();
      if (existing) existing.age = 0; // the new phase still gets a full-life cash orb
      else cashDue = true;
      nextCashAt = state.time + CASH.every;
    } else if (state.time >= nextCashAt) {
      if (!cashOrbOnField()) cashDue = true;
      nextCashAt += CASH.every;
    }
    if (cashDue && !cashOrbOnField() && spawnCashOrb()) cashDue = false;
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
        x: clamp(p.x + p.vx * t, ARENA.left + p.r, ARENA.right - p.r),
        y: clamp(p.y + p.vy * t, ARENA.top + p.r, ARENA.bottom - p.r),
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
   * Top-left corner for a new wall near cx,cy that clears the player's path. Searches outward in
   * rings; if nothing in the room is fully clear, it takes the spot with the most room to spare
   * rather than dropping the wall on the player.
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
    let best = { x: clamp(baseX, minX, maxX), y: clamp(baseY, minY, maxY) };
    let bestSlack = spawnSlack(value, height, best.x, best.y, path);
    const DIRS = 16;
    for (let radius = 16; bestSlack < 0 && radius <= 900; radius += 16) {
      for (let k = 0; k < DIRS; k++) {
        // alternate either side of the away-from-player direction
        const off = k === 0 ? 0 : Math.ceil(k / 2) * (k % 2 ? 1 : -1);
        const a = away + (off * Math.PI * 2) / DIRS;
        const x = clamp(baseX + Math.cos(a) * radius, minX, maxX);
        const y = clamp(baseY + Math.sin(a) * radius, minY, maxY);
        const slack = spawnSlack(value, height, x, y, path);
        if (slack > bestSlack) {
          bestSlack = slack;
          best = { x, y };
          if (slack >= 0) break;
        }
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

  function shatter(n, color, count) {
    const segs = numeralSegments(n);
    if (segs.length === 0) return;
    const cx = n.x + n.width / 2;
    const cy = n.y + n.height / 2;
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
      state.effects.push({
        kind: 'shard',
        x,
        y,
        vx: (dx + -dy * jitter) * sp + n.vx * 0.5,
        vy: (dy + dx * jitter) * sp + n.vy * 0.5,
        age: 0,
        life: rng.range(0.45, 0.9),
        color,
        text: '',
      });
    }
  }

  function addEffect(kind, x, y, vx, vy, life, color, text) {
    state.effects.push({ kind, x, y, vx, vy, age: 0, life, color, text: text || '' });
  }

  /** Grabbing the cyan 0: every wall shatters and pays value x multiplier. Returns the total paid. */
  function cashIn() {
    const p = state.player;
    let total = 0;
    for (const n of state.numerals) {
      const pts = n.value * state.multiplier;
      total += pts;
      shatter(n, COLORS.cash, 18);
      addEffect('popup', n.x + n.width / 2, n.y + n.height / 2, 0, -40, 0.9, COLORS.cash, '+' + pts);
    }
    state.stats.cashed += state.numerals.length;
    state.stats.cashPoints += total;
    state.numerals.length = 0;
    state.score += total;
    addEffect('burst', p.x, p.y, 0, 0, 0.7, COLORS.cash);
    const banner = { kind: 'popup', x: p.x, y: p.y, vx: 0, vy: -30, age: 0, life: 1.3, color: COLORS.cash };
    state.effects.push({ ...banner, text: `CASH IN +${total}`, size: 52 });
    return total;
  }

  // ------------------------------------------------ step

  function step(dt, axis) {
    if (state.over) return 0;
    let events = 0;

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
        COLORS.score,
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
    if (p.x < ARENA.left + p.r) {
      p.x = ARENA.left + p.r;
      if (p.vx < 0) p.vx = 0;
    } else if (p.x > ARENA.right - p.r) {
      p.x = ARENA.right - p.r;
      if (p.vx > 0) p.vx = 0;
    }
    if (p.y < ARENA.top + p.r) {
      p.y = ARENA.top + p.r;
      if (p.vy < 0) p.vy = 0;
    } else if (p.y > ARENA.bottom - p.r) {
      p.y = ARENA.bottom - p.r;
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
    // overlapping numerals push apart, so the room fills instead of one pile growing
    for (let i = 0; i < state.numerals.length; i++) {
      const a = state.numerals[i];
      for (let j = i + 1; j < state.numerals.length; j++) {
        const b = state.numerals[j];
        const dx = b.x + b.width / 2 - (a.x + a.width / 2);
        const dy = b.y + b.height / 2 - (a.y + a.height / 2);
        const ox = (a.width + b.width) / 2 - Math.abs(dx);
        const oy = (a.height + b.height) / 2 - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        const push = Math.min(ox, oy) * NUMERAL.separation * dt * 0.5;
        const len = Math.hypot(dx, dy) || 1;
        a.x -= (dx / len) * push;
        a.y -= (dy / len) * push;
        b.x += (dx / len) * push;
        b.y += (dy / len) * push;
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
      if (Math.hypot(o.x - p.x, o.y - p.y) < p.r + o.r) {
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
        addEffect('popup', o.x, o.y - o.r, 0, -70, 0.9, POPUP_COLOR, '+' + points);
        addEffect('ring', o.x, o.y, 0, 0, 0.4, COLORS.loot);
        spawnNumeral(o.value, o.x, o.y);
        events |= EVENT_GRAB;
      }
    }

    // orb spawning: the phase sets how many value orbs may wait; the cash orb runs on its own clock
    updateCashSchedule(phaseChanged);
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

    // end of run
    if (state.shields <= 0) {
      state.over = true;
      state.endReason = 'crushed';
      events |= EVENT_OVER;
    } else if (state.time >= RUN_SECONDS) {
      state.over = true;
      state.endReason = 'time';
      events |= EVENT_OVER;
    }
    return events;
  }

  run.reset();
  return run;
}
