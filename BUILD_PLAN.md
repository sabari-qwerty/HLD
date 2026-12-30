# Build Plan: Interactive HLD Learning Platform

Companion docs: [CURRICULUM.md](CURRICULUM.md) (what to teach) · [SOURCES.md](SOURCES.md) (where each fact comes from).
Reference UX: https://designedtoscale.app: step-through lessons with animated diagrams, a sidebar with search, and progress saved in the browser.

---

## 1. Source library (status)

| Code | Book | Form | Status |
|---|---|---|---|
| DDIA | Designing Data-Intensive Applications (Kleppmann) | PDF text | ✅ |
| UDS | Understanding Distributed Systems 2e (Vitillo) | PDF text | ✅ |
| SDI1 | System Design Interview Vol 1 (Xu) | PDF text | ✅ |
| SDI2 | System Design Interview Vol 2 (Xu) | scanned → OCR `review/sdi2-ocr/` | ✅ (verify against the page image before citing) |
| FoSA | Fundamentals of Software Architecture (Richards & Ford) | PDF text | ✅ |
| SRE / SREW | Site Reliability Engineering + Workbook (Google) | free online → `review/sre/` | ✅ |
| BSRS | Building Secure & Reliable Systems (Google) | free online → `review/bsrs/` | ✅ |
| BM | Building Microservices 2e (Newman) | PDF text `review/books/BM.txt` | ✅ |
| APISEC | API Security in Action (Madden) | PDF text `review/books/APISEC.txt` | ✅ |
| — | Database Internals / Streaming Systems | **Bookey summaries only** | ⚠️ Not citable. Use for orientation only |
| — | roadmap.sh System Design poster | 1-page PDF | ✅ Coverage checklist (§5) |

**Remaining gaps:** only 3 lessons are still 🔴.
- 53 PACELC: UDS + Abadi 2012 paper
- 69 Lambda/Kappa: DDIA + Kreps 2014 article
- 77 Multi-tenancy: UDS ch26 + AWS SaaS Lens

All three have workable primary sources. The real *Streaming Systems* would improve lessons 66 and 69 but doesn't block anything.

---

## 2. Tech stack (default; confirm when the visuals arrive)

- **Vite + React + TypeScript.** A static site with no backend. It deploys anywhere (GitHub Pages, Vercel, or Netlify).
- **Hash routing:** `#/<lesson-slug>/<step>`, the same as the reference site.
- **The diagram engine is in-house SVG plus Framer Motion.** It handles nodes, edges, animated "packets", highlights, metric labels and failure states. There's no heavy diagram library, so every lesson looks the same.
- **Lessons are data, not code.** Each lesson is a typed `lesson.ts` file built from steps, a diagram script, a quiz and citations. Content and engine stay separate.
- **Progress** is kept in `localStorage` (wrapped in try/catch).
- **Tests:**
  - Vitest for the engine and schema.
  - Playwright for stepping through every lesson at desktop and mobile widths.
  - A content linter (§4).

## 3. Lesson content format

```
content/<module>/<lesson-slug>/
  facts.md      # every claim + citation (e.g. "DDIA p.349", "SRE 'Handling Overload' § Load Shedding")
  lesson.ts     # steps, diagram script, quiz. Every factual line references a fact id from facts.md
```
**Every lesson has the same arc:**
1. Scenario
2. The beginner's naive attempt
3. "Where it breaks", shown as an animated failure
4. **Why**
5. **When** (and when not)
6. **How** it fixes the problem
7. Trade-offs
8. Quick check (2–3 questions)
9. Sources panel

**Rule:** numbers in a diagram are either cited or labelled "illustrative".

## 4. The per-lesson pipeline (how each lesson is built and tested)

1. **Research.** Read the pages listed in SOURCES.md and write `facts.md`. Each claim gets a citation; SDI2 claims are checked against the page image.
2. **Script.** Write the steps for the beginner → break → fix arc.
3. **Diagram.** Script the animation for each step.
4. **Quiz.** Every answer must trace back to a fact id.
5. **Automated checks** (these run in CI):
   - The schema is valid, and every fact id exists in `facts.md`.
   - No uncited number appears unless it's labelled illustrative.
   - Playwright: every step renders and Next/Back/Replay work.
   - The quiz scores correctly.
   - No horizontal scroll at 375px width.
   - Basic accessibility checks (axe).
6. **Independent fact-check.** A reviewer agent on a different model reads *only* the cited sources plus the lesson, and flags any claim it can't find in them. Flags get fixed before merge.
7. **Done** means steps 5 and 6 are green and the lesson's PR is merged.

---

## 5. Coverage check against the roadmap.sh poster

Everything on the poster maps to a lesson. The items below were missing from the curriculum, so I've folded them into existing lessons instead of renumbering:

| Poster item | Goes into lesson |
|---|---|
| Availability in numbers (the nines, components in series vs parallel) | 2 (goals), with a recap in 80 |
| Push vs pull CDN | 22 |
| Refresh-ahead, client/DB/app caching layers | 19 |
| Background jobs (schedule-driven vs event-driven) | 58 + SRE "Distributed Periodic Scheduling" |
| Federation (functional DB split) and SQL tuning | 42, 24 |
| TCP vs UDP | 4 |
| Performance anti-patterns (busy DB, chatty I/O, retry storm, extraneous fetching, noisy neighbor) | An "Anti-pattern" callout in 24, 9, 83, 10, 77 |
| Cloud patterns: valet key (presigned URLs), claim check, competing consumers, priority queue, async request-reply, gatekeeper, federated identity, anti-corruption layer, ambassador, geodes/deployment stamps, health endpoint monitoring | Spread across 32, 58, 9, 87, 13, 76, 74, 41, 16 |

---

## 6. Phases & milestones

| Phase | Scope | Output | Exit criteria |
|---|---|---|---|
| **P0 Sources** | Extract, OCR and map all books | SOURCES.md, review/ | ✅ Done |
| **P1 Platform shell** | git repo + GitHub; Vite app; layout (header, sidebar with search, lesson pane); router; progress store; step player; diagram engine v1; quiz; Why/When/How cards; sources panel; CI with lint, tests and Playwright | A running app with a **demo lesson** | Engine tests pass; demo plays end to end on desktop and mobile |
| **P2 Pilot: M0–M1** | Lessons 1–13 | 13 lessons | Full pipeline proven; you review the look and feel and the teaching style |
| **P3 M2–M3** | Lessons 14–32 (scaling, caching, storage) | 19 lessons | Pipeline green |
| **P4 M4–M5** | Lessons 33–47 (replication, partitioning) | 15 lessons | Pipeline green |
| **P5 M6–M7** | Lessons 48–69 (transactions, CAP, messaging, streams) | 22 lessons | Pipeline green |
| **P6 M8–M10** | Lessons 70–92 (architecture, resiliency, security, ops) | 23 lessons | Pipeline green |
| **P7 Case studies** | Lessons 93–116: "sketch your own first", then the book's design. Tiers A → B → C | 24 cases | Each case links to the lessons it builds on |
| **P8 Finale + polish** | Lesson 117; landing page, search, "learning path" view, final full-site QA | Release | Every lesson passes; full Playwright suite green |

**Parallelism:** after P2, modules can be built in parallel. Each lesson is its own PR, and one agent works on one lesson in its own worktree. Fact-check reviewers always run on a different model from the author.

---

## 7. Open items

1. **Your visuals.** These are needed before P1's layout is finalized. The stack in §2 doesn't depend on them.
2. Optional: the real *Streaming Systems* PDF (improves 66 and 69).
3. Your review at the end of P2 to set the teaching style for the rest.
