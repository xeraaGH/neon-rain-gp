// All drawing: the night city, the wet neon track, the cars, rain and effects.
// One job: turn the race state into pixels.
import {
  WORLD_W, WORLD_H, HALF_WIDTH, ALLEY_HALF_WIDTH, BUILDINGS,
  EDGE_LEFT, EDGE_RIGHT, CENTER, CHECKPOINTS, ALLEY, PUDDLES, pointAt,
} from './track.js';

function tracePolyline(ctx, pts, close) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}

export function drawWorld(ctx, view, cars, fx, time, raceState) {
  const { camX, camY, zoom } = view;
  ctx.save();
  ctx.translate(640, 400);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Night ground.
  ctx.fillStyle = '#07080f';
  ctx.fillRect(camX - 900, camY - 700, 1800, 1400);

  // City blocks with lit windows.
  for (const b of BUILDINGS) {
    ctx.fillStyle = '#0d0f1c';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#141728';
    ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
    for (const [c, r, seed] of b.windows) {
      const flicker = 0.55 + 0.45 * Math.sin(time * 0.7 + seed * 20);
      ctx.fillStyle = seed > 0.5
        ? `rgba(250, 204, 21, ${0.5 * flicker})`
        : `rgba(103, 232, 249, ${0.45 * flicker})`;
      ctx.fillRect(b.x + 5 + c * 14, b.y + 5 + r * 14, 8, 8);
    }
  }

  // The road: asphalt, then a wet sheen down the middle.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePolyline(ctx, CENTER, true);
  ctx.strokeStyle = '#1a1d2b';
  ctx.lineWidth = HALF_WIDTH * 2;
  ctx.stroke();
  tracePolyline(ctx, CENTER, true);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
  ctx.lineWidth = HALF_WIDTH;
  ctx.stroke();

  // The alley: a narrower, dimmer service road.
  ctx.beginPath();
  ctx.moveTo(ALLEY[0].x, ALLEY[0].y);
  ctx.lineTo(ALLEY[1].x, ALLEY[1].y);
  ctx.lineTo(ALLEY[2].x, ALLEY[2].y);
  ctx.strokeStyle = '#161a28';
  ctx.lineWidth = ALLEY_HALF_WIDTH * 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ALLEY[0].x, ALLEY[0].y);
  ctx.lineTo(ALLEY[1].x, ALLEY[1].y);
  ctx.lineTo(ALLEY[2].x, ALLEY[2].y);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Puddles: dark mirrors with a neon streak.
  for (const p of PUDDLES) {
    const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r);
    g.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    g.addColorStop(0.7, 'rgba(30, 58, 95, 0.28)');
    g.addColorStop(1, 'rgba(30, 58, 95, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r, p.r * 0.62, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Neon track edges: cyan on the left, magenta on the right.
  ctx.shadowBlur = 14;
  tracePolyline(ctx, EDGE_LEFT, true);
  ctx.strokeStyle = '#22d3ee';
  ctx.shadowColor = '#22d3ee';
  ctx.lineWidth = 3;
  ctx.stroke();
  tracePolyline(ctx, EDGE_RIGHT, true);
  ctx.strokeStyle = '#e879f9';
  ctx.shadowColor = '#e879f9';
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Start / finish: a chequered line across the road.
  const s = pointAt(0);
  drawChequer(ctx, s.x, s.y, s.angle);

  // Skid marks left by drifting cars.
  for (const m of fx.skid) {
    ctx.strokeStyle = `rgba(8, 8, 12, ${m.a})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }

  // Cars, headlights first (under the bodies), then the bodies.
  for (const car of cars) drawHeadlights(ctx, car, raceState);
  for (const car of cars) drawCar(ctx, car, time);

  // Smoke puffs.
  for (const p of fx.smoke) {
    ctx.fillStyle = `rgba(203, 213, 225, ${p.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wall-scrape sparks.
  ctx.globalCompositeOperation = 'lighter';
  for (const p of fx.sparks) {
    ctx.fillStyle = `rgba(253, 224, 71, ${p.a})`;
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalCompositeOperation = 'source-over';

  ctx.restore();
}

function drawChequer(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const rows = 2, cols = 9, s = HALF_WIDTH * 2 / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(-HALF_WIDTH + c * s, -8 + r * 8, s, 8);
    }
  }
  ctx.restore();
}

function drawHeadlights(ctx, car, raceState) {
  if (raceState !== 'race') return;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const nx = car.x + fx * 14, ny = car.y + fy * 14;
  const g = ctx.createRadialGradient(nx, ny, 4, nx + fx * 60, ny + fy * 60, 130);
  g.addColorStop(0, 'rgba(254, 249, 195, 0.20)');
  g.addColorStop(1, 'rgba(254, 249, 195, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(nx + -fy * 8, ny + fx * 8);
  ctx.lineTo(nx + fx * 130 + -fy * 34, ny + fy * 130 + fx * 34);
  ctx.lineTo(nx + fx * 130 + fy * 34, ny + fy * 130 - fx * 34);
  ctx.lineTo(nx + fy * 8, ny - fx * 8);
  ctx.closePath();
  ctx.fill();
}

function carShape(ctx, shape) {
  ctx.beginPath();
  if (shape === 'wedge') {
    ctx.moveTo(17, 0);
    ctx.lineTo(8, -9); ctx.lineTo(-13, -10); ctx.lineTo(-16, -6);
    ctx.lineTo(-16, 6); ctx.lineTo(-13, 10); ctx.lineTo(8, 9);
  } else if (shape === 'hatch') {
    ctx.moveTo(13, -8); ctx.lineTo(15, -4); ctx.lineTo(15, 4); ctx.lineTo(13, 8);
    ctx.lineTo(-13, 9); ctx.lineTo(-15, 6); ctx.lineTo(-15, -6); ctx.lineTo(-13, -9);
  } else { // gt: long nose, rear spoiler
    ctx.moveTo(19, 0);
    ctx.lineTo(10, -8); ctx.lineTo(-12, -9); ctx.lineTo(-18, -7);
    ctx.lineTo(-18, 7); ctx.lineTo(-12, 9); ctx.lineTo(10, 8);
  }
  ctx.closePath();
}

export function drawCar(ctx, car, time) {
  const d = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Soft shadow on the wet road.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 17, 10, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Body.
  const g = ctx.createLinearGradient(0, -10, 0, 10);
  g.addColorStop(0, d.color);
  g.addColorStop(1, d.dark);
  ctx.fillStyle = g;
  carShape(ctx, d.shape);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Windshield + roof.
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(-2, -6, 8, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(-9, -6, 5, 12);
  // Spoiler for the GT shape.
  if (d.shape === 'gt') {
    ctx.fillStyle = d.dark;
    ctx.fillRect(-19, -9, 3, 18);
  }
  // Headlights (bright dots) and taillights.
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(14, -7, 2.5, 3);
  ctx.fillRect(14, 4.5, 2.5, 3);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-17, -7, 2, 3);
  ctx.fillRect(-17, 4.5, 2, 3);
  // Player marker: a small chevron above the player's car.
  if (car.isPlayer) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(5, -23);
    ctx.lineTo(0, -20);
    ctx.lineTo(-5, -23);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Rain in screen space, over the world, under the HUD.
export function drawRain(ctx, drops, w, h) {
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const d of drops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - 3, d.y + 13);
  }
  ctx.stroke();
}
