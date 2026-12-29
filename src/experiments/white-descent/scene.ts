import { adventure } from "./adventure";
import { cloudBank, fogRange, lamps, snowfall, snowLight } from "./weather-scene";
import type { Sight } from "./courses";
import type { Field } from "./field";
import { rivalScene, tag } from "./rival-scene";
import type { Replay } from "./replay";
import { AHEAD, sightAt, type FreeRide } from "./free-ride";
import { glitterScene } from "./glitter-scene";
import type { Highlights } from "./highlights";
import { buildSight } from "./sights-scene";
import { skierRig } from "./skier-rig";
import { Rhythm } from "./skier-rhythm";
import { ravine } from "./trial";
import { skies, skyBand, type Sky } from "./sky";
import { backdrop, skyline } from "./ridge";
import { effects, trialSnow } from "./trial";
import * as T from "three";
import {
  AutoQuality,
  levelSettings,
  type Level,
  type Quality,
} from "./quality";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  CELL,
  Descent,
  type Input,
} from "./engine";
import { boarderAt } from "./festival";
import { gridCells } from "./grid";
import { trapScenery } from "./traps-scene";
import { paintIce } from "./lake-scene";
import { auroraSky } from "./aurora-scene";
import { partyScene, type Party } from "./party-scene";
import { alpine as p } from "./palette";
import type { ReplayView } from "./camera";
import { offset, takeOver, type Orbit } from "./orbit";
import { gpuName, type PerfProbe } from "./perf";
export type SceneHooks = {
  // Read every frame, so a change applies without rebuilding the scene.
  camera?: () => ReplayView;
  quality?: () => Quality;
  // Whether the gates show (Free Ride and the lesson hide them).
  gates?: () => boolean;
  onFrame?: () => void;
  // Frame times and renderer counters for the performance probe (#152).
  probe?: PerfProbe;
  // The other skiers and the ghost (#153 phase 5).
  field?: Field;
  // Tricks and places to find in Free Ride (#153 phase 6).
  free?: FreeRide;
  // The crystals on the way and what else sparkles (highlights.ts).
  highlights?: Highlights;
  // The colour of the skier's jacket and skis.
  wear?: () => string;
  // A saved run (#154): it places the skier instead of the physics.
  replay?: Replay;
  // Where the free view stands; the other views leave their place in it.
  orbit?: Orbit;
  // Everyone's joy after a course that ends in a festival.
  party?: Party;
  // Filming (#154): pictures of this size, each drawn only when asked for, so
  // many seconds after the last. Nothing runs by itself.
  film?: {
    width: number;
    height: number;
    ready: (draw: (dt: number) => HTMLCanvasElement) => void;
  };
};
export function mountDescent(
  host: HTMLDivElement,
  race: Descent,
  input: Input,
  update: () => void,
  fail: (message: string) => void,
  shouldAdvance: () => boolean = () => true,
  sky?: Sky,
  hooks: SceneHooks = {},
) {
  const length = race.length;
  const fx = effects(race.trial?.variant);
  const renderer = new T.WebGLRenderer({
    // A film has fewer pixels than the screen, so its edges would show steps.
    antialias: Boolean(hooks.film),
    powerPreference: "high-performance",
  });
  if (hooks.probe) hooks.probe.renderer = gpuName(renderer.getContext());
  let resolution = hooks.film ? 1 : Math.min(devicePixelRatio, race.trial ? 1 : 1.5);
  renderer.setPixelRatio(resolution);
  renderer.setClearColor(p.sky);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.domElement.setAttribute(
    "aria-label",
    "白銀の雪山を滑降する3Dスキー場",
  );
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  // Each sky brings its own light and fog colour. Physics is untouched.
  const light = skies[sky ?? "classic"].light;
  // The condition the full course is skied in (#153). Clear changes nothing.
  const weather = race.trial ? "clear" : (race.course.hour ?? race.course.weather ?? "clear");
  const [fogNear, fogFar] = fogRange[weather];
  const glow = snowLight(weather, race.half, length);
  scene.fog = new T.Fog(light.fog, fogNear, race.trial ? 1130 : Math.min(680, fogFar));
  const camera = new T.PerspectiveCamera(62, 1, 0.1, 1600);
  scene.add(new T.HemisphereLight(...light.hemi));
  const sun = new T.DirectionalLight(...light.sun);
  sun.position.set(-180, light.elevation, 150);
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
  const color = new T.Color(),
    iceBlue = new T.Color("#4fa3cf"),
    cloudTop = new T.Color("#ffffff"),
    cloudFold = new T.Color("#b9cfe6");
  // Triangles too steep to hold snow, by number: only on a course's own mesh.
  const bare = new Set<number>();
  const rock = new T.Color(p.bark),
    deepIce = new T.Color("#2f86b8");
  function* squares() {
    for (let z = -100; z < length + 300; z += CELL)
      for (let x = -400; x < 400; x += CELL)
        yield [
          [x, z],
          [x + CELL, z],
          [x, z + CELL],
          [x + CELL, z + CELL],
        ] as const;
  }
  {
    // Under a bridge the bottom of its gorge shows, not the deck.
    const drawn = (!race.trial && race.course.bed) || race.terrain;
    for (const [a, b, c, d] of race.grid ? gridCells(race.grid) : squares()) {
      const [x, z] = a;
      if (
        race.playful &&
        z >= ravine.start &&
        z < ravine.end &&
        x >= -ravine.half &&
        x < ravine.half
      )
        continue;
      for (const [xx, zz] of [a, c, b, b, c, d]) {
        positions.push(xx, drawn(xx, zz, race.seed), zz);
        const surface = race.trial
          ? trialSnow(xx, zz, race.trial)
          : race.course.snow(xx, zz);
        color.set(
          Math.abs(xx) > race.half + 35
            ? p.shadow
            : surface === "ice"
              ? p.sky
              : surface === "powder"
                ? p.white
                : p.snow,
        );
        color.lerp(new T.Color(p.snow), Math.abs(xx) > race.half + 35 ? 0.52 : 0.15);
        if (!race.trial) {
          // Cooler snow toward the forest edge. Colour only.
          const edge = Math.min(1, Math.max(0, (Math.abs(xx) - race.half + 10) / 45));
          color.lerp(new T.Color(p.shadow), edge * 0.22);
        }
        if (!race.trial && race.course.shade)
          color.lerp(iceBlue, Math.min(1, race.course.shade(xx, zz) * 1.5) * 0.62);
        // Clear ice shows the water under it.
        if (!race.trial && surface === "ice" && race.course.lake?.(xx, zz)) color.lerp(deepIce, 0.5);
        if (!race.trial && race.course.clouds) {
          // The tops of the clouds catch the light, the folds stay blue.
          const out = Math.min(1, Math.max(0, (Math.abs(xx) - race.course.clouds - 15) / 30));
          const fold = 0.5 + 0.5 * Math.sin(xx * 0.05 + zz * 0.021) * Math.cos(zz * 0.033 - xx * 0.017);
          color.lerp(cloudFold.clone().lerp(cloudTop, fold), out);
        }
        if (!race.trial && race.course.ice) {
          // A wall of ice is bluest where it is steepest, in uneven bands.
          const w = race.course.ice(xx, zz);
          const band = 0.75 + 0.25 * Math.sin(w * 9 + zz * 0.07) * Math.cos(zz * 0.19);
          color.lerp(iceBlue, Math.min(1, 4 * w * (1 - w)) * band);
        }
        if (race.trial && Math.abs(xx) < 100) {
          const bank =
            surface === "powder" ? 0.3 : surface === "ice" ? 0.18 : 0.09;
          color.lerp(
            new T.Color(p.shadow),
            bank + 0.055 * Math.sin(xx * 0.23 + zz * 0.032) ** 2,
          );
        }
        if (weather === "clear") colors.push(color.r, color.g, color.b);
        else {
          const [r, g, b] = glow(xx, zz).lit;
          colors.push(color.r * r, color.g * g, color.b * b);
        }
      }
      // The walls of a pipe are of snow.
      if (race.grid && (race.trial || !race.course.pipe))
        for (let i = positions.length / 9 - 2; i < positions.length / 9; i++) {
          const v = positions.slice(i * 9, i * 9 + 9);
          const e = [v[3] - v[0], v[4] - v[1], v[5] - v[2]],
            f = [v[6] - v[0], v[7] - v[1], v[8] - v[2]];
          const nx = e[1] * f[2] - e[2] * f[1],
            ny = e[2] * f[0] - e[0] * f[2],
            nz = e[0] * f[1] - e[1] * f[0];
          if (Math.abs(ny) > 0.6 * Math.hypot(nx, ny, nz)) continue;
          // A cliff: bare rock or ice, each face a little lighter or darker.
          bare.add(i);
          const tone = race.course.cliff?.(v[0], v[2]) === "ice" ? deepIce : rock;
          for (let k = 0; k < 3; k++) {
            const [r, g, b] = glow(v[k * 3], v[k * 3 + 2]).lit;
            const shade = 0.8 + 0.3 * Math.abs(Math.sin(v[2] * 1.7 + i));
            colors[i * 9 + k * 3] = tone.r * shade * r;
            colors[i * 9 + k * 3 + 1] = tone.g * shade * g;
            colors[i * 9 + k * 3 + 2] = tone.b * shade * b;
          }
        }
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
  // Full course: each snow type gets its own surface texture, so the line
  // reads from the snow itself rather than from colour alone: groomed
  // corduroy on packed snow, long glossy streaks on ice and soft mottled
  // pillows in the powder. Overlays sit on the very same grid triangles
  // (polygon offset, no depth write) with a per-vertex alpha that fades
  // across the cell where the snow type changes; the terrain and its
  // height field are untouched.
  const surfaceTextures: T.CanvasTexture[] = [];
  if (!race.trial) {
    const texture = (
      w: number,
      h: number,
      draw: (ctx: CanvasRenderingContext2D) => void,
    ) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      draw(canvas.getContext("2d")!);
      const t = new T.CanvasTexture(canvas);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.magFilter = T.LinearFilter;
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      surfaceTextures.push(t);
      return t;
    };
    // Deterministic noise so every load draws the same snow.
    let state = 0x9e3779b9 ^ race.seed;
    const rand = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const corduroy = texture(16, 1, (ctx) => {
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = `rgba(110,150,175,${i % 4 === 0 ? 0.09 : i % 4 === 1 ? 0.035 : 0})`;
        ctx.fillRect(i, 0, 1, 1);
      }
    });
    const sheen = texture(64, 64, (ctx) => {
      // A pale glaze over the whole sheet, so the ice still reads far off
      // once the streaks blur together.
      ctx.fillStyle = "rgba(196,232,248,0.2)";
      ctx.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 40; i++) {
        const x = rand() * 64,
          w = 1 + rand() * 3.5,
          y = rand() * 64,
          h = 18 + rand() * 46;
        const bright = rand() < 0.62;
        const g = ctx.createLinearGradient(0, y, 0, y + h);
        const c = bright ? "255,255,255" : "40,92,128";
        const a = bright ? 0.32 + rand() * 0.34 : 0.12 + rand() * 0.1;
        g.addColorStop(0, `rgba(${c},0)`);
        g.addColorStop(0.5, `rgba(${c},${a})`);
        g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g;
        // Wrap vertically so the streaks tile without a seam.
        for (const dy of [-64, 0]) ctx.fillRect(x, y + dy, w, h);
      }
    });
    const pillows = texture(64, 64, (ctx) => {
      for (let i = 0; i < 34; i++) {
        const x = rand() * 64,
          y = rand() * 64,
          r = 5 + rand() * 9;
        for (const dx of [-64, 0, 64])
          for (const dy of [-64, 0, 64]) {
            // Lit top, shaded lower lip: a pillow of soft snow.
            const g = ctx.createRadialGradient(
              x + dx,
              y + dy - r * 0.3,
              r * 0.1,
              x + dx,
              y + dy,
              r,
            );
            g.addColorStop(0, "rgba(255,255,255,0.2)");
            g.addColorStop(0.62, "rgba(255,255,255,0)");
            g.addColorStop(0.82, "rgba(84,116,150,0.11)");
            g.addColorStop(1, "rgba(84,116,150,0)");
            ctx.fillStyle = g;
            ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
          }
      }
    });
    const layers: [string, T.Texture, number, number, number][] = [
      // surface, texture, metres per tile across, down, opacity
      ["packed", corduroy, 2.4, 40, 1],
      ["ice", sheen, 9, 30, 1],
      ["powder", pillows, 8, 8, 1],
    ];
    if (race.course.lake)
      layers[1] = ["ice", texture(512, 512, (ctx) => paintIce(ctx, 512, rand)), 30, 30, 1];
    const count = positions.length / 3;
    for (const [kind, map, across, down, opacity] of layers) {
      const strip: number[] = [],
        uv: number[] = [],
        tint: number[] = [];
      for (let i = 0; i < count; i += 3) {
        if (bare.has(i / 3)) continue;
        const alpha = [0, 1, 2].map((k) => {
          const j = (i + k) * 3;
          return Math.abs(positions[j]) > race.half + 35
            ? 0
            : race.course.snow(positions[j], positions[j + 2]) === kind
              ? 1
              : 0;
        });
        if (!alpha.some(Boolean)) continue;
        for (let k = 0; k < 3; k++) {
          const j = (i + k) * 3;
          strip.push(positions[j], positions[j + 1], positions[j + 2]);
          uv.push(positions[j] / across, positions[j + 2] / down);
          tint.push(...glow(positions[j], positions[j + 2]).flat, alpha[k]);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(strip, 3));
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.setAttribute("color", new T.Float32BufferAttribute(tint, 4));
      const m = new T.MeshBasicMaterial({
        map,
        opacity,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      materials.push(m);
      const overlay = new T.Mesh(g, m);
      overlay.userData.keep = true;
      overlay.userData.surface = kind;
      scene.add(overlay);
    }
  }
  const box = new T.BoxGeometry(1, 1, 1),
    cone = new T.ConeGeometry(1, 1, 7),
    sphere = new T.SphereGeometry(1, 12, 8),
    // Faceted rock with the same unit extent as the sphere it replaces, so
    // the drawn size still matches the collision radius and height.
    crag = new T.IcosahedronGeometry(1, 1),
    tuft = new T.IcosahedronGeometry(1, 0);
  const granite = mat("#5f6c72"),
    pillar = mat("#8cc9e4");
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
  // Banks of cloud along both sides, lapping at the edge of the mountain.
  let bank: T.InstancedMesh | undefined;
  if (!race.trial && race.course.clouds) {
    bank = cloudBank(length, race.course.clouds, weather, (x, z) => race.ground(x, z));
    materials.push(bank.material as T.Material);
    scene.add(bank);
  }
  // Seeded scenery, no external assets, no random layout changes on retry.
  let seed = race.seed;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const near = (s: Sight, x: number, z: number) => {
    const at = sightAt(s, race.half);
    return Math.abs(x - at.x) < 13 && Math.abs(z - at.z) < 13;
  };
  for (let i = 0; i < 330; i++) {
    const x = (random() < 0.5 ? -1 : 1) * (race.half + 13 + random() * 180),
      z = random() * (length + 180) - 40,
      h = 5 + random() * 9;
    // Nothing grows on the clouds.
    if (!race.trial && (race.course.clouds || race.course.treeless?.(z))) continue;
    // Nor out on a lake.
    if (!race.trial && race.course.lake?.(x, z)) continue;
    // Room for the places to find.
    if (!race.trial && race.course.sights.some((s) => near(s, x, z))) continue;
    const tree = new T.Group();
    tree.position.set(x, race.ground(x, z), z);
    const trunk = mesh(box, bark, tree, 0, h * 0.3, 0, 0.6, h * 0.6, 0.6);
    if (race.trial) {
      mesh(cone, pine, tree, 0, h * 0.65, 0, h * 0.3, h, h * 0.3);
      mesh(cone, snow, tree, 0, h * 0.79, 0, h * 0.24, h * 0.78, h * 0.24);
    } else {
      // Full course (#150): a fir of three snow-laden tiers. The width ratio
      // comes from the existing draw, so later seeded scenery is unchanged.
      const slim = 0.26 + ((h * 7.3) % 1) * 0.08;
      // Lite (#152): one tier and its cap, and only near the run.
      const near = Math.abs(x) < 170;
      if (!near) trunk.userData.detail = "full";
      if (near) {
        mesh(cone, pine, tree, 0, h * 0.55, 0, h * slim, h * 0.9, h * slim).userData.detail = "lite";
        mesh(cone, snow, tree, 0, h * 0.75, 0, h * slim * 0.7, h * 0.5, h * slim * 0.7).userData.detail = "lite";
      }
      for (const [y, w, t] of [
        [0.38, 1, 0.48],
        [0.62, 0.74, 0.42],
        [0.84, 0.46, 0.36],
      ]) {
        mesh(cone, pine, tree, 0, h * y, 0, h * slim * w, h * t, h * slim * w).userData.detail = "full";
        mesh(
          cone,
          snow,
          tree,
          0,
          h * (y + t * 0.16),
          0,
          h * slim * w * 0.82,
          h * t * 0.55,
          h * slim * w * 0.82,
        ).userData.detail = "full";
      }
    }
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
      race.ground(x, z) - 50,
      z,
      200 + random() * 90,
      360 + random() * 260,
      220,
    );
  }
  if (race.trial) {
    // Wind-scoured facets outside the run, with no decorative obstacles on it.
    for (let i = 0; i < 96; i++) {
      const x = (i % 2 ? 1 : -1) * (70 + random() * 30),
        z = random() * 460;
      const y = race.ground(x, z),
        h = 4 + random() * 9;
      mesh(cone, pine, scene, x, y + h * 0.39, z, h * 0.28, h, h * 0.28);
      mesh(cone, snow, scene, x, y + h * 0.6, z, h * 0.18, h * 0.62, h * 0.18);
    }
  }
  const birch =
    !race.trial && race.course.woods === "birch"
      ? { trunk: mat(p.birch), bough: mat(p.bough), frost: mat(p.frost) }
      : null;
  const outcrops: { parent: T.Object3D; z: number }[] = [];
  for (const o of race.obstacles) {
    // One that a bear shakes is drawn with the bear.
    // The rime stands in shrine-scene.ts.
    if (!race.trial && race.course.woods === "rime") continue;
    // Trolls, tents and towers of ice of the world tour (ids from 100 on)
    // stand in the scenes of their courses.
    if (!race.trial && race.course.world && o.id >= 100) continue;
    if (!race.trial && race.course.shakers?.some((s) => s.x === o.x && s.z === o.z)) continue;
    const parent = race.trial ? new T.Group() : scene;
    if (race.trial) outcrops.push({ parent, z: o.z });
    if (race.playful) {
      mesh(
        new T.CylinderGeometry(1, 1, 1, 10),
        bark,
        parent,
        o.x,
        o.base + o.height * 0.45,
        o.z,
        o.radius,
        o.height * 1.1,
        o.radius,
      );
      mesh(
        sphere,
        snow,
        parent,
        o.x,
        o.base + o.height * 0.91,
        o.z,
        o.radius * 0.98,
        o.height * 0.09,
        o.radius * 0.98,
      );
    } else if (o.type === "rock" && race.course.ice) {
      // A pillar of ice, leaning a little, with a splinter beside it.
      const turn = o.id * 1.7;
      const main = mesh(cone, pillar, scene, o.x, o.base + o.height * 0.42, o.z, o.radius, o.height * 1.25, o.radius);
      main.rotation.set(0.06 * Math.sin(turn), turn, 0.06 * Math.cos(turn));
      const chip = mesh(
        cone,
        pillar,
        scene,
        o.x + Math.cos(turn) * 0.7,
        o.base + o.height * 0.2,
        o.z + Math.sin(turn) * 0.7,
        o.radius * 0.6,
        o.height * 0.7,
        o.radius * 0.6,
      );
      chip.rotation.set(0.2 * Math.sin(turn), 0, -0.2 * Math.cos(turn));
      mesh(sphere, snow, scene, o.x, o.base, o.z, o.radius * 1.05, 0.5, o.radius * 1.05);
    } else if (o.type === "rock") {
      mesh(
        race.trial ? sphere : crag,
        race.trial ? bark : granite,
        parent,
        o.x,
        o.base,
        o.z,
        o.radius,
        o.height,
        o.radius,
      );
      mesh(
        sphere,
        snow,
        parent,
        o.x,
        o.base + o.height * 0.63,
        o.z,
        o.radius * 0.77,
        o.height * 0.4,
        o.radius * 0.77,
      );
    } else if (birch && o.height < 1) {
      // A birch that has come down across the way, snow along its back.
      const wide = o.radius * 3.4;
      mesh(box, birch.trunk, scene, o.x, o.base + 0.3, o.z, wide, 0.5, 0.5);
      for (const d of [-0.34, -0.1, 0.22, 0.4]) mesh(box, dark, scene, o.x + d * wide, o.base + 0.3, o.z, 0.12, 0.53, 0.53);
      mesh(box, white, scene, o.x, o.base + 0.58, o.z + 0.04, wide * 0.94, 0.12, 0.4);
    } else if (birch) {
      // A birch: a pale trunk with dark scars, bare boughs, and a thin crown
      // of frost one can see through between the trees.
      const turn = o.id * 2.4,
        tall = o.height * (0.9 + 0.25 * Math.abs(Math.sin(o.id * 5.1)));
      mesh(box, birch.trunk, scene, o.x, o.base + tall * 0.45, o.z, 0.34, tall * 0.95, 0.34).rotation.y = turn;
      for (let k = 0; k < 4; k++)
        mesh(box, dark, scene, o.x, o.base + 0.7 + k * 1.25 + (o.id % 3) * 0.2, o.z, 0.37, 0.1, 0.37).rotation.y = turn;
      for (let k = 0; k < 4; k++) {
        const a = turn + k * 2.1,
          h = tall * (0.5 + k * 0.11);
        const bough = mesh(box, birch.bough, scene, o.x + Math.cos(a) * 0.6, o.base + h + 0.45, o.z + Math.sin(a) * 0.6, 0.09, 1.7, 0.09);
        bough.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
        mesh(tuft, birch.frost, scene, o.x + Math.cos(a) * 1.05, o.base + h + 1, o.z + Math.sin(a) * 1.05, 0.6, 0.42, 0.6);
      }
      mesh(tuft, birch.frost, scene, o.x, o.base + tall, o.z, 0.7, 0.85, 0.7);
    } else {
      mesh(
        box,
        bark,
        parent,
        o.x,
        o.base + 1.5,
        o.z,
        o.radius * 1.6,
        4,
        o.radius * 1.6,
      );
      mesh(cone, pine, parent, o.x, o.base + 4.3, o.z, 1.8, 5.4, 1.8);
      mesh(cone, snow, parent, o.x, o.base + 5.1, o.z, 1.45, 4.2, 1.45);
    }
  }
  // A low boulder dead ahead hides behind the skier in the chase view, so
  // each carries a stake whose flag shows above the head. It stands inside
  // the rock's footprint, so nothing visible is passable.
  if (!race.trial)
    for (const o of race.obstacles)
      if (o.height < 1) {
        mesh(
          box,
          dark,
          scene,
          o.x,
          o.base + o.height + 1.2,
          o.z + 0.3,
          0.1,
          2.4,
          0.1,
        );
        mesh(
          box,
          jacket,
          scene,
          o.x + 0.38,
          o.base + o.height + 2.2,
          o.z + 0.3,
          0.7,
          0.42,
          0.06,
        );
      }
  // Full-course cracks (#150 phase 4a). The dark band covers exactly the
  // area that trips the skis; its blue rim and snow lips read as depth, and
  // tall poles at both ends show over the crest just before each one.
  if (!race.trial) {
    const rift = new T.MeshBasicMaterial({
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    materials.push(rift);
    const deep = new T.Color("#10314a"),
      rim = new T.Color("#79bfdc");
    for (const c of race.course.cracks) {
      const across = Math.round((c.right - c.left) / 1),
        rows = 6;
      const at: number[] = [],
        tint: number[] = [],
        index: number[] = [];
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= across; i++) {
          const x = c.left + ((c.right - c.left) * i) / across,
            z = c.start + ((c.end - c.start) * j) / rows;
          at.push(x, race.ground(x, z) + 0.03, z);
          // Ice blue at the lips, darkest in the middle.
          const v = 1 - Math.abs(j / rows - 0.5) * 2;
          const k = Math.min(1, v * 1.6) * (0.85 + 0.15 * Math.sin(i * 2.7));
          color.copy(rim).lerp(deep, k);
          tint.push(color.r, color.g, color.b);
        }
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < across; i++) {
          const a = j * (across + 1) + i,
            b = a + 1,
            d = a + across + 1,
            e = d + 1;
          index.push(a, d, b, b, d, e);
        }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
      g.setIndex(index);
      // With its own mesh the crack is really there: no painted band.
      if (race.grid) g.dispose();
      else scene.add(new T.Mesh(g, rift));
      // On a bridge the planks are missing, and nothing stands beside it.
      if (race.course.bridges?.some((b) => c.start > b.start && c.end < b.end)) continue;
      // Tall poles at both ends, and a matching pair on the crest before
      // it: the gap between them is the crack's width.
      for (const x of [c.left - 0.7, c.right + 0.7])
        for (const [z, tall] of [
          [(c.start + c.end) / 2, 3.6],
          [c.start - 16, 2.6],
        ]) {
          const y = race.ground(x, z);
          mesh(box, dark, scene, x, y + tall / 2, z, 0.14, tall, 0.14);
          mesh(box, jacket, scene, x, y + tall - 0.3, z, 1.1, 0.55, 0.08);
          mesh(box, white, scene, x, y + tall - 0.75, z, 1.1, 0.35, 0.08);
        }
    }
  }
  // Stakes along every edge with a drop beside it: coral beside the narrow
  // way, blue beside the wide one. They stand on the last of the snow.
  const wide = race.trial || !race.course.narrows ? dark : mat(p.zenith);
  for (const n of (!race.trial && race.course.narrows) || [])
    for (const l of n.ledges)
      // The ropes of a bridge are its edges.
      if (l.kind === "wide" || !race.course.bridges)
      for (let z = n.start + 1; z < n.end; z += 14)
        for (const [x, into] of [
          [l.left(z), 0.35],
          [l.right(z), -0.35],
        ]) {
          // None where the snow goes on, as on a rung.
          if (Math.abs(x) > race.half || !race.overDrop(x - into, z)) continue;
          const y = race.ground(x + into, z);
          mesh(box, dark, scene, x + into, y + 0.6, z, 0.09, 1.2, 0.09);
          mesh(box, l.kind === "wide" ? wide : jacket, scene, x + into, y + 1.05, z, 0.42, 0.3, 0.06);
        }
  // Piste markers remain outside the safe, unobstructed corridor.
  for (let z = 0; z <= length; z += 100)
    for (const x of [-race.half - 3, race.half + 3]) {
      if (race.overDrop(x, z)) continue;
      const y = race.ground(x, z);
      mesh(box, dark, scene, x, y + 1.2, z, 0.12, 2.4, 0.12);
      mesh(box, jacket, scene, x, y + 2.1, z, 0.65, 0.45, 0.08);
    }
  // Kickers (#153): a short flagged stake each side of the lifted row, so
  // the jump reads before the skier reaches it. Scenery only.
  for (const z of race.course.kickers)
    for (const x of [-1, 1].map((s) => s * (race.course.kickerHalf ?? 31))) {
      const y = race.ground(x, z);
      mesh(box, dark, scene, x, y + 0.9, z, 0.1, 1.8, 0.1);
      mesh(box, jacket, scene, x - Math.sign(x) * 0.45, y + 1.6, z, 0.8, 0.32, 0.06);
    }
  // The same, smaller, beside each ramp.
  for (const { x: middle, z, half } of race.course.ramps ?? [])
    for (const side of [-1, 1]) {
      const x = middle + side * (half + 0.4),
        y = race.ground(x, z);
      mesh(box, dark, scene, x, y + 0.7, z, 0.1, 1.4, 0.1);
      mesh(box, jacket, scene, x - side * 0.35, y + 1.2, z, 0.62, 0.28, 0.06);
    }
  // Take-off marks (#153): a low blue stake each side of the rocks the fast
  // line jumps, where the jump should start. Scenery only.
  const takeoffs = race.course.routes?.jumps ?? [];
  const blueMark = takeoffs.length ? mat(p.zenith) : dark;
  for (const z of takeoffs) {
    const low = race.obstacles.filter(
      (o) => o.height < 1 && o.z > z && o.z < z + 20,
    );
    if (!low.length) continue;
    const xs = low.map((o) => o.x);
    for (const x of [Math.min(...xs) - 1.6, Math.max(...xs) + 1.6]) {
      const y = race.ground(x, z);
      mesh(box, dark, scene, x, y + 0.45, z, 0.08, 0.9, 0.08);
      mesh(box, blueMark, scene, x, y + 0.85, z, 0.5, 0.22, 0.05);
    }
  }
  // Full-course gates (#151): a pole on each side with its panel turned
  // inward, alternating coral and deep blue like giant-slalom gates. The
  // gap between the panels is exactly the scored opening.
  const gateGroup = new T.Group();
  scene.add(gateGroup);
  if (!race.trial) {
    const blue = mat(p.zenith);
    // Blue panels would turn black in the low light.
    if (weather === "night" || weather === "dusk") {
      blue.emissive.set(p.zenith);
      blue.emissiveIntensity = weather === "night" ? 1.6 : 0.6;
    }
    race.course.gates.forEach((g, i) => {
      const flag = i % 2 ? blue : jacket;
      for (const side of [-1, 1]) {
        const x = g.x + side * g.half,
          y = race.ground(x, g.z);
        mesh(box, dark, gateGroup, x, y + 1.3, g.z, 0.1, 2.6, 0.1);
        mesh(box, flag, gateGroup, x - side * 0.7, y + 1.95, g.z, 1.3, 1.05, 0.05);
      }
    });
  }
  if (!race.trial) {
    const gold = mat(p.gold);
    gold.emissive.set(p.gold);
    gold.emissiveIntensity = weather === "night" || weather === "dusk" ? 0.9 : 0.25;
    for (const s of race.course.sights) {
      const { x, z } = sightAt(s, race.half);
      buildSight(
        s,
        { x, y: race.ground(x, z), z },
        (g, m, ...at) => mesh(g, m, scene, ...at),
        { box, cone, ball: sphere, rock: crag },
        { wood: bark, dark, red: jacket, snow, gold, stone: granite },
      );
    }
  }
  if (weather === "night") {
    // Coloured gear and flags stay readable between the floodlights.
    for (const m of [jacket, white]) {
      m.emissive.copy(m.color);
      m.emissiveIntensity = 0.28;
    }
    const bulb = new T.MeshBasicMaterial({ color: "#fff3d2", fog: false });
    materials.push(bulb);
    for (const { x, z } of lamps(race.half, length)) {
      const y = race.ground(x, z);
      mesh(box, dark, scene, x, y + 6.5, z, 0.28, 13, 0.28);
      mesh(box, bulb, scene, x - Math.sign(x) * 0.9, y + 13, z, 2.2, 0.55, 0.9);
    }
  }
  // The skier's own colour, apart from that of the flags.
  const suit = race.trial ? jacket : mat(p.coral);
  if (weather === "night" && !race.trial) {
    suit.emissive.copy(suit.color);
    suit.emissiveIntensity = 0.28;
  }
  const flakes = weather === "snowfall" ? snowfall(race.seed) : null;
  const finish = new T.Group();
  finish.position.set(0, race.ground(0, length), length);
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
  if (race.trial) finish.scale.x = 2;
  if (race.playful) {
    for (let i = -32; i <= 32; i += 4)
      mesh(box, i % 8 ? jacket : white, finish, i, 7, 0, 4, 1.8, 0.23);
  }
  scene.add(finish);
  // Batch immutable scenery by material: hundreds of trees cost only a few draw calls.
  scene.updateMatrixWorld(true);
  // Full-course scenery tagged "full" or "lite" (#152) batches apart, so a
  // quality level shows one set or the other.
  const batches = new Map<string, { material: T.Material; detail: string; geometries: T.BufferGeometry[] }>();
  const detailMeshes: { detail: string; mesh: T.Mesh }[] = [];
  const staticMeshes: T.Mesh[] = [];
  scene.traverse((o) => {
    if (o instanceof T.Mesh && o.geometry !== terrain && !o.userData.keep)
      staticMeshes.push(o);
  });
  for (const m of staticMeshes) {
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const material = m.material as T.Material;
    const detail = String(m.userData.detail ?? "");
    // Shapes with and without an index cannot share a batch.
    const key = material.uuid + detail + (g.index ? "" : "-plain");
    const batch = batches.get(key) ?? { material, detail, geometries: [] };
    batch.geometries.push(g);
    batches.set(key, batch);
    m.removeFromParent();
  }
  for (const { material, detail, geometries } of batches.values()) {
    const merged = mergeGeometries(geometries, false);
    if (merged) {
      const batched = new T.Mesh(merged, material);
      scene.add(batched);
      if (detail) {
        detailMeshes.push({ detail, mesh: batched });
        batched.visible = detail === "full";
      }
    }
    geometries.forEach((g) => g.dispose());
  }
  // This clip-space mesh must keep its culling and depth order. Static
  // batching above reconstructs world meshes and loses those flags.
  const band = sky && skyBand(sky);
  if (band) {
    renderer.setClearColor(light.fog);
    scene.add(band.mesh);
  }
  if (flakes) scene.add(flakes.points);
  for (const { parent } of outcrops) scene.add(parent);
  if (race.trial) {
    const ridge = backdrop(race, random);
    scene.add(ridge);
    materials.push(ridge.material);
  }
  // Full course: a distant skyline that travels with the skier. Its own
  // seeded generator keeps the course scenery above unchanged.
  let skylineSeed = race.seed ^ 0x5f3759df;
  const far = race.trial
    ? null
    : skyline(() => {
        skylineSeed = (Math.imul(skylineSeed, 1664525) + 1013904223) >>> 0;
        return skylineSeed / 4294967296;
      }, light.fog, weather === "clear" ? 1 : weather === "dusk" ? 0.6 : 0.12);
  // Falling snow hides the distant ridges altogether; on the world
  // tour one peak stands alone, drawn with the rest of its course.
  if (far && !flakes && !race.course.world) {
    scene.add(far);
    materials.push(far.material);
  }
  // The full course shares the fox and the finish celebration (#150).
  const animatePlay = race.playful
    ? adventure(scene, race, materials)
    : race.trial
      ? null
      : adventure(scene, race, materials, true);
  const animateTraps = trapScenery(scene, race, materials);
  const skier = new T.Group();
  scene.add(skier);
  // Full course: a jointed skier solved by IK (#153). Trial pages keep the
  // original block skier below, so their records stay comparable.
  const rig = race.trial ? null : skierRig(skier, { jacket: suit, dark, pine, white }, box, sphere);
  const body = rig ? rig.body : new T.Group();
  if (!rig) skier.add(body);
  const legs = (rig ? [] : [-1, 1]).map((side) => {
    const x = side * 0.245;
    const ski = new T.Group();
    ski.position.x = x;
    skier.add(ski);
    mesh(box, dark, ski, 0, 0.06, 0, 0.15, 0.085, 2.05);
    mesh(box, jacket, ski, 0, 0.11, 0.65, 0.16, 0.045, 0.78);
    mesh(box, dark, ski, 0, 0.2, 0, 0.21, 0.23, 0.37);
    const shin = mesh(box, dark, skier, x, 0.45, 0, 0.2, 0.49, 0.24);
    const thigh = mesh(box, pine, skier, x, 0.8, 0, 0.24, 0.53, 0.26);
    mesh(
      box,
      jacket,
      body,
      side * 0.405,
      0.39,
      0.04,
      0.21,
      0.48,
      0.25,
    ).rotation.z = side * 0.4;
    mesh(
      box,
      dark,
      body,
      side * 0.53,
      0.21,
      0.19,
      0.18,
      0.37,
      0.19,
    ).rotation.x = -1.12;
    const pole = mesh(
      box,
      dark,
      body,
      side * 0.56,
      -0.22,
      -0.14,
      0.032,
      1.48,
      0.032,
    );
    pole.rotation.x = 0.79;
    // Full course: upturned ski tips (#150 phase 5).
    if (!race.trial)
      mesh(box, dark, ski, 0, 0.12, 1.1, 0.15, 0.05, 0.34).rotation.x = -0.5;
    return { ski, shin, thigh, pole, side };
  });
  if (!rig) {
    mesh(box, jacket, body, 0, 0.34, 0, 0.67, 0.7, 0.43);
    mesh(box, white, body, 0, 0.49, -0.222, 0.69, 0.078, 0.035);
    mesh(sphere, white, body, 0, 0.87, 0.08, 0.269, 0.285, 0.27);
    mesh(
      box,
      dark,
      body,
      0,
      0.86,
      race.playful ? 0.286 : 0.22,
      0.49,
      0.143,
      0.19,
    );
  }
  const skis = rig ? rig.skis : legs.map((l) => l.ski);
  const dust = fx.powder
    ? new T.MeshBasicMaterial({
        color: p.white,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    : white;
  if (fx.powder) materials.push(dust);
  // Full course: spray follows the snow type (#150). Trial pages keep their
  // fixed counts, which the blind-trial records rely on.
  const sprayMax = fx.powder ? 172 : race.trial ? 44 : 72;
  const spray = new T.InstancedMesh(sphere, dust, sprayMax);
  spray.frustumCulled = false;
  skier.add(spray);
  // Keep the skier visible above the snow in flight.
  const northern = !race.trial && race.course.pipe ? auroraSky(scene, race, materials) : null;
  const shadow = mesh(sphere, trailMat, scene, 0, 0, 0, 0.58, 0.015, 1.12);
  // Ring buffer of ski tracks: bounded memory, reset on retry.
  const trackGeo = new T.PlaneGeometry(0.11, 2.3);
  trackGeo.rotateX(-Math.PI / 2);
  const tracks = new T.InstancedMesh(trackGeo, trailMat, 1400);
  tracks.count = 0;
  tracks.frustumCulled = false;
  scene.add(tracks);
  // Signs over the places to find, in Free Ride only.
  const signs = (hooks.free ? race.course.sights : []).map((s) => {
    const { x, z } = sightAt(s, race.half);
    const y = race.ground(x, z) + 12.5;
    const make = (text: string, colour: string) => {
      const sign = tag(text, colour);
      sign.position.set(x, y, z);
      sign.visible = false;
      scene.add(sign);
      return sign;
    };
    return { id: s.id, z, unknown: make("？", p.coral), known: make(s.name, "#2e9d62") };
  });
  const others = hooks.field
    ? rivalScene(scene, race, hooks.field, { box, sphere }, weather === "night" ? 0.28 : 0)
    : null;
  const glitter = race.trial ? null : glitterScene(scene, race, hooks.highlights ?? null, weather === "night");
  let worn = "";
  // How far the last landing still presses the camera down (m).
  let press = 0;
  const dummy = new T.Object3D();
  let trackIndex = 0,
    lastZ = -100,
    previousTime = 0;
  let rhythm = new Rhythm();
  let frame = 0,
    previous = performance.now(),
    hud = 0,
    disposed = false;
  const target = new T.Vector3(),
    cameraGoal = new T.Vector3();
  let compact = false,
    short = false;
  const resize = () => {
    const { width, height: h } = hooks.film ?? host.getBoundingClientRect();
    renderer.setSize(width, h, false);
    camera.aspect = Math.max(1, width) / Math.max(1, h);
    compact = camera.aspect < 0.84 && h < 710;
    short = h < 500;
    band?.paint(camera.aspect);
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  camera.position.set(0, race.y + 8, -15);
  const lost = (e: Event) => {
    e.preventDefault();
    race.pause();
    // #152: wait for the browser to give the context back (it re-uploads
    // every geometry and texture on the next render); the run stays
    // paused until the player resumes it.
    contextLost = true;
    fail(
      "描画が一時的に中断しました。復帰を待っています。戻らないときはページを再読み込みしてください。",
    );
    update();
  };
  const restored = () => {
    contextLost = false;
    previous = performance.now();
    fail("");
    update();
  };
  let contextLost = false;
  renderer.domElement.addEventListener("webglcontextlost", lost);
  renderer.domElement.addEventListener("webglcontextrestored", restored);
  let followYaw = 0;
  let gaze = 0;
  const celebrate =
    rig && hooks.party && race.course.pipe
      ? partyScene(scene, race, { group: skier, head: rig.head, poles: rig.poles, skis, cheer: rig.cheer }, shadow, hooks.party, materials)
      : null;
  const flyers = ((!race.trial && race.course.comers) || []).filter((o) => o.kind === "boarder").filter((o) => o.who === "leopard");
  // Full course: the chosen graphics quality, applied live (#150). Auto
  // (#152) moves along the levels on frame times; a fixed choice stays.
  let quality: Quality | undefined;
  let level: Level | undefined;
  let auto: AutoQuality | null = null;
  let sprayShare = 1;
  function applyLevel(next: Level, scale = 1) {
    const set = levelSettings[next];
    level = next;
    resolution = hooks.film ? 1 : Math.min(devicePixelRatio, set.dpr) * scale;
    renderer.setPixelRatio(resolution);
    resize();
    (scene.fog as T.Fog).far = Math.min(set.fog, fogFar);
    sprayShare = set.spray;
    for (const { detail, mesh } of detailMeshes)
      mesh.visible = (detail === "lite") === set.lite;
  }
  // A hidden tab draws nothing (#152): the loop stops and starts again,
  // without a time jump, when the tab is shown.
  const visibility = () => {
    if (disposed || document.hidden || frame || hooks.film) return;
    previous = performance.now();
    frame = requestAnimationFrame(animate);
  };
  document.addEventListener("visibilitychange", visibility);
  function animate(now: number) {
    frame = 0;
    if (disposed || (document.hidden && !hooks.film)) return;
    const dt = Math.max(0, (now - previous) / 1000);
    previous = now;
    hooks.probe?.push(dt * 1000);
    if (!race.trial) {
      const q = hooks.quality?.() ?? "auto";
      if (q !== quality) {
        quality = q;
        // Auto starts from the level in use, so switching to it is calm.
        auto = q === "auto" ? new AutoQuality(level ?? "balanced") : null;
        applyLevel(auto ? auto.level : (q as Level), 1);
      } else if (auto?.frame(dt * 1000, now)) applyLevel(auto.level, auto.scale);
    }
    if (hooks.replay) hooks.replay.advance(Math.min(dt, 0.1));
    else if (shouldAdvance()) race.advance(dt, input);
    if (race.time < previousTime) {
      tracks.count = 0;
      trackIndex = 0;
      lastZ = -100;
      rhythm = new Rhythm();
      glitter?.clear();
      press = 0;
    }
    const runDt = Math.max(0, race.time - previousTime);
    previousTime = race.time;
    const low = race.options.lowMotion;
    const wear = hooks.wear?.() ?? p.coral;
    if (wear !== worn && !race.trial) {
      worn = wear;
      suit.color.set(wear);
      if (weather === "night") suit.emissive.set(wear);
    }
    const landed = glitter?.update(runDt, low, sprayShare) ?? 0;
    press = low ? 0 : Math.max(press * Math.exp(-runDt * 7), landed > 2 ? landed * 0.055 : 0);
    const pitch = Math.atan(
      (race.ground(race.x, race.z - 0.5) -
        race.ground(race.x, race.z + 0.5)) *
        Math.cos(race.heading),
    );
    const lean = race.edgeAngle * Math.min(1, race.speed / 9);
    const flex =
      (input.tuck ? 0.25 : 0) +
      Math.abs(lean) * 0.23 +
      (race.grounded ? 0 : 0.22);
    const fallen = race.fallRemaining > 0;
    skier.position.set(race.x, race.y + 0.065, race.z);
    // The run falls away ahead; anchor the skyline to the snow about 900 m
    // down the fall line so it stays a low band on the horizon.
    far?.position.set(0, race.ground(0, race.z) - 260, race.z);
    skier.rotation.set(
      race.grounded ? pitch : 0.28 + race.airPitch,
      race.heading,
      fallen ? 1.42 : 0,
      "YXZ",
    );
    // Full course: the skis lie flat on a side slope while the body stays
    // upright, so the knees take the angle (#150 phase 5).
    let camber = 0;
    if (!race.trial && race.grounded && !fallen) {
      const n = race.surface(race.x, race.z).normal;
      // Rise of the snow along the skier's local +x, from the exact normal.
      camber = Math.atan2(
        n.z * Math.sin(race.heading) - n.x * Math.cos(race.heading),
        n.y,
      );
    }
    if (rig) {
      // On the run's own clock, so a pause freezes the pose.
      const pose = rhythm.update(
          {
            lean,
            heading: race.heading,
            speed: race.speed,
            grounded: race.grounded,
            height: race.y - race.ground(race.x, race.z),
            airTime: race.airTime,
            fallen,
            tuck: input.tuck,
            brake: input.brake,
            camber,
            lowMotion: low,
          },
          runDt,
        );
      // Free Ride: the turn and the poses of a trick, over the usual ones.
      const trick = hooks.free?.on ? hooks.free.judge : hooks.replay?.trick;
      if (trick) {
        const { grab, spread, spin } = trick;
        skier.rotation.y += spin;
        pose.flex += (1 - pose.flex) * grab;
        pose.tuck += (0.15 - pose.tuck) * grab;
        pose.flex += (-0.05 - pose.flex) * spread;
        pose.brake += (2.6 - pose.brake) * spread;
        // Facing the way it goes would undo the turn.
        pose.twist *= 1 - Math.max(grab, spread);
      }
      rig.pose(pose);
    } else {
      body.position.set(lean * 0.31, 1.04 - flex * 0.56, -flex * 0.34);
      body.rotation.set(0.22 + flex * 0.85, -lean * 0.23, -lean * 0.32);
    }
    for (const { ski, shin, thigh } of legs) {
      ski.rotation.z = -lean * 0.66 + camber;
      ski.rotation.y =
        input.brake && race.grounded ? -ski.position.x * 0.95 : 0;
      shin.rotation.x = 0.24 + flex * 0.8;
      shin.rotation.z = thigh.rotation.z = -lean * 0.39;
      shin.position.set(ski.position.x + lean * 0.08, 0.43, 0.08 + flex * 0.13);
      thigh.rotation.x = -0.28 - flex;
      thigh.position.set(
        ski.position.x + lean * 0.23,
        0.82 - flex * 0.17,
        0.08 + flex * 0.09,
      );
    }
    shadow.position.set(
      race.x,
      race.ground(race.x, race.z) + 0.045,
      race.z,
    );
    // Down in a pit there is none.
    shadow.visible = race.y > shadow.position.y - 0.5;
    shadow.rotation.set(pitch, race.heading, 0, "YXZ");
    const plume =
      (input.brake ? 1 : Math.abs(lean) * 0.68 + Math.abs(race.slipAngle)) *
      Math.min(1, race.speed / 13);
    const snowKind = race.trial
      ? 1
      : race.snow === "powder"
        ? 1.6
        : race.snow === "ice"
          ? 0.45
          : 1;
    const grain = race.trial
      ? 1
      : race.snow === "powder"
        ? 1.25
        : race.snow === "ice"
          ? 0.6
          : 1;
    spray.count =
      low || !race.grounded
        ? 0
        : Math.min(
            Math.floor(sprayMax * sprayShare),
            Math.floor(
              Math.min(1, plume * (fx.powder ? 1.45 : 1)) *
                (fx.powder ? 172 : 44) *
                snowKind,
            ),
          );
    for (let i = 0; i < spray.count; i++) {
      const u = (race.time * 1.9 + i * 0.618) % 1;
      const side = input.brake ? (i % 2 ? 1 : -1) : -Math.sign(lean);
      dummy.position.set(
        side *
          (0.23 + u * (1 + (i % 5) * 0.35)) *
          (fx.powder ? 1.24 + 0.25 * Math.sin(i * 247) : 1),
        0.13 + u * (1 - u) * (2 + (i % 7) * 0.6),
        -0.65 - u * (fx.powder ? 3 + race.speed * 0.092 : 3.5),
      );
      dummy.scale.setScalar(
        (1 - u) * (0.055 + 0.024 * (i % 4)) * (fx.powder ? 0.74 : 1) * grain,
      );
      dummy.updateMatrix();
      spray.setMatrixAt(i, dummy.matrix);
    }
    dummy.scale.setScalar(1);
    if (spray.count) spray.instanceMatrix.needsUpdate = true;
    if (
      race.grounded &&
      race.phase === "skiing" &&
      race.speed > 1 &&
      race.z - lastZ > 0.95
    ) {
      lastZ = race.z;
      for (const offset of [-0.3, 0.3]) {
        const x = race.x + Math.cos(race.heading) * offset,
          z = race.z - Math.sin(race.heading) * offset;
        dummy.position.set(x, race.ground(x, z) + 0.045, z);
        dummy.rotation.set(pitch, race.travelHeading, 0, "YXZ");
        dummy.updateMatrix();
        tracks.setMatrixAt(trackIndex++ % 1400, dummy.matrix);
      }
      tracks.count = Math.min(1400, trackIndex);
      tracks.instanceMatrix.needsUpdate = true;
    }
    const mode: ReplayView = race.trial
      ? "chase"
      : (hooks.camera?.() ?? "chase");
    const blend = shouldAdvance()
      ? 1 - Math.exp(-Math.min(dt, 0.1) * race.pace * (mode === "first" ? 10 : 6))
      : 1;
    // How closely each view turns with the skis. First person always follows.
    const follow =
      mode === "first"
        ? 1
        : low
          ? 0
          : { chase: 0.76, action: 0.92, drone: 0.4, left: 0, right: 0, free: 0 }[mode];
    followYaw += (race.travelHeading * follow - followYaw) * blend;
    // A faster pace also looks it, up to a lens that is still a lens.
    const felt = Math.max(race.speed, Math.min(36, race.speed * Math.sqrt(race.pace)));
    const rush =
      (fx.camera || mode === "action") && !low
        ? Math.pow(felt / 28, 2)
        : 0;
    const beside = mode === "left" || mode === "right";
    const fov =
      mode === "first"
        ? low
          ? 68
          : 70 + felt * 0.36
        : mode === "drone" || mode === "free"
          ? 50
          : beside
            ? 42
          : low
            ? 62
            : 55 + felt * 0.56 + 7 * rush;
    if (Math.abs(camera.fov - fov) > 0.025) {
      camera.fov += blend * (fov - camera.fov);
      camera.updateProjectionMatrix();
    }
    const dx = Math.sin(followYaw),
      dz = Math.cos(followYaw);
    // Over a drop the camera stays at the height of the edge.
    const base = race.rim(race.x, race.z);
    // The middle the free view turns round.
    const middle = base + 0.9 + (race.y - base) * 0.65;
    // On a phone held sideways the controls cover the lower third.
    const lift = short ? 0.9 : 0;
    // An eye that far to the side sees over any snow in between: a ridge, or
    // the foot of a wall.
    const over = (ox: number, oz: number, eye: number) => {
      for (const u of [0.25, 0.5, 0.75, 1])
        eye = Math.max(
          eye,
          race.y + 0.6 + (race.ground(race.x + ox * u, race.z + oz * u) - race.y) / u,
        );
      return eye;
    };
    const portraitStart = race.phase === "ready" && camera.aspect < 0.84;
    // A lower eye line keeps the skier above the portrait ticket.
    const drop = sky && portraitStart ? 1.38 : 0;
    body.visible = mode !== "first";
    if (mode === "first") {
      // Eye height over the boots; the skis stay in the lower frame.
      cameraGoal.set(
        race.x + dx * 0.32,
        race.y + 1.66 - flex * 0.5,
        race.z + dz * 0.32,
      );
      const ax = race.x + dx * 20,
        az = race.z + dz * 20;
      target.set(ax, race.rim(ax, az) + 0.4, az);
    } else if (mode === "action") {
      // Portrait screens are narrow, so stand a little further back there.
      const back = (camera.aspect < 0.84 ? 6.6 : 5.4) - rush * 0.6;
      cameraGoal.set(
        race.x - dx * back,
        base + 2.45 - rush * 0.4 + (race.y - base) * 0.62,
        race.z - dz * back,
      );
      target.set(race.x + dx * 15, base - 0.5, race.z + dz * 15);
    } else if (beside) {
      // Level with the skier, square to the fall line, so the edging, the
      // knees and the height of a jump show. +x is the skier's right.
      const side = mode === "right" ? 1 : -1;
      const away = camera.aspect < 0.84 ? 11 : 8.5;
      cameraGoal.set(
        race.x + side * away,
        over(side * away, 0, base + 1.5 + (race.y - base) * 0.35),
        race.z,
      );
      target.set(race.x, middle - lift, race.z + 0.8);
    } else if (mode === "free" && hooks.orbit) {
      const to = offset(hooks.orbit);
      cameraGoal.set(race.x + to.x, over(to.x, to.z, middle + to.y), race.z + to.z);
      target.set(race.x, middle - lift, race.z);
    } else if (mode === "drone") {
      cameraGoal.set(race.x - dx * 15, base + 10, race.z - dz * 15);
      target.set(race.x + dx * 9, base - 2, race.z + dz * 9);
    } else {
      cameraGoal.set(
        race.x - dx * (8.2 - rush * 0.86),
        base + 4.9 - drop - rush * 0.78 + (race.y - base) * 0.38,
        race.z - dz * (8.2 - rush * 0.86),
      );
      target.set(race.x + dx * 12, base - 1.6 - drop, race.z + dz * 12);
    }
    // Whoever flies over the pipe ahead draws the eye up.
    if (flyers.length && (mode === "chase" || mode === "action")) {
      const up = flyers.reduce((most, b) => {
        const at = boarderAt(b, race.come(b)),
          ahead = at.z - race.z;
        return at.over ? Math.max(most, Math.sin(Math.PI * at.air) * Math.min(1, Math.max(0, (48 - ahead) / 20)) * Math.min(1, Math.max(0, (ahead + 2) / 6))) : most;
      }, 0);
      gaze += (up - gaze) * blend * 0.6;
    } else gaze = 0;
    if (race.grid && mode !== "first" && mode !== "free" && !beside) {
      // On a slope of 35 degrees the snow behind the skier stands higher than
      // the usual eye: keep above it, and look down along the slope.
      const clear = { chase: 3.7, action: 2, drone: 7 }[mode];
      cameraGoal.y = Math.max(cameraGoal.y, race.rim(cameraGoal.x, cameraGoal.z) + clear);
      target.y = Math.min(target.y, race.rim(target.x, target.z) + 0.8);
    }
    // A landing is felt in the knees, and in the eye behind.
    if (mode === "chase" || mode === "action") {
      cameraGoal.y -= press;
      target.y -= press * 0.4;
    }
    camera.position.copy(cameraGoal);
    if (gaze > 0.001 && !low) target.y += 3.8 * gaze;
    camera.lookAt(target);
    if (hooks.orbit && mode !== "free")
      takeOver(
        hooks.orbit,
        cameraGoal.x - race.x,
        cameraGoal.y - middle,
        cameraGoal.z - race.z,
      );
    // A slight bank with the edge, off in low motion.
    if (mode === "action" && !low) camera.rotateZ(-lean * 0.14);
    if (race.trial) {
      const shift = portraitStart;
      band?.align(followYaw, shift);
      camera.setViewOffset(
        camera.aspect,
        1,
        0,
        sky
          ? shift
            ? compact
              ? 0.175
              : 0.115
            : compact
              ? 0.01
              : -0.1
          : shift
            ? 0.26
            : 0,
        camera.aspect,
        1,
      );
    }
    // Retire passed outcrops before they can sit between the chase camera and the skier.
    // The drone sits high and far back, so it keeps them until they pass it.
    const retire = mode === "drone" ? 17 : 0.7;
    for (const { parent, z } of outcrops) parent.visible = z >= race.z - retire;
    // The celebration turns the skier to face the camera, even in first person.
    if (race.phase === "finished") body.visible = true;
    if (rig) rig.arms.visible = body.visible;
    animateTraps?.();
    const party = celebrate?.(dt, camera);
    northern?.(party ? race.length + 26 : race.z, Boolean(party));
    if (!party) animatePlay?.(dt, skier, body, camera, shadow, rig?.cheer);
    if (animatePlay && !party) {
      // The skis turn uphill while the torso stays upright. Follow the local slope.
      for (const ski of skis)
        ski.rotation.x =
          race.phase === "finished" ? pitch * Math.cos(skier.rotation.y) : 0;
    }
    others?.update(shouldAdvance() ? dt : 0, camera, low);
    const lens = Math.tan((camera.fov * Math.PI) / 360) * (camera.aspect < 0.84 ? 0.34 : 0.44);
    for (const s of signs) {
      const seen = hooks.free!.on && race.phase !== "finished" && s.z > race.z - 4 && s.z < race.z + AHEAD;
      const known = hooks.free!.found.has(s.id);
      s.known.visible = seen && known;
      s.unknown.visible = seen && !known;
      for (const sign of [s.known, s.unknown]) sign.scale.set(lens, lens / 4, 1);
    }
    gateGroup.visible = hooks.gates?.() ?? true;
    flakes?.update(
      camera,
      Math.min(dt, 0.1),
      renderer.domElement.height,
      sprayShare,
      low,
    );
    if (!contextLost) renderer.render(scene, camera);
    hooks.onFrame?.();
    if (now - hud > 100) {
      if (
        import.meta.env.DEV ||
        import.meta.env.VITE_WHITE_DESCENT_TEST === "1"
      ) {
        renderer.domElement.dataset.spray = String(spray.count);
        renderer.domElement.dataset.renderTick = String(race.tick);
        if (hooks.orbit)
          renderer.domElement.dataset.orbit = Object.values(hooks.orbit)
            .map((v) => v.toFixed(3))
            .join(" ");
      }
      renderer.domElement.dataset.renderFps = (1 / Math.max(0.001, dt)).toFixed(
        1,
      );
      renderer.domElement.dataset.drawCalls = String(
        renderer.info.render.calls,
      );
      renderer.domElement.dataset.resolution = resolution.toFixed(2);
      renderer.domElement.dataset.fov = camera.fov.toFixed(2);
      renderer.domElement.dataset.camera = mode;
      if (quality) renderer.domElement.dataset.quality = quality;
      if (level) renderer.domElement.dataset.level = level;
      if (hooks.probe)
        Object.assign(hooks.probe.info, {
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          resolution,
          quality: quality === "auto" ? `auto:${level}` : (quality ?? ""),
        });
      update();
      hud = now;
    }
    if (!hooks.film) frame = requestAnimationFrame(animate);
  }
  if (hooks.film)
    hooks.film.ready((dt) => {
      animate(previous + dt * 1000);
      return renderer.domElement;
    });
  else frame = requestAnimationFrame(animate);
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener("visibilitychange", visibility);
    renderer.domElement.removeEventListener("webglcontextlost", lost);
    renderer.domElement.removeEventListener("webglcontextrestored", restored);
    const geometries = new Set<T.BufferGeometry>();
    scene.traverse((o) => {
      if (o instanceof T.Mesh) geometries.add(o.geometry);
    });
    geometries.forEach((g) => g.dispose());
    cone.dispose();
    box.dispose();
    sphere.dispose();
    crag.dispose();
    tuft.dispose();
    materials.forEach((m) => m.dispose());
    tracks.dispose();
    spray.dispose();
    surfaceTextures.forEach((t) => t.dispose());
    flakes?.dispose();
    bank?.dispose();
    others?.dispose();
    glitter?.dispose();
    for (const s of signs)
      for (const { material } of [s.known, s.unknown]) {
        material.map?.dispose();
        material.dispose();
      }
    band?.mesh.material.dispose();
    band?.texture.dispose();
    renderer.dispose();
    // Going to and fro between the game and its replays makes a context each
    // time; browsers allow about 16, so hand this one back at once.
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
