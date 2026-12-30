// OVERFLOW neon lettering: a single-stroke "bent glass tube" font, like a hand-bent neon sign.
// Every glyph is a few polylines in unit space (height 1, y down, x 0..width). Curves are arcs and
// bezier bends sampled into points, so the same data drives drawing and collision segments.

export const GLYPH_ASPECT = 0.62;

const SPACE_WIDTH = 0.4;
const DIGIT_WIDTH = 0.58; // tabular digits: a changing score never jitters
const T = 0.05; // top of the tube centre line
const B = 0.95; // bottom of the tube centre line

// ---------------------------------------------------------------- shape helpers (unit space)

/** Elliptical arc, angles in degrees, y down (90 = bottom, 270/-90 = top). n segments. */
function arc(cx, cy, rx, ry, a0, a1, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return pts;
}

/** Cubic bezier sampled into n segments. */
function bez(p0, p1, p2, p3, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    pts.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
  }
  return pts;
}

/** Join point runs into one polyline, dropping a point that repeats the previous one. */
function join(...runs) {
  const out = [];
  for (const run of runs) {
    for (const p of run) {
      const last = out[out.length - 1];
      if (last && Math.abs(last[0] - p[0]) < 1e-4 && Math.abs(last[1] - p[1]) < 1e-4) continue;
      out.push(p);
    }
  }
  return out;
}

/** A dot: a very short tube; round caps make it a bead of glass. */
function dot(x, y) {
  return [
    [x, y - 0.012],
    [x, y + 0.012],
  ];
}

function rot180(polys, w) {
  return polys.map((pl) => pl.map(([x, y]) => [w - x, 1 - y]));
}

// ---------------------------------------------------------------- glyph table

const RAW = {};

function def(ch, width, polys) {
  RAW[ch] = { width, polys };
}

// Digits: drawn huge, so curves get the most points.
const DW = DIGIT_WIDTH;

// 0: a tall oval tube, slightly narrower than O.
def('0', DW, [arc(0.29, 0.5, 0.19, 0.45, -90, 270, 24)]);

// 1: a stem with a curled flag at the top.
def('1', DW, [join(bez([0.1, 0.27], [0.2, 0.22], [0.3, 0.14], [0.36, T], 5), [[0.36, B]])]);

// 2: round shoulder sweeping into a diagonal, flat base.
def('2', DW, [
  join(
    arc(0.29, 0.28, 0.225, 0.23, 195, 360, 9),
    bez([0.515, 0.28], [0.515, 0.47], [0.3, 0.6], [0.06, B], 5),
    [[0.54, B]],
  ),
]);

// 3: sign-maker flat top kinked into a big round belly.
def('3', DW, [
  join(
    [
      [0.07, T],
      [0.5, T],
    ],
    [[0.25, 0.4]],
    bez([0.25, 0.4], [0.33, 0.39], [0.4, 0.4], [0.44, 0.42], 2),
    arc(0.29, 0.685, 0.245, 0.265, -60, 152, 14),
  ),
]);

// 4: open at the top, the diagonal never touches the stem.
def('4', DW, [
  [
    [0.36, T],
    [0.05, 0.67],
    [0.56, 0.67],
  ],
  [
    [0.41, 0.33],
    [0.41, B],
  ],
]);

// 5: flat cap, short drop, then the belly.
def('5', DW, [
  join(
    [
      [0.52, T],
      [0.12, T],
      [0.09, 0.47],
    ],
    bez([0.09, 0.47], [0.2, 0.41], [0.3, 0.4], [0.36, 0.41], 2),
    arc(0.29, 0.69, 0.245, 0.26, -74, 152, 14),
  ),
]);

// 6: a swooping stem curling into a closed bottom loop.
const SIX = [
  join(
    bez([0.48, 0.08], [0.24, 0.12], [0.06, 0.34], [0.06, 0.69], 7),
    arc(0.295, 0.69, 0.235, 0.26, 180, -180, 18),
  ),
];
def('6', DW, SIX);

// 7: little serif drop on the left of the cap, gently bowed leg.
def('7', DW, [
  join(
    [
      [0.06, 0.16],
      [0.06, T],
      [0.54, T],
    ],
    bez([0.54, T], [0.4, 0.3], [0.27, 0.58], [0.25, B], 6),
  ),
]);

