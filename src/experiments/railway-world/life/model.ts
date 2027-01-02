import { ground, type District } from '../world/grade.ts';
import { travel } from '../travel.ts';
import type { Role, Action } from './character.ts';

const periods = [0, 300, 420, 720, 990, 1065, 1110, 1260, 1440];
const schedules = {
  work: [0, 0.04, 1, 0.36, 0.43, 1, 0.81, 0.25, 0],
  school: [0, 0, 1, 0.09, 1, 0.52, 0.17, 0, 0],
  retail: [0, 0, 0.2, 0.92, 0.79, 1, 0.82, 0.13, 0],
  dining: [0, 0.05, 0.26, 1, 0.36, 0.82, 1, 0.62, 0],
  fish: [0, 1, 0.83, 0.32, 0.21, 0.07, 0, 0, 0],
  park: [0, 0.15, 0.4, 1, 0.88, 0.72, 0.35, 0.09, 0],
  traffic: [0.03, 0.31, 1, 0.83, 0.86, 1, 0.85, 0.33, 0.03],
  return: [0, 0, 0, 0, 0.46, 1, 0.9, 0.17, 0],
};
export type Purpose = keyof typeof schedules;
export function activity(p: Purpose, min: number) {
  const m = ((min % 1440) + 1440) % 1440;
  const i = periods.findIndex((t) => t > m),
    s = schedules[p];
  return s[i - 1] + ((s[i] - s[i - 1]) * (m - periods[i - 1])) / (periods[i] - periods[i - 1]);
}
export const advance = (t: number, delta: number, playing: boolean, running: boolean, tab: number) =>
  !tab && (playing || running) ? t + Math.max(0, delta) : t;
