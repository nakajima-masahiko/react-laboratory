基点 main 10a1afb。railway:verify の37 JSONを /tmp/r05base に保存、640×360 Low の初回計測6.49fps。routeGeometry にカメラと軌道の既存式を移動。次は音源と同期。映像フレームは FILM=1 node scripts/railway-sound.mjs /tmp/film05 で未作成分を再開可能。

音源グラフ、車軸と距離、駅・通過予告、環境を実装。歩行距離と道路位置は描画式を共有。発車306秒、閉扉303〜304秒、到着274秒。次はオフライン出力と音量調整、設定UI、終了・巻き戻しの検証。

初期消音、音響設定、プリセット、字幕、設定保存、停止・破棄を統合。OfflineAudioContext による44.1kHzのステレオ出力を追加。WAV=1 node scripts/railway-sound.mjs /tmp/wav05a で初回測定。快速通過中に左右差が大きくなるため調整する。392pxと横長は収まるが360×640ではパネル下端と列車ボタンが重なるため余白を詰める。

音響修正。最寄り点と編成中央を混合し反響を左へ広げた。40Hzの音響更新に対して低FPSで同じ列車位置を繰り返す場合に、同じ時刻で基準を上書きしない。初回は混雑時に通過予告を検出できなかった。修正後は392pxで字幕撮影と閉鎖・再訪まで成功、合成タイムラインでも3秒の更新間隔で検証。横縦の設定パネルを確認。84秒の映像と5本のWAVは /workspace/shiomi05。残りはビルド、回帰、負荷比較、技術記録とPR。

最終実装 e2c6590。音声・映像・UI・計測・ブラウザ回帰は完了。実装は src/experiments/railway-world/audio、SoundPanel、index、routeGeometry、travel および各呼出元。scripts/railway-sound.mjs と railway-audio-check.mjs で再生成と検証。既存運行 JSON 37ファイル一致、単体6件、Playwright 9件、音響専用試験、lint、build成功。詳細は AUDIO-TEST と PERFORMANCE を参照。動画はこのディレクトリ、5本のWAVは作業環境 /workspace/shiomi05 に保存した。

次回は実機の等倍で ON/OFF を再測定し、通過時の音切れ・低域と字幕の視認性を確認。SwiftShaderで平均7.3%低下したので、無音バスの休止と更新頻度を実機結果に応じて検討する。自然なオリジナル放送音声は未収録。今後は権利確認した素材を Announcement の出力へ接続し、時刻移動時の取消も検証する。
