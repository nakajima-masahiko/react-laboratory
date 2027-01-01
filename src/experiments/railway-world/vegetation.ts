import * as T from 'three';
import { paint, random } from './morning.ts';

export type Species = 'pine' | 'cherry' | 'zelkova' | 'evergreen' | 'hedge' | 'grass';
export function specimen(x: number, y: number, z: number, species: Species, height: number) {
  const seed = Math.imul(Math.round(x * 100), 7919) ^ Math.round(z * 100);
  const r = random(seed),
    pine = species === 'pine',
    age = 0.78 + 0.42 * r();
  const width =
    height *
    (species === 'cherry'
      ? 1.09
      : pine
        ? 0.8
        : species === 'evergreen'
          ? 0.54
          : species === 'hedge'
            ? 1.55
            : 0.68) *
    age;
  const depth =
    height *
    (species === 'cherry'
      ? 0.52
      : pine
        ? 0.53
        : species === 'evergreen'
          ? 0.81
          : species === 'hedge'
            ? 1
            : 0.65);
  const lean = height * (pine ? -0.24 + r() * 0.17 : (r() - 0.5) * 0.16);
  const hue = {
    cherry: 0x768e48,
    pine: 0x3a684c,
    zelkova: 0x82a344,
    evergreen: 0x396445,
    hedge: 0x647e32,
    grass: 0x7e933e,
  }[species];
  return {
    id: x + '/' + z,
    seed,
    age,
    x,
    y,
    z,
    species,
    height,
    width,
    depth,
    lean,
    spread: width * 0.31,
    radius: height * 0.024 * age,
    color: new T.Color(hue).offsetHSL(0.045 * (r() - 0.5), 0, 0.09 * (r() - 0.5)),
  };
}
type Tree = ReturnType<typeof specimen>;
// A translucent-looking spray of small leaflets, cut out in the depth pass too.
function spray() {
  return paint(192, 192, (c) => {
    const r = random(418);
    for (let j = 0; j < 66; j++) {
      const a = j * 2.4,
        d = 76 * Math.sqrt(r()),
        x = 96 + d * Math.cos(a),
        y = 96 + d * Math.sin(a);
      const v = Math.floor(126 + 95 * (1 - y / 192) + r() * 35);
      c.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      for (let i = 0; i < 33; i++) {
        c.beginPath();
        c.ellipse(
          x + 30 * (r() - 0.5),
          y + 26 * (r() - 0.5),
          1 + r() * 2.2,
          2 + r() * 4,
          r() * Math.PI,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
    }
  });
}
export function grove(wind: { value: number }, quality: number) {
  const leaf = new T.MeshLambertMaterial({
    map: spray(),
    alphaTest: 0.24,
    side: T.DoubleSide,
    emissive: 0x030601,
  });
  leaf.onBeforeCompile = (s) => {
    s.uniforms.breeze = wind;
    // Transmitted light keeps the two sides of each spray close in value.
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
 normal=normalize(mat3(viewMatrix)*vec3(.18,1.,.1)+normal*.23);`,
    );
    s.vertexShader =
      'uniform float breeze;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
 vec3 p=instanceMatrix[3].xyz;
 transformed.x+=.018*uv.y*sin(p.x*1.21+p.z+breeze*1.67+uv.x);
 transformed.z+=.013*uv.y*sin(p.y+breeze*2.1+p.z);`,
      );
  };
  const group = new T.Group();
  const branches = new T.InstancedMesh(
    new T.CylinderGeometry(0.59, 1, 1, 5, 1, true),
    new T.MeshLambertMaterial(),
    5200,
  );
  const leaves = new T.InstancedMesh(new T.PlaneGeometry(), leaf, 11000);
  group.add(branches, leaves);
  for (const mesh of [branches, leaves]) {
    mesh.frustumCulled = false;
    mesh.castShadow = quality > 0;
    mesh.receiveShadow = true;
    mesh.count = 0;
  }
  const trees: { tree: Tree; bound: T.Sphere; level: number }[] = [];
  const obj = new T.Object3D(),
    tint = new T.Color(),
    axis = new T.Vector3(0, 1, 0),
    dir = new T.Vector3();
  function add(mesh: T.InstancedMesh, color: T.Color) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    obj.updateMatrix();
    mesh.setMatrixAt(mesh.count, obj.matrix);
    mesh.setColorAt(mesh.count++, color);
  }
  function limb(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    w: number,
    r: number,
    shade?: T.Color,
  ) {
    obj.position.set((x + u) / 2, (y + v) / 2, (z + w) / 2);
    dir.set(u - x, v - y, w - z);
    obj.scale.set(r, dir.length() + 0.04, r);
    obj.quaternion.setFromUnitVectors(axis, dir.normalize());
    add(branches, shade ?? tint.setHex(0x594537));
  }
  function draw(t: Tree, l: number) {
    const { x, y, z, height: h, width: w, depth: d, color, lean, radius, species, seed } = t;
    if (species === 'grass') {
      for (let i = 0; i < 5; i++)
        limb(
          x,
          y - 0.08,
          z,
          x + 0.23 * Math.cos(i * 2),
          y + h * (0.35 + 0.12 * i),
          z + 0.2 * Math.sin(i * 2),
          0.046,
          color,
        );
      return;
    }
    const small = species === 'hedge',
      pine = species === 'pine';
    const base = y + h - d * 0.5;
    if (!small && l === 3) limb(x, y - 0.3, z, x + lean, base, z, radius * 0.74);
    if (!small && l < 3) {
      limb(x, y - 0.23, z, x + lean * 0.33, y + h * 0.43, z + 0.08, radius);
      limb(x + lean * 0.33, y + h * 0.43, z + 0.08, x + lean, base + d * 0.27, z, radius * 0.69);
    }
    const count = small ? 1 : l === 1 ? (quality > 1 ? 12 : 9) : l === 2 ? 5 : 1;
    for (let j = 0; j < count; j++) {
      const a = (seed % 61) + j * 2.4,
        k = (j + 0.5) / count,
        reach = count === 1 ? 0 : t.spread * (1 - k * 0.77);
      const u = x + lean + reach * Math.cos(a),
        v = base + (k - 0.5) * d * 0.68,
        b = z + reach * Math.sin(a);
      if (!small && l === 1) {
        const rootX = x + lean * (0.45 + 0.5 * k),
          rootY = v - h * (pine ? 0.053 : 0.18);
        limb(rootX, rootY, z, u, v, b, radius * (0.42 - 0.23 * k));
        limb((rootX + u) / 2, (rootY + v) / 2, (b + z) / 2, u - 0.32, v + 0.26, b + 0.22, radius * 0.18);
      }
      const size = count === 1 ? 1.16 : l === 1 ? 0.69 : 0.83;
      for (let i = 0; i < (l === 1 ? 3 : 2); i++) {
        obj.position.set(u, v, b);
        obj.rotation.set(i === 2 ? 1.24 : 0.38 * Math.sin(a), a + i * 1.57, 0.18 * Math.cos(a), 'YXZ');
        obj.scale.set(w * size, (i === 2 ? w : d) * size * (count === 1 ? 1 : pine ? 0.69 : 0.94), 1);
        add(leaves, tint.copy(color).multiplyScalar(0.79 + 0.74 * k + 0.08 * i));
      }
    }
  }
  let lastDensity = -1,
    lastRange = 0;
  const previous = new T.Matrix4(),
    projection = new T.Matrix4();
  return {
    group,
    plant(tree: Tree) {
      lastDensity = -1;
      trees.push({
        tree,
        bound: new T.Sphere(new T.Vector3(tree.x, tree.y + tree.height * 0.5, tree.z), tree.height * 1.12),
        level: 0,
      });
    },
    update(camera: T.PerspectiveCamera, frustum: T.Frustum, density: number, range: number) {
      if (
        previous.equals(camera.matrixWorld) &&
        projection.equals(camera.projectionMatrix) &&
        lastDensity === density &&
        lastRange === range
      )
        return;
      projection.copy(camera.projectionMatrix);
      previous.copy(camera.matrixWorld);
      lastDensity = density;
      lastRange = range;
      let change = false;
      for (const cell of trees) {
        const { tree: t, bound, level } = cell;
        const d = bound.center.distanceTo(camera.position);
        const scale = Math.max(0.9, density) * (0.91 + (t.seed & 31) / 170);
        const lod =
          t.species === 'grass' && d > 46
            ? 0
            : d > range * (0.94 + (t.seed & 15) * 0.004)
              ? 0
              : !frustum.intersectsSphere(bound) && d > 22
                ? 0
                : d < 38 * scale * (level === 1 ? 1.13 : 1)
                  ? 1
                  : d < 128 * scale * (level === 2 ? 1.13 : 1)
                    ? 2
                    : d < (t.height < 2 ? 220 : quality ? 1180 : 960) * scale
                      ? 3
                      : 0;
        if (lod !== level) {
          cell.level = lod;
          change = true;
        }
      }
      if (!change) return;
      leaves.count = branches.count = 0;
      for (let l = 1; l <= 3; l++) for (const cell of trees) if (cell.level === l) draw(cell.tree, l);
      for (const mesh of [leaves, branches]) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, mesh.count * attr.itemSize);
          attr.needsUpdate = true;
        }
      }
    },
  };
}
