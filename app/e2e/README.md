# End-to-end tests

From `app/`, run `pnpm exec playwright install chromium` once, then `pnpm test:e2e`. Playwright builds the app and starts Vite preview on port 4173. Both projects use Chromium, with viewports of 1366 × 768 and 390 × 844. The HTML report is in `app/playwright-report/`.

The landing smoke test runs on the scaffold. Change the relevant `test.fixme` to `test` when each UI feature and its selectors are ready. The lesson suite discovers `src/content/lessons/<slug>/lesson.ts` files, skipping folders that start with `_`. There are no generated lesson cases until the first lesson lands.

## Accessible selectors

- The landing page has a document title of `Scale by Design` and shows the brand name.
- The course sidebar or drawer is a navigation landmark named `Course`. On mobile it opens with a button named `Open course navigation`. Each module uses a button whose accessible name includes the module title and whose `aria-expanded` state reflects whether it is open. Each of the 117 lesson titles is visible within its expanded module, including unwritten lessons.
- A button with `theme` in its accessible name switches the theme. Dark mode sets `data-theme="dark"` on `<html>`.
- Ctrl+K opens a dialog with `search` in its accessible name and focuses its combobox.
- A lesson step is at `#/<slug>/<step>`. Its rail shows a level-2 heading with the exact `Step.title`. The previous step's title disappears from the accessibility tree. The forward button's name begins with `Next`, and the previous button's name ends with `Back`.
- ArrowRight and ArrowLeft change the step with focus on the lesson page. The suite checks page width on every step and runs axe on the final step, where the lesson extras are displayed.
