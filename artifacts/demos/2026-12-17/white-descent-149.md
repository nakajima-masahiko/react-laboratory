# WHITE DESCENT 02・通常ビルドの滑走

[動画](white-descent-149.webm)・[プレビュー](white-descent-149.png)・[測定結果と警告](white-descent-149.json)・[実行記録](../../white-descent-carving/demo/cli.txt)

2026年12月17日（日本時間）、Playwright CLI 1.64.1、Chromium 156.0.8078.79、1280×720。撮影先は `http://127.0.0.1:4180/react-laboratory/#/experiments/white-descent`。ローカルの通常ビルドで検証APIを使わず、クリックで開始し、A・Dで左右旋回、Wで前傾、Spaceでジャンプ、Sで制動、一時停止と再開を行った。速度表示が10を超え、再開ボタンが出現することを確認した。

ffprobeで59.55秒・1280×720。VP9、20 fps、無音、速度変更なし。開始から[1秒](../../white-descent-carving/demo/frame-0.png)、[29秒](../../white-descent-carving/demo/frame-1.png)、[58秒](../../white-descent-carving/demo/frame-2.png)と5秒間隔の抽出画面を目視した。選手の傾き、雪煙、滑走跡、速度と残距離の変化を確認。黒画面や持続的な静止は見られなかった。開始時はスクロールできるメニューの下端で開始ボタンの一部が隠れ、クリック時に表示位置が変わる。操作ラベルは一時的に左上のロゴ付近に重なる。コンソールエラー0、WebGLのReadPixelsによるGPU待ちの警告4件。実機の描画性能は未確認。

全コース完走と、ジャンプ中の状態・タッチ同時入力は[別の実操作試験](../../white-descent-carving/RESULTS.md)で確認した。
