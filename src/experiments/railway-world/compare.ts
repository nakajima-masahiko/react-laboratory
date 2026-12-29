import { decision, simulate, timetable, occupied, type Run } from './engine.ts';

export function demand(seed: number) {
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  return Array.from({ length: 320 }, (_, id) => {
    const from = Math.floor(random() * 6);
    return {
      id,
      from,
      to: (from + 1 + Math.floor(random() * 5)) % 6,
      count: 1 + Math.floor(random() * 15),
      time: Math.floor(random() * (id < 100 ? 360 : 3000)),
    };
  });
}
export type Group = ReturnType<typeof demand>[number];
export function ride(run: Run, groups: Group[]) {
  return groups.map((g) => {
    const dep = run.events.find(
      (e) =>
        e.kind === '発' &&
        e.station === g.from &&
        e.time - 4 >= g.time &&
        run.events.some((a) => a.id === e.id && a.kind === '着' && a.station === g.to && a.time > e.time),
    );
    const arrival = run.events.find((a) => a.id === dep?.id && a.station === g.to && a.kind === '着');
    return { ...g, train: dep?.id, arrival: arrival?.time };
  });
}
type Ride = ReturnType<typeof ride>[number];
export function measure(actual: Ride[], base: Ride[]) {
  let seconds = 0,
    max = 0,
    missing = 0;
  for (const [i, g] of actual.entries()) {
    const planned = base[i].arrival;
    if (planned === undefined || g.arrival === undefined) {
      missing += g.count;
      continue;
    }
    const diff = Math.max(0, g.arrival - planned);
    max = Math.max(max, diff);
    seconds += diff * g.count;
  }
  return { minutes: missing ? Infinity : seconds / 60, max, missing };
}
export function compare(seed = 42, delay = 900) {
  const groups = demand(seed);
  const plan = simulate();
  const base = ride(plan, groups);
  const checkpoint = simulate(timetable, delay, false, undefined, decision);
  function evaluate(run: Run) {
    const riders = ride(run, groups);
    const delays = run.trains.map((t) => {
      const id = t.s.id;
      const late = run.events
        .filter((e) => e.id === id && e.kind === '着')
        .map(
          (e) =>
            e.time -
            (plan.events.find((p) => p.id === id && p.station === e.station && p.kind === '着')?.time ?? 0),
        );
      return { id, seconds: Math.max(0, ...late) };
    });
    const target = timetable.find((s) => s.waitFor)?.waitFor;
    const affected = delays.filter((d) => d.id !== target && d.seconds > 0).length;
    const valid =
      run.time < 5400 &&
      run.trains.every(
        (t) =>
          t.x >= 10800 &&
          t.frames.every((f, i) => {
            const index = t.begin + i;
            return (
              occupied(t.s, f.x).every((code) => run.permits[index][code] === t.s.id) &&
              !(!t.s.up && !t.s.fast && f.x === 4000 && f.v && !run.signals[index])
            );
          }),
      );
    const stats = measure(riders, base);
    return { run, riders, delays, affected, ...stats, valid: valid && !stats.missing };
  }
  const normal = evaluate(plan);
  const hold = evaluate(simulate(timetable, delay, false, checkpoint));
  const first = evaluate(simulate(timetable, delay, true, checkpoint));
  const best = first.valid && (!hold.valid || first.minutes < hold.minutes) ? first : hold;
  return { normal, hold, first, best };
}
