import { departure, hillTimetable } from './life/departures';
import { roadX } from './travel';
import { coast } from './routeGeometry';
import { ground, type District } from './world/grade';
import { crossingControl, lanes, roadTraffic, busAt, vehicles, type Vehicle } from './life/transit';
import { activity, route, sample } from './life/model';
import { cycle, motor } from './life/machines';
import type { Studio, Action, Role } from './life/character';
import * as T from 'three';

export function streets(data: District) {
  const parking = [];
  for (const p of data.plots) {
    if (p.id === 'mall' || p.id === 'dept') {
      for (let i = -15; i <= 15; i++)
        for (const k of [1, 2])
          if ((i + k) % 3 && Math.abs(i) > 1)
            parking.push({
              x: p.x + i * 5 + 2,
              y: ground(p.x, p.z) + 0.17,
              z: p.z + p.h * 0.08 + 10 + k * 14,
              seed: Math.abs(i * 13 + k),
            });
    }
  }
  const downhill =
    data.id === 4
      ? data.streets.find((e) => e.car && e.kind === '生活' && e.a[0] === 8700 && e.a[1] === -80)
      : undefined;
  const path = downhill ? route([downhill]) : null;
  return {
    hill: path ? { path, departures: hillTimetable(path.total - 32) } : null,
    busLoad: departure(),
    lanes: lanes(data),
    parking,
    control: crossingControl(),
    crossings: [] as { x: number; z: number; vz: number }[],
  };
}
type Person = (
  x: number,
  y: number,
  z: number,
  yaw: number,
  role: Role,
  seed: number,
  action: Action,
  distance?: number,
) => void;
export function traffic(rig: Studio) {
  const bound = new T.Sphere(new T.Vector3(), 6);
  return function draw(
    data: District,
    roads: ReturnType<typeof streets>,
    camera: T.Camera,
    frustum: T.Frustum,
    density: number,
    t: number,
    minute: number,
    night: number,
    person: Person,
    metrics: { cars: number; bicycles: number },
    factor: number,
  ) {
    const focus = camera.position.x,
      amount = factor * activity('traffic', minute);
    function vehicle(
      x: number,
      y: number,
      z: number,
      yaw: number,
      kind: Vehicle | 'cycle',
      seed: number,
      d = 0,
      door = 0,
      brake = false,
      parked = false,
    ) {
      bound.center.set(x, y + 1, z);
      const distance = bound.center.distanceTo(camera.position) / density;
      if (distance > 220 || !frustum.intersectsSphere(bound)) return;
      rig.place(x, y, z, yaw);
      if (kind === 'cycle') {
        metrics.bicycles++;
        const student = seed % 2 === 0;
        cycle(rig, d, student);
        if (!parked) person(x, y, z, yaw, student ? 'student' : 'shopper', seed, 'cycle', d);
      } else {
        metrics.cars++;
        motor(rig, kind, seed, parked ? 0 : night, distance < 85, door, brake);
      }
    }
    for (const p of roads.parking)
      vehicle(p.x, p.y, p.z, Math.PI / 2, vehicles[p.seed % 5], p.seed, 0, 0, false, true);
    if (Math.abs(camera.position.z + 80) < 350) {
      for (const p of roads.control(roadTraffic(roads.lanes, focus, t, amount), roads.crossings, t)) {
        if (Math.min(5, Math.max(0, Math.round(p.x / 2000))) !== data.id) continue;
        vehicle(p.x, -2.19, p.z, p.yaw, p.bike ? 'cycle' : p.kind, p.seed, p.distance, 0, p.brake);
      }
    }
    if (roads.hill) {
      const { path, departures } = roads.hill;
      for (const ride of departures(t, minute, activity('school', minute) * factor > 0.16)) {
        const { dir, distance, along, seed } = ride;
        const p = sample(path, 16 + along, dir * 0.48);
        vehicle(p.x, p.y, p.z, p.yaw + (dir < 0 ? Math.PI : 0), 'cycle', seed, distance);
      }
    }
    if (data.id === 2) {
      for (let i = 0; i < 7; i++) {
        if (amount < i * 0.11) continue;
        const x = roadX(i, 280 + t),
          dir = i % 2 ? -1 : 1,
          yaw = (dir < 0 ? Math.PI : 0) - Math.atan((coast(x + 1) - coast(x - 1)) * 0.5);
        if (i === 6) person(x, -1.91, coast(x) - 18.8, yaw, 'walker', 61, 'walk', t * 1.26);
        else
          vehicle(
            x,
            -2.04,
            coast(x) - (i === 5 ? 20.77 : 24 + dir * 2),
            yaw,
            i === 5 ? 'cycle' : vehicles[[6, 0, 1, 5, 2][i]],
            i,
            4.2 * t,
          );
      }
    }
    for (const p of data.plots) {
      if (Math.abs(p.x - focus) > 300) continue;
      const y = ground(p.x, p.z) + 0.17;
      if (p.id === 'bus') {
        const load = roads.busLoad(Math.floor(t / 32), t, minute, amount);
        if (load <= 0.25) continue;
        const b = busAt(t),
          lane = p.x + 34.65;
        if (b.visible) vehicle(lane, y, p.z + b.offset, Math.PI / 2, 'bus', 31, 0, b.door, b.braking);
        b.queue.forEach(({ inside, ahead, distance, boarded }, i) => {
          if (boarded || i > load * 6) return;
          const k = Math.min(1, inside / 0.55);
          person(
            lane - 2.99 + inside,
            y + 0.215 + 0.135 * k,
            p.z - 3.61 + ahead,
            ((1 - k) * Math.PI) / 2,
            i % 2 ? 'staff' : 'suit',
            i * 17,
            distance ? 'walk' : i === 2 ? 'phone' : 'wait',
            distance,
          );
        });
      }
      if (p.id === 'arcade' || p.id === 'estate') {
        for (let j = 0; j < 3; j++)
          vehicle(
            p.x + (p.id === 'arcade' ? -55 : 5),
            y,
            p.z + (p.id === 'arcade' ? 18 : -32) + j * 0.96,
            0.32,
            'cycle',
            j,
            0,
            0,
            false,
            true,
          );
      }
      if (p.id === 'market') vehicle(p.x - 16, y, p.z + 19, Math.PI / 2, 'truck', 5, 0, 0, false, true);
    }
  };
}
