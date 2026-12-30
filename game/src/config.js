// 60 s run, 3 phases (WARM x1 -> HOT x2 -> OVERFLOW x3: bigger numbers, faster hunters), 3 shields.
// A grabbed number becomes a wall that hunts you; the cyan 0 shatters every wall into points.
// Every tuning number and colour lives here; each colour has one meaning on screen (see COLORS).

/**
 * The run's three phases: what orbs carry, how fast numerals drift, how hard they turn toward you
 * (hunt, radians per second), how many orbs can wait on the floor, and the score multiplier.
 */
export const PHASES = [ // every 20s x1>x2>x3, faster walls; more walls = bigger cash-in
  { name: 'WARM', from: 0, values: [1, 4], speed: 85, hunt: 0.26, orbs: 3, mult: 1 },
  { name: 'HOT', from: 20, values: [2, 7], speed: 130, hunt: 0.4, orbs: 4, mult: 2 },
  { name: 'OVERFLOW', from: 40, values: [4, 9], speed: 165, hunt: 0.45, orbs: 5, mult: 3 },
];

/** Three hits from a numeral wall and the run is CRUSHED. */
export const SHIELDS = 3;

/** One run is exactly this long. */
export const RUN_SECONDS = 60;

/**
 * The cash-in orb: a cyan 0. Grab it and every wall on the field shatters and pays its value x the
 * current multiplier, so letting the room fill up is the risk you take for a big cash-in.
 * It never appears with fewer than minWalls walls up (a due one waits for them), and a last one
 * comes at finalAt so the run ends on a cash-in. Piling up pays: every wall beyond pileFrom adds
 * pileBonus x the multiplier on top.
 */
export const CASH = {
  r: 34, every: 10, life: 5, firstAt: 6, finalAt: 54, minWalls: 5, finalMinWalls: 2, noSpawnLast: 1.5,
  pileFrom: 3, pileBonus: 5,
};

export const VIEW = { width: 1280, height: 800 };

/** Where numerals bounce and the player moves. The HUD lives above `top`. */
export const ARENA = { left: 20, top: 92, right: 1260, bottom: 780 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

export const COLORS = {
  ink: '#0B0912', // background
  inkLift: '#17121F', // arena floor / panels
  score: '#FF5A1F', // ORANGE (= HOT heat): "it hunts you" warnings, the pursuit arrow, a shield-hit shatter, the
  // faint ledger margins and the fallback heat. The OVERFLOW name wears phaseHeat[2]; every score number (HUD, popups, final) is ice white.
  points: '#EAF6FF', // ICE WHITE: "+N" popups, the points an orb just paid (never a wall colour)
  scoreCore: '#FFD2B0', // unused: neonFont tints each tube's core toward white from its own colour
  player: '#B8FF3D', // LIME: you, and your shields
  loot: '#EAF6FF', // ICE WHITE: orbs not taken yet
  hurt: '#FF2E55', // DANGER RED: the hit flash, the last-seconds clock, CRUSHED, its time and the HITS stat
  dim: '#6E6580', // labels and unlit tubes
  cash: '#3DE8FF', // CYAN: the cash-in 0 orb and its blast
  /**
   * A wall keeps the heat of the phase it was born in: WARM yellow, HOT orange, OVERFLOW red-pink.
   * Three hues far apart (about 48, 16 and 342 degrees) so they still differ in a 382 px thumbnail;
   * the yellow stays warmer than the lime player (#B8FF3D, about 83 degrees).
   */
  phaseHeat: ['#FFD84A', '#FF5A1F', '#FF2D6F'],
};

/**
 * r is the collision radius; the drawn ring is r * 2, and orbs are grabbed when they touch that ring.
 * edge: the player's centre stays this far inside the arena (ring + 4 px), in the rules and the drawing.
 */
export const PLAYER = { r: 18, speed: 430, smoothing: 14, invuln: 1.2, trail: 20, edge: 40 };

export const ORB = {
  r: 30,
  spawnEvery: 0.75,
  life: 7,
  comboWindow: 2.0,
};

export const NUMERAL = {
  baseHeight: 80,
  heightPerValue: 22,
  strokeRatio: 0.11,
  baseLife: 9,
  lifePerValue: 1.0,
  dyingSeconds: 2,
  harmlessSeconds: 0.4,
  /** A newborn numeral warms up this long before its tube is hot enough to hurt. */
  bornGrace: 0.8,
  /**
   * How hard overlapping numerals push apart: the overlap depth x separation per second, at least
   * separationMin px/s, so piles untangle within a second or two instead of riding along together.
   */
  separation: 4,
  separationMin: 60,
  /** Walls count as touching (for spawning and pushing apart) when their boxes come this close (px). */
  boxGap: 12,
  /** A new wall looks this far (px) from its orb for a spot clear of other walls before settling. */
  spreadReach: 380,
  spawnClearance: 90,
};

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'overflow.best';
