import { district, type District } from './world/grade';
const modules = import.meta.glob<District>('./world/district*.json', { import: 'default' });
export function nearby(x: number, vista: boolean) {
  const focus = Math.max(0, Math.min(5, Math.round(x / 2000)));
  return [
    focus,
    ...[focus - 1, focus + 1].filter(
      (i) => i >= 0 && i <= 5 && Math.abs(x - 2000 * i) < (vista ? 1950 : 1650),
    ),
  ];
}
// Imports cache immutable source data. GPU allocations belong to one viewer only.
export function stream<T>(build: (d: District) => T, drop: (item: T) => void, refresh: () => void) {
  const active = new Map<number, T>(),
    pending = new Map<number, Promise<void>>();
  let wanted: number[] = [];
  const failed = new Set<number>();
  function mount(data: District) {
    if (!wanted.includes(data.id) || active.has(data.id)) return;
    const start = performance.now();
    active.set(data.id, build(data));
    performance.clearMeasures('railway-district-' + data.id);
    performance.measure('railway-district-' + data.id, { start });
  }
  return {
    active,
    ready: () => Promise.all(pending.values()),
    update(ids: number[]) {
      wanted = ids;
      for (const id of failed) if (!ids.includes(id)) failed.delete(id);
      for (const [i, item] of active)
        if (!ids.includes(i)) {
          drop(item);
          active.delete(i);
        }
      for (const i of ids) {
        if (active.has(i) || pending.has(i) || failed.has(i)) continue;
        if (i === 2) {
          mount(district);
          continue;
        }
        pending.set(
          i,
          modules['./world/district' + i + '.json']()
            .then((d) => {
              if (!wanted.includes(i)) return;
              mount(d);
              refresh();
            })
            .catch((error: unknown) => {
              // Avoid retrying on every animation frame when a chunk is unavailable.
              if (wanted.includes(i)) failed.add(i);
              console.error('街並みを読み込めません', i, error);
            })
            .finally(() => pending.delete(i)),
        );
      }
    },
  };
}
