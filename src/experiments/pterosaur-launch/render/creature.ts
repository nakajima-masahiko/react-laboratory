/** 姿勢から毎フレームの立体を組み立てる。骨格・外見・比較用の人型の順に書き込む */
import { FIRST_STROKE, SKULL, strokeAt } from '../model/pose';
import type { Pose } from '../model/pose';
import { add, clamp, cross, len, mad, mix, mul, smooth, sub, unit, vec } from '../model/vec';
import type { Vec } from '../model/vec';

/** 頂点は 位置3・法線3・色3・材質1・縞の座標1 */
export const STRIDE = 11;
const MAX_VERTICES = 24000;
export const vertices = new Float32Array(MAX_VERTICES * STRIDE),
  indices = new Uint32Array(MAX_VERTICES * 6);
let nv = 0,
  ni = 0;
type Paint = Vec | ((i: number, j: number) => Vec);
/** 格子状の点列を面にする。closed なら筒 */
function sheet(R: Vec[][], closed: boolean, col: Paint, mat: number, aux?: (i: number, j: number) => number) {
  const n = R.length,
    m = R[0].length,
    s = nv;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const p = R[i][j],
        a = R[Math.max(0, i - 1)][j],
        b = R[Math.min(n - 1, i + 1)][j],
        c = R[i][closed ? (j + m - 1) % m : Math.max(0, j - 1)],
        d = R[i][closed ? (j + 1) % m : Math.min(m - 1, j + 1)];
      let N = cross(sub(b, a), sub(d, c));
      if (len(N) < 1e-12) N = sub(b, a);
      N = unit(N);
      const k = typeof col === 'function' ? col(i / (n - 1), j / (m - 1)) : col;
      vertices.set([...p, ...N, ...k, mat, aux ? aux(i / (n - 1), j / (m - 1)) : 0], nv++ * STRIDE);
    }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < (closed ? m : m - 1); j++) {
      const a = s + i * m + j,
        b = s + i * m + ((j + 1) % m),
        c = a + m,
        d = b + m;
      indices.set([a, c, b, b, c, d], ni);
      ni += 6;
    }
}
const ring = (c: Vec, r: Vec, u: Vec, a: number, t: number, b = t, n = 14): Vec[] =>
  Array.from({ length: n }, (_, j) => {
    const q = (j / n) * 2 * Math.PI,
      x = Math.cos(q),
      y = Math.sin(q);
    return add(mad(c, r, x * a), mul(u, y * (y > 0 ? t : b)));
  });
const perp = (d: Vec): [Vec, Vec] => {
  const r = unit(cross(d, Math.abs(d[1]) > 0.95 ? vec(1, 0, 0) : vec(0, 1, 0)));
  return [r, cross(r, d)];
};
/** 両端の丸い節。R は [位置0-1, 半径] の列 */
function limb(a: Vec, b: Vec, R: number[][], col: Vec, mat: number, n = 10) {
  const d = unit(sub(b, a)),
    L = len(sub(b, a)),
    [r, u] = perp(d),
    rs: Vec[][] = [];
  rs.push(ring(mad(a, d, -R[0][1] * 0.9), r, u, 1e-4, 1e-4, 1e-4, n));
  rs.push(ring(mad(a, d, -R[0][1] * 0.55), r, u, R[0][1] * 0.8, R[0][1] * 0.8, undefined, n));
  for (const [k, q] of R) rs.push(ring(mad(a, d, k * L), r, u, q, q, q, n));
  const e = R[R.length - 1][1];
  rs.push(ring(mad(b, d, e * 0.55), r, u, e * 0.8, e * 0.8, undefined, n));
  rs.push(ring(mad(b, d, e * 0.9), r, u, 1e-4, 1e-4, 1e-4, n));
  sheet(rs, true, col, mat);
}
const along = (P: Vec[], k: number): Vec => {
  const f = clamp(k) * (P.length - 1),
    i = Math.min(P.length - 2, Math.floor(f));
  return mix(P[i], P[i + 1], f - i);
};
/** 体色は化石からは分からないため想像による */
const FUR: Vec = [0.33, 0.235, 0.17],
  BEL: Vec = [0.8, 0.7, 0.56],
  SK: Vec = [0.42, 0.3, 0.23],
  MEM: Vec = [0.62, 0.36, 0.25],
  IVORY: Vec = [0.93, 0.87, 0.74],
  HEAD: Vec = [0.86, 0.78, 0.64],
  CR: Vec = [0.86, 0.29, 0.16],
  BEAK: Vec = [0.33, 0.24, 0.2];
