# 汐見駅での画像レビュー

[設計と検算](DESIGN.md) ・ [性能と再現方法](PERFORMANCE.md) ・ [作業記録](PROGRESS.md)

指定されたコンセプト画像の実体を取得できなかった。比較対象は文章で指定された朝の情景と、実装変更前に撮影した初版。画像との一致度、焦点距離や色温度の測定値を主張しない。

## 同じ朝を走らせた10場面

PlaywrightでChromiumを起動し、実アプリと同じ運行・描画モジュールに平常運転の同一秒を渡した。比較用の静止画はUIを除いた1280×760、v0.2はUltra。撮影専用に背景、編成や時刻の差し替えは行っていない。旧版の近景2枚は撮影側からカメラを配置。ホームと前面展望と近景は両版で同じ視点。追尾・俯瞰ではカメラ配置自体を改善したため時刻と編成を一致させた。

|時刻・視点|初版|v0.2|
|---|---|---|
|07:04:34 普通101着|![旧着](screens/base/arrival.webp)|![新着](screens/final/arrival.webp)|
|07:04:54 快速301通過中|![旧追越](screens/base/pass.webp)|![新追越](screens/final/pass.webp)|
|07:05:03 進行現示・閉扉開始|![旧信号](screens/base/signal.webp)|![新信号](screens/final/signal.webp)|
|07:05:06 普通101発|![旧発](screens/base/depart.webp)|![新発](screens/final/depart.webp)|
|07:05:22 前面展望|![旧前面](screens/base/cab.webp)|![新前面](screens/final/cab.webp)|
|07:05:16 編成追尾|![旧追尾](screens/base/follow.webp)|![新追尾](screens/final/follow.webp)|
|07:04:54 俯瞰|![旧俯瞰](screens/base/aerial.webp)|![新俯瞰](screens/final/aerial.webp)|
|07:05:46 海沿い|![旧海](screens/base/sea.webp)|![新海](screens/final/sea.webp)|
|07:04:42 車両近景|![旧車両](screens/base/train.webp)|![新車両](screens/final/train.webp)|
|07:04:42 ホーム設備|![旧設備](screens/base/station.webp)|![新設備](screens/final/station.webp)|

## 1 朝の空と海

旧版では静止した白点が海を覆い、空と海の境に白飛びがあった。薄い雲、波、入射方向に沿った反射を加えた。初回の試写で走行中に固定した山の裏面が空を横切ったため、三層の山並みを観察点に追随させた。海を横切る灰色の壁は消えた。追尾を海が見える向きに変えた結果、今度は樹木に隠れる問題を発見した。

|試写|再撮影|
|---|---|
|![壁](screens/light/sea.webp)|![海](screens/coast/sea.webp)|
|![空](screens/light/cab.webp)|![空の調整](screens/coast/cab.webp)|

## 2 窓と運転室

試作の前面はほぼ黒く、ワイパーの短片が宙に浮いて見えた。キャブ内に座席と操作卓を置き、前面を透過ガラスに変更。ワイパーの継ぎ目、車体の反射強度、継ぎ目と裾の配管を調整した。駅名と種別、尾灯が判別できる。実写のような沿線建物の動的な映り込みはまだない。

|試写|再撮影|
|---|---|
|![キャブ初稿](screens/fleet/train.webp)|![キャブ修正](screens/metal/train.webp)|
|![追尾初稿](screens/fleet/follow.webp)|![追尾修正](screens/metal/follow.webp)|

## 3 ホームと視界

柵がホーム視点の手前半分を横切り、点字ブロックを隠した。柵を端まで移動。箱状の木を不規則な多面体の枝葉にし、追尾カメラに路線の横位置による制限を追加。列車と海を同時に見られるようになった。ホームの床には汚れと目地を加え、点字はテクスチャに加えてHigh以上で手前の突起も立体化した。

|試写|再撮影|
|---|---|
|![手前の柵](screens/station/pass.webp)|![視界改善](screens/revised/pass.webp)|
|![木の遮蔽](screens/metal/sea.webp)|![木の修正](screens/revised/sea.webp)|

## 4 駅名標と時計

駅名標を手前に寄せすぎて近接表示で文字が切れた。支持金具を追加して奥に戻し、時計も右へ移設。駅名「汐見」と隣駅「桜町」「青葉川」が同時に読める。時計の針は運行時刻で駆動する。

|試写|再撮影|
|---|---|
|![標識が近い](screens/revised/station.webp)|![標識の修正](screens/final/station.webp)|

## 残る表現上の課題

海の眺めと低い光が最もよく見えるのは到着時。朝日で照らされた点字ブロックと斜めに伸びる影を、窓と駅名標へ視線を導く手掛かりにした。俯瞰では街並みの奥の空地や家と電線の反復が目立つ。樹木や人物には多面体の輪郭が残る。乗降は汐見の普通101に合わせた少人数の演出。混雑や人同士の回避は表現しない。バラストや配管は簡略形状で、細い架線には縮小時にちらつきがある。ホームからの信号機は車体の陰になりやすく、運行の判読にはUIと指令画面も使う。

## 5 実画面での画質切替

PC 1280×800、07:04:54を一時停止しAutoからUltraに切り替えて「駅設備」へ移ると、時計が横長の楕円になった。Canvasの大きさに変化がないと作り直したカメラに縦横比を設定しないことが原因。レンダラーを作った後の初回は必ず投影行列を更新するよう修正した。再撮影で時計が円形に戻り、列車の幅も正常になった。

|修正前|修正後|
|---|---|
|![横長の時計](screens/ellipse.webp)|![修正後の時計](screens/profile.webp)|

## 6 信号と閉扉の補助撮影

ホームから見えにくい箇所を臨時の固定視点で確認。フードが灯器を横切っていたので停止と進行の灯器を上下に分離した。斜め下からは進行灯の一部がフードに隠れる。07:05:03は進行現示と閉扉動作の開始で、扉が閉じきるのはその後。

|修正前|07:05:02|07:05:03|
|---|---|---|
|![干渉](screens/hood.webp)|![停止](screens/detailFinal/red.webp)|![進行](screens/detailFinal/green.webp)|

|07:05:02|07:05:04|
|---|---|
|![開扉](screens/detailFinal/doorOpen.webp)|![閉扉](screens/detailFinal/doorShut.webp)|

## 端末別の操作画面

投影修正後、信号と砕石の最終調整前。Chromiumのビューポートを変更した。縦画面は空と床が広く、横長のスマートフォンでは操作部が下部の線路を覆う。タブレットでは時計と駅名を同時に読める。

[PC](screens/ui-1280.webp) · [タブレット](screens/ui-820.webp) · [スマートフォン縦](screens/ui-390.webp) · [横](screens/ui-844.webp)
