// Ember Ridge GP — pure race logic. No DOM, no Math.random: the same seed
// and the same inputs always replay the same race, which is what the sim
// test checks. Fixed 1/60 s steps.
//
// The track is a closed Catmull-Rom loop sampled into ~780 points. A car
// knows where it is by the nearest sample to it, and its race progress is
// the unwrapped distance along that loop, so laps, positions and the
// finish line all fall out of one number.

import { TRACK_POINTS, TRACK, CARS, RIVALS, RACE, PHYSICS, WORLD } from './config.js';
import { mulberry32, range } from './random.js';

const TAU = Math.PI * 2;
const DT = 1 / 60;

// ---- track ---------------------------------------------------------------

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function buildTrack() {
  const pts = TRACK_POINTS.map(([x, y]) => ({ x, y }));
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < TRACK.samplesPerSegment; k++) {
      samples.push(catmullRom(p0, p1, p2, p3, k / TRACK.samplesPerSegment));
    }
  }
  const count = samples.length;
  const cum = new Array(count + 1).fill(0);
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const total = cum[count];
  // Curvature at each sample: heading change per unit length.
  const curv = new Array(count).fill(0);
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[i];
    const c = samples[(i + 1) % count];
    const h1 = Math.atan2(b.y - a.y, b.x - a.x);
    const h2 = Math.atan2(c.y - b.y, c.x - b.x);
    let dh = h2 - h1;
    while (dh > Math.PI) dh -= TAU;
    while (dh < -Math.PI) dh += TAU;
    const seg = Math.max(1, cum[i + 1] - cum[i]);
    curv[i] = Math.abs(dh) / seg;
  }
  return { samples, cum, total, curv, count, avgSeg: total / count };
}

// Point on the loop at distance s (wraps).
export function pointAt(track, s) {
  const t = ((s % track.total) + track.total) % track.total;
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid + 1] < t) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, track.count - 1);
  const a = track.samples[i];
  const b = track.samples[(i + 1) % track.count];
  const segLen = Math.max(0.001, track.cum[i + 1] - track.cum[i]);
  const f = Math.min(1, Math.max(0, (t - track.cum[i]) / segLen));
  const heading = Math.atan2(b.y - a.y, b.x - a.x);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, heading, index: i };
}

