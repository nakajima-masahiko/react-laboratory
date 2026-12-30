# 進捗
- 基準撮影済み。screens/base の10枚、/tmp/base02 に運行JSON 37点、/tmp/perfbase に計測値。次は空と海、沿岸、線路。
- 光・海・岬・沿線。固定した山の裏面が追尾を遮るため遠景の基準点を移動し、俯瞰は海向きに変更。次は車両。
- 車両。キャブの不透過壁を除去、表示器と部品の位置、反射特性を再調整。近景の木が一部追尾を遮る。次は駅と街の仕上げ。
- 駅・人。柵をカメラ後方に移し、ホーム床、架線梁、木、追尾の遮りを修正。近景基準点では駅名標が手前すぎるため再配置予定。
- 近接での駅名表示を調整。Lowの初回測定は描画呼出287回で、部品の材質と形状を統合後は133回。scripts/railway-visual.mjs が10場面と5段階の測定を担当する。初版の37 JSONと railway:verify の出力に差なし。次は端末テストと成果物。
- 比較用10場面と全設定の計測が完了。結果は PERFORMANCE.md と measurements/*.json。UIで停止中に画質を変えると投影行列が未更新になる不具合を発見。初回描画で再計算し、駅時計を再撮影して確認。修正前の試験は中断し、ビルドし直して8条件を再実行中。次はブラウザ結果と映像の確認・PR。
- 信号灯の上下分離とHigh・Ultraの砕石表面、レール頭部を調整。補助視点で信号と扉を再確認。次は最終計測と回帰結果の記録。

## 検証と引き継ぎ

- npm run railway:verify 成功。変更前と変更後の node_modules/.cache/railway を diff -rq で比較、37 JSONが完全一致。npm run lint 成功。
- この環境では非公開のCandleCoreを別途ビルドし、node_modulesから参照。既存prebuildによるvendorの上書きを避け、npm --ignore-scripts run build -- --outDir /tmp/shiomi02-build で本体のtsc -bとViteを実行、成功。大きなチャンクの警告あり。
- 投影修正後、信号・砕石最終調整前に Playwright tests/browser/railway-world.spec.ts が8/8合格。1280×800、820×1180、390×844、844×390のlight・darkでカメラ、時刻、指令、遅延判断、リセット、再訪を確認。lightでは画質変更も確認。端末はChromiumの画面サイズによる模擬。
- 同時期のブラウザ映像はStandard 960×540、270コマを33.75秒に編集した無音の別添。描画速度の実測には使わない。
- 最終版の scripts/railway-visual.mjs 完走。10場面を再確認、5設定の計測を更新した。次は実機GPUの測定、影の再利用と遠景LOD、俯瞰の街並みの改善。
