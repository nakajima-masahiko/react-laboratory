# WHITE DESCENT 01 — 初滑り

- URL: `/react-laboratory/#/experiments/white-descent`（通常build、Cloud内preview port 3000）
- Playwright CLI 1.64.1 / Chromium 156.0.8078.79 / Linux software GPU / 1280×720
- 実UIで開始→自然加速→A/D旋回→W前傾→S制動→画面ボタンで一時停止/再開。状態書き換え、mock、試験API使用なし。
- CLI `video-start` / `video-chapter` / `video-show-actions` / `run-code` / `video-stop` を使用。元録画78.12秒の6–66秒を速度変更なしで切り出し、VP9 / 20fpsへ再圧縮。冒頭のチャプターは切り出し範囲外、操作注釈は実操作のもの。
- 待機は録画の見やすさのためだけに使用。UI準備はlocatorで確認。開始・中間・末尾を画像抽出して、正しいルート、雪山・人物・HUDの描画、地形と数値の変化を確認。黒画面・全編静止ではない。
- console.error 0。画像読み取りに伴うsoftware GPUのReadPixels stall警告4件。録画のために物理を変更していない。
- 60秒のデモだけで完走を証明しない。別途、実時間でのPC・スマホ・タブレット完走とリトライをPlaywrightで検証し、[ログ・テレメトリ](../../white-descent/RESULTS.md)に保存。
- 音声は実装範囲外。このWebMに音声なし。実機iPhone/iPad/Android/Safariは未確認。低いGPU性能では自動解像度低減が働く。
