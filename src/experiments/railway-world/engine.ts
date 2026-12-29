export const stations = ['星川中央', '桜町', '汐見', '青葉川', '松ヶ丘', '海浜公園'];
export const length = 80;
export const edges = [
  -100,
  50,
  ...Array.from({ length: 21 }, (_, i) => 500 * (i + 1)),
  3800,
  3900,
  4050,
  4150,
]
  .filter((x) => x !== 4000)
  .sort((a, b) => a - b);
export type Service = {
  id: string;
  up: boolean;
  fast: boolean;
  start: number;
  waitFor?: string;
  departures?: Record<number, number>;
};
export const pair: Service[] = [
  {
    id: '101',
    start: 25,
    up: false,
    fast: false,
    waitFor: '301',
    departures: { 2: 306, 3: 483, 4: 620, 5: 757 },
  },
  { id: '301', start: 147, up: false, fast: true },
];
export function block(s: Service, e: number) {
  const lane = s.up ? 'U' : e < 50 && s.fast ? 'R' : e === 3900 && !s.fast ? 'L' : 'D';
  return lane + e;
}
export function occupied(s: Service, x: number) {
  return edges.filter((e, i) => e <= x && (edges[i + 1] ?? 11000) > x - length).map((e) => block(s, e));
}
export function stops(s: Service) {
  return stations.map((_, i) => (s.up ? 5 - i : i)).filter((i) => !s.fast || [0, 3, 5].includes(i));
}
export const position = (s: Service, x: number) => (s.up ? 10000 - x : x);
export type Frame = { x: number; v: number; reason: string; door: boolean; next: number };
export type Event = { time: number; id: string; kind: string; station: number };
function initial(services: Service[], delay: number) {
  const trains = services.map((s) => ({
    s,
    route: stops(s),
    index: 0,
    x: 0,
    v: 0,
    ready: s.start + (services.some((t) => t.waitFor === s.id) ? delay : 0),
    frames: [] as Frame[],
    begin: Math.max(0, s.start - 25),
  }));
  const events: Event[] = [];
  const signals: boolean[] = [];
  const permits: Record<string, string>[] = [];
  const locks: Record<string, string>[] = [];
  const time = 0;
  return { trains, events, locks, permits, signals, time, delay };
}
export type Run = ReturnType<typeof initial>;
export const decision = 274;
export function simulate(services = timetable, delay = 0, release = false, checkpoint?: Run, end = 5400) {
  if (checkpoint && checkpoint.delay !== delay) throw new Error('抑止条件の不一致');
  const state = checkpoint ? structuredClone(checkpoint) : initial(services, delay);
  const { trains, events, locks, permits, signals } = state;
  let time = state.time;
  for (; time < end; time++) {
    const active = trains.filter((t) => time >= t.begin && t.x < 10800);
    const used: Record<string, string> = {};
    for (const t of active) for (const b of occupied(t.s, t.x)) used[b] = t.s.id;
    const held = active.some(
      (t) =>
        t.s.waitFor &&
        (!release || time < decision) &&
        trains.some((k) => k.s.id === t.s.waitFor && k.x < 4150 + length),
    );
    const reserved: Record<string, string> = { ...used };
    // Lock the common throat on approach, retaining authority until the rear clears.
    for (const e of [50, 3800, 4050]) {
      const code = 'D' + e;
      const candidates = active.filter(
        (t) =>
          !t.s.up &&
          t.x < e &&
          t.x >= e - 500 &&
          !(e === 4050 && !t.s.fast && (held || t.x < 4000 || time < t.ready - 3)),
      );
      const previous = permits[time - 1]?.[code];
      const winner = candidates.find((t) => t.s.id === previous) ?? candidates.sort((a, b) => b.x - a.x)[0];
      if (winner && !reserved[code]) reserved[code] = winner.s.id;
    }
    permits.push(reserved);
    const local = active.find((t) => !t.s.up && !t.s.fast && t.x >= 3900 && t.x < 4050);
    const clear = !held && !used.D4050 && (!reserved.D4050 || reserved.D4050 === local?.s.id);
    signals.push(clear);
    locks.push(used);
    for (const t of active) {
      const { s, x, route, index } = t;
      const station = route[index] ?? -1;
      const target = station < 0 ? 11000 : position(s, station * 2000);
      const lead = trains.find((k) => k.s.id === s.waitFor);
      const waiting =
        station === 2 && !s.up && !s.fast && ((lead && held) || (!clear && reserved.D4050 !== undefined));
      const stopped = x === target && t.v === 0;
      const signalStop = station === 2 && !s.up && !s.fast && !clear;
      let reason = '';
      if (stopped) {
        if (waiting || signalStop) t.ready = Math.max(t.ready, time + 4);
        if (waiting) reason = '快速の通過待ち・最後尾が合流を抜けるまで';
        else if (signalStop) reason = '合流進路が空くまで待機';
        else if (time < t.ready)
          reason =
            time >= t.ready - 3
              ? time === t.ready - 3
                ? '閉扉中'
                : '扉閉・発車準備'
              : index === 0 && time < s.start
                ? '所定発車時刻まで'
                : index === 0
                  ? '始発抑止・所定＋' + delay + '秒まで'
                  : '乗降・' + (t.ready - time) + '秒後に発車';
        else {
          events.push({ time, id: s.id, kind: '発', station });
          t.index++;
        }
      }
      const next = route[t.index] ?? -1;
      let limit = next < 0 ? 11000 : position(s, next * 2000);
      for (const e of edges) {
        if (e <= x || e > limit || e > x + 600) continue;
        const owner = reserved[block(s, e)];
        if (owner && owner !== s.id) {
          limit = e - 1;
          break;
        }
      }
      const distance = limit - x;
      // One-second steps. A speed of n needs n+(n-1)+...+1 metres.
      const brake = Math.floor((Math.sqrt(1 + 8 * distance) - 1) / 2);
      const speed = Math.min(t.v + 1, s.fast ? 30 : 22, brake);
      if (!speed && !stopped && x !== target) reason = '先行列車が次区間を使用中・最後尾の退出待ち';
      t.frames.push({ x, v: speed, reason, door: stopped && (!!waiting || time < t.ready - 2), next });
      t.v = speed;
      t.x += speed;
      if (speed && next >= 0 && t.x === position(s, next * 2000)) {
        t.v = 0;
        t.ready = Math.max(time + 1 + 25, s.departures?.[next] ?? 0);
        events.push({ time: time + 1, id: s.id, kind: '着', station: next });
      }
      if (!s.up && s.fast && x < 4000 && t.x >= 4000)
        events.push({ time: time + 1, id: s.id, kind: '通', station: 2 });
    }
    if (trains.every((t) => t.x >= 10800)) break;
  }
  return { trains, events, locks, permits, signals, time, delay };
}

export type Train = Run['trains'][number];
export function frame(t: Train, time: number): Frame | undefined {
  return t.frames[Math.floor(time) - t.begin];
}

export const timetable: Service[] = [
  ...pair,
  ...[1059, 1570, 2060, 2640, 3220].map((start, i) => ({
    start,
    id: String(103 + i * 2),
    fast: i === 1 || i === 3,
    up: false,
  })),
  ...[64, 520, 1000, 1510, 2020, 2600, 3200].map((start, i) => ({
    start,
    id: String(102 + i * 2),
    fast: i % 2 === 1,
    up: true,
  })),
];
