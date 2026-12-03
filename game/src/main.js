// Boot, game loop and state machine for Neon Rain GP.
// States: title -> countdown -> race -> finish. ?shot= renders one frozen frame.
import { mulberry32, clamp, lerp } from './random.js';
import { TRACK_LENGTH, gridSlot, pointAt } from './track.js';
import { PLAYER_CARS, RIVAL_DEFS, makeCar, stepCar, checkSlipstream, LAP_COUNT } from './cars.js';
import { makeAI, stepAI } from './ai.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld, drawRain } from './render.js';
import { drawHUD, drawTitle, drawResults, fmtTime } from './hud.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// Exposed for play-testing from the console / CDP; the game never reads it.
window.__game = null;

const game = {
  state: 'title',
  selectedCar: 1, // BADAI by default: the forgiving one
  cars: [],
  ais: [],
  player: null,
  raceTime: 0,
  now: 0,
  countdownStep: 3,
  countdownT: 0,
  flash: null,
  flashColor: '#facc15',
  flashUntil: 0,
  camX: 800, camY: 500, zoom: 0.85,
  fx: { skid: [], smoke: [], sparks: [] },
  rain: [],
  titleLayout: null,
  lastFlashAlley: false,
};

const input = createInput(canvas);
const audio = createAudio();

// Rain drops live in screen space.
for (let i = 0; i < 130; i++) {
  game.rain.push({ x: Math.random() * 1280, y: Math.random() * 800, v: 520 + Math.random() * 260 });
}

game.positionOf = (car) => {
  const order = [...game.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  return order.indexOf(car) + 1;
};

game.updateEffects = (dt) => {
  // Skid marks from drifting rear wheels.
  for (const car of game.cars) {
    if (car.drifting && car.speed > 86) {
      const bx = car.x - Math.cos(car.angle) * 13, by = car.y - Math.sin(car.angle) * 13;
      const nx = -Math.sin(car.angle), ny = Math.cos(car.angle);
      for (const s of [-7, 7]) {
        game.fx.skid.push({
          x1: bx + nx * s, y1: by + ny * s,
          x2: bx + nx * s - Math.cos(car.angle + car.slide) * car.speed * dt * 1.4,
          y2: by + ny * s - Math.sin(car.angle + car.slide) * car.speed * dt * 1.4,
          a: 0.55,
        });
      }
      if (game.fx.skid.length > 420) game.fx.skid.splice(0, game.fx.skid.length - 420);
      // Smoke puffs.
      if (Math.random() < 0.6) {
        game.fx.smoke.push({ x: bx, y: by, r: 5 + Math.random() * 5, a: 0.4, vx: (Math.random() - 0.5) * 20, vy: -14 });
      }
    }
    // Puddle spray.
    if (car.inPuddle && car.speed > 65 && Math.random() < 0.5) {
      game.fx.smoke.push({
        x: car.x - Math.cos(car.angle) * 12, y: car.y - Math.sin(car.angle) * 12,
        r: 3 + Math.random() * 4, a: 0.5, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
      });
    }
    // Wall sparks.
    if (car.scraping && Math.random() < 0.7) {
      game.fx.sparks.push({
        x: car.x + (Math.random() - 0.5) * 22, y: car.y + (Math.random() - 0.5) * 22,
        a: 0.9, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, life: 0.25,
      });
    }
  }
  for (const p of game.fx.smoke) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.r += 26 * dt; p.a -= 0.5 * dt;
  }
  game.fx.smoke = game.fx.smoke.filter((p) => p.a > 0);
  for (const p of game.fx.sparks) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.life -= dt; p.a = Math.max(0, p.life / 0.25);
  }
  game.fx.sparks = game.fx.sparks.filter((p) => p.life > 0);
  for (const m of game.fx.skid) m.a -= 0.02 * dt;
  game.fx.skid = game.fx.skid.filter((m) => m.a > 0.04);
  // Rain falls.
  for (const d of game.rain) {
    d.y += d.v * dt;
    d.x -= 60 * dt;
    if (d.y > 800) { d.y = -14; d.x = Math.random() * 1340; }
    if (d.x < -10) d.x = 1290;
  }
};

function startRace() {
  const rng = mulberry32((Math.random() * 1e9) | 0);
  game.cars = [];
  game.ais = [];
  game.fx = { skid: [], smoke: [], sparks: [] };
  game.raceTime = 0;
  game.flash = null;
  const defs = [...RIVAL_DEFS];
  const playerDef = PLAYER_CARS[game.selectedCar];
  // Shuffle rivals, player starts P4 — mid-pack, a race to win.
  for (let i = defs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [defs[i], defs[j]] = [defs[j], defs[i]];
  }
  const order = [defs[0], defs[1], defs[2], playerDef, defs[3], defs[4]];
  order.forEach((def, i) => {
    const s = gridSlot(i);
    const car = makeCar(def, s.x, s.y, s.angle, def === playerDef);
    game.cars.push(car);
    if (def !== playerDef) game.ais.push(makeAI(car, 0.55 + rng() * 0.4, rng));
  });
  game.player = game.cars.find((c) => c.isPlayer);
  game.ais.forEach((ai) => { ai.playerRef = game.player; });
  game.state = 'countdown';
  game.countdownStep = 3;
  game.countdownT = 0;
  audio.unlock();
}

