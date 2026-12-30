# 作業記録
- PR #267のマージを確認。origin/main f51b432からperf/shiomi-v031。v0.3の設計、性能、撮影、検証スクリプトを確認。scripts/railway-profile.mjsで初期化・同期と描画待ちを分けて測定。次は構成別診断。
- baseに5画質と6場面、partsに12種の診断結果、beforeに12視点を保存。線路と樹木、影、車両呼出を優先する。
- 部位試験で線路と影が重い。spatial.tsで区画ごとに視錐台と投影倍率で選別。cellsの5場面で形状維持、Standard先頭283078三角形。Autoと計測UIを実装。次は扉の描画集約。
- fleetで扉4群を同一形状・材質ごとに統合。Standardの短測定先頭187→157 calls、乗降の近接画像も確認。次は人物更新と遠景。
- peopleで低負荷の遠い関節、視野外省略、待機姿勢の再利用、航跡の面削減を確認。人物は約26m以内の画面外でも影を残す。次は影と遠方設備。
- railsで遠い枕木と金具を選別、影更新を制御。前面の移動3地点とホームを確認。次は全設定で再計測とUI検証。
- 最終計測はホームのStandardで三角形45.4%減、Calls 21.3%減、Lowで三角形35.8%減。12組の同条件画像を比較した。実機GPUは未計測。
- Monitor.tsx、benchmark.ts、style.cssの調整でグラフと配置を改善し、準備完了後から10秒ずつ測るようにした。scripts/railway-monitor.mjsで中止、復元、コピー、JSON/CSV、前回比、全画質30行を確認。既存ブラウザ8件合格。
- scripts/railway-soak.mjs相当の実時間30分で8970フレーム。soak.jsonlを保存。次は性能・画像の比較資料とPR。通常のprebuildはCandleCoreの環境変数未設定、既存パッケージを使用してビルド成功。
