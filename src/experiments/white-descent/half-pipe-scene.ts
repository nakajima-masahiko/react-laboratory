import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { boarderModel } from "./boarder-model";
import { HalfPipe, LIP, LIP_ANGLE, LIP_N, LIP_X, PIPE_LENGTH, TILT, bend, section, sheet, type PipeInput } from "./half-pipe";
import { alpine as p } from "./palette";

// The half-pipe at night. The world is one group tilted with the hill, in the
// pipe's own frame: x across, y off the floor, -z down the pipe.
const BACK = 40,
  BEYOND = 90,
  DECK = 7,
  LAMPS = 26;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const noise = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
type Lamp = { side: number; d: number };
const lamps: Lamp[] = [];
for (let d = 6, i = 0; d < PIPE_LENGTH + BEYOND; d += LAMPS / 2, i++) lamps.push({ side: i % 2 ? 1 : -1, d });

// How much lamplight falls on a place that faces (nx, ny).
function lit(x: number, y: number, d: number, nx: number, ny: number) {
  let sum = 0;
  for (const l of lamps) {
    const dz = l.d - d;
    if (Math.abs(dz) > 45) continue;
    const dx = l.side * (LIP_X + 3) - x,
      dy = 13 - y,
      far = Math.hypot(dx, dy, dz);
    sum += (Math.max(0.12, (dx * nx + dy * ny) / far) * 90) / (60 + far * far);
  }
  return Math.min(1, sum);
}

