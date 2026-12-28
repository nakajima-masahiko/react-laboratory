/** この端末で最後に選んだ組。次に開いたときも、同じ組から始める */
import { HORSES } from './horses';
import { JOCKEYS } from './jockeys';
import { FIRST_PAIR } from './pair';
import type { Pair } from './pair';

const KEY = 'western-race:pair';

export function readChoice(): Pair {
  try {
    const [jockey, horse] = (localStorage.getItem(KEY) ?? '').split('/');
    return { jockey: JOCKEYS.find((j) => j.id === jockey) ?? FIRST_PAIR.jockey, horse: HORSES.find((h) => h.id === horse) ?? FIRST_PAIR.horse };
  } catch {
    return FIRST_PAIR;
  }
}
export function saveChoice({ jockey, horse }: Pair): void {
  try {
    localStorage.setItem(KEY, `${jockey.id}/${horse.id}`);
  } catch {
    // 保存できない設定でも、走りには影響しない
  }
}
