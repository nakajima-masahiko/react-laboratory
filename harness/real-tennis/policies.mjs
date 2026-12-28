/**
 * プレイヤーの方策。画面から読み取れること（両者の位置と速さ、来る球、打つ合図）だけを見て、
 * 打ち方・狙い・ためを決める。乱数は試合ごとの種から作る rnd だけを使う。
 *
 * decide(view, memo, rnd) => { shot, x, power } | null（null は押さない）
 */
const side = (v) => (v >= 0 ? 1 : -1);

/** 相手から遠い側。動いている相手には、逆を突ける側 */
const open = (view) => (Math.abs(view.foe.x) > 0.5 ? -side(view.foe.x) : -side(view.foe.vx || 1));

export const POLICIES = {
  idle: { label: '操作しない', decide: () => null },
  center: { label: '中央に安全に返す', decide: () => ({ shot: 'drive', x: 0, power: 0.2 }) },
  power: { label: '同じ側へ強打を繰り返す', decide: () => ({ shot: 'drive', x: 0.8, power: 1 }) },
  corners: {
    label: '左右を交互に狙う',
    decide: (_, memo) => {
      memo.last = -(memo.last ?? 1);
      return { shot: 'drive', x: memo.last * 0.8, power: 0.5 };
    },
  },
  driveDrop: {
    label: 'ドライブとドロップを組み合わせる',
    decide: (view, memo, rnd) => {
      memo.deep = (memo.deep ?? 0) + 1;
      if (memo.deep > 2 && view.foe.depth > 10) {
        memo.deep = 0;
        return { shot: 'drop', x: open(view) * 0.6, power: 0.5 };
      }
      return { shot: 'drive', x: (rnd() < 0.5 ? -1 : 1) * 0.7, power: 0.5 };
    },
  },
  tactical: {
    label: '相手の位置を見て選ぶ',
    decide: (view, memo, rnd) => {
      const x = open(view);
      const wide = Math.abs(view.foe.x) > 1.6;
      if (view.foe.depth < 6.5) return rnd() < 0.5 ? { shot: 'lob', x: x * 0.4, power: 0.5 } : { shot: 'drive', x: x * 0.85, power: 0.6 };
      // 走らされたら、時間を作って立て直す
      if (view.run > 3.3) return { shot: 'slice', x: x * 0.4, power: 0.3 };
      if (view.foe.depth > 12.4 && wide && view.run < 1.6 && rnd() < 0.4) return { shot: 'drop', x: x * 0.6, power: 0.5 };
      // 相手が崩れていて、自分に余裕があるときだけ強く打つ
      if (wide && view.run < 1.6) return { shot: 'drive', x: x * 0.8, power: 0.75 };
      return { shot: 'drive', x: x * 0.8, power: 0.5 };
    },
  },
  // 1 つの打ち方だけに頼る。どれかが飛び抜けて強ければ、駆け引きが要らないゲームになっている
  onlyHard: { label: '空いた側へ全力の強打だけ', decide: (view) => ({ shot: 'drive', x: open(view) * 0.8, power: 1 }) },
  onlyDrop: { label: 'ドロップだけ', decide: (view) => ({ shot: 'drop', x: open(view) * 0.7, power: 0.5 }) },
  onlySlice: { label: 'スライスだけ', decide: (view) => ({ shot: 'slice', x: open(view) * 0.7, power: 0.5 }) },
  onlyLob: { label: 'ロブだけ', decide: (view) => ({ shot: 'lob', x: open(view) * 0.5, power: 0.5 }) },
};
