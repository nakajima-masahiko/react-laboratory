# Issue #156 検証結果

親 #147、前提 #148（PR #157、main b6d6af0）から、ゲームと検証環境を第二の製品として実装した。受入契約は実装前の dfa2fb1 で固定した。[契約](../../../docs/white-descent-verification/CONTRACT.md)、[利用方法](../../../docs/white-descent-verification/README.md)、[ADR](../../../docs/white-descent-verification/ADR.md)、[改善台帳](../../../docs/white-descent-verification/IMPROVEMENTS.md)、[Verify Skill](../../../.agents/skills/white-descent-verify/SKILL.md)を参照。

## 判定の範囲

**複数runの対応を示す合成証跡である。最終revisionの単一full実行が全合格した、とは主張しない。**

| Run | Source | 結果 | 範囲 |
|---|---|---|---|
| [full-001](issue156-full-001/verify.json) | 48605e9 | failed | 動画圧縮だけ120秒timeout。他の全段階成功 |
| [core-final-2](issue156-core-final-2/verify.json) | 7bc9b40 | passed-core-only | 型、全体lint、既存物理、新規ハーネス、固定36、kart物理 |
| [media-retest](issue156-media-retest/verify.json) | 006b4e9 | passed-selected | release build、公開API不在、動画。残りは明示的not-run |

[manifest](manifest.json)は3runの製品ソースSHA-256一致、固定36走の状態・入力digest 36/36一致を検査している。修正はハーネスの縮小入力・媒体リソース解放・試行数の保存であり、物理やUI・受入基準は変更していない。元のfailed報告は保持した。

## 実測基準値

full-001のNode CLI実測。仮想時間を省略せず120Hzで最大21600tickまで実行。時間は当該Cloud/Node24の観測であり保証値ではない。

| 集合 | Nodeプロセス秒 | シミュレーション秒 | 仮想秒 | 仮想/プロセス比 | 完走 | 不変条件違反 |
|---|---:|---:|---:|---:|---:|---:|
| [固定36](issue156-full-001/fixed.json) | 3.9463 | 3.1139 | 4214.4833 | 1067.96x | 30/36 (83.33%) | 0 |
| [探索100](issue156-full-001/exploration.json) | 8.3711 | 7.5244 | 9518.1500 | 1137.03x | 100/100 | 0 |

固定の6未完走は事前固定した制動negative controlの180秒tick-limitで、完走には数えない。探索の予期しないtimeoutは0。経路逸脱0。最大速度は固定28m/s、探索27.126m/s。固定の直進前傾とautopilotの平均74.8681秒は同値で、今後の物理改善の基準となる。転倒・ゲート・スコアは未実装のためnull/unsupportedでありゼロ件合格とは扱わない。RSSは固定146.95MiB、探索143.85MiBの採取時値（peakではない）。プロセス時間にはTSコンパイルを含むが、npm外側の段階時間は固定4.305秒、探索8.799秒。

## 受入条件と根拠

- A: 本番Descent/SkiSession/地形/入力を共用する描画なしNode CLI。固定36と探索100の設定、終了理由、入力・状態digest、環境・commit・ソースハッシュは上記JSONに保存。別物理実装はない。
- B: [決定論](issue156-core-final-2/determinism.json)、固定行列の独立再実行36/36一致。[Node/browser parity](issue156-full-001/browser/parity-23.json)はseed23/42/147、それぞれ7チェックポイント、全スナップショット差分0（float絶対許容1e-9、tick等は完全一致）。[Trace](issue156-full-001/browser/parity-diagnostic.trace.zip)はmanual-clockコア診断専用。高速step時のカメラ追従はUI判定に使わない。
- C: [状態モデル](issue156-core-final-2/state-model.json)は長さ4以下22621列・88428遷移、[完走後モデル](issue156-core-final-2/finished-model.json)は21suffix。不変条件は独立定数/遷移表、地面法線は独立三角形外積でも確認。TLA+や無限状態の形式証明ではない。
- [変異5/5検出](issue156-core-final-2/mutations.json): paused-clock、input-leak、nan-position、double-finish、auto-retention。隔離ソースに注入し、コンパイル失敗やtimeoutをkillに数えない。製品コードに変異スイッチを残していない。
- [失敗縮小](issue156-core-final-2/minimization.json): 6→3events、100→3ticks、input-release分類保持。探索23回、最小fixture再現1/1。全体最小性の証明ではない。[RED](reducer/red.log)で元入力の予算100が3に欠落する不具合を検出し、[GREEN](reducer/final.log)で修正確認。
- [実UI19/19](issue156-full-001/browser/ui-summary.json): PC、スマホ390、タブレット820の実キーボード/二本指タッチ、完走・停止・再開・retry・回転・blur・pointercancel、サイズ/テーマ、別枠のparity。APIはUI入力の代替にしていない。[既存ブラウザ4/4](issue156-full-001/browser/regression-summary.json)、kart物理9/9、従来スキー物理5/5も成功。
- [release guard](issue156-media-retest/browser/release-summary.json)1/1: 公開ビルドに試験APIなし。通常ビルドと全体lint/型検証成功。新規ハーネス試験は最終11/11。
- D: 単一Verify入口、専用Skill、PR用core CIと任意full CIを追加。部分実行はpassed-selectedと未実行一覧を記録し、full合格には昇格しない。CI実行結果はPRのChecksで別途確認する。

