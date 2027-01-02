import { useEffect, useRef, useState, type RefObject } from 'react';
import { benchmark, device, distribution, recommendation, save, snapshot, type Report } from './benchmark';
import { levels, type Quality } from './morning';
import type { Run } from './engine';
import type { createScene } from './scene';

type View = ReturnType<typeof createScene>;
const storageKey = 'railway-benchmark-031';
function previous() {
  try {
    const item = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (['0.3.1', '0.4', '0.4.1', '0.5', '0.6.3'].includes(item?.version) && Array.isArray(item.rows))
      return item as Report;
  } catch {
    /* Private browsing may block storage. */
  }
}
function Results({ report, prior, close }: { report: Report; prior?: Report; close: () => void }) {
  const [message, setMessage] = useState('');
  const comparable =
    prior &&
    !prior.resized &&
    !report.resized &&
    prior.width === report.width &&
    prior.height === report.height &&
    prior.dpr === report.dpr;
  async function copy() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setMessage('コピーしました');
    } catch {
      setMessage('コピーできません。JSONを保存してください。');
    }
  }
  return (
    <div className="rw-report" role="dialog" aria-label="性能テスト結果">
      <button onClick={close}>閉じる</button> <b>性能テスト結果</b>
      <p>
        {report.resized
          ? '測定中に画面サイズが変わりました。向きを固定して再測定してください。'
          : '画質判定　' + recommendation(report)}{' '}
        {report.width}×{report.height} DPR {report.dpr}
      </p>
      <div className="rw-scroll">
        <table>
          <thead>
            <tr>
              {[
                '設定',
                '景観',
                '場面',
                'FPS',
                '前回比',
                '中央値 ms',
                'p95 ms',
                '最大 ms',
                'Calls',
                '三角形',
                '解像度',
                '実効画質',
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r) => {
              const prev =
                comparable &&
                prior.rows.find(
                  (p) => (p.period ?? '朝') === r.period && p.name === r.name && p.quality === r.quality,
                );
              return (
                <tr key={r.quality + r.period + r.name}>
                  {[
                    r.quality,
                    r.period,
                    r.name,
                    r.fps.toFixed(1),
                    prev ? ((r.fps / prev.fps - 1) * 100).toFixed(1) + '%' : '—',
                    r.median.toFixed(1),
                    r.p95.toFixed(1),
                    r.max.toFixed(1),
                    Math.round(r.calls),
                    Math.round(r.triangles),
                    r.resolution,
                    r.effective,
                  ].map((v, i) => (
                    <td key={i}>{v}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>同じ画面サイズ・DPR・設定での前回FPSと比較</p>
      <button onClick={() => save(report, true)}>JSON保存</button>{' '}
      <button onClick={() => save(report, false)}>CSV保存</button>{' '}
      <button onClick={copy}>テキストをコピー</button> {message}
    </div>
  );
}
type Props = {
  view: RefObject<View | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  normal: Run;
  camera: string;
  quality: Quality;
  job: Quality[] | null;
  setJob: (q: Quality[] | null) => void;
  hide: () => void;
  playing: boolean;
};
export function Monitor({ view, canvas, normal, camera, quality, job, setJob, hide, playing }: Props) {
  const [city, setCity] = useState(false);
  const [period, setPeriod] = useState(420);
  const [target, select] = useState('current'),
    [small, fold] = useState(false),
    [status, show] = useState('準備中');
  const [result, setResult] = useState<Report>(),
    [prior, setPrior] = useState(previous);
  const last = useRef(prior);
  const [data, publish] = useState<ReturnType<typeof snapshot> & { times: number[] }>();
  useEffect(() => {
    if (!job || !canvas.current) return;
    return benchmark(
      canvas.current,
      normal,
      job,
      period ? [period] : [420, 1065, 1260],
      show,
      (r) => {
        setPrior(last.current);
        last.current = r;
        try {
          localStorage.setItem(storageKey, JSON.stringify(r));
        } catch {
          /* Keep the in-memory result. */
        }
        setResult(r);
        setJob(null);
      },
      city,
    );
  }, [canvas, normal, job, setJob, period, city]);
  useEffect(() => {
    if (job || small || result) return;
    const times: number[] = [];
    let last = 0,
      updated = 0;
    let scene: View | null = null;
    const connect = requestAnimationFrame(() => {
      scene = view.current;
      if (!scene) return;
      const current = scene;
      publish({ ...snapshot(current), times: [] });
      scene.observe((now) => {
        if (last && playing) {
          times.push(now - last);
          if (times.length > 120) times.shift();
        }
        last = now;
        if (now - updated >= 450 || !updated || !playing) {
          updated = now;
          publish({ ...snapshot(current), times: times.slice() });
        }
      });
    });
    return () => {
      cancelAnimationFrame(connect);
      scene?.observe(null);
    };
  }, [view, job, small, quality, camera, playing, result]);
  if (job)
    return (
      <div className="rw-meter running" role="status">
        {status} <button onClick={() => setJob(null)}>中止</button>
      </div>
    );
  if (result) return <Results report={result} prior={prior} close={() => setResult(undefined)} />;
  const times = data?.times ?? [],
    peak = Math.max(5, ...times.slice(-60).map((t) => 1000 / t)),
    ms = times.at(-1),
    stats = ms ? distribution(times) : null;
  return (
    <aside className="rw-meter" aria-label="描画性能">
      <button onClick={() => fold(!small)}>{small ? '展開' : '折りたたむ'}</button>{' '}
      <button onClick={hide}>閉じる</button>
      {!small && (
        <>
          <div>
            {quality} → {data?.effective} · {camera}
          </div>
          {data && (
            <>
              <div>
                {stats && ms
                  ? (1000 / ms).toFixed(1) +
                    ' FPS  平均 ' +
                    stats.fps.toFixed(1) +
                    '  ' +
                    ms.toFixed(1) +
                    ' ms  p95 ' +
                    stats.p95.toFixed(1)
                  : playing
                    ? '測定中'
                    : '一時停止'}
              </div>
              <div className="rw-graph">
                {times.slice(-60).map((t, i) => (
                  <i key={i} style={{ height: Math.max(3, Math.min(100, 100000 / t / peak)) + '%' }} />
                ))}
              </div>
              <div>
                Calls {data.calls} △ {data.triangles} {data.resolution} DPR {devicePixelRatio}
              </div>
              <div>
                Geometry {data.geometries} Texture {data.textures} GL {data.programs}
              </div>
              <div>
                {data.gpuMs != null ? 'GPU ' + data.gpuMs.toFixed(2) + ' ms  ' : ''}
                {device().heap ? 'Heap ' + Math.round(device().heap! / 1048576) + ' MB' : ''}
              </div>
              <div>
                街 {data.people}人（関節 {data.updated}人）自転車 {data.bicycles} 車 {data.cars} ·{' '}
                {data.lifeMs.toFixed(2)} ms
              </div>
              <div className="rw-gpu" title={data.gpu}>
                {data.gpu}
              </div>
            </>
          )}
          <select
            aria-label="測定コース"
            value={city ? 'city' : 'rail'}
            onChange={(e) => setCity(e.target.value === 'city')}
          >
            <option value="rail">鉄道 6場面</option>
            <option value="city">街並みと境界 7場面</option>
          </select>
          <select aria-label="測定時間帯" value={period} onChange={(e) => setPeriod(+e.target.value)}>
            <option value={420}>朝</option>
            <option value={1065}>夕暮れ</option>
            <option value={1260}>夜</option>
            <option value={0}>3時間帯比較</option>
          </select>
          <select aria-label="測定画質" value={target} onChange={(e) => select(e.target.value)}>
            <option value="current">現在の画質</option>
            {levels.map((q) => (
              <option key={q}>{q}</option>
            ))}
            <option value="all">全画質</option>
          </select>
          <button
            onClick={() =>
              setJob(target === 'all' ? [...levels] : [target === 'current' ? quality : (target as Quality)])
            }
          >
            性能テストを実行
          </button>
        </>
      )}
    </aside>
  );
}
