# WHITE DESCENT — 白銀の滑降

Issue #148: 北向きの1.8 kmコースを山頂から麓まで滑る、最初のプレイ可能版。

## 遊ぶ

実験一覧 → WHITE DESCENT →「滑走をはじめる」。自然に加速します。

| 操作 | PC | タッチ（通常ブラウザー・縦横対応） |
|---|---|---|
| 旋回 | ← → / A D | 左の仮想スティックを左右にドラッグ |
| 前傾 | ↑ / W 長押し | 右「前傾」長押し |
| 制動・停止 | ↓ / S 長押し | 右「ブレーキ」長押し |
| 一時停止・再開 | Esc / 画面ボタン | 画面ボタン |
| リトライ | R / 画面ボタン | 停止・完走画面の「リトライ」 |

左右の指を同時に使えます。回転・画面サイズ変更・タブ非表示・フォーカス喪失・pointercancelは入力を解放して一時停止。勝手に再開しません。全操作44 CSS px以上。ジャイロ、全画面、外付けキーボードは不要です。左右端ではコース内へ制限され、樹木は走行帯の外です（衝突ゲームは後続）。

## 設計

- `engine.ts`: 純粋TS。メートル・秒、120 Hz固定ステップ。1フレーム最大0.1秒・12ステップ。超過分は破棄し復帰直後の暴走を防止。斜面の勾配重力、摩擦と空気抵抗、最大速度23/28 m/s、旋回角の緩和、制動、完走・リセット。
- 標高はseed 147の頂点関数 + 10m格子内の三角形補間。GPU地形も同じ頂点・対角線。接地はその面上（ジャンプ・転倒は未実装）。
- `scene.ts`: Three.js追従カメラ、独自の雪山・樹木・人物・スキー板・コースマーカー・ゴール・リングバッファのシュプール。静的景物は材質別結合。pixel ratio上限1.5（描画が遅い場合は段階的に0.5まで自動低減）。RAF、ResizeObserver、イベント、geometry/material、rendererを解放。
- `use-descent.ts`: キー集合・pointer ID別入力、ライフサイクル。React表示更新は最大10Hz、物理・描画はReactの外。
- `Controls.tsx`: Pointer Events / capture / cancel / capture喪失。左スティックの所有者は1本、右の前傾と制動は複数指対応。制動優先の物理。
- 実験固有のalpine意味色トークンをUIと3Dで共有。light/darkで同じ雪山表現。
- HashRouter / Vite baseに従い `/react-laboratory/#/experiments/white-descent`。

新規依存なし。既存Three.js（MIT）・React（MIT）を使用。全景物は手続き生成で外部画像・フォント・通信なし。

## 試験

```sh
npm ci
npm run build
npm run lint
npm run test:white-descent
npm run test:kart-rush
# 観測APIを含む検証ビルド（公開しない）
VITE_WHITE_DESCENT_TEST=1 npm run build
npm run test:browser:white-descent
# 最後に通常ビルドへ戻す
npm run build
```

全体ビルドには既存candle-core checkoutが必要。配置手順は `vendor/candle-core/README.md`。

開発時または明示的な試験ビルドだけ `window.__WHITE_DESCENT__` を提供：`snapshot()`（コピー）、`setInput(input)`、`step(seconds)`（最大180秒）、`auto(boolean)`（簡易センタリング滑走）。通常配信ビルドでは未定義。seedは開発・試験限定URLの `?wdSeed=23#/experiments/white-descent`、またはエンジンのconstructorで指定。UI操作の完走試験はsnapshotだけ読み、step/setInput/autoを使いません。

結果・画像は [試験証跡](../../../artifacts/white-descent/RESULTS.md)。実機Safari・Androidの評価は別途必要です。

既存lintの修正に関連する回帰は `WD_REGRESSION=1 npm run test:browser:white-descent -- --grep "abyss race (1440x900|390x844) / light|DOM fallback|lint boundary regression"`。通常ビルドのAPI非公開確認は `WD_PRODUCTION=1 npm run test:browser:white-descent`。
