import type { CourseId } from "./courses";

// What a secret course has in store, as the rides of a snow park: signs along
// its line on the drawing of the course map, and named on its card.
export const rides = {
  hare: "白ウサギ",
  cliff: "断崖の道",
  crevasse: "氷河の裂け目",
  birch: "白樺の森",
  field: "大雪原",
  bear: "クマの通せんぼ",
  pit: "落とし穴",
  jumps: "連続ジャンプ",
  lake: "凍った湖",
  hole: "氷の割れ目",
  fish: "はねる魚",
  snowman: "雪だるまの関所",
  bridge: "つり橋",
  deer: "走ってくるトナカイ",
  ball: "巨大雪玉",
  slide: "雪崩",
  eagle: "イヌワシ",
  leap: "谷越え",
  monkey: "雪玉を投げるサル",
  thrower: "雪玉を投げる子グマ",
  cubs: "親子グマ",
  romp: "じゃれ合う子グマ",
  fork: "分かれ道",
  nap: "大グマのジャンプ台",
  shake: "木を揺するクマ",
  lord: "湖の主",
  skaters: "キツネのスケート",
};
export type Ride = keyof typeof rides;

/** The rides of a course, from the top down: x and y on the 400 x 240 drawing. */
export const stops: Partial<Record<CourseId, [Ride, number, number][]>> = {
  "secret-valley": [
    ["hare", 168, 98],
    ["cliff", 151, 128],
    ["crevasse", 120, 147],
    ["birch", 105, 176],
    ["field", 86, 198],
    ["monkey", 86, 220],
  ],
  "bear-hollow": [
    ["shake", 236, 117],
    ["bear", 216, 130],
    ["thrower", 236, 142],
    ["fork", 216, 155],
    ["pit", 236, 167],
    ["jumps", 216, 180],
    ["romp", 236, 193],
    ["nap", 216, 205],
    ["cubs", 236, 218],
  ],
  "mirror-lake": [
    ["lake", 50, 148],
    ["skaters", 34, 160],
    ["hole", 51, 170],
    ["monkey", 32, 180],
    ["fish", 53, 192],
    ["lord", 36, 202],
    ["jumps", 36, 224],
  ],
  "reindeer-pass": [
    ["snowman", 304, 145],
    ["bridge", 296, 169],
    ["deer", 304, 194],
    ["monkey", 302, 218],
  ],
  "avalanche-run": [
    ["hare", 174, 175],
    ["ball", 158, 185],
    ["slide", 176, 195],
    ["eagle", 160, 207],
    ["leap", 172, 222],
  ],
};
