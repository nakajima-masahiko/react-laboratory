import * as T from 'three';

export const presets = [
  [300, '夜明け'],
  [420, '朝'],
  [720, '昼'],
  [990, '午後'],
  [1065, '夕暮れ'],
  [1110, '薄暮'],
  [1260, '夜'],
] as const;
export function hhmm(minutes: number) {
  return (
    String(Math.floor(minutes / 60)).padStart(2, '0') +
    ':' +
    String(Math.floor(minutes % 60)).padStart(2, '0')
  );
}
export function wrap(minutes: number) {
  return ((minutes % 1440) + 1440) % 1440;
}

// Sky and sea shaders emit display RGB. Three.js material and light colors use linear RGB.
const night = [
  20, 13, 0x0a142d, 0x253961, 0x695e75, 0x3e5074, 0x060f25, 0x17304d, 0x284066, 0x98bbff, 0.53, 0.62, 0.19, 1,
  0,
];
const frames = [
  [0, ...night],
  [245, ...night],
  [
    300, 26, 2, 0x32325e, 0x8a84b3, 0xf0a398, 0xc4a7bf, 0x232d54, 0x687891, 0x97859c, 0xff9985, 0.78, 0.79,
    0.41, 0.76, 0.46,
  ],
  [
    420, 19.48, 10.43, 0x2362a5, 0x7abbe3, 0xffdabb, 0xfff5eb, 0x1d637a, 0x63b3bf, 0xdce2eb, 0xffcb91, 3.95,
    1.65, 1.18, 0, 1,
  ],
  [
    720, 106, 64, 0x145eab, 0x4aa5e4, 0xb9e4fc, 0xffffff, 0x004977, 0x27a2be, 0xbfdff0, 0xfff7e6, 4.7, 1.54,
    1.27, 0, 1,
  ],
  [
    990, 52, 22, 0x34588f, 0x92b6d4, 0xffcc90, 0xffddb5, 0x184063, 0x538da4, 0xe6c8a6, 0xffb16c, 3.98, 1.31,
    0.98, 0, 1,
  ],
  [
    1065, 24, 7.2, 0x49385e, 0xc36b77, 0xffad54, 0xffb478, 0x352e51, 0xaf625b, 0xd98e68, 0xff9043, 3.25, 1.03,
    0.74, 0.52, 1,
  ],
  [
    1110, 26, 1, 0x172955, 0x545d95, 0xfe9258, 0xa0758e, 0x121c41, 0x4c5278, 0x756381, 0xff8661, 0.54, 0.65,
    0.28, 0.94, 0.14,
  ],
  [1190, ...night],
  [1440, ...night],
];
export function daylight() {
  const values = new Float64Array(frames[0].length);
  const rgb = () => ({ value: new T.Color() });
  const u = {
    zenith: rgb(),
    middle: rgb(),
    haze: rgb(),
    cloudColor: rgb(),
    deep: rgb(),
    wave: rgb(),
    lightDir: { value: new T.Vector3() },
    night: { value: 0 },
    daylight: { value: 1 },
    minute: { value: 420 },
    homes: { value: 1 },
    clock: { value: 0 },
  };
  const colors = [u.zenith, u.middle, u.haze, u.cloudColor, u.deep, u.wave];
  const end = new T.Color(),
    tint = new T.Color(),
    fog = new T.Color();
  const density = (t: number, a: number, b: number) => T.MathUtils.smoothstep(t, a, b);
  function sample(t: number) {
    let j = 1;
    while (j < frames.length - 1 && frames[j][0] < t) j++;
    const a = frames[j - 1],
      b = frames[j],
      f = density(t, a[0], b[0]);
    for (let k = 1; k < values.length; k++) values[k] = T.MathUtils.lerp(a[k], b[k], f);
    for (let i = 0; i < colors.length; i++)
      colors[i].value
        .setHex(a[i + 3], T.LinearSRGBColorSpace)
        .lerp(tint.setHex(b[i + 3], T.LinearSRGBColorSpace), f);
    const az = (values[1] * Math.PI) / 180,
      el = (values[2] * Math.PI) / 180;
    u.lightDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    u.minute.value = t;
    u.night.value = values[14];
    u.daylight.value = values[15];
    u.homes.value =
      0.065 +
      0.74 * density(t, 1025, 1185) -
      0.74 * density(t, 1290, 1440) +
      0.26 * density(t, 266, 356) -
      0.26 * density(t, 356, 420);
    fog.setHex(a[9]).lerp(tint.setHex(b[9]), f);
    tint.setHex(a[10]).lerp(end.setHex(b[10]), f);
  }
  return { u, values, sample, tint, fog };
}
