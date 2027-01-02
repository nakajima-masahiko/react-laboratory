import { departure } from './departures';
import { traffic, streets } from '../traffic';
import { places } from './places';
import * as T from 'three';
import { studio, type Role, type Action } from './character';
import {
  intensity,
  population,
  walkingPeriod,
  returning,
  activity,
  direction,
  position,
  sample,
} from './model';
import type { District } from '../world/grade';
export function residents(data: District) {
  return {
    data,
    roads: streets(data),
    locals: places(data).map((a) => ({ ...a, heading: a.span && a.purpose === 'work' ? departure() : null })),
    flows: population(data).map((flow) => ({
      ...flow,
      headings:
        flow.purpose === 'work' || flow.purpose === 'school' ? flow.agents.map(() => departure()) : null,
    })),
  };
}
export function living(world: T.Scene) {
  const rig = studio(world),
    bounds = new T.Sphere(new T.Vector3(), 1.2);
  const drive = traffic(rig);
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
    night: number,
    playing: boolean,
    setting: number,
    quality: number,
  ) {
    const factor = intensity(setting, quality);
    const start = performance.now();
    if (!playing || last < 0 || changed > t) {
      old = minute;
      changed = -10;
    } else if (Math.abs(last - minute) > 40) {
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
    if (!factor) {
      rig.end();
      metrics.lifeMs = 0;
      return;
    }
    const occupied = new Map<number, number[]>();
    for (const { flows, locals, data, roads } of regions) {
      roads.crossings.length = 0;
      for (const a of locals) {
        if (
          Math.abs(a.x - camera.position.x) > 300 + a.span ||
          Math.abs(a.z - camera.position.z) > 300 + a.span
        )
          continue;
        const m = t - changed < (a.seed % 47) / 14 ? old : minute;
        if (factor * activity(a.purpose, m) <= a.threshold) continue;
        const metres = a.speed * t + (a.span * ((a.seed * 11) % 97)) / 97;
        const back = a.heading?.(
          Math.floor(metres / a.span),
          t,
          m,
          Number((data.id === 4) !== returning(m, a.seed)),
        );
        const s = a.span ? metres % a.span : 0;
        const d = back ? a.span - s : s;
        const x = a.x + Math.cos(a.yaw) * d,
          z = a.z - Math.sin(a.yaw) * d;
        person(x, a.y, z, a.yaw + (back ? Math.PI : 0), a.role, a.seed, a.action, s);
        if (a.role === 'parent' && a.span)
          person(x + 0.61, a.y, z, a.yaw, 'child', a.seed + 7, 'walk', s, 0.71);
      }
      for (const flow of flows) {
        if (Math.abs(camera.position.x - data.station[0]) > 1060 || camera.position.z > 255) continue;
        for (const [i, a] of flow.agents.entries()) {
          const m = t >= changed && t - changed < (a.seed % 47) / 14 ? old : minute;
          if (factor * activity(a.purpose, m) <= a.threshold) continue;
          let dir = direction(flow, m, a.seed);
          if (flow.headings) {
            const period = walkingPeriod(flow, i);
            dir = flow.headings[i](Math.floor((t + period * a.start) / period), t, m, dir);
          }
          const p = position(flow, i, t, dir);
          if (Math.abs(p.z - camera.position.z) > 290 || Math.abs(p.x - camera.position.x) > 290) continue;
          const cell = Math.round(p.x) * 10000 + Math.round(p.z);
          const other = occupied.get(cell);
          if (other && Math.hypot(other[0] - p.x, other[1] - p.z) < 0.72) {
            const q = sample(flow.path, p.d, -p.lane);
            p.lane = -p.lane;
            p.x = q.x;
            p.z = q.z;
          }
          occupied.set(cell, [p.x, p.z]);
          if (Math.abs(p.z + 80) < 42)
            roads.crossings.push({ x: p.x, z: p.z, vz: -Math.sin(p.yaw) * a.speed });
          if (flow.id === 'school' && i % 3 === 0) {
            const q = sample(flow.path, p.d, -p.lane);
            person(
              q.x,
              q.y,
              q.z,
              p.yaw,
              a.role,
              a.seed + 22,
              p.action,
              p.distance,
              0.94,
              (x) => (sample(flow.path, p.d + x * 0.94 * p.dir, -p.lane).y - q.y) / 0.94,
            );
          }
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
      drive(data, roads, camera, frustum, density, t, minute, night, person, metrics, factor);
    }
    rig.end();
    metrics.lifeMs = performance.now() - start;
  }
  return { update, metrics };
}
