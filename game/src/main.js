// Ember Ridge GP — boot, game loop and screens. The world (world.js) owns
// the race; this file owns the DOM around it: title and car select,
// countdown, HUD pills, pause and results. Keyboard and mouse both work.

import { CARS, RACE } from './config.js';
import { createWorld, stepWorld, startRace, positions, bestLap, formatTime, kmh } from './world.js';
import { createInput, attachInput, attachPointerSteering } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1');
const shotName = params.get('shot') || '';
const shotMode = shotName !== '';

let carIndex = 0;
let world = createWorld(seed, carIndex);
let screen = 'title'; // title | countdown | racing | paused | finished
let pausedFrom = 'racing';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const input = createInput();

const el = (id) => document.getElementById(id);
const hud = el('hud');
const lapPill = el('lap');
const timePill = el('time');
const posPill = el('pos');
const speedBox = el('speed');
const speedNum = el('speed-num');
const boostBar = el('boost-bar');
const countEl = el('countdown');
const panel = el('panel');

function carCard(c, i, selected) {
  const stat = (label, v) => {
    const pct = Math.round(v * 100);
    return `<div class="stat"><span>${label}</span><div class="bar"><i style="width:${pct}%"></i></div></div>`;
  };
  return `<button class="car${selected ? ' sel' : ''}" data-car="${i}" style="--car:${c.color}">
    <b>${c.name}</b>
    <span class="sil">${c.silhouette}</span>
    ${stat('TOP SPEED', c.topSpeed / 520)}
    ${stat('ACCEL', c.accel / 300)}
    ${stat('GRIP', c.grip / 4)}
    <em>${c.blurb}</em>
  </button>`;
}

function showTitle() {
  screen = 'title';
  world.state = 'title';
  panel.classList.remove('hidden');
  panel.innerHTML = `<div class="card">
    <h1>EMBER RIDGE <span>GP</span></h1>
    <p class="tag">Three laps. Six cars. One hairpin that punishes late braking.</p>
    <div class="cars">${CARS.map((c, i) => carCard(c, i, i === carIndex)).join('')}</div>
    <button id="start-btn" class="big">START RACE</button>
    <p class="keys">Drive: <b>WASD / arrows</b> or hold the <b>mouse</b> on the road to steer &middot;
    <b>P</b> pause &middot; <b>R</b> restart &middot; <b>1/2/3</b> pick a car</p>
    <p class="keys dim">Nitro pads glow cyan on the racing line. Brake early for the hairpin — the field stays close.</p>
  </div>`;
  panel.querySelectorAll('.car').forEach((b) => {
    b.addEventListener('click', () => {
      carIndex = Number(b.dataset.car);
      world = createWorld(seed, carIndex);
      showTitle();
    });
  });
  el('start-btn').addEventListener('click', beginRace);
}

function beginRace() {
  world = createWorld(seed, carIndex);
  startRace(world);
  screen = 'countdown';
  panel.classList.add('hidden');
  hud.classList.remove('hidden');
  speedBox.classList.remove('hidden');
}

function showResults() {
  screen = 'finished';
  const pos = positions(world);
  const player = world.cars[0];
  const p = pos.get(0);
  const rows = [...world.cars]
    .sort((a, b) => (a.finishTime || 999) - (b.finishTime || 999))
    .map((c) => {
      const cp = pos.get(c.id);
      return `<tr class="${c.isPlayer ? 'me' : ''}"><td>${cp}</td><td style="color:${c.color}">&#9679; ${c.name}</td><td>${formatTime(c.finishTime)}</td><td>${formatTime(bestLap(c))}</td></tr>`;
    })
    .join('');
  panel.classList.remove('hidden');
  panel.innerHTML = `<div class="card">
    <h1>${p === 1 ? 'YOU WIN' : `P${p} — RACE OVER`}</h1>
    <p class="tag">Ember Ridge GP &middot; ${RACE.laps} laps &middot; your best lap ${formatTime(bestLap(player))}</p>
    <table class="results"><tr><th>POS</th><th>DRIVER</th><th>TOTAL</th><th>BEST LAP</th></tr>${rows}</table>
    <p class="keys">Lap times: ${player.lapTimes.map(formatTime).join(' &nbsp;·&nbsp; ')}</p>
    <button id="again-btn" class="big">RACE AGAIN (R)</button>
  </div>`;
  el('again-btn').addEventListener('click', () => {
    showTitle();
  });
}

