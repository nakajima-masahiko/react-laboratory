# 3階共用スペースと白の間：画像を中心にした紹介

- 対象：`/floor/3` と `/place/banquet`。白と淡い木の統一感を保ち、共用フロアの休憩・待ち合わせ、宴会場の食事・小さなお祝い・会合を紹介。
- 初期表示は新規の写真風画像。既存3Dは開閉式の任意表示へ移動し、開くまで描画しない。
- 生成画像は雰囲気のイメージであり、館内図の代わりにしない。各言語の説明から正確な配置は既存2D館内図へ案内する。
- 3階は浴場・宴会場・お手洗いの詳細と行き方、食事ページを見つけやすく配置。
- 保存先：`public/shiro-yado/shared-floor-3.webp`、`public/shiro-yado/banquet-white-hall.webp`。
- 組み込みImageGenで制作。1536×1024のまま配信用WebPへ変換。

## 最終生成プロンプト

### shared-floor-3

Use case: photorealistic-natural. Architectural editorial image for the fictional Japanese island inn Shiro no Yado. Consistent bright warm-white plaster, pale oak timber, soft natural linen, calm clean inviting boutique hospitality, photoreal materials. Landscape 3:2 1536x1024, straight verticals, eye-level 28mm, realistic small three-story inn not grand luxury palace. No people, no text or logos, no watermark, no signage that could be mistaken for a precise floor map. A third-floor shared foyer at a small Japanese inn, a useful welcoming place between a bathhouse and a dining/banquet room. Central recessed elevator doors at the back, passages on either side leading out of frame. By a generous sunlit side window a simple pale oak bench with ivory cushions, two comfortable seats and a small low table with two cups of tea; a restrained leafy plant. Bright unobstructed wide walkway and smooth light wood floor with no steps or obstacles. On one side a glimpse of soft fabric noren curtains indicating a bathhouse entrance, on the other open pale wood doors with a subtle glimpse of a dining hall. Atmosphere: pause after a warm bath, meet your family before dinner, practical and quietly enjoyable. Realistic intimate scale, no spa pool, no reception desk, no beds, no elaborate vending machines. Concept image only; not an overhead floor plan.

### banquet-white-hall

Use case: photorealistic-natural. Architectural editorial image for the fictional Japanese island inn Shiro no Yado. Consistent bright warm-white plaster, pale oak timber, soft natural linen, calm clean inviting boutique hospitality, photoreal materials. Landscape 3:2 1536x1024, straight verticals, eye-level 28mm, realistic small three-story inn not grand luxury palace. No people, no text or logos, no watermark, no signage that could be mistaken for a precise floor map. An 80-square-meter multipurpose dining and small banquet room named White Hall. Warm-white walls, pale oak floor and furniture, broad windows with translucent white curtains, gentle island-town greenery view, soft afternoon daylight. Several simple long rectangular dining tables arranged into small welcoming groups with comfortable ivory-upholstered oak chairs, clear generous circulation aisles. White ceramic place settings and tea cups for an intimate family or friends' gathering, discreet small vases with seasonal green branches. Suggest a room that can accommodate up to 40 people in different configurations without needing every seat visible. A neatly retracted presentation screen discreetly at the far end, no stage, no wedding decorations, no giant chandeliers. Room feels clean, flexible, cheerful and welcoming for breakfast, evening meals and little celebrations. Wide view from the entrance showing useful table arrangement and light-filled windows. No dramatic dark mood, no buffet trays, no alcohol focus.


## 白の間のリアルタイム3D更新（2026-12-03）

- `scene/BanquetInterior.tsx`に独立した会場モデルを配置。白・淡いオーク・セージの既存配色を使う。
- 木目の床とテーブル、布張りの丸みのある椅子、白い器と茶器、箸、ランナー、小さな枝物を追加。
- 3卓12席の会食配置例。定員40名をすべて描画するものではなく、写真風画像と同様に空間の雰囲気を示す。
- 3面の窓、薄いカーテン、昼光、布のペンダント照明、壁際のコンソールと巻き上げたスクリーンを追加。共通シェルの窓を使わず、窓と壁面の深度を離す。
- 205号室の木目・布の生成処理を`use-interior-materials.ts`に抽出して共用。画像の追加読込や常時アニメーションは不要。テクスチャは破棄時にdisposeする。
- 宴会場のカメラを引き、家具と窓の全体が入る構図へ変更。3Dの開閉、館内図へのフォールバック、多言語の案内は既存仕様を継承。
- 検証：`npm run build`、`npm run test:shiro-yado`（36件）成功。ビルドには環境内にあったcandle-coreのローカル依存コピーを使用。ブラウザでは案内・3D開閉・フォールバックを確認。確認用ブラウザはWebGLが無効なため、3Dの目視確認とWebGLを必要とするブラウザテストは未実施。
