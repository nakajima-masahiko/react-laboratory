/**
 * 自分で用意した動画からフォームを取り出す。
 * 骨格推定 (MediaPipe Pose Landmarker) はブラウザの中で動き、動画はどこにも送信しない。
 */
import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import { normalizeClip } from '../motion/normalize';
import type { CameraSide } from '../motion/normalize';
import type { LandmarkClip, LandmarkFrame, StrokeId, StrokeMotion } from '../motion/types';

const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';

export interface AnalyzeOptions {
  stroke: StrokeId;
  side: CameraSide;
  hand: 'right' | 'left';
  /** スロー再生の動画なら 4 や 8。実際の速さに直すために使う */
  slow: number;
  start: number;
  end: number;
  onProgress: (ratio: number, message: string) => void;
  signal: AbortSignal;
}

let landmarker: Promise<PoseLandmarker> | null = null;

async function load(): Promise<PoseLandmarker> {
  const { PoseLandmarker: Landmarker } = await import('@mediapipe/tasks-vision');
  const create = (delegate: 'GPU' | 'CPU') =>
    Landmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    });
  return create('GPU').catch(() => create('CPU'));
}

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => done(new Error('動画の読み取りが止まりました')), 8000);
    const ok = () => done();
    const bad = () => done(new Error('動画を読み取れませんでした'));
    function done(error?: Error) {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', ok);
      video.removeEventListener('error', bad);
      if (error) reject(error);
      else resolve();
    }
    video.addEventListener('seeked', ok);
    video.addEventListener('error', bad);
    video.currentTime = time;
  });
}

let stamp = 0;

export async function analyzeVideo(video: HTMLVideoElement, id: string, o: AnalyzeOptions): Promise<StrokeMotion> {
  o.onProgress(0, '骨格推定AIを読み込んでいます（初回は約 13MB）');
  landmarker ??= load();
  let ai: PoseLandmarker;
  try {
    ai = await landmarker;
  } catch {
    landmarker = null;
    throw new Error('骨格推定AIを読み込めませんでした。通信環境を確かめて、もう一度お試しください。');
  }
  // スロー動画は同じ動きに多くのコマがあるので、実時間で 60 コマ/秒を上限に取り出す
  const fps = Math.min(60, 30 * o.slow);
  const step = o.slow / fps;
  const total = Math.max(2, Math.floor((o.end - o.start) / step));
  const frames: (LandmarkFrame | null)[] = [];
  video.pause();
  for (let i = 0; i < total; i++) {
    o.signal.throwIfAborted();
    await seek(video, Math.min(video.duration - 0.001, o.start + i * step));
    stamp += 1000 / fps;
    const r = ai.detectForVideo(video, stamp);
    const w = r.worldLandmarks[0];
    const p = r.landmarks[0];
    frames.push(w && p ? { w: w.map((q) => [q.x, q.y, q.z, q.visibility ?? 1]), i: p.map((q) => [q.x, q.y]) } : null);
    o.onProgress((i + 1) / total, `骨格を推定しています ${i + 1} / ${total} コマ`);
  }
  const clip: LandmarkClip = { fps, aspect: video.videoWidth / Math.max(1, video.videoHeight), frames };
  const found = frames.filter(Boolean).length;
  if (found < total * 0.6) {
    throw new Error(`全身が写っているコマが足りません（${total} コマ中 ${found} コマ）。全身が大きく写った動画を選んでください。`);
  }
  const result = normalizeClip(clip, o.stroke, id, {
    side: o.side,
    mirror: o.hand === 'left',
    // 後方からの映像はテレビ中継などの望遠、それ以外は近くから撮ったスマートフォンとみなす
    fov: o.side === 'back' ? 10 : 45,
  });
  if (!result) throw new Error('スイングを見つけられませんでした。1 回のスイング全体が入るように範囲を調整してください。');
  return result.motion;
}
