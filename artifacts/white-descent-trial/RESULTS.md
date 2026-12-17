# 360 m でラインを選ぶ余地は生まれたか

**試遊前はここで止めてください。** [番号だけで試す手順](../../docs/white-descent-trial/PLAYTEST.md)を先に開きます。以下は設計・検証用の資料です。体感、酔い、実機での聞こえ方、再挑戦したくなるかは人間評価待ちです。

## 固定した条件と区間

[事前条件](../../docs/white-descent-trial/CONTRACT.md)は bd78f75、#149 の記録は d77acf0、比較する実装は 1fb7bdb。#160 マージ時点の 1ea6d77 に対し、同じ 18 m/s からの 360 m 到達 tick と到達前の全 tick の位置・速度・板の向き・進行方向・エッジ・転倒数を照合した。open の当初 20 入力 × 6 seed で入力・到達時間・運動のハッシュが [120/120 一致](short/audit.json)。この後に加えた 9 方策は別扱い。標準モデルは sidecut、初心者補助あり、雪質 auto、感度 1。[各案の変更量と設計根拠](../../docs/white-descent-trial/ADR.md)を参照。

全区間で前傾する操作と、操舵しないことを分けて評価した。tuck は操舵入力 0 の前傾、coast は操舵 0 の自然滑走。どちらも初心者の自動回避は有効なので軌跡は厳密な直線にならない。arc は前傾のまま tick 0、350、880、1410 に +0.26、−0.26、+0.26、−0.26 と切り返し、1585 で離す。shelf は前傾せず左 −0.76 を 295 tick、336〜375 で制動する。いずれも操作列を途中で補正しない。

### B0 で地形だけを変更した結果

秒単位、各 seed 29 方策。open は既存コースの最初の 360 m。grove は同じ斜面に岩群と外側の深雪を加えた試遊区間。2 つの地形でゴール位置は同じ。最右列は別枠で 154 通りの片側操舵を総当たりした最良値。

| seed | open tuck | open arc | grove coast | grove tuck | grove arc | grove shelf | grove 片側最良 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 14.883 | 15.250 | 23.692 | 22.483 | 15.217 | 19.825 | 15.492 |
| 23 | 14.733 | 15.075 | 23.367 | 22.183 | 15.058 | 19.533 | 15.500 |
| 42 | 14.608 | 14.950 | 23.142 | 21.975 | 14.925 | 19.300 | 15.317 |
| 147 | 14.175 | 14.492 | 23.025 | 21.825 | 14.492 | 18.592 | 14.525 |
| 2026 | 14.708 | 15.058 | 23.333 | 22.150 | 15.033 | 19.500 | 15.475 |
| 65537 | 14.542 | 14.875 | 23.033 | 21.867 | 14.850 | 19.167 | 15.217 |

![seed 147 の横位置と速度を前進距離に対してプロット](lines.svg)

上段は左から右へ進む。中央から上下 30 m だけを表示。灰は岩と木、薄青は深雪。下段は同じ距離での速度。橙の前傾直進が中央の岩に当たり失速し、紫の外側ラインは深雪をかすめて速度を保つ。[描画コード](plot.mjs)は保存座標を読み、ゲームを起動しない。

