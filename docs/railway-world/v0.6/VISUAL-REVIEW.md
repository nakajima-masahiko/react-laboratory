# 地図の見比べ

| A 都市計画図 | B 沿線案内図 |
|---|---|
|![試作A](screens/plan.jpg)|![試作B](screens/guide.jpg)|

Aは川と街区を追いやすいが、縮小時に目的の駅を見つけにくい。Bは線と目印が強く、初めての人でも目的地を選べる。Bの広域からAの街区へ切り替え、同じ座標に施設を重ねた。

## 初回からの修正

| 初回 | 修正後 |
|---|---|
|![初回](screens/first.jpg)|![全域](screens/1280-all.jpg)|
|![初回縦](screens/first-mobile.jpg)|![縦](screens/392-all.jpg)|

終点の目印や小画面の操作が端で切れた。両端に余白を取り、施設を同じ記号から6種類の絵に変更。濃いカード上の見出しの明度を上げた。

## 街区と経路の再評価

| 調整前 | 調整後 |
|---|---|
|![都心](screens/before-office.jpg)|![業務街](screens/1280-station0.jpg)|
|![帰宅](screens/before-return.jpg)|![帰宅経路](screens/392-trip2.jpg)|

星川中央で公園が連続し業務集積が薄れたため、街区の変化を見直した。桜町の旧道と汐見の埠頭、青葉川の橋、海浜公園の緑地も描き分けた。縦画面の帰宅では商店街と自宅の表示が近く、拡大ボタンも経路側にあった。ラベル間隔と操作位置を調整した。

住宅と都心の距離、川の東の大区画、校庭と漁港の間の動線が読める。広域では徒歩が短く見えるため、経路の地名から各区間を拡大する。旧市街にも整然とした街区が多く残る。

## 本番ビルド撮影

地図はWebGL無効。3DはLow、07:04:54、汐見。縦スマホとタブレットは暗色設定、ほかは明色設定。

|場面|1280×800|392×779|844×390|820×1180|
|---|---|---|---|---|
|全域|[1280](screens/1280-all.jpg)|[392](screens/392-all.jpg)|[844](screens/844-all.jpg)|[820](screens/820-all.jpg)|
|星川中央|[1280](screens/1280-station0.jpg)|[392](screens/392-station0.jpg)|[844](screens/844-station0.jpg)|[820](screens/820-station0.jpg)|
|桜町|[1280](screens/1280-station1.jpg)|[392](screens/392-station1.jpg)|[844](screens/844-station1.jpg)|[820](screens/820-station1.jpg)|
|汐見|[1280](screens/1280-station2.jpg)|[392](screens/392-station2.jpg)|[844](screens/844-station2.jpg)|[820](screens/820-station2.jpg)|
|青葉川|[1280](screens/1280-station3.jpg)|[392](screens/392-station3.jpg)|[844](screens/844-station3.jpg)|[820](screens/820-station3.jpg)|
|松ヶ丘|[1280](screens/1280-station4.jpg)|[392](screens/392-station4.jpg)|[844](screens/844-station4.jpg)|[820](screens/820-station4.jpg)|
|海浜公園|[1280](screens/1280-station5.jpg)|[392](screens/392-station5.jpg)|[844](screens/844-station5.jpg)|[820](screens/820-station5.jpg)|
|汐見高校|[1280](screens/1280-school.jpg)|[392](screens/392-school.jpg)|[844](screens/844-school.jpg)|[820](screens/820-school.jpg)|
|通勤|[1280](screens/1280-trip0.jpg)|[392](screens/392-trip0.jpg)|[844](screens/844-trip0.jpg)|[820](screens/820-trip0.jpg)|
|通学|[1280](screens/1280-trip1.jpg)|[392](screens/392-trip1.jpg)|[844](screens/844-trip1.jpg)|[820](screens/820-trip1.jpg)|
|帰宅|[1280](screens/1280-trip2.jpg)|[392](screens/392-trip2.jpg)|[844](screens/844-trip2.jpg)|[820](screens/820-trip2.jpg)|
|買い物|[1280](screens/1280-trip3.jpg)|[392](screens/392-trip3.jpg)|[844](screens/844-trip3.jpg)|[820](screens/820-trip3.jpg)|
|観光|[1280](screens/1280-trip4.jpg)|[392](screens/392-trip4.jpg)|[844](screens/844-trip4.jpg)|[820](screens/820-trip4.jpg)|
|ホーム復帰|[1280](screens/1280-platform.jpg)|[392](screens/392-platform.jpg)|[844](screens/844-platform.jpg)|[820](screens/820-platform.jpg)|
