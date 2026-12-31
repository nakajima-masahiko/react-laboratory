import { PerspectiveCamera, Vector3 } from 'three';
import { frame, type Run } from '../engine.ts';
import { rail, cameraPose, isTrainCamera } from '../routeGeometry.ts';

export const clamp = (n: number) => Math.min(1, Math.max(0, n));
export class Listener {
  camera = new PerspectiveCamera();
  forward = new Vector3();
  vx = 0;
  vz = 0;
  mode = 0;
  update(run: Run, time: number, station: number, mode: number, selected: number) {
    this.mode = mode;
    cameraPose(this.camera, run, time, station, mode, selected);
    this.camera.getWorldDirection(this.forward);
    const t = run.trains[selected];
    this.vx = isTrainCamera(mode) ? (frame(t, time)?.v ?? 0) * (t.s.up ? -1 : 1) : 0;
    // The observer's speed comes from the vehicle, never a camera teleport.
    const x = this.camera.position.x;
    this.vz = this.vx * (rail(t.s, x + 1) - rail(t.s, x));
  }
  at(x: number, z: number, vx = 0, vz = 0, y = 1) {
    const p = this.camera.position,
      dx = x - p.x,
      dz = z - p.z;
    const d = Math.hypot(dx, dz, y - p.y, 1);
    // Reserve headroom for reflections and a source wider than a point.
    const pan = (0.72 * (-this.forward.z * dx + this.forward.x * dz)) / d;
    const radial = ((this.vx - vx) * dx + (this.vz - vz) * dz) / d;
    return { d, pan, doppler: 343 / (343 - radial) };
  }
}
