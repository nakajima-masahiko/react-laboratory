/** 騎手の頭。骨格の塊を溶け合わせ、顔立ちの細さと彫りだけを人ごとに変える。実在の人物には似せない */
import * as THREE from 'three';
import { mix, smooth } from '../motion/vec';
import type { Vec3 } from '../motion/vec';
import type { Look } from '../riders';
import { Shape, polygonize, rigid } from './sculpt';
import type { Paint } from './sculpt';

const lin = (hex: string): Vec3 => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
/** 顔は -z、上は +y。原点は両耳の間の少し下（首の上端） */
const UP = 0.075;

function skull(look: Look): Shape {
  const s = new Shape(true);
  const w = mix(1.05, 0.95, look.slender);
  const jaw = mix(1.08, 0.86, look.slender);
  const p = (x: number, y: number, z: number): Vec3 => [x * w, y + UP, z];
  s.ball(0, p(0, 0.035, 0.018), [0.074 * w, 0.082, 0.09], 0.03);
  s.ball(0, p(0, 0.03, -0.03), [0.062 * w, 0.06, 0.058], 0.03);
  s.ball(0, p(0, -0.03, -0.028), [0.054 * w, 0.062, 0.056], 0.026);
  s.rod(0, p(0.052, -0.012, 0.004), p(0.041 * jaw, -0.064, -0.006), 0.014, 0.012, 0.024);
  s.rod(0, p(0.041 * jaw, -0.064, -0.006), p(0.014 * jaw, -0.096, -0.058), 0.012, 0.0125, 0.03);
  s.ball(0, p(0, -0.096, -0.064), [0.02 * jaw, 0.014, 0.016], 0.014);
  s.ball(0, p(0.043, -0.02, -0.052), [0.018, 0.013, 0.021], 0.028);
  s.ball(0, p(0.017, -0.036, -0.062), [0.024, 0.026, 0.021], 0.02);
  s.ball(0, p(0, -0.064, -0.061), [0.028, 0.025, 0.0245], 0.018);
  // 眉の骨と目のくぼみ
  s.rod(0, p(0.012, 0.0165, -0.079), p(0.043, 0.0185, -0.064), mix(0.006, 0.0042, look.slender), 0.0045, 0.012);
  s.carve(new Shape().ball(0, p(0.031, -0.001, -0.094), [0.0175, 0.0105, 0.0165]).at, 0.01, p(0.031, -0.001, -0.094), 0.018);
  // 鼻
  const broad = mix(1.12, 0.92, look.slender);
  s.rod(0, p(0, 0.008, -0.081), p(0, -0.031, -0.1005), 0.0055, 0.0072, 0.011);
  s.ball(0, p(0, -0.0345, -0.0985), [0.0085 * broad, 0.0068, 0.0085], 0.007);
  s.ball(0, p(0.0112 * broad, -0.0375, -0.0885), [0.0062 * broad, 0.006, 0.0088], 0.006);
  // 唇
  s.rod(0, p(0.004, -0.0605, -0.0855), p(0.021, -0.0632, -0.0765), 0.0043, 0.002, 0.005);
  s.rod(0, p(0, -0.0695, -0.0845), p(0.018, -0.0655, -0.0775), 0.0055, 0.0022, 0.005);
  // 耳
  s.ball(0, p(0.077, -0.008, 0.012), [0.007, 0.03, 0.017], 0.008);
  return s;
}

