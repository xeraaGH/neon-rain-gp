// Rival AI: follow the racing line, brake for corners, rubber-band to keep the
// field close, and sometimes take the Gang Pintas alley. One job: drive the rivals.
import { clamp, angleDiff } from './random.js';
import {
  TRACK_LENGTH, pointAt, curvatureAt, nearestOnTrack, alleyAt,
  ALLEY_ENTRY, ALLEY_EXIT, ALLEY_LENGTH,
} from './track.js';

export function makeAI(car, skill, rng) {
  return {
    car, skill, // 0..1, higher = faster and cleaner
    targetSpeed: 0,
    useAlley: false,
    alleyDecidedLap: 0,
    mistakeUntil: 0,
    nextMistakeAt: 8 + rng() * 20,
    wobble: rng() * Math.PI * 2,
  };
}

// Decide the next input for one rival. now/raceTime in seconds.
export function stepAI(ai, now, raceTime, rng) {
  const car = ai.car;
  if (car.finished) return { up: false, down: false, left: false, right: false };

  const p = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = p.index;

  // Decide on the alley once per lap, at the approach to checkpoint 4.
  if (car.lap !== ai.alleyDecidedLap && p.dist > ALLEY_ENTRY.dist - 416 && p.dist < ALLEY_ENTRY.dist) {
    ai.alleyDecidedLap = car.lap;
    ai.useAlley = rng() < 0.28;
  }

  // Target point: far ahead on the line (or the alley, when committed to it).
  let tx, ty, targetAngle;
  const inAlley = alleyAt(car.x, car.y).inAlley || ai.useAlley;
  if (ai.useAlley && p.dist > ALLEY_ENTRY.dist - 320 && p.dist < ALLEY_EXIT.dist) {
    // Steer through the alley: aim at its far end, then rejoin at the exit.
    const exit = ALLEY_EXIT;
    const ahead = p.dist < ALLEY_ENTRY.dist ? ALLEY_ENTRY : exit;
    tx = ahead.x; ty = ahead.y;
    targetAngle = Math.atan2(ty - car.y, tx - car.x);
  } else {
    const look = 144 + car.speed * 0.5;
    const ahead = pointAt(p.dist + look);
    // Aim slightly inside the corner: offset toward the inside of the turn.
    const curv = curvatureAt(p.dist + look);
    const inside = clamp(-curv * 260, -20, 20);
    const nx = -Math.sin(ahead.angle), ny = Math.cos(ahead.angle);
    tx = ahead.x + nx * inside;
    ty = ahead.y + ny * inside;
    targetAngle = Math.atan2(ty - car.y, tx - car.x);
  }

  // Target speed from the corner ahead: brake early, carry speed out.
  const curvAhead = Math.abs(curvatureAt(p.dist + 208));
  let target = car.def.topSpeed * clamp(1 - curvAhead * 1.9, 0.42, 1);
  // Occasional mistake: brake too late, run wide, lose time.
  if (raceTime > ai.nextMistakeAt && ai.mistakeUntil <= 0) {
    ai.mistakeUntil = raceTime + 1.1;
    ai.nextMistakeAt = raceTime + 14 + rng() * 22;
  }
  if (raceTime < ai.mistakeUntil) target *= 1.18; // too fast in: overshoots, scrubs the wall
  if (raceTime >= ai.mistakeUntil && ai.mistakeUntil > 0) ai.mistakeUntil = 0;

  // Rubber banding: the field stays close for the whole race.
  const player = ai.playerRef;
  if (player) {
    const gap = player.totalProgress - car.totalProgress;
    if (gap > 420) target *= 1.06; // rival behind the player: push
    else if (gap < -420) target *= 0.95; // rival ahead: ease off
  }
  target *= 0.9 + ai.skill * 0.12;

  // A little human wobble on the racing line.
  const wob = Math.sin(now * 1.7 + ai.wobble) * 0.06;
  const diff = angleDiff(car.angle, targetAngle) + wob;

  const input = { up: false, down: false, left: false, right: false };
  if (car.speed < target) input.up = true;
  else if (car.speed > target + 26) input.down = true;
  if (diff > 0.08) input.right = true;
  else if (diff < -0.08) input.left = true;
  return input;
}
