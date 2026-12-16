import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  CELL,
  Descent,
  LENGTH,
  vertexHeight,
  height,
  type Input,
} from "./engine";
import { alpine as p } from "./palette";
export function mountDescent(
  host: HTMLDivElement,
  race: Descent,
  input: Input,
  update: () => void,
  fail: (message: string) => void,
  shouldAdvance: () => boolean = () => true,
) {
  const renderer = new T.WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance",
  });
  let resolution = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(resolution);
  renderer.setClearColor(p.sky);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.domElement.setAttribute(
    "aria-label",
    "白銀の雪山を滑降する3Dスキー場",
  );
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  scene.fog = new T.Fog(p.fog, 100, 680);
  const camera = new T.PerspectiveCamera(62, 1, 0.1, 1600);
  scene.add(new T.HemisphereLight(p.white, p.shadow, 2.2));
  const sun = new T.DirectionalLight(p.gold, 2.7);
  sun.position.set(-180, 300, 150);
  scene.add(sun);
  const materials: T.Material[] = [];
  const mat = (color: string) => {
    const m = new T.MeshLambertMaterial({
      color,
      flatShading: true,
    });
    materials.push(m);
    return m;
  };
  const snow = mat(p.snow),
    pine = mat(p.pine),
    bark = mat(p.bark),
    jacket = mat(p.coral),
    dark = mat(p.dark),
    white = mat(p.white),
    trailMat = mat(p.trail);
  // Explicit a/b/c, b/d/c triangles match engine.height's diagonal exactly.
  const positions: number[] = [],
    colors: number[] = [];
  const color = new T.Color();
  for (let z = -100; z < LENGTH + 300; z += CELL)
    for (let x = -400; x < 400; x += CELL) {
      for (const [dx, dz] of [
        [0, 0],
        [0, CELL],
        [CELL, 0],
        [CELL, 0],
        [0, CELL],
        [CELL, CELL],
      ]) {
        const xx = x + dx,
          zz = z + dz;
        positions.push(xx, vertexHeight(xx, zz, race.seed), zz);
        color.set(Math.abs(xx) > 100 ? p.shadow : p.snow);
        color.lerp(new T.Color(p.snow), Math.abs(xx) > 100 ? 0.52 : 0.15);
        colors.push(color.r, color.g, color.b);
      }
    }
  const terrain = new T.BufferGeometry();
  terrain.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  terrain.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  terrain.computeVertexNormals();
  const terrainMat = new T.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });
  materials.push(terrainMat);
  scene.add(new T.Mesh(terrain, terrainMat));
  const box = new T.BoxGeometry(1, 1, 1),
    cone = new T.ConeGeometry(1, 1, 7),
    sphere = new T.SphereGeometry(1, 12, 8);
  function mesh(
    g: T.BufferGeometry,
    m: T.Material,
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
  ) {
    const obj = new T.Mesh(g, m);
    obj.position.set(x, y, z);
    obj.scale.set(sx, sy, sz);
    parent.add(obj);
    return obj;
  }
  // Seeded scenery, no external assets, no random layout changes on retry.
  let seed = race.seed;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 330; i++) {
    const x = (random() < 0.5 ? -1 : 1) * (78 + random() * 180),
      z = random() * (LENGTH + 180) - 40,
      h = 5 + random() * 9;
    const tree = new T.Group();
    tree.position.set(x, height(x, z, race.seed), z);
    mesh(box, bark, tree, 0, h * 0.3, 0, 0.6, h * 0.6, 0.6);
    mesh(cone, pine, tree, 0, h * 0.65, 0, h * 0.3, h, h * 0.3);
    mesh(cone, snow, tree, 0, h * 0.79, 0, h * 0.24, h * 0.78, h * 0.24);
    scene.add(tree);
  }
  for (let i = 0; i < 18; i++) {
    const x = (i % 2 ? -1 : 1) * (300 + random() * 240),
      z = i * 145 - 100;
    mesh(
      cone,
      snow,
      scene,
      x,
      height(x, z, race.seed) - 50,
      z,
      200 + random() * 90,
      360 + random() * 260,
      220,
    );
  }
  // Piste markers remain outside the safe, unobstructed corridor.
  for (let z = 0; z <= LENGTH; z += 100)
    for (const x of [-68, 68]) {
      const y = height(x, z, race.seed);
      mesh(box, dark, scene, x, y + 1.2, z, 0.12, 2.4, 0.12);
      mesh(box, jacket, scene, x, y + 2.1, z, 0.65, 0.45, 0.08);
    }
  const finish = new T.Group();
  finish.position.set(0, height(0, LENGTH, race.seed), LENGTH);
  for (const x of [-34, 34]) mesh(box, jacket, finish, x, 6, 0, 0.7, 12, 0.7);
  mesh(box, dark, finish, 0, 11.5, 0, 69, 1.4, 0.4);
  for (let i = 0; i < 24; i++)
    mesh(
      box,
      i % 2 ? dark : white,
      finish,
      -33 + i * 2.85,
      11.5,
      -0.25,
      2.85,
      1.1,
      0.1,
    );
  scene.add(finish);
  // Batch immutable scenery by material: hundreds of trees cost only a few draw calls.
  scene.updateMatrixWorld(true);
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  const staticMeshes: T.Mesh[] = [];
  scene.traverse((o) => {
    if (o instanceof T.Mesh && o.geometry !== terrain) staticMeshes.push(o);
  });
  for (const m of staticMeshes) {
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const material = m.material as T.Material;
    const batch = batches.get(material) ?? [];
    batch.push(g);
    batches.set(material, batch);
    m.removeFromParent();
  }
  for (const [material, geometries] of batches) {
    const merged = mergeGeometries(geometries, false);
    if (merged) scene.add(new T.Mesh(merged, material));
    geometries.forEach((g) => g.dispose());
  }
  const skier = new T.Group();
  scene.add(skier);
  for (const x of [-0.3, 0.3]) {
    mesh(box, dark, skier, x, 0.09, 0, 0.16, 0.12, 2.1);
    mesh(box, jacket, skier, x, 0.16, 0.5, 0.17, 0.05, 0.7);
    mesh(box, dark, skier, x, 0.58, 0, 0.23, 0.85, 0.28);
    mesh(box, white, skier, x * 2.1, 1.28, 0.12, 0.21, 0.73, 0.25).rotation.z =
      x;
    mesh(box, dark, skier, x * 2.5, 0.65, -0.28, 0.04, 1.4, 0.04).rotation.x =
      -0.45;
  }
  mesh(box, jacket, skier, 0, 1.3, 0.05, 0.75, 0.82, 0.43);
  mesh(sphere, white, skier, 0, 1.98, 0.09, 0.29, 0.31, 0.29);
  mesh(box, dark, skier, 0, 2.01, 0.34, 0.45, 0.12, 0.08);
  // Ring buffer of ski tracks: bounded memory, reset on retry.
  const trackGeo = new T.PlaneGeometry(0.11, 2.3);
  trackGeo.rotateX(-Math.PI / 2);
  const tracks = new T.InstancedMesh(trackGeo, trailMat, 1400);
  tracks.count = 0;
  tracks.frustumCulled = false;
  scene.add(tracks);
  const dummy = new T.Object3D();
  let trackIndex = 0,
    lastZ = -100,
    previousTime = 0;
  let frame = 0,
    previous = performance.now(),
    hud = 0,
    disposed = false;
  const target = new T.Vector3(),
    cameraGoal = new T.Vector3();
  const resize = () => {
    const { width, height: h } = host.getBoundingClientRect();
    renderer.setSize(width, h, false);
    camera.aspect = width / Math.max(1, h);
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  camera.position.set(0, race.y + 8, -15);
  const lost = (e: Event) => {
    e.preventDefault();
    race.pause();
    fail("WebGL描画が中断しました。ページを再読み込みしてください。");
  };
  renderer.domElement.addEventListener("webglcontextlost", lost);
  let slowFrames = 0,
    qualityCheck = 0;
  function animate(now: number) {
    if (disposed) return;
    const dt = Math.max(0, (now - previous) / 1000);
    previous = now;
    if (dt > 0.045) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 8 && now - qualityCheck > 1500 && resolution > 0.5) {
      resolution = Math.max(0.5, resolution * 0.75);
      renderer.setPixelRatio(resolution);
      resize();
      slowFrames = 0;
      qualityCheck = now;
    }
    if (shouldAdvance()) race.advance(dt, input);
    if (race.time < previousTime) {
      tracks.count = 0;
      trackIndex = 0;
      lastZ = -100;
    }
    previousTime = race.time;
    skier.position.set(race.x, race.y + 0.12, race.z);
    skier.rotation.set(
      0.28 + (input.tuck ? 0.1 : 0),
      race.heading,
      -race.heading * 0.25,
    );
    if (race.phase === "skiing" && race.speed > 1 && race.z - lastZ > 1.5) {
      lastZ = race.z;
      for (const offset of [-0.3, 0.3]) {
        const x = race.x + Math.cos(race.heading) * offset,
          z = race.z - Math.sin(race.heading) * offset;
        dummy.position.set(x, height(x, z, race.seed) + 0.035, z);
        dummy.rotation.set(-0.28, race.heading, 0);
        dummy.updateMatrix();
        tracks.setMatrixAt(trackIndex++ % 1400, dummy.matrix);
      }
      tracks.count = Math.min(1400, trackIndex);
      tracks.instanceMatrix.needsUpdate = true;
    }
    cameraGoal.set(
      race.x - Math.sin(race.heading) * 5,
      race.y + 6.5,
      race.z - 12,
    );
    camera.position.lerp(cameraGoal, 1 - Math.exp(-Math.min(dt, 0.1) * 5));
    target.set(race.x + Math.sin(race.heading) * 6, race.y + 1.3, race.z + 18);
    camera.lookAt(target);
    renderer.render(scene, camera);
    if (now - hud > 100) {
      renderer.domElement.dataset.renderFps = (1 / Math.max(0.001, dt)).toFixed(
        1,
      );
      renderer.domElement.dataset.drawCalls = String(
        renderer.info.render.calls,
      );
      renderer.domElement.dataset.resolution = resolution.toFixed(2);
      update();
      hud = now;
    }
    frame = requestAnimationFrame(animate);
  }
  frame = requestAnimationFrame(animate);
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    renderer.domElement.removeEventListener("webglcontextlost", lost);
    const geometries = new Set<T.BufferGeometry>();
    scene.traverse((o) => {
      if (o instanceof T.Mesh) geometries.add(o.geometry);
    });
    geometries.forEach((g) => g.dispose());
    cone.dispose();
    box.dispose();
    sphere.dispose();
    materials.forEach((m) => m.dispose());
    tracks.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
