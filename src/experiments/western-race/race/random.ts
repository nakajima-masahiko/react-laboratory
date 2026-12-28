/** 種から決まる乱数。種を状態として持ち回るので、同じレースをもう一度再現できる */
export type Seed = number;

/** 0..1 の値と、次の種 */
export function roll(seed: Seed): [number, Seed] {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}
/** 続けて引くための入れ物。1 つの関数の中だけで使う */
export function dice(seed: Seed): () => number {
  let s = seed;
  return () => { const [v, next] = roll(s); s = next; return v; };
}
