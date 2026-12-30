import { illumination } from './illumination';
import { spatial } from './spatial';
import { governor, gpuTimer } from './performance';
import { traffic } from './traffic';
import { shipping } from './shipping';
import { trackSurface } from './trackSurface';
import { station as buildStation } from './platform';
import { coach } from './rollingStock';
import { toolkit } from './detail';
import { morning, type Quality, levels } from './morning';
import { town } from './coast';
import * as T from 'three';
import { frame, position, type Run, type Service } from './engine.ts';

const smooth = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};
function coast(x: number) {
  return 70 * Math.sin((Math.PI * smooth((Math.abs(x - Math.round(x / 2000) * 2000) - 190) / 810)) / 2) ** 2;
}
function track(x: number, up = false, loop = false, rapid = false) {
  return (
    coast(x) +
    (up ? 3 : -3) -
    (loop ? 9 * (smooth((x - 3800) / 100) - smooth((x - 4050) / 100)) : 0) -
    (rapid ? 6 * smooth((50 - x) / 50) : 0)
  );
}
function rail(s: Service, x: number) {
  return track(x, s.up, !s.fast && !s.up, s.fast && !s.up);
}
const metal = 0x425267,
  ivory = 0xf1ede0,
  glass = 0x183748,
  gold = 0xffc44d;
