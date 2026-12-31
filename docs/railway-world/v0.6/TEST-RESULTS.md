# v0.6 検証記録

基点 main 57cbf4f。Linux、Node 24.22.3、Chromium 156。画面は[画像一覧](VISUAL-REVIEW.md)参照。

| 試験 | 結果 |
|---|---|
| npm run railway:verify | 成功。変更前に退避した node_modules/.cache/railway と変更後の37ファイルを diff -rq で比較し差分なし |
| node --test scripts/railway-{city,stations,ui}.test.mjs | 25件成功。うち新規12件はID・駅参照・施設敷地と水域・徒歩接続・5経路の方向と線形・4サイズの座標変換と範囲制限 |
| npm run lint | 成功 |
| npm run build | 成功。HEADを別ディレクトリに展開しローカルのCandleCoreを配置。事前ビルド・tsc -b・Viteを実行。500kB超のチャンク警告あり |
| npx playwright test tests/browser/railway-world.spec.ts tests/browser/railway-ux.spec.ts | 9件成功。明暗・PC・タブレット・スマホ。最終の街区と配置調整前に実行 |
| railway-map-check（最終本番ビルド） | WebGL無効で4サイズの全域・6駅・高校・5経路、キーボード、拡縮、ピンチ、スワイプ、12往復。SwiftShaderで汐見3視点×4サイズ、全駅ホーム、時刻・画質・再生状態と地図の復帰を確認 |
| railway-audio-check（同上） | 成功。地図でAudioContextを休止、駅視点で同じ1個を再開。字幕、設定保存、離脱時の終了も確認 |

## ブラウザ検証の再現

本番ビルドを npm run preview -- --port 4260 で起動し、別端末で実行。システムのChromiumを使う場合は PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH を指定する。

```sh
export RAILWAY_ORIGIN=http://localhost:4260/react-laboratory/
node scripts/railway-map-check.mjs /tmp/maps
WEBGL=1 node scripts/railway-map-check.mjs /tmp/stations
node scripts/railway-audio-check.mjs /tmp/sound
```

実機のAndroid・iOS、Safari、公開Pages上での操作、長時間の負荷と音の聴感は未確認。プレビューは実際の操作を静止時間付きで編集し、最後の10秒は同じアプリのシーンを運行時刻07:04:51から毎秒5コマで採取。全体70秒・25fps符号化・無音。実時間の処理性能は示さない。
