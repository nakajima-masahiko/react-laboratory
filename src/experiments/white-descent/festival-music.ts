import { sampleRate } from "./music";

// "Lantern Hop", original music for AURORA PIPE: bright, bouncing electronic
// sounds, 132 BPM, G major. Four layers that fit on each other, so that more
// instruments can join the nearer one comes to the festival. Each is one
// circular mono buffer; notes that ring past its end go on at its start.
const beat = (sampleRate * 60) / 132;
const BARS = 8;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Where each layer joins in (z), the first from the start. */
export const layerFrom = [-Infinity, 150, 420, 760];
/** How much of a layer is heard for a skier who has come to z, 0..1. */
export const layerAt = (i: number, z: number) => Math.max(0, Math.min(1, (z - layerFrom[i]) / 40));

// G, Em, C, D, then G, Bm, C, D.
const roots = [43, 40, 36, 38, 43, 47, 36, 38];
const chords = [
  [67, 71, 74],
  [67, 71, 76],
  [67, 72, 76],
  [66, 69, 74],
  [67, 71, 74],
  [66, 71, 74],
  [67, 72, 76],
  [69, 74, 78],
];
// Sixteen bars: the tune, and its answer higher up. [beat, midi, beats]
const tune: [number, number, number][][] = [
  [[0, 79, 0.5], [0.75, 79, 0.25], [1.5, 83, 0.5], [2, 86, 1], [3.5, 83, 0.5]],
  [[0, 83, 0.75], [1, 79, 0.5], [1.5, 76, 1], [3, 79, 0.5], [3.5, 81, 0.5]],
  [[0, 84, 0.5], [0.75, 84, 0.25], [1.5, 83, 0.5], [2, 79, 1], [3.5, 76, 0.5]],
  [[0, 78, 0.75], [1, 81, 0.5], [1.5, 86, 1.5]],
  [[0, 79, 0.5], [0.75, 79, 0.25], [1.5, 83, 0.5], [2, 86, 1], [3.5, 88, 0.5]],
  [[0, 90, 0.75], [1, 86, 0.5], [1.5, 83, 1], [3, 86, 0.5], [3.5, 83, 0.5]],
  [[0, 84, 0.5], [0.5, 83, 0.5], [1, 81, 0.5], [1.5, 79, 1], [3, 81, 0.5], [3.5, 83, 0.5]],
  [[0, 81, 1], [1.5, 78, 0.5], [2, 81, 0.5], [2.5, 86, 1]],
];

/** The four layers: bass and drum, plucked chords, the tune, claps and bells. */
export function lanternHop(): Float32Array[] {
  const size = Math.round(beat * 4 * BARS);
  const layers = Array.from({ length: 4 }, () => new Float32Array(size));
  const wave = Float32Array.from({ length: 2048 }, (_, i) => Math.sin((i * Math.PI) / 1024));
  const sine = (turns: number) => wave[Math.floor(turns * 2048) & 2047];
  // color: how much of the second and third harmonic; drop: how fast it dies.
  const note = (to: Float32Array, at: number, midi: number, long: number, gain: number, colour: [number, number], drop: number, attack = 90) => {
    const start = Math.round(at * beat),
      count = Math.round(long * beat),
      step = hz(midi) / sampleRate;
    for (let i = 0; i < count; i++) {
      const u = i * step,
        fall = Math.exp((-drop * i) / sampleRate) * Math.min(1, i / attack, (count - i) / 400);
      to[(start + i) % size] += gain * fall * (sine(u) + colour[0] * sine(2 * u) + colour[1] * sine(3 * u));
    }
  };
  let seed = 7919;
  const hiss = (to: Float32Array, at: number, long: number, gain: number, drop: number) => {
    const start = Math.round(at * beat),
      count = Math.round(long * beat);
    let last = 0;
    for (let i = 0; i < count; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = seed / 2147483648 - 1;
      // The difference of two neighbours: only the high part of the noise.
      to[(start + i) % size] += gain * (v - last) * Math.exp((-drop * i) / sampleRate);
      last = v;
    }
  };
  const drum = (to: Float32Array, at: number, gain: number) => {
    const start = Math.round(at * beat);
    for (let i = 0, turns = 0; i < 4800; i++) {
      turns += (48 + 110 * Math.exp(-i / 420)) / sampleRate;
      to[(start + i) % size] += gain * sine(turns) * Math.exp(-i / 1500) * Math.min(1, i / 30);
    }
  };
  const [low, pluck, lead, top] = layers;
  for (let bar = 0; bar < BARS; bar++) {
    const b = bar * 4,
      chord = chords[bar];
    for (let k = 0; k < 4; k++) {
      drum(low, b + k, 0.26);
      // The bass hops an octave up between the beats.
      note(low, b + k, roots[bar], 0.4, 0.15, [0.4, 0.15], 7);
      note(low, b + k + 0.5, roots[bar] + 12, 0.35, 0.13, [0.4, 0.15], 8);
    }
    // Three against four: the chord skips over the beat.
    for (let k = 0; k < 16; k++) if (k % 3 !== 2) note(pluck, b + k / 4, chord[k % 3] + (k > 8 ? 12 : 0), 0.7, 0.07, [0.5, 0.2], 9);
    for (const at of [0.5, 1.5, 2.5, 3.5]) for (const n of chord) note(pluck, b + at, n - 12, 0.3, 0.042, [0.6, 0.35], 9);
    for (const [at, n, long] of tune[bar]) {
      note(lead, b + at, n, long + 0.35, 0.1, [0.3, 0.22], 3.2, 140);
      // An echo, on the other side of the beat.
      note(lead, b + at + 0.75, n, long, 0.026, [0.2, 0], 5);
    }
    for (const at of [1, 3]) hiss(top, b + at, 0.3, 0.13, 34);
    for (let k = 0; k < 8; k++) hiss(top, b + k / 2 + (k % 2 ? 0 : 0.25), 0.1, 0.05, 90);
    for (const [k, n] of chord.entries()) note(top, b + 3 + k * 0.25, n + 24, 1.4, 0.05, [0.1, 0.35], 5);
  }
  return layers;
}
