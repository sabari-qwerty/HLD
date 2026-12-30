# UI Spec: match designedtoscale.app

Reference screenshots (in this folder):
- `ref-desktop-step1.png` and `ref-desktop-step3.png`: desktop, light theme
- `ref-dark.png`: desktop, dark theme
- `ref-mobile.png` and `ref-mobile-top.png`: phone, 390px wide

Live reference: https://designedtoscale.app/#/request-lifecycle/1. Use the Playwright MCP to open it and compare side by side.

**We copy the layout, interaction model and visual style. We do not copy their logo, name, text or artwork.** Our brand name is **"Scale by Design"**, a placeholder for now. Every diagram is drawn by our own engine.

## Global look
- Warm paper palette, with every color coming from the tokens in `app/src/styles/index.css`.
- **The whole UI uses a monospace font** (JetBrains Mono).
- Pills, buttons and chips have a thick 1.5–2px dark outline and a hard offset shadow (`--shadow-hard`).
- Cards have a soft border and a 14px radius.
- There's a dark theme, toggled by `data-theme="dark"` on `<html>`, and it is persisted.

## Desktop layout (3 columns, ≥1280px)
```
┌ Header: logo+name │ [Search lessons & concepts… Ctrl K] [Books n] │ [glossary] [lang] [theme] [Sign in] ┐
├ Sidebar 230px ──────┬ Main (flex) ─────────────────────────────┬ Right rail 300px ───┤
│ "Course  N lessons" │ breadcrumb "01. Core Concepts / Lesson 1 of 3" │ STEP 2/10  [TECHNIQUE] │
│ ▸ 01. Module  0/3   │ H1 title          [9 min][Beginner][10 steps]  │ H2 step title       │
│   ├ lesson (active  │ summary line                                   │ body paragraphs     │
│   │  = green card)  │ ┌ Diagram card ────────────────────────────┐   │ [Good to know box]  │
│   └ lesson          │ │ metric tiles row         [Replay][Pause] │   │ WHAT CHANGED        │
│ ▸ 02. Module  0/5   │ │ isometric canvas with grid               │   │  + item             │
│ …                   │ │ legend: ● request ● response ○ handshake │   │ [← Back][Next: X →] │
│ PROGRESS  0/117  >  │ └──────────────────────────────────────────┘   │ ← → step · R · Space│
│                     │ ┌ IN THIS LESSON ─────────── Step 2 of 10 ┐   │ YOU'LL LEARN ☐☐☐    │
│                     │ │ ①─②─③─…─⑩ labelled stepper              │   │                     │
└─────────────────────┴────────────────────────────────────────────────┴─────────────────────┘
```
- **Sidebar:** collapsible modules (Radix Collapsible) with a colored folder icon per module, the module number, a title and a `done/total` count. Lessons show as a tree with connector lines. The active lesson is drawn as a green card with an outline. Lessons that aren't written yet show greyed out with "Coming soon". A sticky **PROGRESS** row sits at the bottom.
- **Our addition:** the free/paid "Unlock" card is replaced by a "Learning path" card.
- **Stepper:** circles joined by a line. Completed steps are filled green, the current step is filled green and larger, and later steps are outlined. Each label sits under its circle. Clicking a step jumps to it.
- **Right rail:** a step-kind badge (PROBLEM / NAIVE / BREAKS / TECHNIQUE / TRADE-OFF / CASE / RECAP, each with its own color). The "Next" button is green with the next step's title. The "You'll learn" checkboxes tick off as their steps are reached.

## Tablet layout (768–1279px)
The sidebar becomes a drawer opened from a hamburger button, and the layout has 2 columns.

## Mobile layout (<768px, see ref-mobile-top.png)
- The header holds hamburger, logo and the icon buttons.
- The lesson header sits above the diagram card. Metric tiles scroll sideways, and Replay, Pause and Fullscreen are icon buttons under the canvas.
- The stepper shows only numbers, with the current step's label underneath.
- **Back and Next sit in a sticky bar** below the stepper, and the step content scrolls underneath.
- There is no horizontal page scroll. The side gutter is 16px.

## Lesson extras (not on the reference site; we add them)
After the last step, show the sections below inside the main column, styled as cards:
1. A **Why / When / How** card: three columns, stacked on mobile, plus a "When NOT to" list and a Trade-offs list.
2. A **Quick check** quiz: one question at a time, instant feedback, and an explanation with a citation.
3. **Sources**: a numbered list of citations (f1, f2…) that open a tooltip next to the claim.

## Diagram look
- The canvas has a light isometric grid background in `--color-canvas` and `--color-grid`.
- Nodes are **isometric blocks**: an SVG rhombus top with two side faces and a soft shadow. An icon sits on top (lucide icons, drawn in an isometric style). The label is a pill below, and an optional badge pill sits above.
- Node states:
  - `active`: green glow ring
  - `new`: scales in, with a green "+" badge
  - `failed`: red tint plus an ✕ badge and a shake
  - `slow`: amber pulse
  - `dimmed`: 40% opacity
- Edges are dark arrows. Active edges are thicker, broken edges are red and dashed, and edge labels sit in pills.
- Packets are small dots in the colors below, moving along the edge path with Framer Motion. Dropped packets fade out with a small ✕.
  - request: orange
  - response: green
  - handshake: white ring
- **Replay** restarts the packet animations, and **Pause** freezes them.

## Interaction
| Key | Action |
|---|---|
| ← / → | Previous / next step |
| R | Replay |
| Space | Pause |
| Ctrl/⌘+K | Search |

- The URL is `#/<slug>/<step>`.
- Progress is saved in localStorage: visited steps, completed lessons, quiz scores.
- Search (cmdk + fuse.js) covers lesson titles, step titles and glossary terms.
