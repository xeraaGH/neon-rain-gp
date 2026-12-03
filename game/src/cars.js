// Car definitions and arcade driving physics. One job: how a car moves and feels.
import { clamp } from './random.js';
import {
  HALF_WIDTH, ALLEY_HALF_WIDTH, TRACK_LENGTH, CHECKPOINTS,
  nearestOnTrack, alleyAt, puddleAt, progressFor,
} from './track.js';

// The three cars the player can pick: same league, different silhouettes and feel.
export const PLAYER_CARS = [
  {
    id: 'komet', name: 'KOMET', tag: 'Top speed · loose tail',
    color: '#22d3ee', dark: '#0e7490', topSpeed: 246, accel: 121, grip: 2.5, shape: 'wedge',
  },
  {
    id: 'badai', name: 'BADAI', tag: 'Grip · forgiving',
    color: '#f472b6', dark: '#9d174d', topSpeed: 229, accel: 134, grip: 3.4, shape: 'hatch',
  },
  {
    id: 'petir', name: 'PETIR', tag: 'Launch · punchy',
    color: '#facc15', dark: '#a16207', topSpeed: 236, accel: 153, grip: 2.9, shape: 'gt',
  },
];

export const LAP_COUNT = 3;

// The five rivals: each a different colour and silhouette so the field reads at a glance.
export const RIVAL_DEFS = [
  { name: 'SRI', color: '#4ade80', dark: '#166534', topSpeed: 238, accel: 128, grip: 2.9, shape: 'gt' },
  { name: 'RIZ', color: '#fb923c', dark: '#9a3412', topSpeed: 242, accel: 124, grip: 2.7, shape: 'wedge' },
  { name: 'DEA', color: '#a78bfa', dark: '#5b21b6', topSpeed: 233, accel: 131, grip: 3.1, shape: 'hatch' },
  { name: 'BAY', color: '#f87171', dark: '#991b1b', topSpeed: 239, accel: 127, grip: 2.8, shape: 'wedge' },
  { name: 'KIM', color: '#e2e8f0', dark: '#475569', topSpeed: 235, accel: 130, grip: 3.0, shape: 'gt' },
];

export function makeCar(def, x, y, angle, isPlayer) {
  return {
    def, isPlayer: !!isPlayer,
    x, y, angle, speed: 0, slide: 0,
    trackIndex: 0, dist: 0, lap: 1, totalProgress: 0,
    nextCheckpoint: 1, finished: false, finishTime: 0,
    lapStart: 0, lapTimes: [], bestLap: 0,
    drifting: false, scraping: false, inPuddle: false, slipstream: false,
    wrongWay: false, alleyUsed: false, lastTotal: 0,
  };
}

