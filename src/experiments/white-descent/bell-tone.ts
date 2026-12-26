import type { Bell } from "./bells";

// How the bells of a course sound: small bronze ones, struck softly. Each
// note is made once, in the browser, on the first swing past its bell.
const RATE = 24000;
const LENGTH = 2.6;
// Partials of a bell: times the note, how loud, how fast it dies away.
const partials = [
  [1, 1, 1.7],
  [2, 0.42, 2.4],
  [2.98, 0.2, 3.6],
  [4.2, 0.1, 6],
  [5.43, 0.05, 9],
];
export function tone(note: number) {
  const pcm = new Float32Array(RATE * LENGTH),
    hz = 440 * 2 ** ((note - 69) / 12);
  for (let i = 0; i < pcm.length; i++) {
    const t = i / RATE;
    let v = 0;
    for (const [times, loud, fade] of partials) v += loud * Math.sin(2 * Math.PI * hz * times * t) * Math.exp(-fade * t);
    // A soft start, and nothing left at the end.
    pcm[i] = v * Math.min(1, t * 180) * Math.min(1, (LENGTH - t) * 4);
  }
  return pcm;
}
// The scale the tune is in, to find what goes under a note.
const scale = [0, 2, 4, 5, 7, 9, 11].map((n) => (n + 2) % 12);
/** The note a sixth below, within D major. */
export function under(note: number) {
  let at = note;
  for (let steps = 0; steps < 5; ) if (scale.includes(((--at % 12) + 12) % 12)) steps++;
  return at;
}
/** What sounds as a bell rings that ends a row of this many: alone, then with
 *  a second voice, and a whole phrase closes on a chord. */
export function chimeOf(bells: readonly Bell[], bell: Bell, chain: number): { note: number; at: number; gain: number }[] {
  const i = bells.indexOf(bell),
    last = !bells[i + 1] || bells[i + 1].z - bell.z > 40,
    list = [{ note: bell.note, at: 0, gain: 1 }];
  if (chain >= 3) list.push({ note: under(bell.note), at: 0.02, gain: 0.45 });
  if (last && chain >= 7) for (const [k, note] of [62, 69, 74, 78, 86].entries()) list.push({ note, at: 0.3 + k * 0.09, gain: 0.3 });
  return list;
}

/** Plays the bells into a node of an audio graph. */
export function bellRinger(context: AudioContext, out: AudioNode) {
  const made = new Map<number, AudioBuffer>();
  const buffer = (note: number) => {
    let b = made.get(note);
    if (!b) {
      const pcm = tone(note);
      b = context.createBuffer(1, pcm.length, RATE);
      b.getChannelData(0).set(pcm);
      made.set(note, b);
    }
    return b;
  };
  return (bells: readonly Bell[], bell: Bell, chain: number, side: number) => {
    const pan = context.createStereoPanner();
    pan.pan.value = side * 0.55;
    pan.connect(out);
    const notes = chimeOf(bells, bell, chain);
    let left = notes.length;
    for (const { note, at, gain } of notes) {
      const source = context.createBufferSource(),
        level = context.createGain();
      source.buffer = buffer(note);
      level.gain.value = gain * 0.17;
      source.connect(level).connect(pan);
      source.onended = () => {
        level.disconnect();
        if (!--left) pan.disconnect();
      };
      source.start(context.currentTime + at);
    }
  };
}
