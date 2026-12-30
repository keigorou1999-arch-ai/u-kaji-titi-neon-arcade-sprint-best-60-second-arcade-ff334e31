// Demo bot for the title screen and screenshots: grabs orbs, dodges the numerals they become, and
// grabs the 0 once 5+ walls are worth cashing. Deterministic: reads only the run state and its seed.

import { ARENA, STEP, PLAYER, NUMERAL, COLORS } from './config.js';
import { numeralSegments, EVENT_CASH } from './rules.js';
import { ORB_DRAW_SCALE, CASH_TICK_OUT } from './drawPlay.js';
import { measureNeonText } from './neonFont.js';

/** The bot cashes in once this many walls are up: fewer would waste the cyan 0. */
const CASH_IN_MIN_WALLS = 5; // demo bot: let 5 walls hunt you, then grab the 0
/** Below CASH_IN_MIN_WALLS the bot still takes a cash orb this close (px), since it costs nothing. */
const CASH_GRAB_ANYWAY_DIST = 90;
/** With this little time left the bot cashes in any 2+ walls: the buzzer would pay them without the pile bonus. */
const CASH_LATE_SECONDS = 6;
/** Target worth of the late cash orb: far above any value orb (a greedy 9 is ~34), so it always wins. */
const CASH_LATE_WORTH = 1e6;
/** While chasing the late cash orb: wall margin (px) and pull toward it (score per horizon's run of progress). */
const LATE_CASH_MARGIN = 8;
const LATE_CASH_PULL = 900;
/** The bot keeps this far (px) off the arena edge when it can, at EDGE_PENALTY score per px inside. */
const EDGE_ZONE = 50;
const EDGE_PENALTY = 0.8;
/**
 * Bots for the staged gameplay still and the result screen. Each take is one whole run from its own
 * fresh random; the gameplay still is the best frame of all takes, and the result screen is that same
 * take played on to the end, so the two screenshots show one run.
 */
const PLAY_TAKES = [
  { greedy: true, margin: 26 },
  { greedy: true, margin: 34, cashWalls: 6 },
  { greedy: true, margin: 14, cashWalls: 4 },
  { greedy: true, margin: 40, cashWalls: 7 },
  { greedy: false, margin: 20 },
  { greedy: true, margin: 20, cashWalls: 5, horizon: 0.4 },
];
/** The gameplay still is taken this long (s) after a cash-in: shards, CASH IN +N and the walls' +N still bright. */
const CASH_SHOT_FROM = 0.2;
const CASH_SHOT_TO = 0.7;
/** A wall born after the cash-in counts as up in the still once it is this old (s): drawn at about half strength. */
const CASH_SHOT_WALL_AGE = 0.25;
/** A cash-in frame always wins over a plain frame (playStillScore) by this much. */
const CASH_SHOT_BONUS = 10000;
/**
 * Off: blind judges preferred the plain still (a room full of heat-coloured walls with the cyan 0
 * waiting) over the just-after-a-cash-in still, whose thin +N chips cluttered the 382px thumbnail.
 */
const PLAY_STILL_AFTER_CASH = false;

const DIRS = [];
for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) DIRS.push({ x, y });

function segDist(px, py, s, ox, oy) {
  const x1 = s[0] + ox;
  const y1 = s[1] + oy;
  const dx = s[2] - s[0];
  const dy = s[3] - s[1];
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 1e-9) {
    t = ((px - x1) * dx + (py - y1) * dy) / len2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = x1 + dx * t - px;
  const cy = y1 + dy * t - py;
  return Math.sqrt(cx * cx + cy * cy);
}

/** Smallest gap (px, between the player's edge and a tube's edge) from (px,py) to any live numeral. */
export function nearestNumeralGap(state, px = state.player.x, py = state.player.y) {
  let best = Infinity;
  for (const n of state.numerals) {
    if (n.life - n.age <= NUMERAL.harmlessSeconds) continue;
    const half = (n.height * NUMERAL.strokeRatio) / 2;
    const segs = numeralSegments(n);
    for (const s of segs) {
      const g = segDist(px, py, s, 0, 0) - state.player.r - half;
      if (g < best) best = g;
    }
  }
  return best;
}

function orbWorth(value, greedy) {
  return greedy ? Math.pow(value, 1.6) : 1 + value * 0.25;
}

/**
 * How much the bot wants the cash orb: worth a fat orb per wall once enough walls are up (it clears
 * the room and pays them all), otherwise nothing unless it is right there anyway.
 */