function step(dt) {
  game.now += dt;
  const menu = input.pollMenu();

  if (game.state === 'title') {
    // Mouse: pick a car card, or START. Enter also starts.
    if (game.titleLayout) {
      if (menu.clicked) {
        for (const card of game.titleLayout.cards) {
          if (menu.clickX > card.x && menu.clickX < card.x + card.w &&
              menu.clickY > card.y && menu.clickY < card.y + card.h) {
            game.selectedCar = card.index;
            audio.unlock();
          }
        }
        const b = game.titleLayout.startBtn;
        if (menu.clickX > b.x && menu.clickX < b.x + b.w && menu.clickY > b.y && menu.clickY < b.y + b.h) {
          startRace();
          return;
        }
      }
      if (menu.pressed.has('Enter') || menu.pressed.has('Space')) { startRace(); return; }
    }
    // Idle camera: slow drift over the circuit.
    game.camX = 1280 + Math.sin(game.now * 0.08) * 350;
    game.camY = 800 + Math.cos(game.now * 0.06) * 210;
    game.zoom = 0.45;
    return;
  }

  if (game.state === 'countdown') {
    game.countdownT += dt;
    const stepLen = 0.75;
    const n = 3 - Math.floor(game.countdownT / stepLen);
    if (n !== game.countdownStep) {
      game.countdownStep = n;
      audio.beep(n <= 0);
    }
    if (game.countdownT >= stepLen * 3 + 0.45) {
      game.state = 'race';
      game.flash = 'GO!';
      game.flashColor = '#4ade80';
      game.flashUntil = game.now + 0.9;
    }
    updateCamera(dt);
    return;
  }

  if (game.state === 'race') {
    game.raceTime += dt;
    const p = game.player;
    // Player input (locked during countdown).
    const pin = { up: input.up, down: input.down, left: input.left, right: input.right };
    stepCar(p, pin, dt, game.raceTime);
    for (const ai of game.ais) {
      stepCar(ai.car, stepAI(ai, game.now, game.raceTime, Math.random), dt, game.raceTime);
    }
    for (const car of game.cars) checkSlipstream(car, game.cars);
    game.updateEffects(dt);

    // Flash messages.
    if (p.alleyUsed && !game.lastFlashAlley) {
      game.flash = 'GANG PINTAS!';
      game.flashColor = '#22d3ee';
      game.flashUntil = game.now + 1.4;
      game.lastFlashAlley = true;
    }
    if (!p.alleyUsed) game.lastFlashAlley = false;
    if (p.slipstream && game.raceTime > 2) {
      game.flash = 'SLIPSTREAM!';
      game.flashColor = '#facc15';
      game.flashUntil = game.now + 0.8;
    }
    if (p.lap === LAP_COUNT && !p.finished && p.lapTimes.length === LAP_COUNT - 1) {
      game.flash = 'FINAL LAP';
      game.flashColor = '#ffffff';
      game.flashUntil = game.now + 1.6;
    }
    audio.setEngine(clamp(p.speed / p.def.topSpeed, 0, 1), true);
    audio.skid(p.drifting);

    if (p.finished) {
      game.state = 'finish';
      audio.jingle();
    }
    updateCamera(dt);
    return;
  }

  if (game.state === 'finish') {
    if (menu.pressed.has('KeyR') || menu.clicked) {
      game.state = 'title';
      game.cars = [];
      game.ais = [];
      game.player = null;
    }
    updateCamera(dt);
  }
}

function updateCamera(dt) {
  const p = game.player;
  if (!p) return;
  const look = 144;
  const tx = p.x + Math.cos(p.angle) * look;
  const ty = p.y + Math.sin(p.angle) * look;
  const k = Math.min(1, dt * 4.5);
  game.camX = lerp(game.camX, tx, k);
  game.camY = lerp(game.camY, ty, k);
  const targetZoom = 1.0 - clamp(p.speed / 240, 0, 1) * 0.12;
  game.zoom = lerp(game.zoom, targetZoom, Math.min(1, dt * 2));
  // Keep the camera inside the world.
  const vw = 640 / game.zoom, vh = 400 / game.zoom;
  game.camX = clamp(game.camX, vw - 60, 2560 - vw + 60);
  game.camY = clamp(game.camY, vh - 60, 1600 - vh + 60);
}

function render() {
  ctx.clearRect(0, 0, 1280, 800);
  const view = { camX: game.camX, camY: game.camY, zoom: game.zoom };
  const cars = game.cars.length ? game.cars : [];
  drawWorld(ctx, view, cars, game.fx, game.now, game.state);
  drawRain(ctx, game.rain, 1280, 800);
  if (game.state === 'title') {
    game.titleLayout = drawTitle(ctx, game, input.mouse);
  } else {
    if (game.state === 'countdown' || game.state === 'race') drawHUD(ctx, game);
    if (game.state === 'finish') drawResults(ctx, game);
  }
}

let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  step(dt);
  render();
  requestAnimationFrame(frame);
}

// Screenshot mode: one frozen frame, no loop, no waiting on input.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  const seed = parseInt(params.get('seed') || '1', 10);
  game.now = 0;
  applyShot(game, shot, seed);
  // Settle the camera on the player, then draw once.
  const p = game.player;
  if (p) {
    // Tight framing per shot: the cover shows the pack and a corner, not the whole map.
    const zooms = { race: 1.15, start: 1.0, alley: 1.2, finish: 0.55 };
    game.zoom = zooms[shot] ?? 0.9;
    if (shot === 'finish') { game.camX = 1280; game.camY = 800; }
    else {
      game.camX = p.x + Math.cos(p.angle) * 60;
      game.camY = p.y + Math.sin(p.angle) * 60;
      const vw = 640 / game.zoom, vh = 400 / game.zoom;
      game.camX = clamp(game.camX, vw - 60, 2560 - vw + 60);
      game.camY = clamp(game.camY, vh - 60, 1600 - vh + 60);
    }
  }
  render();
  window.__game = game;
  document.title = `Neon Rain GP — shot ${shot}`;
} else {
  window.__game = game;
  requestAnimationFrame(frame);
}