- open 最速は全 6 seed とも tuck。grove 最速は全 6 seed とも arc。tuck は各 1 回衝突、arc と shelf は無衝突。前傾自体にはなお利点がある。arc から前傾を外すと平均 14.929 → 16.867 秒。無操舵に短い制動だけを足すと前傾あり 22.529 秒、なし 23.746 秒。初期の制動案 safe は 24.583 秒・計 7 衝突のため、安全例には使えなかった。
- 左右に 280 tick 寄せる left/right は平均 16.178 / 15.896 秒、最大操舵を維持する boundary-left/right は 18.353 / 17.661 秒。後者は外周補助で曲がり、seed 147 の左側で x ≈ −62.46 m。境界は ±65 m。外側を走っただけでは逸脱に数えない。
- [追加探索](flank.mjs)は左右 × 11 強度 × 7 持続時間 × 6 seed。全 924 本が有効完走、うち無衝突 122 本。seed 147 の右 +0.45 を 300 tick 保つ案は **4 tick（0.033 秒）差**。幅を使う合法ラインとして残した。どんな入力でも連続ターンが勝つという結論は導けない。
- 探索 64 seed は 910007 + 7919i（i=0…63）。定型 arc、tuck、振幅・周期・開始の異なる variable、断続制動とジャンプを含む random の 4 方策で同じ入力列を全案に与えた。B0 の最短は arc 59、variable 5。A は 60 / 4、B は 59 / 5。tuck はどの組でも最短にならなかった。固定 6 seed は設計に使っており、探索結果とは分けた。

## 同一の沢で一要因ずつ変更

固定 6 seed の平均。衝突は合計。速度は m/s、損失は全区間の正の減速分の総和で、制動・着地・衝突を含む。ゴールでの停止は含めない。出口は z=155 m の最初の通過。回復は操作の切り替わり以降、接地かつ転倒中でなく、進行方位の絶対値 < 0.08、滑り角の絶対値 < 0.07、速度 ≥ 14 が連続 24 tick 成立した時点。未達は平均から除き、分母を区別する。

| 走法 | B0 / A / B の時間（秒） | 同順で出口速度 | 累積損失 | 衝突 |
| --- | --- | --- | --- | --- |
| arc | 14.929 / 14.790 / 14.929 | 24.852 / 25.278 / 24.848 | 0.011 / 0.013 / 0.013 | 0 / 0 / 0 |
| arc-upright | 16.867 / 16.724 / 17.996 | 21.933 / 22.236 / 21.926 | 0 / 0 / 3.820 | 0 / 0 / 1 |
| tuck-link | 24.631 / 30.669 / 18.624 | 19.951 / 17.133 / 24.588 | 28.537 / 47.549 / 10.748 | 11 / 18 / 4 |
| correct | 29.106 / 29.000 / 29.128 | 16.048 / 16.244 / 16.058 | 46.252 / 46.496 / 46.168 | 12 / 12 / 12 |
| counter | 24.190 / 24.833 / 22.253 | 24.968 / 25.033 / 24.924 | 29.982 / 31.518 / 25.524 | 9 / 10 / 6 |

**A** の arc は出口で +0.426 m/s。探索 64 本でも 24.830 → 25.259 m/s、15.115 → 14.942 秒。固定 arc の平均絶対滑り角は 0.031 → 0.032 rad、各走行の旋回半径中央値の平均は 213.558 → 200.004 m。半径は接地し速度 > 5、方位変化 > 0.0001 rad のサンプルで移動距離を絶対角変化で割ったもの。ゴール速度はどちらも上限 28。補助操舵でも効率が変わり tuck も 22.081 → 22.046 秒。tuck-link では速く入ると衝突が増えた。タイム改善は走法に依存する。

**B** は逆方向へ操作した時だけ応答を速める。誤入力後の correct は回復 2.154 → 2.053 秒でも総時間はわずかに延びた。短い逸脱からの counter は回復 1.000 → 1.040 秒と逆に延びる一方、衝突が減った。手を離す drift は両方 1.153 秒。早切りは 14.336 → 13.510 秒、遅切りは 6.825 → 6.790 秒（両方 4/6 到達）。過操舵・制動・初心者入力を含む[全行の集計](summary.csv)も参照。単一の「復帰しやすさ」指標で優劣を決めない。

## 演出を分離した比較

試験ビルドのみの手動クロック。seed 147、960×600、倍率 1、arc の最初の 450 tick。演出は個別 → 統合の順に実行。[測定値](trial-media/effects.json)と同じ run の画像。

