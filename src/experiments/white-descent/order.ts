import type { Variant } from "./trial";
export const questions = [
  "操作の気持ちよさ",
  "意図どおりに曲がれる",
  "ミスから立て直せる",
  "速さを感じる",
  "もう一本滑りたい",
];
export type Rating = {
  number: number;
  scores: number[];
  comment: string;
  runs: number;
  time: number;
  size: number[];
  muted: boolean;
  muteHistory?: boolean[][];
  lowMotion: boolean;
};
// Factoradic permutation. Reverse the same seed on the paired device.
export function assignment(seed: number, reverse: boolean) {
  const choices: Variant[] = ["B0", "A", "B", "C"],
    order: Variant[] = [];
  for (let n = 4; n > 0; n--) {
    order.push(choices.splice(seed % n, 1)[0]);
    seed = Math.floor(seed / n);
  }
  return reverse ? order.reverse() : order;
}
