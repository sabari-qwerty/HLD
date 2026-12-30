# Shared brief for every subagent

You are one of several agents building **Scale by Design**, an interactive HLD (system design) learning platform. It copies the UX of https://designedtoscale.app, uses its own content, and every lesson is sourced from books.

## Read first
- `CLAUDE.md`
- `TASKS.md` (find your task ID)
- `design/UI_SPEC.md` and the `design/ref-*.png` screenshots
- `app/src/content/schema/lesson.ts` and `diagram.ts` (the contracts)
- `app/src/styles/index.css` (tokens)

## Setup
- You are in your own git worktree. Run `cd app && pnpm install`.
- Branch: `git checkout -b task/<ID>` from the current HEAD, which is `dev`.

## Library policy: don't build from scratch
- Installed: React 19, TS, Tailwind v4, framer-motion, @xyflow/react, Radix (collapsible/dialog/tooltip/tabs/progress), cmdk, fuse.js, zustand, react-router-dom 7, react-hotkeys-hook, zod, lucide-react, clsx, tailwind-merge, class-variance-authority, vitest, @testing-library/react, @playwright/test, @axe-core/playwright.
- You may `pnpm add` another well-known library if it clearly saves work. Say why in the PR.
- Style only with the Tailwind token classes (`bg-panel`, `text-ink`, `border-line`, `bg-accent`…). No raw hex values in components.

## Boundaries
- Edit only the folders your task owns (TASKS.md "Owns" column). Others are building the rest at the same time.
- If you need something from another task's area, code against the contract or a small local stub, and note it in the PR.
- Do NOT edit the shared contracts (`src/content/schema/*`, the tokens in `index.css`, `curriculum.json`). If one truly needs to change, explain the change in the PR description.

## Done means
1. `pnpm build` and `pnpm test` pass inside `app/`.
2. Commit, `git push -u origin task/<ID>`, then `gh pr create --base dev --title "<ID> …" --body "Closes #<issue>…"`.
3. Your final message ends with: `PR <url>, head <sha>, checks <state>`.
   Also include: what you built, the libraries you used, any stubs or contract concerns, and screenshots if you have them.
- Never push to `main`. Never merge.

## Local-only resources (not in git; use these absolute paths)
- Book text: `/home/gozen/Desktop/interitve way to learn book/review/` (see SOURCES.md for the layout)
- Original PDFs: `/home/gozen/Desktop/interitve way to learn book/*.pdf` and `~/Downloads/`
