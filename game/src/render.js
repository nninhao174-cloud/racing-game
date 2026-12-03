// Ember Ridge GP — Canvas 2D rendering. The camera follows the player's
// car; the HUD itself is DOM (main.js), so the numbers stay crisp at any
// scale. All art is drawn in code: no images, no network.

import { TRACK, COLOURS, RACE } from './config.js';
import { nearestSample, pointAt, kmh } from './world.js';
import { mulberry32, range } from './random.js';

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let decor = null;
  return {
    canvas,
    ctx,
    draw(world, view) {
      const { width, height } = view;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      if (!decor || decor.seed !== world.seed) decor = buildDecor(world);
      drawScene(ctx, world, decor, view);
    },
  };
}

// Fixed scenery: trees, tyre stacks and grandstands, placed once per seed
// where they never sit on the road.
function buildDecor(world) {
  const rng = mulberry32(world.seed * 7919 + 13);
  const trees = [];
  let tries = 0;
  while (trees.length < 46 && tries < 600) {
    tries++;
    const x = range(rng, 60, 2340);
    const y = range(rng, 60, 1540);
    const near = nearestSample(world.track, x, y, 0);
    if (near.dist < TRACK.halfWidth + 55) continue;
    trees.push({ x, y, r: range(rng, 12, 22), shade: rng() });
  }
  const stacks = [];
  for (let i = 0; i < world.track.count; i += 7) {
    if (world.track.curv[i] > 0.006 && rng() < 0.5) {
      const p = world.track.samples[i];
      const q = world.track.samples[(i + 1) % world.track.count];
      const h = Math.atan2(q.y - p.y, q.x - p.x);
      const side = rng() < 0.5 ? 1 : -1;
      stacks.push({
        x: p.x + Math.cos(h + Math.PI / 2) * side * (TRACK.halfWidth + 26),
        y: p.y + Math.sin(h + Math.PI / 2) * side * (TRACK.halfWidth + 26),
      });
    }
  }
  return { seed: world.seed, trees, stacks };
}

function drawScene(ctx, world, decor, view) {
  const player = world.cars[0];
  const scale = view.width / 980;
  const look = 90;
  const camX = player.x + Math.cos(player.angle) * look;
  const camY = player.y + Math.sin(player.angle) * look;
  const { width: W, height: H } = view;

  // Dusk sky grass: warm green with mow stripes.
  ctx.fillStyle = COLOURS.grassA;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-camX, -camY);
  ctx.fillStyle = COLOURS.grassB;
  for (let i = 0; i < 16; i++) {
    ctx.fillRect(0, i * 100, 2400, 50);
  }
  // A sandy runoff outside the hairpin and a little lake in the infield.
  ctx.fillStyle = COLOURS.sand;
  ctx.beginPath();
  ctx.ellipse(2160, 820, 150, 90, 0.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#3f6d8e';
  ctx.beginPath();
  ctx.ellipse(1250, 850, 180, 110, -0.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.ellipse(1210, 820, 90, 40, -0.2, 0, TAU);
  ctx.fill();

  drawTrack(ctx, world);
  drawMarks(ctx, world);
  drawNitroPads(ctx, world);
  drawDecor(ctx, decor);
  for (const car of world.cars) drawCar(ctx, car, world);
  drawParticles(ctx, world);
  ctx.restore();

  drawSpeedLines(ctx, world, view);
  drawMinimap(ctx, world, view);
}

function drawTrack(ctx, world) {
  const { samples, count } = world.track;
  const path = new Path2D();
  path.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < count; i++) path.lineTo(samples[i].x, samples[i].y);
  path.closePath();

  // Asphalt bed, then a darker edge, then the white edge lines.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLOURS.asphaltEdge;
  ctx.lineWidth = TRACK.halfWidth * 2 + 10;
  ctx.stroke(path);
  ctx.strokeStyle = COLOURS.asphalt;
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke(path);
  ctx.strokeStyle = 'rgba(242,237,226,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke(path);

  // Kerbs on the corners: red/white dashes on both edges.
  for (let i = 0; i < count; i++) {
    if (world.track.curv[i] < 0.004) continue;
    const p = samples[i];
    const q = samples[(i + 1) % count];
    const h = Math.atan2(q.y - p.y, q.x - p.x);
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    const red = Math.floor(i / 5) % 2 === 0;
    ctx.strokeStyle = red ? COLOURS.kerbRed : COLOURS.kerbWhite;
    ctx.lineWidth = TRACK.kerbWidth;
    ctx.beginPath();
    ctx.moveTo(p.x + nx * (TRACK.halfWidth - 2), p.y + ny * (TRACK.halfWidth - 2));
    ctx.lineTo(q.x + nx * (TRACK.halfWidth - 2), q.y + ny * (TRACK.halfWidth - 2));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - nx * (TRACK.halfWidth - 2), p.y - ny * (TRACK.halfWidth - 2));
    ctx.lineTo(q.x - nx * (TRACK.halfWidth - 2), q.y - ny * (TRACK.halfWidth - 2));
    ctx.stroke();
  }

  // Centre dashes down the straights.
  ctx.strokeStyle = 'rgba(242,237,226,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke(path);
  ctx.setLineDash([]);

  // Checkered start/finish line at sample 0.
  const s0 = pointAt(world.track, 0);
  const nx = Math.cos(s0.heading + Math.PI / 2);
  const ny = Math.sin(s0.heading + Math.PI / 2);
  const cols = 8;
  const rows = 2;
  const cell = (TRACK.halfWidth * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const along = (r - 0.5) * 12;
      const across = -TRACK.halfWidth + c * cell;
      const x = s0.x + Math.cos(s0.heading) * along + nx * across;
      const y = s0.y + Math.sin(s0.heading) * along + ny * across;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f2e8';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s0.heading);
      ctx.fillRect(0, 0, 12, cell + 1);
      ctx.restore();
    }
  }
}