| 同時刻の画像 | 視野角（度） | 粒数 | 音声出力 2 系統の RMS |
| --- | ---: | ---: | --- |
| [B0](trial-media/B0.png) | 68.03 | 8 | なし |
| [A](trial-media/A.png) | 68.19 | 8 | なし |
| [B](trial-media/B.png) | 68.02 | 8 | なし |
| [雪煙](trial-media/spray.png) | 68.03 | 49 | なし |
| [板の音](trial-media/sound.png) | 68.03 | 8 | 0.0257 / 0.0084 |
| [カメラ](trial-media/camera.png) | 72.86 | 8 | なし |
| [C](trial-media/C.png) | 72.86 | 49 | 0.0242 / 0.0082 |
| [C 低モーション](trial-media/low.png) | 62.00 | 0 | 0.0263 / 0.0083 |

同じ入力 430 組 × 演出 4 種の 1,720 対で B0 と軌跡・物理状態・時間が一致した。画像では雪煙が板の後方に出て前方の岩が見える。音はユーザー操作前にコンテキストなし、開始後に信号あり。消音・一時停止・非表示で休止、解除後に信号復帰。休止を拒否させても消音時は両出力 0。信号の有無と実際の聞こえ方を区別する。

## 反例と判定の改善

| 段階 | 母数 | 有効完走 | 停止 | 時間切れ | 境界接触後に到着 | 不変条件違反 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 固定 6 × 29 × 8 | 1,392 | 1,344 | 48 | 0 | 0 | 0 |
| 探索 64 × 4 × 7 | 1,792 | 1,748 | 0 | 37 | 7 | 0 |

- [初期配置](iterations/probe.txt)では岩の間を簡単に抜けられた。[間隔を詰めた案](iterations/trap.txt)では転倒から立ち上がる場所まで塞いだ。seed 147 の前傾直進が 45 秒で 25 回衝突。岩を前後にずらし、同じ [1 イベント](../../harness/white-descent/fixtures/grove-trap.json)で 1 回衝突、1 回転倒、21.825 秒完走に改善した。旧形状も[隔離テスト](../../harness/white-descent/trial-tests.mjs)に残し、試験が再発を検出できるようにした。初期ログの time は途中終了時の経過時間も含む。
- 物理判定とは別に移動線分の最近点と障害物の高さを調べ、すり抜けを検査。停止は 5,400 tick 到達時に制動中かつ速度 0。動いていれば時間切れ。seed 1361390 の variable / B は [344.008 m](iterations/timeout.json) まで進み時間切れ。seed 1068387 の random は [B0 の到着時](iterations/excursion.json)には内側へ戻っていたが途中で境界接触 1 回。7 案とも逸脱に分類した。全ての失敗を含む母数を示し、平均タイムには有効完走だけを使用した。CSV のほかの平均には観測できた全試行を使い N を付けた。
- 独立レビューで、一時停止要求の拒否とミュートの競合、評価中の設定変更、参照欠落時の照合漏れ、early / late の計測起点のずれ、通常ビルドでの試遊専用チェック不足を指摘された。出力を同期的に閉じ、終了後の設定を固定し、基準データもロック。回復は実際の切り返し tick 589 / 779 から測り直した。再レビューで実装・記録・反例・924 本の集計を再確認した。[改善台帳 L20〜L24](../../docs/white-descent-verification/IMPROVEMENTS.md)と[検証手順](../../.agents/skills/white-descent-verify/SKILL.md)にも反映した。
- 走行時刻はシミュレーション内の秒数。Linux x64、Xeon Platinum 8573C、Node 24.22.3、CPU 割当 2 コア相当で仮想 73,728.13 秒を [51.69 秒](short/summary.json) で計算（集計・圧縮前、約 1,426 倍）。並行負荷あり。[再実行](short/repeat.json)でも 3,184 件の展開後バイト列が一致。異なるブラウザや CPU 間でのビット一致は保証していない。

### 再現

リポジトリ直下。新しい出力名を使う。core は公開依存だけ、full は従来どおり CandleCore と Chromium の準備が必要。

