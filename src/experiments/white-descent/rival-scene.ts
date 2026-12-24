import * as T from "three";
import type { Descent } from "./engine";
import type { Field } from "./field";
import type { Figure } from "./ghost";
import { alpine as p } from "./palette";
import { rivals, type RivalId } from "./rivals";
import { skierRig } from "./skier-rig";
import { Rhythm } from "./skier-rhythm";
import { liftTags } from "./tags";

// Drawing of the AI skiers and the ghost (#153 phase 5). Each has the
// player's jointed rig, but the rigs only work out where the parts go: all
// parts of everyone are drawn in two instanced calls, plus one for their
// tracks and one per name tag. Alone on the course nothing here is drawn.
const MAX = 4;
const PARTS = 48;
const TRACKS = 1500;
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function tag(text: string, colour: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const c = canvas.getContext("2d")!;
  c.font = "700 34px system-ui, sans-serif";
  const w = Math.min(250, c.measureText(text).width + 62);
  c.fillStyle = "rgba(255,255,255,0.92)";
  c.beginPath();
  c.roundRect(128 - w / 2, 6, w, 52, 26);
  c.fill();
  c.fillStyle = colour;
  c.beginPath();
  c.arc(128 - w / 2 + 25, 32, 9, 0, 7);
  c.fill();
  c.fillStyle = p.ink;
  c.textBaseline = "middle";
  c.fillText(text, 128 - w / 2 + 43, 34, w - 56);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  // The course is drawn mirrored in x; turn the text back.
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = -1;
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map,
      transparent: true,
      depthWrite: false,
      sizeAttenuation: false,
      fog: false,
    }),
  );
  // The share of the picture the tag itself takes.
  sprite.userData.width = w / canvas.width;
  sprite.userData.lift = 0;
  return sprite;
}