export function headParts(look: Look, coarse = 1): THREE.Group {
  const g = new THREE.Group();
  const s = skull(look);
  const [skin, lips, hair] = [lin(look.skin), lin(look.lips), lin(look.hair)];
  const paint: Paint = (x, y, z) => {
    const v = y - UP;
    const ax = Math.abs(x);
    const front = smooth(-0.05, -0.07, z);
    const seam = front * smooth(0.0021, 0.0006, Math.abs(v + 0.0647 - 0.05 * ax)) * smooth(0.023, 0.019, ax);
    const lip = front * smooth(0.0095, 0.007, Math.abs(v + 0.0652) + 0.25 * ax) * smooth(0.024, 0.018, ax);
    const warm = front * 0.35 * Math.exp(-(((ax - 0.04) / 0.018) ** 2) - ((v + 0.03) / 0.018) ** 2);
    const brow = front * smooth(0.0042, 0.0022, Math.abs(v - 0.0215 + 6 * (ax - 0.028) ** 2)) * smooth(0.01, 0.014, ax) * smooth(0.05, 0.044, ax);
    const lash = front * smooth(0.0022, 0.001, Math.abs(v - 0.0068 + 9 * (ax - 0.031) ** 2)) * smooth(0.016, 0.02, ax) * smooth(0.048, 0.043, ax);
    const mo = look.moustache ? front * smooth(0.0065, 0.0035, Math.abs(v + 0.0515 + 0.12 * ax)) * smooth(0.028, 0.02, ax) : 0;
    const k = Math.max(brow * 0.85, lash * 0.9, mo * 0.9);
    // 年を重ねた顔の、ほほの線と目じりの影
    const crease = front * smooth(0.0035, 0.001, Math.abs(ax - 0.024 - 0.35 * (-0.034 - v))) * smooth(-0.03, -0.038, v) * smooth(-0.066, -0.056, v);
    const hollow = front * Math.exp(-(((ax - 0.03) / 0.014) ** 2) - ((v + 0.0165) / 0.0045) ** 2);
    const deep = (1 - 0.6 * seam) * (1 - (look.worn ?? 0) * (0.34 * crease + 0.2 * hollow));
    return [0, 1, 2].map((i) => mix(mix(skin[i] * (i ? 1 - 0.16 * warm : 1), lips[i], lip * 0.8), hair[i] * 0.7, k) * deep) as Vec3;
  };
  const face = new THREE.Mesh(rigid(polygonize(s.at, [-0.1, -0.06, -0.13], [0.1, 0.21, 0.13], 0.0036 * coarse, true), paint), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }));
  g.add(face);

  const white = new THREE.MeshStandardMaterial({ color: '#e9e2d8', roughness: 0.25 });
  const iris = new THREE.MeshStandardMaterial({ color: look.iris, roughness: 0.15 });
  const black = new THREE.MeshStandardMaterial({ color: '#0b0807', roughness: 0.08 });
  for (const side of [-1, 1]) {
    if (coarse > 2) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 6, 4), black);
      dot.position.set(0.0315 * side, UP - 0.001, -0.0715);
      g.add(dot);
      continue;
    }
    const eye = new THREE.Group();
    eye.add(new THREE.Mesh(new THREE.SphereGeometry(0.0118, 18, 12), white));
    for (const [r, m, d] of [[0.0058, iris, 0.0104], [0.0029, black, 0.0112]] as const) {
      const disc = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m);
      disc.scale.z = 0.3;
      disc.position.z = -d;
      eye.add(disc);
    }
    // まぶた: 眼球を包む殻の、上と下
    const lid = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.skin).multiplyScalar(0.86), roughness: 0.6 });
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.0129, 20, 10, 0, Math.PI * 2, 0, 1.29), lid);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0127, 0.0008, 5, 24, Math.PI), new THREE.MeshStandardMaterial({ color: '#17100c', roughness: 0.7 }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.0129 * Math.cos(1.29);
    const top = new THREE.Group();
    top.add(upper, rim);
    top.rotation.x = -0.02;
    const lower = new THREE.Mesh(new THREE.SphereGeometry(0.0127, 20, 8, 0, Math.PI * 2, 0, 1.18), lid);
    lower.rotation.x = Math.PI + 0.02;
    eye.add(top, lower);
    eye.position.set(0.0315 * side * mix(1.05, 0.95, look.slender), UP - 0.001, -0.0685);
    g.add(eye);
  }

  // 髪: 頭の形を少しふくらませ、生え際で切る
  const thick = look.braid ? 0.009 : 0.0045;
  const cap = (x: number, y: number, z: number): number => {
    const v = y - UP;
    const line = mix(-0.03, 0.05, smooth(0.035, -0.055, z)) - (look.braid ? 0.045 : 0.02) * smooth(0.02, 0.08, z);
    return Math.max(s.at(x, y, z) - thick, (line - v) * 0.8, v - 0.056);
  };
  const strands: Paint = (x, y, z) => {
    const k = 0.75 + 0.5 * (0.5 + 0.5 * Math.sin(x * 420 + 5 * Math.sin(z * 50 + y * 40)));
    return [hair[0] * k, hair[1] * k, hair[2] * k];
  };
  const hairMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  g.add(new THREE.Mesh(rigid(polygonize(cap, [-0.1, -0.03, -0.12], [0.1, 0.22, 0.14], 0.005 * coarse, true), strands), hairMat));

  g.add(hat(look, coarse > 2 ? 18 : 72));
  return g;
}

/** つばの両わきが少し上がり、山の前がつまんである帽子 */
function hat(look: Look, around: number): THREE.Group {
  const g = new THREE.Group();
  const felt = new THREE.MeshStandardMaterial({ color: look.hat, roughness: 0.92, side: THREE.DoubleSide });
  const tall = mix(0.115, 0.1, look.slender) * (look.crown ?? 1);
  const brim = mix(0.168, 0.172, look.slender) * (look.brim ?? 1);
  const curl = look.curl ?? 1;
  const profile: [number, number][] = [[0.0005, tall - 0.012], [0.045, tall - 0.006], [0.066, tall - 0.006], [0.077, tall - 0.022], [0.083, 0.05], [0.0885, 0.014], [0.092, 0.002], [0.1, 0], [0.125, 0.002], [mix(0.125, brim, 0.55), 0.004], [brim, 0.007], [brim + 0.002, 0.004], [brim, 0.001], [0.13, -0.003], [0.093, -0.004]];
  const geo = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), around);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const r = Math.hypot(x, z);
    const out = smooth(0.095, brim, r);
    const side = (x / (r || 1)) ** 2;
    y += out * (0.036 * curl * side - 0.016 * (1 - side));
    if (y > 0.03 && r < 0.09) {
      const h = smooth(0.03, tall, y);
      // 真ん中の折り目と、前のつまみ
      y -= 0.022 * h * Math.exp(-((x / 0.02) ** 2)) * smooth(0.075, 0.03, Math.abs(z));
      x *= 1 - 0.3 * h * smooth(0.01, -0.07, z);
    }
    z *= 1.1;
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, felt));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0868, 0.0905, 0.021, Math.min(48, around), 1, true), new THREE.MeshStandardMaterial({ color: look.band, roughness: 0.6, side: THREE.DoubleSide }));
  band.scale.z = 1.1;
  band.position.y = 0.016;
  g.add(band);
  g.name = 'hat';
  g.scale.setScalar(1.05);
  g.position.set(0, UP + 0.05, 0.008);
  g.rotation.x = -0.1;
  return g;
}