function togglePause() {
  if (screen === 'racing') {
    pausedFrom = 'racing';
    screen = 'paused';
    panel.classList.remove('hidden');
    panel.innerHTML = `<div class="card"><h1>PAUSED</h1>
      <p class="tag">Lap ${Math.min(RACE.laps, world.cars[0].lap + 1)} of ${RACE.laps} &middot; ${formatTime(world.raceTime)}</p>
      <button id="resume-btn" class="big">RESUME (P)</button></div>`;
    el('resume-btn').addEventListener('click', togglePause);
  } else if (screen === 'paused') {
    screen = pausedFrom;
    panel.classList.add('hidden');
  }
}

attachInput(input, (action) => {
  if (action === 'confirm') {
    if (screen === 'title') beginRace();
    else if (screen === 'finished') showTitle();
  } else if (action === 'pause') {
    if (screen === 'racing' || screen === 'paused') togglePause();
  } else if (action === 'restart') {
    if (screen === 'racing' || screen === 'paused' || screen === 'finished') showTitle();
  }
});
attachPointerSteering(input, canvas, () => world.cars[0]);

window.addEventListener('keydown', (e) => {
  if (screen === 'title' && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
    carIndex = Number(e.code.slice(-1)) - 1;
    world = createWorld(seed, carIndex);
    showTitle();
  }
});

function updateHud() {
  const player = world.cars[0];
  const pos = positions(world);
  const lap = Math.min(RACE.laps, player.lap + 1);
  lapPill.textContent = player.finished ? `FINISHED` : `LAP ${lap}/${RACE.laps}`;
  timePill.textContent = formatTime(world.raceTime);
  posPill.textContent = `P${pos.get(0)}/6`;
  speedNum.textContent = String(kmh(player.speed));
  boostBar.style.width = `${player.boost > 0 ? (player.boost / RACE.nitroSeconds) * 100 : 0}%`;
  speedBox.classList.toggle('boosting', player.boost > 0);
  if (world.state === 'countdown') {
    const n = Math.ceil(world.countdown);
    countEl.textContent = n > 0 ? String(n) : 'GO!';
    countEl.classList.remove('hidden');
  } else {
    countEl.classList.add('hidden');
  }
}

// ---- loop ----------------------------------------------------------------

let last = performance.now();
let acc = 0;
let frames = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!shotMode) {
    acc += dt;
    while (acc >= 1 / 60) {
      if (screen === 'countdown' || screen === 'racing') {
        stepWorld(world, input, 1 / 60);
        if (world.state === 'racing' && screen === 'countdown') screen = 'racing';
        if (world.state === 'finished' && screen === 'racing') showResults();
      }
      acc -= 1 / 60;
    }
  }
  const view = { width: window.innerWidth, height: window.innerHeight };
  renderer.draw(world, view);
  if (screen === 'racing' || screen === 'countdown') updateHud();
  frames++;
  if (shotMode && frames >= 2) window.__shotReady = true;
  requestAnimationFrame(frame);
}

if (shotMode) {
  stageShot(world, shotName);
  screen = world.state === 'finished' ? 'finished' : world.state === 'racing' ? 'racing' : 'title';
  if (world.state === 'racing' || world.state === 'countdown') {
    // Race shots show the live HUD; title and results shots hide it so the
    // stale pills never contradict the panel.
    hud.classList.remove('hidden');
    speedBox.classList.remove('hidden');
    updateHud();
  }
  if (world.state === 'finished') {
    // Results panel over the staged finish, same as a real race end.
    showResults();
  } else if (world.state === 'title') {
    showTitle();
  }
} else {
  showTitle();
}
requestAnimationFrame(frame);
