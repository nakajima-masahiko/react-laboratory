import { sunward, sampleRate } from "./music";
import type { Descent } from "./engine";

// A friction bed and a narrower blade resonance from the same seeded noise.
// No audio context is constructed outside a start, resume or unmute gesture.
export function skiAudio(effectsEnabled = true) {
  const context = new AudioContext();
  const buffer = context.createBuffer(
    1,
    context.sampleRate * 2,
    context.sampleRate,
  );
  let seed = 947;
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 2147483648 - 1;
  }
  const loop = context.createBufferSource();
  loop.buffer = buffer;
  loop.loop = true;
  const bed = context.createBiquadFilter(),
    blade = context.createBiquadFilter();
  bed.type = "lowpass";
  blade.type = "bandpass";
  blade.Q.value = 3;
  const wash = context.createGain(),
    edge = context.createGain();
  wash.gain.value = edge.gain.value = 0;
  loop.connect(bed).connect(wash).connect(context.destination);
  loop.connect(blade).connect(edge).connect(context.destination);
  if (effectsEnabled) loop.start();
  const music = context.createGain();
  music.gain.value = 0;
  let track: AudioBufferSourceNode | undefined;
  function playMusic() {
    if (track) return;
    const samples = sunward();
    const score = context.createBuffer(1, samples.length, sampleRate);
    score.getChannelData(0).set(samples);
    track = context.createBufferSource();
    track.buffer = score;
    track.loop = true;
    track.connect(music).connect(context.destination);
    track.start();
  }
  const fade = (param: AudioParam, value: number) =>
    param.setTargetAtTime(value, context.currentTime, 0.045);
  let enabled = false;
  let played = false;
  let chord: AudioBufferSourceNode | undefined;
  // Resolves once the audio thread has processed the stop. Suspending before
  // that leaves the cancelled source alive in the suspended graph.
  const stopChord = () => {
    const node = chord;
    if (!node) return Promise.resolve();
    chord = undefined;
    node.onended = null;
    const ended = new Promise<void>((done) =>
      node.addEventListener("ended", () => done(), { once: true }),
    );
    node.stop();
    node.disconnect();
    return context.state === "running" ? ended : Promise.resolve();
  };

  return {
    finish() {
      if (!enabled || played) return;
      played = true;
      for (const node of [wash, edge, music]) fade(node.gain, 0);
      const score = context.createBuffer(1, 48000, 24000);
      const samples = score.getChannelData(0);
      for (const [at, hz] of [
        [0, 587],
        [0.13, 740],
        [0.26, 880],
        [0.44, 1175],
        [0.44, 880],
        [0.44, 740],
        [0.44, 294],
      ]) {
        for (let i = 0; i < 33600; i++) {
          const t = i / 24000;
          samples[Math.round(at * 24000) + i] +=
            0.046 *
            Math.sin(t * hz * Math.PI * 2) *
            Math.min(1, t * 75) *
            Math.exp(-4 * t);
        }
      }
      chord = context.createBufferSource();
      chord.buffer = score;
      chord.connect(context.destination);
      chord.onended = () => {
        chord?.disconnect();
        chord = undefined;
        if (played) void context.suspend().catch(() => {});
      };
      chord.start();
    },
    resume(volume = 0) {
      played = false;
      void stopChord();
      enabled = true;
      const ready = context.resume();
      if (volume > 0) playMusic();
      fade(music.gain, volume);
      return ready;
    },
    pause() {
      if (!enabled) return;
      const stopped = stopChord();
      enabled = false;
      for (const node of [wash, edge, music]) {
        node.gain.cancelScheduledValues(context.currentTime);
        node.gain.value = 0;
      }
      void stopped
        .then(() => (enabled ? undefined : context.suspend()))
        .catch(() => {});
    },
    update(r: Descent, brake: boolean) {
      if (!effectsEnabled || !enabled || context.state !== "running") return;
      const speed = r.grounded && r.phase === "skiing" ? r.speed / 28 : 0;
      const bite = Math.min(
        1,
        Math.abs(r.edgeAngle) * 0.74 +
          Math.abs(r.slipAngle) +
          (brake ? 0.55 : 0),
      );
      fade(bed.frequency, 270 + speed * 680);
      fade(blade.frequency, (r.snow === "ice" ? 2750 : 1410) + speed * 1240);
      fade(wash.gain, 0.22 * speed);
      fade(edge.gain, 0.35 * speed * bite);
    },
    close() {
      void stopChord();
      if (effectsEnabled) loop.stop();
      track?.stop();
      void context.close().catch(() => {});
    },
  };
}
