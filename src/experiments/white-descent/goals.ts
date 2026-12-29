import { crystalsOf } from "./crystals";
import type { Course, CourseId } from "./courses";
import { GATE_PENALTY, medal, type Medal } from "./trial";

// What there is still to do on a mountain: six stamps for every course, the
// colours of ski wear they bring, one run picked for each day, and the one
// goal named after a run. All of it only reads a finished run.
export type StampId = "finish" | "gates" | "clean" | "gold" | "crystals" | "sights";
export const stamps: Record<StampId, { mark: string; name: string; how: string }> = {
  finish: { mark: "完", name: "完走", how: "レースを完走する" },
  gates: { mark: "門", name: "全ゲート", how: "すべてのゲートを通る" },
  clean: { mark: "無", name: "転倒なし", how: "レースを転ばずに完走する" },
  gold: { mark: "金", name: "金メダル", how: "金メダルを取る" },
  crystals: { mark: "晶", name: "結晶", how: "一度に結晶を8割集める" },
  sights: { mark: "見", name: "発見", how: "フリーライドで3か所を見つける" },
};
export const stampOrder = Object.keys(stamps) as StampId[];
/** The stamps to show: the one for crystals only with them on, or once earned. */
export const shownStamps = (crystals: boolean, have: readonly StampId[] = []) => stampOrder.filter((s) => s !== "crystals" || crystals || have.includes(s));
/** The share of a course's crystals that earns the stamp. */
export const SHARE = 0.8;
export const crystalGoal = (id: CourseId) => Math.ceil(crystalsOf(id).length * SHARE);

export type Done = { score: number; missed: number; falls: number };
/** The stamps one race earns. */
export function earned(run: Done, course: Pick<Course, "id" | "medals">, crystals: number): StampId[] {
  return stampOrder.filter(
    (s) =>
      s === "finish" ||
      (s === "gates" && run.missed === 0) ||
      (s === "clean" && run.falls === 0) ||
      (s === "gold" && medal(run.score, course.medals) === "gold") ||
      (s === "crystals" && crystals >= crystalGoal(course.id)),
  );
}

const medalNames: Record<Medal, string> = { gold: "金メダル", silver: "銀メダル", bronze: "銅メダル" };
/** The next thing worth trying on this course, the nearest one first. */
export function nextGoal(run: Done, course: Pick<Course, "id" | "medals">, have: readonly StampId[], crystals: number, rival: string | null = null): string {
  const now = medal(run.score, course.medals),
    // From gold down; the one above the medal just won.
    above = course.medals[(now ? course.medals.findIndex(([m]) => m === now) : course.medals.length) - 1];
  if (above) {
    const [name, limit] = above,
      short = run.score - limit;
    const gates = Math.ceil(short / GATE_PENALTY);
    if (run.missed >= gates && run.missed)
      return gates === run.missed ? `ゲートを全部通れば${medalNames[name]}` : `あとゲート${gates}本で${medalNames[name]}`;
    if (short < 12) return `${medalNames[name]}まで あと ${(Math.ceil(short * 100) / 100).toFixed(2)} 秒`;
  }
  if (run.missed && !have.includes("gates")) return `ゲートを全部通ろう（あと${run.missed}本）`;
  if (run.falls && !have.includes("clean")) return "転ばずに滑りきろう";
  if (above) return `${medalNames[above[0]]}は ${above[1].toFixed(0)} 秒。前傾で速く`;
  if (!have.includes("crystals")) return `結晶を${crystalGoal(course.id)}個集めよう（今回 ${crystals}個）`;
  if (!have.includes("sights")) return "フリーライドで「？」を3か所見つけよう";
  if (rival) return `${rival} と競走して勝とう`;
  return "自己ベストをさらに縮めよう";
}

// The jacket and the skis. A colour once earned stays earned, and all of them
// can be earned without a single crystal.
export type WearId = "coral" | "sky" | "forest" | "rose" | "night" | "gold";
export const wears: Record<WearId, { label: string; colour: string; needs: number }> = {
  coral: { label: "コーラル", colour: "#f07855", needs: 0 },
  sky: { label: "空色", colour: "#2f7fd6", needs: 6 },
  forest: { label: "森", colour: "#2f8f55", needs: 18 },
  rose: { label: "桜", colour: "#e8638c", needs: 36 },
  night: { label: "夜空", colour: "#2b3a78", needs: 60 },
  gold: { label: "黄金", colour: "#e0a312", needs: 75 },
};
export const wearOrder = Object.keys(wears) as WearId[];
/** The next colour to earn, or null when there is none left. */
export const nextWear = (count: number) => wearOrder.map((id) => wears[id]).find((w) => w.needs > count) ?? null;
