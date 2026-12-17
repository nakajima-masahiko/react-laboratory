import type { Edition } from "./edition";
import { useState } from "react";
import { questions, type Rating } from "./order";
import type { Variant } from "./trial";

export function RatingPanel({
  number,
  onBack,
  onRate,
}: {
  number: number;
  onBack: () => void;
  onRate: (scores: number[], comment: string) => void;
}) {
  const [scores, setScores] = useState(() => questions.map(() => 0));
  return (
    <form
      className="wd-ratings"
      onSubmit={(e) => {
        e.preventDefault();
        if (scores.every(Boolean))
          onRate(
            scores,
            String(new FormData(e.currentTarget).get("note") ?? ""),
          );
      }}
    >
      <h2>試遊 {number} の感想</h2>
      <p>1 あてはまらない → 5 あてはまる</p>
      {questions.map((question, i) => (
        <fieldset key={question}>
          <legend>{question}</legend>
          <div>
            {[1, 2, 3, 4, 5].map((score) => (
              <label key={score}>
                <input
                  type="radio"
                  name={"q" + i}
                  value={score}
                  required
                  checked={scores[i] === score}
                  onChange={() =>
                    setScores(scores.map((v, k) => (k === i ? score : v)))
                  }
                />
                <span>{score}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <label>
        コメント（任意・個人情報は入力しないでください）
        <textarea maxLength={400} name="note" rows={2} />
      </label>
      <div className="wd-trial-actions">
        <button type="button" onClick={onBack}>
          戻る
        </button>
        <button className="wd-go" disabled={!scores.every(Boolean)}>
          {number === 4 ? "評価を完了" : "次の番号へ"}
        </button>
      </div>
    </form>
  );
}

const descriptions = {
  B0: "基準",
  A: "ターンの速度維持",
  B: "切り返しの応答",
  C: "雪煙・板の音・カメラ",
};
export function Results({
  ratings,
  seed,
  reverse,
  order,
  device,
  edition,
}: {
  ratings: Rating[];
  seed: number;
  reverse: boolean;
  order: Variant[];
  device: string;
  edition?: Edition;
}) {
  const [open, reveal] = useState(false);
  const report = JSON.stringify(
    {
      version: edition ? 162 : 159,
      edition,
      device,
      seed,
      reverse,
      questions,
      ratings,
      order: open ? order : undefined,
    },
    null,
    2,
  );
  return (
    <div className="wd-sheet">
      <article>
        <small>FIELD NOTES / 04</small>
        <h2>4本の評価を記録しました。</h2>
        <p>
          順序シード {seed} ・ {reverse ? "逆順" : "正順"}
          <br />
          もう一台で試す場合、下の対応表を開く前に、同じシードで逆の順序を指定してください。
        </p>
        <p>記録はこの画面にのみ残ります。離れる前に保存してください。</p>
        <a
          className="wd-export"
          download={
            (edition ? "white-descent-162-" : "white-descent-") + seed + ".json"
          }
          href={
            "data:application/json;charset=utf-8," + encodeURIComponent(report)
          }
        >
          {open ? "対応表付きで保存" : "番号だけで保存"} ↓
        </a>
        <details>
          <summary>評価記録を表示・コピー</summary>
          <textarea
            readOnly
            rows={7}
            value={report}
            aria-label="評価記録"
            onFocus={(e) => e.currentTarget.select()}
          />
        </details>
        {open ? (
          <ol>
            {order.map((v, i) => (
              <li key={v}>
                試遊 {i + 1} {v} ·{" "}
                {descriptions[v as keyof typeof descriptions]}
              </li>
            ))}
          </ol>
        ) : (
          <button onClick={() => reveal(true)}>
            全端末の試遊を終えて対応表を開く
          </button>
        )}
        <p>
          <a href="#/experiments/white-descent">通常コースに戻る</a>
        </p>
      </article>
    </div>
  );
}
