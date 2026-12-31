import type { Mixer } from './mixer';
import type { Bus } from './settings';
// Finite buffers with their own attack and ring-down. Reuse them on every axle.
export function impacts(m: Mixer) {
  const { c, rand } = m;
  const make = (frequency: number, decay: number, air: number) => {
    const sample = c.createBuffer(1, Math.ceil(c.sampleRate * decay * 7), c.sampleRate);
    const data = sample.getChannelData(0);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / c.sampleRate,
        a = t * frequency * 2 * Math.PI;
      low += 0.36 * (2 * rand() - 1 - low);
      data[i] =
        Math.min(1, t * 750) *
        Math.exp(-t / decay) *
        (0.45 * Math.sin(a) + 0.21 * Math.sin(a * 2.37) + air * low);
    }
    return sample;
  };
  const bank = {
    rail: make(182, 0.029, 0.65),
    frog: make(294, 0.048, 0.8),
    shoe: make(103, 0.042, 0.83),
    heel: make(225, 0.024, 0.86),
    lock: make(138, 0.065, 0.72),
    hiss: make(0, 0.26, 1),
    beep: make(790, 0.09, 0),
  };
  const active = new Map<AudioBufferSourceNode, number>();
  function play(key: keyof typeof bank, bus: Bus, at: number, volume: number, side: number, pitch = 1) {
    if (volume < 0.001) return;
    for (const [n, end] of active) if (end < at) active.delete(n);
    if (active.size >= 24) return;
    const src = c.createBufferSource(),
      gain = c.createGain(),
      pan = c.createStereoPanner();
    src.buffer = bank[key];
    src.playbackRate.value = pitch * (0.96 + 0.08 * rand());
    gain.gain.value = volume * (0.88 + 0.22 * rand());
    pan.pan.value = Math.max(-1, Math.min(1, side));
    src.connect(gain).connect(pan).connect(m.buses[bus]);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      pan.disconnect();
      active.delete(src);
    };
    active.set(src, at + src.buffer.duration / src.playbackRate.value);
    src.start(at);
  }
  return {
    play,
    clear(at: number) {
      for (const src of active.keys()) src.stop(at);
      active.clear();
    },
  };
}
export type Hits = ReturnType<typeof impacts>;
