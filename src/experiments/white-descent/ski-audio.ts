import { sunward, sampleRate } from "./music";
import { drive, driveAt } from "./drive-music";
import { lanternHop, layerAt } from "./festival-music";
import { bellRinger } from "./bell-tone";
import { mateAt, wayAt } from "./company";
import { railX, trainFront, TUNNEL } from "./alpen-bahn";
import type { Descent } from "./engine";
import type { Chime } from "./highlights";

// A friction bed and a narrower blade resonance from the same seeded noise.
// No audio context is constructed outside a start, resume or unmute gesture.
// The full course (#150) adds wind, a mountain ambience and landing thumps on
// a separate effects bus. Trial pages build the original graph only.
export function skiAudio(effectsEnabled = true, full = false, volume = 1, festival = false) {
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
  // Effects bus. Trial pages connect straight to the output as before.
  const bus = context.createGain();
  bus.gain.value = volume;
  if (full) bus.connect(context.destination);
  const out = full ? bus : context.destination;
  if (full) {
    wash.disconnect();
    edge.disconnect();
    wash.connect(bus);
    edge.connect(bus);
  }
  const gust = context.createBiquadFilter(),
    hum = context.createBiquadFilter(),
    thud = context.createBiquadFilter();
  gust.type = "bandpass";
  gust.Q.value = 0.7;
  gust.frequency.value = 700;
  hum.type = "lowpass";
  hum.frequency.value = 190;
  thud.type = "lowpass";
  thud.frequency.value = 420;
  const wind = context.createGain(),
    ambience = context.createGain(),
    thump = context.createGain(),
    boom = context.createGain();
  wind.gain.value = ambience.gain.value = thump.gain.value = boom.gain.value = 0;
  // A low sine under the filtered noise gives the landing its weight.
  const body = context.createOscillator();
  body.frequency.value = 64;
  // The cry of an eagle: a high whistle, silent until one comes.
  const cry = context.createGain(),
    whistle = context.createOscillator();
  cry.gain.value = 0;
  whistle.type = "triangle";
  whistle.frequency.value = 2300;
  if (full) {
    whistle.connect(cry).connect(out);
    whistle.start();
    loop.connect(gust).connect(wind).connect(out);
    loop.connect(hum).connect(ambience).connect(out);
    loop.connect(thud).connect(thump).connect(out);
    body.connect(boom).connect(out);
    body.start();
  }
  // The bells along a way, on a bus of their own: a pause hushes them.
  const chimes = context.createGain();
  chimes.gain.value = 0;
  if (full) chimes.connect(out);
  const ring = bellRinger(context, chimes);
  // The harness of a sleigh jingles, softly, on the same bus.
  const harness = context.createGain();
  harness.gain.value = 0.3;
  harness.connect(chimes);
  const jingle = bellRinger(context, harness);
  // Two clear voices for crystals, gates and all else worth a note. Like the
  // whistle they run on and only their gains move.
  const voices = (full ? [0, 1] : []).map(() => {
    const node = context.createOscillator(),
      gain = context.createGain();
    node.type = "triangle";
    gain.gain.value = 0;
    node.connect(gain).connect(out);
    node.start();
    return { node, gain };
  });
  /** Notes for one voice: when (s), how high (Hz), how loud, how long (s). */
  const sing = (voice: number, notes: readonly (readonly [number, number, number, number])[]) => {
    const v = voices[voice];
    if (!v) return;
    const t = context.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.node.frequency.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(0, t);
    for (const [at, hz, peak, long] of notes) {
      v.node.frequency.setValueAtTime(hz, t + at);
      v.gain.gain.setValueAtTime(0, t + at);
      v.gain.gain.linearRampToValueAtTime(peak, t + at + 0.008);
      v.gain.gain.linearRampToValueAtTime(0, t + at + long);
    }
  };
  let jingled = 0;
  let rung = new Set<unknown>(),
    // How loud the music is set; near the bells it steps back.
    score = 0,
    hushed = false;
  const gains = full
    ? [wash, edge, wind, ambience, thump, boom, cry, chimes, ...voices.map((v) => v.gain)]
    : [wash, edge];
  let landings = 0,
    falls = 0,
    drops = 0,
    bumps = 0,
    slaps = 0,
    nudges = 0,
    knocks = 0,
    crashes = 0,
    pecks = 0,
    cries = 0,
    hoots = 0,
    flaps = 0,
    throws = 0,
    pelts = 0,
    bounces = 0,
    shakes = 0,
    dumps = 0,
    breaches = 0,
    tumbles = 0,
    cheers = 0;
  const scream = (peak: number) => {
    const t = context.currentTime;
    cry.gain.cancelScheduledValues(t);
    whistle.frequency.cancelScheduledValues(t);
    cry.gain.setValueAtTime(0, t);
    // Two calls, each falling at its end.
    for (const at of [t, t + 0.42]) {
      whistle.frequency.setValueAtTime(2250, at);
      whistle.frequency.linearRampToValueAtTime(2750, at + 0.09);
      whistle.frequency.linearRampToValueAtTime(1750, at + 0.34);
      cry.gain.linearRampToValueAtTime(peak, at + 0.04);
      cry.gain.linearRampToValueAtTime(0, at + 0.34);
    }
  };
  // An owl: a long low note, a short one, and a long one that sinks.
  const hoot = (peak: number) => {
    const t = context.currentTime;
    cry.gain.cancelScheduledValues(t);
    whistle.frequency.cancelScheduledValues(t);
    cry.gain.setValueAtTime(0, t);
    for (const [at, long] of [[0, 0.24], [0.36, 0.1], [0.52, 0.34]]) {
      whistle.frequency.setValueAtTime(390, t + at);
      whistle.frequency.linearRampToValueAtTime(350, t + at + long);
      cry.gain.setValueAtTime(0, t + at);
      cry.gain.linearRampToValueAtTime(peak, t + at + 0.04);
      cry.gain.linearRampToValueAtTime(0, t + at + long);
    }
  };
  // A macaque as it throws: three quick rising chirps.
  const chatter = (peak: number, high = 1) => {
    const t = context.currentTime;
    cry.gain.cancelScheduledValues(t);
    whistle.frequency.cancelScheduledValues(t);
    cry.gain.setValueAtTime(0, t);
    for (const at of [t, t + 0.11, t + 0.22]) {
      whistle.frequency.setValueAtTime(780 * high, at);
      whistle.frequency.linearRampToValueAtTime(1380 * high, at + 0.07);
      cry.gain.linearRampToValueAtTime(peak, at + 0.02);
      cry.gain.linearRampToValueAtTime(0, at + 0.09);
    }
  };
  // Off the back of a bear: one low call that springs up and wobbles.
  const boing = (peak: number) => {
    const t = context.currentTime;
    cry.gain.cancelScheduledValues(t);
    whistle.frequency.cancelScheduledValues(t);
    cry.gain.setValueAtTime(0, t);
    cry.gain.linearRampToValueAtTime(peak, t + 0.015);
    cry.gain.linearRampToValueAtTime(0, t + 0.6);
    whistle.frequency.setValueAtTime(130, t);
    for (let i = 1; i <= 8; i++) whistle.frequency.linearRampToValueAtTime(170 + i * 34 + (i % 2 ? 90 : -40), t + i * 0.07);
  };
  // A bear that springs up: a low growl that rises, quivers and dies away.
  const roar = (peak: number) => {
    const t = context.currentTime;
    cry.gain.cancelScheduledValues(t);
    whistle.frequency.cancelScheduledValues(t);
    cry.gain.setValueAtTime(0, t);
    cry.gain.linearRampToValueAtTime(peak, t + 0.12);
    cry.gain.linearRampToValueAtTime(peak * 0.8, t + 0.5);
    cry.gain.linearRampToValueAtTime(0, t + 0.85);
    whistle.frequency.setValueAtTime(110, t);
    for (let i = 1; i <= 20; i++) whistle.frequency.linearRampToValueAtTime(110 + 95 * Math.sin((i / 20) * Math.PI) + (i % 2 ? 22 : -22), t + i * 0.042);
  };
  // The horn of a mountain train: two notes, the second one lower and longer.
  const toot = (peak: number) => {
    const t = context.currentTime;
    cry.gain.cancelScheduledValues(t);
    whistle.frequency.cancelScheduledValues(t);
    cry.gain.setValueAtTime(0, t);
    for (const [at, long, hz] of [[0, 0.26, 622], [0.34, 0.6, 494]]) {
      whistle.frequency.setValueAtTime(hz, t + at);
      cry.gain.setValueAtTime(0, t + at);
      cry.gain.linearRampToValueAtTime(peak, t + at + 0.03);
      cry.gain.setValueAtTime(peak, t + at + long * 0.7);
      cry.gain.linearRampToValueAtTime(0, t + at + long);
    }
  };
  let reached = 0;
  // Persistent nodes with gain envelopes: nothing to stop on pause or close.
  const hit = (gain: AudioParam, peak: number, decay: number) => {
    const t = context.currentTime;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(Math.max(gain.value, 0.0001), t);
    gain.linearRampToValueAtTime(peak, t + 0.008);
    gain.setTargetAtTime(0, t + 0.012, decay);
  };
  if (effectsEnabled || full) loop.start();
  const music = context.createGain();
  music.gain.value = 0;
  let track: AudioBufferSourceNode | undefined;
  // The festival has a score of its own, in layers that join in on the way.
  const layers: { node: AudioBufferSourceNode; gain: GainNode }[] = [];
  // What joins in with the usual score as the highlights add up.
  const lift = context.createGain();
  lift.gain.value = 0;
  let beat: AudioBufferSourceNode | undefined;
  let joining: ReturnType<typeof setTimeout> | undefined;
  let parting: ReturnType<typeof setTimeout> | undefined;
  function playMusic() {
    if (track || layers.length) return;
    if (festival) {
      const at = context.currentTime + 0.05;
      for (const [i, pcm] of lanternHop().entries()) {
        const score = context.createBuffer(1, pcm.length, sampleRate);
        score.getChannelData(0).set(pcm);
        const node = context.createBufferSource(),
          gain = context.createGain();
        node.buffer = score;
        node.loop = true;
        gain.gain.value = layerAt(i, 0);
        node.connect(gain).connect(music);
        // All at the same moment: they are one piece.
        node.start(at);
        layers.push({ node, gain });
      }
      music.connect(context.destination);
      return;
    }
    const samples = sunward();
    const score = context.createBuffer(1, samples.length, sampleRate);
    score.getChannelData(0).set(samples);
    track = context.createBufferSource();
    track.buffer = score;
    track.loop = true;
    track.connect(music).connect(context.destination);
    const at = context.currentTime + 0.05;
    track.start(at);
    if (!full) return;
    // Made a moment later, in the countdown, so that the tap itself stays quick.
    joining = setTimeout(() => {
      const extra = context.createBuffer(1, samples.length, sampleRate);
      extra.getChannelData(0).set(drive());
      beat = context.createBufferSource();
      beat.buffer = extra;
      beat.loop = true;
      beat.connect(lift).connect(music);
      const from = Math.max(at, context.currentTime + 0.05);
      beat.start(from, (from - at) % extra.duration);
    }, 250);
  }
  const fade = (param: AudioParam, value: number) =>
    param.setTargetAtTime(value, context.currentTime, 0.045);
  let enabled = false;
  // A suspend issued while a resume is still pending can leave the context
  // running, so a pause waits for the last resume to settle first.
  let resuming: Promise<void> = Promise.resolve();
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
      for (const node of gains) fade(node.gain, 0);
      // At the festival the music goes on, whole, and fades in the end.
      const stay = festival && layers.length > 0 && score > 0;
      if (stay) {
        for (const { gain } of layers) fade(gain.gain, 1);
        parting = setTimeout(() => {
          music.gain.setTargetAtTime(0, context.currentTime, 1.5);
          parting = setTimeout(() => void context.suspend().catch(() => {}), 8000);
        }, 40000);
      } else fade(music.gain, 0);
      const jingle = context.createBuffer(1, 48000, 24000);
      const samples = jingle.getChannelData(0);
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
      chord.buffer = jingle;
      chord.connect(context.destination);
      chord.onended = () => {
        chord?.disconnect();
        chord = undefined;
        if (played && !stay) void context.suspend().catch(() => {});
      };
      chord.start();
    },
    // A firework, far off: a dull boom, then a crackle.
    burst() {
      if (!full || !played || context.state !== "running") return;
      hit(boom.gain, 0.2, 0.16);
      hit(thump.gain, 0.12, 0.3);
    },
    // Out of sight: silent until one looks again.
    away(hidden: boolean) {
      if (!played || !parting) return;
      void (hidden ? context.suspend() : context.resume()).catch(() => {});
    },
    resume(volume = 0) {
      lift.gain.cancelScheduledValues(context.currentTime);
      lift.gain.value = 0;
      clearTimeout(parting);
      parting = undefined;
      played = false;
      void stopChord();
      enabled = true;
      const ready = context.resume();
      resuming = ready.catch(() => {});
      if (volume > 0) playMusic();
      score = volume;
      hushed = false;
      fade(music.gain, volume);
      fade(chimes.gain, 1);
      return ready;
    },
    pause() {
      clearTimeout(parting);
      parting = undefined;
      if (!enabled) return;
      const stopped = stopChord();
      enabled = false;
      for (const node of [...gains, music]) {
        node.gain.cancelScheduledValues(context.currentTime);
        node.gain.value = 0;
      }
      void Promise.all([stopped, resuming])
        .then(() => (enabled ? undefined : context.suspend()))
        .catch(() => {});
    },
    effects(level: number) {
      if (full) fade(bus.gain, level);
    },
    // Three, two, one, and off.
    count(left: number) {
      if (!full || !enabled || context.state !== "running") return;
      sing(1, left ? [[0, 440, 0.06, 0.14]] : [[0, 880, 0.075, 0.42]]);
    },
    // How many highlights there are in a row now.
    flow(chain: number) {
      if (beat && enabled && context.state === "running") lift.gain.setTargetAtTime(driveAt(chain), context.currentTime, chain ? 0.35 : 0.8);
    },
    // What has just been worth a note (highlights.ts), in the key of the music.
    chime(list: readonly Chime[]) {
      if (!full || !enabled || context.state !== "running") return;
      const hz = (step: number) => 587.33 * 2 ** ([0, 2, 4, 7, 9][step % 5] / 12 + Math.floor(step / 5));
      for (const { kind, step } of list) {
        if (kind === "crystal") sing(0, [[0, hz(step + 3), 0.05, 0.16]]);
        else if (kind === "string") sing(0, [[0.05, hz(8), 0.05, 0.12], [0.13, hz(10), 0.055, 0.4]]);
        else if (kind === "gate") sing(1, [[0, hz(step), 0.075, 0.12], [0.09, hz(step + 2), 0.075, 0.3]]);
        else if (kind === "miss") sing(1, [[0, 220, 0.06, 0.13], [0.13, 174.6, 0.06, 0.26]]);
        else if (kind === "great") sing(1, [[0, hz(3), 0.06, 0.1], [0.08, hz(5), 0.06, 0.1], [0.16, hz(7), 0.07, 0.36]]);
        else if (kind === "passed") sing(1, [[0, 392, 0.045, 0.12], [0.11, 330, 0.045, 0.22]]);
        else if (kind === "close") {
          // The air it stirs, past the ear.
          hit(thump.gain, 0.3, 0.07);
          sing(1, [[0, hz(6), 0.045, 0.14]]);
        }
      }
    },
    update(r: Descent, brake: boolean) {
      if (!(effectsEnabled || full) || !enabled || context.state !== "running")
        return;
      if (r.landings < landings || r.falls < falls || r.drops < drops || r.bumps < bumps || r.slaps < slaps || r.nudges < nudges || r.knocks < knocks || r.crashes < crashes || r.pecks < pecks || r.cries < cries || r.hoots < hoots || r.flaps < flaps || r.throws < throws || r.pelts < pelts || r.bounces < bounces || r.shakes < shakes || r.dumps < dumps || r.breaches < breaches || r.tumbles < tumbles || r.cheers < cheers)
        landings = falls = drops = bumps = slaps = nudges = knocks = crashes = pecks = cries = hoots = flaps = throws = pelts = bounces = shakes = dumps = breaches = tumbles = cheers = 0;
      const speed = r.grounded && r.phase === "skiing" ? r.speed / 28 : 0;
      const bite = Math.min(
        1,
        Math.abs(r.edgeAngle) * 0.74 +
          Math.abs(r.slipAngle) +
          (brake ? 0.55 : 0),
      );
      // Full course: powder hushes and darkens the bed, ice thins it.
      const soft = !full ? 1 : r.snow === "powder" ? 0.62 : r.snow === "ice" ? 1.25 : 1;
      // A faster pace sounds higher, not louder.
      const heard = speed * r.pace;
      fade(bed.frequency, (270 + heard * 680) * soft);
      fade(blade.frequency, (r.snow === "ice" ? 2750 : 1410) + heard * 1240);
      fade(wash.gain, 0.22 * speed * (full && r.snow === "powder" ? 1.2 : 1));
      fade(edge.gain, 0.35 * speed * bite);
      if (!full) return;
      // Wind rises with the square of speed and opens up in the air.
      const rush = r.phase === "skiing" ? Math.min(1, r.speed / 28) : 0;
      const gusting = 0.85 + 0.15 * Math.sin(r.time * 0.9) * Math.sin(r.time * 2.3);
      fade(gust.frequency, 520 + rush * r.pace * 1500 + (r.grounded ? 0 : 380));
      fade(wind.gain, 0.2 * rush * rush * gusting * (r.grounded ? 1 : 1.45));
      fade(ambience.gain, r.phase === "skiing" ? 0.05 + 0.5 * r.rumble : 0);
      if (r.landings > landings) {
        const impact = Math.min(1, 0.3 + r.lastImpactSpeed / 9);
        hit(thump.gain, 0.32 * impact, 0.07);
        hit(boom.gain, 0.2 * impact, 0.09);
      }
      if (r.falls > falls) {
        hit(thump.gain, 0.42, 0.16);
        hit(boom.gain, 0.26, 0.2);
      }
      // A stumble over a crack: a short, dull knock.
      if (r.drops > drops) {
        hit(thump.gain, 0.34, 0.1);
        hit(boom.gain, 0.16, 0.12);
      }
      for (const [i, { gain }] of layers.entries()) gain.gain.setTargetAtTime(layerAt(i, r.z), context.currentTime, 0.3);
      const sleigh = r.course.company?.find((m) => m.kind === "sleigh"),
        beat = Math.floor(r.time * 3.2);
      if (sleigh && beat !== jingled && r.speed > 3) {
        const x = wayAt(sleigh, mateAt(sleigh, r.z)) - r.x;
        if (Math.abs(x) < 30) {
          const bell = { x: 0, z: 0, trunk: 0, note: beat % 2 ? 98 : 93 };
          jingle([bell], bell, 0, Math.sign(x));
        }
      }
      jingled = beat;
      // It sounds as it sets off, and before the bridge.
      if (r.course.railway && [6, 385, 795, 1225].some((z) => reached < z && r.z >= z)) toot(0.05);
      reached = r.z;
      // Its wheels, close by and overhead.
      if (r.course.railway && r.phase === "skiing") {
        const front = trainFront(r.z),
          off = Math.max(0, r.z - front, front - 45 - r.z) + Math.abs(railX(r.z) - r.x) * 0.6;
        if (r.z < TUNNEL.from || r.z > TUNNEL.to) fade(ambience.gain, 0.05 + 0.3 * Math.max(0, 1 - off / 28));
      }
      const bells = r.course.bells;
      if (bells) {
        if (rung.size && !bells.some((b) => rung.has(b) && r.sinceRung(b) !== null)) rung = new Set();
        for (const b of bells) {
          if (rung.has(b) || r.sinceRung(b) === null) continue;
          rung.add(b);
          ring(bells, b, r.chain, Math.sign(b.x - r.x));
        }
        // Quieter music from the first bell of a phrase until after its last.
        const near = bells.some((b) => rung.has(b) && (r.sinceRung(b) ?? 9) < 2.5 * r.pace);
        if (near !== hushed) {
          hushed = near;
          music.gain.setTargetAtTime(near ? score * 0.3 : score, context.currentTime, near ? 0.25 : 0.9);
        }
      }
      // Into a bear: soft and deep.
      if (r.bumps > bumps) hit(boom.gain, 0.34, 0.22);
      landings = r.landings;
      // A fish: short and wet.
      if (r.slaps > slaps) hit(thump.gain, 0.26, 0.05);
      // The lord of the lake breaks the ice: deep and long.
      if (r.breaches > breaches) {
        hit(thump.gain, 0.42, 0.2);
        hit(boom.gain, 0.4, 0.4);
      }
      breaches = r.breaches;
      // Into a reindeer: like a bear, only lighter. A snowman: a burst of snow.
      if (r.nudges > nudges) hit(boom.gain, 0.26, 0.14);
      if (r.knocks > knocks) hit(thump.gain, 0.4, 0.13);
      // Snow that comes down on the skier; an eagle that comes, or is touched.
      if (r.crashes > crashes) {
        hit(thump.gain, 0.46, 0.22);
        hit(boom.gain, 0.36, 0.3);
      }
      if (r.pecks > pecks) scream(0.075);
      else if (r.cries > cries) scream(0.045);
      // An owl calls as it leaves its tree; soft wings brush the skier.
      if (r.flaps > flaps) hit(thump.gain, 0.24, 0.12);
      else if (r.hoots > hoots) hoot(0.07);
      // A macaque throws, or a cub with a deeper voice; its snowball bursts on the skier.
      if (r.throws > throws) chatter(0.06, r.course.throwers ? 0.55 : 1);
      if (r.pelts > pelts) hit(thump.gain, 0.36, 0.08);
      // Off a bear's back: deep and springy. A tree shaken rustles; its snow
      // comes down soft and heavy.
      if (r.bounces > bounces) boing(0.16);
      if (r.shakes > shakes) {
        hit(thump.gain, 0.16, 0.3);
        if (r.course.shakers?.some(({ scare }) => scare && Math.abs(scare.z - r.z) < 80 && Math.abs(scare.x - r.x) < 26)) roar(0.16);
      }
      if (r.dumps > dumps) {
        hit(thump.gain, 0.4, 0.2);
        hit(boom.gain, 0.24, 0.2);
      }
      // An animal on its board: down on its bottom, or pleased to be passed.
      if (r.tumbles > tumbles) boing(0.1);
      else if (r.cheers > cheers) chatter(0.05, 1.25);
      tumbles = r.tumbles;
      cheers = r.cheers;
      bounces = r.bounces;
      shakes = r.shakes;
      dumps = r.dumps;
      throws = r.throws;
      pelts = r.pelts;
      crashes = r.crashes;
      pecks = r.pecks;
      cries = r.cries;
      hoots = r.hoots;
      flaps = r.flaps;
      nudges = r.nudges;
      knocks = r.knocks;
      bumps = r.bumps;
      slaps = r.slaps;
      falls = r.falls;
      drops = r.drops;
    },
    close() {
      clearTimeout(parting);
      void stopChord();
      if (effectsEnabled || full) loop.stop();
      if (full) {
        body.stop();
        whistle.stop();
        for (const { node } of voices) node.stop();
      }
      track?.stop();
      clearTimeout(joining);
      beat?.stop();
      for (const { node } of layers) node.stop();
      void context.close().catch(() => {});
    },
  };
}
