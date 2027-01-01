import { hhmm, presets } from './day';
import type { Quality } from './morning';
import { createScene } from './scene';
import type { Run } from './engine';

import { itinerary as railway, cityTour } from './recommendation';
export { recommendation, itinerary } from './recommendation';
type Scene = ReturnType<typeof createScene>;
export function distribution(times: number[]) {
  const ordered = times.slice().sort((a, b) => a - b);
  const quantile = (q: number) => ordered[Math.ceil(ordered.length * q) - 1];
  return {
    fps: (1000 * times.length) / times.reduce((a, b) => a + b, 0),
    median: quantile(0.5),
    p95: quantile(0.95),
    p99: quantile(0.99),
    max: quantile(1),
    over50: times.filter((t) => t > 50).length,
    over100: times.filter((t) => t > 100).length,
  };
}
export function device() {
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return {
    browser: navigator.userAgent,
    width: innerWidth,
    height: innerHeight,
    dpr: devicePixelRatio,
    heap: memory?.usedJSHeapSize,
  };
}
export function snapshot(scene: Scene) {
  const [calls, triangles, geometries, textures, width, height] = scene.stats();
  return { calls, triangles, geometries, textures, resolution: width + '×' + height, ...scene.info() };
}
type Sample = ReturnType<typeof snapshot>;
type Row = Sample &
  ReturnType<typeof distribution> & {
    stationId: number;
    viewId: number;
    sceneryTime: string;
    period: string;
    quality: Quality;
    name: string;
    start: number;
    frames: number;
    history: { ms: number; effective: string; resolution: string }[];
  };
export type Report = ReturnType<typeof device> & {
  city?: boolean;
  version: string;
  build: string;
  date: string;
  settings: Quality[];
  resized: boolean;
  periods: number[];
  rows: Row[];
};
export function serialize(report: Report) {
  const keys = [
    'quality',
    'name',
    'start',
    'fps',
    'median',
    'p95',
    'p99',
    'max',
    'over50',
    'over100',
    'frames',
    'calls',
    'triangles',
    'resolution',
    'effective',
    'geometries',
    'textures',
    'programs',
    'gpuMs',
    'people',
    'updated',
    'cars',
    'bicycles',
    'lifeMs',
    'districtMs',
  ] as const;
  const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"';
  return [
    [
      ...keys,
      'version',
      'sceneryTime',
      'period',
      'history',
      'night',
      'beams',
      'shadowSize',
      'resized',
      'stationId',
      'viewId',
    ].join(','),
    ...report.rows.map((r) =>
      [
        ...keys.map((k) => r[k]),
        report.version,
        r.sceneryTime,
        r.period,
        quote(JSON.stringify(r.history)),
        r.lighting.night,
        r.lighting.beams,
        r.lighting.shadowSize,
        report.resized,
        r.stationId,
        r.viewId,
      ].join(','),
    ),
  ].join('\r\n');
}
export function save(report: Report, json: boolean) {
  const type = json ? 'json' : 'csv';
  const blob = new Blob([json ? JSON.stringify(report, null, 2) : '\ufeff' + serialize(report)], {
    type: json ? 'application/json' : 'text/csv;charset=utf-8',
  });
  const link = document.createElement('a');
  link.download =
    'railway-world-benchmark-' +
    report.date.slice(0, 19).replace(/[-:]/g, '').replace('T', '-') +
    'Z.' +
    type;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 15000);
}
// A frame interval belongs to the previous draw. No synchronous pixel reads.
export function benchmark(
  canvas: HTMLCanvasElement,
  run: Run,
  settings: Quality[],
  periods: number[],
  progress: (s: string) => void,
  done: (report: Report) => void,
  city = false,
) {
  const report: Report = {
    ...device(),
    version: '0.6.4',
    city,
    periods,
    resized: false,
    build: import.meta.url.split('/').pop()!,
    date: new Date().toISOString(),
    settings,
    rows: [],
  };
  const itinerary = city ? cityTour : railway;
  const total = periods.length * settings.length * itinerary.length;
  function onResize() {
    report.resized = true;
  }
  window.addEventListener('resize', onResize);
  let scene: Scene | undefined,
    raf = 0,
    index = 0,
    started = 0,
    measuredFrom = 0,
    last = 0,
    previous: Sample | undefined,
    notified = 0;
  let times: number[] = [],
    history: Row['history'] = [],
    calls = 0,
    triangles = 0;
  function reset() {
    started = measuredFrom = last = notified = calls = triangles = 0;
    times = [];
    history = [];
    previous = undefined;
  }
  function tick(now: number) {
    if (document.hidden) {
      reset();
      return;
    }
    const [name, start, mode, stationId = 2] = itinerary[index % itinerary.length];
    const block = Math.floor(index / itinerary.length);
    const quality = settings[Math.floor(block / periods.length)];
    const minute = periods[block % periods.length];
    const period = presets.find(([m]) => m === minute)![1];
    if (!scene) scene = createScene(canvas, quality);
    if (!started) started = now;
    if (!measuredFrom && now - started >= 1200) measuredFrom = now;
    const elapsed = measuredFrom ? now - measuredFrom : -1;
    if (now - notified > 240 || !notified) {
      progress(
        quality +
          ' ' +
          period +
          ' · ' +
          (index + 1) +
          ' / ' +
          total +
          ' ' +
          name +
          ' ' +
          (elapsed < 0 ? '準備中' : Math.min(10, Math.floor(elapsed / 1000)) + ' / 10秒'),
      );
      notified = now;
    }
    if (previous && last) {
      times.push(now - last);
      calls += previous.calls;
      triangles += previous.triangles;
      if (elapsed >= 10000) {
        report.rows.push({
          ...previous,
          ...distribution(times),
          stationId,
          viewId: mode,
          quality,
          sceneryTime: hhmm(minute),
          period,
          name,
          start,
          frames: times.length,
          history,
          calls: calls / times.length,
          triangles: triangles / times.length,
        });
        index++;
        reset();
        if (index % itinerary.length === 0) {
          scene.destroy();
          scene = undefined;
        }
        if (index === total) {
          done(report);
          return;
        }
        raf = requestAnimationFrame(tick);
        return;
      }
    }
    scene.draw(
      run,
      start + Math.max(0, elapsed) / 1000,
      stationId,
      mode,
      0,
      true,
      true,
      minute,
      Math.max(0, elapsed) / 1000,
    );
    const current = snapshot(scene);
    if (history.at(-1)?.effective !== current.effective || history.at(-1)?.resolution !== current.resolution)
      history.push({
        ms: Math.round(now - started),
        effective: current.effective,
        resolution: current.resolution,
      });
    if (elapsed >= 0) {
      last = now;
      previous = current;
    }
    raf = requestAnimationFrame(tick);
  }
  function resume() {
    cancelAnimationFrame(raf);
    reset();
    if (!document.hidden) raf = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', resume);
  resume();
  return () => {
    cancelAnimationFrame(raf);
    scene?.destroy();
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('resize', onResize);
  };
}
