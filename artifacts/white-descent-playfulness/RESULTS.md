# #163 検証の引き継ぎ

製品 075c127。試験用ビルドの Chromium で実時間操作。ride.mjs のモード別 JSON を参照。phone.jpg は左上から接近・穴・低岩・キツネ・ゲート・旋回・決めポーズ・初回失敗。右下は前傾を途中解除した旧試験。routes.jpg は上段がタブレットの低モーション・消音迂回、下段がPC落下と復帰。いずれも完走。音源はコードで合成し、単走のPCMピーク0.129。新規素材・依存なし。

gaps.json は6 seed × 前傾有無 × 5踏切 × 4奥行。9m手前では奥行10mで12/12成功、14mで5/12、18mで0/12。6mより遅早の選択が効き、地形セルと一致する10mを採用。低岩は補助操舵の誤判定を除外して決定。独立レビュー後にキツネの退避、ゴール時の板の角度、設定画面を修正。summary.json は364走の集計。再現手順は white-descent-verify Skill の #163 節。

## 未完了（d14ec6a 時点・下記で解消）

repeat は10走完走、WebGLバッファ計数は各回101。ファンファーレ開始10、終了イベント9で検査失敗。最後の2.3秒の待機でイベントが届かなかった理由は未確定。音声資源の解放は未証明。次回はAudioContextの時刻、停止、終了イベントを個別記録して再試験する。非表示・離脱時の停止も要確認。

issue163-full2 は browser-trial まで通過。環境再開時点で browser-ui-parity 途中。full-interrupted.json の running は中断時の記録。通常リリースビルド・release-guard・既存回帰・demo を含め full 完了は未確認。初回coreはlintで失敗、空白修正後のfullでlint通過。実機、Safari、聴感、面白さ・達成感は人の確認待ち。

## 再開後の音声解放試験と残り回帰（2026-12-18）

### 判定方法

audio.mjs で全 AudioContext と AudioBufferSourceNode を個別に追跡する。start、stop、ended、disconnect のそれぞれに wall 時刻、context.currentTime、context.state を記録する。2 秒の単発バッファをファンファーレとみなす。解放の条件は、ended と disconnect の両方が記録されていること。離脱時は ended の代わりに close 済みであることを確認する。ride.mjs の repeat モードは固定の 2.3 秒待ちをやめた。最後のファンファーレは、context.currentTime が開始から 2.5 秒を過ぎるまで音声クロックで待ってから ended を要求する。取消（stop → ended）と自然終了（stop なしで開始から 2 秒以上）も分けて検査する。

### 修正前に見つかった不具合（audio-before-fix/）

ゴール演出中に**ミュート**または**非表示**にすると、pause() が stop() と同じ瞬間に context.suspend() を呼ぶ。音声スレッドが stop を処理する前に context が止まるため、ended が発火しない。ノードは停止済みの切断状態のまま、suspend された context に残る（mute/hidden とも ended 0/1 で失敗）。即リトライ（retry）、連続10走（repeat）、離脱（leave）は修正前から合格していた。旧 repeat.json の終了イベント 9/10 については、当時の環境（フレーム p50 66ms の高負荷）で 2.3 秒の実時間待ちが音声クロックに追いつかなかった可能性があるが、再現できず原因は確定していない。新しい判定は待ち時間に依存しない。

### 修正（ski-audio.ts）

stopChord() は ended を待つ Promise を返すようにした。pause() はその ended を受けてから suspend する。待っている間に resume された場合は suspend しない。context がすでに running でない場合は待たない。ゲインはこれまで通り即座に 0 にし、ノードも即座に切断する。

### 修正後（audio-after-fix/、repeat-after-fix.json、tablet-after-fix.json）

| シナリオ | 結果 |
|---|---|
| mute / hidden | stop の 9〜14ms 後に ended が発火し、その直後に suspended。合格 |
| leave | stop と切断の後に context を close。合格 |
| retry（0.4秒後に再挑戦）×10 / repeat（即再挑戦）×10 | 開始 10、ended 10、取消 9、自然終了 1、切断 10。context は 1 つを再利用し、最後は suspended。残っているのはループ音源だけ。合格 |
| negative | 停止も切断もしない 2 秒音源を作り、context を suspend すると、検出器が未解放 1 件を検出。合格 |
| ride.mjs repeat（実時間タッチ操作 10 走） | 開始 10、終了 10。取消は stop から 9〜20ms 後に ended。最後は開始から 2.009 秒後に自然終了して suspended。WebGL バッファは各回 101 で増加なし。合格 |
| ride.mjs tablet | 合格 |

### 残りの full 段階（full3〜5.json）

provenance の commit 欄は d14ec6a だが、sourceHashes は修正後の ski-audio.ts のもの（未コミット状態で実行）。

- 合格: type-core、lint、build-instrumented、browser-feedback、browser-trial（変更の影響範囲として再試験）、build-release（通常ビルド）、release-guard、existing-physics、existing-browser。
- browser-ui-parity: 20 件合格、3 件が環境要因で失敗。失敗したのは carving の real multi-input carved jump 1280/390/820。この Playwright 1.64.1 は録画に ffmpeg-1013 を要求するが、コンテナには 1011 しかない。ダウンロード先の cdn.playwright.dev はネットワーク方針で拒否された。3 件ともテスト本体の最終手順である real-*.json の書き出しまで到達しており、失敗したのは finally 内の video.saveAs だけ。visibility interruption, resource cleanup and repeated mount/retry は合格。
- demo: 同じ ffmpeg-1013 不足で録画を開始できず未検証。ffmpeg-1013 を取得できる環境での再実行が必要。

### ffmpeg-1013 取得後の再試験（full6.json、head 2902035）

環境のネットワーク設定で cdn.playwright.dev を許可し、ffmpeg-1013 を取得した。build-instrumented、browser-ui-parity（23/23）、build-release、release-guard、demo を再実行し、すべて合格した。これで full の全段階が合格となった。

### 引き続き人の確認待ち

実機、Safari、聴感、面白さ、達成感。
