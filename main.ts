// OVERFLOW entry program (Node 22, standard library only). The game is game/: static ES modules a
// desktop browser opens offline (game/index.html), no library and no network request. This program
// copies game/ and screenshots/ to /output and writes /output/dossier.json with make.fun's vendored
// game library, unchanged. It reads nothing but this repository, so two runs write the same bytes.
//
// Local run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play: node serve.ts, then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The gate's own caps; only text_max_bytes changes the dossier's bytes. */
const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyGameAndScreenshots(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shots = join(repoDir, 'screenshots');
  if (existsSync(shots)) cpSync(shots, join(outputDir, 'screenshots'), { recursive: true });
  // The gate takes 3 or 4 images (1-title, 2-play, 3-over here); say so early if a re-render lost one.
  const images = existsSync(shots) ? readdirSync(shots).filter((name) => /\.(png|jpe?g)$/i.test(name)) : [];
  if (images.length < 3 || images.length > 4) console.error(`main.ts: screenshots/ holds ${images.length} images; the gate takes 3 or 4`);
}

function writeDossier(): void {
  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, GATE_CAPS));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    const shots = existsSync(join(outputDir, 'screenshots')) ? readdirSync(join(outputDir, 'screenshots')).join(', ') : '(none)';
    console.error(`main.ts: no dossier.json written: ${err.message}\n  screenshots/: ${shots}`);
    process.exitCode = 1;
  }
}

copyGameAndScreenshots();
writeDossier();
