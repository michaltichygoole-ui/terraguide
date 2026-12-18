import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'

const hiking = (page: Page) => page.getByRole('switch', { name: 'Turistické trasy', exact: true })
const tiles = /^https:\/\/tile\.waymarkedtrails\.org\/hiking\/\d+\/\d+\/\d+\.png$/
const credit = 'Map data: © OpenStreetMap contributors | Trails: © Waymarked Trails (CC BY-SA 3.0)'

test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:|localhost:)/, (route) => route.abort())
})

// A stripe on transparent pixels makes both the order of the layers and removal observable.
async function stripe(page: Page) {
  return Buffer.from(
    await page.evaluate(() => {
      const el = document.createElement('canvas')
      el.width = el.height = 256
      const ctx = el.getContext('2d')!
      ctx.fillStyle = '#ff00ff'
      ctx.fillRect(0, 100, 256, 32)
      return el.toDataURL().split(',')[1]
    }),
    'base64',
  )
}
async function coverage(page: Page) {
  return page.locator('.surface canvas').evaluate((el: HTMLCanvasElement) => {
    const data = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data
    let matches = 0
    for (let i = 0; i < data.length; i += 40)
      if (data[i] === 255 && !data[i + 1] && data[i + 2] === 255) matches++
    return (matches * 40) / data.length
  })
}

test('global hiking switch composites tiles, keeps the map and remembers the choice', async ({ page }) => {
  const body = await stripe(page)
  let requests = 0,
    baseRequests = 0
  page.on('request', (r) => {
    if (r.url().endsWith('.pbf')) baseRequests++
  })
  await page.route(tiles, (route) => {
    requests++
    return route.fulfill({ contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body })
  })
  await page.goto('./#rome')
  await expect(page.locator('.shell')).toHaveAttribute('data-ready', 'true')
  const baseCount = baseRequests
  const canvas = await page.locator('.surface canvas').elementHandle()
  const credits = page.locator('.credits')
  await expect(hiking(page)).not.toBeChecked()
  expect(requests).toBe(0)
  await hiking(page).click()
  await expect(credits).toHaveAttribute('data-trails', 'ready')
  await expect(credits).toContainText(credit)
  await expect.poll(() => coverage(page)).toBeGreaterThan(0.02)
  expect(await coverage(page)).toBeLessThan(0.35)
  const loaded = requests
  expect(loaded).toBeGreaterThan(0)
  await hiking(page).click()
  await expect(credits).toHaveAttribute('data-trails', 'off')
  await expect(credits).not.toContainText('Waymarked Trails')
  await expect.poll(() => coverage(page)).toBe(0)
  await hiking(page).click()
  await expect(credits).toHaveAttribute('data-trails', 'ready')
  expect(requests).toBe(loaded)
  expect(baseRequests).toBe(baseCount)
  expect(await canvas!.evaluate((el) => el.isConnected)).toBe(true)
  await page.reload()
  await expect(hiking(page)).toBeChecked()
  await expect(credits).toHaveAttribute('data-trails', 'ready')
  await hiking(page).click()
  await page.reload()
  await expect(hiking(page)).not.toBeChecked()
})

test('sharp desktop view paints available trails while a slow tile is still pending', async ({ page }) => {
  await page.setViewportSize({ width: 1820, height: 965 })
  const body = await stripe(page)
  let resume!: () => void
  const pending = new Promise<void>((resolve) => {
    resume = resolve
  })
  let first = true
  await page.route(tiles, async (route) => {
    if (first) {
      first = false
      await pending
    }
    await route.fulfill({ contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body })
  })
  await page.goto('./#rome')
  await expect(page.locator('.shell')).toHaveAttribute('data-ready', 'true')
  await hiking(page).click()
  const credits = page.locator('.credits')
  try {
    await expect.poll(() => coverage(page)).toBeGreaterThan(0.02)
    await expect(credits).toHaveAttribute('data-trails', 'loading')
    await expect(page.locator('.trail-warning')).toBeHidden()
    const ratio = await page
      .locator('.surface canvas')
      .evaluate((el: HTMLCanvasElement) => el.width / el.clientWidth)
    expect(ratio).toBe(1)
  } finally {
    resume()
  }
  await expect(credits).toHaveAttribute('data-trails', 'ready')
})

test('phone offers local fallback, retry and an offline switch', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#krkonose')
  await expect(page.locator('.shell')).toHaveAttribute('data-ready', 'true')
  await expect(hiking(page)).toBeChecked()
  const warning = page.locator('.trail-warning')
  await expect(warning).toContainText('místní turistické trasy')
  const body = await stripe(page)
  await page.route(tiles, (route) =>
    route.fulfill({ contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body }),
  )
  await warning.getByRole('button', { name: 'Opakovat' }).click()
  await expect(page.locator('.credits')).toHaveAttribute('data-trails', 'ready')
  await expect(warning).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await context.setOffline(true)
  await expect(page.locator('.credits')).toHaveAttribute('data-trails', 'offline')
  await expect(warning).toContainText('místní turistické trasy')
  await hiking(page).click()
  await expect(warning).toBeHidden()
  await expect(hiking(page)).not.toBeChecked()
})

test('contours and local trails print in a vector atlas without online tiles', async ({ page }) => {
  test.setTimeout(90000)
  await page.goto('./#krkonose')
  await expect(page.locator('.shell')).toHaveAttribute('data-ready', 'true')
  const contours = page.getByRole('switch', { name: 'Vrstevnice' })
  if (!(await contours.isChecked())) await contours.click()
  await expect(page.locator('.credits')).toContainText('Copernicus')
  await page.getByTestId('export').first().click()
  await page.getByRole('combobox', { name: 'Formát souboru' }).selectOption('atlas')
  const download = page.waitForEvent('download', { timeout: 60000 })
  await page.getByTestId('download').click()
  const pdf = await PDFDocument.load(await readFile(await (await download).path()))
  expect(pdf.getPageCount()).toBeGreaterThanOrEqual(5)
  const objects = pdf.context
    .enumerateIndirectObjects()
    .flatMap(([, obj]) => (obj instanceof PDFRawStream ? [obj.dict.get(PDFName.of('Subtype'))] : []))
  expect(objects).toContain(PDFName.of('Form'))
  expect(objects).not.toContain(PDFName.of('Image'))
})
