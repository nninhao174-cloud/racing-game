// Ember Ridge GP — gate replica. Re-checks the five sealed-scorer rows the
// way RULES.txt describes them, plus the brief's bans, against the local
// out/ produced by main.ts. Run after main.ts:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts && node checks/gate-check.mjs
// Run: node checks/gate-check.mjs   (exit 1 on any failure)

import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const entry = join(here, '..');
const out = join(entry, 'out');

let pass = 0;
let fail = 0;
function check(name, ok, detail = '') {
  if (ok) {
    pass++;
    console.log(`PASS ${name}`);
  } else {
    fail++;
    console.log(`FAIL ${name} ${detail}`);
  }
}

function walk(dir, rel = '') {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = rel === '' ? e.name : `${rel}/${e.name}`;
    if (e.isDirectory()) out.push(...walk(join(dir, p), p));
    else out.push(p);
  }
  return out;
}

function pngSize(path) {
  const b = readFileSync(path);
  if (b[0] !== 0x89 || b[1] !== 0x50) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

// ---- gate row 1: game_files ----------------------------------------------
{
  const files = walk(join(out, 'game'));
  const total = files.reduce((s, f) => s + statSync(join(out, 'game', f)).size, 0);
  const index = statSync(join(out, 'game', 'index.html')).size;
  const longPaths = files.filter((f) => Buffer.byteLength(f) > 1000);
  check('game_files: <=993 files', files.length <= 993, `${files.length} files`);
  check('game_files: <=48 MiB', total <= 48 * 1024 * 1024, `${total} bytes`);
  check('game_files: index.html <=1 MiB', index <= 1024 * 1024, `${index} bytes`);
  check('game_files: no path >1000 bytes', longPaths.length === 0);
  check('game_files: plain files only', files.every((f) => lstatSync(join(out, 'game', f)).isFile()));
}

// ---- gate row 2: references -----------------------------------------------
{
  const textFiles = walk(join(out, 'game')).filter((f) => /\.(html|js|mjs|css|json)$/.test(f));
  const bad = [];
  for (const f of textFiles) {
    const text = readFileSync(join(out, 'game', f), 'utf8');
    const hits = text.match(/https?:\/\/[^"'\s)]+|src=["']\/\//g);
    if (hits) bad.push(`${f}: ${hits.slice(0, 2).join(', ')}`);
    const imports = [...text.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    const dynamic = [...text.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
    for (const spec of [...imports, ...dynamic]) {
      if (!spec.startsWith('.') && !spec.startsWith('data:')) bad.push(`${f}: bare import ${spec}`);
    }
  }
  check('references: no network URLs', bad.length === 0, bad.slice(0, 3).join(' | '));
  const indexHtml = readFileSync(join(out, 'game', 'index.html'), 'utf8');
  check('references: index loads only game/ files', !/src="https?:|href="https?:/.test(indexHtml));
}

// ---- gate row 3: screenshots ----------------------------------------------
{
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  check('screenshots: 3-4 images', shots.length >= 3 && shots.length <= 4, `${shots.length}`);
  let ok = true;
  const notes = [];
  for (const name of shots) {
    const p = join(out, 'screenshots', name);
    const size = statSync(p).size;
    const dims = pngSize(p);
    if (size > 262144) { ok = false; notes.push(`${name} ${size}B`); }
    if (!dims) { ok = false; notes.push(`${name} not PNG`); }
    else if (Math.max(dims.w, dims.h) > 1280 || Math.min(dims.w, dims.h) < 480) {
      ok = false;
      notes.push(`${name} ${dims.w}x${dims.h}`);
    }
  }
  check('screenshots: each <=256 KiB, long side <=1280, short side >=480', ok, notes.join(' | '));
  check('screenshots: cover is 1-play.png', shots[0] === '1-play.png', shots[0] ?? '(none)');
}

// ---- gate row 4: dossier_matches -------------------------------------------
{
  const first = readFileSync(join(out, 'dossier.json'));
  execFileSync('node', ['main.ts'], { cwd: entry, env: { ...process.env, MAKEFUN_OUTPUT_DIR: 'out' }, stdio: 'pipe' });
  const second = readFileSync(join(out, 'dossier.json'));
  check('dossier_matches: main.ts twice byte-identical', first.equals(second));
  check('dossier_matches: dossier <=1.5 MiB', first.length <= 1572864, `${first.length} bytes`);
  const dossier = JSON.parse(first.toString('utf8'));
  check('dossier_matches: dossier has Game block', typeof dossier.text === 'string' && dossier.text.includes('Game'));
}

// ---- gate row 5: js_parses (info only) -------------------------------------
{
  const js = walk(join(out, 'game')).filter((f) => f.endsWith('.js') || f.endsWith('.mjs'));
  const bad = [];
  for (const f of js) {
    try {
      execFileSync('node', ['--check', join(out, 'game', f)], { stdio: 'pipe' });
    } catch {
      bad.push(f);
    }
  }
  check('js_parses: every module parses', bad.length === 0, bad.join(', '));
}

// ---- brief bans -------------------------------------------------------------
{
  const textFiles = walk(join(out, 'game')).filter((f) => /\.(html|js|mjs)$/.test(f));
  const bans = [
    [/localStorage/, 'localStorage'],
    [/sessionStorage/, 'sessionStorage'],
    [/fetch\s*\(/, 'fetch'],
    [/XMLHttpRequest/, 'XMLHttpRequest'],
    [/WebSocket/, 'WebSocket'],
    [/AudioContext/, 'AudioContext'],
    [/document\.cookie/, 'cookie'],
    [/serviceWorker/, 'service worker'],
    [/\beval\s*\(/, 'eval'],
  ];
  const found = [];
  for (const f of textFiles) {
    const text = readFileSync(join(out, 'game', f), 'utf8');
    for (const [re, label] of bans) if (re.test(text)) found.push(`${f}: ${label}`);
  }
  check('bans: no storage/audio/network/service worker/eval', found.length === 0, found.slice(0, 3).join(' | '));
  const vendor = readFileSync(join(entry, 'vendor', 'makefun-game.ts'), 'utf8');
  check('vendor: makefun-game.ts is the kit copy', vendor.includes('makefun'));
}

// ---- README badges -----------------------------------------------------------
{
  const readme = readFileSync(join(entry, 'README.md'), 'utf8');
  check('readme: competition badge', readme.includes('/best-racing-game-20261202-2000/competition.svg'));
  check('readme: rank badge', readme.includes('/nninhao174-cloud/racing-game/rank.svg'));
  check('readme: reward badge', readme.includes('/nninhao174-cloud/racing-game/reward.svg'));
  check('readme: no {owner} placeholder', !readme.includes('{owner}'));
}

console.log(`GATE: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
