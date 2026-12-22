// Deterministic random source. A seeded generator keeps screenshot scenes and
// item draws reproducible; live races seed it from the clock at the green light.

export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function pickWeighted(rng, pairs) {
  let total = 0;
  for (const [, weight] of pairs) total += weight;
  let roll = rng() * total;
  for (const [value, weight] of pairs) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return pairs[pairs.length - 1][0];
}

export const range = (rng, lo, hi) => lo + rng() * (hi - lo);
export const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeIn = (a, b, t) => a + (b - a) * t * t;
export const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

// Wrap a distance into [0, length) so lap progress can grow without bound.
export function wrapDistance(distance, length) {
  return ((distance % length) + length) % length;
}

// Signed shortest gap from `from` to `to` on a loop of `length`.
export function loopGap(from, to, length) {
  let gap = wrapDistance(to - from, length);
  if (gap > length / 2) gap -= length;
  return gap;
}
