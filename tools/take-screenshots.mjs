// Renders the three judge screenshots from the game's own code with headless Chrome:
// serves game/ on a local port, opens ?shot=title|play|over, and writes 1280x800 JPEGs to screenshots/.
// Usage: node tools/take-screenshots.mjs [titleSeed] [playSeed] [overSeed] [outDir]
// (the committed shots use 3 35 35: no arguments gives exactly those). Give play and over the same
// seed: the result screen is then the very run the gameplay still was taken from, played to the end.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const [titleSeed = '3', playSeed = '35', overSeed = playSeed, outArg] = process.argv.slice(2);
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = Number(process.env.SHOT_PORT ?? 8097);
const shots = [
  ['1-title', 'title', titleSeed],
  ['2-play', 'play', playSeed],
  ['3-over', 'over', overSeed],
];

const server = spawn(process.execPath, [join(repo, 'serve.ts'), '--port', String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const outDir = outArg ?? join(repo, 'screenshots');
mkdirSync(outDir, { recursive: true });
try {
  for (const [name, scene, seed] of shots) {
    const png = join(repo, 'tools', `.${name}.png`);
    execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      '--window-size=1280,800', '--virtual-time-budget=4000', `--screenshot=${png}`,
      `http://localhost:${port}/?shot=${scene}&seed=${seed}`,
    ], { stdio: 'ignore' });
    const jpg = join(outDir, `${name}.jpg`);
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '88', png, '--out', jpg], { stdio: 'ignore' });
    rmSync(png);
    console.log(`${name}.jpg ${statSync(jpg).size} bytes`);
  }
} finally {
  server.kill();
}
