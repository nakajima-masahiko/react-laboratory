import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paint } from './morning';
export function toolkit(quality: number) {
  const cube = new T.BoxGeometry(),
    round = quality === 0 ? cube : new RoundedBoxGeometry(1, 1, 1, 1, 0.14),
    ball = new T.SphereGeometry(0.5, 9, 7),
    wheel = new T.CylinderGeometry(0.5, 0.5, 1, 16).rotateX(Math.PI / 2);
  const matte = new T.MeshLambertMaterial(),
    steel =
      quality === 0
        ? matte
        : new T.MeshStandardMaterial({ metalness: 0.79, roughness: 0.28, envMapIntensity: 0.64 });
  const lit = new T.MeshBasicMaterial({ toneMapped: false }),
    glass = new T.MeshStandardMaterial({
      metalness: 0.32,
      roughness: 0.14,
      transparent: true,
      opacity: 0.53,
      depthWrite: false,
      envMapIntensity: 1.8,
    });
  const cabin = new T.MeshLambertMaterial();
  const hoop = new T.TorusGeometry(0.056, 0.011, 4, 12);
  function parts(interior = false) {
    const elements = new Map<T.Material, Map<T.BufferGeometry, { matrix: T.Matrix4; color: number }[]>>();
    const group = new T.Group();
    function add(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      color: number,
      mat: T.Material = interior ? cabin : matte,
      geometry: T.BufferGeometry = cube,
      tilt = 0,
      yaw = 0,
    ) {
      if (interior && mat === matte) mat = cabin;
      const shapes = elements.get(mat) ?? new Map();
      elements.set(mat, shapes);
      const entries = shapes.get(geometry) ?? [];
      shapes.set(geometry, entries);
      const matrix = new T.Matrix4()
        .makeRotationFromEuler(new T.Euler(0, yaw, tilt, 'YXZ'))
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z);
      entries.push({ matrix, color });
    }
    function finish() {
      for (const [mat, shapes] of elements)
        for (const [geo, entries] of shapes) {
          const mesh = new T.InstancedMesh(geo, mat, entries.length);
          entries.forEach((e, i) => {
            mesh.setMatrixAt(i, e.matrix);
            mesh.setColorAt(i, new T.Color(e.color));
          });
          mesh.castShadow = mat !== glass && mat !== lit && geo !== hoop;
          mesh.receiveShadow = mat !== lit;
          group.add(mesh);
        }
      return group;
    }
    return { add, finish, group };
  }
  function sign(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    const map = paint(768, 192, draw);
    return new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, toneMapped: false, side: T.DoubleSide }),
    );
  }
  return { cabin, cube, round, ball, wheel, hoop, steel, matte, glass, lit, parts, sign };
}
export type Kit = ReturnType<typeof toolkit>;