function cashOrbWorth(state, dist, cashWalls, greedy) {
  const walls = state.numerals.length;
  // In the last seconds there is no later cash-in to save the walls for: with 2+ walls up the last 0
  // beats any value orb, however close (CASH_LATE_WORTH outweighs a 9 at the bot's feet).
  if (Number.isFinite(cashWalls) && state.timeLeft <= CASH_LATE_SECONDS && walls >= Math.min(cashWalls, 2)) {
    return CASH_LATE_WORTH;
  }
  if (walls >= cashWalls) return orbWorth(9, greedy) * (walls / 2);
  return dist < CASH_GRAB_ANYWAY_DIST ? orbWorth(1, greedy) : 0;
}

/**
 * Pick one of 9 directions by simulating ~horizon seconds ahead.
 * opts: {greedy:boolean, margin:px, horizon:s, cashWalls:walls needed before chasing the cash orb}
 */
export function autopilotAxis(state, opts = {}) {
  const greedy = !!opts.greedy;
  let margin = opts.margin != null ? opts.margin : 26;
  const horizon = opts.horizon != null ? opts.horizon : 0.5;
  const cashWalls = opts.cashWalls != null ? opts.cashWalls : CASH_IN_MIN_WALLS;
  const samples = 6;
  const p = state.player;

  // precompute numeral geometry
  const nums = [];
  for (const n of state.numerals) {
    nums.push({
      n,
      segs: numeralSegments(n),
      half: (n.height * NUMERAL.strokeRatio) / 2,
      remaining: n.life - n.age,
    });
  }

  // choose a target orb
  let target = null;
  let targetScore = -Infinity;
  let targetWorth = 0;
  for (const o of state.orbs) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    const lifeLeft = o.life - o.age;
    if (lifeLeft * PLAYER.speed < d * 0.9) continue; // will vanish before we get there
    const valueTerm = o.kind === 'cash' ? cashOrbWorth(state, d, cashWalls, greedy) : orbWorth(o.value, greedy);
    // avoid orbs sitting right against a tube (not the late 0: the walls drift off it, so keep heading there)
    if (valueTerm < CASH_LATE_WORTH && nearestNumeralGap(state, o.x, o.y) < 6) continue;
    if (valueTerm <= 0) continue;
    const s = valueTerm / (d + 140);
    if (s > targetScore) {
      targetScore = s;
      target = o;
      targetWorth = valueTerm;
    }
  }
  // Chasing the late 0, the bot squeezes past walls (smaller margin) and pulls harder toward it: a
  // shield lost now costs less than the cash-in it would miss. Touching a wall is still avoided.
  const lateCash = targetWorth >= CASH_LATE_WORTH;
  if (lateCash) margin = Math.min(margin, LATE_CASH_MARGIN);
  const pull = lateCash ? LATE_CASH_PULL : 300;
  const tx = target ? target.x : (ARENA.left + ARENA.right) / 2;
  const ty = target ? target.y : (ARENA.top + ARENA.bottom) / 2;
  const d0 = Math.hypot(tx - p.x, ty - p.y);
  // the rules grab an orb once it touches the player's drawn ring (radius p.r * 2)
  const grabReach = target ? target.r + p.r * 2 : 0;
  // no edge dislike while the target itself is near the edge: the bot must go there to take it
  const targetEdge = Math.min(tx - ARENA.left, ARENA.right - tx, ty - ARENA.top, ARENA.bottom - ty);
  const edgeZone = target && targetEdge < EDGE_ZONE + grabReach ? 0 : EDGE_ZONE;

  let best = DIRS[4];
  let bestScore = -Infinity;
  for (const dir of DIRS) {
    let dx = dir.x;
    let dy = dir.y;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
    }
    let score = 0;
    let x = p.x;
    let y = p.y;
    let closest = d0;
    for (let i = 1; i <= samples; i++) {
      const t = (horizon * i) / samples;
      // ease from current velocity toward the chosen direction
      const blend = Math.min(1, t * PLAYER.smoothing * 0.5);
      const vx = p.vx + (dx * PLAYER.speed - p.vx) * blend;
      const vy = p.vy + (dy * PLAYER.speed - p.vy) * blend;
      x = Math.min(ARENA.right - PLAYER.edge, Math.max(ARENA.left + PLAYER.edge, x + (vx * horizon) / samples));
      y = Math.min(ARENA.bottom - PLAYER.edge, Math.max(ARENA.top + PLAYER.edge, y + (vy * horizon) / samples));
      const weight = 1.4 - (0.8 * i) / samples; // near future matters most
      if (p.invuln <= t) {
        for (const q of nums) {
          if (q.remaining - t <= NUMERAL.harmlessSeconds) continue;
          const ox = q.n.vx * t;
          const oy = q.n.vy * t;
          const reach = p.r + q.half + margin;
          const bx = q.n.x + ox;
          const by = q.n.y + oy;
          if (x < bx - reach || x > bx + q.n.width + reach || y < by - reach || y > by + q.n.height + reach) continue;
          for (const s of q.segs) {
            const d = segDist(x, y, s, ox, oy);
            if (d < reach) {
              const hit = d < p.r + q.half;
              score -= weight * (hit ? 5000 : 0) + weight * 60 * (reach - d);
            }
          }
        }
      }
      const dt = Math.hypot(tx - x, ty - y);
      if (dt < closest) closest = dt;
    }
    // reward progress toward the target, and reaching it (touching it with the drawn ring) in full
    score += ((d0 - closest) / (PLAYER.speed * horizon)) * (target ? pull : 60);
    if (target && closest < grabReach) score += 300;
    // mild dislike of hugging the arena edge, but not on the way to an orb that sits by the edge
    const wall = Math.min(x - ARENA.left, ARENA.right - x, y - ARENA.top, ARENA.bottom - y);
    if (wall < edgeZone) score -= (edgeZone - wall) * EDGE_PENALTY;
    if (score > bestScore) {
      bestScore = score;
      best = dir;
    }
  }
  return { x: best.x, y: best.y };
}

