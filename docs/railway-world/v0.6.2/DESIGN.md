# 汐見の街を地図から組み立てる

基準は c722e25（#274）。作業中に加わった別実験の #275 を含む main 66bc3e6 にリベースした。運行・乗客生成・時計・音響の入力は従来どおり。駅で「街並み」を選ぶと視点だけが切り替わる。別の駅へ移るとホームに戻る。従来のモード0〜5と測定専用の6は予約し、7〜13を追加した。視点の座標と向きを音響の Listener も cameraPose から読む。

- [都市と施設](CITY-3D.md)・[高さ](TERRAIN.md)・[植生](VEGETATION.md)・[描画範囲](LOD.md)
- [画面の比較](VISUAL-REVIEW.md)・[性能](PERFORMANCE.md)・[試験](TEST-RESULTS.md)・[次回](NEXT.md)

## 更新の流れ

1. 地図の streets、city、buildings、routing を原本とする。Node 24で `node scripts/railway-bake.mjs`。出力 world/shiomi.json を直接修正しない。駅中心から東西800m以内の建物と交差する道路区間、施設、正門と運動施設、通学経路を数値小数6桁で固める。
2. `node --test scripts/railway-hill.test.mjs` が原本から再生成して照合する。港湾形状と標高関数は地図と描画で直接共有。起動時の3Dコードは全市の建物生成や経路探索、Canvas地図を必要としない。
3. scene の汐見への初回接近で斜面と街を構築。静止画用の draw も同じ経路を通る。株ごとのデータと街区は画質ごとに生成し、光・風・時計は既存ループで更新。視点を切り替えても都市の再構築はない。
4. 地図の選択施設に対応する視点があれば Information から visit を呼ぶ。地図を閉じても MapState の site と view が残り、復帰時に同じ徒歩線を再描画する。WebGLなしでも地図と経路探索は独立して利用可能。
