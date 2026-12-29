import * as T from "three";
import { alpine as p } from "./palette";

// The snow crystals to pick up: six-armed stars of clear ice, cut in facets
// that catch the light as they turn, each with a soft glow and a twinkle that
// make them stand out on white snow. Several shapes, as in nature; the last
// one of a string is larger, richer and golden.

type Bar = { at: [number, number]; angle: number; long: number; wide: number; thick: number };
// One arm: how long, and its side branches: how far out, how long.
type Growth = { arm: number; width: number; twigs: [number, number][]; heart: number; plate?: number };
const growths: Growth[] = [
  // A fern, a star with plates at its tips, and a broad one.
  { arm: 1, width: 0.12, twigs: [[0.42, 0.34], [0.68, 0.24]], heart: 0.26 },
  { arm: 0.94, width: 0.115, twigs: [[0.44, 0.26]], heart: 0.3, plate: 0.22 },
  { arm: 1, width: 0.13, twigs: [[0.5, 0.42]], heart: 0.34 },
];
const crown: Growth = { arm: 0.96, width: 0.125, twigs: [[0.38, 0.28], [0.62, 0.32]], heart: 0.34, plate: 0.17 };

function grow(g: Growth) {
  const v: number[] = [];
  const face = (...pts: number[][]) => {
    for (const q of pts) v.push(...q);
  };
  // A splinter with a ridge along either side: pointed at both ends.
  const bar = ({ at: [x, y], angle, long, wide, thick }: Bar) => {
    const ux = Math.sin(angle), uy = Math.cos(angle);
    const put = (along: number, across: number, z: number) => [x + ux * along + uy * across, y + uy * along - ux * across, z];
    const a = put(-wide, 0, 0), b = put(long, 0, 0), m = long * 0.3;
    const l = put(m, -wide, 0), r = put(m, wide, 0);
    for (const s of [1, -1]) {
      const top = put(m, 0, thick * s);
      const flip = (q: number[][]) => (s > 0 ? q : [q[0], q[2], q[1]]);
      face(...flip([a, top, l]), ...flip([l, top, b]), ...flip([a, r, top]), ...flip([r, b, top]));
    }
  };
  // A six-sided gem, flat in the middle.
  const gem = (x: number, y: number, size: number, thick: number) => {
    const rim = (i: number, k: number, z: number) => [x + Math.sin((i * Math.PI) / 3) * size * k, y + Math.cos((i * Math.PI) / 3) * size * k, z];
    for (const s of [1, -1])
      for (let i = 0; i < 6; i++) {
        const o = rim(i, 1, 0), o2 = rim(i + 1, 1, 0), n = rim(i, 0.55, thick * s), n2 = rim(i + 1, 0.55, thick * s), mid = [x, y, thick * s];
        if (s > 0) face(o, n, n2, o, n2, o2, mid, n2, n);
        else face(o, n2, n, o, o2, n2, mid, n, n2);
      }
  };
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3, ux = Math.sin(angle), uy = Math.cos(angle);
    bar({ at: [ux * 0.08, uy * 0.08], angle, long: g.arm - 0.08, wide: g.width, thick: g.width * 1.1 });
    for (const [out, long] of g.twigs)
      for (const side of [-1, 1])
        bar({ at: [ux * out, uy * out], angle: angle + (side * Math.PI) / 3, long, wide: g.width * 0.62, thick: g.width * 0.75 });
    if (g.plate) gem(ux * (g.arm - g.plate * 0.6), uy * (g.arm - g.plate * 0.6), g.plate, g.width * 0.9);
  }
  gem(0, 0, g.heart, g.width * 1.5);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const iceVertex = /* glsl */ `
  attribute vec2 tone;
  varying vec3 vNormal2, vEye;
  varying vec2 vTone;
  varying float vOut;
  void main() {
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vNormal2 = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vEye = cameraPosition - world.xyz;
    vTone = tone;
    vOut = length(position.xy);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const iceFragment = /* glsl */ `
  uniform vec3 deep, body, pale, warm, honey, blush;
  uniform float night;
  varying vec3 vNormal2, vEye;
  varying vec2 vTone;
  varying float vOut;
  void main() {
    vec3 n = normalize(vNormal2), eye = normalize(vEye);
    if (dot(n, eye) < 0.0) n = -n;
    vec3 back = reflect(-eye, n);
    // Ice mirrors the bright sky above and the blue shade below.
    float up = smoothstep(-0.55, 0.75, back.y + 0.55 * back.x);
    vec3 ice = mix(deep, body, smoothstep(0.0, 0.5, up));
    ice = mix(ice, pale, smoothstep(0.45, 1.0, up));
    vec3 sun = mix(warm * 0.62, warm, smoothstep(0.0, 0.5, up));
    sun = mix(sun, honey, smoothstep(0.5, 1.0, up));
    vec3 c = mix(ice, sun, vTone.x);
    // A breath of colour, as through a prism.
    float prism = 0.5 + 0.5 * sin(9.0 * dot(n, eye) + 5.0 * back.x + vTone.y);
    c = mix(c, blush, 0.3 * prism * up * (1.0 - vTone.x));
    // The heart is lit from within.
    c = mix(c, vec3(1.0), 0.5 * (1.0 - smoothstep(0.0, 0.42, vOut)));
    float glint = pow(max(0.0, dot(back, normalize(vec3(0.35, 0.62, -0.7)))), 14.0);
    c += vec3(1.0) * glint * 1.1 + c * night * 0.35;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;
const glowVertex = /* glsl */ `
  attribute vec2 tone;
  varying vec2 vAt, vTone;
  void main() {
    vAt = position.xy;
    vTone = tone;
    // Always square to the eye.
    vec4 mid = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float size = length(instanceMatrix[0].xyz);
    mid.xy += position.xy * size;
    mid.z -= 0.25;
    gl_Position = projectionMatrix * mid;
  }`;
const glowFragment = /* glsl */ `
  uniform vec3 body, warm, white;
  uniform float time, night;
  varying vec2 vAt, vTone;
  void main() {
    float r = length(vAt);
    float halo = pow(max(0.0, 1.0 - r), 2.0) * mix(0.62, 0.8, night);
    gl_FragColor = vec4(mix(body, warm, vTone.x), halo);
    #include <colorspace_fragment>
  }`;
const starFragment = /* glsl */ `
  uniform vec3 white;
  uniform float time;
  varying vec2 vAt, vTone;
  void main() {
    // Now here, now there: a star with four rays on one of the arms.
    float beat = time * 1.3 + vTone.y * 3.7, turn = floor(beat), on = fract(beat);
    float a = turn * 2.4 + vTone.y;
    vec2 q = vAt - 0.36 * vec2(cos(a), sin(a));
    float flash = max(0.0, sin(min(1.0, on * 2.2) * 3.14159));
    float ray = max(0.0, 1.0 - 26.0 * abs(q.x)) * max(0.0, 1.0 - 3.6 * abs(q.y)) + max(0.0, 1.0 - 26.0 * abs(q.y)) * max(0.0, 1.0 - 3.6 * abs(q.x));
    float light = min(1.0, ray * 1.6 + pow(max(0.0, 1.0 - 9.0 * length(q)), 2.0)) * flash;
    gl_FragColor = vec4(white, light);
    #include <colorspace_fragment>
  }`;

/** How many shapes there are, the golden one not counted. */
export const SHAPES = growths.length;

/** The crystals in view: place them anew every frame between begin and end. */
export function crystalModel(scene: T.Scene, most: number, night: boolean) {
  const colour = (c: string) => ({ value: new T.Color(c) });
  const uniforms = {
    deep: { value: new T.Color(p.zenith).lerp(new T.Color(p.cerulean), 0.45) },
    body: colour(p.cerulean),
    pale: colour(p.haze),
    warm: colour(p.amber),
    honey: colour(p.sunlight),
    blush: colour(p.blossom),
    white: colour(p.white),
    night: { value: night ? 1 : 0 },
    time: { value: 0 },
  };
  const ice = new T.ShaderMaterial({ uniforms, vertexShader: iceVertex, fragmentShader: iceFragment, side: T.DoubleSide });
  const glow = new T.ShaderMaterial({ uniforms, vertexShader: glowVertex, fragmentShader: glowFragment, transparent: true, depthWrite: false });
  const star = new T.ShaderMaterial({ uniforms, vertexShader: glowVertex.replace("mid.z -= 0.25", "mid.z += 0.3"), fragmentShader: starFragment, transparent: true, depthWrite: false });
  const make = (geometry: T.BufferGeometry, material: T.Material) => {
    const mesh = new T.InstancedMesh(geometry, material, most);
    const tone = new T.InstancedBufferAttribute(new Float32Array(most * 2), 2);
    geometry.setAttribute("tone", tone);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, tone };
  };
  const shapes = [...growths, crown].map((g) => make(grow(g), ice));
  const halo = make(new T.PlaneGeometry(2, 2), glow),
    twinkle = make(new T.PlaneGeometry(2, 2), star);
  const all = [...shapes, halo, twinkle];
  const flat = new T.Matrix4();
  const put = ({ mesh, tone }: (typeof all)[number], m: T.Matrix4, gold: number, phase: number) => {
    if (mesh.count >= most) return;
    mesh.setMatrixAt(mesh.count, m);
    tone.setXY(mesh.count++, gold, phase);
  };
  return {
    begin(time: number) {
      uniforms.time.value = time;
      for (const { mesh } of all) mesh.count = 0;
    },
    /** One crystal; `shape` counts up from string to string. */
    add(at: T.Object3D, gold: boolean, shape: number, phase: number, shine = 1) {
      put(shapes[gold ? SHAPES : shape % SHAPES], at.matrix, gold ? 1 : 0, phase);
      if (shine <= 0) return;
      const size = at.scale.x;
      flat.makeScale(size * 1.75 * shine, 1, 1).setPosition(at.position);
      put(halo, flat, gold ? 1 : 0, phase);
      flat.makeScale(size * 1.5, 1, 1).setPosition(at.position);
      put(twinkle, flat, gold ? 1 : 0, phase);
    },
    end() {
      for (const { mesh, tone } of all) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        tone.needsUpdate = true;
      }
    },
    dispose() {
      for (const { mesh } of all) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      for (const m of [ice, glow, star]) m.dispose();
    },
  };
}

/** A thin six-sided flake, for what flies when one is picked up. */
export function flakeGeometry(size: number) {
  return new T.CylinderGeometry(size, size, size * 0.22, 6);
}