function playUntil(run, seconds, opts, stopWhen) {
  const s = run.state;
  while (!s.over && s.time < seconds - 1e-9) {
    run.step(STEP, autopilotAxis(s, opts));
    if (stopWhen && stopWhen(s)) return true;
  }
  return false;
}

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

function restoreState(run, snap) {
  const s = run.state;
  for (const k of Object.keys(s)) delete s[k];
  Object.assign(s, snap);
}

/**
 * The closest big (6+) harmful wall that is heading at the player: {gap, cos} or null. gap is px
 * between the player's edge and the tube's edge; cos is how straight its heading points at you.
 */
function closingWall(s) {
  const p = s.player;
  let best = null;
  for (const n of s.numerals) {
    if (n.value < 6 || n.age < NUMERAL.bornGrace || n.life - n.age <= NUMERAL.dyingSeconds) continue;
    const half = (n.height * NUMERAL.strokeRatio) / 2;
    let gap = Infinity;
    for (const sg of numeralSegments(n)) gap = Math.min(gap, segDist(p.x, p.y, sg, 0, 0) - p.r - half);
    const dx = p.x - (n.x + n.width / 2);
    const dy = p.y - (n.y + n.height / 2);
    const cos = (n.vx * dx + n.vy * dy) / ((Math.hypot(n.vx, n.vy) || 1) * (Math.hypot(dx, dy) || 1));
    if (cos < 0.4) continue;
    if (!best || gap < best.gap) best = { gap, cos };
  }
  return best;
}

/**
 * How good a frame is as the gameplay still, or -Infinity if unusable. Wants: the player near the
 * middle and moving fast, a big wall closing in (close but not touching), a full room in more than one
 * heat, several orbs, the cyan 0 waiting, and one shield already lost (2 of 3) so danger shows.
 */
function playStillScore(s) {
  if (s.over || s.shields < 1 || s.player.invuln > 0 || s.hitFlash > 0) return -Infinity;
  if (s.effects.some((e) => e.kind === 'burst')) return -Infinity;
  const p = s.player;
  const fx = Math.abs(p.x - (ARENA.left + ARENA.right) / 2) / ((ARENA.right - ARENA.left) / 2);
  const fy = Math.abs(p.y - (ARENA.top + ARENA.bottom) / 2) / ((ARENA.bottom - ARENA.top) / 2);
  if (fx > 0.6 || fy > 0.6) return -Infinity;
  const gap = nearestNumeralGap(s);
  if (gap < 12) return -Infinity;
  let q = -(fx + fy) * 200;
  const threat = closingWall(s);
  if (threat && threat.gap < 140) q += 320 - Math.abs(threat.gap - 55) * 2 + threat.cos * 60;
  q += Math.min(s.numerals.length, 8) * 35;
  q += (new Set(s.numerals.map((n) => n.heat)).size - 1) * 140;
  const values = s.orbs.filter((o) => o.kind !== 'cash').length;
  q += Math.min(values, 5) * 30;
  if (s.orbs.some((o) => o.kind === 'cash' && o.life - o.age > 1.6)) q += 300;
  q += s.shields === 2 ? 220 : s.shields === 3 ? 90 : 0;
  // moving fast shows the comet trail; a +N popup sitting on the spark would hide it
  q += Math.min(Math.hypot(p.vx, p.vy), PLAYER.speed) * 0.4;
  if (s.effects.some((e) => e.kind === 'popup' && Math.hypot(e.x - p.x, e.y - p.y) < 110)) q -= 150;
  return q;
}

