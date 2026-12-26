import * as T from "three";
import { solvePose, BONES, type PoseInput, type V3 } from "./skier-pose";

// The full course's skier (#153, skeleton and IK): skis and boots, then
// bones placed joint to joint from solvePose, so thigh, shin, upper arm and
// forearm always meet at the knee and elbow. Trial pages keep their own
// skier in scene.ts, untouched.
export function skierRig(
  skier: T.Object3D,
  m: { jacket: T.Material; dark: T.Material; pine: T.Material; white: T.Material },
  box: T.BufferGeometry,
  sphere: T.BufferGeometry,
) {
  const mesh = (
    geo: T.BufferGeometry,
    mat: T.Material,
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
  ) => {
    const o = new T.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    parent.add(o);
    return o;
  };
  const skis = [-1, 1].map((side) => {
    const ski = new T.Group();
    ski.position.x = side * BONES.stance;
    skier.add(ski);
    mesh(box, m.dark, ski, 0, 0.06, 0, 0.15, 0.085, 2.05);
    mesh(box, m.jacket, ski, 0, 0.11, 0.65, 0.16, 0.045, 0.78);
    // Boot, up to just above the ankle.
    mesh(box, m.dark, ski, 0, 0.19, 0.02, 0.2, 0.22, 0.34);
    mesh(box, m.dark, ski, 0, 0.12, 1.1, 0.15, 0.05, 0.34).rotation.x = -0.5;
    return ski;
  });
  // A bone is a box stretched between two joints. Its depth axis follows
  // a reference direction (forward for legs, out for arms) so it does not
  // spin about its own length.
  const bone = (mat: T.Material, w: number, d: number, overlap: number) => {
    const o = mesh(box, mat, skier, 0, 0, 0, w, 1, d);
    return { o, w, d, overlap };
  };
  const yAxis = new T.Vector3(),
    xAxis = new T.Vector3(),
    zAxis = new T.Vector3(),
    basis = new T.Matrix4();
  const place = (b: ReturnType<typeof bone>, from: V3, to: V3, ref: V3) => {
    yAxis.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const length = yAxis.length();
    yAxis.normalize();
    zAxis.set(ref[0], ref[1], ref[2]);
    xAxis.crossVectors(yAxis, zAxis).normalize();
    zAxis.crossVectors(xAxis, yAxis).normalize();
    basis.makeBasis(xAxis, yAxis, zAxis);
    b.o.quaternion.setFromRotationMatrix(basis);
    b.o.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
    b.o.scale.set(b.w, length + b.overlap, b.d);
  };
  const legs = [0, 1].map(() => ({
    thigh: bone(m.pine, 0.23, 0.25, 0.1),
    shin: bone(m.dark, 0.19, 0.22, 0.1),
    knee: mesh(sphere, m.pine, skier, 0, 0, 0, 0.125, 0.125, 0.135),
  }));
  // Pelvis and trunk: groups in a chain, so the bend is passed on in stages.
  const pelvis = new T.Group();
  skier.add(pelvis);
  mesh(box, m.pine, pelvis, 0, 0.02, 0, 0.5, 0.22, 0.32);
  const body = new T.Group();
  body.position.y = BONES.lumbar;
  pelvis.add(body);
  mesh(box, m.jacket, body, 0, 0.13, 0, 0.58, 0.28, 0.38);
  const thorax = new T.Group();
  thorax.position.y = BONES.thorax;
  body.add(thorax);
  mesh(box, m.jacket, thorax, 0, 0.2, 0, 0.67, 0.42, 0.43);
  mesh(box, m.white, thorax, 0, 0.19, -0.222, 0.69, 0.078, 0.035);
  const head = new T.Group();
  head.position.y = BONES.head;
  thorax.add(head);
  mesh(sphere, m.white, head, 0, 0.17, 0.06, 0.269, 0.285, 0.27);
  mesh(box, m.dark, head, 0, 0.16, 0.2, 0.49, 0.143, 0.19);
  // Arms and poles hang in the skier's frame; hidden with the trunk in the
  // first-person view.
  const arms = new T.Group();
  skier.add(arms);
  const armBones = [0, 1].map(() => {
    const upper = bone(m.jacket, 0.2, 0.22, 0.12);
    const fore = bone(m.jacket, 0.17, 0.19, 0.06);
    const glove = mesh(box, m.dark, skier, 0, 0, 0, 0.17, 0.17, 0.19);
    const pole = bone(m.dark, 0.032, 0.032, 0);
    for (const o of [upper.o, fore.o, glove, pole.o]) arms.add(o);
    return { upper, fore, glove, pole };
  });
  function pose(input: PoseInput) {
    const p = solvePose(input);
    skis.forEach((s, i) => {
      s.rotation.z = p.ski.roll;
      s.rotation.y = p.ski.yaw[i];
    });
    p.legs.forEach((l, i) => {
      place(legs[i].thigh, l.hip, l.knee, l.forward);
      place(legs[i].shin, l.knee, l.ankle, l.forward);
      legs[i].knee.position.set(...l.knee);
    });
    pelvis.position.set(...p.pelvis.at);
    pelvis.rotation.set(p.pelvis.pitch, p.pelvis.yaw, p.pelvis.roll);
    body.rotation.set(p.lumbar.pitch, p.lumbar.yaw, p.lumbar.roll);
    thorax.rotation.set(p.thorax.pitch, p.thorax.yaw, p.thorax.roll);
    head.rotation.set(p.head.pitch, p.head.yaw, p.head.roll);
    p.arms.forEach((a, i) => {
      const b = armBones[i];
      place(b.upper, a.shoulder, a.elbow, a.out);
      place(b.fore, a.elbow, a.hand, a.out);
      b.glove.position.set(...a.hand);
      b.glove.quaternion.copy(b.fore.o.quaternion);
      place(b.pole, a.hand, a.tip, a.out);
    });
  }
  // The finish celebration: standing tall, arms and poles going up.
  const cheer = (rise: number, fist = 0) =>
    pose({
      lean: 0,
      flex: 0,
      tuck: 0,
      brake: 0,
      aloft: 0,
      camber: 0,
      plant: [0, 0],
      twist: 0,
      cheer: rise,
      fist,
    });
  return { skis, body, arms, head, poles: armBones.map((b) => b.pole.o), pose, cheer };
}