const hp = [
  [0, 0.012, 0.028, 0.045],
  [0.05, 0.03, 0.045, 0.05],
  [0.14, 0.052, 0.062, 0.03],
  [0.26, 0.05, 0.058, 0.012],
  [0.4, 0.036, 0.046, 0.006],
  [0.55, 0.025, 0.036, 0.004],
  [0.7, 0.02, 0.031, 0.004],
  [0.84, 0.021, 0.027, 0.005],
  [0.95, 0.018, 0.018, 0.005],
  [1, 0.004, 0.005, 0.003],
];
function head(o: Pose, skel: boolean) {
  const N = o.neck,
    h0 = N[N.length - 1],
    f = o.hf,
    u = o.hu,
    r = vec(0, 0, 1),
    at = (s: number, y: number, z: number) => add(mad(mad(h0, f, s * SKULL), u, y), vec(0, 0, z)),
    k = skel ? 0.86 : 1;
  const paint = (s: number): Vec =>
    skel ? IVORY : s < 0.2 ? mix(FUR, HEAD, smooth(0.02, 0.2, s)) : mix(HEAD, BEAK, smooth(0.72, 1, s) * 0.5);
  sheet(
    hp.map(([s, w, t, b]) => ring(at(s, 0, 0), r, u, w * k, t * k, b * k, 16)),
    true,
    (i) => paint(hp[Math.round(i * 9)][0]),
    0,
  );
  // 下顎(わずかに開く)
  const j = o.t > 0.5 && o.t < 1.3 ? 0.07 : 0.035,
    jf = unit(mad(f, u, -j)),
    J = (s: number, y: number, z: number) => add(mad(mad(mad(h0, u, -0.012), jf, s * SKULL), u, y), vec(0, 0, z));
  sheet(
    [
      [0.06, 0.03, 0.008, 0.02],
      [0.2, 0.04, 0.006, 0.024],
      [0.4, 0.024, 0.004, 0.02],
      [0.62, 0.013, 0.004, 0.015],
      [0.8, 0.014, 0.004, 0.015],
      [0.93, 0.012, 0.003, 0.012],
      [0.98, 0.003, 0.002, 0.003],
    ].map(([s, w, t, b]) => ring(J(s, 0, 0), r, u, w * k, t, b * k, 12)),
    true,
    skel ? IVORY : HEAD,
    0,
  );
  // とさか(上顎・下顎)
  const cr = (F: typeof at, a: number, b: number, h: number, sg: number, y0: number) => {
    for (const z of [1, -1]) {
      const R: Vec[][] = [];
      for (let i = 0; i <= 16; i++) {
        const e = i / 16,
          s = a + (b - a) * e,
          q = h * Math.pow(Math.sin(Math.PI * Math.pow(e, 0.85)), 0.7);
        R.push([0, 0.35, 0.7, 0.92, 1].map((v) => F(s, sg * (y0 + q * v), z * 0.006 * (1 - v * v))));
      }
      sheet(R, false, skel ? IVORY : (_, j) => mix(HEAD, CR, smooth(0, 0.35, j)), 0);
    }
  };
  cr(at, 0.56, 0.985, 0.062, 1, 0.015);
  cr(J, 0.66, 0.96, 0.036, -1, 0.008);
  for (const s of [1, -1]) {
    for (let i = 0; i < 13; i++) {
      const e = i / 12,
        x = 0.52 + 0.45 * e,
        L = 0.013 + 0.017 * smooth(0.3, 0.8, e),
        w = 0.017 * (1 - smooth(0.93, 1, x) * 0.5);
      const a = at(x, -0.001, w * s * 0.95),
        d = unit(add(mul(u, -1), add(mul(f, 0.35 * e), vec(0, 0, 0.55 * s))));
      spike(a, d, L);
      const a2 = J(x - 0.012, 0.003, w * 0.8 * s);
      spike(a2, unit(add(u, add(mul(f, 0.4 * e), vec(0, 0, 0.6 * s)))), L * 0.9);
    }
    // 前眼窩窓(鼻孔と一体)と眼窩
    const pat = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      z: (x: number, y: number) => number,
      col: Vec,
      mat: number,
    ) => {
      const R: Vec[][] = [];
      for (let q = 0; q <= 3; q++)
        R.push(
          Array.from({ length: 14 }, (_, i) => {
            const a = (i / 14) * 2 * Math.PI,
              k = q / 3;
            return at(
              cx + rx * k * Math.cos(a),
              cy + ry * k * Math.sin(a),
              z(cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)) * s,
            );
          }),
        );
      sheet(R, true, col, mat);
    };
    const wd = (x: number, y: number) => {
      let i = 0;
      while (i < 8 && x > hp[i + 1][0]) i++;
      const a = hp[i],
        b = hp[i + 1],
        e = (x - a[0]) / (b[0] - a[0]),
        w = a[1] + (b[1] - a[1]) * e,
        t = a[2] + (b[2] - a[2]) * e;
      return w * k * Math.sqrt(Math.max(0, 1 - (y / (t * k)) ** 2)) + 0.0015;
    };
    if (skel) {
      pat(0.36, 0.017, 0.085, 0.013, wd, [0.12, 0.09, 0.08], 0);
      pat(0.17, 0.03, 0.03, 0.014, wd, [0.12, 0.09, 0.08], 0);
    } else {
      const e = at(0.165, 0.033, 0.041 * s);
      ball(e, 0.0125, [0.93, 0.62, 0.13], 3);
      ball(add(e, vec(0, 0, 0.0045 * s)), 0.0098, [0.03, 0.02, 0.02], 3);
      pat(0.36, 0.016, 0.075, 0.007, wd, [0.62, 0.5, 0.38], 0);
    }
  }
}
function spike(a: Vec, d: Vec, L: number) {
  const [r, u] = perp(d);
  sheet(
    [
      ring(a, r, u, 0.0042, 0.0042, 0.0042, 5),
      ring(mad(a, d, L * 0.6), r, u, 0.0028, 0.0028, 0.0028, 5),
      ring(mad(a, d, L), r, u, 1e-4, 1e-4, 1e-4, 5),
    ],
    true,
    [0.96, 0.93, 0.84],
    0,
  );
}
function ball(c: Vec, R: number, col: Vec, mat: number) {
  const rs: Vec[][] = [];
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * Math.PI;
    rs.push(
      ring(
        add(c, vec(0, Math.sin(a) * R, 0)),
        vec(1, 0, 0),
        vec(0, 0, 1),
        Math.max(1e-4, Math.cos(a) * R),
        Math.max(1e-4, Math.cos(a) * R),
        undefined,
        10,
      ),
    );
  }
  sheet(rs, true, col, mat);
}