```sh
npm run ski:verify -- --level core --run-id my-trial-core
PW_EXECUTABLE_PATH=/usr/bin/chromium npm run ski:verify -- --level full --run-id my-trial-full
p=artifacts/white-descent-trial
npm run ski:simulate -- --trial validation-artifacts/my-trial-repeat
node "$p/audit.mjs" "$p/short" validation-artifacts/my-trial-repeat/runs.json.gz
node "$p/replay.mjs" 147 arc B0
node "$p/replay.mjs" 1068387 random B0
node "$p/replay.mjs" 1361390 variable B
node "$p/flank.mjs" validation-artifacts/my-flank.json.gz
node "$p/summary.mjs" > validation-artifacts/my-summary.csv
node "$p/plot.mjs" > validation-artifacts/my-lines.svg
```

[走行記録](short/runs.json.gz)と[追加探索](short/flank.json.gz)は gzip JSON。results の input で programs、trajectory で traces を引く。操作は 0 起点の tick で変更点だけを記録。軌跡は初回、24 tick ごと、イベント時、最終時で位置・速度・滑りを小数第 3 位に丸めた。列順は [summary](short/summary.json) にある。prefix はゴール前の全 tick の運動、state は最終 snapshot のハッシュ。[独立集計](audit.mjs)はエンジンと判定コードを読み込まず、保存物の参照整合性・分類・入力一致・演出の同一性を検算する。境界と時間切れの反例も再現対象とした。

## 実操作と通常コース

[試遊の Playwright ログ](logs/browser-trial.txt)では 4 件すべて成功。1 件目は前述の診断、残り 3 件は実時間の操作。後者は UI に対する操作と観測のみで、位置・時間・ゴール状態を注入していない。端末名は Chromium のビューポートとタッチ入力の模擬を指す。

| 画面 | 入口 | 滑走 | 到着 | 5 項目 | 到着記録 |
| --- | --- | --- | --- | --- | --- |
| 390×844 | [開始](trial-media/ready-390.png) | [操作](trial-media/ski-390.png) | [再試行](trial-media/finish-390.png) | [評価](trial-media/ratings-390.png) | [4 番号](trial-media/real-390.json) |
| 820×1180 | [開始](trial-media/ready-820.png) | [操作](trial-media/ski-820.png) | [再試行](trial-media/finish-820.png) | [評価](trial-media/ratings-820.png) | [1 番号](trial-media/real-820.json) |
| 1280×720 | [開始](trial-media/ready-1280.png) | [操作](trial-media/ski-1280.png) | [再試行](trial-media/finish-1280.png) | [評価](trial-media/ratings-1280.png) | [1 番号](trial-media/real-1280.json) |

- スマホとタブレットでは操舵と制動の同時押し、touchCancel 後の入力解放、再開、縦横の往復、休止中のリトライ。PC は A で左旋回、Esc で休止。全画面でリトライ後は自然滑走で到着し、「もう一本」で再度完走。評価後に次の番号を開始した。スマホは全番号を完了し、開示前の JSON に対応表がなく、開示後に 4 案が揃い、開始回数が 3、1、1、1 となることも照合した。開始回数には中断も含む。点数 3 はフォーム試験用のダミー。時刻と設定は最終走行終了時、画面寸法は評価時を記録する。試遊中の設定変更履歴は記録しない。
- [通常コースの比較](logs/comparison.txt) 568 件、固定 36 件（制動の想定時間切れ 6）、探索 100 件で想定外の失敗なし。追加で #149 の [linked-turns.mjs](../white-descent-carving/trials/linked-turns.mjs) を再実行。[grid](../white-descent-carving/trials/grid.json) 600 行、[grid --no-avoid](../white-descent-carving/trials/grid-unassisted.json) 200 行は #149 の保存結果と[全行一致した](baseline-grid.json)。各 100 本の初心者 sidecut では補助あり 12 接触・8 本、回避のみ無効で 11 接触・9 本。接触総数と影響を受けた本数は異なる。

