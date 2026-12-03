// HUD, menus and the minimap. One job: everything drawn in screen space.
import { CENTER, TRACK_LENGTH, CHECKPOINTS, ALLEY } from './track.js';
import { PLAYER_CARS, LAP_COUNT } from './cars.js';

export function fmtTime(t) {
  if (t == null || !isFinite(t)) return '--:--.---';
  if (t === 0) return '0:00.000';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(5, 8, 18, ${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawHUD(ctx, game) {
  const p = game.player;
  const pos = game.positionOf(p);
  ctx.textBaseline = 'alphabetic';

  // Top-left: position + lap.
  panel(ctx, 18, 16, 190, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`P${pos}`, 34, 58);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`/ ${game.cars.length}`, 92, 56);
  ctx.fillStyle = '#22d3ee';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, LAP_COUNT)}/${LAP_COUNT}`, 34, 88);

  // Top-centre: race time + best lap.
  panel(ctx, 490, 16, 300, 62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 26px system-ui, monospace';
  ctx.fillText(fmtTime(game.raceTime), 640, 46);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`BEST  ${fmtTime(p.bestLap)}`, 640, 68);

  // Top-right: speed.
  panel(ctx, 1072, 16, 190, 86);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px system-ui, sans-serif';
  const kmh = Math.max(0, Math.round(Math.abs(p.speed) * 1.0));
  ctx.fillText(`${kmh}`, 1218, 62);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('km/h', 1246, 88);
  ctx.textAlign = 'left';
  ctx.fillStyle = p.slipstream ? '#facc15' : '#475569';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(p.slipstream ? '◢ SLIPSTREAM' : '· · ·', 1088, 88);

  // Flash messages under the top bar.
  if (game.flash && game.flashUntil > game.now) {
    ctx.textAlign = 'center';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillStyle = game.flashColor || '#facc15';
    ctx.shadowColor = game.flashColor || '#facc15';
    ctx.shadowBlur = 16;
    ctx.fillText(game.flash, 640, 148);
    ctx.shadowBlur = 0;
  }
  if (p.wrongWay && game.state === 'race') {
    ctx.textAlign = 'center';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillStyle = '#ef4444';
    ctx.fillText('⚠ WRONG WAY', 640, 148);
  }

  // Countdown lights.
  if (game.state === 'countdown') {
    const n = game.countdownStep; // 3, 2, 1, 0(GO)
    ctx.textAlign = 'center';
    if (n > 0) {
      ctx.font = '800 120px system-ui, sans-serif';
      ctx.fillStyle = '#f87171';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 30;
      ctx.fillText(`${n}`, 640, 380);
      ctx.shadowBlur = 0;
    } else {
      ctx.font = '800 120px system-ui, sans-serif';
      ctx.fillStyle = '#4ade80';
      ctx.shadowColor = '#22c55e';
      ctx.shadowBlur = 30;
      ctx.fillText('GO!', 640, 380);
      ctx.shadowBlur = 0;
    }
    // Light gantry.
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(580 + i * 60, 440, 16, 0, Math.PI * 2);
      ctx.fillStyle = i < 3 - n || n === 0 ? '#22c55e' : (i < 3 ? '#ef4444' : '#334155');
      if (n > 0 && i >= 3 - n) ctx.fillStyle = '#ef4444';
      if (n > 0 && i < 3 - n) ctx.fillStyle = '#334155';
      ctx.fill();
    }
  }

  drawMinimap(ctx, game);
  drawLapTimes(ctx, game);
}

function drawMinimap(ctx, game) {
  const x0 = 1040, y0 = 640, w = 220, h = 140;
  panel(ctx, x0, y0, w, h, 0.66);
  const sx = w / 2560, sy = h / 1600;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 + 8, y0 + 8, w - 16, h - 16);
  ctx.clip();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0 + 8 + CENTER[0][0] * sx, y0 + 8 + CENTER[0][1] * sy);
  for (const pt of CENTER) ctx.lineTo(x0 + 8 + pt[0] * sx, y0 + 8 + pt[1] * sy);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x0 + 8 + ALLEY[0].x * sx, y0 + 8 + ALLEY[0].y * sy);
  ctx.lineTo(x0 + 8 + ALLEY[1].x * sx, y0 + 8 + ALLEY[1].y * sy);
  ctx.lineTo(x0 + 8 + ALLEY[2].x * sx, y0 + 8 + ALLEY[2].y * sy);
  ctx.stroke();
  for (const car of game.cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(x0 + 8 + car.x * sx, y0 + 8 + car.y * sy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PETIR LOOP · cyan = shortcut', x0 + 10, y0 + h - 8);
}

function drawLapTimes(ctx, game) {
  const p = game.player;
  if (p.lapTimes.length === 0 && p.lap < 2) return;
  panel(ctx, 18, 640, 190, 140, 0.6);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP TIMES', 34, 664);
  ctx.font = '600 15px system-ui, monospace';
  p.lapTimes.forEach((t, i) => {
    ctx.fillStyle = t === p.bestLap ? '#4ade80' : '#e2e8f0';
    ctx.fillText(`LAP ${i + 1}   ${fmtTime(t)}`, 34, 690 + i * 22);
  });
  const cur = game.raceTime - p.lapStart;
  if (game.state === 'race' && p.lapTimes.length < LAP_COUNT) {
    ctx.fillStyle = '#facc15';
    ctx.fillText(`LAP ${p.lapTimes.length + 1}   ${fmtTime(cur)}`, 34, 690 + p.lapTimes.length * 22);
  }
}

export function drawTitle(ctx, game, mouse) {
  // Dim the track behind the menu.
  ctx.fillStyle = 'rgba(3, 5, 12, 0.62)';
  ctx.fillRect(0, 0, 1280, 800);

  ctx.textAlign = 'center';
  ctx.font = '800 84px system-ui, sans-serif';
  const grad = ctx.createLinearGradient(340, 120, 940, 120);
  grad.addColorStop(0, '#22d3ee');
  grad.addColorStop(0.5, '#e879f9');
  grad.addColorStop(1, '#facc15');
  ctx.fillStyle = grad;
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 24;
  ctx.fillText('NEON RAIN GP', 640, 150);
  ctx.shadowBlur = 0;
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('A night street circuit in the rain — three laps, five rivals, one shortcut.', 640, 192);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Brake early for the hairpin. Tuck in for slipstream. Risk the Gang Pintas alley.', 640, 220);

  // Car cards.
  const cards = [];
  PLAYER_CARS.forEach((car, i) => {
    const x = 290 + i * 240, y = 280, w = 210, h = 190;
    const hover = mouse.x > x && mouse.x < x + w && mouse.y > y && mouse.y < y + h;
    const picked = game.selectedCar === i;
    panel(ctx, x, y, w, h, picked ? 0.92 : 0.72);
    if (picked) {
      ctx.strokeStyle = car.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.stroke();
    } else if (hover) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.stroke();
    }
    // Car silhouette, drawn large.
    ctx.save();
    ctx.translate(x + w / 2, y + 78);
    ctx.scale(3.4, 3.4);
    ctx.rotate(0);
    const g = ctx.createLinearGradient(0, -10, 0, 10);
    g.addColorStop(0, car.color);
    g.addColorStop(1, car.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    if (car.shape === 'wedge') {
      ctx.moveTo(17, 0); ctx.lineTo(8, -9); ctx.lineTo(-13, -10); ctx.lineTo(-16, -6);
      ctx.lineTo(-16, 6); ctx.lineTo(-13, 10); ctx.lineTo(8, 9);
    } else if (car.shape === 'hatch') {
      ctx.moveTo(13, -8); ctx.lineTo(15, -4); ctx.lineTo(15, 4); ctx.lineTo(13, 8);
      ctx.lineTo(-13, 9); ctx.lineTo(-15, 6); ctx.lineTo(-15, -6); ctx.lineTo(-13, -9);
    } else {
      ctx.moveTo(19, 0); ctx.lineTo(10, -8); ctx.lineTo(-12, -9); ctx.lineTo(-18, -7);
      ctx.lineTo(-18, 7); ctx.lineTo(-12, 9); ctx.lineTo(10, 8);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(-2, -6, 8, 12);
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText(car.name, x + w / 2, y + 140);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(car.tag, x + w / 2, y + 164);
    cards.push({ x, y, w, h, index: i });
  });

  // Start button.
  const bx = 490, by = 520, bw = 300, bh = 64;
  const hoverBtn = mouse.x > bx && mouse.x < bx + bw && mouse.y > by && mouse.y < by + bh;
  ctx.fillStyle = hoverBtn ? '#0891b2' : '#06b6d4';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#04121a';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText('START RACE  ▶', 640, by + 42);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → / A D steer · click a car, then START (or press Enter)', 640, 620);
  ctx.fillText('3 laps around the Petir Loop · 6 cars · rain, puddles, slipstream and the Gang Pintas shortcut', 640, 646);
  return { cards, startBtn: { x: bx, y: by, w: bw, h: bh } };
}

export function drawResults(ctx, game) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.66)';
  ctx.fillRect(0, 0, 1280, 800);
  const p = game.player;
  const pos = game.positionOf(p);
  ctx.textAlign = 'center';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillStyle = pos === 1 ? '#facc15' : '#ffffff';
  ctx.shadowColor = pos === 1 ? '#facc15' : '#22d3ee';
  ctx.shadowBlur = 22;
  ctx.fillText(pos === 1 ? '🏆 YOU WIN THE RAIN' : `FINISH — P${pos}`, 640, 170);
  ctx.shadowBlur = 0;
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`Total time  ${fmtTime(p.finishTime)}   ·   Best lap  ${fmtTime(p.bestLap)}${p.alleyUsed ? '   ·   Gang Pintas taken!' : ''}`, 640, 214);

  // Standings.
  panel(ctx, 390, 260, 500, 300, 0.85);
  const order = [...game.cars].sort((a, b) => (b.finished ? 1 : 0) - (a.finished ? 1 : 0) || b.totalProgress - a.totalProgress);
  ctx.font = '700 20px system-ui, monospace';
  order.forEach((car, i) => {
    const y = 302 + i * 44;
    ctx.textAlign = 'left';
    ctx.fillStyle = car.isPlayer ? '#facc15' : '#e2e8f0';
    ctx.fillText(`P${i + 1}`, 420, y);
    ctx.fillStyle = car.def.color;
    ctx.fillRect(470, y - 14, 16, 16);
    ctx.fillStyle = car.isPlayer ? '#ffffff' : '#cbd5e1';
    ctx.fillText(`${car.isPlayer ? 'YOU · ' : ''}${car.def.name}`, 500, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(car.finished ? fmtTime(car.finishTime) : `LAP ${car.lap}/${LAP_COUNT}`, 856, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Press R or click to race again', 640, 620);
}
