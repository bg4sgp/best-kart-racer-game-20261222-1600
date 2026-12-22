// Track building: turns a track's section list into road segments with curves,
// hills, scenery, item crates and boost pads, plus the minimap outline.

import { VIEW } from "./config.js";
import { clamp, easeIn, easeInOut, lerp, wrapDistance } from "./rng.js";

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: lastY(segments), z: n * VIEW.segLen }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * VIEW.segLen }, camera: {}, screen: {} },
    sprites: [],   // roadside scenery: {kind, offset}
    crates: [],    // item crates: {offset, taken, respawnAt}
    pads: [],      // boost pads: {offset}
    peels: [],     // dropped peel traps: {offset, owner}
    fog: 0,
    clip: 0,
    looped: false,
  });
}

function addRoad(segments, enter, hold, leave, curve, hill) {
  const startY = lastY(segments);
  const endY = startY + hill * VIEW.segLen;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

// Flatten the final hill so the loop joins seamlessly at the start line.
function levelLoop(segments) {
  const drop = lastY(segments);
  const count = segments.length;
  for (let n = 0; n < count; n++) {
    const t = n / count;
    segments[n].p1.world.y -= drop * t;
    segments[n].p2.world.y -= drop * ((n + 1) / count);
  }
}

function decorate(segments, track, rng) {
  const total = segments.length;
  for (let n = 0; n < total; n++) {
    const seg = segments[n];
    // Roadside scenery, denser on the outside of bends where it reads best.
    if (n % 4 === 0) {
      const side = rng() < 0.5 ? -1 : 1;
      seg.sprites.push({ kind: track.scenery, offset: side * (2.1 + rng() * 2.6), size: 0.8 + rng() * 0.7 });
    }
    if (n % 11 === 5) {
      const side = seg.curve >= 0 ? -1 : 1;
      seg.sprites.push({ kind: "rock", offset: side * (1.7 + rng() * 1.2), size: 0.6 + rng() * 0.8 });
    }
    if (Math.abs(seg.curve) >= 5 && n % 9 === 0) {
      seg.sprites.push({ kind: seg.curve > 0 ? "signLeft" : "signRight", offset: seg.curve > 0 ? 1.9 : -1.9, size: 1 });
    }
    if (n % 37 === 18) seg.sprites.push({ kind: "billboard", offset: (rng() < 0.5 ? -1 : 1) * 3.5, size: 1 });
    // Item crate rows: five crates across the road, roughly every nine seconds of driving.
    if (n > 40 && n % 92 === 40) {
      for (const offset of [-0.72, -0.36, 0, 0.36, 0.72]) {
        seg.crates.push({ offset, taken: false, respawnAt: 0 });
      }
    }
    // Boost pads sit on the inside line of fast corners: the shortcut you learn by trying.
    if (Math.abs(seg.curve) >= 4 && n % 53 === 20) {
      seg.pads.push({ offset: seg.curve > 0 ? -0.55 : 0.55 });
    }
  }
  // Start gantry and grandstand just before the line.
  segments[2].sprites.push({ kind: "gantry", offset: 0, size: 1 });
  segments[6].sprites.push({ kind: "stand", offset: -3.7, size: 1 });
  segments[10].sprites.push({ kind: "stand", offset: 3.7, size: 1 });
}

// Integrate heading along the segments to get a closed-ish outline for the minimap.
function buildOutline(segments) {
  const points = [];
  let heading = -Math.PI / 2;
  let x = 0;
  let y = 0;
  for (const seg of segments) {
    heading += seg.curve * 0.0026;
    x += Math.cos(heading) * 10;
    y += Math.sin(heading) * 10;
    points.push({ x, y });
  }
  // Nudge the loop closed by spreading the end gap back along the lap.
  const gapX = points[points.length - 1].x - points[0].x;
  const gapY = points[points.length - 1].y - points[0].y;
  points.forEach((point, i) => {
    const t = i / points.length;
    point.x -= gapX * t;
    point.y -= gapY * t;
  });
  // Smooth the integrated path so the minimap reads as a circuit, not a scribble.
  const smoothed = points.map((point, i) => {
    let sx = 0;
    let sy = 0;
    for (let k = -6; k <= 6; k++) {
      const p = points[(i + k + points.length) % points.length];
      sx += p.x;
      sy += p.y;
    }
    return { x: sx / 13, y: sy / 13 };
  });
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const point of smoothed) {
    minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y);
  }
  // Normalise each axis to [-0.5, 0.5] so the outline fills the minimap panel.
  return smoothed.map((point) => ({
    x: (point.x - (minX + maxX) / 2) / Math.max(1, maxX - minX),
    y: (point.y - (minY + maxY) / 2) / Math.max(1, maxY - minY),
  }));
}

export function buildTrack(track, rng) {
  const segments = [];
  for (const [enter, hold, leave, curve, hill] of track.sections) {
    addRoad(segments, enter, hold, leave, curve, hill);
  }
  levelLoop(segments);
  decorate(segments, track, rng);
  return {
    def: track,
    segments,
    length: segments.length * VIEW.segLen,
    outline: buildOutline(segments),
  };
}

export function findSegment(track, z) {
  const index = Math.floor(wrapDistance(z, track.length) / VIEW.segLen) % track.segments.length;
  return track.segments[index];
}

export function segmentAt(track, index) {
  const n = track.segments.length;
  return track.segments[((index % n) + n) % n];
}

// Project a world point into screen space for one frame.
export function project(point, cameraX, cameraY, cameraZ, width, height) {
  point.camera.x = (point.world.x || 0) - cameraX;
  point.camera.y = (point.world.y || 0) - cameraY;
  point.camera.z = (point.world.z || 0) - cameraZ;
  point.screen.scale = VIEW.cameraDepth / Math.max(1, point.camera.z);
  point.screen.x = Math.round(width / 2 + point.screen.scale * point.camera.x * width / 2);
  point.screen.y = Math.round(height / 2 - point.screen.scale * point.camera.y * height / 2);
  point.screen.w = Math.round(point.screen.scale * VIEW.roadWidth * width / 2);
}

export function overlap(x1, w1, x2, w2, percent = 1) {
  const half1 = (w1 * percent) / 2;
  const half2 = (w2 * percent) / 2;
  return !(x1 + half1 < x2 - half2 || x1 - half1 > x2 + half2);
}

export function curveSlowdown(curve) {
  // How much top speed a bend of this strength allows, 1 = flat out.
  return clamp(1 - Math.abs(curve) * 0.028, 0.68, 1);
}

export { lerp };
