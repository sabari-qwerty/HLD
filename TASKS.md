# Task Board

Repo: https://github.com/sabari-qwerty/scale-by-design. Work happens on `dev`; PRs into `main` are left for the user to merge.

**Rules for every task:**
- One task = one branch `task/<id>` from `dev` = one PR into `dev`.
- Never change the shared contracts (`src/content/schema/*`, `src/styles/index.css` tokens, `curriculum.json`). If one truly needs to change, say so in the PR.
- Before opening a PR, run `pnpm build && pnpm test` in `app/`.

## Wave 1: platform (parallel; each task owns separate folders)

| ID | Task | Owns | Depends on |
|---|---|---|---|
| T1 | **Diagram engine**: React Flow canvas, isometric node set (all `NodeKind`s), edges, Framer Motion packets, node states, replay/pause API | `src/engine/diagram/**` | contracts |
| T2 | **App shell + layout**: hash router, header, sidebar (Radix Collapsible tree, progress), 3-column/drawer/mobile responsive layout, theme toggle | `src/App.tsx`, `src/components/layout/**` | contracts |
| T3 | **Lesson player**: step player store (zustand), metric tiles, stepper, right rail (badge, body, callouts, what-changed, Back/Next), keyboard shortcuts, You'll-learn checklist, mobile sticky nav | `src/engine/player/**`, `src/components/lesson/**` | contracts |
| T4 | **Learning extras + search + progress**: Why/When/How card, quiz, sources panel with citation tooltips, cmdk+fuse search (Ctrl K), progress store (localStorage), glossary | `src/components/{ui,search}/**`, `src/store/**` | contracts |
| T5 | **QA infra**: content linter (`scripts/lint-content.ts`: zod-validate + every fact id resolves + uncited-number check), Vitest setup, Playwright config + generic "step through every available lesson at 1366 and 390, axe, no h-scroll" spec, GitHub Actions CI | `scripts/**`, `e2e/**`, `.github/**`, `playwright.config.ts` | contracts |

**Integration (orchestrator):** wire T1–T4 together, fix the seams, check against the reference screenshots, and merge `dev`.

## Wave 2: pilot content, Modules 0–1 (lessons 1–13)
Each content task runs the full pipeline from BUILD_PLAN §4: research `facts.md` → `lesson.ts` → the linter must pass → an independent fact-check by a different model.

| ID | Lessons |
|---|---|
| C1 | 1 hld-framework, 2 the-three-goals, 3 estimation |
| C2 | 4 request-lifecycle, 5 dns-deep-dive, 6 latency-throughput |
| C3 | 7 secure-links, 8 encoding-schema-evolution, 9 api-styles |
| C4 | 10 api-contracts, 11 idempotency-keys-safe-retries, 12 real-time-updates, 13 authentication-authorization-basics |

The user reviews the pilot. After that, Waves 3–7 (modules 2–11) fan out on the same pattern, about 3–4 lessons per task.