// Nearest sample to (x, y), searching a window around a hint index.
export function nearestSample(track, x, y, hint) {
  const span = 30;
  let best = hint;
  let bestD = Infinity;
  for (let d = -span; d <= span; d++) {
    const i = ((hint + d) % track.count + track.count) % track.count;
    const p = track.samples[i];
    const dx = p.x - x;
    const dy = p.y - y;
    const dist = dx * dx + dy * dy;
    if (dist < bestD) {
      bestD = dist;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

// ---- cars ----------------------------------------------------------------

function makeCar(def, index, track, rng) {
  // The player (index 0) starts at the back of the grid (P6) and fights
  // through the field; the five rivals take slots 0-4 ahead of it.
  const slot = index === 0 ? 5 : index - 1;
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  // Stagger the two columns so no two cars share a progress value.
  const back = 30 + row * 58 + (slot % 2 === 1 ? 14 : 0);
  const spot = pointAt(track, -back);
  const nx = Math.cos(spot.heading + Math.PI / 2);
  const ny = Math.sin(spot.heading + Math.PI / 2);
  return {
    id: index,
    name: def.name,
    color: def.color,
    dark: def.dark,
    silhouette: def.silhouette,
    x: spot.x + nx * side * 26,
    y: spot.y + ny * side * 26,
    angle: spot.heading,
    speed: 0,
    slide: 0,
    topSpeed: def.topSpeed,
    accel: def.accel,
    grip: def.grip,
    turn: def.turn,
    pace: def.pace ?? 1,
    isPlayer: index === 0,
    // Race progress: unwrapped distance along the loop from the start line.
    idxU: spot.index - track.count, // behind the line: negative lap
    u: -back,
    lap: 0,
    lineFloor: -1,
    lapTimes: [],
    lapStart: 0,
    finished: false,
    finishTime: 0,
    offTrack: false,
    drifting: false,
    boost: 0,
    nitroCooldown: 0,
    nitroUsed: 0,
    noisePhase: range(rng, 0, TAU),
    steerVis: 0,
  };
}

export function createWorld(seed = 1, playerCar = 0) {
  const rng = mulberry32(seed);
  const track = buildTrack();
  const playerDef = {
    name: 'YOU',
    color: CARS[playerCar].color,
    dark: CARS[playerCar].dark,
    silhouette: CARS[playerCar].silhouette,
    topSpeed: CARS[playerCar].topSpeed,
    accel: CARS[playerCar].accel,
    grip: CARS[playerCar].grip,
    turn: CARS[playerCar].turn,
    pace: 1,
  };
  const defs = [playerDef];
  for (const r of RIVALS) {
    const base = CARS[r.car];
    defs.push({
      name: r.name,
      color: r.color,
      dark: r.dark,
      silhouette: base.silhouette,
      topSpeed: base.topSpeed,
      accel: base.accel,
      grip: base.grip,
      turn: base.turn,
      pace: r.pace,
    });
  }
  const cars = defs.map((d, i) => makeCar(d, i, track, rng));
  return {
    seed,
    playerCar,
    track,
    cars,
    state: 'title', // title | countdown | racing | finished
    countdown: RACE.countdownMs / 1000,
    raceTime: 0,
    finishTimer: 0,
    particles: [],
    marks: [],
    events: [],
    playerAutopilot: false,
  };
}

// ---- driving --------------------------------------------------------------

// One AI driver's mind: steer at a point ahead on the loop, brake early
// for corners, use nitro pads, and stay close to the player by rubber-band.
export function driveAi(world, car) {
  const { track } = world;
  const look = 55 + car.speed * 0.32;
  const ahead = pointAt(track, car.u + look);
  const steerAngle = angleDiff(Math.atan2(ahead.y - car.y, ahead.x - car.x), car.angle);
  const steer = Math.max(-1, Math.min(1, steerAngle * 2.2));
  // Corner speed from the sharpest curvature in the next stretch.
  let maxCurv = 0;
  const probe = Math.floor(look / track.avgSeg) + 8;
  for (let k = 0; k < probe; k++) {
    const i = (((car.idxU + k) % track.count) + track.count) % track.count;
    if (track.curv[i] > maxCurv) maxCurv = track.curv[i];
  }
  const latMax = car.grip * 150;
  let target = Math.sqrt(latMax / Math.max(maxCurv, 0.0004));
  target = Math.min(target, car.topSpeed * car.pace);
  // Rubber-band: gain pace when behind the player, lose it when ahead.
  const player = world.cars[0];
  if (!car.isPlayer && player && !player.finished) {
    const gap = player.u - car.u;
    const f = Math.max(-RACE.bandLoss, Math.min(RACE.bandGain, (gap / RACE.bandDistance) * RACE.bandGain));
    target *= 1 + f;
  }
  // Deterministic wobble so rivals do not drive like trains.
  target *= 1 + Math.sin(world.raceTime * 0.9 + car.noisePhase) * 0.02;
  return {
    up: car.speed < target,
    down: car.speed > target * 1.03,
    left: steer < -0.08,
    right: steer > 0.08,
    steer,
  };
}

function stepCar(world, car, input, dt) {
  const { track } = world;
  const cfg = PHYSICS;
  const boosting = car.boost > 0;
  if (car.boost > 0) car.boost -= dt;
  if (car.nitroCooldown > 0) car.nitroCooldown -= dt;

  // Locate the car on the loop.
  const near = nearestSample(track, car.x, car.y, ((car.idxU % track.count) + track.count) % track.count);
  let delta = near.index - (((car.idxU % track.count) + track.count) % track.count);
  if (delta > track.count / 2) delta -= track.count;
  if (delta < -track.count / 2) delta += track.count;
  car.idxU += delta;
  // Unwrapped distance: the lap offset comes from the unwrapped index, so
  // a car sitting behind the line reads a small negative distance, not
  // nearly a whole lap.
  const lapOff = Math.floor(car.idxU / track.count);
  car.u = lapOff * track.total + track.cum[near.index];
  car.offTrack = near.dist > TRACK.halfWidth;

  // Speed: engine, brake, drag, grass.
  const top = car.topSpeed * (boosting ? 1.25 : 1) * (car.offTrack ? PHYSICS.grassTop / car.topSpeed : 1);
  if (input.up) car.speed += car.accel * (boosting ? 1.6 : 1) * dt;
  if (input.down) {
    car.speed -= (car.speed > 5 ? cfg.brake : cfg.accel * 0.6) * dt;
  }
  if (car.speed < -cfg.reverseMax) car.speed = -cfg.reverseMax;
  const drag = cfg.drag + (car.offTrack ? cfg.grassDrag : 0);
  car.speed -= car.speed * drag * dt;
  if (!input.up && !input.down) car.speed -= car.speed * 0.4 * dt;
  if (car.speed > top) car.speed -= (car.speed - top) * Math.min(1, 3 * dt);
  if (Math.abs(car.speed) < 2 && !input.up) car.speed = 0;

  // Steering: the nose turns, the body slides when pushed hard. A big
  // slide bleeds turn authority, so holding full lock becomes a drift
  // instead of a spin.
  const steer = input.steer ?? (input.left ? -1 : input.right ? 1 : 0);
  const speedFactor = Math.max(-1, Math.min(1, car.speed / 130));
  const turnScale = (1 - Math.min(0.45, Math.abs(car.speed) / car.topSpeed) * cfg.turnHighSpeed) / (1 + Math.abs(car.slide) / 140);
  car.angle += steer * car.turn * turnScale * speedFactor * dt;
  car.steerVis = steer;
  car.slide += steer * car.speed * cfg.slideBuild * dt;
  car.slide *= Math.exp(-car.grip * dt);
  car.speed -= Math.abs(car.slide) * cfg.slideScrub * dt;
  car.drifting = Math.abs(car.slide) > cfg.driftThreshold && Math.abs(car.speed) > 120;

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  const px = car.x + (fx * car.speed + rx * car.slide) * dt;
  const py = car.y + (fy * car.speed + ry * car.slide) * dt;
  if (car.drifting) {
    world.marks.push({ x1: car.x, y1: car.y, x2: px, y2: py, life: 8 });
    if (world.marks.length > 600) world.marks.splice(0, world.marks.length - 600);
    spawnSmoke(world, car.x - fx * 14, car.y - fy * 14);
  } else if (car.offTrack && Math.abs(car.speed) > 150) {
    spawnSmoke(world, car.x, car.y);
  }
  car.x = px;
  car.y = py;

  // Nitro pads: two glowing chevrons on the racing line each lap.
  for (const frac of RACE.nitroAt) {
    const padU = frac * track.total + car.lap * track.total;
    if (car.nitroCooldown <= 0 && Math.abs(car.u - padU) < 34 && near.dist < TRACK.halfWidth) {
      car.boost = RACE.nitroSeconds;
      car.nitroCooldown = 8;
      car.nitroUsed++;
      world.events.push({ at: world.raceTime, text: `${car.name} hit NITRO` });
    }
  }

  // Lap counting: each whole multiple of the loop crossed, forward only.
  const floor = Math.floor(car.u / track.total);
  if (floor > car.lineFloor) {
    car.lineFloor = floor;
    if (floor >= 1) {
      const lapTime = world.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lapStart = world.raceTime;
      car.lap = floor;
      if (floor >= RACE.laps) {
        car.finished = true;
        car.finishTime = world.raceTime;
        world.events.push({ at: world.raceTime, text: `${car.name} finished P?` });
      }
    }
  }
}

function spawnSmoke(world, x, y) {
  if (world.particles.length > 400) return;
  world.particles.push({
    x,
    y,
    vx: (Math.sin(world.raceTime * 13 + x) * 20),
    vy: -18 - Math.abs(Math.cos(world.raceTime * 7 + y)) * 20,
    life: 0.7,
    maxLife: 0.7,
    size: 9,
    kind: 'smoke',
  });
}

function stepParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const m of world.marks) m.life -= dt;
  world.marks = world.marks.filter((m) => m.life > 0);
}

function collideCars(world) {
  const cars = world.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PHYSICS.collisionRadius * 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const rel = Math.abs(a.speed - b.speed);
        a.speed *= 0.985;
        b.speed *= 0.985;
        if (rel > 120 && world.particles.length < 380) {
          world.particles.push({
            x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
            vx: nx * 60, vy: ny * 60, life: 0.35, maxLife: 0.35, size: 4, kind: 'spark',
          });
        }
      }
    }
  }
}

