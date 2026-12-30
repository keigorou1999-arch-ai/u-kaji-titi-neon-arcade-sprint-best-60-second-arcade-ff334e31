// Run sounds, oscillators only (no files): grab pitch rises 1..9, a hit thuds, each phase rings
// higher, the 0 cash-in plays one arpeggio step per wall it shatters, TIME UP rises, CRUSHED falls.
// Every method is a safe no-op until unlock() has resumed the AudioContext from a user gesture.

const MASTER_GAIN = 0.18;

export function createSound() {
  let ac = null;
  let master = null;
  let ready = false;

  function unlock() {
    try {
      if (!ac) {
        const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!Ctor) return;
        ac = new Ctor();
        master = ac.createGain();
        master.gain.value = MASTER_GAIN;
        master.connect(ac.destination);
      }
      if (ac.state === 'suspended' && ac.resume) ac.resume().catch(() => {});
      ready = true;
    } catch (e) {
      ready = false;
    }
  }

  function live() {
    return ready && ac && master && ac.state !== 'closed';
  }

  /** One enveloped oscillator note. `glide` optionally slides to another frequency. */
  function note(freq, start, dur, { type = 'sine', vol = 0.6, glide = 0, attack = 0.005 } = {}) {
    const t0 = ac.currentTime + start;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, glide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function safe(fn) {
    return (...args) => {
      if (!live()) return;
      try {
        fn(...args);
      } catch (e) {
        /* audio must never break the game */
      }
    };
  }

  return {
    unlock,
    grab: safe((value) => {
      const v = Math.max(1, Math.min(9, Number(value) || 1));
      const f = 440 * Math.pow(2, (v - 1) / 6); // rises an octave+ from 1 to 9
      note(f, 0, 0.09, { type: 'square', vol: 0.22 });
      note(f * 1.5, 0.04, 0.12, { type: 'triangle', vol: 0.35 });
    }),
    hit: safe(() => {
      note(110, 0, 0.32, { type: 'sawtooth', vol: 0.5, glide: 55 });
      note(73, 0, 0.36, { type: 'square', vol: 0.3, glide: 40 });
    }),
    phase: safe((index) => {
      const base = 330 * Math.pow(2, (Number(index) || 0) / 4);
      note(base, 0, 0.14, { type: 'triangle', vol: 0.5 });
      note(base * 1.5, 0.13, 0.24, { type: 'triangle', vol: 0.55 });
    }),
    /** Cash-in: a rising arpeggio, one step per wall shattered (capped so a full room stays short). */
    cashIn: safe((walls) => {
      const n = Math.max(1, Math.min(8, Number(walls) || 1));
      for (let i = 0; i < n; i++) note(523 * Math.pow(2, i / 5), i * 0.045, 0.12, { type: 'triangle', vol: 0.32 });
      note(1046, n * 0.045, 0.3, { type: 'sine', vol: 0.4 });
    }),
    expire: safe(() => {
      note(1760, 0, 0.18, { type: 'sine', vol: 0.18, glide: 1500 });
    }),
    over: safe((reason) => {
      const seq = reason === 'time' ? [392, 523, 784] : [392, 294, 196];
      const type = reason === 'time' ? 'triangle' : 'sawtooth';
      seq.forEach((f, i) => note(f, i * 0.16, i === 2 ? 0.5 : 0.18, { type, vol: 0.4 }));
    }),
    tick: safe(() => {
      note(2200, 0, 0.03, { type: 'square', vol: 0.08 });
    }),
  };
}