function skeleton(o: Pose) {
  const bn = (a: Vec, b: Vec, r: number, e = r * 1.55) =>
    limb(
      a,
      b,
      [
        [0, e],
        [0.1, r * 1.15],
        [0.5, r],
        [0.9, r * 1.15],
        [1, e],
      ],
      IVORY,
      0,
      8,
    );
  for (const s of [1, -1]) {
    const A = o.arm[s],
      L = o.leg[s];
    bn(A[0], A[1], 0.0165, 0.027);
    const off = mul(perp(unit(sub(A[2], A[1])))[0], 0.011);
    bn(add(A[1], off), add(A[2], off), 0.014, 0.018);
    bn(sub(A[1], off), sub(A[2], off), 0.0085, 0.013);
    ball(A[2], 0.021, IVORY, 0);
    bn(A[2], A[3], 0.0115, 0.019);
    for (let i = 0; i < 4; i++)
      bn(A[3 + i], A[4 + i], [0.0125, 0.0095, 0.0075, 0.005][i], [0.02, 0.0135, 0.011, 0.006][i]);
    bn(L[0], L[1], 0.0105, 0.018);
    bn(L[1], L[2], 0.009, 0.014);
    bn(L[2], L[3], 0.007, 0.01);
    const sp = add(mad(o.S, o.f, -0.09), mul(o.u, 0.065)),
      st = add(mad(o.S, o.f, 0.05), mul(o.u, -0.095));
    bn(A[0], add(sp, vec(0, 0, 0.035 * s)), 0.011);
    bn(A[0], add(st, vec(0, 0, 0.018 * s)), 0.011);
    bn(o.H, add(mad(o.H, o.f, 0.09), add(mul(o.u, 0.03), vec(0, 0, 0.045 * s))), 0.011);
    bn(L[0], add(mad(o.H, o.f, -0.05), add(mul(o.u, -0.07), vec(0, 0, 0.025 * s))), 0.011);
    for (let i = 0; i < 7; i++) {
      const x = -0.04 - i * 0.036,
        c = add(mad(o.S, o.f, x), mul(o.u, 0.05)),
        w = 0.098 - 0.005 * i,
        P: Vec[] = [];
      for (let q = 0; q <= 6; q++) {
        const a = (q / 6) * 2.35;
        P.push(add(add(c, mul(o.u, -0.075 * (1 - Math.cos(a)) * (1 - 0.05 * i))), vec(0, 0, Math.sin(a) * w * s)));
      }
      for (let q = 0; q < 6; q++)
        limb(
          P[q],
          P[q + 1],
          [
            [0, 0.0042],
            [1, 0.0042],
          ],
          IVORY,
          0,
          5,
        );
    }
    pter(o, s);
  }
  const sp: Vec[] = [];
  for (let i = -3; i < 14; i++) sp.push(add(mad(o.H, o.f, i * 0.034), mul(o.u, 0.05 - 0.02 * (i < 0 ? -i / 3 : 0))));
  sp.push(...o.neck);
  for (let i = 0; i < sp.length - 1; i++) {
    const n = i > 16;
    limb(
      mix(sp[i], sp[i + 1], 0.12),
      mix(sp[i], sp[i + 1], 0.88),
      [
        [0, n ? 0.021 : 0.015],
        [0.5, n ? 0.015 : 0.011],
        [1, n ? 0.021 : 0.015],
      ],
      IVORY,
      0,
      7,
    );
    if (!n && i > 2)
      limb(
        sp[i],
        mad(sp[i], o.u, 0.036),
        [
          [0, 0.008],
          [1, 0.007],
        ],
        IVORY,
        0,
        5,
      );
  }
  const k: Vec[][] = [];
  for (let i = 0; i <= 6; i++) {
    const e = i / 6,
      x = 0.09 - 0.2 * e,
      w = 0.012 + 0.065 * Math.sin(Math.PI * Math.min(1, e * 0.8 + 0.08));
    k.push(
      [-1, -0.5, 0, 0.5, 1].map((z) =>
        add(add(mad(o.S, o.f, x), mul(o.u, -0.105 - 0.022 * (1 - Math.abs(z)) + 0.02 * e)), vec(0, 0, z * w)),
      ),
    );
  }
  sheet(k, false, IVORY, 0);
  head(o, true);
}
/** 翼支骨(前膜を支える小骨)の先端 */
const pterTip = (o: Pose, s: number) => {
  const A = o.arm[s],
    w = o.open,
    dir = unit(mix(unit(sub(A[1], A[2])), unit(add(unit(sub(A[0], A[2])), add(mul(o.f, 0.75), mul(o.u, -0.2)))), w));
  return mad(A[2], dir, 0.19);
};
function pter(o: Pose, s: number) {
  limb(
    o.arm[s][2],
    pterTip(o, s),
    [
      [0, 0.009],
      [0.5, 0.005],
      [1, 0.004],
    ],
    IVORY,
    0,
    6,
  );
}