// 8: small loop on a bigger loop.
def('8', DW, [arc(0.29, 0.265, 0.195, 0.215, 90, 450, 14), arc(0.29, 0.71, 0.24, 0.24, -90, 270, 18)]);

// 9: the 6 turned over.
def('9', DW, rot180(SIX, DW));

// Letters
def('A', 0.62, [
  join([
    [0.04, B],
    [0.31, T],
    [0.58, B],
  ]),
  [
    [0.14, 0.64],
    [0.48, 0.64],
  ],
]);

def('B', 0.58, [
  join(
    [
      [0.08, B],
      [0.08, T],
      [0.28, T],
    ],
    arc(0.28, 0.265, 0.2, 0.215, -90, 90, 8),
    [[0.08, 0.48]],
  ),
  join([[0.28, 0.48]], arc(0.3, 0.715, 0.23, 0.235, -90, 90, 9), [[0.08, B]]),
]);

def('C', 0.6, [arc(0.33, 0.5, 0.28, 0.45, -42, -318, 18)]);

def('D', 0.6, [join([[0.08, T]], arc(0.24, 0.5, 0.31, 0.45, -90, 90, 14), [[0.08, B], [0.08, T]])]);

def('E', 0.54, [
  [
    [0.5, T],
    [0.08, T],
    [0.08, B],
    [0.5, B],
  ],
  [
    [0.08, 0.49],
    [0.4, 0.49],
  ],
]);

def('F', 0.52, [
  [
    [0.5, T],
    [0.08, T],
    [0.08, B],
  ],
  [
    [0.08, 0.49],
    [0.4, 0.49],
  ],
]);

def('G', 0.62, [
  join(arc(0.33, 0.5, 0.28, 0.45, -42, -360, 19), [
    [0.61, 0.56],
    [0.36, 0.56],
  ]),
]);

def('H', 0.6, [
  [
    [0.08, T],
    [0.08, B],
  ],
  [
    [0.52, T],
    [0.52, B],
  ],
  [
    [0.08, 0.49],
    [0.52, 0.49],
  ],
]);

def('I', 0.38, [
  [
    [0.05, T],
    [0.33, T],
  ],
  [
    [0.19, T],
    [0.19, B],
  ],
  [
    [0.05, B],
    [0.33, B],
  ],
]);

def('J', 0.52, [join([[0.2, T], [0.44, T], [0.44, 0.7]], arc(0.255, 0.7, 0.185, 0.25, 0, 180, 9))]);

def('K', 0.58, [
  [
    [0.08, T],
    [0.08, B],
  ],
  [
    [0.54, T],
    [0.08, 0.6],
  ],
  [
    [0.25, 0.4],
    [0.56, B],
  ],
]);

def('L', 0.52, [
  [
    [0.08, T],
    [0.08, B],
    [0.5, B],
  ],
]);

def('M', 0.62, [
  [
    [0.05, B],
    [0.07, T],
    [0.31, 0.62],
    [0.55, T],
    [0.57, B],
  ],
]);

def('N', 0.6, [
  [
    [0.08, B],
    [0.08, T],
    [0.52, B],
    [0.52, T],
  ],
]);

def('O', 0.62, [arc(0.31, 0.5, 0.285, 0.44, -90, 270, 24)]);

def('P', 0.56, [
  join(
    [
      [0.08, B],
      [0.08, T],
      [0.29, T],
    ],
    arc(0.29, 0.29, 0.22, 0.24, -90, 90, 9),
    [[0.08, 0.53]],
  ),
]);

def('Q', 0.62, [
  arc(0.31, 0.5, 0.285, 0.44, -90, 270, 24),
  [
    [0.38, 0.7],
    [0.6, 0.97],
  ],
]);

def('R', 0.58, [
  join(
    [
      [0.08, B],
      [0.08, T],
      [0.29, T],
    ],
    arc(0.29, 0.29, 0.22, 0.24, -90, 90, 9),
    [[0.08, 0.53]],
  ),
  [
    [0.29, 0.53],
    [0.54, B],
  ],
]);

def('S', 0.58, [join(arc(0.29, 0.275, 0.215, 0.225, -25, -270, 11), arc(0.29, 0.725, 0.235, 0.225, -90, 155, 12))]);

def('T', 0.6, [
  [
    [0.04, T],
    [0.56, T],
  ],
  [
    [0.3, T],
    [0.3, B],
  ],
]);

