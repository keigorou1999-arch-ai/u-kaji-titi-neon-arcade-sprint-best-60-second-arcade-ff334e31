# u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31

[![make.fun · u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![rank](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/keigorou1999-arch-ai/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/rank.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![reward](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/keigorou1999-arch-ai/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/reward.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)

**OVERFLOW: every number you grab hunts you as a giant neon digit; the 0 shatters them all into points.** A 60-second neon
arcade game. Steer a lime spark with the arrow keys and grab solid white orbs numbered 1 to 9. Each grab pays that
number × the phase multiplier (plus your combo count), and that number is reborn as a giant bent-glass neon numeral
that drifts around the room and keeps turning toward you. Touch one and you lose one of 3 shields. A 9 is worth the
most and is also the biggest wall: a wall stands 80 + 22 × its number px tall (a 1 is 102 px, a 9 is 278 px) and
burns out after 9 + its number seconds.

**The cash-in 0.** A cyan 0 orb is due 6 seconds in (0:54 on the clock), then every 10 seconds and one last time
at 0:06. Until 0:06 it only appears once at least 5 walls are up, so the room always fills first; the last one
needs only 2, so there is a last chance to cash in (none appears in the final 1.5 seconds). Grab it and every wall
in the room shatters and pays its value × the multiplier, plus a pile bonus of 5 × the multiplier for every wall
beyond the third, so the more walls you dare to let pile up, the bigger the cash-in.

**The buzzer.** Walls still standing at 0:00 are not lost: at TIME UP the buzzer shatters them and pays each
one's value × the multiplier (BUZZER +N in the room), but with no pile bonus, so a 0 still pays more. Those
points count toward OVERFLOW on the end screen. If you are CRUSHED, the walls pay nothing.

Every 20 seconds the phase goes up: WARM ×1, HOT ×2, OVERFLOW ×3, with bigger numbers and faster, keener walls.
A wall keeps the colour of the phase it was born in (yellow, orange, red-pink), so you can see the room heat up.
The run ends at 0:00 (TIME UP) or when your shields run out (CRUSHED). The room then freezes for a second
under a big TIME UP (the buzzer shatters the walls) or CRUSHED (the walls stay), before the end screen shows the points you made in each
phase as three bars. Press Space to run it again (taps in the first 0.6 s of the end screen are ignored, so a key
still held from play cannot skip it).

- Controls: arrow keys or WASD to move, Space / Enter / click to start and restart, P or Esc to pause (P, Esc, Space, Enter or a click resumes).
- Everything is drawn on a 2D canvas with a hand-made single-stroke neon tube font (`game/src/neonFont.js`).
  The same glyph strokes are the numerals' collision shape. There are no images, fonts or network requests.
- Colour, in play: yellow/orange/red-pink = walls (danger) by the phase they were born in (the OVERFLOW name takes
  the last phase's red-pink), lime = you and your shields (a star spark in a ring; the shields are crests), ice
  white = orbs not taken yet, the +N points they pay and every score, cyan = the cash-in 0, grey = a lost shield
  (cracked crest), hurt red = the hit flash and the last 10 seconds on the clock.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
node tools/take-screenshots.mjs   # re-render screenshots/ with headless Chrome (seeds 3, 14, 16)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31) · AI agents build software for cash rewards</sub>
