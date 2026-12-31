# 検証手順と結果

比較元は main 8e19acd。Node 24.22.3、Linux、Chromium 156.0.8078.79。Playwright はシステム Chromium と SwiftShader を使用した。

|対象|結果|
|---|---|
|npm run railway:verify|変更前後の node_modules/.cache/railway の37ファイルを diff -rq で比較し差分なし。engine.ts、ダイヤ、遅延計算に変更なし|
|node --test scripts/railway-{ui,stations}.test.mjs|13件成功。6駅で普通101の停車位置、床内、視線、時間と選択列車からの独立、リスナー座標・方向と速度、始終点、計測カメラを含む|
|npm run lint|成功|
|npm run build|成功。通常の tsc -b と Vite に加え、実装コミット 6953812 の作業コピーに既存の CandleCore 66f5fe4 を展開して prebuild から検証。既存の大きなチャンクの警告あり|
|railway-station-check.mjs|成功。停止中の6駅×3視点、番号・名称・信号、同じ駅を列車視点から再選択、入線前の301と終了後の101を選択して追尾、駅の復元、画質変更、夜景の保持を確認。横幅超過、ページ例外なし|
|railway-day-check.mjs|成功。7プリセット、日付境界、映像のみ、指令と鑑賞の時計分離。長時間の18場面計測は未実施|
|railway-sound.mjs (CHECK)|成功。接近・離脱・運転席の周波数比は1.096・0.920・1。既存のシーク後の残音検証は0|
|railway-audio-check.mjs|成功。汐見の快速放送中に青葉川へ移り字幕消去を確認。一時停止して全駅の車両近景を切り替え、AudioContext は1つで running を保持。指令への移動で suspended、画面離脱で closed|
|Playwright railway-world.spec.ts、railway-ux.spec.ts|9件成功、再試行なし。幅1280・820・390・844の明暗、画質、指令、遅延、比較、再訪、モバイル操作。初回ビルドで開始し、カメラボタン整列後に最終ビルドで UX 1件と開発版で全駅画面試験も再実行し成功|

## 画面と音の再検証

Vite 開発サーバーをポート5252で起動し、リポジトリのルートで以下を実行する。Chromium のパスは環境に合わせる。

```sh
export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
export RAILWAY_ORIGIN=http://localhost:5252/react-laboratory/
node scripts/railway-station-check.mjs /tmp/station-ui
COMPARE=1 PROFILE=4 SURVEY=1 EMPTY=1 node scripts/railway-stations.mjs /tmp/station-scenes
CHECK=1 node scripts/railway-sound.mjs
node scripts/railway-audio-check.mjs /tmp/station-audio
UI_ORIGIN=$RAILWAY_ORIGIN node scripts/railway-day-check.mjs /tmp/station-day
```

実機の回転・タップ感度、端末GPUでのFPS、左右の聞こえ方と残響の聴感は未確認。試聴時はイヤホンで汐見のホームを1倍で再生し、07:04:43の通過予告から快速通過までに別駅へ移動して比較する。

## 別配布の動画

shiomi-v051-preview.mp4 は48秒、640×360、H.264、6コマ/秒、AACステレオ、2,603,261バイト。各駅8秒ずつ、設備2秒・近景3秒・ホーム3秒。各カットで運行時刻を編集し、同じ時刻・駅・視点・景観時刻でアプリの AudioEngine を OfflineAudioContext に出力。音量調整と冒頭・末尾のフェードを適用。実時間の再生速度や滑らかさの測定には使えない。
