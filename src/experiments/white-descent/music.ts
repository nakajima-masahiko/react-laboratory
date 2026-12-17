// "Sunward", original 16-bar score for WHITE DESCENT. 128 BPM, D major.
// Synthesize one circular mono buffer. Echoes and note releases wrap at bar 16.
export const sampleRate = 24000;
const beat = (sampleRate * 60) / 128;
let cache: Float32Array | undefined;

export function sunward() {
  if (cache) return cache;
  const pcm = new Float32Array(beat * 64);
  const wave = new Float32Array(4096);
  for (let i = 0; i < wave.length; i++)
    wave[i] = Math.sin((i * Math.PI) / 2048);
  const sine = (phase: number) => wave[Math.floor(phase) & 4095];
  function voice(
    at: number,
    midi: number,
    length: number,
    gain: number,
    timbre: "felt" | "glass" | "bass",
  ) {
    const start = Math.round(at * beat),
      count = Math.round(length * beat);
    const freq = (440 * 2 ** ((midi - 69) / 12) * wave.length) / sampleRate;
    const glass = timbre === "glass",
      bass = timbre === "bass";
    const attack = bass ? 320 : glass ? 125 : 1150;
    for (let i = 0; i < count; i++) {
      const phase = freq * i,
        tail = 1 - i / count;
      const env = Math.min(i / attack, 1) * tail * tail;
      const tone =
        sine(phase) +
        (glass ? 0.24 : 0.13) * sine(2.003 * phase) +
        (glass
          ? 0.22 * tail * tail * sine(3.01 * phase)
          : 0.08 * sine(phase * 3));
      pcm[(start + i) % pcm.length] += gain * env * tone;
    }
  }

  // The second phrase answers the first a third higher, then leaves a breath.
  const harmony = [
    [38, 57, 61, 64, 66],
    [33, 57, 59, 61, 64],
    [35, 54, 57, 62, 66],
    [31, 55, 59, 62, 69],
    [42, 54, 57, 61, 66],
    [31, 55, 59, 62, 66],
    [40, 55, 59, 62, 66],
    [33, 52, 57, 59, 64],
  ];
  const melody = [
    [74, 78, 81, 76],
    [73, 76, 83, 81],
    [78, 74, 73, 69],
    [71, 74, 81, 78],
    [69, 73, 78, 81],
    [83, 81, 78, 74],
    [76, 78, 74, 71],
    [73, 76, 69, 0],
    [78, 81, 86, 81],
    [76, 83, 81, 76],
    [74, 78, 81, 85],
    [83, 78, 74, 71],
    [73, 78, 81, 78],
    [74, 71, 69, 66],
    [67, 71, 76, 78],
    [76, 73, 69, 0],
  ];
  for (const [bar, notes] of melody.entries()) {
    const start = bar * 4,
      [root, ...chord] = harmony[bar % harmony.length];
    for (const [j, n] of chord.entries())
      voice(start + j * 0.025, n, 5.5, 0.066, "felt");
    for (const t of [0, 1.5, 2.5, 3.5]) {
      voice(
        start + t,
        root + (t === 2.5 ? 12 : 0),
        1.45,
        t === 0 ? 0.23 : 0.13,
        "bass",
      );
    }
    for (const [j, n] of notes.entries()) {
      if (!n) continue;
      const t = start + (bar % 2 ? [0, 0.75, 1.5, 2.75] : [0, 1, 1.5, 3])[j];
      voice(t, n, 2.4, 0.133, "glass");
      voice(t + 0.75, n, 1.9, 0.035, "glass");
    }
    for (let j = 0; j < 4; j++)
      voice(start + j + 0.5, chord[(j + bar) % 4] + 12, 0.65, 0.046, "felt");
  }
  cache = pcm;
  return pcm;
}