## 二重改善ループと独立レビュー

[改善台帳](../../../docs/white-descent-verification/IMPROVEMENTS.md)にL1–L10を保存。内側は実装→不変条件/ブラウザ試験→失敗→修正、外側は変異で検出能力を測り、元fixture由来の縮小RED/GREEN、CLI終了コード・証跡hash・段階選択の回帰試験を強化した。

動画は1回目の圧縮が失敗。録画ブラウザ/previewを停止せずにエンコードしていたリソース競合を仮説とし、録画直後に所有リソースを閉じる修正を実施。同じVP9品質/20fps/120秒制限の2回目で成功。時間制限や判定を緩和していない。CLI異常終了の疑義は実プローブでexit1を確認し棄却した。縮小はRED→GREENとその後のcore再確認、動画は2試行で収束した。

実装と異なる同モデルの読み取り専用レビューセッション `/root/independent_verify_review` が、原要求・原文・diff・生証跡・最終core・動画3フレームを確認した。指摘（seed境界、hash/CI対象、縮小元入力、媒体解放、試行数衝突）を対応済み。最終見解は重大未解決事項なし、ただし単一full再実行成功を称さず合成証跡と明示すること。本稿はその制約を保持する。外部の人間レビューとは異なる。

## 視覚証跡と制約

[60秒・1280×720動画](issue156-media-retest/demo/walkthrough.webm) / [metadata](issue156-media-retest/demo/video.json)。通常UIでstart→左右ターン→前傾→制動→pause/resume、API不使用、等速、音声なし。別レビューセッションが1/30/59秒の抽出フレームを目視し、ready→滑走のHUD・地形・スキーヤー変化を確認。rootも30秒画像を確認した。入力字幕が左上ロゴに一部重なるが、HUD/操作ボタンは読める。

![phone real touch](issue156-full-001/browser/curated/390x844-light-skiing.png)
![tablet real touch](issue156-full-001/browser/curated/820x1180-light-skiing.png)
![PC video frame](issue156-media-retest/demo/frame-1.png)

スマホ/タブレットはChromiumタッチエミュレーションであり、実機iOS/Android/Safariは未確認。楽しさ、美術の人間評価、発熱/電池消費、異なるCPU/V8間のbit一致は未検証。#149のカービング/#150の美術は今回実装しない。

## 再現と費用・保守

```sh
npm ci
npm run ski:verify -- --level core --run-id reviewer-core-001
# 次は意図的なinput-release違反の再現でexit2が正しい。出力先は未存在にする。
npm run ski:simulate -- --fixture artifacts/white-descent-verification/issue156/replay/input-leak-original.json --mutation input-leak --minimize --out validation-artifacts/reviewer-reduce.json
npm run ski:simulate -- --fixture artifacts/white-descent-verification/issue156/replay/input-leak-minimal.json --mutation input-leak --out validation-artifacts/reviewer-replay.json
```

fullは既存private CandleCoreソースとブラウザを要する（手順はREADME）。coreはそれらを不要とし新規依存追加なし。最終coreは約64秒、実UI段階約655秒、既存ブラウザ約181秒、媒体再試験約204秒。選別証跡約5.4MB、詳細全フレームtraceは通常off、CI証跡保持14日。金銭費用・モデルtoken費用は未測定。#156実装中の追加人間介入は0（開始時の既存リポジトリ/依存準備を除く）。主な保守点はoracle/観測schema/変異anchor、ブラウザ/動画実行時間、CI private依存とbranch protection設定。Skillは権限境界ではない。他repoへの書込み・mainマージはしていない。
