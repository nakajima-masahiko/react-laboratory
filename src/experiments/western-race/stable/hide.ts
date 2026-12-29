/** 毛並み。ブラシの当たった所だけ、ほこりが落ちてつやが出る。指が触れた所もここで調べる */
import * as THREE from 'three';
import { clamp, smooth } from '../motion/vec';
import type { Vec3 } from '../motion/vec';
import { mottle, widened } from '../render/horse-model';
import type { HorseModel } from '../render/horse-model';
import type { Shape } from './condition';

/** 指の当たった所 */
export interface Hit {
  /** 画面の中の位置と、面の向き */
  at: THREE.Vector3; face: THREE.Vector3;
  /** 形を作る姿勢での位置 */
  bind: Vec3;
}

const NOISE = /* glsl */ `
varying float vGroom;
varying vec3 vBind;
uniform float uFlesh;
uniform float uDull;
float hideHash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float hideNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hideHash(i), hideHash(i + vec3(1, 0, 0)), f.x), mix(hideHash(i + vec3(0, 1, 0)), hideHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hideHash(i + vec3(0, 0, 1)), hideHash(i + vec3(1, 0, 1)), f.x), mix(hideHash(i + vec3(0, 1, 1)), hideHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

export class Hide {
  private readonly horse: HorseModel;
  private readonly groom: THREE.BufferAttribute;
  /** 頂点ごとの、体に占める重み。蹄と、ブラシの届きにくい所は数えない */
  private readonly weight: Float32Array;
  private readonly breath = { value: 0 };
  /** 体つき（やせ -1 から太り 1）と、体調による毛のくすみ 0..1 */
  private readonly flesh = { value: 0 };
  private readonly dull = { value: 0 };
  private readonly feeler: THREE.BufferGeometry;
  private readonly raw: Float32Array;
  private readonly bind: Float32Array;
  private readonly posed: Float32Array;
  private stale = true;

  constructor(horse: HorseModel) {
    this.horse = horse;
    const { geometry } = horse.body;
    const p = geometry.getAttribute('position');
    this.groom = new THREE.BufferAttribute(new Float32Array(p.count), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('groom', this.groom);
    this.weight = Float32Array.from({ length: p.count }, (_, i) => smooth(0.45, 0.8, p.getY(i)) * smooth(-1.2, -1.0, p.getZ(i)));
    this.feeler = horse.feeler(0.03);
    this.raw = Float32Array.from(this.feeler.getAttribute('position').array);
    this.bind = this.raw.slice();
    this.posed = this.raw.slice();
    this.paint(horse.body.material as THREE.MeshStandardMaterial);
  }

  private paint(m: THREE.MeshStandardMaterial): void {
    m.envMapIntensity = 0.55;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uBreath: this.breath, uFlesh: this.flesh, uDull: this.dull });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float groom;\nvarying float vGroom;\nvarying vec3 vBind;\nuniform float uBreath;\nuniform float uFlesh;')
        // 息をすると、あばらが横へふくらむ
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vGroom = groom; vBind = position;
          transformed.x += sign(position.x) * abs(normal.x) * uBreath * smoothstep(.62, .2, abs(position.z - .12)) * smoothstep(.72, .95, position.y);
          // 太ると腹が下がって丸くなり、やせると後ろ脚の前が巻き上がる
          float trunk = smoothstep(-.42, -.2, position.z) * smoothstep(.68, .38, position.z);
          float under = smoothstep(1.16, .84, position.y) * smoothstep(.7, .78, position.y) * smoothstep(.34, .24, abs(position.x));
          float rear = mix(1., 1. + 1.1 * smoothstep(.0, .42, position.z), step(uFlesh, 0.));
          transformed.y -= uFlesh * (uFlesh > 0. ? .165 : .055) * trunk * under * rear;
          transformed.x += position.x * uFlesh * (uFlesh > 0. ? .32 : .1) * trunk * smoothstep(1.42, 1.1, position.y) * smoothstep(.72, .84, position.y);`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          // 毛は体に沿って後ろへ、脚では下へ流れる
          float low = smoothstep(.86, .7, vBind.y);
          vec3 lie = mix(vec3(vBind.x * 210., (vBind.y + vBind.z * .3) * 210., (vBind.z - vBind.y * .3) * 17.), vec3(vBind.x * 210., vBind.y * 17., vBind.z * 210.), low);
          float hair = hideNoise(lie);
          float dust = (1. - vGroom) * (.35 + .65 * hideNoise(vBind * 11.)) * (.75 + .5 * hideNoise(lie * .6 + 9.));
          // あばら。やせるほど、胴の横に影の筋が浮く
          float ribs = smoothstep(.12, .85, -uFlesh) * smoothstep(-.2, -.06, vBind.z) * smoothstep(.4, .24, vBind.z) * smoothstep(.9, 1., vBind.y) * smoothstep(1.34, 1.2, vBind.y);
          float bow = (vBind.z + .2 * (vBind.y - 1.1)) * 88.;
          diffuseColor.rgb *= 1. - ribs * (.12 + .16 * hideNoise(vBind * 9.)) * smoothstep(-.1, .9, sin(bow));
          float gray = dot(diffuseColor.rgb, vec3(.3, .59, .11));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(gray) * .92 + .02, .34 * uDull);
          diffuseColor.rgb = mix(vec3(gray), diffuseColor.rgb, .88 + .14 * vGroom) * (.86 + .26 * hair);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(.5, .39, .28), .38), dust * smoothstep(.0, .5, vBind.y));`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(mix(.95, .34, vGroom) + .3 * uDull + .2 * (hair - .5), .2, 1.);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = normalize(normal + .13 * (vec3(hair, hideNoise(lie + 31.), .5) - .5) + ribs * .24 * cos(bow) * (viewMatrix * vec4(0., 0., 1., 0.)).xyz);`);
    };
    m.needsUpdate = true;
  }

  /** 体つきを変えた後に呼ぶ。shine は前に手入れしたときの具合 */
  dress(girth: number, shine: number): void {
    const { raw, bind, groom } = this;
    for (let i = 0; i < raw.length; i += 3) bind[i] = widened(raw[i], raw[i + 1], raw[i + 2], girth);
    const p = this.horse.body.geometry.getAttribute('position');
    // ほこりは、まだらに残る
    for (let i = 0; i < p.count; i++) groom.setX(i, clamp(shine + 0.9 * shine * (1 - shine) * mottle(p.getX(i) * 0.8, p.getY(i) * 0.8, p.getZ(i) * 0.8), 0, 1));
    groom.needsUpdate = true;
  }
  /** 体調を、毛づやと体つきに映す */
  condition({ spirit, flesh }: Shape): void {
    this.flesh.value = flesh;
    this.dull.value = clamp(0.9 * Math.max(0, -flesh) + 0.4 * Math.max(0, -spirit), 0, 1);
  }
  set inhale(v: number) { this.breath.value = v; }
  /** 馬が動いた。次に触れたときに、皮の置き場所を計算し直す */
  moved(): void { this.stale = true; }

  /** 当たった所のまわりを整える。amount は 0..1 */
  stroke([x, y, z]: Vec3, radius: number, amount: number): void {
    const p = this.horse.body.geometry.getAttribute('position').array;
    const g = this.groom.array as Float32Array;
    const most = radius * radius;
    for (let i = 0, k = 0; i < g.length; i++, k += 3) {
      const dy = p[k + 1] - y;
      if (dy > radius || dy < -radius) continue;
      const [dx, dz] = [p[k] - x, p[k + 2] - z];
      const d = dx * dx + dy * dy + dz * dz;
      if (d < most) g[i] = Math.min(1, g[i] + amount * (1 - d / most));
    }
    this.groom.needsUpdate = true;
  }
  /** 左右それぞれの、つやの平均 0..1 */
  shine(): [left: number, right: number] {
    const p = this.horse.body.geometry.getAttribute('position').array;
    const sum = [0, 0];
    const all = [0, 0];
    for (let i = 0; i < this.weight.length; i++) {
      const k = p[i * 3] < 0 ? 0 : 1;
      sum[k] += this.weight[i] * this.groom.array[i];
      all[k] += this.weight[i];
    }
    return [sum[0] / all[0], sum[1] / all[1]];
  }

  /** 線が最初に当たる所。骨で動いた後の粗い皮を使う */
  touch(ray: THREE.Ray): Hit | null {
    if (this.stale) { this.settle(); this.stale = false; }
    const { posed, bind } = this;
    const index = this.feeler.getIndex();
    if (!index) return null;
    const { origin: o, direction: d } = ray;
    let [best, face, bu, bv] = [Infinity, -1, 0, 0];
    for (let f = 0; f < index.count; f += 3) {
      const [a, b, c] = [index.getX(f) * 3, index.getX(f + 1) * 3, index.getX(f + 2) * 3];
      const [ax, ay, az] = [posed[a], posed[a + 1], posed[a + 2]];
      const [e1, e2, e3] = [posed[b] - ax, posed[b + 1] - ay, posed[b + 2] - az];
      const [g1, g2, g3] = [posed[c] - ax, posed[c + 1] - ay, posed[c + 2] - az];
      const [px, py, pz] = [d.y * g3 - d.z * g2, d.z * g1 - d.x * g3, d.x * g2 - d.y * g1];
      const det = e1 * px + e2 * py + e3 * pz;
      // 裏を向いた面には当てない
      if (det < 1e-12) continue;
      const [tx, ty, tz] = [o.x - ax, o.y - ay, o.z - az];
      const u = (tx * px + ty * py + tz * pz) / det;
      if (u < 0 || u > 1) continue;
      const [qx, qy, qz] = [ty * e3 - tz * e2, tz * e1 - tx * e3, tx * e2 - ty * e1];
      const v = (d.x * qx + d.y * qy + d.z * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (g1 * qx + g2 * qy + g3 * qz) / det;
      if (t > 0 && t < best) [best, face, bu, bv] = [t, f, u, v];
    }
    if (face < 0) return null;
    const [a, b, c] = [0, 1, 2].map((k) => index.getX(face + k) * 3);
    const at = (from: Float32Array, k: number) => new THREE.Vector3().fromArray(from, k);
    const q = at(bind, a).multiplyScalar(1 - bu - bv).addScaledVector(at(bind, b), bu).addScaledVector(at(bind, c), bv);
    const A = at(posed, a);
    return { at: ray.at(best, new THREE.Vector3()), face: at(posed, b).sub(A).cross(at(posed, c).sub(A)).normalize(), bind: [q.x, q.y, q.z] };
  }
  private settle(): void {
    const { bones, boneInverses } = this.horse.armature.skeleton;
    const m = bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrix, boneInverses[i]).elements);
    const [si, sw] = [this.feeler.getAttribute('skinIndex').array, this.feeler.getAttribute('skinWeight').array];
    const { bind, posed } = this;
    for (let i = 0, k = 0, j = 0; k < bind.length; i++, k += 3, j = i * 4) {
      const [x, y, z] = [bind[k], bind[k + 1], bind[k + 2]];
      let [X, Y, Z] = [0, 0, 0];
      for (let n = 0; n < 4; n++) {
        const w = sw[j + n];
        if (w === 0) continue;
        const e = m[si[j + n]];
        X += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
        Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
        Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
      }
      posed[k] = X; posed[k + 1] = Y; posed[k + 2] = Z;
    }
  }
  dispose(): void { this.feeler.dispose(); }
}
