import * as T from 'three';
import { studio, type Role, type Action } from './character';
import { population, activity, direction, position, sample } from './model';
import type { District } from '../world/grade';
export function residents(data: District) {
  return { data, flows: population(data) };
}
export function living(world: T.Scene) {
  const rig = studio(world),
    bounds = new T.Sphere(new T.Vector3(), 1.2);
  const metrics = { people: 0, updated: 0, bicycles: 0, cars: 0, lifeMs: 0 };
  let last = -1,
    old = -1,
    changed = -10;
  function update(
    regions: Iterable<ReturnType<typeof residents>>,
    camera: T.Camera,
    frustum: T.Frustum,
    density: number,
    t: number,
    minute: number,
  ) {
    const start = performance.now();
    if (last < 0 || changed > t) old = minute;
    else if (Math.abs(last - minute) > 40) {
      old = last;
      changed = t;
    }
    last = minute;
    metrics.people = metrics.updated = metrics.cars = metrics.bicycles = 0;
    rig.begin();
    function person(
      x: number,
      y: number,
      z: number,
      yaw: number,
      role: Role,
      seed: number,
      action: Action,
      distance = 0,
      size = 1,
      floor?: (x: number) => number,
    ) {
      bounds.center.set(x, y + 0.85, z);
      const range = bounds.center.distanceTo(camera.position) / density;
      if (range > 170 || !frustum.intersectsSphere(bounds)) return;
      metrics.people++;
      if (range < 82) metrics.updated++;
      rig.place(x, y, z, yaw, size);
      rig.person(role, seed, action, distance / size, t, range < 34 ? 0 : range < 82 ? 1 : 2, floor);
    }
    for (const { flows } of regions) {
      for (const flow of flows) {
        if (flow.id !== 'school') continue;
        for (const [i, a] of flow.agents.entries()) {
          const m = t >= changed && t - changed < (a.seed % 47) / 14 ? old : minute;
          if (activity(a.purpose, m) <= a.threshold) continue;
          const p = position(flow, i, t, direction(flow, m));
          person(
            p.x,
            p.y,
            p.z,
            p.yaw,
            a.role,
            a.seed,
            p.action,
            p.distance,
            p.scale,
            (x) => (sample(flow.path, p.d + x * p.scale * p.dir, p.lane).y - p.y) / p.scale,
          );
        }
      }
    }
    rig.end();
    metrics.lifeMs = performance.now() - start;
  }
  return { update, metrics };
}
