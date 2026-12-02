// track.js — the circuit as a sampled spline: centreline points, arc
// lengths, curvature, and the "where am I on the track?" queries the cars,
// the AI and the lap counter all use.

import { TRACK_POINTS, TRACK_HALF_WIDTH } from './config.js';

const SAMPLES_PER_SEGMENT = 28;

/** One Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build the sampled track from the control points. Each sample knows its
 * position, heading, distance along the lap, and curvature (how sharp the
 * corner is there — the AI brakes for it).
 */
export function buildTrack(points = TRACK_POINTS) {
  const n = points.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT);
      samples.push({ x, y, angle: 0, dist: 0, curve: 0 });
    }
  }
  const count = samples.length;
  // Heading and arc length from neighbours.
  let total = 0;
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 1 + count) % count];
    const cur = samples[i];
    const next = samples[(i + 1) % count];
    cur.angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    cur.dist = total;
    total += Math.hypot(next.x - cur.x, next.y - cur.y);
  }
  // Curvature from the turn between neighbouring headings, smoothed.
  for (let i = 0; i < count; i++) {
    const a0 = samples[(i - 2 + count) % count].angle;
    const a1 = samples[(i + 2 + count) % count].angle;
    let d = a1 - a0;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const segLen = Math.max(1, (samples[(i + 2) % count].dist - samples[(i - 2 + count) % count].dist + total) % total || 1);
    samples[i].curve = Math.abs(d) / Math.max(1, segLen);
  }
  // Smooth the curvature once so the AI target speed does not jump.
  const raw = samples.map((s) => s.curve);
  for (let i = 0; i < count; i++) {
    samples[i].curve = (raw[(i - 2 + count) % count] + raw[(i - 1 + count) % count] * 2 + raw[i] * 3 + raw[(i + 1) % count] * 2 + raw[(i + 2) % count]) / 9;
  }
  return { samples, count, length: total, halfWidth: TRACK_HALF_WIDTH };
}

/**
 * The sample nearest (x, y), searching a window around a hint index first
 * (cars move a little per frame, so the hint is almost always right) and
 * falling back to a full scan. Returns { index, dist, lateral } where
 * lateral is the signed distance off the centreline (positive = left).
 */
export function nearestSample(track, x, y, hint = 0) {
  const { samples, count } = track;
  let best = -1;
  let bestD2 = Infinity;
  const window = 24;
  for (let o = -window; o <= window; o++) {
    const i = (hint + o + count) % count;
    const s = samples[i];
    const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  if (bestD2 > 120 * 120) {
    // Far from the hint (teleport or first frame): scan everything.
    for (let i = 0; i < count; i++) {
      const s = samples[i];
      const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  const s = samples[best];
  const dx = x - s.x;
  const dy = y - s.y;
  const lateral = dx * -Math.sin(s.angle) + dy * Math.cos(s.angle);
  return { index: best, dist: Math.sqrt(bestD2), lateral };
}

/** The centreline point at a progress fraction (0..1) around the lap. */
export function sampleAt(track, progress) {
  const p = ((progress % 1) + 1) % 1;
  const idx = Math.floor(p * track.count) % track.count;
  return track.samples[idx];
}

/** A point offset from the centreline at a progress fraction. */
export function pointAtOffset(track, progress, lateral) {
  const s = sampleAt(track, progress);
  return {
    x: s.x + -Math.sin(s.angle) * lateral,
    y: s.y + Math.cos(s.angle) * lateral,
    angle: s.angle,
  };
}
