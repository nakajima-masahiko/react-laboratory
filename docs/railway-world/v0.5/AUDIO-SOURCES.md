# 音源と権利

全て本実装の手続き合成。録音素材、発車メロディ、楽曲、発話音声、外部音源、音声合成サービスは使っていない。第三者の音声ライセンス、追加の帰属表示、素材のダウンロードはない。合成コードと成果物の利用条件は本プロジェクトの権利者の定めに従う。CC0 の宣言はしていない。

| 実装 | 内容 |
|---|---|
| audio/mixer.ts、train.ts | 自作の周期波、固定シード雑音、フィルターと変調 |
| audio/impacts.ts、station.ts | 自作の減衰波とノイズで車輪、ドア、足音、放送合図。架空の字幕文 |
| audio/environment.ts | 自作の波と風、鳥、虫、漁船、街路交通 |
| scripts/railway-sound.mjs | 上記グラフの OfflineAudioContext 出力を16bitステレオPCM化。映像も同じアプリから撮影 |

音声制作に新しい依存パッケージを追加していない。検証には既存の Chromium、Playwright、FFmpeg と、作業環境の NumPy、SciPy、Matplotlib を使用した。
