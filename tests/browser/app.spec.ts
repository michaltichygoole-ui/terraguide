import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const map = (page: Page) => page.locator('.surface canvas')

async function ready(page: Page) {
  await expect(page.locator('.shell')).toHaveAttribute('data-ready', 'true')
  await expect(page.locator('.surface [role="status"]')).toHaveCount(0)
  await expect(page.getByTestId('export')).toBeEnabled()
}

// Sample the unobstructed map. Avoid comparing antialiased glyphs across OSes.
async function colors(page: Page) {
  return map(page).evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
    let water = 0,
      parks = 0,
      light = 0,
      samples = 0
    for (let y = 0; y < height; y += 7) {
      for (let x = Math.floor(width * 0.3); x < width; x += 7) {
        const i = 4 * (width * y + x)
        const r = pixels[i],
          g = pixels[i + 1],
          b = pixels[i + 2]
        if (b > r + 36 && g > r + 24) water++
        if (g > r + 13 && g > b + 17) parks++
        if (g > 175 && r > 165 && b > 155) light++
        samples++
      }
    }
    return { water: water / samples, parks: parks / samples, light: light / samples }
  })
}

test.beforeEach(async ({ context }) => {
  // The city and GPX fixtures all fall inside the shipped extracts.
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:|localhost:)/, (route) => route.abort())
})

test('Praha renders real water and parks, supports keyboard zoom and redraws layers and styles', async ({
  page,
}) => {
  await page.goto('./')
  await ready(page)
  await expect(page.getByTestId('destination')).toHaveValue(/^Praha/)
  await expect(page.getByRole('link', { name: /OpenStreetMap contributors/ })).toBeVisible()
  await expect.poll(async () => (await colors(page)).water).toBeGreaterThan(0.01)
  const classic = await colors(page)
  expect(classic.parks).toBeGreaterThan(0.01)
  expect(classic.light).toBeGreaterThan(0.3)

  const radius = page.getByRole('combobox', { name: 'Poloměr', exact: true })
  const initialRadius = Number(await radius.inputValue())
  await map(page).press('=')
  await expect.poll(async () => Number(await radius.inputValue())).toBeLessThan(initialRadius)
  await button(page, 'Zpět na destinaci').click()
  await expect(radius).toHaveValue(String(initialRadius))
  await ready(page)

  const pid = page.getByRole('link', { name: /PID GTFS/ })
  await expect(pid).toBeVisible()
  const transit = page.getByRole('switch', { name: 'Veřejná doprava' })
  await transit.click()
  await expect(transit).not.toBeChecked()
  await expect(pid).toHaveCount(0)
  await button(page, 'Všechny styly').click()
  await button(page, 'Tmavý').click()
  await expect(button(page, 'Tmavý')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await colors(page)).light).toBeLessThan(0.1)
})

test('local search, independent interface and map languages, attraction order and source', async ({
  page,
}) => {
  await page.goto('./')
  await ready(page)
  const destination = page.getByTestId('destination')
  await destination.fill('cesky krumlov')
  await destination.press('Enter')
  await expect(destination).toHaveValue(/^Český Krumlov/)
  await ready(page)
  await button(page, 'Čeština').click()
  await button(page, 'English').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await button(page, 'Advanced settings').click()
  const language = page.getByRole('combobox', { name: 'Map language' })
  await expect(language).toHaveValue('cs')
  await language.selectOption('en')
  await button(page, /^Places/).click()
  const rows = page.locator('.poirow')
  await expect(rows.first()).toContainText('Český Krumlov Castle')
  await rows
    .first()
    .getByRole('button', { name: /^Český Krumlov Castle/ })
    .click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('link', { name: /Wikidata/ })).toHaveAttribute(
    'href',
    'https://www.wikidata.org/wiki/Q2164919',
  )
  await dialog.getByRole('button', { name: 'Close' }).click()
  await rows.first().getByRole('button', { name: 'Move down' }).click()
  await expect(rows.nth(1)).toContainText('Český Krumlov Castle')
  await rows.nth(1).getByRole('button', { name: 'Remove place' }).click()
  await expect(page.getByText('Český Krumlov Castle', { exact: true })).toHaveCount(0)
  await button(page, 'Reset selection').click()
  await expect(rows.first()).toContainText('Český Krumlov Castle')
})

