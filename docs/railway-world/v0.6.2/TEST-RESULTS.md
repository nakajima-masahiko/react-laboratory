# 検証記録

Linux、Node 24、Chromium、Playwright。GPU描画はSwiftShader。すべてリポジトリのルートから実行。

| 検証 | 結果 |
|---|---|
| npm run railway:verify | 成功。実装前に退避した37 JSONとdiff -rqで差分ゼロ |
| node --test scripts/railway-{hill,city,stations,ui}.test.mjs | 34件通過。抽出一致、全棟の基礎と街路、校庭、種子、リスナー、既存徒歩経路・状態・画質判定 |
| npm run lint、npx tsc -b | 通過 |
| npm run build | クリーンな作業コピーに連携先candle-coreを展開しprebuildを含め成功。Viteの大チャンク警告あり |
| npx playwright test tests/browser/railway-world.spec.ts tests/browser/railway-ux.spec.ts | 9件通過。明暗、列車選択、時計、画質、追い越し、遅延、指令、比較、離脱・再訪 |
| scripts/railway-map-check.mjs | WebGL無効と有効の両方で通過。25施設、歩行、回転、連続開閉、汐見高校→高台→港→地図、元の選択・位置・倍率を確認 |
| scripts/railway-audio-check.mjs | 駅変更、音量、字幕、地図休止、復帰、終了時の解放に成功 |
| scripts/railway-monitor.mjs | 中止・復元、現在設定とAuto各6場面、JSON・CSV・コピー・前回比較に成功 |
| scripts/railway-vistas.mjs | LowからUltraまで同じ植栽の根元を照合。Lowで街並み7視点とホームを3周。照合は幹の中心行列から軸方向と継ぎ代を差し引く |

実装途中に四隅だけの採寸で造成端の住宅が約2.5cm地盤に入るケースを発見し、面内を含む採寸に変更。Lowで花のインスタンスが0件の際に色配列を参照する問題も撮影時に修正。

ブラウザ回帰は段階的に実施。既存9件は2回目の景観調整後、地図・音響・モニターはc40cb05の本番ビルド。最後の可視判定キャッシュと植栽検索の調整後には、型・Lint・ビルド・運行照合・Node試験・WebGL直接描画を再実施。実機のタッチ操作、GPU時間、長時間の発熱、実音の聴感は未確認。