/** Clear space (px) wanted between an orb's drawn edge and a wall tube's glow, for the still only. */
const SHOT_ORB_WALL_CLEAR = 8;

/**
 * How many orbs, as drawn (ORB_DRAW_SCALE x r, plus the ink halo or the cash ticks), touch any wall's
 * tube including its glow (about one stroke width either side of the centre line). Any wall counts,
 * dying ones too, since they are still drawn. Used only to pick the screenshot frame: a white orb
 * sitting on a numeral's line reads as neither pickup nor danger.
 */
function orbsOnWalls(s) {
  let count = 0;
  for (const o of s.orbs) {
    const R = o.r * ORB_DRAW_SCALE + (o.kind === 'cash' ? CASH_TICK_OUT : 4) + SHOT_ORB_WALL_CLEAR;
    for (const n of s.numerals) {
      const glow = n.height * NUMERAL.strokeRatio; // centre line to the edge of the glow
      const pad = R + glow;
      if (o.x < n.x - pad || o.x > n.x + n.width + pad || o.y < n.y - pad || o.y > n.y + n.height + pad) continue;
      let hit = false;
      for (const sg of numeralSegments(n)) {
        if (segDist(o.x, o.y, sg, 0, 0) < pad) {
          hit = true;
          break;
        }
      }
      if (hit) {
        count++;
        break;
      }
    }
  }
  return count;
}

/**
 * How good a frame just after a cash-in is as the gameplay still, or -Infinity if unusable. since is
 * seconds since the 0 was grabbed. Wants: HOT or OVERFLOW, the cyan shards and the walls' +N still
 * bright, new walls already up (a room emptied to nothing reads as a dead moment), the CASH IN banner
 * and any phase name clear of the player, several orbs, and the player away from the edges.
 */
function cashStillScore(s, since) {
  if (s.over || s.shields < 1 || s.player.invuln > 0 || s.hitFlash > 0 || s.phase < 1) return -Infinity;
  if (s.numerals.length < 1) return -Infinity;
  const p = s.player;
  const fx = Math.abs(p.x - (ARENA.left + ARENA.right) / 2) / ((ARENA.right - ARENA.left) / 2);
  const fy = Math.abs(p.y - (ARENA.top + ARENA.bottom) / 2) / ((ARENA.bottom - ARENA.top) / 2);
  if (fx > 0.8 || fy > 0.8) return -Infinity;
  if (nearestNumeralGap(s) < 12) return -Infinity;
  let banner = null;
  let wallPopups = 0;
  for (const e of s.effects) {
    if (e.kind !== 'popup') continue;
    const text = e.text || '';
    if (text.startsWith('+')) {
      if (e.color === COLORS.cash) wallPopups += 1; // a cashed wall's +N (a grab's +N is white)
      continue;
    }
    // the only big word wanted is CASH IN +N: a phase name on top of it reads as a jumble
    if (!text.startsWith('CASH IN')) return -Infinity;
    banner = e;
  }
  if (!banner) return -Infinity;
  // the banner's box (as drawn: centred on x, top at y - size / 2) must not sit on the player's ring,
  // and orbs drawn across it hide the number
  const size = banner.size || 34;
  const box = {
    l: banner.x - measureNeonText(banner.text, size, { weight: 0.13 }) / 2 - 6,
    r: banner.x + measureNeonText(banner.text, size, { weight: 0.13 }) / 2 + 6,
    t: banner.y - size / 2 - 6,
    b: banner.y + size / 2 + 6,
  };
  const boxGap = (x, y) => Math.hypot(x - Math.max(box.l, Math.min(x, box.r)), y - Math.max(box.t, Math.min(y, box.b)));
  if (boxGap(p.x, p.y) < p.r * 2 + 12) return -Infinity;
  let q = 0;
  for (const o of s.orbs) if (boxGap(o.x, o.y) < o.r * ORB_DRAW_SCALE) q -= 400;
  // The effects fade with time since the 0 (so earlier is better), while a new wall brightens over its
  // warm-up (drawn at 0.3..1 of full): a wall counts as up once it is CASH_SHOT_WALL_AGE old.
  const up = s.numerals.filter((n) => n.age >= CASH_SHOT_WALL_AGE);
  if (up.length < 1) return -Infinity;
  q += -(fx + fy) * 150 - since * 1400;
  q += Math.min(up.length, 3) * 500;
  for (const n of up.slice(0, 3)) q += Math.min(1, n.age / NUMERAL.bornGrace) * 300;
  q += Math.min(wallPopups, 8) * 40;
  q += Math.min(s.orbs.filter((o) => o.kind !== 'cash').length, 4) * 40;
  q -= orbsOnWalls(s) * 150;
  q += Math.min(Number.parseInt(banner.text.slice(9), 10) || 0, 300);
  return q;
}