def('U', 0.6, [join([[0.08, T]], arc(0.3, 0.66, 0.22, 0.29, 180, 0, 12), [[0.52, T]])]);

def('V', 0.62, [
  [
    [0.04, T],
    [0.31, B],
    [0.58, T],
  ],
]);

def('W', 0.62, [
  [
    [0.02, T],
    [0.15, B],
    [0.31, 0.38],
    [0.47, B],
    [0.6, T],
  ],
]);

def('X', 0.6, [
  [
    [0.05, T],
    [0.55, B],
  ],
  [
    [0.55, T],
    [0.05, B],
  ],
]);

def('Y', 0.62, [
  [
    [0.04, T],
    [0.31, 0.52],
    [0.58, T],
  ],
  [
    [0.31, 0.52],
    [0.31, B],
  ],
]);

def('Z', 0.58, [
  [
    [0.06, T],
    [0.52, T],
    [0.06, B],
    [0.52, B],
  ],
]);

// Punctuation
def(':', 0.2, [dot(0.1, 0.34), dot(0.1, 0.8)]);
def('.', 0.2, [dot(0.1, 0.92)]);
def('-', 0.42, [
  [
    [0.06, 0.52],
    [0.36, 0.52],
  ],
]);
def('+', 0.5, [
  [
    [0.06, 0.52],
    [0.44, 0.52],
  ],
  [
    [0.25, 0.33],
    [0.25, 0.71],
  ],
]);
// Lower-case x is the multiplier sign (x3), sitting low like a lower-case letter.
const TIMES = [
  [
    [0.07, 0.42],
    [0.39, 0.86],
  ],
  [
    [0.39, 0.42],
    [0.07, 0.86],
  ],
];
def('x', 0.46, TIMES);
def('×', 0.46, TIMES);
def('/', 0.46, [
  [
    [0.06, B],
    [0.4, T],
  ],
]);
def('!', 0.2, [
  [
    [0.1, T],
    [0.1, 0.66],
  ],
  dot(0.1, 0.92),
]);
def('?', 0.52, [
  join(arc(0.26, 0.27, 0.205, 0.22, 195, 420, 10), bez([0.36, 0.47], [0.29, 0.5], [0.26, 0.55], [0.26, 0.66], 3)),
  dot(0.26, 0.92),
]);
def("'", 0.2, [
  [
    [0.11, T],
    [0.09, 0.24],
  ],
]);
def(' ', SPACE_WIDTH, []);

// Freeze with rounded coordinates.
const GLYPHS = new Map();
for (const ch of Object.keys(RAW)) {
  const { width, polys } = RAW[ch];
  const clean = polys.map((pl) => Object.freeze(pl.map(([x, y]) => Object.freeze([Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]))));
  GLYPHS.set(ch, { width: Math.min(width, GLYPH_ASPECT), polys: Object.freeze(clean) });
}

const EMPTY = Object.freeze([]);

function lookup(ch) {
  if (ch == null) return null;
  const s = String(ch);
  return GLYPHS.get(s) || GLYPHS.get(s.toUpperCase()) || null;
}

/** Polylines of one glyph in unit space (height 1). Unknown characters give []. */
export function glyphStrokes(ch) {
  const g = lookup(ch);
  return g ? g.polys : EMPTY;
}

/** Unit width of one glyph (space = 0.4, unknown = 0). */
export function glyphWidth(ch) {
  const g = lookup(ch);
  return g ? g.width : 0;
}

// ---------------------------------------------------------------- colour helpers

const coreCache = new Map();

