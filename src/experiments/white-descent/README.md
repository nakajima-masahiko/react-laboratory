# WHITE DESCENT — 白銀の滑降

Issue #149。北向きの1.8 kmコースを、雪質の変化に合わせてカービングしながら滑り降ります。

## 遊ぶ

実験一覧 → WHITE DESCENT →「滑走をはじめる」。自然に加速します。

| 操作 | PC | タッチ（通常ブラウザー・縦横対応） |
|---|---|---|
| 旋回 | ← → / A D | 左の仮想スティックを左右にドラッグ |
| 前傾 | ↑ / W 長押し | 右「前傾」長押し |
| 制動・停止 | ↓ / S 長押し | 右「ブレーキ」長押し |
| ジャンプ | Space | 右「ジャンプ」 |
| 上級で深くエッジを立てる | Shift | 右「エッジ」長押し |
| 一時停止・再開 | Esc / 画面ボタン | 画面ボタン |
| リトライ | R / 画面ボタン | 停止・完走画面の「リトライ」 |

左右の指を同時に使えます。回転・画面分割などの大きなサイズ変更・タブ非表示・フォーカス喪失は入力を解放して一時停止し、理由を表示します。勝手に再開しません。手のひらなどでタッチが打ち切られたとき（pointercancel）は、その操作だけを離して滑り続けます。アドレスバーの出入り程度のサイズ変更では止まりません（比較用の試験ページは従来どおりどちらでも停止）。滑走ボタンは44 CSS px以上。十字操作のジャンプは直径104 pxの丸ボタン（「操作部の大きさ」に連動、小さい画面では少し縮む）で、見た目の外側18 pxまで反応します。十字やエッジと重なる所は、そちらを優先します。ジャイロ、全画面、外付けキーボードは不要です。中央は圧雪、外側は粉雪、薄青い帯は氷です。氷の上では早めに制動してください。岩や立木にぶつかると転倒し、約1.4秒で自動復帰します。

簡易操作は旋回量に応じて板を傾け、進路上の障害物を避ける動きを補助します。上級操作ではエッジを離してずらし、押して弧を深くします。空中は前傾で前に、ブレーキで後ろに重心が移ります。着地前に入力を緩めて板を斜面に合わせましょう。開始前と一時停止中に感度と低モーション（画角固定、追従旋回と雪煙なし）を選べます。

FROZEN CANYON は氷の谷をうねりながら下る上級コースです。[コースの作りとライン比較](../../../artifacts/white-descent-courses/RESULTS-canyon.md)。

HEAVEN'S EDGE は雲の上の尾根を下る上級コースです。[コースの作りとライン比較](../../../artifacts/white-descent-courses/RESULTS-edge.md)。

SECRET VALLEY は「裏」の印が付いた約1.7 km、1分20秒ほどのコースです。急斜面、4本の道があみだくじのようにつながりユキウサギが跳ぶ断崖、氷河の裂け目、白樺の森（連続ジャンプ、フクロウの森、鐘の道）、木の上からサルが雪玉を投げ、白樺の丸太が道をふさぐ並木道が続きます。断崖・裂け目・連続ジャンプには、いつも広いか緩やかなまわり道があります。鐘の道では、左右の鐘をターンで順に鳴らすと曲になります。[コースの作りと検証](../../../artifacts/white-descent-secret/RESULTS.md)。

BEAR HOLLOW は「裏」の印が付いた約1.1 km、50〜60秒のコースです。クマの通せんぼ、落とし穴の原、連続ジャンプが続き、ジャンプの間を親子グマが歩き回ります。左にはいつも広い迂回路があります。[仕掛けの作りと検証](../../../artifacts/white-descent-bear/RESULTS.md)。

