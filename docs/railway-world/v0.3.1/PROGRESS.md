# 作業記録
- PR #267のマージを確認。origin/main f51b432からperf/shiomi-v031。v0.3の設計、性能、撮影、検証スクリプトを確認。scripts/railway-profile.mjsで初期化・同期と描画待ちを分けて測定。次は構成別診断。
- baseに5画質と6場面、partsに12種の診断結果、beforeに12視点を保存。線路と樹木、影、車両呼出を優先する。
