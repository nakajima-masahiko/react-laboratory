import type { Studio } from './character';
import type { Vehicle } from './transit';
const rubber = 0x24232a,
  glass = 0x334958,
  white = 0xf4ebd6;
export function cycle(rig: Studio, d: number, student: boolean) {
  const { add, ring } = rig;
  const tint = student ? 0x426578 : 0xb54235;
  for (const k of [-1, 1]) {
    const x = k * 0.57;
    add(x, 0.34, 0, 1, 1, 1, rubber, 0, ring);
    for (let i = 0; i < 4; i++) add(x, 0.34, 0, 0.59, 0.013, 0.018, 0xa0a6ae, (i * Math.PI) / 4 - d / 0.31);
    add(x * 0.5, 0.54, 0, 0.73, 0.046, 0.044, tint, -k * 0.58);
    add(x * 0.5, 0.34, 0, 0.58, 0.05, 0.05, tint);
    const phase = (-2 * Math.PI * d) / 4.1 + (k > 0 ? 0 : Math.PI);
    add(0.18 * Math.cos(phase), 0.32 + 0.18 * Math.sin(phase), k * 0.11, 0.17, 0.04, 0.12, rubber);
  }
  add(-0.045, 0.61, 0, 0.061, 0.61, 0.074, tint, 0.11);
  add(-0.079, 0.867, 0, 0.29, 0.078, 0.148, rubber);
  add(0.49, 0.757, 0, 0.058, 0.91, 0.053, glass, 0.17);
  add(0.48, 1.17, 0, 0.09, 0.06, 0.55, rubber);
  if (!student) add(0.694, 1.04, 0, 0.31, 0.29, 0.39, 0x967851);
}
export function motor(
  rig: Studio,
  kind: Vehicle,
  seed: number,
  night: number,
  near: boolean,
  door = 0,
  brake = false,
) {
  const { add, lamp, shadow } = rig;
  const bus = kind === 'bus',
    truck = kind === 'truck',
    kei = kind === 'kei',
    van = kind === 'van' || kind === 'delivery';
  const body = bus
    ? white
    : kind === 'taxi'
      ? 0x243948
      : truck
        ? 0x3d8987
        : [white, 0x3d5161, 0xb14130, 0x95aaae, 0xe5d9bd][seed % 5];
  const l = bus ? 10 : truck ? 5.8 : kei ? 3.3 : van ? 4.67 : 4.3,
    w = bus ? 2.44 : kei ? 1.48 : 1.78,
    h = bus ? 3.14 : truck ? 2.35 : van ? 2.04 : kei ? 1.69 : 1.5;
  add(0, 0.02, 0, l * 1.36, 1, w * 1.48, 0, 0, shadow);
  const cab = truck ? 1.89 : bus ? 0 : -0.09,
    r = truck ? 1.92 : bus ? l - 0.06 : van || kei ? l * 0.86 : l * 0.63;
  add(0, 0.66, 0, l, 0.83, w, body);
  add(cab, (h + 1) / 2, 0, r, h - 1, w - 0.08, glass);
  add(cab, h, 0, r - 0.11, 0.13, w, body);
  if (truck) add(-1.06, 1.75, 0, 3.65, 2.11, 1.94, white);
  if (bus) {
    add(0, 1.34, 0, l + 0.025, 1.04, w, body);
    add(0, 1.23, 0, l + 0.056, 0.37, w + 0.03, 0x168783);
    for (let i = -4; i <= 4; i++) add(i, 2.35, 0, 0.083, 1.36, w, body);
    add(3.61, 1.57, -1.25, 1.14, 2.52, 0.07, 0x191f2a);
    for (const k of [-1, 1]) {
      const x = 3.61 + k * (0.287 + door * 0.57);
      add(x, 1.59, -1.31, 0.57, 2.6, 0.06, body);
      add(x, 1.7, -1.36, 0.48, 2.24, 0.04, glass);
    }
    add(3.61, 0.38, -1.33, 1.14, 0.14, 0.37, white);
  }
  if (kind === 'taxi') add(0, h + 0.18, 0, 0.46, 0.24, 0.66, 0xffbf37);
  for (const k of [-1, 1]) {
    add(
      l / 2,
      0.82,
      k * w * 0.32,
      0.06,
      0.21,
      0.32,
      night > 0.34 ? 0xffedbf : 0xb9cbd1,
      0,
      night > 0.34 ? lamp : undefined,
    );
    add(
      -l / 2,
      0.849,
      k * w * 0.32,
      0.06,
      0.24,
      0.29,
      brake ? 0xff3426 : 0xa22921,
      0,
      brake || night > 0.34 ? lamp : undefined,
    );
    if (!near) continue;
    if (bus) {
      add(k * 5.04, 2.855, 0, 0.06, 0.32, 2.17, 0x212434);
      add(k * 5.08, 2.855, 0, 0.05, 0.085, 1.29, 0xffbd52, 0, lamp);
    }
    add(cab, h * 0.68, k * w * 0.49, 0.12, h * 0.56, 0.08, body);
    add(cab + r * 0.38, h * 0.78, k * (w * 0.5 + 0.08), 0.2, 0.15, 0.23, rubber);
    add(k * l * 0.5, 0.42, 0, 0.15, 0.16, w, rubber);
    for (const side of [-1, 1]) {
      const radius = bus ? 0.49 : 0.341;
      add(
        l * (bus ? 0.277 : 0.317) * k,
        radius,
        side * w * 0.475,
        radius * 2,
        radius * 2,
        0.283,
        rubber,
        0,
        rig.soft,
      );
      add(
        l * (bus ? 0.277 : 0.317) * k,
        radius,
        side * (w * 0.475 + 0.124),
        radius * 1.12,
        radius * 1.12,
        0.061,
        0x929695,
        0,
        rig.soft,
      );
    }
  }
}
