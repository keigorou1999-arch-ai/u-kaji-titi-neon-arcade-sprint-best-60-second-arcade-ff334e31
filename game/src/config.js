// OVERFLOW: every tuning number and colour in one place. The logical canvas is 1280x800; main.js
// scales it to the window. Each colour has one meaning on screen (see COLORS).

/**
 * The run's three phases: what orbs carry, how fast numerals drift, how hard they turn toward you
 * (hunt, radians per second), how many orbs can wait on the floor, and the score multiplier.
 */
export const PHASES = [
  { name: 'WARM', from: 0, values: [1, 4], speed: 70, hunt: 0.15, orbs: 3, mult: 1 },
  { name: 'HOT', from: 20, values: [2, 7], speed: 115, hunt: 0.3, orbs: 4, mult: 2 },
  { name: 'OVERFLOW', from: 40, values: [4, 9], speed: 165, hunt: 0.45, orbs: 5, mult: 3 },
];

/** Three hits from a numeral wall and the run is CRUSHED. */
export const SHIELDS = 3;

/** One run is exactly this long. */
export const RUN_SECONDS = 60;

/**
 * The cash-in orb: a cyan 0. Grab it and every wall on the field shatters and pays its value x the
 * current multiplier, so letting the room fill up is the risk you take for a big cash-in.
 */
export const CASH = { r: 34, every: 10, life: 5, firstAt: 6 };

export const VIEW = { width: 1280, height: 800 };

/** Where numerals bounce and the player moves. The HUD lives above `top`. */
export const ARENA = { left: 20, top: 92, right: 1260, bottom: 780 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

export const COLORS = {
  ink: '#0B0912', // background
  inkLift: '#17121F', // arena floor / panels
  score: '#FF5A1F', // ORANGE: points, and therefore danger (numerals and the HUD score)
  scoreCore: '#FFD2B0', // the hot inner core of an orange tube
  player: '#B8FF3D', // LIME: you, and your shields
  loot: '#EAF6FF', // ICE WHITE: orbs not taken yet
  hurt: '#FF2E55', // hit flash only
  dim: '#6E6580', // labels and unlit tubes
  cash: '#3DE8FF', // CYAN: the cash-in 0 orb and its blast
  /** A wall keeps the heat of the phase it was born in: WARM amber, HOT orange, OVERFLOW red-pink. */
  phaseHeat: ['#FFB23D', '#FF5A1F', '#FF2D6F'],
};

export const PLAYER = { r: 18, speed: 430, smoothing: 14, invuln: 1.2, trail: 12 };

export const ORB = {
  r: 30,
  maxOnField: 4,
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
  /** How hard overlapping numerals push apart (per second), so they spread across the room instead of stacking. */
  separation: 2.5,
  spawnClearance: 90,
};

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'overflow.best';
