/**
 * 見物人。1 人を約 150 三角形の形にし、区切りごとに 1 回で描く。
 * 体の揺れ、上げた腕、馬を追う顔の向きは、頂点の計算だけで動かすので、人数が増えても毎コマの手間は変わらない。
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU } from '../motion/vec';
import { LENGTH, TOWN, halfWidth } from '../race/course';
import { random } from './desert';
import { WALK, WALK_TALL, shops } from './town';

/** 色を塗り分ける部分。値は頂点に持たせ、色は人ごとに渡す */
const SKIN = 0;
const TOP = 1;
const BOTTOM = 2;
const HAT = 3;
/** 動く部分。腕は肩を軸に上がる */
const BODY = 0;
const RIGHT = 1;
const LEFT = -1;
const SHOULDER = 1.36;

type Kind = 'man' | 'woman';
/** 立った人。足もとが原点、+z を向く。背は 1.72m */
function figure(kind: Kind): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, part: number, limb: number, x: number, y: number, z: number) => {
    g.translate(x, y, z);
    const n = g.getAttribute('position').count;
    g.setAttribute('part', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [part, limb]).flat(), 2));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  const tube = (top: number, bottom: number, tall: number, sides: number, flat = 1) => new THREE.CylinderGeometry(top, bottom, tall, sides, 1, true).scale(1, 1, flat);
  if (kind === 'man') {
    for (const s of [-1, 1]) put(tube(0.09, 0.075, 0.86, 4), BOTTOM, BODY, s * 0.095, 0.43, 0);
    put(tube(0.205, 0.17, 0.62, 6, 0.62), TOP, BODY, 0, 1.12, 0);
  } else {
    put(tube(0.13, 0.33, 0.98, 7), BOTTOM, BODY, 0, 0.49, 0);
    put(tube(0.18, 0.125, 0.48, 6, 0.66), TOP, BODY, 0, 1.18, 0);
  }
  // 肩の丸み
  put(new THREE.SphereGeometry(0.2, 6, 2, 0, TAU, 0, Math.PI / 2).scale(kind === 'man' ? 1.05 : 0.92, 0.42, 0.62), TOP, BODY, 0, 1.41, 0);
  put(tube(0.05, 0.055, 0.12, 4), SKIN, BODY, 0, 1.5, 0);
  put(new THREE.SphereGeometry(0.1, 6, 4).scale(0.86, 1.12, 1), SKIN, BODY, 0, 1.615, 0.01);
  const wide = kind === 'man' ? 0.2 : 0.17;
  put(new THREE.ConeGeometry(wide, 0.035, 8), HAT, BODY, 0, 1.68, 0);
  put(new THREE.CylinderGeometry(0.075, 0.1, 0.12, 6), HAT, BODY, 0, 1.75, 0);
  for (const s of [RIGHT, LEFT]) {
    const x = s * (kind === 'man' ? 0.235 : 0.205);
    put(tube(0.052, 0.04, 0.52, 4), TOP, s, x, SHOULDER - 0.24, 0);
    put(new THREE.TetrahedronGeometry(0.07), SKIN, s, x, SHOULDER - 0.54, 0);
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

const HEAD = /* glsl */`
attribute vec2 part; attribute vec3 dyeTop; attribute vec3 dyeBottom; attribute vec3 dyeHat; attribute vec3 dyeSkin; attribute vec2 mood;
uniform float now; uniform vec2 pack; uniform float joy;
varying vec3 vDye; vec3 crowdAt;`;
/** mood は [揺れのずれ, 熱の入り方]。pack は馬群の横と前後の位置 */
const MOVE = /* glsl */`
{
  vec3 home = instanceMatrix[3].xyz;
  float dz = -pack.y - home.z;
  float near = exp(-dz * dz / 900.) * mood.y;
  float heat = clamp(near + joy * mood.y, 0., 1.);
  // 近い馬を顔で追い、遠いときは来る方を眺める
  float face = atan(pack.x - home.x, clamp(dz, -9., 9.)) + .25 * sin(now * .5 + mood.x * 3.) * (1. - heat);
  crowdAt = position;
  if (part.y != 0.) {
    float wave = sin(now * (7. + 2. * fract(mood.x)) + mood.x * 5. + part.y);
    // 沸いてくると、人ごとに違う頃合いで、一気に腕を上げる
    float when = .3 + .75 * fract(mood.x * 3.7 + part.y * .31);
    float up = smoothstep(when, when + .12, heat) * (2.35 + .4 * wave) + .14;
    float c = cos(up); float s = sin(up) * part.y;
    mat3 lift = mat3(c, s, 0., -s, c, 0., 0., 0., 1.);
    vec3 pivot = vec3(part.y * .2, ${SHOULDER.toFixed(2)}, 0.);
    crowdAt = lift * (crowdAt - pivot) + pivot;
    objectNormal = lift * objectNormal;
  }
  float hop = heat * heat * abs(sin(now * (4.6 + fract(mood.x * 1.7)) + mood.x * 4.)) * .13;
  float lean = .05 * sin(now * 1.1 + mood.x * 6.) + .1 * heat;
  crowdAt.z += lean * crowdAt.y * .35;
  crowdAt.y += hop;
  float c = cos(face); float s = sin(face);
  mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  crowdAt = turn * crowdAt;
  objectNormal = turn * objectNormal;
  vDye = part.x < .5 ? dyeSkin : part.x < 1.5 ? dyeTop : part.x < 2.5 ? dyeBottom : dyeHat;
}`;

interface Folk { x: number; y: number; s: number; tall: number; shade: number }

/** 町の歩道と二階、スタート地点に、だれがどこに立つか。x は道の中央から右、s はコースに沿った距離 */
function places(): Folk[] {
  const r = random(41);
  const all: Folk[] = [];
  const size = () => (r() < 0.14 ? 0.62 + 0.16 * r() : 0.92 + 0.14 * r());
  for (const { side, from, shop } of shops()) {
    // ゴールに近いほど混み合う
    const mid = from + shop.long / 2;
    const thick = mid < LENGTH + 40 ? 0.42 + 0.7 * Math.max(0, 1 - Math.abs(mid - LENGTH) / 110) : 0.22;
    for (let i = 0; i < shop.long * thick; i++) all.push({ x: side * (WALK + 0.42 + 1.25 * r() ** 1.6), y: WALK_TALL, s: from + 0.4 + r() * (shop.long - 1), tall: size(), shade: 0.82 });
    if (shop.storeys === 2) for (let i = 0; i < 4; i++) all.push({ x: side * (WALK + 0.5 + 0.3 * r()), y: 3.46, s: from + shop.long * (0.14 + 0.72 * r()), tall: 1, shade: 1 });
  }
  // ゴールのわきの空き地と、スタート地点
  for (let i = 0; i < 26; i++) all.push({ x: 6.7 + 2.6 * r(), y: 0, s: LENGTH - 1 + r() * 7, tall: size(), shade: 0.9 });
  for (let i = 0; i < 12; i++) all.push({ x: -(6.8 + 3.4 * r()), y: 0, s: LENGTH - 2.4 + r() * 2.6, tall: size(), shade: 1 });
  for (let i = 0; i < 30; i++) all.push({ x: (i % 2 ? 1 : -1) * (halfWidth(0) + 1.3 + 2.2 * r()), y: 0, s: -7 + r() * 17, tall: size(), shade: 1 });
  return all;
}

const CLOTHES = ['#7a3f2a', '#5b6b7c', '#8a7a5a', '#a5483a', '#4a5a48', '#d8cbb0', '#6a4a5c', '#3c3a40', '#b98a4a', '#4f7280'];
const GOWNS = ['#7c3a44', '#4d6a72', '#b08a58', '#6b5a7c', '#8f5a3c', '#5a6f52', '#c9b48c'];
const PANTS = ['#4a3f38', '#5e5346', '#3a3d46', '#6f5c42', '#2f2a28'];
const FELT = ['#3a302a', '#8a6a44', '#b9996c', '#5b4636', '#d9c8a4', '#26211f'];
const SKINS = ['#e0b394', '#c99a78', '#a8724e', '#7d5138', '#5d3d2b', '#d4a07c'];

export interface Crowd {
  /** 毎コマ。pack は馬群の [横, 前後]、won は 1 着のゴールからの秒 */
  update: (now: number, pack: readonly [number, number], won: number) => void;
}

/** put は、見える範囲だけを描くための登録。区切りは span（m） */
export function createCrowd(put: (from: number, to: number, item: THREE.Object3D) => void, span = 50): Crowd {
  const uniforms = { now: { value: 0 }, pack: { value: new THREE.Vector2() }, joy: { value: 0 } };
  const cloth = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${MOVE}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = crowdAt;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDye;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vDye;');
  };
  const r = random(97);
  const pick = (list: string[], shade: number) => new THREE.Color(list[Math.floor(r() * list.length)]).multiplyScalar(shade * (0.85 + 0.3 * r()));
  const groups = new Map<string, { kind: Kind; from: number; folk: Folk[] }>();
  for (const f of places()) {
    const [kind, from]: [Kind, number] = [r() < 0.58 ? 'man' : 'woman', Math.floor(f.s / span) * span];
    const key = `${kind}${from}`;
    const g = groups.get(key) ?? { kind, from, folk: [] };
    g.folk.push(f);
    groups.set(key, g);
  }
  const shapes = { man: figure('man'), woman: figure('woman') };
  const M = new THREE.Matrix4();
  groups.forEach(({ kind, from, folk }) => {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'part']) g.setAttribute(name, shapes[kind].getAttribute(name).clone());
    const dyes: Record<string, number[]> = { dyeTop: [], dyeBottom: [], dyeHat: [], dyeSkin: [] };
    const mood: number[] = [];
    const mesh = new THREE.InstancedMesh(g, cloth, folk.length);
    folk.forEach((f, i) => {
      const top = pick(kind === 'man' ? CLOTHES : GOWNS, f.shade);
      const same = kind === 'woman' && r() < 0.6;
      dyes.dyeTop.push(...top.toArray());
      dyes.dyeBottom.push(...(same ? top.clone().multiplyScalar(0.85) : pick(kind === 'man' ? PANTS : GOWNS, f.shade)).toArray());
      dyes.dyeHat.push(...pick(FELT, f.shade).toArray());
      dyes.dyeSkin.push(...pick(SKINS, f.shade).toArray());
      mood.push(r() * 10, 0.45 + 0.55 * r());
      mesh.setMatrixAt(i, M.makeScale(f.tall * (0.94 + 0.12 * r()), f.tall, f.tall).setPosition(f.x, f.y, -f.s));
    });
    for (const [name, list] of Object.entries(dyes)) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list), 3));
    g.setAttribute('mood', new THREE.InstancedBufferAttribute(new Float32Array(mood), 2));
    mesh.computeBoundingSphere();
    put(from, from + span, mesh);
  });
  const hats = flying(put);

  return {
    update: (now, [aside, along], won) => {
      uniforms.now.value = now % 1000;
      uniforms.pack.value.set(aside, along);
      // 1 着が決まると、町じゅうが沸く
      uniforms.joy.value = won < 0 || along < TOWN ? 0 : 0.95 * Math.min(1, won * 3) * (won < 9 ? 1 : Math.max(0.25, 1 - (won - 9) / 6));
      hats(won);
    },
  };
}

