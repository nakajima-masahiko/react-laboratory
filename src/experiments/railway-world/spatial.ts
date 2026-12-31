import * as T from 'three';

// Pack contiguous visible cells into the original draw. Rebuild only at a
// visibility or LOD transition, without allocating a draw call per cell.
export function spatial(mesh: T.InstancedMesh, foliage: boolean, city = false) {
  const cells = new Map<string, { box: T.Box3; limit: number; indices: number[]; visible: boolean }>();
  const matrix = new T.Matrix4(),
    extent = new T.Box3(),
    size = new T.Vector3(),
    center = new T.Vector3();
  mesh.geometry.computeBoundingBox();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    center.setFromMatrixPosition(matrix);
    size.setFromMatrixScale(matrix);
    const { x, y, z } = center;
    const minor = Math.max(Math.min(size.x, size.y), Math.min(size.z, Math.max(size.x, size.y)));
    // Distance in metres at a 600px focal length. Keep silhouettes and wires.
    let limit = Infinity;
    if (city) {
      if (Math.abs(size.y - 1.67) < 0.001 || Math.abs(size.y - 1.38) < 0.001) limit = 520;
      else if (minor < 0.35) limit = 172;
      else if (y < 0 && size.y < 0.4) limit = 440;
    } else if (foliage) {
      if (size.x < 1.1) limit = 54;
      else if (size.x < 3 && y > 0 && i % 3 === 1) limit = 157;
    } else if (Math.abs(y + 0.042) < 0.001) limit = 48;
    else if (y < 0 && size.y < 0.1 && size.z < 0.18 && size.x > 4 && y < -0.06) limit = 85;
    else if (Math.abs(y - 7.46) < 0.01 && size.x < 1.5 && size.y < 0.1) limit = 95;
    else if (Math.abs(y + 0.156) < 0.001 && size.z < 3) limit = 190;
    else if (Math.abs(y + 0.017) < 0.001 && size.x > 4) limit = 145;
    else if (Math.abs(y + 0.163) < 0.001 && size.z < 0.16) limit = 72;
    else if (y < 0 && size.y < 0.1 && size.z < 0.18 && size.x > 4) limit = 92;
    else if (y > 6.5 && y < 7.2 && size.x < 0.25) limit = 82;
    else if (z < -16 && minor < 0.22) limit = 98;
    else if (z < -20 && minor < 1.2 && Math.max(size.x, size.y, size.z) < 4) limit = 155;
    else if (y < 0.5 && minor < 0.09 && size.x < 0.3) limit = 72;
    const key = Math.floor(x / 25) + '/' + Math.floor(z / 26) + '/' + limit;
    let cell = cells.get(key);
    if (!cell) {
      cell = { box: new T.Box3(), indices: [], limit, visible: true };
      cells.set(key, cell);
    }
    cell.indices.push(i);
    cell.box.union(extent.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix));
  }
  mesh.computeBoundingSphere();
  const source = mesh.instanceMatrix.array.slice(),
    colors = mesh.instanceColor!.array.slice();
  const groups = Array.from(cells.values(), (cell) => ({ ...cell, box: cell.box.expandByScalar(0.35) }));
  mesh.matrixAutoUpdate = false;
  // Trains and sky keep moving during a fixed-camera shot. Visibility does not.
  const eye = new T.Matrix4(),
    lens = new T.Matrix4();
  let lastRange = -1,
    lastProjection = -1;
  return (camera: T.PerspectiveCamera, frustum: T.Frustum, projection: number, range = Infinity) => {
    if (
      lastRange === range &&
      lastProjection === projection &&
      eye.equals(camera.matrixWorld) &&
      lens.equals(camera.projectionMatrix)
    )
      return;
    eye.copy(camera.matrixWorld);
    lens.copy(camera.projectionMatrix);
    lastRange = range;
    lastProjection = projection;
    let changed = false;
    for (const cell of groups) {
      const d = cell.box.distanceToPoint(camera.position);
      const visible =
        d < Math.min(range, cell.limit * projection) * (cell.visible ? 1.12 : 1) &&
        (d < 33 || frustum.intersectsBox(cell.box));
      if (cell.visible !== visible) {
        changed = true;
        cell.visible = visible;
      }
    }
    if (!changed) return;
    let count = 0;
    for (const cell of groups)
      if (cell.visible)
        for (const i of cell.indices) {
          for (let k = 0; k < 16; k++) mesh.instanceMatrix.array[count * 16 + k] = source[i * 16 + k];
          for (let k = 0; k < 3; k++) mesh.instanceColor!.array[count * 3 + k] = colors[i * 3 + k];
          count++;
        }
    mesh.count = count;
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, count * attr.itemSize);
      attr.needsUpdate = true;
    }
  };
}
