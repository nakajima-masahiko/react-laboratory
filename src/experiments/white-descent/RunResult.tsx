import type { Best } from "./records";
import { GATE_PENALTY, medal, type Medal } from "./trial";
import type { Ranked } from "./field";
import { northRidge, type Course } from "./courses";

const medalNames: Record<Medal, string> = {
  gold: "金メダル",
  silver: "銀メダル",
  bronze: "銅メダル",
};

// Full course (#151): the confirmed result of a finished run. It renders as
// soon as the run ends; the celebration plays behind it and retry never
// waits for it.
export function RunResult({
  run,
  best,
  improved,
  scored = true,
  course = northRidge,
  ranking = [],
}: {
  run: Best;
  best: Best | null;
  improved: boolean;
  // Free Ride and the lesson: time, speed and falls only, no gates.
  scored?: boolean;
  course?: Course;
  // The order at the finish when AI skiers were along (#153 phase 5).
  ranking?: Ranked[];
}) {
  if (!scored)
    return (
      <div className="wd-result" data-testid="wd-result" data-scored="false">
        <dl>
          <div>
            <dt>タイム</dt>
            <dd data-testid="wd-result-time">
              {run.time.toFixed(2)} <small>秒</small>
            </dd>
          </div>
          <div>
            <dt>最高速</dt>
            <dd>
              {Math.round(run.topSpeed)} <small>km/h</small>
            </dd>
          </div>
          <div>
            <dt>転倒</dt>
            <dd>
              {run.falls} <small>回</small>
            </dd>
          </div>
        </dl>
      </div>
    );
  const won = medal(run.score, course.medals);
  return (
    <div className="wd-result" data-testid="wd-result">
      <div className="wd-badges">
        {won && (
          <strong className={`wd-medal wd-medal-${won}`} data-medal={won}>
            {medalNames[won]}
          </strong>
        )}
        {improved && <strong className="wd-record">自己ベスト更新</strong>}
      </div>
      {ranking.length > 0 && (
        <ol className="wd-ranking" aria-label="順位" data-testid="wd-ranking">
          {ranking.map((r) => (
            <li key={r.id} data-you={r.id === "you"}>
              <b>{r.name}</b> {r.score.toFixed(2)}
            </li>
          ))}
        </ol>
      )}
      <dl>
        <div>
          <dt>記録</dt>
          <dd data-testid="wd-result-score">
            {run.score.toFixed(2)} <small>秒</small>
          </dd>
        </div>
        <div>
          <dt>ゲート</dt>
          <dd data-testid="wd-result-gates">
            {course.gates.length - run.missed}/{course.gates.length}
            {run.missed > 0 && (
              <small> +{(run.missed * GATE_PENALTY).toFixed(0)}秒</small>
            )}
          </dd>
        </div>
        <div>
          <dt>最高速</dt>
          <dd>
            {Math.round(run.topSpeed)} <small>km/h</small>
          </dd>
        </div>
        <div>
          <dt>転倒</dt>
          <dd>
            {run.falls} <small>回</small>
          </dd>
        </div>
        {best && (
          <div>
            <dt>自己ベスト</dt>
            <dd data-testid="wd-best">
              {best.score.toFixed(2)} <small>秒</small>
            </dd>
          </div>
        )}
      </dl>
      <p className="wd-result-note">
        滑走 {run.time.toFixed(2)} 秒
        {run.missed > 0 &&
          ` ＋ ゲート不通過 ${run.missed} × ${GATE_PENALTY} 秒`}
      </p>
    </div>
  );
}
