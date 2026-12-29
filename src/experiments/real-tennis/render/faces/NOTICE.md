# 顔の形の出所

`faces.bin` は [GNM Head](https://github.com/google/GNM)（Copyright 2026 Google LLC、[Apache License 2.0](LICENSE.txt)）から作った派生物。

- 元のデータ: GNM Head v3.0 の `gnm_head.npz` と、`identity_decoder_model.npz`
- 変更した点: 11 人分の形を合成し（顔立ちの違いを引き伸ばし、まぶたの開きを調整）、口の中・歯・舌・首の下側を除き、座標をゲームに合わせ、16bit に丸めた
- 作り方: `harness/real-tennis/build-faces.py`
- 顔は統計モデルからの合成で、特定の個人のものではない
- 髪・眉・肌の色は GNM に含まれない。`../gnm-head.ts` で手作りしている
- 選手の動きと体つきには、GNM を使っていない
