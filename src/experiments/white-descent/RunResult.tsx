import type { Best } from "./records";

// Full course (#151): the confirmed result of a finished run. It renders as
// soon as the run ends; the celebration plays behind it and retry never
// waits for it.
export function RunResult({
  run,
  best,
  improved,
}: {
  run: Best;
  best: Best | null;
  improved: boolean;
}) {
  return (
    <div className="wd-result" data-testid="wd-result">
      {improved && <strong className="wd-record">自己ベスト更新</strong>}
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
        {best && (
          <div>
            <dt>自己ベスト</dt>
            <dd data-testid="wd-best">
              {best.time.toFixed(2)} <small>秒</small>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
