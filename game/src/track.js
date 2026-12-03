// The Petir Loop: a night street circuit through a neon city, plus the Gang Pintas
// shortcut alley that cuts the chicane. One job: track geometry, progress, puddles.
import { mulberry32, clamp, lerp } from './random.js';

export const WORLD_W = 2560;
export const WORLD_H = 1600;
export const HALF_WIDTH = 58;
export const ALLEY_HALF_WIDTH = 24;
export const LAP_COUNT = 3;

// Control points of the closed loop, clockwise from the start/finish straight.
const CONTROL = [
  [400, 1248], [1120, 1280], [1840, 1264], [2272, 1152], [2368, 832],
  [2240, 512], [1840, 352], [1360, 384], [1120, 528], [1248, 768],
  [992, 992], [608, 1024], [352, 896], [288, 1120],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleCenterline() {
  const pts = [];
  const n = CONTROL.length;
  const PER = 48;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < PER; k++) pts.push(catmullRom(p0, p1, p2, p3, k / PER));
  }
  return pts;
}

function cumulativeLengths(pts) {
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return cum;
}

// --- built once ---
export const CENTER = sampleCenterline();
export const CUM = cumulativeLengths(CENTER);
export const TRACK_LENGTH = CUM[CUM.length - 1];
const N = CENTER.length;

export function pointAt(dist) {
  let d = ((dist % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  let lo = 0, hi = CUM.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (CUM[mid] <= d) lo = mid; else hi = mid;
  }
  const segLen = CUM[lo + 1] - CUM[lo] || 1;
  const t = (d - CUM[lo]) / segLen;
  const a = CENTER[lo % N], b = CENTER[(lo + 1) % N];
  const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t);
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return { x, y, angle: ang, index: lo };
}

export function curvatureAt(dist) {
  const a = pointAt(dist - 72).angle, b = pointAt(dist + 72).angle;
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d; // signed turn over 90 units: big |value| = sharp corner
}

// --- checkpoints: 12 around the loop ---
export const CHECKPOINTS = [];
for (let i = 0; i < 12; i++) {
  const p = pointAt((i / 12) * TRACK_LENGTH);
  CHECKPOINTS.push({ x: p.x, y: p.y, dist: (i / 12) * TRACK_LENGTH, index: i });
}

// --- the Gang Pintas alley: checkpoint 4 -> checkpoint 8, straight chord with a kink ---
export const ALLEY_ENTRY = CHECKPOINTS[4];
export const ALLEY_EXIT = CHECKPOINTS[8];
const ALLEY_MID = {
  x: lerp(ALLEY_ENTRY.x, ALLEY_EXIT.x, 0.5) + 46,
  y: lerp(ALLEY_ENTRY.y, ALLEY_EXIT.y, 0.5) - 18,
};
export const ALLEY = [ALLEY_ENTRY, ALLEY_MID, ALLEY_EXIT];
export const ALLEY_LENGTH = Math.hypot(ALLEY_MID.x - ALLEY_ENTRY.x, ALLEY_MID.y - ALLEY_ENTRY.y)
  + Math.hypot(ALLEY_EXIT.x - ALLEY_MID.x, ALLEY_EXIT.y - ALLEY_MID.y);
export const ALLEY_SAVES = (ALLEY_EXIT.dist - ALLEY_ENTRY.dist) - ALLEY_LENGTH;

function distToPolyline(x, y, poly) {
  let best = Infinity, bestT = 0, total = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i], b = poly[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((x - a.x) * dx + (y - a.y) * dy) / len2;
    t = clamp(t, 0, 1);
    const px = a.x + dx * t, py = a.y + dy * t;
    const d = Math.hypot(x - px, y - py);
    const segLen = Math.sqrt(len2);
    if (d < best) { best = d; bestT = (total + t * segLen) / ALLEY_LENGTH; }
    total += segLen;
  }
  return { dist: best, t: bestT };
}

// Returns { inAlley, t, dist } — t is 0..1 along the alley, dist is px from its centreline.
export function alleyAt(x, y) {
  const r = distToPolyline(x, y, ALLEY);
  return r.dist < ALLEY_HALF_WIDTH + 14
    ? { inAlley: true, t: r.t, dist: r.dist }
    : { inAlley: false, t: 0, dist: r.dist };
}

