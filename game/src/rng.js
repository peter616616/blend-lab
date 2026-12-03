// Small deterministic random helpers. The game uses Math.random by default;
// passing a seed makes the round order repeatable (used by ?seed= and screenshots).
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function next() {
    t += 0x6d2b79f5;
    let r = t;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// Fisher-Yates shuffle that returns a new array, leaving the input untouched.
export function shuffle(items, rng) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

// Pick `count` distinct indexes out of `total`, in shuffled order.
export function pickIndexes(total, count, rng) {
  const all = [];
  for (let i = 0; i < total; i++) all.push(i);
  return shuffle(all, rng).slice(0, Math.min(count, total));
}
