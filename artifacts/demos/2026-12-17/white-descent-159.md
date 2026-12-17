# WHITE DESCENT 霧氷の沢 ｜ 試遊後に見る実操作記録

[60 秒の WebM](white-descent-159.webm)　[再滑走の画像](white-descent-159.png)　[計測値](white-descent-159.json)　[Playwright CLI ログ](../../white-descent-trial/demo/cli.txt)

2026 年 12 月 17 日（日本時間）、Playwright CLI 1.64.1、Chromium 156.0.8078.79、1280×720。通常ビルドの `http://127.0.0.1:4193/react-laboratory/#/experiments/white-descent/trial` で診断 API を使わずに「滑走をはじめる」をクリック。10 km/h 超を待ち、W で前傾、D で右へ操作した。岩で転倒し復帰。ゴール後に「もう一本」を押し、再び 10 km/h 超を確認、A で左へ切り、一時停止して再開ボタンを確認した。

元の 92.88 秒から 18〜78 秒を等速で抜粋した。動画は滑走途中から始まり、26.05 秒のゴール表示、再滑走、休止までを含む。転倒を含む操作例であり、最短ラインの実演ではない。ffprobe で VP9、1280×720、60.00 秒。20 fps で出力、無音。Cloud の低速な描画と録画負荷により動きは粗く、実時間とゲーム内のタイムは一致しない。実機の性能と音質は未確認。

[1 秒](../../white-descent-trial/demo/frame-1.png)、[30 秒](../../white-descent-trial/demo/frame-30.png)、[59 秒](../../white-descent-trial/demo/frame-59.png)と 5 秒ごとの画面を目視。岩の接近、転倒、復帰、加速、ゴール、再滑走時の傾きと雪煙を確認。黒画面や意図しない持続的な静止は見られなかった。操作注釈は左上のロゴに一時重なる。コンソールエラー 0、ReadPixels に伴う GPU 待ち警告 4 件。
