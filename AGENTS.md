# AGENTS.md

このファイルは、このリポジトリで作業する Codex 系コーディングエージェント向けのガイドです。

## AI 操作ルール

コード生成、リファクタリング、レビュー、テストはすべて [`docs/ai-rules.md`](docs/ai-rules.md) のルールに従ってください。

## ドキュメント化ルール

- 期待通りに動作しないなどの理由でライブラリ調査を行った場合は、同様の調査を後で繰り返して時間を浪費しないよう、調査内容を適切なドキュメントファイルに必ず記録してください。

## WHITE DESCENTの検証

WHITE DESCENTを変更する場合のみ、[white-descent-verify](.agents/skills/white-descent-verify/SKILL.md) の単一入口・固定不変条件・二重改善ループを使用してください。他の実験の検証手順は変更しません。
