# 検証記録

- npm run railway:verify 成功。変更前の node_modules/.cache/railway を別名で保存し、変更後と diff -qr で37ファイル一致。
- node --test scripts/railway*.test.mjs は37件成功。原本照合、IDと地区境界、25施設、駅・音響カメラ、敷地と街路、地盤・水域、既存の運行状態・画質判定など。建物の判定は原本矩形が対象で、全装飾の当たり判定ではない。
- npm run lint、tsc -b、本番ビルド成功。通常のpredevはCANDLE_CORE_READ_TOKEN未設定で停止したため、開発サーバーはViteを直接起動。本番はコミットを一時領域に展開し、環境内の既存CandleCoreチェックアウトをvendorに配置、書込可能なnpmキャッシュを使い npm run build を実行。既存のサイズ警告あり。
- npx playwright test tests/browser/railway-world.spec.ts は8件成功。明暗・4画面。railway-map-check.mjs は WebGL 無効、有効の両方でPASS。1280×800、392×779、844×390、820×1180。railway-audio-check.mjs 成功。railway-monitor.mjs は通常、CITY=1 の双方で中止復元、完走とJSON/CSV保存を確認。
- railway-city-tour.mjs は392×779のタッチ操作で全25施設の徒歩経路→3D→地図、表示位置と見出しの復帰に成功。railway-stream-check.mjs は古い非同期結果の除外、6駅3周と解放を検証。
- 既存ブラウザ一式はM7版、追加の施設往復はM8中に実施。その後の植栽・柵・学校調整を含む最終版は本番ビルド、型、lint、Node、運行差分、ストリーミング試験、代表地点の再撮影で確認。実機の試験は未実施。

ブラウザ用スクリプトは PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH に Chromium、RAILWAY_ORIGIN と UI_ORIGIN に末尾 /react-laboratory/ 付きURLを指定。stream-check はソースを直接importするため Vite 開発サーバーを使用する。map-check は WEBGL=1 の有無を切り替える。
