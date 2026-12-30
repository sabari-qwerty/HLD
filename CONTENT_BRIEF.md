# Content task brief (C-tasks)

Read `AGENT_BRIEF.md` first. Then read this file.

You write lessons as data. The UI is being built at the same time; you only write files under `app/src/content/lessons/<slug>/`.

## Per lesson
1. **Research.** Open the pages listed for the lesson in `SOURCES.md`, reading the book text under `/home/gozen/Desktop/interitve way to learn book/review/` or the PDFs. Write `facts.md`:
   ```
   # <Lesson title>: facts
   - f1: <one precise claim> — DDIA p.349
   - f2: ... — SRE "Handling Overload" § Load Shedding
   ```
   - One claim per line, with exact page or section numbers.
   - Use **PDF page numbers**.
   - Use only sources from SOURCES.md. Wikipedia or an RFC is allowed only where SOURCES.md says so; cite it as `Wikipedia: <Article>` / `RFC 1035`.
   - Never cite from memory.
2. **Write.** Create `lesson.ts`, which default-exports an object typed `Lesson` from `@/content/schema/lesson`. Follow the arc:
   - `problem` → `naive` (how a beginner would approach it) → `break` (why that fails, shown visually) → `technique` steps (how it's fixed) → `tradeoff` → `case` (optional) → `recap`.
   - Aim for 8–12 steps. Each step's `scene` is the **full** diagram state, not a diff.
   - Use the node kinds and edge styles from `@/content/schema/diagram`.
   - Grid coordinates run x 0..12 and y 0..8. Keep at least 2 units between nodes.
   - Use packets to show motion: request, response, handshake, dropped (`dropAt`).
   - `wwh` must answer **Why / When (and when not) / How**, plus trade-offs.
   - Write 3 quiz questions. Each answer must be checkable against a fact.
   - Every numeric metric is either `illustrative: true` or cites a fact.
   - `learn` holds 4–5 items. `short` labels must be ≤ 22 characters and unique.
3. **Voice.** Write for a beginner: plain words, short sentences, one idea per step, and concrete numbers. Teach the reasoning, not just the facts.
4. **Self-check.** Run `pnpm build` and `pnpm lint:content` inside `app/`. If T5's linter isn't on your branch yet, at least run `Lesson.parse(lesson)` in a quick Vitest test that you commit as `app/src/content/lessons/<slug>/lesson.test.ts`.
5. **Do not copy book text verbatim.** Paraphrase it. Short quoted terms are fine.

## Do not
- Do not edit anything outside your lesson folders.
- Do not invent facts or numbers. If a source doesn't cover something, say so in the PR and leave it out.
