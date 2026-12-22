// Cinder Canyon circuit: a closed loop of road segments with curves, hills,
// roadside scenery, item-box rows and a start gantry. Built once from a seed
// so every race (and every screenshot) runs on the same track.

import { ROAD, makeRng } from './config.js';

const LENGTH = { none: 0, short: 14, medium: 26, long: 42 };
const CURVE = { none: 0, easy: 2, medium: 4, hard: 6 };
const HILL = { none: 0, low: 5, medium: 10, high: 16 };

// Scenery kinds the renderer knows how to draw, grouped by canyon zone.
const ZONES = [
  ['cactus', 'rock', 'sign', 'lamp'],
  ['pine', 'rock', 'flag', 'lamp'],
  ['mesa', 'cactus', 'arch', 'sign'],
  ['pine', 'flag', 'rock', 'lamp'],
];

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    sprites: [],
    karts: [],
    itemRow: null, // offsets of item boxes on this segment, if any
    looped: false,
    fog: 0,
    clip: 0,
    p1: { world: { y: lastY(segments), z: n * ROAD.segmentLength }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * ROAD.segmentLength }, camera: {}, screen: {} },
  });
}

function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + y * ROAD.segmentLength;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, (curve * n) / enter, easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, curve * (1 - n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

function easeInOut(a, b, t) {
  return a + (b - a) * ((-Math.cos(t * Math.PI) / 2) + 0.5);
}

// The lap, section by section: a fast start straight, a climbing S-bend, a
// hairpin over the ridge (the shortcut hill), a downhill slalom and a long
// final sweep back to the gantry. Curves push the kart outward, so the fast
// line is learned, not held down.
function buildSections(segments) {
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.short, CURVE.none, HILL.none);
  addRoad(segments, LENGTH.short, LENGTH.short, LENGTH.short, CURVE.easy, HILL.low);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, HILL.medium);
  addRoad(segments, LENGTH.short, LENGTH.medium, LENGTH.short, CURVE.hard, HILL.high);
  addRoad(segments, LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.easy, -HILL.low);
  addRoad(segments, LENGTH.long, LENGTH.medium, LENGTH.medium, CURVE.medium, -HILL.medium);
  addRoad(segments, LENGTH.short, LENGTH.short, LENGTH.medium, -CURVE.hard, HILL.low);
  addRoad(segments, LENGTH.medium, LENGTH.long, LENGTH.medium, CURVE.easy, -HILL.high);
  addRoad(segments, LENGTH.short, LENGTH.medium, LENGTH.short, -CURVE.medium, HILL.medium);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.long, CURVE.none, -HILL.medium);
}

function plantScenery(segments, rng) {
  const total = segments.length;
  for (let i = 0; i < total; i++) {
    const zone = ZONES[Math.floor((i / total) * ZONES.length) % ZONES.length];
    const seg = segments[i];
    // Item-box rows: three boxes across the road, roughly every 52 segments.
    if (i > 30 && i % 52 === 0) seg.itemRow = [-0.55, 0, 0.55];
    if (i < 12) continue; // keep the grid and gantry clear
    const roll = rng();
    if (roll < 0.34) {
      seg.sprites.push({ kind: zone[Math.floor(rng() * zone.length)], offset: -(1.7 + rng() * 2.6) });
    } else if (roll < 0.62) {
      seg.sprites.push({ kind: zone[Math.floor(rng() * zone.length)], offset: 1.7 + rng() * 2.6 });
    }
    if (rng() < 0.1) {
      seg.sprites.push({ kind: 'rock', offset: (rng() < 0.5 ? -1 : 1) * (3.4 + rng() * 3) });
    }
    // Cheering crowd boards on the home straight and the ridge hairpin.
    if ((i > total - 46 && i % 4 === 0) || (i > 168 && i < 196 && i % 4 === 0)) {
      seg.sprites.push({ kind: 'crowd', offset: i % 8 === 0 ? -2.5 : 2.5 });
    }
  }
  // Start gantry + chequered line live on segment 0 (renderer special-cases it).
  segments[2].sprites.push({ kind: 'gantry', offset: 0 });
}

// A tiny top-down outline for the HUD minimap: integrate heading from curve.
function buildMinimap(segments) {
  const points = [];
  let x = 0;
  let y = 0;
  let heading = -Math.PI / 2;
  for (const seg of segments) {
    heading += seg.curve * 0.0055;
    x += Math.cos(heading);
    y += Math.sin(heading);
    points.push({ x, y });
  }
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX || 1;
  const spanY = Math.max(...ys) - minY || 1;
  return points.map((p) => ({ x: (p.x - minX) / spanX, y: (p.y - minY) / spanY }));
}

export function buildTrack(seed = 7) {
  const segments = [];
  buildSections(segments);
  // Close the loop vertically: ease the last stretch back to y=0.
  const tail = segments.slice(-40);
  const drift = lastY(segments);
  tail.forEach((seg, i) => {
    const t = (i + 1) / tail.length;
    seg.p2.world.y -= drift * t;
    if (i + 1 < tail.length) tail[i + 1].p1.world.y = seg.p2.world.y;
  });
  plantScenery(segments, makeRng(seed));
  return {
    segments,
    length: segments.length * ROAD.segmentLength,
    minimap: buildMinimap(segments),
  };
}

export function segmentAt(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / ROAD.segmentLength) % n;
  return track.segments[(idx + n) % n];
}

// Wrap a distance into [0, trackLength) for segment lookups.
export function wrapZ(track, z) {
  const len = track.length;
  return ((z % len) + len) % len;
}
