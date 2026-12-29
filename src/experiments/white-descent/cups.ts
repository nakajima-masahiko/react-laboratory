import type { CourseId } from "./courses";
import { rivalOrder, type Form, type RivalId } from "./rivals";
import type { Ranked } from "./field";

// The grand prix: a few courses one after another against all three AI
// skiers, with points for the place on each. What counts is the last run
// before going on, so a course can be tried again. On each course another
// rival is at its best (`stars`), so they share the points between them and a
// steady skier can win the cup.
export type CupId = "open" | "sky" | "world" | "secret";
export type Cup = { id: CupId; name: string; note: string; courses: CourseId[]; stars: RivalId[]; field: "gentle" | "strong" };
export const cups: Cup[] = [
  { id: "open", name: "白銀カップ", note: "はじめての3連戦", courses: ["snow-garden", "north-ridge", "white-forest"], stars: ["swan", "fox", "falcon"], field: "gentle" },
  { id: "sky", name: "天空カップ", note: "上級コースの3連戦", courses: ["alpine-express", "frozen-canyon", "heavens-edge"], stars: ["fox", "swan", "falcon"], field: "strong" },
  { id: "world", name: "ワールドカップ", note: "5か国をめぐる5連戦", courses: ["alpen-bahn", "snow-shrine", "fjord-run", "prayer-ridge", "ember-run"], stars: ["fox", "swan", "falcon", "swan", "fox"], field: "gentle" },
  { id: "secret", name: "裏山カップ", note: "仕掛けだらけの3連戦", courses: ["bear-hollow", "reindeer-pass", "avalanche-run"], stars: ["swan", "swan", "falcon"], field: "strong" },
];
export const cupById = (id: CupId) => cups.find((c) => c.id === id)!;

/** Points for the first, the second and so on. */
export const cupPoints = [10, 7, 5, 3];
export type Who = RivalId | "you";
export type Totals = Record<Who, number>;
/** A cup under way: the race it is at, and the points from those before. */
export type CupRun = { id: CupId; at: number; totals: Totals };
export const startCup = (id: CupId): CupRun => ({
  id,
  at: 0,
  totals: Object.fromEntries([...rivalOrder, "you"].map((w) => [w, 0])) as Totals,
});
// Shares of the usual pace, at the start and at the finish. The star comes from
// behind, the other two start fast and tire, so that the lead changes hands.
type Shapes = Record<RivalId, readonly [number, number]>;
const cast: Record<Cup["field"], { star: Shapes; rest: Shapes }> = {
  gentle: {
    star: { falcon: [0.74, 0.96], fox: [0.78, 1.16], swan: [0.95, 1.35] },
    rest: { falcon: [0.88, 0.46], fox: [1.06, 0.62], swan: [1.28, 0.68] },
  },
  strong: {
    star: { falcon: [0.8, 1.03], fox: [0.85, 1.22], swan: [1, 1.49] },
    rest: { falcon: [0.82, 0.63], fox: [1.1, 0.8], swan: [1.28, 0.85] },
  },
};
export const starOf = (run: Pick<CupRun, "id" | "at">) => cupById(run.id).stars[run.at];
/** How everyone skis in this race. */
export function formOf(run: Pick<CupRun, "id" | "at">): Form {
  const { star, rest } = cast[cupById(run.id).field],
    best = starOf(run);
  return { ...rest, [best]: star[best] };
}
export const lastRace = (run: CupRun) => run.at >= cupById(run.id).courses.length - 1;

export type Standing = { id: Who; name: string; points: number; won: number };
/** The table after a race. Equal points: the better one in this race leads. */
export function standings(before: Totals, ranking: readonly Ranked[]): Standing[] {
  return ranking
    .map((r, i) => ({ id: r.id, name: r.name, points: before[r.id] + (cupPoints[i] ?? 0), won: cupPoints[i] ?? 0 }))
    .sort((a, b) => b.points - a.points);
}
export const totalsOf = (table: readonly Standing[]) => Object.fromEntries(table.map((s) => [s.id, s.points])) as Totals;
export const placeOf = (table: readonly Standing[]) => table.findIndex((s) => s.id === "you") + 1;

/** The place in this race alone, and how close the nearest one was. */
export function margin(ranking: readonly Ranked[]) {
  const at = ranking.findIndex((r) => r.id === "you"),
    other = ranking[at === 0 ? 1 : at - 1];
  if (at < 0 || !other || !Number.isFinite(other.score)) return null;
  return { place: at + 1, name: other.name, gap: Math.abs(ranking[at].score - other.score) };
}

/** What a place in the final table brings. */
export const trophies = ["金", "銀", "銅"] as const;
export const trophy = (place: number) => trophies[place - 1] ?? null;