// Nearest centerline sample near a previous index (local search keeps it stable).
export function nearestOnTrack(x, y, hintIndex = 0) {
  let best = Infinity, bestIdx = hintIndex;
  const WIN = 140;
  for (let k = -WIN; k <= WIN; k++) {
    const i = (hintIndex + k + N * 4) % N;
    const p = CENTER[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < best) { best = d; bestIdx = i; }
  }
  // If the hint was stale (teleport / first frame), fall back to a global search.
  if (best > 190 * 190) {
    for (let i = 0; i < N; i += 2) {
      const p = CENTER[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < best) { best = d; bestIdx = i; }
    }
  }
  const p = CENTER[bestIdx];
  const q = CENTER[(bestIdx + 1) % N];
  // Project onto the segment for a smooth distance.
  const dx = q[0] - p[0], dy = q[1] - p[1];
  const len2 = dx * dx + dy * dy || 1;
  let t = ((x - p[0]) * dx + (y - p[1]) * dy) / len2;
  t = clamp(t, 0, 1);
  const px = p[0] + dx * t, py = p[1] + dy * t;
  const lateral = Math.hypot(x - px, y - py);
  const dist = CUM[bestIdx] + t * Math.sqrt(len2);
  return { dist, lateral, index: bestIdx, angle: Math.atan2(dy, dx), px, py };
}

// Progress along the lap for a car: alley cars map onto the distance they skipped.
export function progressFor(x, y, hintIndex = 0) {
  const al = alleyAt(x, y);
  if (al.inAlley) {
    return {
      dist: ALLEY_ENTRY.dist + al.t * (ALLEY_EXIT.dist - ALLEY_ENTRY.dist),
      lateral: 0, index: hintIndex, inAlley: true, alleyT: al.t,
    };
  }
  const n = nearestOnTrack(x, y, hintIndex);
  return { ...n, inAlley: false, alleyT: 0 };
}

// --- puddles: three on the main line, one big one mid-alley ---
export const PUDDLES = [0.16, 0.52, 0.83].map((f, i) => {
  const p = pointAt(f * TRACK_LENGTH);
  return { x: p.x, y: p.y, r: 42 + i * 6 };
});
PUDDLES.push({
  x: lerp(ALLEY_MID.x, ALLEY_EXIT.x, 0.35),
  y: lerp(ALLEY_MID.y, ALLEY_EXIT.y, 0.35),
  r: 51, alley: true,
});

export function puddleAt(x, y) {
  for (const p of PUDDLES) {
    if (Math.hypot(x - p.x, y - p.y) < p.r) return p;
  }
  return null;
}

// --- start grid: six slots behind the line, two columns ---
export function gridSlot(i) {
  const s = pointAt(0);
  const back = 42 + Math.floor(i / 2) * 54;
  const side = (i % 2 === 0 ? -1 : 1) * 32;
  const nx = -Math.sin(s.angle), ny = Math.cos(s.angle);
  return {
    x: s.x - Math.cos(s.angle) * back + nx * side,
    y: s.y - Math.sin(s.angle) * back + ny * side,
    angle: s.angle,
  };
}

// --- city blocks outside the road, for the night-city backdrop (seeded, stable) ---
export const BUILDINGS = (() => {
  const rng = mulberry32(20261202);
  const blocks = [];
  for (let gx = 0; gx < 26; gx++) {
    for (let gy = 0; gy < 16; gy++) {
      const bx = 64 + gx * 100, by = 64 + gy * 100;
      if (bx > 2460 || by > 1500) continue;
      // Keep clear of the road.
      let clear = true;
      for (let i = 0; i < N; i += 6) {
        if (Math.hypot(CENTER[i][0] - (bx + 35), CENTER[i][1] - (by + 30)) < HALF_WIDTH + 62) { clear = false; break; }
      }
      if (!clear) continue;
      if (rng() < 0.25) continue;
      const w = 52 + rng() * 26, h = 44 + rng() * 26;
      const windows = [];
      const cols = Math.floor(w / 14), rows = Math.floor(h / 14);
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        if (rng() < 0.42) windows.push([c, r, rng()]);
      }
      blocks.push({ x: bx, y: by, w, h, hue: rng(), windows });
    }
  }
  return blocks;
})();

// Neon edge lines for rendering: left/right offset polylines.
function offsetPolyline(side) {
  const out = [];
  for (let i = 0; i < N; i++) {
    const a = CENTER[i], b = CENTER[(i + 1) % N];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const nx = -Math.sin(ang) * side, ny = Math.cos(ang) * side;
    out.push([a[0] + nx, a[1] + ny]);
  }
  return out;
}
export const EDGE_LEFT = offsetPolyline(-HALF_WIDTH);
export const EDGE_RIGHT = offsetPolyline(HALF_WIDTH);