MIRROR LAKE は「裏」の印が付いた約1.1 km、50〜60秒のコースです。凍った湖を2つ滑り、氷の割れ目、はねるニジマス、氷を突き破って跳ぶ湖の主、手をつないで滑るキツネのペア、氷の盛り上がり（御神渡り）でのジャンプが続きます。最後は、凍った小川を滑るキツネの2匹と競走します。左にはいつも、雪の積もった割れていない氷があります。[作りと検証](../../../artifacts/white-descent-lake/RESULTS.md)。

REINDEER PASS は「裏」の印が付いた約1.3 km、50〜65秒のコースです。雪だるまの関所、深い谷に架かるつり橋3本、坂の下から走ってくるトナカイの群れが続きます。2本目の橋ではトナカイとすれ違い、3本目は板が2か所抜けています。左にはいつも広い迂回路があります。[作りと検証](../../../artifacts/white-descent-reindeer/RESULTS.md)。

AVALANCHE RUN は「裏」の印が付いた約1.3 km、55〜65秒のコースです。前方の横の斜面から大小の雪玉と雪崩が下り、イヌワシが低く高く向かってきます。最後は、巨大な雪玉が落ちた谷を大ジャンプで越えます。カモシカが逃げ出したら雪玉の合図で、合間にはユキウサギが跳ねて横切ります。左にはいつも広い迂回路があります。[作りと検証](../../../artifacts/white-descent-avalanche/RESULTS.md)。

最初の画面（`Entrance.tsx`）は、コースを3つの入口に分けます。通常コースは「0.1秒を縮める、競り勝つ」、世界の山めぐりは「景色を旅する」、裏コースは「次に何が出るかわからない」ためのものです。分け方と名前は `groups.ts` にあり、コースマップとグランプリも入口ごとに分かれます。一覧には、通常は金メダルのタイム、世界は国と景色、裏は仕掛けを出します。「前回の続き」（まだ記録がないコースでは「まずは一本」）は、前回のコースを1回押すだけで始めます。「練習・設定」はモード・相手・設定を選ぶ画面へ進みます。スタンプとウェアは「山の手帳」にまとめます。右上の「参考マニュアル」は、プログラムの仕組みの図解（`public/white-descent-guide/`）を開きます。コースを変えたら `node harness/white-descent/bake-guide.mjs` で図解の地図を作り直します。行数や式の数値はページに直接書いてあるので、手で直します。

`secret` を付けたコースは裏コースの地図（雪山の遊園地の案内図）に、`world` を付けたコースは世界の山めぐりの地図に入ります。コースを足すときは `CourseMap.tsx` の `lines` に絵の上の道（400×240）を書きます。裏コースは `secret-park.ts` の `stops` に仕掛けの看板を上から順に並べ、世界の山は `CourseMap.tsx` の `lands` に国の名前を足します。

コースマップの「変える」では天候と時間帯（快晴・降雪・夕暮れ・ナイター）も選べます。見通しと雪質が変わり、記録は条件ごとに残ります。[条件の違いと比較](../../../artifacts/white-descent-weather/RESULTS.md)。

同じ画面で滑る速さ（標準・高速1.25倍・超高速1.5倍）も選べます。ジャンプや仕掛けの場所は変わらず、判断の時間が短くなります。タイムと速度は実際の値で、自己ベスト・ゴースト・技の最高得点は速さごとに残ります。[仕組みと比較](../../../artifacts/white-descent-pace/RESULTS.md)。

滑走中は小さな地図に、少し後ろから300 m先までの現在地・ゲート（次は橙の太線、通過は緑、不通過は赤い✕）・ジャンプ台・割れ目・岩や木・一緒に滑る相手が出ます。フリーライドではゲートの代わりに「？」の場所を示します。滑走設定の「地図」で消せます。スマホでは速度などの表示を狭めてその横に並べ、岩と木は省きます。一時停止中はコース全体の3D地図に、自分と一緒に滑る相手の位置を名前付きのアイコンで示し、滑ってきた跡とゲートの通過・不通過の数も表示します。左右のドラッグ（キーボードは ← →）で回せ、「平面で見る」で平面の地図に切り替えられます（選択は保存）。

