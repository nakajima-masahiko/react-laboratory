import { frame, position, type Run, type Service } from './engine.ts';
import type { PerspectiveCamera } from 'three';
const smooth = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};
export function coast(x: number) {
  return 70 * Math.sin((Math.PI * smooth((Math.abs(x - Math.round(x / 2000) * 2000) - 190) / 810)) / 2) ** 2;
}
export function track(x: number, up = false, loop = false, rapid = false) {
  return (
    coast(x) +
    (up ? 3 : -3) -
    (loop ? 9 * (smooth((x - 3800) / 100) - smooth((x - 4050) / 100)) : 0) -
    (rapid ? 6 * smooth((50 - x) / 50) : 0)
  );
}
export function rail(s: Service, x: number) {
  return track(x, s.up, !s.fast && !s.up, s.fast && !s.up);
}

export function cameraPose(
  camera: PerspectiveCamera,
  run: Run,
  time: number,
  station: number,
  mode: number,
  train: number,
) {
  const t = run.trains[train],
    f = frame(t, time);
  const home =
    mode >= 4
      ? 4000
      : mode && !f
        ? time < t.begin
          ? position(t.s, 0)
          : position(t.s, 10000)
        : station * 2000;
  const x = mode && mode < 4 && f ? position(t.s, f.x + f.v * (time % 1)) : home;
  const z = mode && mode < 4 && f ? rail(t.s, x) : coast(x);
  const dir = t.s.up ? -1 : 1;

  if (mode === 6) {
    camera.position.set(3932.8, 2.55, -7.86);
    camera.lookAt(3936, 2, -10.2);
  } else if (mode === 4) {
    camera.position.set(3915, 2.55, -8.8);
    camera.lookAt(3922, 2.16, -11.25);
  } else if (mode === 5) {
    camera.position.set(3931, 2.85, -6.1);
    camera.lookAt(3941, 3.6, -7.8);
  } else if (mode === 2 && f) {
    camera.position.set(x, 2.65, z);
    camera.lookAt(x + dir * 65, 2.2, rail(t.s, x + dir * 65));
  } else if (mode === 1 && f) {
    camera.position.set(x + dir * 18, 6.8, Math.max(z - 10.5, coast(x + dir * 18) - 11.8));
    camera.lookAt(x - dir * 17, 1.7, rail(t.s, x - dir * 17));
  } else if (mode === 3) {
    camera.position.set(x - 104, 76, z - 76);
    camera.lookAt(x - 30, 0, z);
  } else {
    camera.position.set(x - 91, 2.69, z - 7.1);
    camera.lookAt(x, 2.15, z - 7.1);
  }
  return { x, z };
}