export function mountPipe(
  host: HTMLElement,
  run: HalfPipe,
  input: PipeInput,
  onFrame: (dt: number) => void,
  fail: (message: string) => void,
) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.domElement.setAttribute("aria-label", "夜のハーフパイプを滑るスノーボーダー");
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color(p.night);
  scene.fog = new T.Fog(p.night, 70, 330);
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 900);
  const world = new T.Group();
  world.rotation.x = -TILT;
  scene.add(world);
  world.add(camera);
  const moon = new T.DirectionalLight(p.lamplight, 2.1);
  moon.position.set(6, 20, 9);
  world.add(moon, moon.target, new T.HemisphereLight(p.nightSnow, p.dusk, 1.7));
  const geometries: T.BufferGeometry[] = [],
    materials: T.Material[] = [],
    textures: T.Texture[] = [];
  const geo = <G extends T.BufferGeometry>(g: G) => (geometries.push(g), g);
  const mat = <M extends T.Material>(m: M) => (materials.push(m), m);
  const plain = (color: string) => mat(new T.MeshLambertMaterial({ color, flatShading: true }));

  // --- The snow, its light painted in. ---
  {
    const across: { x: number; y: number; nx: number; ny: number }[] = [];
    const outer = (side: number) => [
      { x: side * (LIP_X + 60), y: LIP_N + 9, nx: 0, ny: 1 },
      { x: side * (LIP_X + 24), y: LIP_N + 1.4, nx: 0, ny: 1 },
      { x: side * (LIP_X + DECK), y: LIP_N - 0.1, nx: 0, ny: 1 },
      { x: side * (LIP_X + 1), y: LIP_N, nx: 0, ny: 1 },
      { x: side * LIP_X, y: LIP_N, nx: 0, ny: 1 },
    ];
    across.push(...outer(-1));
    const steps = 44;
    for (let i = 0; i <= steps; i++) {
      const s = -LIP + (2 * LIP * i) / steps,
        a = bend(s),
        at = section(s);
      across.push({ x: at.x, y: at.n, nx: -Math.sin(a), ny: Math.cos(a) });
    }
    across.push(...outer(1).reverse());
    const position: number[] = [],
      color: number[] = [],
      uv: number[] = [],
      index: number[] = [];
    const dark = new T.Color(p.dusk),
      snow = new T.Color(p.nightSnow),
      warm = new T.Color(p.lamplight),
      c = new T.Color();
    const rows: number[] = [];
    for (let d = -BACK; d <= PIPE_LENGTH + BEYOND; d += 2.5) rows.push(d);
    let run = 0;
    const along = across.map((q, i) => (run += i ? Math.hypot(q.x - across[i - 1].x, q.y - across[i - 1].y) : 0));
    for (const d of rows)
      across.forEach((q, i) => {
        position.push(q.x, q.y, -d);
        uv.push(along[i] / 6, d / 6);
        const light = lit(q.x, q.y, d, q.nx, q.ny) * (0.94 + 0.12 * noise(i, d));
        c.copy(dark).lerp(snow, 0.25 + 0.75 * Math.min(1, light * 1.7)).lerp(warm, smooth((light - 0.3) / 0.6) * 0.85);
        // The walls turn away from the lamps: the steeper, the bluer.
        c.lerp(dark, 0.62 * (1 - q.ny));
        color.push(c.r, c.g, c.b);
      });
    const wide = across.length;
    for (let j = 0; j + 1 < rows.length; j++)
      for (let i = 0; i + 1 < wide; i++) {
        const a = j * wide + i;
        index.push(a, a + 1, a + wide, a + 1, a + wide + 1, a + wide);
      }
    const g = geo(new T.BufferGeometry());
    g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    // Fine grooves down the pipe and grains of snow.
    const size = 256,
      canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1500; i++) {
      const v = noise(i, 1);
      ctx.fillStyle = `rgba(40,70,130,${0.04 + v * 0.12})`;
      ctx.fillRect(noise(i, 2) * size, noise(i, 3) * size, 1 + v * 2, 2 + noise(i, 4) * 9);
    }
    const grain = new T.CanvasTexture(canvas);
    grain.colorSpace = T.SRGBColorSpace;
    grain.wrapS = grain.wrapT = T.RepeatWrapping;
    grain.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    textures.push(grain);
    world.add(new T.Mesh(g, mat(new T.MeshBasicMaterial({ vertexColors: true, map: grain, side: T.DoubleSide }))));
  }
  // --- Dyed lines across the pipe tell how fast it goes by. ---
  {
    const at: number[] = [],
      parts = 32,
      rise = 0.02;
    const spot = (i: number, d: number) => {
      const s = LIP * ((2 * i) / parts - 1),
        a = bend(s),
        q = section(s);
      return [q.x - Math.sin(a) * rise, q.n + Math.cos(a) * rise, -d];
    };
    for (let d = 0; d < PIPE_LENGTH + BEYOND; d += 12)
      for (let i = 0; i < parts; i++) {
        const [a, b, c, e] = [spot(i, d), spot(i + 1, d), spot(i, d + 0.22), spot(i + 1, d + 0.22)];
        at.push(...a, ...b, ...c, ...b, ...e, ...c);
      }
    const g = geo(new T.BufferGeometry());
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    world.add(new T.Mesh(g, mat(new T.MeshBasicMaterial({ color: p.dye, side: T.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false }))));
  }
  // --- The lips, in coral: where to jump. ---
  {
    const long = PIPE_LENGTH + BEYOND + BACK,
      rail = geo(new T.BoxGeometry(0.16, 0.1, long)),
      coral = mat(new T.MeshBasicMaterial({ color: p.coral }));
    for (const side of [-1, 1]) {
      const o = new T.Mesh(rail, coral);
      o.position.set(side * (LIP_X + 0.07), LIP_N + 0.02, -(long / 2 - BACK));
      world.add(o);
    }
  }
  // --- Lamps, firs, the arch at the end. ---
  {
    const posts: T.BufferGeometry[] = [],
      heads: T.BufferGeometry[] = [],
      box = (list: T.BufferGeometry[], x: number, y: number, z: number, a: number, b: number, c: number, turn = 0) => {
        const g = new T.BoxGeometry(a, b, c);
        g.rotateZ(turn);
        g.translate(x, y, z);
        list.push(g);
      };
    const glows: number[] = [];
    for (const { side, d } of lamps) {
      const x = side * (LIP_X + 4);
      box(posts, x, LIP_N + 4, -d, 0.16, 8, 0.16);
      box(heads, x - side * 0.35, LIP_N + 8, -d, 0.25, 0.8, 1.5, side * -0.5);
      glows.push(x - side * 0.6, LIP_N + 7.9, -d);
    }
    for (const side of [-1, 1]) box(posts, side * (LIP_X + 1.6), LIP_N + 4.5, -PIPE_LENGTH, 0.5, 10, 0.5);
    const merged = (list: T.BufferGeometry[], m: T.Material) => {
      world.add(new T.Mesh(geo(mergeGeometries(list)!), m));
      list.forEach((g) => g.dispose());
    };
    merged(posts, plain(p.dark));
    merged(heads, mat(new T.MeshBasicMaterial({ color: p.white })));
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!,
      halo = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    halo.addColorStop(0, "rgba(255,243,214,1)");
    halo.addColorStop(0.15, "rgba(255,243,214,.5)");
    halo.addColorStop(1, "rgba(255,243,214,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 64, 64);
    const glow = new T.CanvasTexture(canvas);
    textures.push(glow);
    const g = geo(new T.BufferGeometry());
    g.setAttribute("position", new T.Float32BufferAttribute(glows, 3));
    world.add(
      new T.Points(g, mat(new T.PointsMaterial({ map: glow, size: 7, transparent: true, depthWrite: false, blending: T.AdditiveBlending }))),
    );
    // The arch.
    const sign = document.createElement("canvas");
    sign.width = 1024;
    sign.height = 96;
    const s = sign.getContext("2d")!;
    s.fillStyle = p.coral;
    s.fillRect(0, 0, 1024, 96);
    s.fillStyle = p.white;
    s.font = "900 64px Arial, sans-serif";
    s.textAlign = "center";
    s.textBaseline = "middle";
    s.fillText("AURORA PIPE", 512, 52);
    const name = new T.CanvasTexture(sign);
    name.colorSpace = T.SRGBColorSpace;
    textures.push(name);
    const banner = new T.Mesh(geo(new T.PlaneGeometry(2 * LIP_X + 3.2, 2.2)), mat(new T.MeshBasicMaterial({ map: name })));
    banner.position.set(0, LIP_N + 8.4, -PIPE_LENGTH);
    world.add(banner);
    const cone = geo(new T.ConeGeometry(1, 1, 7)),
      firs = new T.InstancedMesh(cone, plain(p.pine), 520),
      at = new T.Matrix4();
    for (let i = 0; i < firs.count; i += 2) {
      const side = i % 4 ? 1 : -1,
        out = LIP_X + 13 + noise(i, 7) * 42,
        x = side * out,
        d = -BACK + noise(i, 8) * (PIPE_LENGTH + BEYOND + BACK),
        tall = 5 + noise(i, 9) * 6,
        base = LIP_N + (out > LIP_X + 24 ? 1.4 + ((out - LIP_X - 24) / 36) * 7.6 : 0.6);
      firs.setMatrixAt(i, at.makeScale(tall * 0.25, tall * 0.7, tall * 0.25).setPosition(x, base + tall * 0.4, -d));
      firs.setMatrixAt(i + 1, at.makeScale(tall * 0.18, tall * 0.55, tall * 0.18).setPosition(x, base + tall * 0.75, -d));
    }
    world.add(firs);
  }
  // --- The sky: a glow over far mountains, and stars. ---
  const heavens = new T.Group();
  scene.add(heavens);
  {
    const dome = geo(new T.SphereGeometry(700, 32, 18)),
      at = dome.getAttribute("position"),
      tint: number[] = [],
      top = new T.Color(p.night),
      low = new T.Color(p.dusk),
      c = new T.Color();
    for (let i = 0; i < at.count; i++) {
      c.copy(low).lerp(top, smooth((at.getY(i) / 700 + 0.12) / 0.55));
      tint.push(c.r, c.g, c.b);
    }
    dome.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    heavens.add(new T.Mesh(dome, mat(new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }))));
    const stars: number[] = [];
    for (let i = 0; i < 700; i++) {
      const turn = noise(i, 21) * Math.PI * 2,
        up = 0.04 + noise(i, 22) * 1.3;
      stars.push(650 * Math.cos(up) * Math.cos(turn), 650 * Math.sin(up), 650 * Math.cos(up) * Math.sin(turn));
    }
    const g = geo(new T.BufferGeometry());
    g.setAttribute("position", new T.Float32BufferAttribute(stars, 3));
    heavens.add(new T.Points(g, mat(new T.PointsMaterial({ color: p.white, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }))));
    const ridge: number[] = [];
    const peak = (i: number) => -70 + 60 * noise(i, 31) + (i % 5 === 0 ? 70 : 0) + 25 * Math.sin(i * 0.7);
    const n = 60;
    for (let i = 0; i < n; i++) {
      const spot = (k: number, y: number) => {
        const t = (k / n) * Math.PI * 2;
        return [600 * Math.sin(t), y, -600 * Math.cos(t)];
      };
      const a = spot(i, peak(i)),
        b = spot(i + 1, peak((i + 1) % n)),
        e = spot(i, -500),
        f = spot(i + 1, -500);
      ridge.push(...e, ...f, ...a, ...f, ...b, ...a);
    }
    const m = geo(new T.BufferGeometry());
    m.setAttribute("position", new T.Float32BufferAttribute(ridge, 3));
    heavens.add(new T.Mesh(m, mat(new T.MeshBasicMaterial({ color: "#182654", fog: false, side: T.DoubleSide }))));
  }
  // --- The rider: turns about the middle of the body. ---
  const model = boarderModel({
    jacket: plain(p.coral),
    dark: plain(p.dark),
    trousers: plain(p.pine),
    white: plain(p.white),
    board: plain(p.amber),
  });
  const MIDDLE = 0.75,
    SIZE = 1.2;
  const rider = new T.Group();
  rider.scale.setScalar(SIZE);
  model.root.position.y = -MIDDLE;
  rider.add(model.root);
  world.add(rider);
  const shade = new T.Mesh(
    geo(new T.CircleGeometry(0.75, 20)),
    mat(new T.MeshBasicMaterial({ color: p.night, transparent: true, opacity: 0.45, depthWrite: false })),
  );
  world.add(shade);
  // --- The track, and snow thrown up. ---
  const TRACK = 260,
    trackAt = new Float32Array(TRACK * 6 * 3),
    trackGeo = geo(new T.BufferGeometry());
  trackGeo.setAttribute("position", new T.BufferAttribute(trackAt, 3));
  const track = new T.Mesh(trackGeo, mat(new T.MeshBasicMaterial({ color: p.dusk, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false })));
  track.frustumCulled = false;
  world.add(track);
  let laid = 0;
  let edge: [T.Vector3, T.Vector3] | null = null;
  const SPRAY = 260,
    sprayAt = new Float32Array(SPRAY * 3).fill(-999),
    sprayGo = new Float32Array(SPRAY * 3),
    sprayLife = new Float32Array(SPRAY),
    sprayGeo = geo(new T.BufferGeometry());
  sprayGeo.setAttribute("position", new T.BufferAttribute(sprayAt, 3));
  const spray = new T.Points(sprayGeo, mat(new T.PointsMaterial({ color: p.white, size: 0.17, transparent: true, opacity: 0.85, depthWrite: false })));
  spray.frustumCulled = false;
  world.add(spray);
  let next = 0,
    owed = 0;
  const throwSnow = (count: number, at: T.Vector3, up: T.Vector3, force: number) => {
    for (let i = 0; i < count; i++, next = (next + 1) % SPRAY) {
      const k = next * 3,
        r = () => (Math.random() - 0.5) * force;
      sprayAt.set([at.x, at.y, at.z], k);
      sprayGo.set([up.x * force * 0.6 + r(), up.y * force * 0.6 + r(), up.z * force * 0.6 + r() - run.vd * 0.45], k);
      sprayLife[next] = 0.35 + Math.random() * 0.5;
    }
  };

  const f = new T.Vector3(),
    u = new T.Vector3(),
    side = new T.Vector3(),
    basis = new T.Matrix4(),
    turn = new T.Quaternion(),
    foot = new T.Vector3(),
    look = new T.Vector3(),
    aim = new T.Vector3(),
    AHEAD = new T.Vector3(0, 0, -1),
    X = new T.Vector3(1, 0, 0),
    Y = new T.Vector3(0, 1, 0),
    Z = new T.Vector3(0, 0, 1);
  const eye = new T.Vector3();
  const felt = { crouch: 0.5, grab: 0, spread: 0.3, cheer: 0, twist: 0 };
  let started = false,
    flights = 0,
    aspect = 1;
  // The board's nose and the rider's up, whatever the rider is doing.
  function place() {
    const inAir = run.mode === "air" && run.wall !== 0,
      share = inAir ? clamp(run.aloft / run.flight, 0, 1) : 0;
    const at = inAir ? run.wall * LIP_ANGLE : run.mode === "air" ? 0 : bend(run.s);
    let way = run.mode === "air" ? run.leaving : Math.atan2(run.vs, run.vd);
    if (inAir) {
      // Up the wall at first, round by the way down the pipe, and down it.
      const land = -run.wall * Math.atan2(Math.sqrt(Math.max(1, run.vn ** 2 + 2 * 9.36 * Math.max(0, run.n - LIP_N))), run.vd);
      way = mix(run.leaving, land, smooth(share * 1.05));
    }
    side.set(Math.cos(at), Math.sin(at), 0);
    f.copy(side).multiplyScalar(Math.sin(way)).addScaledVector(AHEAD, Math.cos(way));
    u.set(-Math.sin(at), Math.cos(at), 0);
    // High up the body comes upright, as far as the board allows.
    if (inAir) {
      const free = Math.sin(Math.PI * share) * 0.75;
      u.addScaledVector(Y, free).addScaledVector(f, -u.dot(f) - free * f.y).normalize();
    }
    side.crossVectors(f, u).normalize();
    basis.makeBasis(side, u, look.copy(f).negate());
    rider.quaternion.setFromRotationMatrix(basis);
    if (run.mode === "snow") rider.quaternion.multiply(turn.setFromAxisAngle(Z, -run.carve * 0.5));
    if (run.mode === "down") {
      const over = Math.min(1, (1.3 - run.downFor) / 0.25) * Math.min(1, run.downFor / 0.3);
      rider.quaternion.multiply(turn.setFromAxisAngle(Z, over * 1.35));
    }
    foot.set(run.x, run.n, -run.d);
    rider.position.copy(foot).addScaledVector(u, MIDDLE * SIZE);
    rider.quaternion.multiply(turn.setFromAxisAngle(Y, -run.spin.at * 2 * Math.PI));
    rider.quaternion.multiply(turn.setFromAxisAngle(X, -run.flip.at * 2 * Math.PI));
  }
  function act(dt: number) {
    const air = run.mode === "air",
      turning = Math.min(1, (Math.abs(run.spin.speed) + Math.abs(run.flip.speed)) / 1.2),
      left = run.flight - run.aloft,
      near = run.toLip;
    // Folded up on the way to the lip, stretched as it pops.
    const loaded = near !== null && near < 0.5 ? 1 - near : 0;
    const grab = air && run.wall && run.timing !== "none" && run.aloft > 0.18 && left > 0.32 ? 1 : 0;
    const to = {
      crouch: run.mode === "down" ? 0.7 : air ? (run.aloft < 0.16 ? 0.05 : left < 0.25 ? 0.25 : 0.72) : Math.max(0.34 + Math.abs(run.carve) * 0.25 + (input.tuck ? 0.3 : 0), loaded * 0.85, run.squash),
      grab: grab * (turning > 0.4 ? 0.85 : 1),
      spread: run.mode === "down" ? 1 : air ? 0.8 - turning * 0.6 : 0.25 + Math.abs(run.carve) * 0.35,
      cheer: run.phase === "finished" ? 1 : 0,
      twist: air ? clamp(run.spin.speed, -1, 1) : run.carve * 0.6,
    };
    const k = 1 - Math.exp(-dt / 0.07);
    for (const key of Object.keys(to) as (keyof typeof to)[]) felt[key] += (to[key] - felt[key]) * k;
    model.pose(felt);
  }
  function snowWork(dt: number) {
    if (run.phase === "ready" && laid) {
      laid = 0;
      trackAt.fill(0);
      trackGeo.getAttribute("position").needsUpdate = true;
      sprayLife.fill(0);
      sprayAt.fill(-999);
    }
    if (run.mode !== "air" && run.phase !== "ready") {
      const a = bend(run.s),
        half = 0.13 + Math.abs(run.carve) * 0.08,
        rise = 0.03;
      const spot = (o: number) =>
        new T.Vector3(run.x + Math.cos(a) * o - Math.sin(a) * rise, run.n + Math.sin(a) * o + Math.cos(a) * rise, -run.d);
      if (!edge || edge[0].distanceTo(foot) > 0.7) {
        const now: [T.Vector3, T.Vector3] = [spot(-half), spot(half)];
        if (edge && edge[0].distanceTo(now[0]) < 4) {
          const i = (laid++ % TRACK) * 18;
          [edge[0], edge[1], now[0], edge[1], now[1], now[0]].forEach((v, j) => trackAt.set([v.x, v.y, v.z], i + j * 3));
          trackGeo.getAttribute("position").needsUpdate = true;
        }
        edge = now;
      }
      u.set(-Math.sin(a), Math.cos(a), 0);
      owed += dt * (Math.abs(run.carve) * run.speed * 5 + (run.mode === "down" ? 90 : 0) + (input.brake ? run.speed * 5 : 0));
      const count = Math.min(12, Math.floor(owed));
      owed -= Math.floor(owed);
      throwSnow(count, foot, u, 3);
    } else edge = null;
    if (run.flights.length !== flights) {
      if (run.flights.length > flights) {
        const a = bend(run.s);
        u.set(-Math.sin(a), Math.cos(a), 0);
        throwSnow(Math.round(20 + 40 * run.squash), foot, u, 5);
      }
      flights = run.flights.length;
    }
    for (let i = 0; i < SPRAY; i++) {
      if (sprayLife[i] <= 0) continue;
      sprayLife[i] -= dt;
      const k = i * 3;
      if (sprayLife[i] <= 0) sprayAt[k + 1] = -999;
      else {
        sprayGo[k + 1] -= 9 * dt;
        for (let j = 0; j < 3; j++) sprayAt[k + j] += sprayGo[k + j] * dt;
      }
    }
    sprayGeo.getAttribute("position").needsUpdate = true;
    // The shadow waits on the wall under the rider.
    const s = run.mode === "air" ? sheet(run.x) : run.s,
      a = bend(s),
      at = section(s);
    shade.position.set(at.x - Math.sin(a) * 0.05, at.n + Math.cos(a) * 0.05, -run.d);
    shade.quaternion.setFromUnitVectors(Z, u.set(-Math.sin(a), Math.cos(a), 0));
    shade.scale.setScalar(1 / (1 + run.height * 0.12));
  }
  function film(dt: number) {
    const tall = aspect < 0.84;
    const back = (tall ? 9.5 : 8) + run.height * 0.45;
    const x = run.x * (tall ? 0.72 : 0.58),
      ground = section(sheet(x)).n;
    const y = Math.max(ground + 2, run.n * 0.72 + 2.7 + run.height * 0.12);
    const k = started ? 1 - Math.exp(-dt / 0.2) : 1,
      q = started ? 1 - Math.exp(-dt / 0.11) : 1;
    eye.x += (x - eye.x) * k;
    eye.y += (y - eye.y) * k;
    eye.z += (-run.d + back - eye.z) * (started ? 1 - Math.exp(-dt / 0.06) : 1);
    aim.x += (run.x * 0.94 - aim.x) * q;
    aim.y += (run.n + 0.7 - aim.y) * q;
    aim.z = -run.d - 4;
    camera.position.copy(eye);
    started = true;
    const wide = tall ? 74 : 60,
      fast = calm ? 0 : clamp((run.speed - 11) / 10, 0, 1) * 7;
    camera.fov += (wide + fast - camera.fov) * k;
    camera.updateProjectionMatrix();
    world.updateMatrixWorld();
    camera.lookAt(world.localToWorld(look.copy(aim)));
    heavens.position.copy(camera.getWorldPosition(look));
    moon.position.set(6, 20, 9 - run.d);
    moon.target.position.set(0, 0, -run.d);
  }
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    aspect = camera.aspect = w / h;
    renderer.setSize(w, h);
    started = false;
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  let previous = performance.now(),
    frame = 0;
  function draw(dt: number) {
    if (run.phase === "ready") started = false;
    place();
    act(dt);
    snowWork(run.phase === "paused" ? 0 : dt);
    film(dt);
    renderer.render(scene, camera);
  }
  const animate = (now: number) => {
    const dt = clamp((now - previous) / 1000, 0, 0.1);
    previous = now;
    onFrame(dt);
    draw(dt);
    frame = requestAnimationFrame(animate);
  };
  const lost = (e: Event) => {
    e.preventDefault();
    fail("3D表示が止まりました。ページを読み込み直してください。");
  };
  renderer.domElement.addEventListener("webglcontextlost", lost);
  frame = requestAnimationFrame(animate);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    renderer.domElement.removeEventListener("webglcontextlost", lost);
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    model.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
