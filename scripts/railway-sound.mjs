import { chromium } from '@playwright/test';
import fs from 'node:fs';
const dir = process.argv[2] || '/tmp/shiomi-sound';
fs.mkdirSync(dir, { recursive: true });
// [camera, starting operation second, scenery start/end minutes, duration]
const shots = [
  [0, 198, 300, 315, 8],
  [0, 260, 420, 420, 15],
  [6, 275, 420, 420, 9],
  [0, 284, 420, 420, 7],
  [0, 291, 1065, 1065, 10],
  [0, 301, 1065, 1065, 15],
  [2, 322, 1065, 1090, 7],
  [1, 336, 1110, 1260, 7],
  [0, 215, 1260, 1260, 6],
];
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
try {
  const p = await browser.newPage();
  const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5250/react-laboratory/';
  await p.route(base, (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await p.routeWebSocket('**/*', () => {});
  await p.goto(base);
  p.on('pageerror', console.error);
  await p.evaluate(async (film) => {
    const path = '/react-laboratory/src/experiments/railway-world/';
    const { simulate } = await import(path + 'engine.ts');
    const { createScene } = await import(path + 'scene.ts');
    const c = document.createElement('canvas');
    document.body.append(c);
    c.style.cssText = 'width:640px;height:360px';
    const scene = createScene(c, film ? 'Standard' : 'Low'),
      run = simulate();
    window.lab = { path, run, scene, c };
  }, !!process.env.FILM);
  if (process.env.CHECK) {
    const result = await p.evaluate(async () => {
      const { path, run } = window.lab;
      const { AudioEngine } = await import(path + 'audio/AudioEngine.ts');
      const { Listener } = await import(path + 'audio/spatial.ts');
      const l = new Listener();
      l.update(run, 292, 2, 0, 0);
      const ratios = [l.at(3830, -3, 30).doppler, l.at(4020, -3, 30).doppler];
      l.update(run, 292, 2, 2, 1);
      ratios.push(l.at(l.camera.position.x - 16, -3, 30).doppler);
      const ctx = new OfflineAudioContext(2, 44100 * 8, 44100);
      const announcements = [],
        hits = [];
      const sound = new AudioEngine(ctx, run, (e) => announcements.push(e.text));
      const play = sound.hits.play;
      sound.hits.play = (key, ...rest) => {
        if (key === 'lock' || key === 'beep') hits.push(key);
        play(key, ...rest);
      };
      const step = (t, at, r = 1) => sound.update(t, 2, 0, 0, r, 420, at);
      step(273.9, 0);
      step(274, 0.1);
      step(274, 0.15);
      step(273.9, 0.2);
      step(274, 0.3);
      step(302.9, 0.4);
      step(303, 0.5);
      step(304, 1.5);
      step(281, 1.6);
      step(284, 4.6);
      step(300, 4.7, 30);
      step(310, 5, 30);
      step(273.9, 5.1, 5);
      step(274, 5.12, 5);
      step(273.9, 5.2, 2.5);
      step(274, 5.24, 2.5);
      step(295, 5.5, 1);
      step(1100, 5.6, 0);
      sound.mix.level(
        { master: 100, train: 100, environment: 0, traffic: 0, announcement: 0, station: 0 },
        5.6,
      );
      const output = await ctx.startRendering();
      let residual = 0;
      for (const side of [0, 1])
        for (const v of output.getChannelData(side).subarray(7 * 44100))
          residual = Math.max(residual, Math.abs(v));
      return { ratios, hits, announcements, residual };
    });
    console.log(result);
    const [approach, recede, cab] = result.ratios;
    if (!(
      approach > 1 &&
      recede < 1 &&
      cab === 1 &&
      result.residual < 0.0001 &&
      result.announcements.length === 1 &&
      result.hits.join() === 'lock,lock,beep,lock,beep,lock'
    ))
      throw Error('Scheduler or Doppler mismatch');
  }
  if (process.env.WAV) {
    const tracks = [
      ['morning', 0, 185, 420, 420, 14],
      ['train-arrival', 0, 263, 420, 420, 16],
      ['rapid-pass', 0, 286, 1065, 1065, 16],
      ['train-departure', 0, 301, 1065, 1065, 20],
      ['night', 0, 198, 1260, 1260, 14],
      ['controls', 0, 290, 420, 420, 6],
      ...shots.map((shot, i) => ['scene' + i, ...shot]),
    ];
    for (const track of tracks) {
      const [name] = track;
      const result = await p.evaluate(async ([name, mode, t, a, b, d]) => {
        const { path, run } = window.lab;
        const { AudioEngine } = await import(path + 'audio/AudioEngine.ts');
        const sr = 44100;
        const c = new OfflineAudioContext(2, d * sr, sr);
        const events = [];
        const audio = new AudioEngine(c, run, (e) => events.push(e.text));
        const play = audio.hits.play;
        audio.hits.play = (key, bus, at, ...rest) => {
          if (['lock', 'beep'].includes(key)) events.push([key, at]);
          play(key, bus, at, ...rest);
        };
        for (let j = 0; j < d * 40; j++) {
          const at = j / 40;
          if (name === 'controls' && j === 160) audio.mix.buses.master.gain.setTargetAtTime(0, at, 0.008);
          audio.update(
            name === 'controls' && at >= 2 ? 200 : t + at,
            2,
            mode,
            0,
            name === 'controls' && at >= 2 ? 0 : 1,
            a + ((b - a) * at) / d,
            at,
          );
        }
        const buffer = await c.startRendering();
        let peak = 0,
          maxStep = 0;
        const rms = [],
          dc = [];
        const raw = new Int16Array(sr * d * 2);
        for (let side = 0; side < 2; side++) {
          const data = buffer.getChannelData(side);
          let sum = 0,
            square = 0;
          for (let i = 0; i < data.length; i++) {
            sum += data[i];
            square += data[i] ** 2;
            if (i) maxStep = Math.max(maxStep, Math.abs(data[i] - data[i - 1]));
            if (name === 'controls' && i >= 5 * sr && Math.abs(data[i]) > 1e-5) throw Error('Mute failed');
            peak = Math.max(peak, Math.abs(data[i]));
            raw[2 * i + side] = Math.round(
              data[i] * 32767 * Math.min(1, i / 1400, (data.length - i - 1) / 1800),
            );
          }
          rms.push(Math.sqrt(square / data.length));
          dc.push(sum / data.length);
        }
        if (maxStep > 0.5 || dc.some((x) => Math.abs(x) > 0.001) || rms.some((x) => !(x > 0.0001)))
          throw Error('Invalid waveform ' + name);
        const bytes = new Uint8Array(raw.buffer);
        let str = '';
        for (let i = 0; i < bytes.length; i += 8192)
          str += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return { pcm: btoa(str), peak, events, rms, dc, maxStep };
      }, track);
      if (!(result.peak > 0 && result.peak < 1)) throw Error('Invalid level ' + name);
      const pcm = Buffer.from(result.pcm, 'base64'),
        header = Buffer.alloc(44);
      header.write('RIFF');
      header.writeUInt32LE(pcm.length + 36, 4);
      header.write('WAVEfmt ', 8);
      header.writeUInt32LE(16, 16);
      header.writeUInt16LE(1, 20);
      header.writeUInt16LE(2, 22);
      header.writeUInt32LE(44100, 24);
      header.writeUInt32LE(176400, 28);
      header.writeUInt16LE(4, 32);
      header.writeUInt16LE(16, 34);
      header.write('data', 36);
      header.writeUInt32LE(pcm.length, 40);
      fs.writeFileSync(dir + '/shiomi-' + name + '.wav', Buffer.concat([header, pcm]));
      console.log(name, result.peak, result.events, result.rms, result.dc, result.maxStep);
    }
  }
  if (process.env.FILM) {
    let index = 0;
    for (const [mode, t, a, b, d] of shots)
      for (let j = 0; j < d * 8; j++) {
        const file = dir + '/' + String(index++).padStart(4, '0') + '.jpg';
        if (fs.existsSync(file)) continue;
        const data = await p.evaluate(
          ([mode, t, m]) => {
            const { scene, c, run } = window.lab;
            scene.draw(run, t, 2, mode, 0, false, false, m);
            return c.toDataURL('image/jpeg', 0.95).split(',')[1];
          },
          [mode, t + j / 8, a + ((b - a) * j) / (d * 8)],
        );
        fs.writeFileSync(file, Buffer.from(data, 'base64'));
        if (index % 40 === 0) console.log(index);
      }
  }
  if (process.env.PROFILE) {
    console.log(
      await p.evaluate(async (enabled) => {
        const { run, scene, path } = window.lab;
        const sound = enabled
          ? new (await import(path + 'audio/AudioEngine.ts')).AudioEngine(new AudioContext(), run)
          : null;
        const results = [];
        let cursor = 288.75,
          cost = 0,
          updates = 0;
        const timer =
          sound &&
          setInterval(() => {
            const now = performance.now();
            sound.update(cursor, 2, 0, 0, 1, 420);
            cost += performance.now() - now;
            updates++;
          }, 25);
        for (let i = -5; i < 25; i++) {
          await new Promise(requestAnimationFrame);
          const now = performance.now(),
            t = 290 + i / 4;
          scene.draw(run, t, 2, 0, 0, true, false, 420);

          cursor = t;
          results.push(now);
        }
        const gl = window.lab.c.getContext('webgl2');
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        if (timer) clearInterval(timer);
        return {
          fps: 25000 / (performance.now() - results[5]),
          updateMs: cost / Math.max(1, updates),
          updates,
          stats: scene.stats(),
        };
      }, process.env.PROFILE === 'on'),
    );
  }
} finally {
  await browser.close();
}
