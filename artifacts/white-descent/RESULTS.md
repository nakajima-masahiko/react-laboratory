# WHITE DESCENT 01 — 試験証跡

日付: 2026-12-16 / 対象: #148（親 #147）。起点main `518cdf705a80febc59191ba954db20164e28d371`。#147は計画のみのIssueで実装PRなし。直近PR #146までmainにマージ済みと確認。

## 環境・再現

Linux Cloud / Node 24.22.3 / Playwright 1.64.1 / Chromium 156.0.8078.79（インストール済み `/usr/bin/chromium`）、ソフトウェア描画。実ネットワークでVite previewの `/react-laboratory/` とHashRouterを使用、ゲーム挙動のmockなし。

既存ビルド依存candle-core: `66f5fe4f3c48590af807bcb895b1fe9300839c39`（ユーザーが適用したcheckout）。ビルド用配置以外の変更はPRに含めない。新規依存なし。

```sh
npm ci
npm run build
npm run lint
npm run test:white-descent
npm run test:kart-rush
VITE_WHITE_DESCENT_TEST=1 npm run build
PW_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser:white-descent
npm run build
WD_PRODUCTION=1 PW_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser:white-descent
```

専用設定は共有Playwright設定を継承。既存サーバーを使う場合だけ `WD_BASE_URL=http://127.0.0.1:4173/react-laboratory/` を指定（実行時に応答確認）。共有の通常テスト実行から試験APIを要求するspecを分離し、公開ビルドのsmokeは共有設定でも実行できる。

## 受入条件

| 条件 | 検証方法・証跡 |
|---|---|
| PC: 一覧→開始→左/右→制動→停止/再開→完走→リトライ | 実キーボード Arrow / WASD、Esc、R。完走判定は実時間RAF。`pc-finished.png` |
| スマホ・タブレット: キーボードなしで全行程 | 390×844 / 820×1180のタッチcontext、CDP実touchStart/Move/End/Cancel、2本指旋回＋前傾、制動、縦から横への回転、blur、横画面で完走、リトライ。`touch-390-finished.png` / `touch-820-finished.png` |
| 指定5サイズ、HUD/操作の画面外逸脱・重なりなし | 390×844, 844×390, 820×1180, 1180×820, 1280×720 × light/dark。各HUD/コントロールのbounding boxをassert、操作ボタン44px以上。`*-ready.png` / `*-skiing.png` |
| 回転・入力中断で暴走しない | pointercancel・resize・blur・visibilitychange後のpausedと入力全解放、10回リトライ、実験を出入りした際のAPI解放とcanvas一つ |
| 物理 | 5件：自然加速、停止・停止保持、seed再現、seed差分、80,000stepの有限/境界/地表検証、三角形補間、左右ターン、前傾、60–120秒の完走、不正delta/サブステップ制限、pause/reset |
| エラー・通信 | レイアウト全10ケースでpageerror、console.error、requestfailedを収集し空配列をassert |
| ビルド、lint、既存回帰 | 下記結果欄。既存lint失敗を成功扱いしない |
| 試験APIの公開防止 | 通常ビルドで `__WHITE_DESCENT__` プロパティ不在を開始前・停止後にassert。試験ビルドだけseed/input/step/autoを検証 |

UIの完走試験はsnapshotを観測するだけで、setInput/step/autoや位置・完走状態への直接書き換えを使わない。試験API試験は別ケースに分離。

## 失敗分析・修正

1. 初回の依存取得はCloudプロキシ接続不可。環境へのリポジトリ適用後に再開。candle-core不足でprebuild失敗したため、ユーザー適用checkoutを既存手順のvendor配置へコピー。通常buildが成功。
2. 型検査のTS1294: erasableSyntaxOnly環境でconstructor parameter propertyを使っていた。通常のreadonlyプロパティ宣言へ変更しビルド再試験。
3. 開発サーバーの依存最適化・HMRと、試験が生成するtraceのHTMLをViteが検出したことが操作中に再読込を起こした試験2回を中断。製品の成功試験には数えず、以降は固定のproduction previewを使用。
4. 静的景物のdraw callとStandard材質・MSAAがソフトウェアGPUで高負荷。材質別geometry結合、Lambert材質、pixel ratio上限1.5＋遅い場合の段階的低減（下限0.5）、MSAA無効へ変更。1280×720の独立試験で読み込み＋開始12.076秒→3.181秒、画像取得3.961秒→0.692秒（同時実行やJITも含むため厳密なベンチマークではない）。物理の120Hz・delta制限は変更していない。
5. 画像確認でサイト共通h1色の混入と390pxでのブレーキ文字の改行を発見。実験内の見出し色とペダル内paddingを修正し再試験。

