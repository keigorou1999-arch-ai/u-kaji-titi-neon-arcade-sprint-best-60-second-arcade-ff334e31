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