/** Restart the run for take `take` (its own fresh random) and play it for `steps` steps or to the end. */
function playTake(run, newRandom, take, steps = Infinity) {
  run.reset(newRandom(take));
  const s = run.state;
  const opts = PLAY_TAKES[take];
  for (let i = 0; i < steps && !s.over; i++) run.step(STEP, autopilotAxis(s, opts));
}

/**
 * Play every take to the end and return {take, steps} of the best gameplay still: a frame just after
 * a cash-in (cashStillScore) if any take has a usable one, else the best plain late frame (playStillScore).
 */
function pickPlayFrame(run, newRandom) {
  let best = { take: 0, steps: Math.round(38 / STEP), q: -Infinity };
  const s = run.state;
  for (let take = 0; take < PLAY_TAKES.length; take++) {
    run.reset(newRandom(take));
    const opts = PLAY_TAKES[take];
    let i = 0;
    let cashStep = -Infinity;
    while (!s.over) {
      const ev = run.step(STEP, autopilotAxis(s, opts));
      i += 1;
      if (ev & EVENT_CASH) cashStep = i;
      const since = (i - cashStep) * STEP;
      let q = -Infinity;
      if (PLAY_STILL_AFTER_CASH && since <= CASH_SHOT_TO + 1e-9) {
        if (since >= CASH_SHOT_FROM - 1e-9) q = cashStillScore(s, since) + CASH_SHOT_BONUS;
      } else if (s.time >= 38 && s.time < 56 && i % 3 === 0) {
        q = playStillScore(s);
        if (orbsOnWalls(s) > 0) q -= 1000;
      }
      if (q > best.q) best = { take, steps: i, q };
    }
  }
  return best;
}

/**
 * Reset the run and play it forward with the autopilot to stage a screenshot.
 * name: 'title' | 'play' | 'over'. newRandom(k) must return a fresh generator for take k (the same k
 * always the same sequence). 'play' and 'over' pick the same take, so with the same seed the result
 * screen is the very run the gameplay still was taken from, played on to the buzzer. Returns {screen, state}.
 */
export function stageShotRun(name, run, newRandom) {
  const s = run.state;
  if (name === 'title') {
    run.reset(newRandom(0));
    // no cash-ins here: they would empty the room the logo is meant to sit in front of
    const opts = { greedy: true, margin: 30, cashWalls: Infinity };
    playUntil(run, 44, opts);
    // make sure the room looks full of BIG numerals behind the logo (OVERFLOW phase): wait for 7+, else keep the fullest moment
    let snap = null;
    let most = -1;
    while (!s.over && s.time < 58) {
      const n = s.numerals.length;
      if (s.hitFlash <= 0 && n >= 7) return { screen: 'title', state: s };
      if (s.hitFlash <= 0 && n > most) {
        most = n;
        snap = cloneState(s);
      }
      run.step(STEP, autopilotAxis(s, opts));
    }
    if (snap) restoreState(run, snap);
    return { screen: 'title', state: s };
  }
  const pick = pickPlayFrame(run, newRandom);
  if (name === 'play') {
    playTake(run, newRandom, pick.take, pick.steps);
    return { screen: 'play', state: s };
  }
  // 'over': the same take played on to the end (60 s at the latest)
  playTake(run, newRandom, pick.take);
  return { screen: 'over', state: s };
}