// Positions: finished cars first by finish time, the rest by progress.
export function positions(world) {
  const sorted = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.u - a.u;
  });
  const pos = new Map();
  sorted.forEach((c, i) => pos.set(c.id, i + 1));
  return pos;
}

export function bestLap(car) {
  if (car.lapTimes.length === 0) return 0;
  return Math.min(...car.lapTimes);
}

export function startRace(world) {
  world.state = 'countdown';
  world.countdown = RACE.countdownMs / 1000;
  world.raceTime = 0;
  for (const c of world.cars) c.lapStart = 0;
}

export function stepWorld(world, input, dt = DT) {
  if (world.state === 'countdown') {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.state = 'racing';
      world.raceTime = 0;
    }
    return;
  }
  if (world.state !== 'racing') return;
  world.raceTime += dt;
  for (const car of world.cars) {
    if (car.finished) {
      car.speed *= Math.max(0, 1 - 2 * dt);
      const fx = Math.cos(car.angle);
      const fy = Math.sin(car.angle);
      car.x += fx * car.speed * dt;
      car.y += fy * car.speed * dt;
      continue;
    }
    const cmd = car.isPlayer && !world.playerAutopilot
      ? { up: !!input.up, down: !!input.down, left: !!input.left, right: !!input.right, steer: input.steer ?? 0 }
      : driveAi(world, car);
    stepCar(world, car, cmd, dt);
  }
  collideCars(world);
  stepParticles(world, dt);
  const player = world.cars[0];
  if (player.finished) {
    world.finishTimer += dt;
    const allDone = world.cars.every((c) => c.finished);
    if (allDone || world.finishTimer > 25) {
      world.state = 'finished';
    }
  }
}

// Race clock helpers for the HUD.
export function formatTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

export function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.55);
}
