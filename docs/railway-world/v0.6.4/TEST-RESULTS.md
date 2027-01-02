# 検証記録

基点 7e880a9（#282 を含む main）。Chromium と SwiftShader を使用。Android 実機と実音の聴取は未確認。

|試験|結果|
|---|---|
|node --test scripts/railway*.test.mjs|45件成功。既存37と追加8|
|npm run railway:verify|成功。基点で退避した出力と node_modules/.cache/railway を diff -qr で比較、37ファイルの内容に差分なし|
|npm run lint|成功|
|npm run build|成功。tsc -b 含む。既存の大きいチャンクの警告あり|
|npx playwright test tests/browser/railway-world.spec.ts|8件成功。1280×800、820×1180、390×844、844×390 の明暗|
|railway-map-check.mjs|WebGLなし・WEBGL=1の両方で成功。地図の開閉12回でも確認|
|railway-city-tour.mjs|全25施設の往復成功|
|railway-stream-check.mjs|古い読込の破棄、6地区3周のGPU資源数確認。詳細は [性能](PERFORMANCE.md)|
|railway-audio-check.mjs|成功。音響開始・停止、地図と指令の休止、画面離脱と設定復元|
|railway-monitor.mjs|標準と CITY=1 の両方成功。中止・復元、結果の出力。外部リソースの証明書警告あり。ページ例外は空|
|railway-life-check.mjs|392×779から844×390へ回転。停止中の表示設定、時刻維持、6駅切替、シネマ表示を確認|
|railway-life-capture.mjs|15場面。時刻指定による連続画像とMP4。比較は [映像評価](VISUAL-REVIEW.md)|

追加単体テストでは個体の決定性、表示量、25入口と寄り道経路、鉄道余白、活動量と朝夕の向き、速度と段高、停止と再開、車線と車間、バス、横断時の制動を検査した。全物体の相互干渉を網羅するものではない。

本番ビルドは各コミットの git archive を一時ディレクトリに展開し、環境の CandleCore を vendor に配置して実施。既存ブラウザ一式は M8 ビルド、追加UIと音響再検証は M9。昼の方向切替修正後に Node、運行照合、lint、型検査、本番ビルド、朝夜の再撮影、地区試験を実施した。M9.1で既存Playwright全件は再実行していない。
