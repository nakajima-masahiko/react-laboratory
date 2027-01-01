import { siteView } from '../views.ts';
import { ports } from './harbour.ts';
import { stations, stops, pair } from '../engine.ts';
import { coast, track } from '../routeGeometry.ts';

export type Point = [number, number];
export const shore = (x: number) => coast(x) + 17;
export { river, elevation } from './streets.ts';
import { network } from './streets.ts';
import { approach, graph, shortest, lengthOf } from './routing.ts';
export const stationPoint = (id: number): Point => [id * 2000, coast(id * 2000)];
export function samples(a: number, b: number, fn: (x: number) => number, spacing = 20): Point[] {
  const count = Math.ceil(Math.abs(b - a) / spacing);
  return Array.from({ length: count + 1 }, (_, i) => {
    const x = a + ((b - a) * i) / count;
    return [x, fn(x)];
  });
}
export function rideLine(from: number, to: number) {
  const up = to < from;
  return samples(from * 2000, to * 2000, (x) => track(x, up, !up), 5);
}
const rapid = stops(pair[1]);
const profiles = [
  [
    '都心',
    '業務',
    '旧街道と港を結ぶ商都。駅前広場から市役所へ、並木道の両側に高層の社屋が続く。',
    '会社員・出張客',
    14000,
    42000,
    0.84,
    14,
  ],
  [
    '桜町本通',
    '住宅',
    '桜の古木が残る宿場町。夕方はアーケードに総菜を買いに来る人が集まる。',
    '住民・買い物客',
    21000,
    5000,
    0.68,
    2,
  ],
  [
    '汐見浦',
    '港',
    '朝市と坂の上の高校を結ぶ港町。干物の店先を抜けると防波堤が見える。',
    '高校生・漁業者',
    11000,
    5000,
    0.55,
    2,
  ],
  [
    '青葉新都心',
    '商業',
    '鉄橋の東には倉庫跡の広い敷地。大学や病院へ向かうバスもここで乗り換える。',
    '学生・通院客・買い物客',
    18000,
    23000,
    0.73,
    8,
  ],
  [
    '松ヶ丘台',
    '住宅',
    '松林を残して造成した丘陵住宅地。団地から緑道を下って駅へ向かう。',
    '通勤客・生徒',
    32000,
    4000,
    0.61,
    5,
  ],
  [
    '海浜公園前',
    '観光',
    'かつての海水浴場。朝の始業に向かう人と休日の家族連れが降り立つ終点。',
    '観光客・施設職員',
    6000,
    6000,
    0.32,
    3,
  ],
] as const;
export const districts = profiles.map(
  ([name, use, description, users, residents, jobs, density, floors], station) => {
    const x = station * 2000,
      left = station === 3 ? -300 : -910,
      depth = [1330, 1100, 920, 1280, 1500, 980][station];
    const area: Point[] = [
      [x + left, -38],
      [x + left, -depth * 0.78],
      [x + 160, -depth],
      [x + 900, -depth * 0.68],
      [x + 900, -38],
    ];
    return {
      id: 'district-' + station,
      station,
      name,
      use,
      description,
      users,
      residents,
      jobs,
      density,
      floors,
      area,
      point: stationPoint(station),
      title: stations[station],
      express: rapid.includes(station),
    };
  },
);
export type Model = '実装済み' | '近似表現' | '将来実装';
type Kind = '業務' | '行政' | '宿泊' | '住宅' | '商業' | '教育' | '公園' | '港' | '医療' | '観光' | '交通';
export type Facility = {
  id: string;
  name: string;
  kind: Kind;
  station: number;
  point: Point;
  site: Point[];
  entry: Point;
  walk: Point[];
  metres: number;
  daily: number;
  hours: string;
  week: string;
  users: string;
  description: string;
  model: Model;
};
// Half extents in metres. The southern gate fronts a real street.
const lots: Record<string, Point> = {
  office: [108, 72],
  hall: [115, 85],
  hotel: [62, 45],
  dept: [90, 70],
  bus: [87, 57],
  home: [64, 56],
  arcade: [77, 22],
  primary: [108, 90],
  shrine: [72, 61],
  school: [128, 93],
  port: [64, 40],
  market: [90, 47],
  shops: [68, 30],
  mall: [158, 94],
  hospital: [94, 82],
  college: [175, 94],
  east: [83, 56],
  estate: [156, 95],
  suburb: [90, 65],
  middle: [103, 79],
  park: [64, 92],
  aqua: [127, 85],
  beach: [92, 71],
  marina: [88, 45],
  resort: [87, 51],
};
export const roads = network();
const base = [...roads];
function site(
  id: string,
  name: string,
  kind: Kind,
  station: number,
  column: number,
  row: number,
  daily: number,
  hours: string,
  week: string,
  users: string,
  description: string,
  model: Model = '将来実装',
): Facility {
  const x = station * 2000 + 280 * column + 140,
    z = -200 - 240 * row;
  const [w, h] = lots[id];
  const entry: Point = [x, z + h];
  roads.push(approach(entry, base, name));
  const cut = Math.min(w, h) * 0.38;
  const site: Point[] = [
    [x - w, z - h + cut],
    [x - w + cut, z - h],
    [x + w, z - h],
    [x + w, z + h - cut],
    [x + w - cut, z + h],
    [x - w, z + h],
  ];
  return {
    id,
    name,
    kind,
    station,
    point: [x, z],
    site,
    entry,
    walk: [],
    metres: 0,
    daily,
    hours,
    week,
    users,
    description,
    model: siteView[id] && model === '将来実装' ? '実装済み' : model,
  };
}
export const facilities = [
  site(
    'office',
    '星川オフィス街',
    '業務',
    0,
    0,
    2,
    15000,
    '8〜18時',
    '平日中心',
    '会社員',
    '銀行本店と企業の本社が並ぶ大通り。',
    '近似表現',
  ),
  site(
    'hall',
    '星川市役所',
    '行政',
    0,
    -2,
    2,
    2000,
    '9〜17時',
    '平日中心',
    '市民・職員',
    '時計塔を望む市民広場が目印。',
  ),
  site(
    'hotel',
    '中央ホテル',
    '宿泊',
    0,
    -1,
    0,
    500,
    '7〜10時・夕方',
    '通年',
    '出張客・観光客',
    '駅前広場に面した旅の起点。',
  ),
  site(
    'dept',
    '星川百貨店',
    '商業',
    0,
    1,
    0,
    5000,
    '10〜19時',
    '休日増',
    '家族連れ',
    'バスターミナルに隣接する老舗。',
  ),
  site(
    'bus',
    '中央バスセンター',
    '交通',
    0,
    0,
    0,
    8000,
    '朝夕',
    '平日増',
    '通勤客',
    '山間の集落へ路線が延びる。',
  ),
  site(
    'home',
    '桜町住宅街',
    '住宅',
    1,
    -2,
    2,
    3000,
    '朝夕',
    '平日外出',
    '世帯・学生',
    '路地に庭付きの家と小さな集合住宅が並ぶ。',
    '近似表現',
  ),
  site(
    'arcade',
    '桜町商店街',
    '商業',
    1,
    -1,
    0,
    3000,
    '11〜19時',
    '毎日',
    '地域住民',
    '旧街道の八百屋とスーパーを結ぶアーケード。',
    '近似表現',
  ),
  site(
    'primary',
    '桜町小学校',
    '教育',
    1,
    1,
    2,
    600,
    '8〜16時',
    '平日中心',
    '児童',
    '街路樹の先に赤屋根の校舎が見える。',
  ),
  site(
    'shrine',
    '桜の杜',
    '公園',
    1,
    0,
    1,
    300,
    '朝・夕方',
    '休日増',
    '散歩客',
    '神社の境内を開いた小公園。',
  ),
  site(
    'school',
    '汐見高校',
    '教育',
    2,
    0,
    2,
    900,
    '8時・16時',
    '平日中心',
    '高校生・教職員',
    '港を見下ろす高台。水産実習の授業もある。',
    '実装済み',
  ),
  site(
    'port',
    '汐見漁港',
    '港',
    2,
    -1,
    0,
    400,
    '4〜9時',
    '平日中心',
    '漁業者',
    '沖の防波堤に戻った船を受け入れる漁協の陸側窓口。',
    '実装済み',
  ),
  site(
    'market',
    '魚市場',
    '商業',
    2,
    -2,
    0,
    800,
    '5〜10時',
    '土曜増',
    '仲買人・観光客',
    '朝食の食堂と鮮魚店が並ぶ。',
    '実装済み',
  ),
  site(
    'shops',
    '汐見食堂街',
    '商業',
    2,
    1,
    0,
    500,
    '昼・夕方',
    '毎日',
    '住民・旅行客',
    '海岸散策の帰りに立ち寄れる路地。',
    '実装済み',
  ),
  site(
    'mall',
    '青葉モール',
    '商業',
    3,
    1,
    1,
    18000,
    '10〜20時',
    '休日増',
    '家族連れ',
    '倉庫跡の専門店街と大型駐車場。',
  ),
  site(
    'hospital',
    '青葉総合病院',
    '医療',
    3,
    -1,
    2,
    3000,
    '8〜15時',
    '平日中心',
    '通院客・職員',
    '東岸の救急拠点。',
  ),
  site(
    'college',
    '青葉大学',
    '教育',
    3,
    1,
    3,
    5000,
    '9〜18時',
    '平日中心',
    '大学生',
    '川の生態を調べる環境学部がある。',
  ),
  site(
    'east',
    '東岸業務街',
    '業務',
    3,
    0,
    0,
    5000,
    '朝夕',
    '平日中心',
    '会社員',
    '物流各社が集まる駅東口。',
    '近似表現',
  ),
  site(
    'estate',
    '松ヶ丘団地',
    '住宅',
    4,
    0,
    3,
    6000,
    '朝夕',
    '平日外出',
    '通勤・通学客',
    '南向きの住棟と中央緑道。',
    '近似表現',
  ),
  site(
    'suburb',
    '松ヶ丘住宅地',
    '住宅',
    4,
    -2,
    2,
    4000,
    '朝夕',
    '休日外出',
    '子育て世帯',
    '丘の斜面に沿った戸建ての街。',
    '近似表現',
  ),
  site(
    'middle',
    '松ヶ丘中学校',
    '教育',
    4,
    1,
    1,
    700,
    '8〜17時',
    '平日中心',
    '生徒',
    '緑道を通って通える中学校。',
  ),
  site(
    'park',
    '松の緑道',
    '公園',
    4,
    0,
    1,
    800,
    '朝夕',
    '毎日',
    '近隣世帯',
    '保育園から駅前のバス停に続く遊歩道。',
  ),
  site(
    'aqua',
    '海浜水族館',
    '観光',
    5,
    1,
    1,
    4000,
    '10〜17時',
    '休日増',
    '家族連れ',
    '地元の海流を再現した大水槽が人気。',
  ),
  site(
    'beach',
    '海浜公園',
    '公園',
    5,
    0,
    0,
    5000,
    '昼〜夕方',
    '休日増',
    '行楽客',
    '砂浜へ下りる遊歩道の入口と展望庭園。',
  ),
  site(
    'marina',
    '海浜マリーナ',
    '港',
    5,
    -2,
    0,
    500,
    '朝・夕方',
    '休日増',
    'セーリング客',
    'ヨットハーバーの受付とレストラン。',
  ),
  site(
    'resort',
    '岬のホテル',
    '宿泊',
    5,
    2,
    2,
    600,
    '朝夕',
    '休日増',
    '宿泊客・職員',
    '岬の向こうまで見渡す展望室。',
  ),
];
export const findSite = (id: string) => facilities.find((f) => f.id === id)!;
export const landmarks = ['office', 'arcade', 'school', 'mall', 'estate', 'aqua'].map(findSite);
export const walkingGraph = graph(roads);
for (const f of facilities) {
  f.walk = shortest(walkingGraph, stationPoint(f.station), f.entry);
  f.metres = lengthOf(f.walk);
}
// Common geographic features used by both the atlas and future scene tiles.
export const geography = {
  riverBridge: { id: 'aoba-rail', from: 5400, to: 5650 },
  crossing: { id: 'sakura-crossing', x: 1900 },

  ports,
  ridgeRoad: (x: number) => -1110 + 53 * Math.sin(x / 290),
  quayRoad: (x: number) => coast(x) - 24,
};
