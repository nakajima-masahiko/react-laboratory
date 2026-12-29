import { memo } from 'react';
import { edges, frame, position, stations, type Run, type Train } from './engine';
import { type Options, type Case, clock, label, late, names } from './presentation';
type ChartProps = { run: Run; plan: Run; pick: (i: number) => void; selected: number };
const Lines = memo(function Lines({ run, plan, pick, selected }: ChartProps) {
  return (
    <>
      {[plan, run].map((a, j) =>
        a.trains.map((t, i) => (
          <polyline
            clipPath={j ? 'url(#rw-elapsed)' : undefined}
            key={j + '-' + i}
            onClick={() => pick(i)}
            className={!j ? 'planned' : selected === i ? 'active' : t.s.fast ? 'express' : 'local'}
            points={t.frames
              .flatMap((f, k) =>
                k % 3 || f.x > 10000
                  ? []
                  : [66 + ((k + t.begin) * 112) / 600 + ',' + (28 + position(t.s, f.x) * 0.018)],
              )
              .join(' ')}
          >
            <title>{label(t)}</title>
          </polyline>
        )),
      )}
    </>
  );
});
function Diagram({ run, plan, pick, selected, time }: ChartProps & { time: number }) {
  return (
    <svg viewBox="0 0 840 225" aria-label="計画と実績の運行図表">
      {stations.map((s, i) => (
        <g key={s}>
          <text x="0" y={32 + i * 36}>
            {s}
          </text>
          <path d={'M66 ' + (28 + i * 36) + 'h755'} className="grid" />
        </g>
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <g key={i}>
          <text x={66 + i * 112} y="13">
            {clock(i * 600).slice(0, 5)}
          </text>
          <path className="grid" d={'M' + (66 + i * 112) + ' 22v186'} />
        </g>
      ))}
      <defs>
        <clipPath id="rw-elapsed">
          <rect x="66" width={(time * 112) / 600} height="225" />
        </clipPath>
      </defs>
      <Lines {...{ run, plan, pick, selected }} />
      <path className="express" d={'M' + (66 + (time * 112) / 600) + ' 20v192'} />
    </svg>
  );
}
export function Control({ run, plan, selected, pick, time }: ChartProps & { time: number }) {
  const locks = run.locks[Math.floor(time)] ?? {};
  const auth = run.permits[Math.floor(time)] ?? {};
  const chosen = run.trains[selected];
  const approach = auth.D3800;
  const merge = auth.D4050;
  return (
    <div>
      <h2>
        線区指令 <span>星川中央 → 海浜公園</span>
      </h2>
      <div className="rw-scroll">
        <svg viewBox="0 0 840 151" aria-label="線路と閉塞">
          {stations.map((s, i) => (
            <text key={s} x={50 + i * 147} y="19" textAnchor="middle">
              {s}
            </text>
          ))}
          <path className="grid" d="M50 79H785M50 118H785M304 79L320 47H368L384 79M50 47L78 79" />
          {[false, true].map((up) =>
            edges.map((e, i) => {
              const x = 50 + position({ up } as Train['s'], e) * 0.0735;
              const y = up ? 118 : 79;
              const owner = locks[(up ? 'U' : 'D') + e];
              return (
                <g key={Number(up) + '-' + i}>
                  <path
                    className={owner ? 'active' : 'local'}
                    d={'M' + x + ' ' + y + 'h' + (up ? -1 : 1) * ((edges[i + 1] ?? 11000) - e) * 0.0735}
                  />
                  <circle cx={x} cy={y} r={owner ? 5 : 2} />
                </g>
              );
            }),
          )}
          <text x="376" y="49">
            {run.signals[Math.floor(time)] ? '◯ 進行' : '× 停止'}
          </text>
          {run.trains.map((t, i) => {
            const a = frame(t, time);
            if (!a) return null;
            const x = 50 + position(t.s, a.x) * 0.0735;
            const y = t.s.up
              ? 118
              : (a.x >= 3900 && a.x < 4050 && !t.s.fast) || (t.s.fast && a.x < 50)
                ? 47
                : 79;
            return (
              <g key={i} onClick={() => pick(i)} className="rw-marker">
                <circle cx={x} cy={y} r={7} />
                <text x={y === 47 ? x - 36 : x} y={y + (t.s.up ? 22 : -9)} textAnchor="middle">
                  {t.s.id} +{late(t, plan.trains[i], time)}s
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p>
        汐見 分岐 {approach ?? '開放'} ／ 待避線 {locks.L3900 ?? '空き'} ／ 本線 {locks.D3900 ?? '空き'} ／
        合流 {merge ?? '開放'} ・ {label(chosen)} 使用中{' '}
        {Object.keys(locks)
          .filter((k) => locks[k] === chosen.s.id)
          .join('、') || 'なし'}
      </p>
      <div className="rw-row">
        {run.trains.map((t, i) => (
          <button key={i} aria-pressed={selected === i} onClick={() => pick(i)}>
            {label(t)} +{late(t, plan.trains[i], time)}秒
          </button>
        ))}
      </div>
      <h2>
        運行図表 <span>破線は計画 ・ 縦線まで実績 ／ 太線は選択列車</span>
      </h2>
      <div className="rw-scroll">
        <Diagram {...{ run, plan, pick, selected, time }} />
      </div>
    </div>
  );
}
export function Comparison({ options, choose }: { options: Options; choose: (key: Case) => void }) {
  const { hold, first, best } = options;
  const diff = hold.minutes - first.minutes;
  return (
    <div>
      <h2>
        15分抑止 <span>07:04:34 汐見駅</span>
      </h2>
      <p>快速301は星川中央で 07:17:27 まで抑止。普通101を先に出しますか？ 後続103も追跡します。</p>
      <div className="rw-scroll">
        <table>
          <thead>
            <tr>
              {['運行', '人・分', '最大遅延', '301以外の遅れ', '未着'].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(['normal', 'hold', 'first'] as const).map((k) => {
              const a = options[k];
              return (
                <tr key={k}>
                  <th>{names[k]}</th>
                  <td>{a.valid ? a.minutes.toFixed(1) : '未完了'}</td>
                  <td>{a.max}秒</td>
                  <td>{a.affected}本</td>
                  <td>{a.missing}人</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h2>推薦 {best === first ? '普通を先に出す' : '待避維持'}</h2>
      <p>
        B − C ＝ {diff.toFixed(1)}{' '}
        人・分。全需要を既知として全員の到着まで予測し、平常より遅れた人数別の累計時間が小さい案を優先。同点は待避維持。
      </p>
      <div className="rw-row">
        {(['hold', 'first'] as const).map((k) => (
          <button key={k} disabled={!options[k].valid} onClick={() => choose(k)}>
            {k === 'hold' ? '待避を維持' : '普通を先に出す'}
            {!options[k].valid && '（進路競合または未達）'}
          </button>
        ))}
      </div>
      <h2>
        乗客ごとの変化 <span>B → C</span>
      </h2>
      {[-1, 1].map((sign) => {
        const g = first.riders.find(
          (r, i) => Math.sign((r.arrival ?? 0) - (hold.riders[i].arrival ?? 0)) === sign,
        );
        if (!g) return null;
        const b = hold.riders[g.id];
        return (
          <p key={sign}>
            {stations[g.from]} → {stations[g.to]} {g.count}人 {b.train}便 {clock(b.arrival!)} → {g.train}便{' '}
            {clock(g.arrival!)}（{Math.abs(g.arrival! - b.arrival!)}秒{sign < 0 ? '短縮' : '増加'}）
          </p>
        );
      })}
    </div>
  );
}