export function rivalScene(
  scene: T.Scene,
  race: Descent,
  field: Field,
  shapes: { box: T.BufferGeometry; sphere: T.BufferGeometry },
  glow: number,
) {
  // Stand-ins that tell which colour a part of the rig takes.
  const jacket = new T.Material(),
    dark = new T.Material(),
    pine = new T.Material(),
    white = new T.Material();
  const fixed = new Map([
    [dark, new T.Color(p.dark)],
    [pine, new T.Color(p.pine)],
    [white, new T.Color(p.white)],
  ]);
  const pale = new T.Color("#8fd0ff"),
    trail = new T.Color(p.trail);
  const people = Array.from({ length: MAX }, () => {
    const body = new T.Group();
    const rig = skierRig(body, { jacket, dark, pine, white }, shapes.box, shapes.sphere);
    const parts: T.Mesh[] = [];
    body.traverse((o) => o instanceof T.Mesh && parts.push(o));
    return { body, rig, parts, rhythm: new Rhythm(), lastTrack: -100 };
  });
  const material = new T.MeshLambertMaterial({ transparent: true });
  // A fade per part, so one skier can thin out in front of the camera, and
  // the same lift in the dark as the player's gear.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "attribute float fade;\nvarying float vFade;\nvoid main() {\nvFade = fade;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "varying float vFade;\nvoid main() {")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vFade;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`,
      );
  };
  const pool = (shape: T.BufferGeometry) => {
    const geometry = shape.clone();
    const fade = new T.InstancedBufferAttribute(new Float32Array(MAX * PARTS), 1);
    geometry.setAttribute("fade", fade);
    const mesh = new T.InstancedMesh(geometry, material, MAX * PARTS);
    mesh.setColorAt(0, pale);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, fade };
  };
  const boxes = pool(shapes.box),
    balls = pool(shapes.sphere);
  const put = (to: typeof boxes, m: T.Matrix4, colour: T.Color, fade: number) => {
    const i = to.mesh.count;
    if (i >= MAX * PARTS) return;
    to.mesh.setMatrixAt(i, m);
    to.mesh.setColorAt(i, colour);
    to.fade.setX(i, fade);
    to.mesh.count = i + 1;
  };
  const trackShape = new T.PlaneGeometry(0.11, 2.3).rotateX(-Math.PI / 2);
  const trackMaterial = new T.MeshLambertMaterial({ color: p.trail });
  const tracks = new T.InstancedMesh(trackShape, trackMaterial, TRACKS);
  tracks.count = 0;
  tracks.visible = false;
  tracks.frustumCulled = false;
  scene.add(tracks);
  let trackIndex = 0;
  const tags = new Map<string, T.Sprite>();
  const tagFor = (id: RivalId | "ghost") => {
    let s = tags.get(id);
    if (!s) {
      s = id === "ghost" ? tag("ベスト", "#4aa8e8") : tag(rivals[id].name, rivals[id].colour);
      tags.set(id, s);
      scene.add(s);
    }
    return s;
  };
  const jackets = new Map<string, T.Color>();
  const colourOf = (id: RivalId) => {
    if (!jackets.has(id)) jackets.set(id, new T.Color(rivals[id].colour));
    return jackets.get(id)!;
  };
  const dummy = new T.Object3D(),
    centre = new T.Vector3(),
    player = new T.Vector3(),
    line = new T.Line3(),
    nearest = new T.Vector3(),
    up = new T.Vector3();
  let before = 0;

  function stance(who: (typeof people)[number], f: Figure, dt: number, low: boolean) {
    const pitch = Math.atan(
      (race.ground(f.x, f.z - 0.5) - race.ground(f.x, f.z + 0.5)) * Math.cos(f.heading),
    );
    who.body.position.set(f.x, f.y + 0.065, f.z);
    who.body.rotation.set(
      f.grounded ? pitch : 0.28 + f.airPitch,
      f.heading,
      f.fallen ? 1.42 : 0,
      "YXZ",
    );
    let camber = 0;
    if (f.grounded && !f.fallen) {
      const n = race.surface(f.x, f.z).normal;
      camber = Math.atan2(n.z * Math.sin(f.heading) - n.x * Math.cos(f.heading), n.y);
    }
    who.rig.pose(
      who.rhythm.update(
        { ...f, height: f.y - race.ground(f.x, f.z), camber, lowMotion: low },
        dt,
      ),
    );
    who.body.updateMatrixWorld(true);
    return pitch;
  }

  return {
    /** After the camera has been placed for this frame. */
    update(dt: number, camera: T.PerspectiveCamera, low: boolean) {
      field.frame(dt);
      const list = field.figures();
      const shown = list.length > 0;
      boxes.mesh.visible = balls.mesh.visible = shown;
      const were = new Set([...tags.values()].filter((s) => s.visible));
      for (const s of tags.values()) s.visible = false;
      if (field.clock < before || !shown) {
        for (const who of people) {
          who.rhythm = new Rhythm();
          who.lastTrack = -100;
        }
        tracks.count = trackIndex = 0;
      }
      const run = Math.max(0, field.clock - before) / 120;
      before = field.clock;
      tracks.visible = tracks.count > 0;
      if (!shown) return;
      boxes.mesh.count = balls.mesh.count = 0;
      player.set(race.x, race.y + 1, race.z);
      line.set(camera.position, player);
      // Nobody at all in front of the finish celebration.
      const thin = race.phase === "finished" ? 0 : 0.22;
      const lens = Math.tan((camera.fov * Math.PI) / 360);
      list.forEach(({ id, figure: f }, i) => {
        const who = people[i];
        const pitch = stance(who, f, run, low);
        centre.set(f.x, f.y + 1, f.z);
        // Never in the way of the view: thin out close to the camera and
        // between it and the player.
        const toCamera = centre.distanceTo(camera.position);
        line.closestPointToPoint(centre, true, nearest);
        const clear =
          smooth(1.8, 4.5, toCamera) *
          (thin + (1 - thin) * smooth(0.7, 1.9, nearest.distanceTo(centre)));
        const ghost = id === "ghost";
        const fade = clear * (ghost ? 0.42 : 1);
        if (fade > 0.01) {
          for (const part of who.parts)
            put(
              part.geometry === shapes.sphere ? balls : boxes,
              part.matrixWorld,
              ghost ? pale : (fixed.get(part.material as T.Material) ?? colourOf(id)),
              fade,
            );
          if (!ghost) {
            dummy.position.set(f.x, race.ground(f.x, f.z) + 0.045, f.z);
            dummy.rotation.set(pitch, f.heading, 0, "YXZ");
            dummy.scale.set(0.58, 0.015, 1.12);
            dummy.updateMatrix();
            put(balls, dummy.matrix, trail, fade);
            dummy.scale.setScalar(1);
          }
        }
        // Tracks to follow.
        if (!ghost && f.grounded && f.speed > 1 && f.z - who.lastTrack > 0.95) {
          who.lastTrack = f.z;
          for (const offset of [-0.3, 0.3]) {
            const x = f.x + Math.cos(f.heading) * offset,
              z = f.z - Math.sin(f.heading) * offset;
            dummy.position.set(x, race.ground(x, z) + 0.04, z);
            dummy.rotation.set(pitch, f.heading, 0, "YXZ");
            dummy.updateMatrix();
            tracks.setMatrixAt(trackIndex++ % TRACKS, dummy.matrix);
          }
          tracks.count = Math.min(TRACKS, trackIndex);
          tracks.instanceMatrix.needsUpdate = true;
        }
        // A name tag of steady size, gone when close or far off.
        const s = tagFor(id);
        const show = smooth(5, 9, toCamera) * (1 - smooth(150, 190, toCamera)) * clear;
        s.visible = show > 0.02;
        s.material.opacity = show;
        s.position.set(f.x, f.y + 2.35 + toCamera * lens * 0.05, f.z);
        const size = lens * (camera.aspect < 0.84 ? 0.3 : 0.4);
        s.scale.set(size, size / 4, 1);
      });
      // Tags on top of each other: apart on the screen, moving there smoothly.
      const named = [...tags.values()].filter((s) => s.visible);
      camera.updateMatrixWorld();
      const lifts = liftTags(
        named.map((s) => {
          centre.copy(s.position).project(camera);
          return {
            x: centre.x,
            y: centre.y,
            width: (s.scale.x * s.userData.width) / (lens * camera.aspect),
            height: (s.scale.y * 0.82) / lens,
            far: s.position.distanceTo(camera.position),
          };
        }),
      );
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      named.forEach((s, i) => {
        // Standing still, or new on the screen: straight there.
        const now = dt > 0 && were.has(s) ? (s.userData.lift as number) : lifts[i];
        const lift = now + (lifts[i] - now) * (1 - Math.exp(-dt * 10));
        s.userData.lift = lift;
        centre.copy(s.position).applyMatrix4(camera.matrixWorldInverse);
        s.position.addScaledVector(up, lift * lens * -centre.z);
      });
      for (const { mesh, fade } of [boxes, balls]) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
        fade.needsUpdate = true;
      }
      tracks.visible = tracks.count > 0;
    },
    dispose() {
      for (const { mesh } of [boxes, balls]) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      tracks.dispose();
      trackShape.dispose();
      trackMaterial.dispose();
      material.dispose();
      for (const m of [jacket, dark, pine, white]) m.dispose();
      for (const s of tags.values()) {
        s.material.map?.dispose();
        s.material.dispose();
      }
    },
  };
}
