import * as T from 'three';
import { frame, position, type Run, type Service } from './engine.ts';

const smooth = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};
function coast(x: number) {
  return (
    70 * Math.sin((Math.PI * smooth((Math.abs(x - Math.round(x / 2000) * 2000) - 190) / 810)) / 2) ** 2
  );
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
function batch() {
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
  function mesh() {
    const m = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), items.length);
    items.forEach(({ m: matrix, c }, i) => {
      m.setMatrixAt(i, matrix);
      m.setColorAt(i, new T.Color(c));
    });
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  return { box, mesh };
}
function car(fast: boolean, end: number) {
  const { box, mesh } = batch(),
    stripe = fast ? 0xe54822 : 0x008b89;
  box(0, 1.84, 0, 19.45, 2.65, 2.76, ivory);
  box(0, 0.8, 0, 19.47, 0.16, 2.8, stripe);
  if (!end) {
    for (let i = 0; i < 14; i++) box(Math.abs(i - 7) * 0.24, 3.65 + i * 0.124, 0, 0.34, 0.15, 0.075, metal);
    box(1.5, 5.32, 0, 0.18, 0.07, 1.95, metal);
  }
  box(0, 3.22, 0, 19.4, 0.16, 2.6, 0xb5bdbf);
  box(0, 0.54, 0, 18.9, 0.42, 2.53, metal);
  for (const side of [-1, 1]) {
    box(side * 6.8, 0.32, 0, 3, 0.54, 2.42, 0x212631);
    box(side * 4, 3.46, 0, 4, 0.36, 1.8, metal);
    for (let i = 0; i < 7; i++) box(side * 4 + i * 0.45 - 1.35, 3.66, 0, 0.16, 0.05, 1.52, glass);
    const z = side * 1.39;
    box(0, 1.32, z, 19.46, 0.31, 0.04, stripe);
    box(0, 2.97, z, 19.46, 0.1, 0.04, stripe);
    for (let i = -8; i <= 8; i += 4) {
      box(i, 2.18, z, 2.9, 1.14, 0.07, metal);
      for (const j of [-0.72, 0.72]) box(i + j, 2.18, z * 1.024, 1.35, 1.01, 0.04, glass);
      box(i, 2.55, z * 1.04, 2.79, 0.08, 0.015, 0x7698ac);
      box(i, 2.33, z * 1.04, 2.72, 0.31, 0.019, side > 0 ? 0x477586 : 0x567489);
      for (const k of [-1, 0, 1]) box(i + k, 2.16, z * 1.05, 0.045, 0.97, 0.02, metal);
    }
    for (let i = -6; i <= 6; i += 4) box(i, 1.77, z * 1.02, 1.64, 2.43, 0.09, 0x172531);
  }
  if (end) {
    box(end * 9.74, 2.21, 0, 0.12, 1.85, 2.72, glass);
    box(end * 9.74, 1.15, 0, 0.14, 0.34, 2.74, stripe);
    box(end * 9.82, 2.9, 0, 0.05, 0.24, 1.3, gold);
    for (const d of [-1, 1]) {
      box(end * 9.83, 2.12, d * 0.64, 0.08, 1.01, 1.13, 0x396079);
      box(end * 9.85, 1.48, d * 0.94, 0.1, 0.19, 0.45, end > 0 ? 0xffffcb : 0xff2718);
    }
  }
  return mesh();
}
function doors(sign: number, side: number) {
  const { box, mesh } = batch();
  const z = side;
  for (let i = -6; i <= 6; i += 4) {
    const x = i + sign * 0.405;
    box(x, 1.76, z * 1.47, 0.78, 2.4, 0.04, 0xc7d0cf);
    box(x, 2.14, z * 1.5, 0.54, 0.92, 0.035, glass);
  }
  return mesh();
}
function terrain(start: number) {
  const { box, mesh } = batch();
  for (let x = start; x < start + 200; x += 5) {
    const z = coast(x),
      ang = -Math.atan((coast(x + 2.5) - coast(x - 2.5)) / 5);
    const river = x > 5400 && x < 5650;
    if (!river) {
      box(x, -5.8, z - 95, 6, 7, 225, 0x93a477);
      box(x, -3.6, z + 17, 6, 3.8, 1.5, 0x84796e);
      if (x % 20 === 0 && Math.abs(x - 1900) > 12) {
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
      box(x, 7.46, z - 4.6, 0.24, 0.25, 21, metal);
      if (!river) {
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
    for (const lane of [0, 1, ...(x >= 3800 && x < 4150 ? [2] : []), ...(x < 50 ? [3] : [])]) {
      const p = (u: number) => track(u, lane === 1, lane === 2, lane === 3);
      const mid = (p(x) + p(x + 5)) / 2,
        angle = -Math.atan((p(x + 5) - p(x)) / 5);
      box(x + 2.5, -0.25, mid, 5.19, 0.32, 3.6, 0x625956, angle);
      for (let j = 0; j < 5; j++) box(x + j, -0.08, p(x + j), 0.24, 0.14, 2.6, 0x393635, angle);
      for (const d of [-0.75, 0.75]) box(x + 2.5, 0.02, mid + d, 5.22, 0.1, 0.095, 0xbec4c4, angle);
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

        box(center, 0.35, a, 112, 1.35, 5.86, 0xafa99f, ang);
        for (const k of [-2, 2]) box(center, 1.04, a + k, 112, 0.04, 0.32, gold, ang);
      }
    }
  }
  return mesh();
}
export function createScene(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { antialias: true });
  if (!context) throw new Error('WebGL 2 が必要です');
  const renderer = new T.WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.BasicShadowMap;
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(53, 1, 0.08, 1900);
  world.background = new T.Color(0xffdfbf);
  world.fog = new T.FogExp2(0xffe4cc, 0.0038);
  const sky = new T.Mesh(
    new T.SphereGeometry(1400, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      vertexShader:
        'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 v;void main(){vec3 n=normalize(v);float d=distance(n,normalize(vec3(1.,.135,.32)));
vec3 c=mix(vec3(1.,.82,.66),vec3(.23,.62,.85),smoothstep(-.06,.52,n.y));
gl_FragColor=vec4(c+vec3(1.,.74,.36)*(.05/(d+.025)+1.-smoothstep(.034,.036,d)),1.);}`,
    }),
  );
  const sun = new T.DirectionalLight(0xffdfab, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 50, bottom: -50, far: 300 });
  sun.shadow.normalBias = 0.035;
  world.add(sky, sun, sun.target, new T.HemisphereLight(0xfff4ea, 0xb7c7db, 1.7));
  const ocean = new T.Mesh(
    new T.PlaneGeometry(3000, 3000),
    new T.ShaderMaterial({
      vertexShader:
        'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: `varying vec3 p; void main(){vec3 n=normalize(p-cameraPosition);
float w=fract(sin(dot(floor(p.xz*vec2(.45,4.)),vec2(31.5,78.3)))*4567.);
vec3 c=mix(vec3(.15,.55,.66),vec3(1.,.84,.68),exp(28.*n.y));
gl_FragColor=vec4(c+pow(max(0.,dot(n.xz,normalize(vec2(1.,.32)))),45.)*w+step(.96,w)*.19,1.);}`,
    }),
  );
  ocean.rotation.x = -Math.PI / 2;
  world.add(ocean);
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
  const board = new T.Mesh(
    new T.PlaneGeometry(3.7, 1.16),
    new T.MeshBasicMaterial({ map, side: T.DoubleSide }),
  );
  board.rotation.y = -Math.PI / 2;
  board.position.set(3938.9, 4.53, -7.5);
  const signal = new T.Mesh(
    new T.BoxGeometry(0.42, 1.35, 0.64),
    new T.MeshStandardMaterial({ color: glass }),
  );
  signal.position.set(4003, 3.7, -14.1);
  const lamp = new T.Mesh(new T.SphereGeometry(0.22, 12, 8), new T.MeshBasicMaterial());
  lamp.position.set(4002.76, 3.78, -14.1);
  const mast = new T.Mesh(new T.BoxGeometry(0.12, 3.4, 0.13), new T.MeshStandardMaterial({ color: metal }));
  mast.position.set(4003, 1.6, -14.1);
  world.add(board, mast, signal, lamp);
  const blades = [3805, 4145].map((x) => {
    const blade = new T.Mesh(
      new T.BoxGeometry(10, 0.09, 0.1),
      new T.MeshStandardMaterial({ color: ivory }),
    );
    blade.position.set(x, 0.065, -3.71);
    world.add(blade);
    return blade;
  });
  const hills = new T.Group();
  const mountain = new T.ConeGeometry(1, 1, 9);
  const distant = new T.MeshStandardMaterial({ color: 0x58817f, flatShading: true });
  for (let i = 0; i < 48; i++) {
    const peak = new T.Mesh(mountain, distant);
    peak.position.set(i * 245 - 600, -8, -230 + Math.cos(i) * 55);
    peak.scale.set(220, 100 + 95 * Math.sin(i) ** 2, 160);
    hills.add(peak);
  }
  world.add(hills);
  const tiles = new Map<number, ReturnType<typeof terrain>>();
  const fleet = new Map<string, T.Group[]>();
  function dispose(m: ReturnType<typeof terrain>) {
    m.dispose();
    m.geometry.dispose();
    m.material.dispose();
  }
  let slowFrames = 0,
    lastDraw = performance.now();
  function draw(run: Run, time: number, station = 2, mode = 0, train = 0, playing = false) {
    lamp.material.color.set(run.signals[Math.floor(time)] ? 0x37ff94 : 0xff3314);
    const t = run.trains[train],
      f = frame(t, time);
    for (const [i, blade] of blades.entries()) {
      const owner = run.permits[Math.floor(time)]?.[i ? 'D4050' : 'D3800'];
      const diverge = owner && !run.trains.find((k) => k.s.id === owner)?.s.fast;
      blade.rotation.y = diverge ? (i ? -0.04 : 0.04) : 0;
      blade.position.z = diverge ? -3.84 : -3.71;
    }
    const home = mode && !f ? (time < t.begin ? position(t.s, 0) : position(t.s, 10000)) : station * 2000;
    const x = mode && f ? position(t.s, f.x + f.v * (time % 1)) : home;
    const z = mode && f ? rail(t.s, x) : coast(x);
    const dir = t.s.up ? -1 : 1;
    if (mode === 2 && f) {
      camera.position.set(x, 2.65, z);
      camera.lookAt(x + dir * 65, 2.2, rail(t.s, x + dir * 65));
    } else if (mode === 1 && f) {
      camera.position.set(x + dir * 22, 7, z + 17);
      camera.lookAt(x - dir * 17, 1.7, rail(t.s, x - dir * 17));
    } else if (mode === 3) {
      camera.position.set(x - 60, 100, z + 115);
      camera.lookAt(x - 30, 0, z);
    } else {
      camera.position.set(x - 91, 2.69, z - 7.1);
      camera.lookAt(x, 2.15, z - 7.1);
    }
    const base = Math.floor(x / 200) * 200;
    for (const [k, m] of tiles)
      if (Math.abs(k - base) > 400) {
        world.remove(m);
        dispose(m);
        tiles.delete(k);
      }
    for (let k = base - 400; k <= base + 400; k += 200)
      if (!tiles.has(k)) {
        const m = terrain(k);
        tiles.set(k, m);
        world.add(m);
      }
    sun.position.set(x + 95, 42, z + 33);
    sun.target.position.set(x, 0, z);
    sky.position.copy(camera.position);
    ocean.position.set(x, -5, 0);
    for (const tr of run.trains) {
      const a = frame(tr, time),
        s = tr.s;
      const front = a ? position(s, a.x + a.v * (time % 1)) : Infinity;
      let cars = fleet.get(s.id);
      const show = Math.abs(front - x) < 390;
      if (!cars && show) {
        cars = Array.from({ length: 4 }, (_, i) => {
          const g = new T.Group();
          g.add(
            car(s.fast, i === 0 ? 1 : i === 3 ? -1 : 0),
            doors(-1, -1),
            doors(1, -1),
            doors(-1, 1),
            doors(1, 1),
          );
          world.add(g);
          return g;
        });
        fleet.set(s.id, cars);
      }
      cars?.forEach((g, i) => {
        g.visible = show;
        if (!a || !show) return;
        const mid = front + (s.up ? 1 : -1) * (10 + i * 20);
        const l = rail(s, mid - 6.8),
          r = rail(s, mid + 6.8);
        g.position.set(mid, 0, (l + r) / 2);
        g.rotation.y = (s.up ? Math.PI : 0) - Math.atan((r - l) / 13.6);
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
        for (let j = 1; j <= 4; j++) g.children[j].position.x = island === j > 2 ? (j % 2 ? -gap : gap) : 0;
      });
    }
    // Limit fill cost during playback on slow GPUs, keep full resolution when paused.
    const scale = playing && slowFrames >= 5 ? 0.66 : 1;
    const w = Math.round(canvas.clientWidth * scale),
      h = Math.round(canvas.clientHeight * scale);
    const now = performance.now();
    if (playing && now - lastDraw > 45) slowFrames++;
    lastDraw = now;
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = Math.max(53, Math.min(98, 62 / camera.aspect));
      camera.updateProjectionMatrix();
    }
    renderer.render(world, camera);
  }
  return {
    draw,
    destroy() {
      world.traverse((o) => {
        if (o instanceof T.InstancedMesh) o.dispose();
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      map.dispose();
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}
