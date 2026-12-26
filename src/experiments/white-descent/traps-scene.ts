import * as T from "three";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { alpsScenery } from "./alps-scene";
import { fjordScenery } from "./fjord-scene";
import { emberScenery } from "./ember-scene";
import { himalScenery } from "./himal-scene";
import { shrineScenery } from "./shrine-scene";
import { bearModel } from "./bear-model";
import { pitOpen, smooth } from "./traps";
import { cubScenery } from "./cubs-scene";
import { dasherScenery, shakerScenery, sleeperScenery } from "./bear-tricks-scene";
import { bellScenery } from "./bells-scene";
import { forkScenery, signScenery } from "./fork-scene";
import { warningScenery } from "./warning-scene";
import { bridgeScenery } from "./bridge-scene";
import { deerScenery } from "./reindeer-model";
import { snowmanScenery } from "./snowman-scene";
import { eagleScenery } from "./eagle-model";
import { boarderScenery } from "./boarder-model";
import { festivalScenery } from "./festival-scene";
import { hareScenery } from "./hare-model";
import { monkeyScenery } from "./monkey-model";
import { owlScenery } from "./owl-model";
import { serowScenery } from "./serow-model";
import { tumbleScenery } from "./tumble-scene";
import { lordScenery } from "./lord-scene";
import { racerScenery, skaterScenery } from "./skater-model";
import { companyScenery } from "./company-scene";
import { fishScenery, holeScenery, ridgeScenery } from "./lake-scene";

// The bears and the pits of a course (traps.ts), drawn from the run itself:
// what is seen is what can be touched.
const RINGS = [0, 0.3, 0.55, 0.78, 0.94, 1];
const ROUND = 18;

