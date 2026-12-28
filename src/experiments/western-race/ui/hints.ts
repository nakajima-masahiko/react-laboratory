/** 走っている間に出す短い案内。説明を読まなくても、次に何をすればよいか分かるようにする */
import { LENGTH } from '../race/course';
import { placeOf, surround, wayOut } from '../race/field';
import type { Field } from '../race/field';
import { SPURS, progress } from '../race/race';
import type { Hit, RaceState } from '../race/race';

export const clock = (t: number): string => t.toFixed(2);

export const HITS: Record<Hit, string> = { just: 'ぴったり！', good: 'いいぞ', early: '早い', late: '遅い', hasty: 'あわてるな' };

export function hintFor(field: Field): string {
  const s = field.entries[0].state;
  const many = field.entries.length > 1;
  if (s.finish !== null) return many ? `${placeOf(field, 0)}着でゴール！` : 'ゴール！';
  if (s.t < 0) return s.t < -1.2 ? '位置について' : '用意…';
  if (s.t < 1.3) return 'スタート！';
  const left = LENGTH - progress(s);
  const onBeat = s.taps.just + s.taps.good;
  if (s.crowded) return '道の端です。内へ戻ります';
  if (s.spent && left > 60) return '息が切れた。「抑える」で息を入れよう';
  if (onBeat < 4 && s.run.v > 6.5) return '光の輪がボタンに重なるときに「追う」';
  if (many) {
    const { blocked, open } = wayOut(field, 0);
    if (blocked) return open === 0 ? '前がふさがった。空くのを待とう' : `前がふさがった。${open < 0 ? '左' : '右'}が空いている`;
  }
  if (left < 200 && left > 150) return s.spurs > 0 && s.stamina > 15 ? '残り200m！「気合い」で追い込め' : '残り200m！追い込め';
  if (s.stamina < 25 && left > 200) return '体力が少ない。「抑える」で息を入れよう';
  if (progress(s) > 480 && progress(s) < 580) return '町の入口。道が狭くなる';
  if (many) {
    const { footing, draft } = surround(field)[0];
    if (footing.soil === 'sand') return '深い砂。体力が減りやすい';
    if (footing.soil === 'mud') return 'ぬかるみ。伸びが鈍る';
    if (draft > 0.45 && left > 250) return '前の馬が風よけになる。体力が減りにくい';
    if (footing.soil === 'rut' && progress(s) < 300) return '固い轍。速く楽に走れる';
  }
  if (s.stamina < 62 && progress(s) > 200 && progress(s) < 320) return '追いすぎると、最後にばてる';
  return '';
}

/** 結果に添える一言。次の走りで試すことを 1 つだけ伝える */
export function adviceFor(s: RaceState, place: number | null = null): string {
  const { just, good, early, late, hasty } = s.taps;
  const all = just + good + early + late + hasty;
  if (place === 1) return s.stamina < 12 ? '体力を使い切った、見事な勝利です。' : `見事な勝利です。体力が ${Math.round(s.stamina)}% 残っていて、時計はまだ縮められます。`;
  if (all < 8) return '「追う」を光の輪に合わせて押すと、もっと伸びます。';
  if (hasty > all * 0.25) return '連打は体力を失うだけです。輪が重なる 1 回だけ押しましょう。';
  if ((just + good) / all < 0.6) return early > late ? '押すのが少し早めです。輪が縁に重なるまで待ちましょう。' : '押すのが少し遅めです。強い蹄の音に合わせてみましょう。';
  if (s.spent) return '途中でばてました。牧場のあたりで追う手を休めると、最後まで伸びます。';
  if (s.stamina > 25) return `体力が ${Math.round(s.stamina)}% 残りました。もっと早く仕掛けられます。`;
  if (s.spurs === SPURS) return '「気合い」を使っていません。大通りに入ったら使ってみましょう。';
  return '体力をほぼ使い切った、よい配分です。';
}
