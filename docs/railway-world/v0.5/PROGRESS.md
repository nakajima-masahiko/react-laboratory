基点 main 10a1afb。railway:verify の37 JSONを /tmp/r05base に保存、640×360 Low の初回計測6.49fps。routeGeometry にカメラと軌道の既存式を移動。次は音源と同期。映像フレームは FILM=1 node scripts/railway-sound.mjs /tmp/film05 で未作成分を再開可能。

音源グラフ、車軸と距離、駅・通過予告、環境を実装。歩行距離と道路位置は描画式を共有。発車306秒、閉扉303〜304秒、到着274秒。次はオフライン出力と音量調整、設定UI、終了・巻き戻しの検証。

初期消音、音響設定、プリセット、字幕、設定保存、停止・破棄を統合。OfflineAudioContext による44.1kHzのステレオ出力を追加。WAV=1 node scripts/railway-sound.mjs /tmp/wav05a で初回測定。快速通過中に左右差が大きくなるため調整する。392pxと横長は収まるが360×640ではパネル下端と列車ボタンが重なるため余白を詰める。