// One physics step. input: { up, down, left, right } booleans. dt in seconds.
export function stepCar(car, input, dt, raceTime) {
  const def = car.def;
  const speed01 = clamp(car.speed / def.topSpeed, 0, 1);

  // Throttle / brake / reverse.
  if (input.up) car.speed += def.accel * (1 - speed01 * 0.55) * dt;
  else if (input.down) {
    car.speed -= (car.speed > 9 ? 216 : 65) * dt;
  } else {
    car.speed -= car.speed * 0.32 * dt; // coast drag
  }
  if (car.speed < -50) car.speed = -50;

  // Slipstream: a tuck behind another car lifts the top speed.
  const top = def.topSpeed * (car.slipstream ? 1.09 : 1);

  // Steering: less bite at very high speed, more when drifting.
  const steerAuthority = 2.6 - speed01 * 1.15;
  const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  car.drifting = Math.abs(steer) > 0 && car.speed > 108 && Math.abs(car.slide) > 0.12;
  car.angle += steer * steerAuthority * dt * clamp(car.speed / 86, -1, 1) * (car.drifting ? 1.25 : 1);

  // Velocity follows the nose, with a lateral slide that lags behind the heading.
  const targetSlide = car.drifting ? steer * 0.55 : steer * 0.12 * speed01;
  car.slide += (targetSlide - car.slide) * Math.min(1, dt * (car.drifting ? 3.2 : 5.5));
  const moveAngle = car.angle + car.slide * 0.5;
  car.x += Math.cos(moveAngle) * car.speed * dt;
  car.y += Math.sin(moveAngle) * car.speed * dt;

  // Puddle: drag + spray + a small yaw kick.
  car.inPuddle = !!puddleAt(car.x, car.y);
  if (car.inPuddle && car.speed > 43) {
    car.speed -= 33 * dt;
    car.angle += (Math.random() - 0.5) * 0.35 * dt;
  }

  // Street walls: the road has barriers. Scrape along them, lose speed, throw sparks.
  car.scraping = false;
  const al = alleyAt(car.x, car.y);
  if (al.inAlley) {
    const d = al.dist;
    if (d > ALLEY_HALF_WIDTH) {
      car.speed *= 1 - Math.min(0.5, (d - ALLEY_HALF_WIDTH) * 0.02);
      car.scraping = car.speed > 58;
    }
  } else {
    const n = nearestOnTrack(car.x, car.y, car.trackIndex);
    car.trackIndex = n.index;
    if (n.lateral > HALF_WIDTH) {
      const over = n.lateral - HALF_WIDTH;
      const dx = car.x - n.px, dy = car.y - n.py;
      const len = Math.hypot(dx, dy) || 1;
      car.x = n.px + (dx / len) * HALF_WIDTH;
      car.y = n.py + (dy / len) * HALF_WIDTH;
      car.speed *= 1 - Math.min(0.45, over * 0.012);
      car.scraping = car.speed > 58;
    }
  }

  if (car.speed > top) car.speed = top;

  // Progress + checkpoints + laps.
  const p = progressFor(car.x, car.y, car.trackIndex);
  car.trackIndex = p.index;
  car.dist = p.dist;
  car.totalProgress = (car.lap - 1) * TRACK_LENGTH + car.dist;
  car.wrongWay = car.speed > 29 && car.totalProgress < car.lastTotal - 4 && !car.finished;
  car.lastTotal = car.totalProgress;

  const cp = checkpointNear(car);
  if (cp !== -1) {
    if (cp === car.nextCheckpoint) {
      if (cp === 0) completeLap(car, raceTime);
      car.nextCheckpoint = (cp + 1) % 12;
    } else if (cp === 8 && car.nextCheckpoint === 5) {
      // Gang Pintas: entered at checkpoint 4, rejoined at 8 — the skip counts.
      car.nextCheckpoint = 9;
      car.alleyUsed = true;
    }
  }
  return car;
}

function checkpointNear(car) {
  for (let i = 0; i < CHECKPOINTS.length; i++) {
    const c = CHECKPOINTS[i];
    if (Math.hypot(car.x - c.x, car.y - c.y) < 83) return i;
  }
  return -1;
}

function completeLap(car, raceTime) {
  if (car.finished) return;
  const lapTime = raceTime - car.lapStart;
  if (lapTime > 5) {
    car.lapTimes.push(lapTime);
    if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
  }
  car.lap += 1;
  car.lapStart = raceTime;
  if (car.lap > LAP_COUNT) {
    car.finished = true;
    car.finishTime = raceTime;
    car.lap = LAP_COUNT;
  }
}

// Slipstream check: is `car` tucked behind `other`?
export function checkSlipstream(car, others) {
  car.slipstream = false;
  for (const o of others) {
    if (o === car || o.finished) continue;
    const d = Math.hypot(car.x - o.x, car.y - o.y);
    if (d < 125 && d > 8) {
      const ahead = Math.cos(car.angle) * (o.x - car.x) + Math.sin(car.angle) * (o.y - car.y);
      if (ahead > 0) { car.slipstream = true; return; }
    }
  }
}