function skin(o: Pose) {
  const { S, f, u } = o,
    ax = [
      [-0.6, 0.004, 0.004, 0.02, 0.05],
      [-0.52, 0.013, 0.013, 0.015, 0.045],
      [-0.44, 0.036, 0.036, 0.04, 0.03],
      [-0.36, 0.066, 0.055, 0.062, 0.01],
      [-0.27, 0.083, 0.066, 0.078, 0],
      [-0.17, 0.101, 0.075, 0.098, -0.004],
      [-0.07, 0.12, 0.082, 0.122, -0.008],
      [0.01, 0.118, 0.078, 0.118, -0.01],
      [0.06, 0.095, 0.068, 0.094, -0.002],
    ];
  const R = ax.map(([x, w, t, b, y]) => ring(add(mad(S, f, x), mul(u, y)), vec(0, 0, 1), u, w, t, b, 20));
  const N = o.neck;
  for (let i = 2; i < N.length; i++) {
    const e = i / (N.length - 1),
      d = unit(sub(N[Math.min(N.length - 1, i + 1)], N[Math.max(0, i - 1)])),
      n = vec(-d[1], d[0], 0),
      r = e < 0.3 ? 0.066 - (0.022 * e) / 0.3 : 0.044 - 0.002 * (e - 0.3);
    R.push(ring(N[i], vec(0, 0, 1), n, r * 0.9, r * 1.02, r * 1.05, 20));
  }
  const last = N[N.length - 1];
  R.push(ring(mad(last, o.hf, 0.045), vec(0, 0, 1), o.hu, 0.036, 0.048, 0.034, 20));
  sheet(R, true, (_, j) => mix(FUR, BEL, smooth(0.1, 0.75, -Math.sin(((j * 19) / 20) * 2 * Math.PI))), 2);
  head(o, false);
  for (const s of [1, -1]) {
    const A = o.arm[s],
      L = o.leg[s],
      hip = L[0];
    limb(
      mix(A[0], vec(S[0], A[0][1], S[2]), 0.35),
      A[1],
      [
        [0, 0.062],
        [0.3, 0.06],
        [0.65, 0.044],
        [1, 0.033],
      ],
      FUR,
      2,
      12,
    );
    limb(
      A[1],
      A[2],
      [
        [0, 0.034],
        [0.22, 0.043],
        [0.55, 0.03],
        [1, 0.024],
      ],
      mix(FUR, SK, 0.6),
      2,
      12,
    );
    limb(
      A[2],
      A[3],
      [
        [0, 0.025],
        [0.4, 0.018],
        [1, 0.024],
      ],
      SK,
      0,
      10,
    );
    [
      [0.024, 0.02],
      [0.018, 0.0145],
      [0.0135, 0.011],
      [0.0105, 0.004],
    ].forEach(([a, b], i) =>
      limb(
        A[3 + i],
        A[4 + i],
        [
          [0, a],
          [0.12, a * 0.82],
          [0.9, b],
          [1, i < 3 ? b * 1.15 : b],
        ],
        SK,
        0,
        8,
      ),
    );
    // 小さな3本指
    const m = unit(sub(A[3], A[2])),
      gr = 1 - smooth(1, 1.1, o.t);
    for (let i = 0; i < 3; i++) {
      const g = unit(vec(-0.5 + 0.38 * i, -0.02, (0.9 - 0.12 * i) * s)),
        a = unit(add(m, add(mul(o.f, 0.55 - 0.3 * i), vec(0, -0.2, 0.1 * s)))),
        d = unit(mix(a, g, gr)),
        q = mad(A[3], d, 0.05),
        e = mad(q, unit(add(d, vec(0, -0.25 * gr, 0))), 0.035);
      limb(
        A[3],
        q,
        [
          [0, 0.011],
          [1, 0.008],
        ],
        SK,
        0,
        6,
      );
      limb(
        q,
        e,
        [
          [0, 0.0085],
          [0.5, 0.007],
          [1, 0.0015],
        ],
        BEAK,
        0,
        6,
      );
    }
    limb(
      mix(hip, o.H, 0.4),
      L[1],
      [
        [0, 0.052],
        [0.35, 0.047],
        [1, 0.027],
      ],
      FUR,
      2,
      12,
    );
    limb(
      L[1],
      L[2],
      [
        [0, 0.028],
        [0.25, 0.031],
        [0.7, 0.017],
        [1, 0.015],
      ],
      mix(FUR, SK, 0.5),
      2,
      10,
    );
    const fd = unit(sub(L[3], L[2])),
      sd = vec(0, 0, 1);
    for (let i = 0; i < 4; i++) {
      const e = mad(L[3], sd, (i - 1.5) * 0.021),
        k = mad(L[2], sd, (i - 1.5) * 0.007);
      limb(
        k,
        e,
        [
          [0, 0.011],
          [1, 0.0075],
        ],
        SK,
        0,
        6,
      );
      const g = o.t < 0.78 ? vec(1, -0.02, (i - 1.5) * 0.12) : fd;
      limb(
        e,
        mad(e, unit(g), 0.055),
        [
          [0, 0.0075],
          [0.7, 0.006],
          [1, 0.0012],
        ],
        BEAK,
        0,
        6,
      );
    }
    wing(o, s);
  }
}
function wing(o: Pose, s: number) {
  const A = o.arm[s],
    [hip, kn, an] = o.leg[s],
    w = o.open,
    S0 = add(A[0], mul(o.u, -0.01)),
    tip = A[7];
  const segL = [0];
  for (let i = 0; i < 7; i++) segL.push(segL[i] + len(sub(A[i + 1], A[i])));
  const Lt = segL[7],
    lead = (q: number) => {
      const x = q * Lt;
      let i = 0;
      while (i < 6 && x > segL[i + 1]) i++;
      return mix(A[i], A[i + 1], clamp((x - segL[i]) / (segL[i + 1] - segL[i])));
    };
  const side = add(mad(o.H, o.f, 0.02), vec(0, 0, 0.07 * s)),
    c0 = (v: number) => along([S0, mad(side, o.f, 0.12), side, kn, an], v);
  const ct = mix(mix(an, tip, 0.47), A[3], 0.5),
    bez = (q: number) => mix(mix(an, ct, q), mix(ct, tip, q), q);
  const [st] = strokeAt(o.t),
    load = o.t < FIRST_STROKE ? 0.25 * w : st < 1 ? Math.sin(Math.PI * st) : -0.35 * Math.sin(Math.PI * (st - 1));
  const NU = 56,
    NVv = 16,
    R: Vec[][] = [];
  for (let i = 0; i <= NU; i++) {
    const q = i / NU,
      l = lead(q),
      fo = mix(an, mix(l, an, 0.09 * (1 - q)), smooth(0, 0.2, q)),
      T = mix(fo, bez(q), w),
      row: Vec[] = [],
      gk = Math.pow(1 - q, 8 - 6.2 * w);
    for (let j = 0; j <= NVv; j++) {
      const v = j / NVv;
      let p = mix(l, T, v);
      p = add(p, mul(sub(c0(v), mix(S0, an, v)), gk));
      const bl =
        (0.05 + 0.1 * load) *
        Math.sin(Math.PI * Math.pow(v, 0.75)) *
        Math.sin(Math.PI * Math.min(1, q * 1.05 + 0.02)) *
        w;
      row.push(mad(p, o.u, bl));
    }
    R.push(row);
  }
  sheet(
    R,
    false,
    (i, j) => mix(MEM, [0.44, 0.23, 0.17], smooth(0.5, 1, i) * 0.7 + 0.25 * smooth(0.8, 1, j)),
    1,
    (i, j) => i * 46 + j * (4 + i * 10),
  );
  // 前膜
  const nb = add(mad(o.neck[1], o.u, -0.03), vec(0, 0, 0.05 * s)),
    pt = pterTip(o, s),
    Q: Vec[][] = [];
  for (let i = 0; i <= 16; i++) {
    const q = i / 16,
      l = along([A[0], A[1], A[2]], q),
      e = mix(mix(nb, pt, clamp(q / 0.75)), A[2], smooth(0.75, 1, q));
    Q.push([0, 0.25, 0.5, 0.75, 1].map((v) => mix(l, e, v * (q < 1 ? 1 : 0) * (0.12 + 0.88 * w))));
  }
  sheet(Q, false, MEM, 1, (i) => i * 18);
  // 尾膜(左右に分かれた小さな膜)
  const U: Vec[][] = [],
    tb = mad(o.H, o.f, -0.1);
  for (let i = 0; i <= 12; i++) {
    const q = i / 12,
      l = along([hip, kn, an], q),
      e = mix(add(tb, vec(0, 0, 0.02 * s)), an, q);
    U.push([0, 0.33, 0.66, 1].map((v) => mix(l, mix(e, l, 0.45 * Math.sin(Math.PI * q)), v)));
  }
  sheet(U, false, MEM, 1, (i) => i * 14);
}
// 身長170cmの人型(比較用)
function human(x: number, z: number) {
  const c = [0.3, 0.45, 0.47],
    P = (a: number, b: number) => vec(x, a, z + b);
  limb(
    P(0.93, 0),
    P(1.4, 0),
    [
      [0, 0.13],
      [0.5, 0.12],
      [1, 0.15],
    ],
    c,
    0,
    12,
  );
  limb(
    P(1.42, 0),
    P(1.5, 0),
    [
      [0, 0.06],
      [1, 0.05],
    ],
    c,
    0,
    10,
  );
  const rs: Vec[][] = [];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI;
    rs.push(
      ring(
        P(1.585 + Math.sin(a) * 0.115, 0),
        vec(1, 0, 0),
        vec(0, 0, 1),
        Math.max(1e-4, 0.09 * Math.cos(a)),
        Math.max(1e-4, 0.075 * Math.cos(a)),
        undefined,
        12,
      ),
    );
  }
  sheet(rs, true, c, 0);
  for (const s of [1, -1]) {
    limb(
      P(0.92, 0.08 * s),
      P(0.5, 0.095 * s),
      [
        [0, 0.08],
        [1, 0.055],
      ],
      c,
      0,
      10,
    );
    limb(
      P(0.5, 0.095 * s),
      P(0.07, 0.1 * s),
      [
        [0, 0.055],
        [0.3, 0.058],
        [1, 0.036],
      ],
      c,
      0,
      10,
    );
    limb(
      vec(x - 0.04, 0.035, z + 0.1 * s),
      vec(x + 0.15, 0.03, z + 0.11 * s),
      [
        [0, 0.036],
        [1, 0.03],
      ],
      c,
      0,
      8,
    );
    limb(
      P(1.4, 0.18 * s),
      P(1.1, 0.23 * s),
      [
        [0, 0.05],
        [1, 0.036],
      ],
      c,
      0,
      8,
    );
    limb(
      P(1.1, 0.23 * s),
      vec(x + 0.06, 0.84, z + 0.25 * s),
      [
        [0, 0.036],
        [1, 0.026],
      ],
      c,
      0,
      8,
    );
  }
}

export interface MeshRanges {
  vertexCount: number;
  bonesEnd: number;
  skinEnd: number;
  end: number;
}
/** 共有バッファに全体を書き込み、描き分けるための範囲を返す */
export function buildMesh(o: Pose): MeshRanges {
  nv = 0;
  ni = 0;
  skeleton(o);
  const bonesEnd = ni;
  skin(o);
  const skinEnd = ni;
  human(-1.9, -2.6);
  return { vertexCount: nv, bonesEnd, skinEnd, end: ni };
}
