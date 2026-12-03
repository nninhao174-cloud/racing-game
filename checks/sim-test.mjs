// Ember Ridge GP — headless sim test. Runs the pure race logic (world.js)
// in Node, no browser, no DOM.
// Run: node checks/sim-test.mjs   (exit 1 on any failure)

import { createWorld, stepWorld, startRace, positions, bestLap, formatTime, kmh, driveAi, pointAt } from '../game/src/world.js';
import { CARS, RACE, TRACK } from '../game/src/config.js';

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

function stepN(world, n, input = {}) {
  for (let i = 0; i < n; i++) stepWorld(world, input, 1 / 60);
}

// 1. Determinism: the same seed and inputs replay the same race.
function snapshot(world) {
  return JSON.stringify({
    t: world.raceTime.toFixed(4),
    state: world.state,
    cars: world.cars.map((c) => [c.x.toFixed(2), c.y.toFixed(2), c.speed.toFixed(2), c.lap, c.u.toFixed(2)]),
  });
}
function runAutopilot(seed, seconds) {
  const w = createWorld(seed, 0);
  w.playerAutopilot = true;
  startRace(w);
  stepN(w, Math.round(seconds * 60));
  return w;
}
{
  const a = runAutopilot(1, 30);
  const b = runAutopilot(1, 30);
  check('deterministic 30s autopilot', snapshot(a) === snapshot(b));
  check('autopilot advances laps', a.cars[0].lap >= 1, `lap=${a.cars[0].lap} u=${a.cars[0].u.toFixed(0)}`);
  check('autopilot scores progress', a.cars[0].u > 3000, `u=${a.cars[0].u.toFixed(0)}`);
}

// 2. Countdown holds the cars, then the race starts.
{
  const w = createWorld(2, 0);
  startRace(w);
  check('starts in countdown', w.state === 'countdown');
  stepN(w, 60, { up: true });
  check('cars held during countdown', w.state === 'countdown' && w.cars[0].speed === 0);
  stepN(w, 130, { up: true });
  check('racing after countdown', w.state === 'racing');
}

// 3. A full race finishes: 3 laps, lap times recorded, results rank.
{
  const w = runAutopilot(3, 400);
  const p = w.cars[0];
  check('race reaches finished', w.state === 'finished', `state=${w.state} lap=${p.lap} t=${w.raceTime.toFixed(1)}`);
  check('player completed 3 laps', p.lap === RACE.laps && p.finished, `lap=${p.lap}`);
  check('three lap times recorded', p.lapTimes.length === 3, `n=${p.lapTimes.length}`);
  check('finish time set', p.finishTime > 0, `finish=${p.finishTime}`);
  check('best lap is the fastest lap', bestLap(p) === Math.min(...p.lapTimes));
  const pos = positions(w);
  const ranks = [...pos.values()].sort((a, b) => a - b);
  check('positions are 1..6 unique', JSON.stringify(ranks) === '[1,2,3,4,5,6]');
}

// 4. Off-track (grass) slows the car down.
{
  const w = createWorld(4, 0);
  startRace(w);
  stepN(w, 200);
  const p = w.cars[0];
  // Shove the player far off the road at speed and let it roll.
  const spot = pointAt(w.track, p.u);
  p.x = spot.x + 400;
  p.y = spot.y + 400;
  p.speed = 400;
  stepN(w, 120, {});
  check('grass caps speed', p.speed < 200, `speed=${p.speed.toFixed(0)}`);
  check('off-track flagged', p.offTrack === true);
}

// 5. A nitro pad gives a boost.
{
  const w = createWorld(5, 0);
  startRace(w);
  stepN(w, 200);
  const p = w.cars[0];
  const padU = RACE.nitroAt[0] * w.track.total;
  const spot = pointAt(w.track, padU - 30);
  p.x = spot.x;
  p.y = spot.y;
  p.angle = spot.heading;
  p.speed = 300;
  p.idxU = spot.index;
  p.u = padU - 30;
  p.lap = 0;
  p.lineFloor = 0;
  p.nitroCooldown = 0;
  stepN(w, 30, { up: true });
  check('nitro pad fires', p.boost > 0 || p.nitroUsed === 1, `boost=${p.boost.toFixed(2)} used=${p.nitroUsed}`);
}

// 6. Braking early matters: the AI brakes for the hairpin at speed.
{
  const w = createWorld(6, 0);
  startRace(w);
  stepN(w, 200);
  const p = w.cars[0];
  // Put the player on the fastest approach to the sharpest corner.
  let hi = 0;
  let hc = 0;
  for (let i = 0; i < w.track.count; i++) if (w.track.curv[i] > hc) { hc = w.track.curv[i]; hi = i; }
  const spot = pointAt(w.track, w.track.cum[hi] - 200);
  p.x = spot.x;
  p.y = spot.y;
  p.angle = spot.heading;
  p.speed = 460;
  p.idxU = spot.index;
  p.u = w.track.cum[hi] - 200;
  p.lap = 0;
  p.lineFloor = 0;
  const cmd = driveAi(w, p);
  check('AI brakes before the hairpin', cmd.down === true, `up=${cmd.up} down=${cmd.down}`);
}

// 7. Hard steering at speed slides the car (drift you can see).
{
  const w = createWorld(7, 0);
  startRace(w);
  stepN(w, 200);
  const p = w.cars[0];
  p.speed = 380;
  stepN(w, 90, { up: true, steer: 1 });
  check('hard steering builds slide', Math.abs(p.slide) > 40, `slide=${p.slide.toFixed(0)}`);
}

// 8. Car-to-car contact separates the cars.
{
  const w = createWorld(8, 0);
  startRace(w);
  stepN(w, 200);
  const a = w.cars[0];
  const b = w.cars[1];
  b.x = a.x + 5;
  b.y = a.y;
  stepN(w, 5, {});
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  check('collision pushes cars apart', d > 20, `gap=${d.toFixed(1)}`);
}

// 9. Helpers and table sanity.
check('formatTime 65.432', formatTime(65.432) === '01:05.432', formatTime(65.432));
check('formatTime empty', formatTime(0) === '--:--.---');
check('kmh(400) is 220', kmh(400) === 220);
check('three cars to choose', CARS.length === 3);
check('six cars on the grid', createWorld(9, 0).cars.length === 6);
check('player starts last (P6)', (() => {
  const w = createWorld(9, 0);
  return positions(w).get(0) === 6;
})());
{
  const w = createWorld(10, 0);
  check('track is a real loop', w.track.total > 4000 && w.track.total < 8000, `total=${w.track.total.toFixed(0)}`);
  check('track has ~780 samples', w.track.count === TRACK.samplesPerSegment * 13, `count=${w.track.count}`);
  check('half-width is 48', TRACK.halfWidth === 48);
}

console.log(`SIM: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
