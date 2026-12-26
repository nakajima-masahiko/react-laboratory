import type { HalfPipe } from "./half-pipe";

// The sound of the half-pipe: the board on the snow, the wind over the lip,
// the pop and the landing. Made in the browser; built only on a tap.
export function pipeAudio() {
  const context = new AudioContext(),
    out = context.createGain();
  out.gain.value = 0.7;
  out.connect(context.destination);
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate),
    samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const band = (type: BiquadFilterType, frequency: number, q: number) => {
    const filter = context.createBiquadFilter(),
      gain = context.createGain();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gain.gain.value = 0;
    noise.connect(filter).connect(gain).connect(out);
    return { filter, gain: gain.gain };
  };
  const snow = band("bandpass", 900, 0.6),
    wind = band("bandpass", 420, 0.8),
    thump = band("lowpass", 240, 0.5);
  noise.start();
  const tone = (from: number, to: number, at: number, long: number, peak: number) => {
    const o = context.createOscillator(),
      g = context.createGain(),
      t = context.currentTime + at;
    o.type = "sine";
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + long);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + long + 0.02);
  };
  let aloft = false,
    timing = "none";
  return {
    resume: () => context.resume(),
    mute(on: boolean) {
      out.gain.setTargetAtTime(on ? 0 : 0.7, context.currentTime, 0.02);
    },
    update(run: HalfPipe) {
      const t = context.currentTime,
        on = run.phase === "riding" || (run.phase === "finished" && run.speed > 1),
        air = run.mode === "air",
        fast = Math.min(1, run.speed / 18);
      snow.gain.setTargetAtTime(on && !air ? 0.05 + fast * 0.2 + Math.abs(run.carve) * 0.22 : 0, t, air ? 0.015 : 0.05);
      snow.filter.frequency.setTargetAtTime(600 + fast * 1100 + Math.abs(run.carve) * 700, t, 0.05);
      wind.gain.setTargetAtTime(on ? (air ? 0.1 + fast * 0.16 : fast * 0.07) : 0, t, 0.12);
      wind.filter.frequency.setTargetAtTime(air ? 620 : 380, t, 0.15);
      if (air && !aloft) timing = "none";
      if (air && run.wall && run.timing !== timing) {
        timing = run.timing;
        if (timing === "perfect") {
          tone(660, 990, 0, 0.16, 0.16);
          tone(990, 1480, 0.07, 0.3, 0.14);
        } else tone(320, 520, 0, 0.14, 0.12);
      }
      if (!air && aloft && on) {
        const hard = 0.25 + run.squash * 0.55;
        thump.gain.cancelScheduledValues(t);
        thump.gain.setValueAtTime(hard, t);
        thump.gain.setTargetAtTime(0, t + 0.02, 0.09);
        tone(95, 45, 0, 0.22, hard * 0.7);
      }
      aloft = air;
    },
    close: () => void context.close(),
  };
}
