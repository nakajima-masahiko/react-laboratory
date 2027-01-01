import { vistas } from './views.ts';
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

export function isTrainCamera(mode: number) {
  return mode === 1 || mode === 2 || mode === 3;
}

// Local coordinates [eye X, Z, target X, Z] along the down platform.
const platforms = [
  { close: [-79, -6.8, -76, -4.5], sign: [-43, -5.6, -36, -6] },
  { close: [-73, -8.4, -68, -4.5], sign: [-44, -6, -36, -7.6] },
  { close: [-85, -8.8, -78, -11.25], sign: [-69, -6.1, -59, -7.8] },
  { close: [-67, -8.8, -72, -4.5], sign: [-45, -9, -36, -7.3] },
  { close: [-69, -8, -64, -4.5], sign: [-43, -6.2, -36, -7.6] },
  { close: [-29, -8.9, -32, -4.5], sign: [-44, -9, -36, -7.2] },
];

export function cameraPose(
  camera: PerspectiveCamera,
  run: Run,
  time: number,
  station: number,
  mode: number,
  train: number,
) {
  const t = run.trains[train];
  const follow = isTrainCamera(mode);
  const f = follow && frame(t, time);
  // Mode 6 is the benchmark's fixed boarding shot.
  const home = mode === 6 ? 4000 : follow && !f ? position(t.s, time < t.begin ? 0 : 10000) : station * 2000;
  const x = f ? position(t.s, f.x + f.v * (time % 1)) : home;
  const z = f ? rail(t.s, x) : coast(x);
  const dir = t.s.up ? -1 : 1;

  const vista = vistas.find((v) => v.id === mode);
  if (vista) {
    camera.position.fromArray(vista.eye);
    camera.lookAt(vista.aim[0], vista.aim[1], vista.aim[2]);
  } else if (mode === 6) {
    camera.position.set(3932.8, 2.55, -7.86);
    camera.lookAt(3936, 2, -10.2);
  } else if (mode === 4 || mode === 5) {
    const close = mode === 4;
    const [eye, side, target, aim] = close ? platforms[station].close : platforms[station].sign;
    camera.position.set(x + eye, close ? 2.55 : 2.85, z + side);
    camera.lookAt(x + target, close ? 2.16 : 3.6, z + aim);
  } else if (mode === 2 && f) {
    camera.position.set(x, 2.65, z);
    camera.lookAt(x + dir * 65, 2.2, rail(t.s, x + dir * 65));
  } else if (mode === 1 && f) {
    camera.position.set(x + dir * 18, 6.8, Math.max(z - 10.5, coast(x + dir * 18) - 11.8));
    camera.lookAt(x - dir * 17, 1.7, rail(t.s, x - dir * 17));
  } else if (mode === 3) {
    camera.position.set(x - 104, 76, z - 76);
    camera.lookAt(x - 30, 0, z);
  } else if (x === 0) {
    camera.position.set(-86, 2.69, -6.1);
    camera.lookAt(0, 2.15, -6.1);
  } else {
    camera.position.set(x - 91, 2.69, z - 7.1);
    camera.lookAt(x, 2.15, z - (x === 4000 ? 7.1 : 1.5));
  }
  return { x, z };
}