test('custom marker stays in local JSON and saved map but is omitted from a shared view', async ({
  page,
}) => {
  await page.goto('./')
  await ready(page)
  await button(page, 'Moderní').click()
  await button(page, 'Přidat bod').click()
  await map(page).click({ position: { x: 855, y: 430 } })
  const dialog = page.getByRole('dialog')
  const note = 'Polní zápis č. 12'
  await dialog.getByLabel('Název místa').fill('Schůzka')
  await dialog.getByLabel('Vlastní poznámka').fill(note)
  await dialog.getByRole('button', { name: 'Přidat bod' }).click()
  await button(page, 'Moje mapy').click()
  await button(page, 'Uložit aktuální mapu').click()
  await expect(dialog.getByRole('button', { name: /^Praha/ })).toBeVisible()
  const download = page.waitForEvent('download')
  await button(page, 'Stáhnout JSON').click()
  const file = await download
  const buffer = await readFile(await file.path())
  const project = JSON.parse(buffer.toString('utf8'))
  expect(project.custom).toHaveLength(1)
  expect(project.custom[0]).toMatchObject({ name: 'Schůzka', description: note, type: 'user' })
  expect(project.custom[0].lon).toBeCloseTo(14.414, 1)
  await button(page, 'Zavřít').click()
  await button(page, 'Sdílet').click()
  const url = await dialog.getByLabel('Odkaz').inputValue()
  expect(decodeURIComponent(url)).not.toMatch(/Schůzka|Polní|user[0-9a-f]{8}/)
  await button(page, 'Zavřít').click()
  await page.goto(url)
  await expect(button(page, 'Moderní')).toHaveAttribute('aria-pressed', 'true')
  await button(page, /^Místa/).click()
  await expect(page.getByText('Schůzka', { exact: true })).toHaveCount(0)
  await button(page, 'Moje mapy').click()
  await dialog.getByRole('button', { name: /^Praha/ }).click()
  await expect(page.getByText('Schůzka', { exact: true })).toBeVisible()
  await page.reload()
  await ready(page)
  await button(page, 'Moje mapy').click()
  const chooser = page.waitForEvent('filechooser')
  await button(page, 'Otevřít JSON').click()
  await (await chooser).setFiles({ name: file.suggestedFilename(), mimeType: 'application/json', buffer })
  await expect(dialog).toHaveCount(0)
  await button(page, /^Místa/).click()
  await button(page, /Schůzka/).click()
  await expect(dialog).toContainText(note)
  await expect(dialog).toContainText('Vlastní poznámka')
})

test('GPX import preserves disconnected track segments and rejects an unsafe replacement', async ({
  page,
}) => {
  await page.goto('./')
  await ready(page)
  async function importGPX(name: string, xml: string) {
    const chooser = page.waitForEvent('filechooser')
    await button(page, 'GPX').click()
    await (await chooser).setFiles({ name, mimeType: 'application/gpx+xml', buffer: Buffer.from(xml) })
  }
  await importGPX(
    'Mosty.gpx',
    `<gpx version="1.1"><trk>
    <trkseg><trkpt lat="50.086" lon="14.411"/><trkpt lat="50.087" lon="14.414"/></trkseg>
    <trkseg><trkpt lat="50.088" lon="14.416"/><trkpt lat="50.09" lon="14.419"/></trkseg>
    </trk></gpx>`,
  )
  await expect(page.getByTestId('destination')).toHaveValue('Mosty')
  await ready(page)
  await importGPX('unsafe.gpx', '<!DOCTYPE gpx><gpx/>')
  await expect(page.getByRole('status')).toContainText('Soubor nelze otevřít')
  await expect(page.getByTestId('destination')).toHaveValue('Mosty')
  await button(page, 'Moje mapy').click()
  const download = page.waitForEvent('download')
  await button(page, 'Stáhnout JSON').click()
  const project = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(project.tracks).toEqual([
    [
      [14.411, 50.086],
      [14.414, 50.087],
    ],
    [
      [14.416, 50.088],
      [14.419, 50.09],
    ],
  ])
})

test.describe('small touch display', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('map controls, bottom sheet and navigation fit without horizontal scrolling', async ({ page }) => {
    await page.goto('./')
    await ready(page)
    const bar = page.locator('.mobilebar')
    await expect(bar).toBeVisible()
    await expect(page.getByTestId('export')).toBeInViewport({ ratio: 0.99 })
    await button(page, 'Přiblížit').tap()
    await button(page, 'Nastavení').tap()
    const editor = page.getByRole('complementary')
    await expect(editor).toBeInViewport({ ratio: 0.99 })
    const radius = page.getByRole('combobox', { name: 'Poloměr', exact: true })
    expect(Number(await radius.inputValue())).toBeLessThan(1500)
    await radius.selectOption('500')
    await button(page, 'Skrýt panel').tap()
    await bar.getByRole('button', { name: /^Místa/ }).tap()
    await expect(page.locator('.poirow').first()).toBeVisible()
    await button(page, 'Skrýt panel').tap()
    await button(page, 'Menu').tap()
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Moje mapy' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
})

test('an explicitly downloaded, unvisited region opens offline and can be removed', async ({
  page,
  context,
}) => {
  await page.goto('./')
  await ready(page)
  await button(page, 'Moje mapy').click()
  const region = page.locator('.record').filter({ hasText: 'Český Krumlov' })
  await expect(region).toContainText(/[0-9]+(,[0-9]+)? MB/)
  await expect(region).toContainText('Služby a cesty')
  await region.getByRole('button', { name: 'Stáhnout' }).click()
  await expect(region.getByRole('button', { name: 'Odebrat' })).toBeEnabled()
  await context.setOffline(true)
  const offline = await context.newPage()
  const response = await offline.goto('./#cesky-krumlov')
  expect(response?.fromServiceWorker()).toBe(true)
  await ready(offline)
  await expect(offline.getByTestId('destination')).toHaveValue(/^Český Krumlov/)
  await expect.poll(async () => (await colors(offline)).water).toBeGreaterThan(0.01)
  await button(offline, /^Místa/).click()
  await expect(offline.locator('.poirow').first()).toContainText('Hrad a zámek Český Krumlov')
  await button(offline, 'Moje mapy').click()
  const pack = offline.locator('.record').filter({ hasText: 'Český Krumlov' })
  await pack.getByRole('button', { name: 'Odebrat' }).click()
  await expect(pack.getByRole('button', { name: 'Stáhnout' })).toBeEnabled()
})
