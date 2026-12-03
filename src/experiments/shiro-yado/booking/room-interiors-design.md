# 全室のインテリアデザイン

204号室を素材・照明・写真品質の参考に、白いリネン、淡いオーク、柔らかな光を全室へ展開しました。各部屋の面積・ベッド構成・定員・設備を踏襲したAI生成のデザイン案です。

| 客室 | コンセプト | 公開画像 |
|---|---|---|
| 201 | 庭の緑と旅の手帳、爽やかなツイン | `public/shiro-yado/room-201-interior.webp` |
| 202 | 丸みと柔らかな光、ふたりのダブル | `public/shiro-yado/room-202-interior.webp` |
| 203 | ソファと広いデスク、読書と仕事 | `public/shiro-yado/room-203-interior.webp` |
| 205 | ツイン・ソファベッド・4席の円卓、団らん | `public/shiro-yado/room-205-interior.webp` |

組み込みImageGenで制作。各画像1536×1024、WebPへ配信用に変換。客室一覧・詳細・空室検索で共有。204号室の既存画像は維持。3Dモデルは対象外。6言語でAI生成の客室デザイン案であることを表示。

## 生成プロンプト

### 201

Use case: photorealistic-natural. Create a NEW interior editorial photograph for a different room in the same fictional Japanese boutique inn as the reference. The reference is only a MATERIALS, LIGHTING and QUALITY reference, not a layout to copy. Shiro no Yado identity: luminous warm-white plaster walls, beautiful white cotton linens, pale oak furniture, delicate Japanese craft, clean and calm, warm indirect lighting, sheer linen curtains. Convincing boutique hospitality, realistically proportioned and inviting, not palace luxury. Landscape 3:2, 1536x1024, eye-level architectural lens, straight verticals, no people, text, logos or watermarks. Show the beds and the room's distinctive living area together. Soft daylight with detailed white tones, high-end photographic realism. 24-square-meter standard TWIN for two. Exactly TWO separate single beds with white duvets, pale oak headboards, a bedside table between them. Compact thoughtful layout, ONE broad window on the far wall with a quiet green garden outside, small built-in writing desk and oak chair by the window, little ceramic vase. Morning freshness, simple elegance, two friends can each rest comfortably. Different viewpoint and layout from the reference corner room; no corner glazing, no large lounge.

### 202

Use case: photorealistic-natural. Create a NEW interior editorial photograph for a different room in the same fictional Japanese boutique inn as the reference. The reference is only a MATERIALS, LIGHTING and QUALITY reference, not a layout to copy. Shiro no Yado identity: luminous warm-white plaster walls, beautiful white cotton linens, pale oak furniture, delicate Japanese craft, clean and calm, warm indirect lighting, sheer linen curtains. Convincing boutique hospitality, realistically proportioned and inviting, not palace luxury. Landscape 3:2, 1536x1024, eye-level architectural lens, straight verticals, no people, text, logos or watermarks. Show the beds and the room's distinctive living area together. Soft daylight with detailed white tones, high-end photographic realism. 24-square-meter standard DOUBLE for two. Exactly ONE 160cm-wide double bed, pristine white soft duvet, two pillows, gently curved upholstered ivory headboard framed in pale oak. One broad window with flowing sheer curtains, a compact oak writing desk and comfortable chair, subtle tea tray, small upholstered bench at the foot of the bed. A warm intimate cocoon with soft late-afternoon natural light and gentle bedside sconces. Realistic small boutique room, not huge suite; no second bed, no corner glazing.

### 203

Use case: photorealistic-natural. Create a NEW interior editorial photograph for a different room in the same fictional Japanese boutique inn as the reference. The reference is only a MATERIALS, LIGHTING and QUALITY reference, not a layout to copy. Shiro no Yado identity: luminous warm-white plaster walls, beautiful white cotton linens, pale oak furniture, delicate Japanese craft, clean and calm, warm indirect lighting, sheer linen curtains. Convincing boutique hospitality, realistically proportioned and inviting, not palace luxury. Landscape 3:2, 1536x1024, eye-level architectural lens, straight verticals, no people, text, logos or watermarks. Show the beds and the room's distinctive living area together. Soft daylight with detailed white tones, high-end photographic realism. 32-square-meter deluxe TWIN for two. Exactly TWO separate semi-double beds dressed in white, pale oak headboard and softly glowing bedside lamps. A distinct comfortable reading/work corner: two-seat ivory sofa, small round tea table with a closed book, generous pale oak writing desk and ergonomic upholstered chair beside one wide window. Quiet view of leafy island town, diffused daylight. Warm textured rug, restrained handcrafted pottery. Room feels more spacious than a standard room but realistic 32 square meters. Show both beds, sofa and useful desk, clean circulation, no corner glazing.

