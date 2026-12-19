import { useEffect, useState } from "react";
import type { PerfProbe, PerfSummary } from "./perf";

// Full course (#152): a live performance readout, shown when the page is
// opened with ?wdPerf=1 (also on the public build, so a real iPad or phone
// can be measured). Copy puts the summary and the browser's name on the
// clipboard for the issue.
export function PerfPanel({ probe }: { probe: PerfProbe }) {
  const [s, setS] = useState<PerfSummary>(() => probe.summary());
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setS(probe.summary()), 500);
    return () => clearInterval(id);
  }, [probe]);
  const copy = () => {
    const report = JSON.stringify(
      { ...probe.summary(), userAgent: navigator.userAgent, at: new Date().toISOString() },
      null,
      1,
    );
    void navigator.clipboard?.writeText(report).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  return (
    <section className="wd-perf" aria-label="性能計測" data-testid="wd-perf">
      <b>
        {s.fps} fps · p50 {s.p50} ms · p95 {s.p95} ms
      </b>
      <span>
        長いフレーム {s.long}/{s.frames} · 描画 {s.drawCalls} 回 ·{" "}
        {Math.round(s.triangles / 1000)}k 三角形
      </span>
      <span>
        {s.viewport} · DPR {s.dpr} → {s.resolution.toFixed(2)} · {s.quality}
        {s.heapMB !== null && ` · JS ${s.heapMB} MB`}
      </span>
      <span>
        GPU {s.renderer}
        {s.software && "（ソフトウェア描画）"}
      </span>
      <span className="wd-perf-actions">
        <button onClick={() => probe.reset()}>リセット</button>
        <button onClick={copy}>{copied ? "コピー済み" : "結果をコピー"}</button>
      </span>
    </section>
  );
}
