# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Start Vite dev server
npm run build      # Type-check (tsc -b) then bundle
npm run lint       # ESLint across all TS/TSX files
npm run preview    # Preview the production build locally
```

There is no test suite — this repo uses manual browser testing.

## Architecture

This is a React experimentation laboratory deployed to GitHub Pages. Each "experiment" is an isolated, self-contained demo of a React pattern.

**Routing:** `HashRouter` (not `BrowserRouter`) is used because GitHub Pages serves from a subdirectory (`/react-laboratory/`) without server-side routing support.

**Lazy loading:** Every experiment component is loaded via `React.lazy()` and rendered inside `<Suspense>` in `ExperimentPage`. This keeps the initial bundle small as experiments accumulate.

**Registry pattern:** `src/experiments/registry.ts` is the single source of truth for all experiments. Adding an entry here automatically surfaces it on the home page — no routing or navigation changes needed.

## Adding a New Experiment

1. Create `src/experiments/<kebab-case-name>/index.tsx` with a default export component.
2. Add a CSS file alongside it if needed (plain CSS, not CSS Modules).
3. Register it in `src/experiments/registry.ts`:

```ts
{
  id: 'my-experiment',
  title: 'My Experiment',
  description: 'What this demonstrates',
  component: lazy(() => import('./my-experiment')),
}
```

Experiments must not import from other experiments. Shared utilities belong in `src/components/`.

## Conventions

- **TypeScript strictness:** `noUnusedLocals`, `noUnusedParameters`, and `erasableSyntaxOnly` are all enabled. Avoid `any`.
- **Styling:** Global CSS custom properties (`--text`, `--bg`, `--border`, `--accent`) are defined in `src/index.css` with dark mode via `prefers-color-scheme`. Experiment-local styles go in a sibling `styles.css`.
- **No CSS Modules** — plain CSS files scoped by class naming convention.
- **Functional components and hooks only** — no class components.

## Deployment

GitHub Actions (`.github/workflows/deploy.yml`) builds and deploys to GitHub Pages on every push to `main`. The Vite `base` is set to `/react-laboratory/`.

## AI 操作ルール

コード生成、リファクタリング、レビュー、テストはすべて [`docs/ai-rules.md`](docs/ai-rules.md) のルールに従ってください。

## ドキュメント化ルール

- 期待通りに動作しないなどの理由でライブラリ調査を行った場合は、同様の調査を後で繰り返して時間を浪費しないよう、調査内容を適切なドキュメントファイルに必ず記録してください。

## マージの承認ルール

オーナーの承認済みの方針です（2026-12-24）。

- オーナーが依頼した作業のPRは、必要な検証（WHITE DESCENT は全体検証）とCIに合格したら、確認なしでマージしてよい。
- 次の変更は、合格していてもマージの前にオーナーへ聞く。
  - 保護ファイル（`harness/white-descent/contract-lock.json` に載っているファイルと、このファイル自身）の変更
  - 保存済みの記録や設定の互換性に関わる変更
  - 見た目や遊び方の大きな変更
- 試験を減らす・緩める変更は、このルールの対象外。必ず聞く。
- マージの後は公開サイトで動作を確かめ、結果を報告する。

WHITE DESCENT で何を大事にするかは [`docs/PRODUCT.md`](docs/PRODUCT.md) を参照してください。
