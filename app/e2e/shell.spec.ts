import { expect, test } from '@playwright/test'
import curriculum from '../src/content/curriculum.json' with { type: 'json' }

test('landing page loads', async ({ page }) => {
  const response = await page.goto('/')
  expect(response?.ok()).toBe(true)
  await expect(page).toHaveTitle('Scale by Design')
  await expect(page.getByRole('link', { name: /Scale by Design/i })).toBeVisible()
})

test('course navigation lists all 117 lessons', async ({ page, isMobile }) => {
  await page.goto('/')
  if (isMobile) await page.getByRole('button', { name: 'Open course menu' }).click()

  const course = page.getByRole('navigation', { name: 'Course', exact: true })
  await expect(course).toBeVisible()
  const lessons = curriculum.flatMap((module) => module.lessons)
  expect(lessons).toHaveLength(117)
  for (const module of curriculum) {
    const toggle = course.getByRole('button', { name: module.title })
    await expect(toggle).toBeVisible()
    if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click()
    for (const lesson of module.lessons) {
      await expect(course.getByText(lesson.title, { exact: true })).toBeVisible()
    }
  }
})

test('theme toggle switches between light and dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const theme = page.getByRole('button', { name: /theme/i })
  const root = page.locator('html')
  await expect(root).not.toHaveAttribute('data-theme', 'dark')
  await theme.click()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await theme.click()
  await expect(root).not.toHaveAttribute('data-theme', 'dark')
})

test('Ctrl+K opens search', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog', { name: /search/i })
  await expect(search).toBeVisible()
  await expect(search.getByRole('combobox')).toBeFocused()
})
