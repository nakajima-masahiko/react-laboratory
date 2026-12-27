# REAL TENNIS — フォーム再現3Dテニス

`#/experiments/real-tennis`。上級者の動画を骨格推定AIで解析し、そのフォームで打つ 3D テニス。
打つ動きは手作りのアニメーションではなく、動画から測った動きを実時間で再生している。

## 操作

| 操作 | PC | タッチ |
| --- | --- | --- |
| ドライブ（サーブのトスと打球も） | SPACE / Z / J | ドライブ |
| スライス（手前を狙うとドロップ） | X / K | スライス |
| ロブ（サーブではスピン） | C / L | ロブ |
| 狙い・移動 | 矢印 / WASD | スティック |
| 一時停止 | ESC | 一時停止 |

打点に出る輪が中心の輪に重なった瞬間に押すと PERFECT。早いと引っ張り、遅いと流れ、どちらも威力と正確さが落ちる。

## 構成

- `motion/` — フォーム。DOM にも three.js にも依存しない
  - `normalize.ts` 骨格推定の結果 1 本 → 利き手・時間・傾きをそろえたフォーム。集計スクリプトとブラウザの両方が使う
  - `expert-motions.json` 8 種目の標準フォーム（自動生成。手で編集しない）
  - `skeleton.ts` 骨の向き → 関節位置、`racket.ts` ラケットの向き（推定）、`analysis.ts` 関節角度
- `game/` — 物理・得点・AI・進行。1/120 秒の固定刻み。DOM に依存しない
- `render/` — three.js。`rig.ts` が全身の姿勢を作り、`athlete.ts` が関節位置から体の表面を毎フレーム張る
- `video/analyze.ts` — ブラウザ内での動画解析（MediaPipe）。動画は送信しない
- `ui/`・`use-tennis.ts` — React 側。試合の状態は `Tennis` が持ち、React は約 10Hz で読む

## 標準フォームの作り方

THETIS の RGB 動画から、上級者 24 人（p32〜p55）× 8 種目 × 2 本 = 384 本を使用。

```bash
python scripts/tennis-motion/extract_pose.py <動画> <landmarks> <pose_landmarker_heavy.task>
node --import ./scripts/tennis-motion/ts-resolve.mjs scripts/tennis-motion/build-motions.mjs <landmarks>
```

1. MediaPipe Pose Landmarker (heavy) で 33 点の 3D 位置を推定
2. 画角による遠近のゆがみを骨ごとに補正し、両足の高さから傾きを直す
3. 右利きにそろえ、テイクバック完了とインパクトを検出して時間をそろえる
4. 種目ごとに中心的なフォームに近い 8 人を選び、骨の向きを平均する

動画と 1 本ごとの骨格データはリポジトリに入れない。

## 分かっていること（再調査しないために）

- **THETIS の動画の多くは左右が反転している。** Kinect の仕様。振りの向きで人ごとに多数決して直す。ボレーは振りが小さく、単独では判定できない。
- **MediaPipe の世界座標は遠近のゆがみを含む。** 近距離・広角の動画では、後ろの足が 15〜20cm 浮き、サーブの打点が体の後ろになる。`undoPerspective` で骨ごとに視線の傾きを戻すと直る。Kinect の縦の画角は 48.6 度とした。
- **素振りでは手首の最速が打点より後に来る。** 25ms 戻した時刻をインパクトとしている。この値は見た目から決めた。
- **ラケットは骨格推定の対象外。** 向きは `racket.ts` の要所の値を補間した推定で、測定値ではない。
- THETIS は 17〜18fps と粗い。複数人の平均で、コマの間を補っている。
- 平均すると極端な姿勢は和らぐ。トロフィーポーズの左膝は 46 度で、論文のまとめの値（64.5 ± 9.7 度、Jacquier-Bret & Gorce 2024）より浅い。
- `@mediapipe/tasks-vision` の wasm は `?url` で同じサイトから配信する。モデル（約 9MB）だけは実行時に Google の配布元から読む。
- ヘッドレス Linux で Python 版 MediaPipe を使うには `libegl1` と `libgles2` が要る。

## 検証

- `npm run test:real-tennis` — 得点・物理・フォーム・試合の進行
- `npx playwright test tests/browser/real-tennis.spec.ts` — 6 種類の画面サイズ、練習、タッチ、取り込みの失敗

## 出典

- THETIS: S. Gourgari, G. Goudelis, K. Karpouzis, S. Kollias, "THETIS: Three Dimensional Tennis Shots, A Human Action Dataset", CVPR Workshops 2013. https://github.com/THETIS-dataset/dataset
  リポジトリに利用条件の明記はなく、論文の引用が求められている。ここで配布するのは 8 人を平均した骨の向きだけで、動画や個人ごとのデータは含まない。
- J. Jacquier-Bret, P. Gorce, "Kinematics characteristics of key point of interest during tennis serve among tennis players: a systematic review and meta-analysis", Frontiers in Sports and Active Living, 2024.
