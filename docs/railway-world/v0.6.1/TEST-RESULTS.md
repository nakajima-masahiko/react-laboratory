# 試験記録

基点 a7ceeb1。Node 24 / Chromium 156。システムのChromiumを使う場合は PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium を設定する。

|実行|確認結果|
|---|---|
|npm run railway:verify|合格。実装前後の node_modules/.cache/railway を diff -rq で比較し37ファイルに差分なし|
|node --test scripts/railway-{city,stations,ui}.test.mjs|29件合格。うち都市16件|
|npm run lint|合格|
|npm run build|合格。HEADを隔離ディレクトリに展開し、ローカルのCandleCoreを配置してprebuild、tsc -b、Viteを実行。既存の500kB超チャンクの警告あり|
|railway-map-check.mjs|WebGL無効で4画面、WebGL有効で汐見の3視点・全駅ホームへの移動と復帰を確認。ブラウザ例外なし|
|railway-audio-check.mjs|成功。音響設定、字幕、地図で休止、駅視点で再開、離脱で終了|
|Playwright railway-world / railway-ux|9件成功。鑑賞・時間帯選択・画質・指令・比較・遅延判断・明暗設定を検証|

## 範囲

- 都市はID、駅位置、敷地と街路、建物と水域・線路・他棟、教育施設の運動場、固定シードの再生成、歩行網の接続性を検査。小グラフで迂回・直通・立体交差・歩行不可、実データで全施設の始終点・距離・再探索・5旅程・商店街立ち寄り・上下線を確認。水域チェックは標本点での検査を含む。
- 地図は1280×800、392×779、844×390、820×1180で全域、6駅の周辺・詳細・施設・経路、漁港・市場、高校、5旅程を撮影。全25施設を駅一覧から選択。縦横の切替時に選択と中心・倍率が維持されることを確認。キーボード・CDPタッチ操作・ピンチ・12往復も実行。
- 既存Playwrightと音響試験は校庭レイアウトの最終修正前に実行。修正後にビルド、単体、運行、lint、地図のWebGL有無両方の試験を再実行。
- 実機Android / iOS、Safari、聴感、公開Pages上の配信は未検証。[性能の測定条件](PERFORMANCE.md)も参照。

## 再現

npm run build 後、Playwright試験と独立したポートで npm run preview -- --port 4262 を起動。

```sh
export RAILWAY_ORIGIN=http://localhost:4262/react-laboratory/
node scripts/railway-map-check.mjs /tmp/maps
WEBGL=1 node scripts/railway-map-check.mjs /tmp/station
node scripts/railway-audio-check.mjs /tmp/audio
node scripts/railway-atlas-perf.mjs
npx playwright test tests/browser/railway-world.spec.ts tests/browser/railway-ux.spec.ts --timeout=300000 --retries=0
```