## 実行証跡

[core](core.json) は issue159-core、[full](verify.json) は issue159-full1。実装 1fb7bdb で開始し、終了後に全 sourceHashes / verificationHashes を再照合した。以降の差分は観測結果、再集計ツール、文書。各コマンドの出口コードと所要時間は JSON、標準出力の抜粋は [logs](logs) にある。

| 項目 | 結果 |
| --- | --- |
| [型](logs/type-core.txt)・[lint](logs/lint.txt)・[試験ビルド](logs/build-instrumented.txt)・[通常ビルド](logs/build-release.txt) | 合格。Vite は 500 kB を超えるチャンクを警告 |
| Node | 既存物理 5、ハーネス 11、カービング 9、[短区間 6](logs/trial-tests.txt)、kart 9 が合格 |
| [試遊](browser/trial.json)・[本編](browser/ui.json)・[通常ビルド](browser/release.json)・[既存実験](browser/regression.json) | 順に 4、23、2、4 の全 33 件が合格。標準試験は通常コースの全長完走を含む |
| 本編の空中フレーム | [PC 10.75 秒](browser/air-1280.png)、[スマホ 7.60 秒](browser/air-390.png)、[タブレット 11.40 秒](browser/air-820.png)。実操作録画で AIR 表示と影の離れを確認 |
| 本編のゴール | [PC](browser/pc-finished.png)、[スマホ](browser/touch-390-finished.png)、[タブレット](browser/touch-820-finished.png) |
| 本編の回帰録画 | [メタデータ](regression-demo/video.json)と [1](regression-demo/frame-0.png)・[29](regression-demo/frame-1.png)・[58 秒](regression-demo/frame-2.png)を確認。メニュー、前傾後の滑走、再開後の滑走が写り、雪面と HUD が変化。長い生動画はローカルに保持 |

通常ビルドはクエリに診断パラメータを付けた場合も試遊を開始でき、window に `__WHITE_DESCENT__` がなく、試験用の data-render-tick と data-spray も存在しなかった。[試験ログ](logs/release-guard.txt)。配信 JavaScript も wdTrial、wdModel、wdSeed、`__WHITE_DESCENT__` の残存なし。試験中の API は計測と再現専用。試遊を開く URL にクエリは不要。

### 配信先の再確認

オーナー限定プレビューと同じ 3000 番ポートで、Host ヘッダーにプレビューのホスト名を入れ、ループバック以外の 2 アドレスから GET。いずれも通常ビルドの dist/index.html と SHA-256 が一致した。Cloud の外から実機でログインする段階は未確認。

横画面の [追加スクリプト](landscape/check.mjs) を通常ビルドで実行した。最初は [レイアウト用の親 div の可視性待ち](iterations/landscape-failure.txt) で時間切れ。絶対配置の子だけが表示領域を持つため、状態属性の一致と各操作ボタンの可視性を分けてアサートした。ゲーム側の変更はなし。同じ配信先で両方とも開始、2 本指の前傾と操舵、一時停止、リトライ、再停止が成功。コンソールエラー 0、診断 API なし。再実行は通常ビルドを 3000 番で起動してから `node artifacts/white-descent-trial/landscape/check.mjs validation-artifacts/my-landscape`。

[測定値](landscape/landscape.json)は DPR 2、Chromium の isMobile / hasTouch 有効、Cloud ソフトウェア描画。滑走中の連続 19 フレーム間隔から [844×390](landscape/844-ski.png) は 15.7 fps、[1180×820](landscape/1180-ski.png) は 7.6 fps 相当。短い標本で実機性能を推定できない。既存エンジンは 1 フレーム 100 ms を上限とするため低速描画では壁時計上のプレイ時間が伸びる。[試遊の録画](../demos/2026-12-17/white-descent-159.md)も影響を受けている。Safari / WebKit、物理端末、外部スピーカーやイヤホンでの音質、好みは未確認。
