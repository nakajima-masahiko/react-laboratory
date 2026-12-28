# UMI / MEGURI — 日本の海をめぐる

`/#/experiments/aquarium-walk` の一人称歩行型水族館を、日本各地の展示の魅力に着想を得た空想の企画展として刷新。
既存の背景画像を再利用し、生きもの・海藻・サンゴ・展示構造をThree.jsで描画します。追加の外部画像、音声、外部フォントは不要です。

## 展示

1. 黒潮の大きな旅：斑点のあるジンベエザメ、エイ、ウミガメの大水槽。
2. いのちのうず潮：280匹の銀色の魚群。InstancedMeshによる一括描画。
3. 珊瑚のひだまり：枝サンゴの立体造形と色鮮やかな魚。
4. ゆれる海の森：揺れる海藻と岩場のタコ。
5. 海月のプラネタリウム：3つの円柱水槽と脈動するクラゲ。
6. 深海の、その先へ：長い脚を持つカニと海底の風景。

実在施設の再現・提携展示ではありません。着想元、鑑賞ポイント、生きものの造形を簡略化していることを館内案内に明記しています。

## 操作とアクセシビリティ

- WASDで移動、左右矢印キーで見回す。マウス操作は明示的な「マウスで見回す」ボタンから開始、ESCで解除。
- 画面上の6つの操作ボタンはPC・タッチ端末どちらでも利用可能。
- 下部ナビと館内案内のカードから展示へ直接移動。
- 解説の開閉、館内案内のESC終了とトリガーへのフォーカス復帰。
- `prefers-reduced-motion` を尊重。「動きを止める」で生きものを停止しながら歩行・鑑賞を継続可能。
- フォーカス喪失、タブ非表示、ポインターロック変更時に移動入力を解放。
- WebGL非対応・描画エラー時もHTMLの館内案内を利用可能。

## 構成

- `data.ts`：展示の文章、着想元、配色。
- `AquariumScene.tsx`：建築・水槽・照明。鑑賞中の展示の照明のみ有効化。
- `ExhibitLife.tsx`：大型生物、インスタンス魚群、海藻、サンゴ、カニ。
- `MarineLife.tsx`：既存の遊泳生物、クラゲ。ローカル時間でアニメーションを停止・再開。
- `PlayerController.tsx` / `control-store.ts`：移動、視点、展示への移動、入力リセット。
- `index.tsx` / `styles.css`：入口、鑑賞HUD、展示案内、レスポンシブ表示。

## 検証

```sh
npm ci
npx tsc -p tsconfig.aquarium.json
npx eslint src/experiments/aquarium-walk playwright.aquarium.config.ts tests/browser/aquarium-walk.spec.ts
npx playwright test -c playwright.aquarium.config.ts
```

既存のChromiumを使う場合は `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium` を指定できます。テストは実際のアプリのHashRouter経由で起動し、PC・モバイルの全展示、解説、館内案内、動きの停止、キーボード操作、reduced-motion設定を確認します。ソフトウェアWebGLでも実行できるよう専用設定を設けています。

全体の `npm run build` は既存のprivate `candle-core` の同期が必要です。認証情報のない環境ではprebuildで停止します。水族館単体の型検査とブラウザ検証は同依存を必要としません。

実装時の検証結果：専用TypeScript検査・変更箇所のESLint・水族館単体のVite production bundle生成に成功。Chromiumのブラウザテスト3件（PC、390pxモバイル、キーボード＋動きを減らす設定）が成功。全体の型検査で残るエラーは `candle-core` の解決エラー4件のみでした。
