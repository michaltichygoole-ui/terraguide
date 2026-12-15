import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'

async function save(page: Page) {
  const button = page.getByTestId('download')
  await expect(button).toBeEnabled()
  const finished = page.waitForEvent('download')
  await button.click()
  const download = await finished
  return readFile(await download.path())
}

test.beforeEach(async ({ page }) => {
  await page.context().route(/^https?:\/\/(?!127\.0\.0\.1:|localhost:)/, (r) => r.abort())
  await page.goto('./')
  await expect(page.locator('.shell')).toHaveAttribute('data-ready', 'true')
})

test('map preview, real 300 DPI file, and numbered place export with attribution', async ({ page }) => {
  await page.getByRole('button', { name: 'Náhled', exact: true }).click()
  await expect(page.locator('dialog canvas')).toBeVisible()
  const map = await PDFDocument.load(await save(page))
  expect(map.getPageCount()).toBe(1)
  expect(map.getPage(0).getWidth()).toBeCloseTo(595, 0)
  expect(map.getTitle()).toBe('Praha')
  const kind = page.getByRole('combobox', { name: 'Formát souboru' })
  await kind.selectOption('png')
  const blob = await save(page)
  expect(blob.toString('ascii', 1, 4)).toBe('PNG')
  expect([blob.readUInt32BE(16), blob.readUInt32BE(20)]).toEqual([2480, 3508])
  await kind.selectOption('geojson')
  const data = JSON.parse((await save(page)).toString())
  expect(data.features.length).toBe(10)
  expect(data.features[0].properties).toMatchObject({ name: 'Pražský hrad', number: 1 })
  expect(JSON.stringify(data)).toContain('OpenStreetMap contributors')
})
test('creates a multi-page guide and can recover from an excessive raster size', async ({ page }) => {
  await page.locator('nav').getByRole('button', { name: 'Průvodce' }).click()
  await expect(page.locator('dialog canvas')).toBeVisible()
  const paper = page.getByRole('combobox', { name: 'Papír' })
  await paper.selectOption('A0')
  await page.getByTestId('download').click()
  await expect(page.getByRole('alert')).toContainText('DPI')
  await paper.selectOption('A4')
  await page.getByRole('combobox', { name: 'DPI' }).selectOption('150')
  const guide = await PDFDocument.load(await save(page))
  expect(guide.getPageCount()).toBeGreaterThanOrEqual(3)
  expect(guide.getTitle()).toBe('Praha')
})