「一緒に滑る相手」では、AIスキーヤー（Falcon・Fox・Swan）と自己ベストのゴーストを選べます。[走りの記録と仕組み](../../../artifacts/white-descent-rivals/RESULTS.md)。

レースの完走後は「滑りを分析」で、通ったラインを地図に描き、これまでのベストとの差や速さを区間ごとに見られます。ベストの走りはゴースト用の記録（自己ベスト）を使い、最初の1本では速さと雪の種類だけを表示します。「雪の種類」では、通ったラインと速さのグラフを圧雪・粉雪・氷雪・空中で塗り分け、それぞれの割合・距離・時間・平均の速さを出します。雪は記録した通り道とコースの雪（天候込み）から求めるので、保存する内容は増えません。

ゲート・木のすれすれ・大ジャンプ・追い抜きなどの「見せ場」を続けると点が増え、音楽に打楽器が加わります。コースごとに6つのスタンプがあり、集めるとウェアの色が増えます。最初の画面の「今日の一本」は、毎日変わるコースと目標です。「グランプリ」では、AIスキーヤー3人と3〜5コースを続けて競い、総合順位でトロフィーを取ります。滑走設定の「結晶」をONにすると、コースに雪の結晶が並び、集めて点とスタンプを取れます（最初はOFF）。どれもタイム・メダル・リプレイには影響しません。[作りと数値](../../../artifacts/white-descent-highlights/RESULTS.md)。

フリーライドでは空中の技に得点が付き、コース脇の場所（山小屋・展望台など）を探せます。[技と探索の仕組み](../../../artifacts/white-descent-free/RESULTS.md)。

レースとフリーライドを完走すると、滑りがこの端末に残ります（新しい順に50本）。タイトルか完走画面の右上「リプレイ」で選ぶと、再生・停止、位置の移動、0.25〜2倍速、横からを含む視点の切り替えで見返せます。画面のドラッグで視点をスキーヤーのまわりに360度回し、2本指の開閉かホイールで寄れます（キーボードは A D W S と + −）。右上の「動画を保存」で、速度（0.25〜2倍）・範囲・視点・縦横を選んで MP4 の動画にし、端末に保存できます。[保存する内容と制限](../../../artifacts/white-descent-replay/RESULTS.md)。

## 設計