### 205

Use case: photorealistic-natural. Create a NEW interior editorial photograph for a different room in the same fictional Japanese boutique inn as the reference. The reference is only a MATERIALS, LIGHTING and QUALITY reference, not a layout to copy. Shiro no Yado identity: luminous warm-white plaster walls, beautiful white cotton linens, pale oak furniture, delicate Japanese craft, clean and calm, warm indirect lighting, sheer linen curtains. Convincing boutique hospitality, realistically proportioned and inviting, not palace luxury. Landscape 3:2, 1536x1024, eye-level architectural lens, straight verticals, no people, text, logos or watermarks. Show the beds and the room's distinctive living area together. Soft daylight with detailed white tones, high-end photographic realism. 42-square-meter FAMILY room for up to four. Exactly TWO separate white single beds plus ONE clearly visible substantial ivory convertible sofa bed in its daytime sofa configuration. Distinct communal area with a round pale oak dining table and exactly FOUR chairs, a tea tray and a few small picture books neatly arranged. Large single-wall windows overlooking greenery and a quiet island town. Plenty of clear floor space for family circulation, soft rounded furniture edges, washable-looking natural fabrics, restrained woven rug. Bright gentle afternoon daylight, welcoming joyful family atmosphere, tidy uncluttered, no children's theme park decor, no people, no extra fixed beds. Show the two beds, sofa and four-seat table together.

## 205号室の最終補正

同じ部屋・光・素材・ベッド・窓・ソファ・テーブル・カメラを維持し、右下端に余分に描かれた椅子だけを除去。円卓を囲む椅子を4脚に整える画像編集をImageGenで実施。



## 205号室：リアルタイム3Dファミリールーム（2026-11）

`scene/Room205Interior.tsx` は既存の204号室の高精細3Dと同じ方針で制作した客室モデルです。
写真風インテリアの主な要素をもとに、**シングルベッド2台／昼間はソファ形状のソファベッド1台／4脚の椅子を持つ丸テーブル／単一壁面の大窓**を再現します。

- 既存の`RoomShell`による幅7.2m・奥行5.6mの仮想室内と家具配置を活用。
- `RoundedBox`の柔らかな形状、レイヤー化したリネン、オーク材の生成テクスチャ、椅子の脚、茶器、読み物、室内グリーンを追加。
- 通常の床上目線（`inside`）と、全体俯瞰（`overview`）を切替可能にし、6言語の表示とレスポンシブUIを継承。
- 3Dはリアルタイムに構築した表現で、写真を立体化したものではない。室内の実際の寸法や家具形状を厳密に再現した建築モデルでもない。
- Babylon / 外部3D API / 新たなGLB等には依存せず、既存のReact Three Fiberで動作。
- ブラウザでの表示速度と機能については、マージ前に`npm run build`、`npm run test:shiro-yado`、`npm run test:browser:shiro-yado`で確認する。


## 205号室の窓の重複修正（2026-12-03）

- `RoomShell windows="back"`が生成する共通窓と`SingleWallWindow`が同時に描画されていたため、サイズと中心が異なる窓枠が重なって見えていた。
- 205号室のみ`windows="none"`へ変更し、専用窓に一本化。
- 奥壁の室内側表面（z=-2.76）と同一位置だった専用窓の背景面もz=-2.73へ移動し、ガラス・窓枠も順に手前へ離して深度の競合を防止。
- ベッド・ソファ・ダイニングと2種類の視点は維持。検証内容とWebGL環境の制限は`../shared-spaces/design.md`の更新記録を参照。