/** 1 着が決まると、ゴールのまわりで帽子が宙に舞う */
function flying(put: (from: number, to: number, item: THREE.Object3D) => void): (won: number) => void {
  const g = mergeGeometries([new THREE.CylinderGeometry(0.2, 0.2, 0.02, 9), new THREE.CylinderGeometry(0.075, 0.1, 0.12, 7).translate(0, 0.07, 0)]);
  const r = random(23);
  const all = Array.from({ length: 26 }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * (6.5 + 1.2 * r()), z: -(LENGTH - 22 + 38 * r()), wait: 0.1 + r() * 1.3, up: 5 + 2.6 * r(), drift: (r() - 0.6) * 1.2, spin: 3 + 6 * r(),
  }));
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), all.length);
  all.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(FELT[Math.floor(r() * FELT.length)])));
  mesh.frustumCulled = false;
  const box = new THREE.Group();
  box.add(mesh);
  put(LENGTH - 25, LENGTH + 20, box);
  const [M, Q, P, S, axis] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Vector3(0.6, 0.5, 0.6).normalize()];
  return (won) => {
    mesh.visible = won >= 0 && won < 4;
    if (!mesh.visible) return;
    all.forEach((h, i) => {
      const t = won - h.wait;
      const y = 1.9 + h.up * t - 4.9 * t * t;
      const on = t > 0 && y > 1.4;
      M.compose(P.set(h.x - Math.sign(h.x) * h.drift * Math.max(0, t), on ? y : -5, h.z), Q.setFromAxisAngle(axis, h.spin * t), S);
      mesh.setMatrixAt(i, M);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