- `engine.ts`: 純粋TS。メートル・秒、120 Hz固定ステップ。1フレーム最大0.1秒・12ステップ（速さの倍率を掛ける）。超過分は破棄し復帰直後の暴走を防止。斜面法線への重力射影、摩擦と空気抵抗、水平速度上限23/28 m/s。板の向きと移動方位を分離。詳しくは[方式の比較](../../../docs/white-descent-carving/ADR.md)。
- 標高はseed 147の頂点関数 + 10m格子内の三角形補間。GPU地形も同じ頂点・対角線。接地はその面上。ジャンプや凸部を越えた離陸は放物運動。
- `grid.ts`: コース専用の格子。10 m格子で表せない細い道のために、列を道の縁に沿わせる。使うコースだけがデータに `grid` を持ち、描画と接地は同じ三角形を使う。崖の縁と落下後に戻る場所は `narrows`。どちらも任意の項目で、無いコースの計算は変わらない。
- `traps.ts` / `traps-scene.ts`: コースに置ける仕掛け（クマ `bears`、落とし穴 `pits`）。コースのデータに並べるだけで、当たり判定・描画・地図に出る。位置と開き方は滑っている人の位置だけで決まるので、リトライ・リプレイ・AIスキーヤーに追加の状態が要らない。クマの関節は `bear-pose.ts`（純粋TS）、形は `bear-model.ts`。連続ジャンプは既存の `kickers` と `cracks` の組み合わせ。
- `reindeer-model.ts` / `snowman-scene.ts` / `bridge-scene.ts`: 走ってくるトナカイ（`reindeer`）、雪だるま（`snowmen`）、つり橋（`bridges`）の見た目。トナカイは滑る人が近づいた分だけ走るので、誰とでも決まった場所ですれ違う。ぶつかった相手と時刻は `Descent.touched` に残り、リプレイは軌跡から同じ相手を求める。橋のコースは `terrain` が橋の床、`bed` が谷底で、雪は `bed` から描く。関節は `reindeer-pose.ts`（純粋TS）、動物の体の部品は `body-shapes.ts`。
- `comers.ts`: 前方からやって来るもの（雪玉、雪崩、イヌワシ、カモシカ、ユキウサギ）の位置と当たり判定。コースの `comers` に並べる。見た目は `tumble-scene.ts`、`eagle-model.ts`、`serow-model.ts`、`hare-model.ts`。ひづめの動物の体の組み立ては `hoofed.ts` で、トナカイと共通。
- `monkeys.ts` / `monkey-model.ts`: 雪玉を投げるニホンザル（`monkeys`）。滑る人の進み方から着く場所を読み、72 m手前で45度に投げる。[置き方と数値](../../../artifacts/white-descent-monkeys/RESULTS.md)。
- `cubs.ts` / `bear-walk.ts` / `cubs-scene.ts`: 子グマを連れて四つ足で歩き回る母グマ（`families`）。位置は滑走の時計だけで決まる。[置き方と数値](../../../artifacts/white-descent-bear/RESULTS.md)。
- `dash.ts`: ゴール前を四つ足で走って横切るクマ（`dashers`）。位置は滑る人の進み具合で決まる。[置き方と数値](../../../artifacts/white-descent-bear/RESULTS.md)。
- `brood.ts`: じゃれ合う子グマの兄弟と、ぶつかると駆け寄る母グマ（`broods`）。
- `bear-tricks.ts` / `bear-nap.ts` / `bear-tricks-scene.ts`: 眠る大グマのジャンプ台（`sleepers`）と、木を揺するクマと反対側から飛び出す相棒（`shakers`）。`fork-scene.ts` は分かれ道（`fork`）の林道と標識、`warning-scene.ts` はクマ注意の看板（`warnings`）。[置き方と数値](../../../artifacts/white-descent-bear/RESULTS.md)。
- `lake-life.ts` / `lord-scene.ts` / `skater-model.ts`: 湖の主（`lords`）とスケートをするキツネのペア（`pairs`）、凍った小川で併走するキツネ（`skateway`）。[置き方と数値](../../../artifacts/white-descent-lake/RESULTS.md)。
- `lake-scene.ts`: 凍った湖の見た目（氷、割れ目、氷の盛り上がり、魚と水しぶき）。コースのデータに `lake` を書くと、`pits` は落とし穴でなく氷の割れ目として描かれる。魚は `fish` に、はね出す場所と戻る場所を書く。位置は滑走の時刻だけで決まる。
- `scene.ts`: Three.js追従カメラ、独自の雪山・樹木・人物・スキー板・コースマーカー・ゴール・リングバッファのシュプール。静的景物は材質別結合。pixel ratio上限1.5（描画が遅い場合は段階的に0.5まで自動低減）。RAF、ResizeObserver、イベント、geometry/material、rendererを解放。
- `rivals.ts` / `field.ts` / `ghost.ts`: AIスキーヤーの操作、全員の進行と順位、自己ベストの記録と再生。いずれも純粋TSで、AIはプレイヤーと同じ `Descent` を入力だけで動かす。描画は `rival-scene.ts`。
- `replay.ts` / `replay-store.ts`: 保存した滑り。`ghost.ts` の軌跡に空中姿勢と技を足し、`Descent` をその上に置いて `scene.ts` に描かせる（物理は動かさない）。保存先は IndexedDB で、自己ベストと設定（localStorage）とは別。画面は `ReplayList.tsx` / `ReplayPlayer.tsx`。
- `pace.ts`: 滑る速さ。物理は変えず、1秒に進めるステップの数だけを変える。`Descent.time` やゴーストの `time` はエンジンの秒で、画面と記録に出すときに `rateOf(course)` で割る。
- `film.ts` / `mp4.ts` / `ReplayFilm.tsx`: リプレイの動画。`scene.ts` を `film` 付きで開くと自分では動かず、頼まれたコマだけを描く。1コマずつ描いて WebCodecs（H.264）で圧縮するので、遅い端末でもコマ落ちしない。`mp4.ts` は圧縮済みのコマを MP4 に並べる純粋TS。画面の canvas は CSS で左右を反転して見せているため、動画では描き写すときに反転する。
- `tricks.ts` / `free-ride.ts`: フリーライドの技の採点と場所の発見。走りを見るだけで物理には触れない純粋TS。場所のデータは `courses.ts` の `sights`、形は `sights-scene.ts`。
- `highlights.ts` / `crystals.ts` / `goals.ts` / `daily.ts` / `cups.ts` / `progress.ts`: 見せ場と結晶の判定、スタンプと次の目標、今日の一本、グランプリ、その保存。走りを見るだけで物理には触れない純粋TS。結晶の場所 `crystal-places.ts` は `harness/white-descent/bake-crystals.mjs` で作るので、コースを変えたら作り直す。
- `PauseMap.tsx` / `overview-scene.ts` / `overview-pins.ts`: 一時停止中の3D地図。コースの標高から作る縮小模型で、幅と起伏を長さより大きく誇張している。専用のrendererは停止中だけ存在し、向きか大きさが変わったときだけ描く。WebGLが使えないときは平面の地図（`RideMap.tsx`）に戻る。
- `use-descent.ts`: SkiSessionにキーとpointer IDの管理を委譲。React表示更新は最大10Hz、物理・描画はReactの外。
- `Controls.tsx`: Pointer Events / capture / cancel / capture喪失。左スティックの所有者は1本、右の操作は複数指対応。制動優先の物理。
- 実験固有のalpine意味色トークンをUIと3Dで共有。light/darkで同じ雪山表現。
- HashRouter / Vite baseに従い `/react-laboratory/#/experiments/white-descent`。

