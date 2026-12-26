import type { Course } from "./courses";
import type { Medal } from "./trial";

// Weather and time of day (#153 phase 4). A condition is course data: it
// returns the course with its snow and medal times changed, and the engine
// runs it like any other. Terrain, obstacles, gates and speed limits stay.
// Clear weather returns the very same course object, so the locked baseline
// and every existing best are untouched.
export type Weather = "clear" | "snowfall" | "dusk" | "night";
type Snow = ReturnType<Course["snow"]>;

export const weathers: Record<
  Weather,
  {
    label: string;
    // What changes, in the words shown beside the choice.
    note: string;
    // How far one sees (m): where the fog closes. Capped by the quality level.
    view: number;
  }
> = {
  clear: { label: "快晴", note: "見通し良好。基本の雪質", view: 820 },
  snowfall: {
    label: "降雪",
    note: "見通し約240 m。新雪の吹きだまりは重く、氷は隠れる",
    view: 240,
  },
  dusk: {
    label: "夕暮れ",
    note: "低い光。雪質は快晴と同じ",
    view: 560,
  },
  night: {
    label: "ナイター",
    note: "照明の下で滑る。冷えた氷の帯は速いが曲がりにくい",
    view: 420,
  },
};
export const weatherOrder = Object.keys(weathers) as Weather[];

// Patches down the run, 90 m apart, on alternating sides: the snow leaves a
// way past each one. Side is the side of the piste the patch lies on.
const PITCH = 90;
export function patch(x: number, z: number, long: number, inner: number, outer: number) {
  const k = Math.floor(z / PITCH),
    along = z - k * PITCH,
    side = k % 2 ? -1 : 1;
  return k > 0 && along < long && x * side > inner && x * side < outer;
}
const change: Partial<Record<Weather, (snow: Snow, x: number, z: number, long?: number) => Snow>> = {
  // New snow covers the ice and drifts across one side of the groomed run.
  snowfall: (snow, x, z, long = 50) =>
    patch(x, z, long, -4, 40) ? "powder" : snow === "ice" ? "packed" : snow,
  // The groomed run freezes in strips; powder keeps to the edges.
  night: (snow, x, z) => (snow === "packed" && patch(x, z, 50, -4, 22) ? "ice" : snow),
};

// Between walls the new snow settles in the shade, over the ice, and leaves
// the sunny side of the floor groomed.
// At night the strips are narrower, so the outside of a bend stays groomed.
const walled: typeof change = {
  snowfall: (snow) => (snow === "ice" ? "powder" : snow),
  night: (snow, x, z) => (snow === "packed" && patch(x, z, 50, -4, 8) ? "ice" : snow),
};

// Medal times against clear weather, from the line comparison in
// artifacts/white-descent-weather.
const allowance: Partial<Record<Weather, number>> = { snowfall: 2 };

const made = new Map<string, Course>();
export function conditions(course: Course, weather: Weather): Course {
  if (weather === "clear") return course;
  const key = `${course.id}.${weather}`;
  let c = made.get(key);
  if (!c) {
    const snow = (course.ice ? walled : change)[weather];
    const extra = allowance[weather] ?? 0;
    c = {
      ...course,
      weather,
      snow: snow
        ? (x, z) =>
            course.sheltered?.(x, z)
              ? course.snow(x, z)
              : snow(course.snow(x, z), x - (course.centre?.(z) ?? 0), z, course.drifts)
        : course.snow,
      medals: course.medals.map(([m, t]): [Medal, number] => [m, t + extra]),
    };
    made.set(key, c);
  }
  return c;
}
