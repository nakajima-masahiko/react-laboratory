import { keys, presets, type Bus, type Levels, type Channel } from './settings';
export const smooth = (param: AudioParam, value: number, at: number, tau = 0.035) =>
  param.setTargetAtTime(value, at, tau);

export function mixer(c: BaseAudioContext) {
  const buses = Object.fromEntries(keys.map((k) => [k, c.createGain()])) as Record<Channel, GainNode>;
  const high = c.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 32;
  const limit = c.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.knee.value = 6;
  limit.ratio.value = 18;
  limit.attack.value = 0.002;
  limit.release.value = 0.18;
  const ceiling = c.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.94 * Math.tanh((i - 1024) / 962));
  buses.master.connect(high).connect(limit).connect(ceiling).connect(c.destination);
  const echo = c.createDelay(0.2),
    wet = c.createGain();
  echo.delayTime.value = 0.081;
  wet.gain.value = 0.105;
  const reflection = c.createStereoPanner();
  reflection.pan.value = -0.24;
  echo.connect(wet).connect(reflection).connect(buses.master);
  for (const k of keys) {
    buses[k].gain.value = k === 'master' ? 0 : presets.標準[k] / 100;
    if (k !== 'master') buses[k].connect(buses.master);
    if (k === 'station' || k === 'train') buses[k].connect(echo);
  }
  const level = (values: Levels, at = c.currentTime) => {
    for (const k of keys) smooth(buses[k].gain, values[k] / 100, at, 0.018);
  };
  level(presets.標準);
  let seed = 125;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const noise = c.createBuffer(1, Math.floor(c.sampleRate * 4.93), c.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = rand() * 2 - 1;
  // Stationary white noise wraps without a repeating amplitude envelope.
  function source(bus: Bus, wave: 'noise' | 'sine' | 'triangle', at: number, offset = 0) {
    const filter = c.createBiquadFilter(),
      gain = c.createGain(),
      pan = c.createStereoPanner();
    gain.gain.value = 0;
    filter.Q.value = -2;
    const node = wave === 'noise' ? c.createBufferSource() : c.createOscillator();
    if ('buffer' in node) {
      node.buffer = noise;
      node.loop = true;
      node.start(at, rand() * noise.duration);
    } else {
      node.type = wave === 'triangle' ? 'triangle' : 'sine';
      node.start(at);
    }
    node.connect(filter).connect(gain).connect(pan).connect(buses[bus]);
    const pitch = 'frequency' in node ? node.frequency : node.playbackRate;
    let initial = true;
    function set(t: number, hz: number, volume: number, side: number, cut: number, tau = 0.036) {
      const time = initial ? 0.003 : tau;
      initial = false;
      smooth(pitch, hz, t, time);
      smooth(filter.frequency, cut, t, time);
      smooth(pan.pan, Math.max(-1, Math.min(1, side + offset)), t, time);
      smooth(gain.gain, volume, t, tau);
    }
    function stop(t: number) {
      smooth(gain.gain, 0, t, 0.009);
      node.stop(t + 0.065);
    }
    node.onended = () => {
      node.disconnect();
      filter.disconnect();
      gain.disconnect();
      pan.disconnect();
    };
    return { set, stop };
  }
  return { c, buses, source, rand, level };
}
export type Mixer = ReturnType<typeof mixer>;
