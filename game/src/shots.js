// Deterministic screenshot states: ?shot=start|race|alley|finish&seed=N renders one
// frozen frame of the real game, so the screenshots are true renders of this code.
import { mulberry32 } from './random.js';
import { gridSlot, pointAt, TRACK_LENGTH, ALLEY } from './track.js';
import { makeCar, stepCar, checkSlipstream, LAP_COUNT } from './cars.js';
import { PLAYER_CARS, RIVAL_DEFS } from './cars.js';
import { makeAI, stepAI } from './ai.js';

function buildField(game, seed) {
  const rng = mulberry32(seed);
  game.cars = [];
  game.ais = [];
  const playerDef = PLAYER_CARS[game.selectedCar];
  const slots = [0, 1, 2, 3, 4, 5];
  // Player starts mid-pack: slot 3, so the shot shows rivals ahead and behind.
  const order = [RIVAL_DEFS[0], RIVAL_DEFS[1], playerDef, RIVAL_DEFS[2], RIVAL_DEFS[3], RIVAL_DEFS[4]];
  order.forEach((def, i) => {
    const s = gridSlot(slots[i]);
    const car = makeCar(def, s.x, s.y, s.angle, def === playerDef);
    car.trackIndex = 0;
    game.cars.push(car);
    if (def !== playerDef) {
      const ai = makeAI(car, 0.55 + rng() * 0.35, rng);
      ai.playerRef = game.player;
      game.ais.push(ai);
    }
  });
  game.player = game.cars.find((c) => c.isPlayer);
  game.ais.forEach((ai) => { ai.playerRef = game.player; });
  return rng;
}

// Advance the race a fixed number of steps with fixed inputs (no live keys).
function simulate(game, steps, rng) {
  const dt = 1 / 60;
  for (let s = 0; s < steps; s++) {
    game.raceTime += dt;
    game.now += dt;
    for (const ai of game.ais) {
      const input = stepAI(ai, game.now, game.raceTime, rng);
      stepCar(ai.car, input, dt, game.raceTime);
    }
    // Player car: full throttle, steers toward the racing line.
    const p = game.player;
    const ahead = pointAt(p.dist + 200);
    const dx = ahead.x - p.x, dy = ahead.y - p.y;
    const want = Math.atan2(dy, dx);
    let diff = want - p.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    stepCar(p, { up: true, down: false, left: diff < -0.1, right: diff > 0.1 }, dt, game.raceTime);
    for (const car of game.cars) checkSlipstream(car, game.cars);
    game.updateEffects(dt);
  }
}

export function applyShot(game, shot, seed) {
  const rng = buildField(game, seed);
  game.state = 'race';
  game.countdownStep = 0;
  if (shot === 'start') {
    // On the grid, lights about to go: countdown 3.
    game.state = 'countdown';
    game.countdownStep = 3;
    game.countdownT = 0;
    game.raceTime = 0;
    return;
  }
  if (shot === 'race') {
    // Lap 2, mid-pack, rain hammering, the field bunched through the sweeper.
    simulate(game, 60 * 12, rng);
    game.player.lap = 2;
    game.player.lapTimes = [31.204];
    game.player.bestLap = 31.204;
    game.player.lapStart = game.raceTime - 11;
    // Only claim the slipstream when the sim actually put the player in one.
    if (game.player.slipstream) {
      game.flash = 'SLIPSTREAM!';
      game.flashColor = '#facc15';
      game.flashUntil = game.now + 99;
    }
    return;
  }
  if (shot === 'alley') {
    // Drifting through the Gang Pintas shortcut, spray flying off the puddle.
    const p = game.player;
    game.raceTime = 46.2;
    // Place the player mid-alley, sliding through the kink.
    const mid = ALLEY[1];
    const exit = ALLEY[2];
    p.x = mid.x; p.y = mid.y;
    p.angle = Math.atan2(exit.y - mid.y, exit.x - mid.x);
    p.speed = 250;
    p.slide = 0.5;
    p.drifting = true;
    p.lap = 2;
    p.lapTimes = [30.902];
    p.bestLap = 30.902;
    p.lapStart = game.raceTime - 11;
    // Rivals bunched on the main line just outside the alley.
    game.cars.forEach((c, i) => {
      if (c.isPlayer) return;
      const q = pointAt(TRACK_LENGTH * (5.2 / 12) + i * 46);
      c.x = q.x; c.y = q.y; c.angle = q.angle; c.speed = 210 + i * 8;
    });
    game.flash = 'GANG PINTAS!';
    game.flashColor = '#22d3ee';
    game.flashUntil = game.now + 99;
    return;
  }
  if (shot === 'finish') {
    // Chequered flag: the player wins by a nose, results about to show.
    simulate(game, 60 * 95, rng);
    game.player.finished = true;
    game.player.finishTime = 93.958;
    game.player.lapTimes = [31.204, 30.851, 31.903];
    game.player.bestLap = 30.851;
    game.player.lap = LAP_COUNT;
    // The player won: put their progress ahead of the field for the board.
    game.player.totalProgress = Math.max(...game.cars.map((c) => c.totalProgress)) + 1;
    // Standings times follow the finishing order, so the board reads true.
    const order = [...game.cars].sort((a, b) => b.totalProgress - a.totalProgress);
    order.forEach((c, i) => {
      if (c.isPlayer) return;
      if (i < 2) { c.finished = true; c.finishTime = 93.958 + 1.4 + i * 1.9; }
    });
    game.state = 'finish';
    return;
  }
}
