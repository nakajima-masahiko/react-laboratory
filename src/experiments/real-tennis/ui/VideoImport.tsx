import { useEffect, useRef, useState } from 'react';
import type { CameraSide } from '../motion/normalize';
import { STROKES, STROKE_LABELS } from '../motion/library';
import type { StrokeId, StrokeMotion } from '../motion/types';

interface Props { onDone: (motion: StrokeMotion, name: string) => void; onClose: () => void }

const MAX_SECONDS = 6;

export function VideoImport({ onDone, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  const [stroke, setStroke] = useState<StrokeId>('forehand');
  const [side, setSide] = useState<CameraSide>('back');
  const [hand, setHand] = useState<'right' | 'left'>('right');
  const [slow, setSlow] = useState(1);
  const [range, setRange] = useState({ start: 0, length: 3, max: 0 });
  const [progress, setProgress] = useState<{ ratio: number; message: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  useEffect(() => () => abort.current?.abort(), []);

  const limit = MAX_SECONDS * slow;
  const run = async () => {
    const el = video.current;
    if (!el || !file) return;
    const control = new AbortController();
    abort.current = control;
    setError('');
    setProgress({ ratio: 0, message: '準備しています' });
    try {
      const { analyzeVideo } = await import('../video/analyze');
      const motion = await analyzeVideo(el, `custom-${stroke}-${Date.now()}`, {
        stroke, side, hand, slow, start: range.start, end: Math.min(range.max, range.start + range.length),
        onProgress: (ratio, message) => setProgress({ ratio, message }), signal: control.signal,
      });
      onDone(motion, file.name);
    } catch (e) {
      if (!control.signal.aborted) setError(e instanceof Error ? e.message : '解析に失敗しました');
    } finally {
      if (!control.signal.aborted) setProgress(null);
    }
  };
  const seekTo = (t: number) => { if (video.current) video.current.currentTime = t; };

  return (
    <div className="rt-modal rt-import" role="dialog" aria-modal="true" aria-label="動画から取り込む">
      <header>
        <h2>動画から取り込む</h2>
        <button type="button" onClick={onClose}>閉じる</button>
      </header>
      <p>1 人の全身が写った動画を選ぶと、骨格推定AIがフォームを取り出し、試合で使えるようになります。解析はこの端末の中だけで行い、動画は送信しません。</p>
      <label className="rt-file">
        <input
          type="file" accept="video/*" disabled={progress !== null}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setError('');
            setRange({ start: 0, length: 3, max: 0 });
            setFile({ url: URL.createObjectURL(f), name: f.name.replace(/\.\w+$/, '') });
          }}
        />
        <span>{file ? `別の動画を選ぶ（${file.name}）` : '動画を選ぶ'}</span>
      </label>
      {file && (
        <>
          <video
            ref={video} src={file.url} muted playsInline controls={progress === null} preload="auto"
            onLoadedMetadata={(e) => {
              const max = e.currentTarget.duration;
              if (!Number.isFinite(max)) { setError('長さの分からない動画は解析できません。'); return; }
              setRange({ start: 0, length: Math.min(max, limit), max });
            }}
            onError={() => setError('このブラウザでは再生できない形式です。MP4 (H.264) をお試しください。')}
          />
          <fieldset disabled={progress !== null}>
            <label>種目<select value={stroke} onChange={(e) => setStroke(e.target.value as StrokeId)}>{STROKES.map((s) => <option key={s} value={s}>{STROKE_LABELS[s]}</option>)}</select></label>
            <label>撮影位置<select value={side} onChange={(e) => setSide(e.target.value as CameraSide)}>
              <option value="back">選手の後ろから（テレビ中継など）</option>
              <option value="front">選手の正面から（ネット側）</option>
              <option value="right">選手の右側から</option>
              <option value="left">選手の左側から</option>
            </select></label>
            <label>利き手<select value={hand} onChange={(e) => setHand(e.target.value as 'right' | 'left')}><option value="right">右</option><option value="left">左</option></select></label>
            <label>再生の速さ<select value={slow} onChange={(e) => {
              const v = Number(e.target.value);
              setSlow(v);
              setRange((r) => ({ ...r, length: Math.min(r.max - r.start, MAX_SECONDS * v) }));
            }}><option value={1}>通常</option><option value={2}>1/2 スロー</option><option value={4}>1/4 スロー</option><option value={8}>1/8 スロー</option></select></label>
            <label className="is-wide">開始 {range.start.toFixed(1)} 秒<input type="range" min={0} max={Math.max(0, range.max - 0.5)} step={0.1} value={range.start} onChange={(e) => {
              const start = Number(e.target.value);
              setRange((r) => ({ ...r, start, length: Math.min(r.length, r.max - start) }));
              seekTo(start);
            }} /></label>
            <label className="is-wide">長さ {range.length.toFixed(1)} 秒<input type="range" min={0.5} max={Math.max(0.5, Math.min(limit, range.max - range.start))} step={0.1} value={range.length} onChange={(e) => {
              const length = Number(e.target.value);
              setRange((r) => ({ ...r, length }));
              seekTo(Math.min(range.max, range.start + length));
            }} /></label>
          </fieldset>
        </>
      )}
      {progress && <div className="rt-progress" role="status"><progress value={progress.ratio} max={1} /> {progress.message}</div>}
      {error && <p className="rt-error" role="alert">{error}</p>}
      <div className="rt-actions">
        <button type="button" className="is-primary" disabled={!file || range.max === 0 || progress !== null} onClick={() => void run()}>フォームを取り出す</button>
      </div>
    </div>
  );
}
