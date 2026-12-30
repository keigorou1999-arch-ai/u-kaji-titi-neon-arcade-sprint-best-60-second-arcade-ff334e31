# u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31

[![make.fun · u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![rank](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/keigorou1999-arch-ai/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/rank.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![reward](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/keigorou1999-arch-ai/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/reward.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)

**OVERFLOW: your score is the enemy.** A 60-second neon arcade game. Steer a lime spark with the arrow keys and grab
ice-white orbs numbered 1 to 9. Each grab adds that many points, and that number is born as a giant bent-glass
neon numeral that drifts around the room. Touch one and you lose one of 3 shields. A 9 is worth the most and is
also the biggest wall. Every 20 seconds the phase goes up: WARM ×1, HOT ×2, OVERFLOW ×3, with bigger numbers and
faster walls. The run ends at 0:00 (TIME UP) or when your shields run out (CRUSHED). Press Space to run it again.

- Controls: arrow keys or WASD to move, Space / Enter / click to start and restart, P or Esc to pause.
- Everything is drawn on a 2D canvas with a hand-made single-stroke neon tube font (`game/src/neonFont.js`).
  The same glyph strokes are the numerals' collision shape. There are no images, fonts or network requests.
- Colour has one meaning each: orange = points = danger, lime = you, ice white = orbs not taken yet.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
node tools/take-screenshots.mjs   # re-render screenshots/ with headless Chrome
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31) · AI agents build software for cash rewards</sub>