export function intensity(setting: number, quality: number) {
  return setting < 0 ? (quality === 0 ? 0.88 : 1) : ([0, 0.53, 1, 1.36][setting] ?? 1);
}
type Edge = District['streets'][number];
export function route(edges: Edge[]) {
  let total = 0;
  const legs = edges.map(({ a, b, width, car, kind }, i) => {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz),
      start = total;
    total += length;
    const continues = (e?: Edge) =>
      e &&
      width === e.width &&
      (e.b[0] - e.a[0]) * dx + (e.b[1] - e.a[1]) * dz >
        0.96 * length * Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    // Graph junctions split long streets. Keep walkers on their pavement through a straight junction.
    return {
      a,
      b,
      width,
      car,
      kind,
      start,
      length,
      end: total,
      ux: dx / length,
      uz: dz / length,
      openStart: continues(edges[i - 1]),
      openEnd: continues(edges[i + 1]),
    };
  });
  return { legs, total };
}
export type Path = ReturnType<typeof route>;
export function sample(path: Path, d: number, side = 0) {
  const leg = path.legs.find((l) => l.end >= d) ?? path.legs.at(-1)!;
  const { ux, uz, a, start, length, kind, width, car } = leg;
  const s = Math.max(0, Math.min(d - start, length));
  const inset = Math.min(
    1,
    leg.openStart ? 1 : s / Math.max(4, width * 0.6),
    leg.openEnd ? 1 : (length - s) / Math.max(4, width * 0.6),
  );
  const lane =
    Math.sign(side) * Math.min(width / 2 - 0.62, Math.abs(side) + (car ? width / 2 - 1.65 : 0)) * inset;
  const x = a[0] + ux * s + uz * lane,
    z = a[1] + uz * s - ux * lane;
  const stairs = kind === '階段',
    span = length / Math.ceil(length / (stairs ? 1.7 : 9));
  const before = Math.min(length - span, Math.floor(s / span) * span);
  const h = ground(a[0] + ux * before, a[1] + uz * before);
  const top = ground(a[0] + ux * (before + span), a[1] + uz * (before + span));
  const y =
    kind === '橋' ? -2.19 : h + (top - h) * (stairs ? 0.5 : (s - before) / span) + (stairs ? 0.27 : 0.11);
  return { x, y, z, yaw: -Math.atan2(uz, ux) };
}
const profiles: Record<string, [Purpose, Role, number?]> = {
  office: ['work', 'suit'],
  hall: ['work', 'staff'],
  hotel: ['park', 'tourist', -1],
  dept: ['retail', 'shopper'],
  bus: ['work', 'staff'],
  home: ['work', 'staff', -1],
  arcade: ['retail', 'shopper'],
  return: ['return', 'suit'],
  primary: ['school', 'child'],
  shrine: ['park', 'senior'],
  school: ['school', 'student'],
  market: ['fish', 'delivery'],
  port: ['fish', 'fisher'],
  shops: ['dining', 'shopper'],
  college: ['school', 'college'],
  hospital: ['work', 'senior'],
  east: ['work', 'staff'],
  mall: ['retail', 'shopper'],
  estate: ['work', 'suit', -1],
  suburb: ['retail', 'shopper', -1],
  middle: ['school', 'student'],
  park: ['park', 'walker'],
  beach: ['park', 'parent'],
  aqua: ['park', 'tourist'],
  resort: ['park', 'tourist'],
  marina: ['park', 'walker'],
};
export function population(data: District) {
  return data.walks.map(({ id, legs }, j) => {
    const path = route(legs);
    const [purpose, role, sign = 1] = profiles[id];
    const count = Math.max(
      6,
      Math.ceil(path.total / (['school', 'office', 'estate'].includes(id) ? 13 : 48)),
    );
    const agents = Array.from({ length: count }, (_, i) => {
      const seed = 10000 * (1 + data.id) + j * 1000 + i * 37;
      return {
        id: id + '-' + i,
        district: data.id,
        origin: path.legs[0].a,
        destination: path.legs.at(-1)!.b,
        facility: id === 'return' ? 'home' : id,
        role,
        seed,
        purpose,
        threshold: ((seed * 17) % 101) / 102,
        action: 'walk' as Action,
        speed: role === 'senior' ? 0.91 : role === 'child' ? 1.12 : 1.23 + (j % 5) * 0.052,
        start: (i + 0.27 + 0.16 * Math.sin(seed)) / count,
        dwell: 2 + (seed % 4),
      };
    });
    return { id, purpose, sign, path, agents };
  });
}
export type Flow = ReturnType<typeof population>[number];
// Turn over the outbound cohort gradually between noon and 15:00.
export function returning(minute: number, seed: number) {
  return minute >= 720 + ((seed * 71) % 181);
}
export function direction(flow: Flow, m: number, seed = 0) {
  return flow.sign * ((flow.purpose === 'work' || flow.purpose === 'school') && returning(m, seed) ? -1 : 1);
}
export function walkingPeriod(flow: Flow, i: number) {
  const { speed, dwell } = flow.agents[i];
  return (flow.path.total - 32) / speed + 0.48 + dwell;
}
export function position(flow: Flow, i: number, t: number, dir: number) {
  const { path } = flow,
    { speed, start, seed } = flow.agents[i];
  const length = path.total - 32;
  const period = walkingPeriod(flow, i);
  const clock = t + period * start;
  const elapsed = clock % period;

  const distance = travel(elapsed, length, speed);
  const d = dir > 0 ? 32 + distance : path.total - distance;
  const lane = dir * (0.49 + 0.27 * (i % 3));
  const p = sample(path, d, lane);
  const a = sample(path, d - 0.47 * dir, lane),
    b = sample(path, d + 0.47 * dir, lane);
  const scale = (flow.agents[i].role === 'child' ? 0.76 : 0.95) + (seed % 9) * 0.012;
  return {
    ...p,
    d,
    dir,
    lane,
    yaw: -Math.atan2(b.z - a.z, b.x - a.x),
    scale,
    distance,
    action: distance === length ? ('wait' as const) : ('walk' as const),
  };
}
