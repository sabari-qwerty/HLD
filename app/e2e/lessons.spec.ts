import { existsSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { lessonsRoot, listLessonFolders } from '../scripts/lesson-folders.ts'
import type { Lesson } from '../src/content/schema/lesson'

for (const slug of await listLessonFolders(lessonsRoot)) {
  const file = new URL(`${encodeURIComponent(slug)}/lesson.ts`, lessonsRoot)
  if (!existsSync(file)) continue
  const { default: lesson } = await import(file.href) as { default: Lesson }

  test(`${slug}: step navigation, page width, and accessibility`, async ({ page }) => {
    function stepHeading(index: number) {
      return page.getByRole('heading', { level: 2, name: lesson.steps[index].title, exact: true })
    }

    async function expectStep(index: number) {
      await expect(page).toHaveURL((url) => url.hash === `#/${slug}/${index + 1}`)
      await expect(stepHeading(index)).toBeVisible()
    }

    async function expectNoHorizontalScroll() {
      await expect.poll(() => page.evaluate(() => (
        document.scrollingElement!.scrollWidth <= window.innerWidth
      )), { message: `${slug} should fit the viewport at ${new URL(page.url()).hash}` }).toBe(true)
    }

    await page.goto(`/#/${slug}/1`)
    await expectStep(0)
    await expectNoHorizontalScroll()

    await page.keyboard.press('ArrowRight')
    await expectStep(1)
    await page.keyboard.press('ArrowLeft')
    await expectStep(0)

    const next = page.getByRole('button', { name: /^Next\b/i })
    const back = page.getByRole('button', { name: 'Back', exact: true })
    await next.click()
    await expectStep(1)
    await back.click()
    await expectStep(0)

    for (let index = 1; index < lesson.steps.length; index++) {
      await test.step(`Next to step ${index + 1}`, async () => {
        await next.click()
        await expectStep(index)
        await expect(stepHeading(index - 1)).toBeHidden()
        await expectNoHorizontalScroll()
      })
    }

    const { violations } = await new AxeBuilder({ page }).analyze()
    const blocking = violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }))
    expect(blocking).toEqual([])
  })
}