function drawMarks(ctx, world) {
  ctx.lineCap = 'round';
  for (const m of world.marks) {
    ctx.strokeStyle = `rgba(20, 18, 22, ${Math.min(0.5, m.life / 8)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
}

function drawNitroPads(ctx, world) {
  const t = world.raceTime;
  for (const frac of RACE.nitroAt) {
    const spot = pointAt(world.track, frac * world.track.total);
    const pulse = 0.6 + 0.4 * Math.sin(t * 6 + frac * 20);
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.rotate(spot.heading);
    ctx.fillStyle = `rgba(64, 224, 255, ${0.25 * pulse})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 46, 30, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(180, 245, 255, ${0.9 * pulse})`;
    for (const off of [-14, 4]) {
      ctx.beginPath();
      ctx.moveTo(off - 10, -16);
      ctx.lineTo(off + 12, 0);
      ctx.lineTo(off - 10, 16);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawDecor(ctx, decor) {
  for (const tree of decor.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(tree.x + 5, tree.y + 6, tree.r, tree.r * 0.8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = tree.shade > 0.5 ? '#2f6b2a' : '#3a7d33';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4c9440';
    ctx.beginPath();
    ctx.arc(tree.x - 4, tree.y - 4, tree.r * 0.55, 0, TAU);
    ctx.fill();
  }
  for (const s of decor.stacks) {
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 13, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e8e4da';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4, 0, TAU);
    ctx.fill();
  }
  // Grandstand blocks beside the main straight.
  ctx.fillStyle = '#5a3d6e';
  ctx.fillRect(700, 1400, 700, 46);
  ctx.fillStyle = '#7a5a92';
  for (let i = 0; i < 14; i++) ctx.fillRect(716 + i * 48, 1406, 34, 12);
  ctx.fillStyle = '#f5f2e8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('EMBER RIDGE', 980, 1432);
}

function drawCar(ctx, car, world) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(3, 5, 20, 12, car.angle, 0, TAU);
  ctx.fill();
  ctx.rotate(car.angle);
  const boosting = car.boost > 0;
  if (boosting) {
    const flick = 30 + Math.sin(world.raceTime * 40 + car.id * 3) * 5;
    ctx.fillStyle = '#ffb13d';
    ctx.beginPath();
    ctx.moveTo(-22, -7);
    ctx.lineTo(-flick, -3);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-flick, 3);
    ctx.lineTo(-22, 7);
    ctx.closePath();
    ctx.fill();
  }
  // Body by silhouette: wedge is long and pointed, longtail stretches the
  // rear, hatch is short with a tall roof.
  const len = car.silhouette === 'longtail' ? 46 : car.silhouette === 'hatch' ? 38 : 42;
  const wid = car.silhouette === 'hatch' ? 24 : 21;
  ctx.fillStyle = car.dark;
  roundRect(ctx, -len / 2 - 1, -wid / 2 - 1, len + 2, wid + 2, 7);
  ctx.fill();
  ctx.fillStyle = car.color;
  if (car.silhouette === 'wedge') {
    ctx.beginPath();
    ctx.moveTo(len / 2, 0);
    ctx.lineTo(len / 2 - 12, -wid / 2);
    ctx.lineTo(-len / 2, -wid / 2 + 2);
    ctx.lineTo(-len / 2, wid / 2 - 2);
    ctx.lineTo(len / 2 - 12, wid / 2);
    ctx.closePath();
    ctx.fill();
  } else if (car.silhouette === 'longtail') {
    roundRect(ctx, -len / 2, -wid / 2, len, wid, 7);
    ctx.fill();
    ctx.fillStyle = car.dark;
    ctx.fillRect(-len / 2 - 6, -wid / 2 + 3, 8, wid - 6);
  } else {
    roundRect(ctx, -len / 2, -wid / 2, len, wid, 9);
    ctx.fill();
  }
  // Roof + helmet, and the nose stripe so the direction reads at a glance.
  ctx.fillStyle = 'rgba(20,22,30,0.85)';
  roundRect(ctx, -6, -wid / 2 + 4, 14, wid - 8, 5);
  ctx.fill();
  ctx.fillStyle = '#f5f2e8';
  ctx.beginPath();
  ctx.arc(2, 0, 4.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = car.dark;
  ctx.fillRect(len / 2 - 8, -3, 6, 6);
  // Number plate on the roof for the field.
  if (!car.isPlayer) {
    ctx.fillStyle = '#111';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(car.id), -14, 3);
  }
  // Player ring so the eye finds your car in a pack.
  if (car.isPlayer) {
    ctx.strokeStyle = 'rgba(255,207,61,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(220, 220, 225, ${0.35 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = `rgba(255, 210, 80, ${a})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      ctx.stroke();
    }
  }
}

