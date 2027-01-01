# 進捗
M1 fc594d9 から開始。汐見固定のgrade、汎用ビルと個別カメラ番号を確認。railway:verify と railway-vistas Standard/Low実行。次は原本から半開区間で分割し境界道路を共有。
M2–3 地区別抽出・非同期読込・基礎と屋根の共通化。hill 5件成功。次は街並みの視点と施設。
M4–6 6地区のランドマークと31視点。Chromiumで初稿と改訂を撮影。百貨店の遮蔽、河川・団地・公園の構図を次に修正。
M7 街並み・地図の連携と7場面測定。百貨店、鳥居、団地、屋根、端部の地盤を再調整。型チェック後に回帰と境界を確認。
M8 8730b32 後。列車映像で沿線の均質さを確認し、桜の樹冠、植栽、歩道と柵を変更。全25施設のモバイル往復、各駅3周、37ファイル照合、地図WebGL有無、音響成功。動画編集中。

M9 実装最終コミット 533fd88。前段階は 8f8aa59（基準）、22f57ae（抽出と共通化）、58bdb6b（施設）、8730b32（鑑賞と測定）。scripts の bake、地区テスト・UI往復・stream、world の地区JSON・grade・city、scene・views・neighbourhood・landmarks・vegetation・Monitor・benchmarkを更新。最終の本番ビルドと再計測完了。全線、街巡り、スマホ確認用MP4は /workspace/v63 に保存。端末実測と街区単位の分割は NEXT.md 参照。再開時は TEST-RESULTS.md のコマンド、Androidの街並み7場面を優先。mainへはマージしない。
