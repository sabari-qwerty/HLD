# Scale by Design: interactive HLD learning platform

Read these before doing anything:
- `BUILD_PLAN.md`: phases and pipeline
- `CURRICULUM.md`: the 117 lessons
- `SOURCES.md`: which pages to cite for each lesson
- `design/UI_SPEC.md`: UI must match designedtoscale.app (screenshots in `design/`)

## Rules
- App lives in `app/`. Stack: Vite + React 19 + TS + Tailwind v4 + Framer Motion. Use libraries, don't hand-roll:
  - @xyflow/react: diagram canvas
  - Radix: sidebar collapsibles, dialogs, tooltips
  - cmdk + fuse.js: search
  - zustand: state
  - react-router-dom (hash router)
  - react-hotkeys-hook: shortcuts
  - zod: schema
  - lucide-react: icons
- **Shared contracts (do not edit without the orchestrator):**
  - `app/src/content/schema/*.ts`
  - `app/src/styles/index.css` tokens
  - `app/src/content/curriculum.json`
- Lessons: `app/src/content/lessons/<slug>/{lesson.ts,facts.md}`. Every claim cites a fact id; every fact cites a source page from SOURCES.md. No uncited numbers unless the metric is `illustrative: true`.
- Book text for research: `review/` (local only; the PDFs and copyrighted extracts are gitignored).
- Commands (inside `app/`):
  - `pnpm dev`
  - `pnpm test`
  - `pnpm test:e2e`
  - `pnpm lint:content`
  - `pnpm build`
- One task = one branch `task/<id>-<slug>` = one PR into `main`. Never push to main.