function batch(geometry: T.BufferGeometry = new T.BoxGeometry()) {
  const dummy = new T.Object3D();
  const items: { m: T.Matrix4; c: number }[] = [];
  function box(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    d: number,
    c: number,
    angle = 0,
    pitch = 0,
  ) {
    dummy.position.set(x, y, z);
    dummy.scale.set(a, b, d);
    dummy.rotation.set(0, angle, pitch, 'YXZ');
    dummy.updateMatrix();
    items.push({ m: dummy.matrix.clone(), c });
  }
  function mesh(material: T.Material = new T.MeshLambertMaterial()) {
    const m = new T.InstancedMesh(geometry, material, items.length);
    items.forEach(({ m: matrix, c }, i) => {
      m.setMatrixAt(i, matrix);
      m.setColorAt(i, new T.Color(c));
    });
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  return { box, mesh };
}
function terrain(
  start: number,
  quality: number,
  surface: ReturnType<typeof trackSurface> | undefined,
  wind: { value: number },
) {
  const fineTrack = surface && start >= 3400 && start <= 4400;
  const gravel = fineTrack ? batch() : null;
  const heads = fineTrack ? batch() : null;
  const { box, mesh } = batch();
  const crown = new T.IcosahedronGeometry(0.5, 0);
  const normal = crown.attributes.normal;
  const positionAttr = crown.attributes.position;
  for (let j = 0; j < normal.count; j++)
    normal.setXYZ(j, 2 * positionAttr.getX(j), 2 * positionAttr.getY(j), 2 * positionAttr.getZ(j));
  const leaves = batch(crown);
  for (let x = start; x < start + 200; x += 5) {
    const z = coast(x),
      ang = -Math.atan((coast(x + 2.5) - coast(x - 2.5)) / 5);
    const district = Math.abs(x - 4000) <= 950;
    if (district && quality > 0) {
      const r = () => Math.sin(27 * x) * 0.5 + 0.5;
      for (let k = 0; k < 8; k++) {
        const seed = Math.cos(k * x);
        const y = 0.23 + r() * 0.25;
        box(x + k * 0.6, y * 0.5 - 0.075, z + 5.56 + seed * 0.12, 0.035, y, 0.04, 0x748740, 0, 0.62 * seed);
        if (k % 4 === 0) leaves.box(x + k * 0.6, y - 0.06, z + 5.55, 0.12, 0.093, 0.106, 0xf9d28c);
      }
      if (x % 50 === 0) box(x, 1.6, z - 16.35, 0.08, 3.4, 0.08, metal);
      if (x % 50 === 0) box(x, 2.82, z - 16.35, 0.086, 0.41, 0.53, ivory);
    }
    const river = x > 5400 && x < 5650;
    if (!river) {
      box(x, -5.8, z - 285, 6, 7, 605, 0x93a477);
      box(x, -3.6, z + 17, 6, 3.8, 1.5, 0x84796e);
      if (!district && x % 20 === 0 && Math.abs(x - 1900) > 12) {
        const height = 3 + Math.sin(x) * 1.3;
        box(x, 0, z - 19, 0.35, 4, 0.35, 0x634535);
        for (let j = 0; j < 3; j++)
          box(
            x + j - 1,
            height - j * 0.6,
            z - 19 + j * 0.7,
            2.5,
            2.9,
            2.7,
            [0x588252, 0x8aab5c, 0x3f765a][j],
            j * 0.65,
            (j - 1) * 0.48,
          );
      }
    }
    if (district) {
      const verge = track(x, false, true) - 6.02;
      box(x, -0.38, verge, 5.24, 0.53, 1.09, 0x978779, ang);
      box(x, -0.12, verge + 0.3, 5.14, 0.055, 0.26, 0x403e3e, ang);
      for (const edge of [0.12, 0.48]) box(x, -0.07, verge + edge, 5.14, 0.12, 0.081, 0xbfb8a7, ang);
      box(x, -1.17, z + 6, 5.21, 2.11, 0.58, 0x898481, ang);
      box(x, -1.19, verge - 0.38, 5.17, 2.12, 0.35, 0x797875, ang);
      box(x, 0.43, verge - 0.36, 0.064, 1.19, 0.068, metal);
      for (const y of [0.38, 0.95]) box(x, y, verge - 0.36, 5.2, 0.044, 0.05, metal, ang);
      if (x % 75 === 10) {
        box(x, 0.45, verge + 0.11, 0.86, 1.06, 0.48, 0x97988e);
        box(x, 1, verge + 0.11, 0.95, 0.08, 0.56, ivory);
        for (let j = 0; j < 4; j++) box(x - 0.44, 0.68 + j * 0.046, verge + 0.11, 0.023, 0.017, 0.27, metal);
      }
      if (quality)
        for (let j = 0; j < 10; j++) {
          const r = Math.sin(x * 32 + j * 7);
          const h = 0.19 + 0.14 * r;
          box(
            x + j * 0.46,
            h * 0.5 - 0.13,
            verge + 0.68 + 0.18 * r,
            0.069,
            h,
            0.052,
            j % 3 ? 0x73763b : 0xa59c50,
            0,
            r * 0.51,
          );
        }
    }
    if (x === 1900) {
      box(x, -0.09, z, 8, 0.18, 42, 0x80817e);
      for (const side of [-1, 1]) {
        box(x + 3 * side, 1.7, z + side * 8, 0.2, 4, 0.2, gold);
        for (let i = 0; i < 10; i++)
          box(x + i * 0.65 - 3, 1, z + side * 8, 0.65, 0.12, 0.12, i % 2 ? gold : metal);
      }
    }
    if (river) {
      for (const side of [-1, 1]) {
        const edge = z + side * 6.5;
        box(x, 6.7, edge, 5.3, 0.42, 0.4, 0xbd4532, ang);
        box(x, 3.1, edge, 0.33, 7, 0.4, 0xb53729);
        const rise = x % 10 ? 6.6 : -6.6;
        const offset = coast(x + 5) - z;
        const span = Math.hypot(5, offset);
        box(
          x + 2.5,
          3.3,
          edge + offset / 2,
          Math.hypot(span, rise),
          0.3,
          0.28,
          0xb13d2e,
          -Math.atan2(offset, 5),
          Math.atan2(rise, span),
        );
      }
    }
    box(x, -0.76, z, 5.2, 1, 13, river ? 0x913a31 : 0x888d93, ang);
    if (x % 25 === 0) {
      box(x, -3, z, 2, 5, 5, 0x89929a);
      for (const d of [-1, 1])
        box(
          x,
          3.5,
          z + (d < 0 && ((x >= 3775 && x <= 4175) || x <= 75) ? -15 : d * 5.8),
          0.17,
          8,
          0.17,
          metal,
        );
      const spread = (x >= 3775 && x <= 4175) || x <= 75;
      box(x, 7.46, z - (spread ? 4.6 : 0), 0.18, 0.14, spread ? 21 : 12, metal);
      if (district) town(box, x, z, quality, leaves.box);
      else if (!river) {
        const h = (x < 900 ? 36 : x > 7500 ? 7 : 10) + 4 * Math.cos(x * 0.3);
        for (let i = 1; i < 5; i++) {
          const a = z - 16 - i * 24,
            b = h + 4 * i * Math.sin(x + i) ** 2;
          box(x, b / 2 - 2, a, 17, b, 17, [0xe8cbb2, 0xb7cacb, 0xf8e5cb, 0x9ea9b9][i - 1]);
          box(x, b - 1.8, a, 18, 0.5, 18, metal);
          box(x + 2, b - 0.6, a, 5, 2, 4, 0xa1aaa7);
          for (let n = -6; n <= 6; n += 3) box(x + n, b / 2 - 1, a + 8.7, 0.46, b - 2, 0.28, ivory);
          for (let j = 1; j < b - 2; j += 3) box(x, j, a + 8.55, 14, 1, 0.12, 0x526981);
        }
      }
    }
    if (district) {
      box(x, 0.08, z + 5.22, 5.03, 0.36, 0.34, 0xb6afa4, ang);
      if (x % 25 === 0) {
        for (const side of [-1, 1]) {
          const end = z + (side === 1 ? 5.8 : x >= 3775 && x <= 4175 ? -15 : -5.8);
          for (const d of [-0.36, 0.36]) box(x + d, 3.6, end, 0.09, 8, 0.11, metal);
          for (let i = 0; i < 9; i++)
            box(x, i * 0.81 + 0.34, end, 1.05, 0.06, 0.08, metal, 0, i % 2 ? 0.83 : -0.83);
        }
        for (const d of [-0.47, 0.47])
          box(
            x,
            7.46 + d,
            z - (x >= 3775 && x <= 4175 ? 4.6 : 0),
            0.12,
            0.1,
            x >= 3775 && x <= 4175 ? 21 : 12,
            metal,
          );
        for (let j = 0; j < (x >= 3775 && x <= 4175 ? 21 : 12); j++)
          box(x, 7.46, z + 5.5 - j, 1.38, 0.073, 0.11, metal, Math.PI / 2, j % 2 ? 0.74 : -0.74);
      }
    }
    for (const lane of [0, 1, ...(x >= 3800 && x < 4150 ? [2] : []), ...(x < 50 ? [3] : [])]) {
      const p = (u: number) => track(u, lane === 1, lane === 2, lane === 3);
      const mid = (p(x) + p(x + 5)) / 2,
        angle = -Math.atan((p(x + 5) - p(x)) / 5);
      if (gravel) {
        gravel.box(
          x + 2.5,
          lane === 2 ? -0.282 : -0.28,
          mid,
          5.01 / Math.cos(angle),
          0.32,
          3.6,
          0xb7ada1,
          angle,
        );
      } else box(x + 2.5, -0.28, mid, 5.19, 0.32, 3.6, 0x625956, angle);
      if (lane === 0 && [3825, 4120].includes(x)) {
        for (const side of [-1, 1])
          box(x + 2.5, 0.037, mid + side * 0.58, 5.1, 0.064, 0.083, 0x47423f, angle);
      }
      const fine = quality > 0 && district && Math.abs(x - 4000) <= (quality > 1 ? 340 : 235);
      if (district)
        for (const side of [-1, 1])
          for (let k = 0; k < 3; k++)
            box(
              x + 2.5,
              -0.163 - k * 0.038,
              mid + side * (1.79 + 0.115 * k),
              5.14,
              0.082,
              0.15,
              k === 1 ? 0x544a44 : 0x665953,
              angle,
            );
      const ties = fine ? 8 : quality ? 5 : 3;
      for (let j = 0; j < ties; j++) {
        const u = x + (j * 5) / ties;
        box(
          u,
          -0.156,
          p(u),
          0.23,
          0.15,
          2.64,
          [0x62574d, 0x75695b, 0x574d43, 0x88766a][(Math.abs(x) + j) % 4],
          angle,
        );
        if (fine)
          for (const d of [-0.87, -0.63, 0.63, 0.87])
            box(u, -0.042, p(u) + d, 0.15, 0.077, 0.097, metal, angle);
      }
      for (const d of [-0.75, 0.75]) {
        box(x + 2.5, -0.017, mid + d, 5.12, 0.114, 0.065, 0x783f29, angle);
        (heads?.box ?? box)(x + 2.5, 0.047, mid + d, 5.12, 0.047, 0.085, 0xd3d3d1, angle);
        if (fine) box(x + 2.5, -0.066, mid + d, 5.12, 0.03, 0.159, 0x674638, angle);
      }
      if (district) {
        const sag = 0.63 + 0.46 * Math.cos(((x + 2.5) * 2 * Math.PI) / 25);
        box(
          x + 2.5,
          5.38 + sag,
          mid,
          5.16,
          0.028,
          0.028,
          metal,
          angle,
          -0.11 * Math.sin(((x + 2.5) * 2 * Math.PI) / 25),
        );
        box(x + 2.5, 5.38 + sag / 2, mid, 0.019, sag, 0.019, metal);
        if (x % 25 === 0) {
          box(x, 6, p(x), 0.058, 2.1, 0.058, metal);
          for (let k = 0; k < 5; k++) box(x, 6.55 + k * 0.092, p(x), 0.21, 0.05, 0.21, ivory);
        }
      }
      box(x + 2.5, 5.38, mid, 5.2, 0.036, 0.036, metal, angle);
    }
    if (x % 2000 === 0 && x >= 0 && x <= 10000) {
      for (const d of [-1, 1]) {
        const a = z + d * 7.5;
        if (x === 0 && d < 0) {
          box(x - 44, 0.35, -6, 88, 1.35, 2.7, 0xafa99f);
          continue;
        }
        const center = x + 36 * d;
        if (x !== 4000) {
          for (let n = -55; n <= 55; n += 2) box(center + n, 1.031, a, 0.017, 0.01, 5.2, metal);
          for (let n = -25; n <= 50; n += 25) {
            box(center + n, 3.4, a, 0.12, 4.8, 0.12, metal);
            box(center + n, 5.8, a, 0.34, 0.12, 2.9, ivory);
            box(center + n, 5.7, a, 0.3, 0.12, 2.7, 0xfff0bd);
            if (n === 25) {
              box(center + n, 1.45, a, 5, 0.21, 0.86, 0x905539);
              for (const k of [-2, 2]) box(center + n + k, 1.22, a, 0.12, 0.48, 0.65, metal);
            }
          }
        }
        box(center, 0.35, a, 112, 1.35, 5.86, 0xafa99f, ang);
        if (x !== 4000) for (const k of [-2, 2]) box(center, 1.04, a + k, 112, 0.04, 0.32, gold, ang);
      }
    }
  }
  const unit = mesh();
  const selectors = [spatial(unit, false)];
  if (gravel && heads && surface) {
    const stones = gravel.mesh(surface.gravel),
      rails = heads.mesh(surface.head);
    stones.castShadow = rails.castShadow = false;
    unit.add(stones, rails);
  }
  if (start >= 3000 && start < 5000) {
    const foliage = new T.MeshLambertMaterial({ emissive: 0x0c1104 });
    foliage.onBeforeCompile = (shader) => {
      shader.uniforms.breeze = wind;
      shader.vertexShader =
        'uniform float breeze;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
 vec3 origin=instanceMatrix[3].xyz;
 transformed.z+=.036*sin(origin.x*1.31+breeze*1.69+origin.y)*(.7+position.y);
 transformed.x+=.022*sin(breeze*2.12+origin.z+position.z*3.);`,
        );
    };
    const trees = leaves.mesh(foliage);
    selectors.push(spatial(trees, true));
    unit.add(trees);
  } else leaves.mesh().geometry.dispose();
  return Object.assign(unit, { selectors });
}
export function createScene(canvas: HTMLCanvasElement, setting: Quality = 'Auto') {
  const context = canvas.getContext('webgl2', { antialias: true });
  if (!context) throw new Error('WebGL 2 が必要です');
  const renderer = new T.WebGLRenderer({ canvas, context });
  const extension = context.getExtension('WEBGL_debug_renderer_info');
  const software =
    extension && /swiftshader|llvmpipe/i.test(context.getParameter(extension.UNMASKED_RENDERER_WEBGL));
  const quality =
    setting === 'Auto' ? (software ? 0 : canvas.clientWidth < 750 ? 1 : 2) : levels.indexOf(setting) - 1;
  renderer.shadowMap.enabled = quality > 0;
  renderer.shadowMap.type = quality > 1 ? T.PCFSoftShadowMap : T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(53, 1, 0.08, 1900);
  const dawn = morning(world, quality);
  // Station enamel sign and departure signal share the same platform datum.
  const sign = document.createElement('canvas');
  sign.width = 768;
  sign.height = 240;
  const ctx = sign.getContext('2d')!;
  ctx.fillStyle = '#fffcf0';
  ctx.fillRect(0, 0, 768, 240);
  ctx.fillStyle = '#102635';
  ctx.font = 'bold 90px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('汐  見', 384, 95);
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('SHIOMI', 384, 139);
  ctx.fillStyle = '#06847f';
  ctx.fillRect(0, 151, 768, 89);
  ctx.fillStyle = 'white';
  ctx.fillText('← 桜町       03       青葉川 →', 384, 210);
  const map = new T.CanvasTexture(sign);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const board = new T.Mesh(
    new T.PlaneGeometry(3.7, 1.16),
    new T.MeshBasicMaterial({ map, toneMapped: false, side: T.DoubleSide }),
  );
  board.rotation.y = -Math.PI / 2;
  board.position.set(3939.2, 3.78, -7.5);
  const signal = new T.Mesh(
    new T.BoxGeometry(0.42, 1.35, 0.64),
    new T.MeshStandardMaterial({ color: glass }),
  );
  signal.position.set(4003, 3.7, -14.1);
  const lamp = new T.Mesh(
    new T.SphereGeometry(0.149, 16, 10),
    new T.MeshBasicMaterial({ toneMapped: false }),
  );
  lamp.scale.x = 0.38;
  lamp.position.set(4002.735, 3.27, -14.1);
  const mast = new T.Mesh(new T.BoxGeometry(0.12, 3.4, 0.13), new T.MeshStandardMaterial({ color: metal }));
  mast.position.set(4003, 1.6, -14.1);
  world.add(board, mast, signal, lamp);
  const blades = [3805, 4145].map((x) => {
    const blade = new T.Mesh(new T.BoxGeometry(10, 0.09, 0.1), new T.MeshStandardMaterial({ color: ivory }));
    blade.position.set(x, 0.065, -3.71);
    world.add(blade);
    return blade;
  });
  const surface = quality >= 1 ? trackSurface() : undefined;
  const tiles = new Map<number, ReturnType<typeof terrain>>();
  const kit = toolkit(quality);
  const drive = traffic(kit, world, coast);
  for (const [i, label] of ['喫茶　凪', '汐見商店', '浜のパン屋'].entries()) {
    const sign = kit.sign(6, 1.24, (c) => {
      c.fillStyle = ['#643f32', '#236968', '#943e2b'][i];
      c.fillRect(0, 0, 768, 192);
      c.fillStyle = '#fff1ca';
      c.textAlign = 'center';
      c.font = 'bold 119px sans-serif';
      c.fillText(label, 384, 135);
    });
    sign.position.set(3919 + i * 50, 1.54, -29.92);
    world.add(sign);
  }
  const sail = shipping(kit, world);
  const wind = { value: 0 };
  const boards = kit.parts();
  for (let km = 36; km <= 44; km++) {
    const x = km * 100,
      z = coast(x) + 4.81;
    const speed = km === 41;
    boards.add(x, 0.52, z, 0.07, 1.45, 0.071, metal);
    const sign = kit.sign(speed ? 0.88 : 0.59, speed ? 0.5 : 0.4, (c) => {
      c.fillStyle = speed ? '#ffc854' : '#f5efdc';
      c.fillRect(0, 0, 768, 192);
      c.fillStyle = '#191c21';
      c.font = 'bold 154px sans-serif';
      c.textAlign = 'center';
      c.fillText(speed ? '108' : (km / 10).toFixed(1) + ' km', 384, 151);
    });
    sign.rotation.y = -Math.PI / 2;
    sign.position.set(x, 1.28, z);
    world.add(sign);
  }
  world.add(boards.finish());
  const shiomi = buildStation(kit, quality);
  world.add(shiomi.group);
  const light = illumination(dawn.u);
  light.attach(world);
  let lastMinute = -1;
  const fleet = new Map<string, ReturnType<typeof coach>[]>();
  function dispose(m: ReturnType<typeof terrain>) {
    m.traverse((o) => {
      if (o instanceof T.InstancedMesh) {
        o.dispose();
        o.geometry.dispose();
        if (o.material !== surface?.gravel && o.material !== surface?.head) o.material.dispose();
      }
    });
  }
  const frustum = new T.Frustum(),
    projection = new T.Matrix4();
  let initialized = false;
  let lastShadow = -Infinity,
    shadowMode = -1;
  const timer = gpuTimer(context);
  const gpu = extension ? String(context.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : undefined;
  const auto = governor();
  let lastView = '',
    factor = 1;
  let observer: ((now: number) => void) | null = null;
  function draw(
    run: Run,
    time: number,
    station = 2,
    mode = 0,
    train = 0,
    playing = false,
    measure = false,
    minute = 420,
  ) {
    const started = performance.now();
    const view = mode + '/' + station + '/' + train;
    if (view !== lastView) {
      auto.restart();
      lastShadow = -Infinity;
      lastView = view;
    }
    const clear = run.signals[Math.floor(time)];
    lamp.position.y = clear ? 4.14 : 3.27;
    lamp.material.color.set(clear ? 0x35ff9c : 0xff3516);
    const t = run.trains[train],
      f = frame(t, time);
    for (const [i, blade] of blades.entries()) {
      const owner = run.permits[Math.floor(time)]?.[i ? 'D4050' : 'D3800'];
      const diverge = owner && !run.trains.find((k) => k.s.id === owner)?.s.fast;
      blade.rotation.y = diverge ? (i ? -0.04 : 0.04) : 0;
      blade.position.z = diverge ? -3.84 : -3.71;
    }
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
    shiomi.group.visible = Math.abs(x - 4000) < 470;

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
    const base = Math.floor(x / 200) * 200;
    const range = quality < 2 ? 200 : 400;
    for (const [k, m] of tiles)
      if (Math.abs(k - base) > range) {
        world.remove(m);
        dispose(m);
        tiles.delete(k);
      }
    for (let k = base - range; k <= base + range; k += 200)
      if (!tiles.has(k)) {
        const m = terrain(k, quality, surface, wind);
        light.attach(m);
        tiles.set(k, m);
        world.add(m);
      }
    drive(time);
    sail(time);
    wind.value = time;
    dawn.update(x, z, time, camera, minute);
    const night = dawn.u.night.value;
    light.reset();
    kit.cabin.emissive.setRGB(0.04 * night, 0.037 * night, 0.027 * night);
    kit.glass.emissive.setRGB(1.05 * night, 0.74 * night, 0.34 * night);
    kit.glass.opacity = 0.53 - 0.135 * night;
    if (lastMinute !== minute) {
      lastShadow = -Infinity;
      lastMinute = minute;
    }

    for (const tr of run.trains) {
      const a = frame(tr, time),
        s = tr.s;
      const front = a ? position(s, a.x + a.v * (time % 1)) : Infinity;
      let cars = fleet.get(s.id);
      const show = Math.abs(front - x) < [190, 250, 320, 390][quality];
      if (!cars && show) {
        cars = Array.from({ length: 4 }, (_, i) => {
          const unit = coach(kit, s.fast, i, s.up, quality);
          light.attach(unit.root);
          world.add(unit.root);
          return unit;
        });
        fleet.set(s.id, cars);
      }
      cars?.forEach((unit, i) => {
        const g = unit.root;
        g.visible = show && !(mode === 2 && train === run.trains.indexOf(tr) && i === 0);
        if (!a || !show) return;
        const mid = front + (s.up ? 1 : -1) * (10 + i * 20);
        const l = rail(s, mid - 6.8),
          r = rail(s, mid + 6.8);
        g.position.set(mid, 0, (l + r) / 2);
        g.rotation.y = (s.up ? Math.PI : 0) - Math.atan((r - l) / 13.6);
        if (i === 0) light.front(front, rail(s, front), g.rotation.y);
        const gap = a.door
          ? 0.73 *
            Math.min(
              1,
              frame(tr, time - 1)?.door ? 1 : time % 1,
              frame(tr, time + 1)?.door ? 1 : 1 - (time % 1),
            )
          : 0;
        // The pair on the platform side opens. Up trains are rotated 180°.
        const island = !s.up && ((a.x === 4000 && !s.fast) || (a.x === 0 && s.fast));
        unit.update(
          g.position.distanceTo(camera.position),
          a.v,
          gap,
          island,
          a.x + a.v * (time % 1),
          ((frame(tr, time + 1)?.v ?? a.v) - (frame(tr, time - 1)?.v ?? a.v)) * 0.5,
        );
      });
    }
    factor = setting === 'Auto' ? auto.step(started, playing) : 1;
    const baseScale = [0.58, 0.8, 1, 1.2][quality];
    const scale = playing ? Math.max(0.48, baseScale * factor) : 1;
    if (!playing) factor = 1;
    else if (scale === 0.48) factor = Math.round((scale / baseScale) * 1000) / 1000;
    const w = Math.max(1, Math.round(canvas.clientWidth * scale)),
      h = Math.max(1, Math.round(canvas.clientHeight * scale));
    // Reusing a paused canvas after changing quality still creates a new camera.
    if (!initialized || canvas.width !== w || canvas.height !== h) {
      lastShadow = -Infinity;
      initialized = true;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = Math.max(53, Math.min(98, 62 / camera.aspect));
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const density = Math.max(0.75, Math.min(1.65, (h * camera.projectionMatrix.elements[5]) / 1200));
    if (shiomi.group.visible) shiomi.update(run, time, camera, frustum, density, minute);
    for (const tile of tiles.values()) for (const select of tile.selectors) select(camera, frustum, density);
    // Preserve moving shadows at simulation speed, cap redundant passes on high refresh displays.
    if (quality) {
      renderer.shadowMap.autoUpdate = false;
      if (!playing || shadowMode !== mode || Math.abs(time - lastShadow) >= 1 / 30) {
        lastShadow = time;
        shadowMode = mode;
        renderer.shadowMap.needsUpdate = true;
      }
    }
    if (observer || measure) timer.begin(started);
    renderer.render(world, camera);
    timer.end();
    observer?.(started);
  }
  return {
    draw,
    observe(callback: typeof observer) {
      observer = callback;
      if (!callback) timer.dispose();
    },
    info() {
      return {
        lighting: {
          night: dawn.u.night.value,
          beams: light.count(),
          shadowSize: quality ? [0, 1024, 2048, 3072][quality] : 0,
        },
        programs: renderer.info.programs?.length ?? 0,
        gpu,
        gpuMs: timer.read(),
        effective: levels[quality + 1] + (factor === 1 ? '' : ' ×' + factor),
      };
    },
    stats() {
      const { render, memory } = renderer.info;
      return [
        render.calls,
        render.triangles,
        memory.geometries,
        memory.textures,
        canvas.width,
        canvas.height,
      ];
    },
    destroy() {
      timer.dispose();
      world.traverse((o) => {
        if (o instanceof T.InstancedMesh) o.dispose();
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.map?.dispose();
          if (o.material !== surface?.gravel && o.material !== surface?.head) o.material.dispose();
        }
      });
      surface?.gravel.map?.dispose();
      surface?.gravel.dispose();
      surface?.head.dispose();
      map.dispose();
      dawn.env.dispose();
      world.traverse((o) => {
        if (o instanceof T.DirectionalLight) o.shadow.dispose();
      });
      renderer.dispose();
    },
  };
}