/** The near-white hot core tint of a colour. */
function coreTint(color) {
  let c = coreCache.get(color);
  if (c) return c;
  c = '#FFFFFF';
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color).trim());
  if (m) {
    let hex = m[1];
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    const n = parseInt(hex, 16);
    const mix = (v) => Math.round(v + (255 - v) * 0.72);
    c = `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
  }
  coreCache.set(color, c);
  return c;
}

function hash(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- drawing

function tracePolys(ctx, polys) {
  for (const pl of polys) {
    if (pl.length === 0) continue;
    ctx.moveTo(pl[0][0], pl[0][1]);
    for (let i = 1; i < pl.length; i++) ctx.lineTo(pl[i][0], pl[i][1]);
  }
}

/**
 * The three-pass lit tube (halo with blur, colour tube, hot core) over pixel-space polylines.
 * `blur` in px. Assumes ctx state is saved by the caller.
 */
function strokeLit(ctx, polys, color, width, blur, alpha, core) {
  if (polys.length === 0) return;
  ctx.beginPath();
  tracePolys(ctx, polys);
  // 1) soft halo: the only pass that pays for shadowBlur
  ctx.globalAlpha = 0.2 * alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width * 2.6;
  if (blur > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  // 2) the glass tube itself
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke();
  // 3) the hot white core
  if (core) {
    ctx.strokeStyle = coreTint(color);
    ctx.lineWidth = width * 0.38;
    ctx.stroke();
  }
}

function strokeUnlit(ctx, polys, color, width, alpha) {
  if (polys.length === 0) return;
  ctx.beginPath();
  tracePolys(ctx, polys);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.22 * alpha;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.globalAlpha = 0.12 * alpha;
  ctx.lineWidth = width * 0.38;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
}

function resolve(opts) {
  const o = opts || {};
  return {
    align: o.align || 'left',
    tracking: o.tracking ?? 0.22,
    weight: o.weight ?? 0.11,
    glow: o.glow ?? 1,
    core: o.core ?? true,
    alpha: o.alpha ?? 1,
    flicker: o.flicker ?? 0,
    seed: o.seed ?? 0,
    unlit: !!o.unlit,
  };
}

/** Pixel width of `text` at `height` with the given tracking (fraction of height). */
export function measureNeonText(text, height, opts) {
  const s = String(text ?? '');
  const tracking = (opts && opts.tracking) ?? 0.22;
  let w = 0;
  let n = 0;
  for (const ch of s) {
    w += glyphWidth(ch);
    n++;
  }
  if (n === 0) return 0;
  return (w + tracking * (n - 1)) * height;
}

/**
 * Lay out glyph tubes in pixel space, split into lit and dimmed (flickered-out) groups.
 */
function layout(text, x, y, height, o) {
  const lit = [];
  const dim = [];
  let cx = x;
  let gi = 0;
  for (const ch of String(text ?? '')) {
    const g = lookup(ch);
    if (g) {
      for (let pi = 0; pi < g.polys.length; pi++) {
        const pl = g.polys[pi];
        const px = new Array(pl.length);
        for (let k = 0; k < pl.length; k++) px[k] = [cx + pl[k][0] * height, y + pl[k][1] * height];
        if (o.flicker > 0 && hash(o.seed * 7919 + gi, pi + 1) < o.flicker * 0.7) dim.push(px);
        else lit.push(px);
      }
      cx += (g.width + o.tracking) * height;
    }
    gi++;
  }
  return { lit, dim };
}

/**
 * Draw neon text. (x, y) is the top-left (x moves with opts.align; y is always the top).
 * Returns the drawn pixel width.
 */
export function drawNeonText(ctx, text, x, y, height, color, opts) {
  const o = resolve(opts);
  const w = measureNeonText(text, height, o);
  if (w <= 0 || height <= 0) return w;
  let left = x;
  if (o.align === 'center') left = x - w / 2;
  else if (o.align === 'right') left = x - w;
  const { lit, dim } = layout(text, left, y, height, o);
  const width = height * o.weight;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (o.unlit) {
    strokeUnlit(ctx, lit.concat(dim), color, width, o.alpha);
  } else {
    if (dim.length) strokeUnlit(ctx, dim, color, width, o.alpha * 1.4);
    const blur = o.glow > 0 ? Math.min(40, height * 0.25) * o.glow : 0;
    strokeLit(ctx, lit, color, width, blur, o.alpha, o.core);
  }
  ctx.restore();
  return w;
}

/** Draw one glyph with its top-left at (x, y). Returns its pixel width. */
export function drawGlyphAt(ctx, ch, x, y, height, color, opts) {
  const o = Object.assign({}, opts, { align: 'left' });
  drawNeonText(ctx, String(ch ?? '').slice(0, 1) || '', x, y, height, color, o);
  return glyphWidth(ch) * height;
}

/**
 * The same lit-tube look for arbitrary pixel-space polylines ([[x,y],...] each).
 * `width` is the tube width in px; `glow` scales the halo blur (0 = none).
 */
export function drawNeonPath(ctx, polylines, color, width, glow = 1) {
  if (!polylines || polylines.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const blur = glow > 0 ? Math.min(40, width * 2.3) * glow : 0;
  strokeLit(ctx, polylines, color, width, blur, 1, true);
  ctx.restore();
}
