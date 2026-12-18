import { skies, skyChoices } from "./sky";
import type { Edition } from "./edition";
export function TrialOptions({
  edition,
  play,
}: {
  edition: Edition;
  play: boolean;
}) {
  return (
    <div className="wd-comparison">
      {!play && (
        <p>
          フリー滑走で一つずつ変更できます。4本の評価を始めると設定を固定します。
        </p>
      )}
      <label>
        ハンドル
        <select
          name="steering"
          defaultValue={edition.cross ? "cross" : "horizontal"}
        >
          <option value="cross">十字</option>
          <option value="horizontal">横＋前傾・制動ボタン</option>
        </select>
      </label>
      <label>
        空
        <select name="sky" defaultValue={edition.sky}>
          {(["classic", ...skyChoices] as const).map((k) => (
            <option key={k} value={k}>
              {skies[k].label}
            </option>
          ))}
        </select>
      </label>
      <label>
        BGM
        <select name="music" defaultValue={edition.music}>
          <option value={0}>オフ</option>
          <option value={0.1}>小さめ</option>
          <option value={0.18}>標準</option>
        </select>
      </label>
      <label>
        <input type="checkbox" name="expert" defaultChecked={edition.expert} />
        上級操作（手動エッジ）
      </label>
    </div>
  );
}