6. PCは78.8秒で完走したが「リトライ」と完全一致する操作が失敗。装飾矢印がアクセシブル名へ混入していたため `aria-hidden` を付与。locatorを緩めず同じ操作で再試験。初回の失敗・中断は `first-pass.json` / `first-pass.log` に保存。

## 制約

- iPhone/iPad実機、Android実機、Safari/WebKitは未確認。Chromiumのタッチエミュレーションを実機合格とみなさない。アドレスバー伸縮・safe-areaの実寸・実機性能は別途確認が必要。
- Cloudのソフトウェア描画では自動解像度低減が働く。画像が低解像度になる場合があり、実機GPUのFPS・電池消費を保証しない。
- 精密なスキー荷重・衝突・ジャンプ・転倒・複数コース・音声は後続Issue。音声の試験対象なし。
- GitHub Pages公開後の実URL確認は未実行。mainへマージ・公開しない。

## 実行結果

最終実行ログと機械可読サマリーをこのディレクトリに保存。全体lintは当初既存コード38件＋配置したcandle-core内14件で失敗。アプリ側のref初期化・更新、Three.js更新メソッド、ECharts登録関数の命名、全角スペースを最小修正。外部生成checkoutはアプリのlint対象から除外し、ルールの無効化なしで `npm run lint` が成功。修正は独立コミット `cb2cf86`。影響した既存画面の回帰試験も実施。

ビルドによる `vendor/candle-core/package.json` のconsumerメタデータ差分とprivateソースはPRに含めない。ローカルのビルド実行用にのみ保持。


| 最終結果 | 件数・判定 | ログ/JSON |
|---|---|---|
| npm run build（通常配信用） | 成功。既存の大きいchunk警告のみ | [build.log](build.log) |
| npm run lint | 成功、ルール無効化なし | [lint.log](lint.log) |
| WHITE DESCENT物理 | 5/5成功 | [physics.log](physics.log) |
| 既存カート物理 | 9/9成功 | [kart-physics.log](kart-physics.log) |
| 指定5サイズ×明暗 | 10/10成功。390px明暗を文字修正後に再試験し成功 | [first-pass.json](first-pass.json)、[mobile-final.json](mobile-final.json) |
| PC/タッチ完走・中断・再入場・診断API | 5/5成功（再試験は表示1件を含む6件） | [gameplay-retest.json](gameplay-retest.json)、[gameplay-retest.log](gameplay-retest.log) |
| 通常ビルドのAPI非公開＋通常操作 | 1/1成功 | [release.json](release.json) |
| 既存ブラウザー回帰 | 4/4成功：カートPC/スマホ、HTMLチャート、CandleCore/水族館2画面 | [regression.json](regression.json)、[regression.log](regression.log) |

ブラウザーは合計20種類のケースを成功確認（表示の再試験は重複）。最終再試験にskip、flaky、失敗なし。初回中断による未実行を最終成功の代わりに数えていない。

完走テレメトリ：PC 78.892秒（左→右→制動→停止/再開を含む）、タッチ390 73.692秒、タッチ820 73.692秒。全てz=1800m、remaining=0、phase=finished。位置を書き換えていない。

- [PC入力と完走](pc-telemetry.json)
- [スマートフォン入力と完走](touch-390-telemetry.json)
- [タブレット入力と完走](touch-820-telemetry.json)
- [PC完走画像](pc-finished.png) / [スマートフォン完走画像](touch-390-finished.png) / [タブレット完走画像](touch-820-finished.png)
- [390×844](390x844-light-skiing.png) / [844×390](844x390-light-skiing.png) / [820×1180](820x1180-light-skiing.png) / [1180×820](1180x820-light-skiing.png) / [1280×720](1280x720-light-skiing.png)

## デモ

[60秒WebM](../demos/2026-12-16/white-descent-148-1540.webm) / [録画条件](../demos/2026-12-16/white-descent-148-1540.md)。冒頭・中間・末尾を抽出し、雪山と人物、HUDの変化を目視確認。録画は通常UIのみ。console.errorなし、画像読み取りによるGPU stall警告4件。

共有用WebMは60.000秒 / 1280×720 / VP9 20fps / 1,645,403 bytes。最終圧縮版の1秒・30秒・59秒フレームも再読込して確認した。
