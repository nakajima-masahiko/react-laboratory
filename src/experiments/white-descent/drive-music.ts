import { sampleRate } from "./music";

// A second layer for "Sunward" (music.ts), of the same length and in the same
// key: a soft drum, a shaker and a quick run of small bells. It is silent on a
// quiet ride and joins in as the chain of highlights grows.
const beat = (sampleRate * 60) / 128;
const BARS = 16;
// The chords of Sunward, from which the bells pick their notes.
const chords = [
  [69, 73, 76, 78],
  [69, 71, 73, 76],
  [66, 69, 74, 78],
  [67, 71, 74, 81],
  [66, 69, 73, 78],
  [67, 71, 74, 78],
  [67, 71, 74, 78],
  [64, 69, 71, 76],
];
/** How much of it is heard with so many in a row, 0..1. */
export const driveAt = (chain: number) => Math.max(0, Math.min(1, (chain - 1) / 5));

let cache: Float32Array | undefined;
export function drive(): Float32Array {
  if (cache) return cache;
  const pcm = new Float32Array(beat * 4 * BARS);
  const put = (at: number, seconds: number, sound: (t: number) => number) => {
    const start = Math.round(at * beat),
      count = Math.round(seconds * sampleRate);
    for (let i = 0; i < count; i++) {
      const edge = Math.min(1, i / 40, (count - i) / 200);
      pcm[(start + i) % pcm.length] += edge * sound(i / sampleRate);
    }
  };
  let seed = 4001;
  const hiss = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  for (let bar = 0; bar < BARS; bar++) {
    const start = bar * 4;
    // The drum: its pitch falls as it is struck.
    for (const b of bar % 4 === 3 ? [0, 1.5, 2, 3.5] : [0, 2, 2.5])
      put(start + b, 0.22, (t) => 0.42 * Math.exp(-16 * t) * Math.sin(2 * Math.PI * (52 * t + 3.2 * (1 - Math.exp(-28 * t)))));
    // The shaker, heavier on the off-beat, and a brush on two and four.
    for (let e = 0; e < 8; e++) {
      let last = 0;
      const loud = e % 2 ? 0.075 : 0.035;
      put(start + e / 2, 0.06, (t) => {
        const now = hiss(),
          high = now - last;
        last = now;
        return loud * high * Math.exp(-60 * t);
      });
    }
    for (const b of [1, 3]) put(start + b, 0.14, (t) => 0.085 * hiss() * Math.exp(-26 * t));
    const chord = chords[bar % chords.length];
    for (let s = 0; s < 16; s++) {
      if (s % 4 === 3) continue;
      const midi = chord[(s * 3 + bar) % 4] + (s % 8 > 4 ? 12 : 0),
        w = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12);
      put(start + s / 4, 0.24, (t) => 0.05 * Math.exp(-13 * t) * (Math.sin(w * t) + 0.3 * Math.sin(2 * w * t)));
    }
  }
  cache = pcm;
  return pcm;
}
