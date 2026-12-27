/**
 * フォーム（モーション）のデータ形式。
 *
 * 座標は選手基準: +X が選手の右、+Y が上、-Z がネット方向。右利きに正規化してある。
 * 位置ではなく「骨の向き」で持つので、どんな体格のモデルにもそのまま適用できる。
 */
export type Vec3 = [number, number, number];

export type StrokeId =
  | 'forehand'
  | 'backhand2'
  | 'backhand1'
  | 'slice'
  | 'sliceF'
  | 'dropF'
  | 'serve'
  | 'smash'
  | 'volleyF'
  | 'volleyB';

/** 骨の並び。親が必ず先に来る。 */
export const BONES = [
  'spine',
  'shoulders',
  'hips',
  'head',
  'gaze',
  'upperArmL',
  'foreArmL',
  'handL',
  'upperArmR',
  'foreArmR',
  'handR',
  'thighL',
  'shinL',
  'footL',
  'thighR',
  'shinR',
  'footR',
] as const;
export type BoneName = (typeof BONES)[number];

/** 1 コマの姿勢。向きは単位ベクトル、lift は地面から足が離れた高さ (m)。 */
export interface Pose {
  dirs: Record<BoneName, Vec3>;
  lift: number;
}

export interface StrokeMotion {
  id: string;
  stroke: StrokeId;
  /** コマ数は常に PREP + SWING + FOLLOW + 1 */
  poses: Pose[];
  /** 各区間の長さ（秒） */
  prepTime: number;
  swingTime: number;
  followTime: number;
  /** 元にした動画の本数と人数。手作りは 0 */
  clips: number;
  players: number;
}

/** 区間ごとの分割数。準備 → テイクバック完了 → インパクト → フォロースルー */
export const PREP = 20;
export const SWING = 14;
export const FOLLOW = 18;
export const IMPACT_INDEX = PREP + SWING;
export const FRAME_COUNT = PREP + SWING + FOLLOW + 1;

/** 骨格推定 (MediaPipe Pose) の 1 コマ。w = 世界座標(m) + 信頼度, i = 画像座標(0..1) */
export interface LandmarkFrame {
  w: number[][];
  i: number[][];
}

export interface LandmarkClip {
  fps: number;
  aspect: number;
  frames: (LandmarkFrame | null)[];
}
