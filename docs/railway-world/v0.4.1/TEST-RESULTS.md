# v0.4.1 検証記録

基点 6aa4099、実装 1bdd7da。Linux、Node 24.22.3、Playwright、Chromium と SwiftShader。ブラウザ試験は PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium を指定した。

| 検証 | 結果 |
|---|---|
| npm run railway:verify | 成功。変更前後で node_modules/.cache/railway を別々に保存し diff -rq を実行。3シード×4遅延×3運行案と集計の37 JSONがバイト単位で一致。engine.ts の差分なし |
| node --test scripts/railway-ui.test.mjs | 6件成功。9状態、開扉と待避・閉扉の競合、15分遅延2案、Auto境界値、3時間帯の欠落・重複・回転・非数、固定画質の選択 |
| npm run lint | 成功 |
| npm run build | 成功。依存パッケージの非推奨および500KB超のチャンク警告あり |
| npx playwright test tests/browser/railway-world.spec.ts | 1280×800、820×1180、390×844、844×390 の明暗各2件、合計8件成功 |
| npx playwright test tests/browser/railway-ux.spec.ts | 開発サーバーと最終ビルドの preview で各1件成功。DPR 2.75 のタッチ操作、上下移動・Enter・Esc・外側タップ・フォーカス復帰、運行中の行順、シーク、待避・抑止、7画像の読込、時刻変更、回転、映像のみからの復帰を確認 |

## 再現条件

- 新UI試験は360×640、375×667、392×779、430×932、844×390、820×1180、1280×760。既存試験と並行するため一時設定で URL を開発用5241、本番用4241に指定した。通常はリポジトリの標準設定で実行できる。
- 既存試験では指令画面で快速301を選んだ結果を、旧 select の内部値1から新ボタンの読み上げ名に変更して確認した。リトライなし、タイムアウト300秒で実施。既存試験開始後の時間帯パネルのフォーカス復帰と横画面余白の微調整は、最終ビルドの新UI試験と再撮影で検証した。
- private 依存の取得用 CANDLE_CORE_READ_TOKEN が無いため、実装コミットを一時ディレクトリに展開し、環境内の CandleCore 66f5fe4 を vendor/candle-core に展開して標準の prebuild 込みで実行した。作業ツリーでは既設のライブラリで npm --ignore-scripts run build も実行した。
- 画面は端末相当のビューポートで撮影した。Android 実機、Adreno 619 の速度、TalkBack・VoiceOver の読み上げ品質は未検証。実機ではリストの読み上げ順、選択位置への復帰、60fps近辺でのAuto判定を再確認したい。

## ベンチマークの操作確認

railway-day-check.mjs の一時コピーで、比較設定を朝・Autoの6場面に変更。7時間帯選択、日付をまたぐ景観再生、映像復帰、指令表示、ベンチマーク中止、再実行、JSON/CSV保存、時刻復元を確認した。392×779・DPR 1 の SwiftShader で各場面の平均は1.65〜5.36fps。別の試験との同時実行で、性能比較には使用できない。表示は基準未達の「画質をLowに変更して再測定してください」。快適・安定および3時間帯判定は単体試験で確認した。