export function trapScenery(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const bears = r.trial ? [] : (r.course.bears ?? []);
  const pits = r.trial ? [] : (r.course.pits ?? []);
  const fish = r.trial ? [] : (r.course.fish ?? []);
  const { reindeer = [], snowmen = [], bridges = [], comers = [], monkeys = [], families = [], broods = [], sleepers = [], shakers = [], dashers = [], fork, warnings = [], lords = [], pairs = [], skateway, bells = [], signs = [], company = [], fishers = [] } = r.trial ? {} : r.course;
  if (![bears, pits, fish, reindeer, snowmen, bridges, comers, monkeys, families, broods, sleepers, shakers, dashers, lords, pairs, bells].some((list) => list.length) && !r.course.world) return null;
  const steps = [bearScenery()];
  if (bridges.length) steps.push(bridgeScenery(scene, r, bridges, materials));
  if (snowmen.length) steps.push(snowmanScenery(scene, r, snowmen, materials));
  if (reindeer.length) steps.push(deerScenery(scene, r, reindeer, materials));
  if (monkeys.length) steps.push(monkeyScenery(scene, r, monkeys, materials));
  if (families.length || broods.length) steps.push(cubScenery(scene, r, families, broods, materials));
  if (sleepers.length) steps.push(sleeperScenery(scene, r, sleepers, materials));
  if (shakers.length) steps.push(shakerScenery(scene, r, shakers, materials));
  if (dashers.length) steps.push(dasherScenery(scene, r, dashers, materials));
  if (fork) forkScenery(scene, r, fork, materials);
  if (signs.length) signScenery(scene, r, signs, materials);
  if (bells.length) steps.push(bellScenery(scene, r, bells, materials));
  if (warnings.length) warningScenery(scene, r, warnings, materials);
  if (lords.length) steps.push(lordScenery(scene, r, lords, materials));
  if (pairs.length) steps.push(skaterScenery(scene, r, pairs, materials));
  if (skateway) steps.push(racerScenery(scene, r, skateway, materials));
  if (company.length) steps.push(companyScenery(scene, r, company, fishers, materials));
  if (comers.length) {
    const some = <K extends (typeof comers)[number]["kind"]>(kind: K) =>
      comers.filter((o): o is Extract<(typeof comers)[number], { kind: K }> => o.kind === kind);
    steps.push(
      tumbleScenery(scene, r, some("ball"), some("slide"), materials),
      eagleScenery(scene, r, some("eagle"), materials),
      serowScenery(scene, r, some("serow"), materials),
      hareScenery(scene, r, some("hare"), materials),
      owlScenery(scene, r, some("owl"), materials),
      boarderScenery(scene, r, some("boarder"), materials),
    );
  }
  if (r.course.railway) steps.push(alpsScenery(scene, r, materials));
  if (r.course.ember) steps.push(emberScenery(scene, r, materials));
  if (r.course.himal) steps.push(himalScenery(scene, r, materials));
  if (r.course.fjord) steps.push(fjordScenery(scene, r, materials));
  if (r.course.woods === "rime") steps.push(shrineScenery(scene, r, materials));
  if (r.course.pipe) steps.push(festivalScenery(scene, r, r.course.pipe, materials));
  if (r.course.lake) {
    ridgeScenery(scene, r, materials);
    steps.push(holeScenery(scene, r, pits, materials), fishScenery(scene, r, fish, materials));
  } else steps.push(pitScenery());

  function bearScenery() {
    if (!bears.length) return () => {};
    const fur = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    materials.push(fur);
    const make = bearModel(fur);
    const all = bears.map((b, i) => {
      const { group, pose } = make();
      // Tall enough to be seen over the skier in front of the camera.
      group.scale.setScalar(1.6);
      scene.add(group);
      return { b, group, pose, x: b.x, walk: i, moving: 0 };
    });
    return () => {
      for (const o of all) {
        const { b, group: g } = o;
        g.visible = b.z > r.z - 25 && b.z < r.z + 260;
        if (!g.visible) continue;
        const x = r.bearX(b);
        // It walks as far as it moves, and stops softly.
        o.walk += (x - o.x) * 2.6;
        o.moving += (Math.min(1, Math.abs(x - o.x) * 14) - o.moving) * 0.2;
        o.x = x;
        const since = r.sinceBear(b);
        // Run into, it sits down with a bump, and gets up again.
        const down =
          since === null ? 0 : smooth(since / 0.35) * (1 - smooth((since - 1.7) / 0.9));
        g.position.set(x, r.ground(x, b.z), b.z);
        g.rotation.y = Math.max(-0.7, Math.min(0.7, Math.atan2(x - r.x, Math.max(4, b.z - r.z))));
        const still = r.options.lowMotion;
        o.pose({ time: still ? 0 : r.time + b.x, walk: o.walk, moving: still ? 0 : o.moving, down });
      }
    };
  }

  function pitScenery() {
    if (!pits.length) return () => {};
    const at: number[] = [],
      index: number[] = [],
      each = 1 + (RINGS.length - 1) * ROUND + ROUND;
    pits.forEach((pit, n) => {
      const from = n * each;
      const put = (share: number, k: number, up: number) => {
        const a = (k / ROUND) * 2 * Math.PI,
          x = pit.x + Math.cos(a) * pit.r * share,
          z = pit.z + Math.sin(a) * pit.r * share;
        at.push(x, r.ground(x, z) + up, z);
      };
      put(0, 0, 0.04);
      for (const s of RINGS.slice(1)) for (let k = 0; k < ROUND; k++) put(s, k, s === 1 ? 0.2 : 0.04);
      // A low bank of snow round it, seen from afar while the lid holds.
      for (let k = 0; k < ROUND; k++) put(1.28, k, 0);
      for (let k = 0; k < ROUND; k++) {
        const on = (k + 1) % ROUND;
        index.push(from, from + 1 + on, from + 1 + k);
        for (let j = 0; j < RINGS.length - 1; j++) {
          const a = from + 1 + j * ROUND;
          index.push(a + k, a + on, a + ROUND + k, a + on, a + ROUND + on, a + ROUND + k);
        }
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    const paint = new T.Float32BufferAttribute(new Float32Array(at.length), 3);
    g.setAttribute("color", paint);
    g.setIndex(index);
    const m = new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    materials.push(m);
    scene.add(new T.Mesh(g, m));
    const lid = new T.Color(p.sky),
      bank = new T.Color(p.white),
      snow = new T.Color(p.snow),
      wall = new T.Color(p.cerulean),
      deep = new T.Color(p.pit),
      c = new T.Color();
    // The unlit colours follow the light of the hour.
    const dim = { clear: 1, snowfall: 0.92, dusk: 0.72, night: 0.42 }[r.course.weather ?? "clear"];
    const seen = pits.map(() => -1);
    return () => {
      let fresh = false;
      pits.forEach((pit, n) => {
        const open = pitOpen(pit, r.z);
        if (open === seen[n]) return;
        seen[n] = open;
        fresh = true;
        for (let v = 0; v < each; v++) {
          const ring = v ? Math.floor((v - 1) / ROUND) + 1 : 0,
            a = v ? (((v - 1) % ROUND) / ROUND) * 2 * Math.PI : 0;
          if (ring === RINGS.length) c.copy(snow);
          else if (ring === RINGS.length - 1) c.copy(bank);
          else {
            // It falls in from the middle. Seen from above and behind, the
            // far wall shows, lit at the top; the near one does not.
            const share = RINGS[ring],
              gone = Math.max(0, Math.min(1, (open * 1.3 - share) / 0.3));
            const far = Math.max(0, Math.sin(a)) * share ** 2;
            c.copy(deep).lerp(wall, far * 0.85);
            c.lerp(lid, 1 - gone);
          }
          c.multiplyScalar(dim);
          paint.setXYZ(n * each + v, c.r, c.g, c.b);
        }
      });
      if (fresh) paint.needsUpdate = true;
    };
  }
  return () => steps.forEach((step) => step());
}
