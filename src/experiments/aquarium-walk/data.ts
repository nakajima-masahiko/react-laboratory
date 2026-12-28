export type TankTheme =
  | "coral"
  | "temperate"
  | "ocean"
  | "deep"
  | "tropical"
  | "jelly";
export interface TankDefinition {
  id: TankTheme;
  side: -1 | 1;
  z: number;
  title: string;
  subtitle: string;
  texture: string;
  light: string;
  number: string;
  region: string;
  description: string;
  highlight: string;
  species: string;
  inspiration: string;
}
const asset = (name: string) =>
  `${import.meta.env.BASE_URL}aquarium-walk/${name}.webp`;
export const palette = {
  night: "#03121b",
  wall: "#102530",
  frame: "#18333f",
  sand: "#8aabac",
  white: "#d9f5ef",
  brass: "#d6bc81",
  black: "#071015",
};
export const tanks: TankDefinition[] = [
  {
    id: "tropical",
    number: "01",
    side: -1,
    z: 16,
    title: "黒潮の大きな旅",
    subtitle: "THE KUROSHIO",
    texture: asset("tropical-ocean"),
    light: "#54d9ed",
    region: "沖縄・大阪の大水槽に着想",
    description:
      "視界いっぱいの青を、ジンベエザメがゆっくり横切る。小さな魚との大きさの違いを、同じ目線で感じてみてください。",
    highlight: "悠々と泳ぐジンベエザメとエイ",
    species: "ジンベエザメ / エイ / ウミガメ",
    inspiration: "沖縄美ら海水族館・海遊館",
  },
  {
    id: "ocean",
    number: "02",
    side: 1,
    z: 16,
    title: "いのちのうず潮",
    subtitle: "SILVER CURRENT",
    texture: asset("open-ocean"),
    light: "#80c9f5",
    region: "名古屋・横浜の魚群展示に着想",
    description:
      "何百もの銀色が、ひとつの生きもののように向きを変える。群れの輪郭がほどけ、また重なる瞬間を見つけましょう。",
    highlight: "光を返しながら旋回する魚群",
    species: "イワシの群れ / 回遊魚",
    inspiration: "名古屋港水族館・横浜・八景島シーパラダイス",
  },
  {
    id: "coral",
    number: "03",
    side: -1,
    z: 0,
    title: "珊瑚のひだまり",
    subtitle: "CORAL GARDEN",
    texture: asset("coral-reef"),
    light: "#5fe5ce",
    region: "沖縄のサンゴ礁展示に着想",
    description:
      "浅い海に差しこむ光と、枝の間を行き交う色鮮やかな魚たち。足を止めるほど、小さな暮らしが見えてきます。",
    highlight: "立体的なサンゴの庭と熱帯魚",
    species: "熱帯魚 / 枝サンゴの造形",
    inspiration: "沖縄美ら海水族館",
  },
  {
    id: "temperate",
    number: "04",
    side: 1,
    z: 0,
    title: "ゆれる海の森",
    subtitle: "THE LIVING FOREST",
    texture: asset("temperate-reef"),
    light: "#93d6ac",
    region: "三陸・湘南の沿岸展示に着想",
    description:
      "海藻が揺れる岩場は、身近な日本の海の風景。岩陰にひそむタコを探しながら、海の森をのぞいてみましょう。",
    highlight: "海藻の森の奥に隠れたタコ",
    species: "沿岸の魚 / タコ / 海藻の造形",
    inspiration: "仙台うみの杜水族館・新江ノ島水族館",
  },
  {
    id: "jelly",
    number: "05",
    side: -1,
    z: -16,
    title: "海月のプラネタリウム",
    subtitle: "FLOATING STARS",
    texture: asset("jellyfish"),
    light: "#b7a5ef",
    region: "山形のクラゲ展示に着想",
    description:
      "暗がりの中で、半透明の傘が静かに脈打つ。円柱の水槽に浮かぶ光を、呼吸をゆるめて眺める時間。",
    highlight: "円柱水槽に浮かぶクラゲ",
    species: "ミズクラゲをイメージした造形",
    inspiration: "鶴岡市立加茂水族館",
  },
  {
    id: "deep",
    number: "06",
    side: 1,
    z: -16,
    title: "深海の、その先へ",
    subtitle: "INTO THE ABYSS",
    texture: asset("deep-sea"),
    light: "#728ee3",
    region: "駿河湾の深海展示に着想",
    description:
      "光の届かない海にも、確かな暮らしがある。長い脚を広げるカニと岩場の陰影から、深海のスケールを感じてください。",
    highlight: "海底に佇むタカアシガニの造形",
    species: "タカアシガニ / 深海魚の造形",
    inspiration: "沼津港深海水族館",
  },
];

export const exhibitPalette = {
  sharkBack: "#527e92",
  sharkHead: "#638d9e",
  kelpStem: "#527d52",
  kelpLight: "#719b58",
  kelpDark: "#386e57",
  coralRose: "#d88b9c",
  coralGold: "#d9b17c",
  coralBlue: "#86b9bb",
  crab: "#d28d73",
};
