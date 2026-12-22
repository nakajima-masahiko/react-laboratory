import * as T from "three";
import type { Sky } from "./sky";
import { weathers, type Weather } from "./weather";

// How each condition is drawn (#153 phase 4). Everything is baked into
// colours or runs as one extra draw call: no shadow maps, no extra lights.
export const weatherSky: Record<Exclude<Weather, "clear">, Sky> = {
  snowfall: "snowing",
  dusk: "dusk",
  night: "night",
};
// Where the fog starts and ends. The far end is also capped by the level.
export const fogRange: Record<Weather, [number, number]> = {
  clear: [100, weathers.clear.view],
  snowfall: [12, weathers.snowfall.view],
  dusk: [90, weathers.dusk.view],
  night: [60, weathers.night.view],
};

// Floodlights down both sides (night): one mast every 55 m, alternating,
// outside the boundary where no one can ski into it.
export const lamps = (half: number, length: number) =>
  Array.from({ length: Math.ceil((length + 40) / 55) }, (_, k) => ({
    x: (k % 2 ? -1 : 1) * (half + 4),
    z: 15 + k * 55,
  }));

type Tone = [number, number, number];
// Light on the snow at (x, z) as a colour multiplier, for vertex colours.
// lit: for materials under the scene lights; flat: for the unlit textures.
export function snowLight(weather: Weather, half: number, length: number) {
  const masts = weather === "night" ? lamps(half, length) : [];
  return (x: number, z: number): { lit: Tone; flat: Tone } => {
    if (weather === "dusk") return { lit: [1, 1, 1], flat: [0.86, 0.66, 0.62] };
    if (weather === "snowfall") return { lit: [1, 1, 1], flat: [0.86, 0.89, 0.92] };
    if (weather !== "night") return { lit: [1, 1, 1], flat: [1, 1, 1] };
    let pool = 0;
    const near = Math.round((z - 15) / 55);
    for (let k = Math.max(0, near - 2); k <= near + 2 && k < masts.length; k++) {
      const m = masts[k];
      // Thrown inward, so the pools of both sides meet on the run.
      const dx = (x - Math.sign(m.x) * half * 0.32) / (half * 0.62),
        dz = (z - m.z) / 24;
      pool += Math.exp(-(dx * dx + dz * dz) * 1.5);
    }
    pool = Math.min(1, pool);
    const tone = (base: number, r: number, g: number, b: number): Tone => [
      base + r * pool,
      base + g * pool,
      base + b * pool,
    ];
    return { lit: tone(1, 2.5, 2.2, 1.55), flat: tone(0.2, 0.62, 0.58, 0.5) };
  };
}

// Falling snow: points in a box that travels with the camera. Each flake
// keeps its place in the world and wraps at the box, so moving through it
// reads as speed. One draw call, moved entirely on the GPU.
const FLAKES = 1100;
export function snowfall(seed: number) {
  let s = (seed ^ 0x51ed270b) >>> 0;
  const random = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(Array.from({ length: FLAKES * 3 }, random), 3),
  );
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      eye: { value: new T.Vector3() },
      drift: { value: new T.Vector2() },
      size: { value: 40 },
    },
    vertexShader: `
      uniform vec3 eye;
      uniform vec2 drift;
      uniform float size;
      varying float near;
      void main() {
        vec3 box = vec3(38.0, 24.0, 46.0);
        vec3 p = position * box;
        p.x += drift.x + sin(drift.y * 0.4 + position.z * 40.0) * 0.5;
        p.y -= drift.y * (0.75 + position.x * 0.5);
        p = eye + mod(p - eye + box * 0.5, box) - box * 0.5;
        vec4 view = viewMatrix * vec4(p, 1.0);
        near = smoothstep(1.0, 4.0, -view.z) * (1.0 - smoothstep(26.0, 40.0, -view.z));
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(size / max(0.1, -view.z), 1.5, size * 0.16);
      }`,
    fragmentShader: `
      varying float near;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(1.0, 1.0, 1.0, near * 0.9 * (1.0 - smoothstep(0.28, 0.5, d)));
      }`,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 1100;
  const ahead = new T.Vector3();
  return {
    points,
    // height: the drawing buffer's, so flakes keep their size on any screen.
    update(camera: T.Camera, dt: number, height: number, share: number, calm: boolean) {
      // Low motion: fewer flakes, drifting slowly straight down.
      geometry.setDrawRange(0, Math.floor(FLAKES * share * (calm ? 0.35 : 1)));
      const { eye, drift, size } = material.uniforms;
      drift.value.x += dt * (calm ? 0 : 1.7);
      drift.value.y += dt * (calm ? 0.7 : 2.4);
      camera.getWorldDirection(ahead);
      eye.value.copy(camera.position).addScaledVector(ahead, 17);
      size.value = height * 0.075;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// The sea of clouds beside a ridge (#153 HEAVEN'S EDGE): round billows, white
// on top and blue underneath whatever the light. One instanced draw call.
const cloudTint: Record<Weather, string> = {
  clear: "#ffffff",
  snowfall: "#dfe6ec",
  dusk: "#f7c3a6",
  night: "#4b5c82",
};
export function cloudBank(
  length: number,
  edge: number,
  weather: Weather,
  ground: (x: number, z: number) => number,
) {
  const g = new T.SphereGeometry(1, 12, 8);
  const at = g.getAttribute("position");
  const low = new T.Color("#9dbbd9"),
    top = new T.Color("#ffffff"),
    c = new T.Color(),
    tint: number[] = [];
  for (let i = 0; i < at.count; i++) {
    c.copy(low).lerp(top, T.MathUtils.smoothstep(at.getY(i), -0.1, 0.85));
    tint.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  const material = new T.MeshBasicMaterial({ vertexColors: true, color: cloudTint[weather] });
  const BANKS = 90;
  const puffs = [
    [0, 0, 1],
    [7, 0.95, 0.74],
    [5, -0.9, 0.66],
  ];
  const mesh = new T.InstancedMesh(g, material, BANKS * puffs.length);
  const wave = (n: number) => 0.5 + 0.5 * Math.sin(n * 12.9898 + 4.1);
  const m = new T.Matrix4();
  for (let i = 0; i < BANKS; i++) {
    const far = wave(i) ** 2,
      side = i % 2 ? -1 : 1,
      x = side * (edge + 36 + far * 200),
      z = i * ((length + 420) / BANKS) - 60,
      w = 15 + 10 * wave(i + 0.37) + far * 16,
      y = ground(x, z) + 7 + far * 4;
    puffs.forEach(([dx, dz, size], k) => {
      m.makeScale(w * size, w * size * 0.72, w * size * 1.1);
      m.setPosition(x + dx * side, y, z + dz * w);
      mesh.setMatrixAt(i * puffs.length + k, m);
    });
  }
  mesh.frustumCulled = false;
  mesh.userData.keep = true;
  return mesh;
}
