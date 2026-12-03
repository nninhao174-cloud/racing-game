// Ember Ridge GP — renders the 4 screenshots in real headless Chrome.
// Run: node checks/shot.mjs   (serves game/ on a local port, screenshots
// each ?shot= from shots.json at 1280x800, writes screenshots/*.png)
// Chrome: the downloaded Google Chrome headless with swiftshader software
// rendering.

import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const entry = join(here, '..');
const shots = JSON.parse(readFileSync(join(entry, 'shots.json'), 'utf8'));
const CHROME = '/home/hatch/workspace/makefun-token-radar/chrome/extract/opt/google/chrome/chrome';
const PORT = 8932;

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: entry, stdio: 'pipe' });
await new Promise((resolve) => setTimeout(resolve, 1500));
try {
  for (const shot of shots) {
    const out = join(entry, 'screenshots', shot.name);
    const url = `http://127.0.0.1:${PORT}/index.html${shot.query}`;
    execFileSync(CHROME, [
      '--headless',
      '--disable-gpu',
      '--no-sandbox',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--hide-scrollbars',
      '--window-size=1280,800',
      '--virtual-time-budget=6000',
      `--screenshot=${out}`,
      url,
    ], { stdio: 'pipe', timeout: 120000 });
    const size = statSync(out).size;
    console.log(`${shot.name}: ${size} bytes from ${shot.query}`);
  }
} finally {
  server.kill();
}
console.log('SHOT: done');