function drawSpeedLines(ctx, world, view) {
  const player = world.cars[0];
  const v = kmh(player.speed);
  if (v < 170 || world.state !== 'racing') return;
  const n = Math.min(14, Math.floor((v - 160) / 8));
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  const cx = view.width / 2;
  const cy = view.height / 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + world.raceTime * 0.7;
    const r1 = Math.min(view.width, view.height) * 0.42;
    const r2 = r1 + 26 + (v - 170) * 0.12;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }
}

// Minimap, bottom-right, in screen space: the loop's shape plus dots.
function drawMinimap(ctx, world, view) {
  const mw = 190;
  const mh = 128;
  const mx = view.width - mw - 16;
  const my = view.height - mh - 16;
  ctx.fillStyle = 'rgba(12, 14, 22, 0.82)';
  roundRect(ctx, mx, my, mw, mh, 10);
  ctx.fill();
  const sx = mw / 2450;
  const sy = mh / 1650;
  const ox = mx + 4;
  const oy = my + 4;
  ctx.strokeStyle = '#8a8f9e';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  world.track.samples.forEach((p, i) => {
    const x = ox + p.x * sx;
    const y = oy + p.y * sy;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * sx, oy + car.y * sy, car.isPlayer ? 5 : 3.5, 0, TAU);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