新規依存なし。既存Three.js（MIT）・React（MIT）を使用。全景物は手続き生成で外部画像・フォント・通信なし。

## 試験

```sh
npm ci
npm run ski:verify -- --level core --run-id my-core-001
npm run ski:verify -- --level full --run-id my-full-001
npm run build
npm run lint
npm run test:white-descent
npm run test:kart-rush
# 観測APIを含む検証ビルド（公開しない）
VITE_WHITE_DESCENT_TEST=1 npm run build
npm run test:browser:white-descent
# 最後に通常ビルドへ戻す
npm run build
```

全体ビルドには既存candle-core checkoutが必要。配置手順は `vendor/candle-core/README.md`。

開発時または明示的な試験ビルドだけ `window.__WHITE_DESCENT__` を提供：`snapshot()`（コピー）、`setInput(input)`、`step(seconds)`（最大180秒）、`auto(boolean)`（簡易センタリング滑走）。通常配信ビルドでは未定義。seedは開発・試験限定URLの `?wdSeed=23#/experiments/white-descent`、またはエンジンのconstructorで指定。UI操作の完走試験はsnapshotだけ読み、step/setInput/autoを使いません。

[#149 の比較と回帰結果](../../../artifacts/white-descent-carving/RESULTS.md)と [#148 の試験証跡](../../../artifacts/white-descent/RESULTS.md)。実機Safari・Androidの評価は別途必要です。

既存lintの修正に関連する回帰は `WD_REGRESSION=1 npm run test:browser:white-descent -- --grep "abyss race (1440x900|390x844) / light|DOM fallback|lint boundary regression"`。通常ビルドのAPI非公開確認は `WD_PRODUCTION=1 npm run test:browser:white-descent`。
