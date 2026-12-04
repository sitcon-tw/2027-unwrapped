import { expect, test } from '@playwright/test'

test('home page loads', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/')

  await expect(page).toHaveTitle(/Unwrapped/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW')
  await expect(page.locator('main[data-route="index"]')).toBeAttached()
  await expect(page.locator('#root')).toHaveClass(/\bisolate\b/)
  expect(errors).toEqual([])
})
