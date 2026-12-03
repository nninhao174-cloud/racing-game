// Ember Ridge GP — screenshot staging. ?shot=play|title|drift|finish puts
// the race in a chosen moment so the screenshots show the game at its
// best. Staging only moves cars and clocks; it never changes the rules.

import { RACE, TRACK } from './config.js';
import { pointAt } from './world.js';

function placeOnTrack(world, car, u, lateral, speed) {
  const spot = pointAt(world.track, u);
  const nx = Math.cos(spot.heading + Math.PI / 2);
  const ny = Math.sin(spot.heading + Math.PI / 2);
  car.x = spot.x + nx * lateral;
  car.y = spot.y + ny * lateral;
  car.angle = spot.heading;
  car.speed = speed;
  car.slide = 0;
  car.idxU = spot.index + Math.floor(u / world.track.total) * world.track.count;
  car.u = u;
  car.lap = Math.max(0, Math.floor(u / world.track.total));
  car.lineFloor = Math.floor(u / world.track.total);
  car.lapStart = 0;
  car.finished = false;
  car.finishTime = 0;
  car.offTrack = false;
  car.drifting = false;
  car.boost = 0;
}

// The sharpest corner on the loop — the hairpin — for the drift shot.
function hairpinU(world) {
  let best = 0;
  let bestC = 0;
  for (let i = 0; i < world.track.count; i++) {
    if (world.track.curv[i] > bestC) {
      bestC = world.track.curv[i];
      best = i;
    }
  }
  return world.track.cum[best];
}

export function stageShot(world, name) {
  const total = world.track.total;
  if (name === 'title') {
    world.state = 'title';
    // Park the field on the main straight so the title screen shows the
    // cars and the circuit behind the menu.
    world.cars.forEach((car, i) => placeOnTrack(world, car, -20 - i * 8, (i % 2 === 0 ? -26 : 26), 0));
    return;
  }
  if (name === 'play') {
    world.state = 'racing';
    world.raceTime = 47.32;
    const u = total * 1.32;
    placeOnTrack(world, world.cars[0], u, 6, 390);
    world.cars[0].lapTimes = [24.1];
    world.cars[0].lapStart = 24.1;
    world.cars[0].boost = 1.2;
    // A bunched field: two rivals just ahead, two just behind, one
    // drifting wide with smoke so the frame reads as a race, not a cruise.
    placeOnTrack(world, world.cars[1], u + 95, -14, 375);
    placeOnTrack(world, world.cars[2], u + 40, 18, 380);
    world.cars[2].slide = 95;
    world.cars[2].drifting = true;
    placeOnTrack(world, world.cars[3], u - 60, -8, 385);
    placeOnTrack(world, world.cars[4], u - 130, 12, 370);
    placeOnTrack(world, world.cars[5], u - 210, -16, 365);
    for (const c of world.cars) {
      c.lapTimes = [24.1 + c.id * 0.4];
      c.lapStart = 24.1 + c.id * 0.4;
    }
    // Smoke and rubber already on the road.
    for (let i = 0; i < 14; i++) {
      world.particles.push({
        x: world.cars[2].x - 30 - i * 4, y: world.cars[2].y + 10 - i * 2,
        vx: -10, vy: -14, life: 0.6, maxLife: 0.7, size: 10, kind: 'smoke',
      });
    }
    for (let i = 0; i < 10; i++) {
      world.marks.push({
        x1: world.cars[2].x - i * 12, y1: world.cars[2].y + 8,
        x2: world.cars[2].x - (i + 1) * 12, y2: world.cars[2].y + 8, life: 7,
      });
    }
    return;
  }
  if (name === 'drift') {
    world.state = 'racing';
    world.raceTime = 31.85;
    const u = total + hairpinU(world);
    placeOnTrack(world, world.cars[0], u, -10, 305);
    world.cars[0].slide = 125;
    world.cars[0].drifting = true;
    world.cars[0].lapTimes = [23.8];
    world.cars[0].lapStart = 23.8;
    placeOnTrack(world, world.cars[1], u + 70, 14, 290);
    placeOnTrack(world, world.cars[2], u - 55, -18, 300);
    world.cars[2].slide = -90;
    world.cars[2].drifting = true;
    for (const c of world.cars.slice(3)) {
      placeOnTrack(world, c, u - 160 - c.id * 40, 10, 295);
    }
    for (let i = 0; i < 22; i++) {
      world.particles.push({
        x: world.cars[0].x - 26 - i * 5, y: world.cars[0].y + 12 - i * 2,
        vx: -12, vy: -16, life: 0.65, maxLife: 0.7, size: 11, kind: 'smoke',
      });
    }
    for (let i = 0; i < 16; i++) {
      world.marks.push({
        x1: world.cars[0].x - i * 11, y1: world.cars[0].y + 10,
        x2: world.cars[0].x - (i + 1) * 11, y2: world.cars[0].y + 10, life: 7.5,
      });
    }
    return;
  }
  if (name === 'finish') {
    world.state = 'finished';
    world.raceTime = 74.62;
    const times = [74.62, 73.41, 75.9, 76.8, 78.2, 79.5];
    world.cars.forEach((car, i) => {
      placeOnTrack(world, car, total * RACE.laps + 40 + i * 30, (i % 2 === 0 ? -20 : 20), 0);
      car.finished = true;
      car.finishTime = times[i];
      car.lapTimes = [24.1 + i * 0.3, 24.8 + i * 0.3, 25.7 + i * 0.3];
      car.lap = RACE.laps;
      car.lineFloor = RACE.laps;
    });
    // Player second: the winner is one car ahead on the road.
    world.cars[0].finishTime = 74.62;
    world.cars[1].finishTime = 73.41;
    return;
  }
  world.state = 'title';
}
