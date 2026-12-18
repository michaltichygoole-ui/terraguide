import { ItemControls, type Patch } from './Preferences'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  Save,
  Trash2,
  ExternalLink,
  CloudDownload,
  FileJson,
  MapPin,
  Move,
  Navigation,
} from 'lucide'
import type { Lang, Config, Item, Region, Scene } from './data'
import { type Sheet, type Format } from './exporter'
import { Icon, Toggle, Select, Modal, Button, saveFile, uiText } from './ui'
import { saveMap, savedMaps, deleteMap, shareLink } from './storage'
import { offlineRegions, downloadRegion, removeRegion, packageDetails, checkRegionUpdates } from './offline'
import { local } from './destinations'
import { bundledPlaces } from './search'
import { pictures } from './draw'
import { contourCredit } from './contours'
type Base = { c: Config; lang: Lang; close: () => void }
const fileName = (c: Config) =>
  'TerraGuide-' + (c.title || local(c.place, c.lang)).replace(/[^\p{L}\p{N}_.-]+/gu, '-').slice(0, 66)
export function PrintDialog({
  c,
  lang,
  close,
  scene,
  initial,
  preview,
}: { scene: Scene; initial: Format; preview: boolean } & Base) {
  // The trip's original frame keeps route numbers stable after zooming or panning.
  const t = uiText(lang)
  const [sheet, setSheet] = useState<Sheet>({
    format: initial,
    paper: 'A4',
    dpi: 300,
    margin: 10,
    legend: true,
    landscape: false,
    qr: true,
  })
  const edit = (ch: Partial<Sheet>) => setSheet((s) => ({ ...s, ...ch }))
  const [error, warn] = useState(''),
    [progress, advance] = useState(''),
    [drawing, start] = useState(true)
  const controller = useRef<AbortController | null>(null),
    previewRef = useRef<HTMLDivElement>(null)
  const formats: Record<Format, string> = {
    pdf: t('Mapa v PDF', 'PDF map'),
    guide: t('Průvodce v PDF', 'PDF guide'),
    vector: t('Vektorová mapa v PDF', 'Vector PDF map'),
    atlas: t('Vektorový atlas 2 × 2 v PDF', 'Vector PDF atlas 2 × 2'),
    png: 'PNG',
    jpeg: 'JPEG',
    geojson: 'GeoJSON',
    gpx: 'GPX',
    kml: 'KML',
  }
  const geo = ['geojson', 'gpx', 'kml'].includes(sheet.format)
  const vector = sheet.format === 'vector' || sheet.format === 'atlas'
  const proof = !geo && !vector
  const msg = (err: unknown) =>
    err instanceof Error ? err.message : t('Export se nezdařil.', 'Export failed.')
  useEffect(() => {
    if (!proof) {
      warn('')
      return
    }
    const ctl = new AbortController()
    start(true)
    warn('')
    const timer = setTimeout(async () => {
      try {
        const { makeDocument } = await import('./exporter')
        const doc = await makeDocument(c, scene, sheet, ctl.signal)
        const page = await doc.preview()
        if (!ctl.signal.aborted) previewRef.current?.replaceChildren(page)
      } catch (e) {
        if (!ctl.signal.aborted) warn(msg(e))
      } finally {
        if (!ctl.signal.aborted) start(false)
      }
    }, 110)
    return () => {
      clearTimeout(timer)
      ctl.abort()
    }
  }, [sheet, c, scene])
  function dismiss() {
    controller.current?.abort()
    close()
  }
  async function download() {
    const job = (controller.current = new AbortController())
    warn('')
    advance(t('Připravuji…', 'Preparing…'))
    try {
      const { makeDocument } = await import('./exporter')
      const doc = await makeDocument(c, scene, sheet, job.signal, (n, m) => advance(n + ' / ' + m))
      const file = await doc.output()
      if (!job.signal.aborted)
        saveFile(
          file,
          fileName(c) +
            (vector || sheet.format === 'guide' ? '-' + sheet.format + '.pdf' : '.' + sheet.format),
        )
    } catch (e) {
      if (!job.signal.aborted) warn(msg(e))
    } finally {
      advance('')
    }
  }
  const custom = Array.isArray(sheet.paper) ? sheet.paper : null
  return (
    <Modal
      title={preview ? t('Náhled tisku', 'Print preview') : t('Export mapy', 'Export map')}
      wide={proof}
      close={dismiss}
      lang={lang}
    >
      <div class={proof ? 'printgrid' : 'modbody'}>
        {proof && (
          <div class="proof">
            <div class="sheet" ref={previewRef} />
            {drawing && <i class="spin" />}
          </div>
        )}
        <div class="printconfig">
          {c.itinerary && (
            <small>
              {t(
                'Tisk používá oblast z okamžiku výpočtu itineráře.',
                'Printing uses the area from when the itinerary was calculated.',
              )}
            </small>
          )}
          <fieldset disabled={!!progress}>
            <label>
              {t('Formát souboru', 'File format')}
              <Select
                value={sheet.format}
                onChange={(v) => edit({ format: v as Format })}
                label={t('Formát souboru', 'File format')}
              >
                {Object.entries(formats).map(([v, n]) => (
                  <option value={v}>{n}</option>
                ))}
              </Select>
            </label>
            {!geo ? (
              <>
                {vector && (
                  <small>
                    {sheet.format === 'atlas'
                      ? t(
                          'Přehled a čtyři překrývající se listy ve shodném měřítku. ',
                          'An overview and four overlapping sheets at the same scale. ',
                        )
                      : ''}
                    {t(
                      'Vektorový podklad, číslovaná místa, rejstřík a trasy. Bez ilustrací, QR kódu a značek služeb.',
                      'Vector map, numbered sights, index and paths. Excludes artwork, QR code and service symbols.',
                    )}
                  </small>
                )}
                {c.layers.includes('hiking') && (
                  <small>
                    {t(
                      'Waymarked Trails je určen pro online mapu. Do souboru se kreslí jen místní značené trasy, pokud jsou dostupné.',
                      'Waymarked Trails is an online layer. Only available local marked trails are printed.',
                    )}
                  </small>
                )}
                <div class={vector ? '' : 'twofields'}>
                  <label>
                    {t('Papír', 'Paper')}
                    <Select
                      label={t('Papír', 'Paper')}
                      value={custom ? 'custom' : String(sheet.paper)}
                      onChange={(v) => edit({ paper: v === 'custom' ? [210, 297] : (v as Sheet['paper']) })}
                    >
                      {['A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'Letter', 'Legal'].map((n) => (
                        <option>{n}</option>
                      ))}
                      <option value="custom">{t('Vlastní', 'Custom')}</option>
                    </Select>
                  </label>
                  {!vector && (
                    <label>
                      {t('Rozlišení', 'Resolution')}
                      <Select label="DPI" value={sheet.dpi} onChange={(v) => edit({ dpi: +v })}>
                        {[150, 200, 300, 600].map((n) => (
                          <option value={n}>{n} DPI</option>
                        ))}
                      </Select>
                    </label>
                  )}
                </div>
                {custom && (
                  <div class="twofields">
                    {custom.map((n, i) => (
                      <label>
                        {i ? t('Výška (mm)', 'Height (mm)') : t('Šířka (mm)', 'Width (mm)')}
                        <input
                          type="number"
                          min={148}
                          max={1200}
                          value={n}
                          onChange={(e) =>
                            edit({
                              paper: i
                                ? [custom[0], +e.currentTarget.value]
                                : [+e.currentTarget.value, custom[1]],
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                )}
                <label>
                  {t('Orientace', 'Orientation')}
                  <Select
                    label={t('Orientace', 'Orientation')}
                    value={sheet.landscape ? 'h' : 'v'}
                    onChange={(v) => edit({ landscape: v === 'h' })}
                  >
                    <option value="v">{t('Na výšku', 'Portrait')}</option>
                    <option value="h">{t('Na šířku', 'Landscape')}</option>
                  </Select>
                </label>
                <label>
                  {t('Okraje', 'Margins')} · {sheet.margin} mm
                  <input
                    type="range"
                    min="4"
                    max="25"
                    value={sheet.margin}
                    onInput={(e) => edit({ margin: +e.currentTarget.value })}
                  />
                </label>
                {!vector && (
                  <div>
                    <Toggle
                      label={t('Legenda', 'Legend')}
                      active={sheet.legend}
                      action={() => edit({ legend: !sheet.legend })}
                    />
                    {['guide', 'pdf'].includes(sheet.format) && (
                      <Toggle
                        label={t('Detailní výřez', 'Detail map')}
                        active={sheet.detail ?? sheet.format === 'guide'}
                        action={() => edit({ detail: !(sheet.detail ?? sheet.format === 'guide') })}
                      />
                    )}
                    <Toggle
                      label={t('QR kód mapy', 'Map QR code')}
                      active={sheet.qr}
                      action={() => edit({ qr: !sheet.qr })}
                    />
                  </div>
                )}
                {sheet.format === 'guide' && (
                  <small>
                    {t(
                      'Náhled ukazuje první stránku. Další stránky obsahují informace o vybraných místech.',
                      'This is the first page. The PDF includes details of selected places.',
                    )}
                  </small>
                )}
              </>
            ) : (
              <p>
                {t(
                  'Soubor obsahuje vybrané body a importované úseky GPX v souřadnicích WGS 84.',
                  'The file contains selected points and imported GPX segments in WGS 84.',
                )}
              </p>
            )}
          </fieldset>
          {error && (
            <div class="error" role="alert">
              {error}
            </div>
          )}
          {progress ? (
            <button class="secondary" onClick={() => controller.current?.abort()}>
              {progress} · {t('Zrušit', 'Cancel')}
            </button>
          ) : (
            <button class="primary" data-testid="download" disabled={proof && drawing} onClick={download}>
              <Icon i={Download} />
              {t('Stáhnout', 'Download')}{' '}
              {vector || sheet.format === 'guide' ? 'PDF' : sheet.format.toUpperCase()}
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
export function Library({
  c,
  regions,
  lang,
  close,
  restore,
  openFile,
}: Base & { regions: Region[]; restore: (c: Config) => void; openFile: () => void }) {
  const t = uiText(lang),
    [saved, set] = useState<Awaited<ReturnType<typeof savedMaps>>>([]),
    [available, offline] = useState<string[]>([]),
    [packages, setPackages] = useState<Awaited<ReturnType<typeof packageDetails>>>({}),
    [free, setFree] = useState<number>(),
    [report, setReport] = useState(''),
    [checking, setChecking] = useState(false),
    [progress, tick] = useState(''),
    [error, warn] = useState('')
  const abort = useRef<AbortController | null>(null)
  const mb = (n: number) => (n / 1e6).toLocaleString(lang, { maximumFractionDigits: 2 }) + ' MB'
  function refresh() {
    navigator.storage
      ?.estimate?.()
      .then(({ quota, usage }) => {
        if (quota !== undefined && usage !== undefined) setFree(Math.max(0, quota - usage))
      })
      .catch(() => {})
    savedMaps()
      .then(set)
      .catch(() => warn(t('Ukládání v tomto prohlížeči není dostupné.', 'Local storage is unavailable.')))
    offlineRegions()
      .then(offline)
      .catch(() => {})
  }
  useEffect(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator)
      packageDetails()
        .then(setPackages)
        .catch(() => {})
    refresh()
    return () => abort.current?.abort()
  }, [])
  async function checkPacks() {
    setChecking(true)
    setReport('')
    try {
      const changed = await checkRegionUpdates()
      const complete = await offlineRegions()
      offline(complete)
      setReport(
        t('Úplné balíčky v zařízení', 'Complete packages on device') +
          ' · ' +
          complete.length +
          '. ' +
          (changed
            ? t(
                'Aktualizace se připravuje. Po stažení zavřete všechny karty TerraGuide a znovu otevřete aplikaci.',
                'Update pending. Once downloaded, close all TerraGuide tabs and reopen the app.',
              )
            : t('Aplikace je aktuální.', 'The app is up to date.')),
      )
    } catch {
      setReport(
        t(
          'Aktualizace se nepodařilo ověřit. Zkontrolujte připojení.',
          'Could not check for updates. Check your connection.',
        ),
      )
    } finally {
      setChecking(false)
    }
  }
  async function update(r: Region) {
    setReport('')
    warn('')
    tick(r.name + '…')
    const ctl = (abort.current = new AbortController())
    try {
      if (available.includes(r.id)) await removeRegion(r)
      else await downloadRegion(r, (n, m) => tick(r.name + ' · ' + n + '/' + m), ctl.signal)
      refresh()
    } catch {
      if (!ctl.signal.aborted)
        warn(t('Zkontrolujte připojení nebo místo v úložišti.', 'Check your connection or free storage.'))
    } finally {
      tick('')
    }
  }
  return (
    <Modal title={t('Moje mapy', 'My maps')} close={close} lang={lang}>
      <div class="modbody library">
        <button
          class="primary"
          onClick={() =>
            saveMap(c)
              .then(refresh)
              .catch(() => warn(t('Uložení se nezdařilo.', 'Cannot save.')))
          }
        >
          <Icon i={Save} />
          {t('Uložit aktuální mapu', 'Save current map')}
        </button>
        <div class="split">
          <button class="secondary" onClick={openFile}>
            <Icon i={FolderOpen} />
            {t('Otevřít JSON', 'Open JSON')}
          </button>
          <button
            class="secondary"
            onClick={() =>
              saveFile(
                new Blob([JSON.stringify({ ...c, itinerary: undefined, activeDay: undefined })], {
                  type: 'application/json',
                }),
                fileName(c) + '.json',
              )
            }
          >
            <Icon i={FileJson} />
            {t('Stáhnout JSON', 'Save JSON')}
          </button>
        </div>
        {error && <p class="error">{error}</p>}
        <h3>{t('Uloženo v tomto zařízení', 'Saved on this device')}</h3>
        {!saved.length && <p>{t('Zatím tu nemáte uloženou žádnou mapu.', 'You have no saved maps yet.')}</p>}
        {saved.map((r) => (
          <div class="record">
            <button onClick={() => restore(r.config)}>
              <Icon i={MapPin} />
              <span>
                {r.config.title || local(r.config.place, r.config.lang)}
                <small>{new Date(r.date).toLocaleString(lang)}</small>
              </span>
            </button>
            <Button
              label={t('Odstranit', 'Delete')}
              i={Trash2}
              action={() => {
                if (confirm(t('Odstranit tuto mapu?', 'Delete this map?'))) deleteMap(r.id).then(refresh)
              }}
            />
          </div>
        ))}
        {import.meta.env.PROD && 'serviceWorker' in navigator && (
          <>
            <h3>{t('Oblasti pro použití offline', 'Areas for offline use')}</h3>
            <p>
              {t(
                'Balíček obsahuje výřez mapy, zajímavosti, služby a pěší síť. Pokrytí je částečné. Nastavení výletu uložte zvlášť.',
                'Each area includes a map, sights, services and a walking network. Coverage is partial. Save trip settings separately.',
              )}
            </p>
            {free !== undefined && (
              <small>
                {t('Odhad volného místa pro web', 'Estimated free site storage')} · {mb(free)}
              </small>
            )}
            <button class="secondary" onClick={checkPacks} disabled={checking || !!progress}>
              {checking
                ? t('Ověřuji…', 'Checking…')
                : t('Ověřit balíčky a aktualizace', 'Check packages and updates')}
            </button>
            {report && <p role="status">{report}</p>}
            {progress && (
              <button class="secondary" onClick={() => abort.current?.abort()}>
                {progress} · {t('Zrušit', 'Cancel')}
              </button>
            )}
            {regions.map((r) => {
              const info = packages[r.id]
              return (
                <div class="record">
                  <span>
                    {local(bundledPlaces().find((p) => p.id === r.id)!, lang)}
                    {info && (
                      <small>
                        {mb(info.bytes)} · {t('Mapa', 'Map')} {r.source_updated_at}
                        <br />
                        {t('Služby a cesty', 'Services and paths')} {info.date}
                        {info.layers.includes('transport') && ' · PID'}
                        {info.layers.includes('hiking') && t(' · turistika', ' · hiking')}
                      </small>
                    )}
                  </span>
                  <button disabled={!!progress || checking} onClick={() => update(r)}>
                    {available.includes(r.id) ? (
                      <>
                        <Icon i={Trash2} s={15} />
                        {t('Odebrat', 'Remove')}
                      </>
                    ) : (
                      <>
                        <Icon i={CloudDownload} />
                        {t('Stáhnout', 'Download')}
                      </>
                    )}
                  </button>
                </div>
              )
            })}
          </>
        )}
      </div>
    </Modal>
  )
}
export function Share({ c, lang, close }: Base) {
  const t = uiText(lang),
    url = shareLink(c),
    [copied, mark] = useState(false),
    field = useRef<HTMLInputElement>(null)
  return (
    <Modal lang={lang} title={t('Sdílet mapu', 'Share map')} close={close}>
      <div class="modbody">
        <p>
          {t(
            'Odkaz zahrnuje název destinace, souřadnice výřezu, styl a vrstvy. Osobní poznámky, GPX a ruční úpravy míst zůstávají v zařízení.',
            'The link includes the destination, coordinates, style and layers. Private notes, GPX and manual edits stay on this device.',
          )}
        </p>
        <input
          ref={field}
          readOnly
          aria-label={t('Odkaz', 'Link')}
          value={url}
          onFocus={(e) => e.currentTarget.select()}
        />
        <button
          class="primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
              mark(true)
            } catch {
              field.current?.select()
            }
          }}
        >
          <Icon i={copied ? Check : Copy} />
          {copied ? t('Zkopírováno', 'Copied') : t('Kopírovat odkaz', 'Copy link')}
        </button>
      </div>
    </Modal>
  )
}
export function Details({
  c,
  patch,
  nearby,
  item,
  lang,
  close,
  move,
  remove,
}: {
  c: Config
  patch: Patch
  nearby: () => void
  item: Item
  lang: Lang
  close: () => void
  move: () => void
  remove: () => void
}) {
  const t = uiText(lang),
    pt = item.lat + ',' + item.lon
  return (
    <Modal lang={lang} title={item.name} close={close}>
      <div class="modbody">
        {pictures[item.id] && (
          <img class="illustration" src={'./landmarks/' + pictures[item.id] + '.svg'} alt="" />
        )}
        <small>
          {item.number ? '№ ' + item.number + '  ·  ' : ''}
          {item.lat.toFixed(5)}°, {item.lon.toFixed(5)}°
        </small>
        {item.type === 'user' && <strong>{t('Vlastní poznámka', 'Personal note')}</strong>}
        <p>{item.description}</p>
        <ItemControls {...{ item, c, lang, close, patch, nearby }} />
        {item.transit && (
          <p>
            <strong>{t('Nejbližší zastávka z dostupných dat', 'Nearest stop in available data')}</strong>
            <br />
            {item.transit}
          </p>
        )}
        {item.source && (
          <small>
            {item.url ? (
              <a href={item.url} target="_blank" rel="noopener">
                {item.source} ↗
              </a>
            ) : (
              item.source
            )}{' '}
            · {item.date || 'OSM'}
          </small>
        )}
        <div class="split">
          <a
            class="secondary"
            href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(pt)}
            target="_blank"
            rel="noopener"
          >
            <Icon i={ExternalLink} />
            Google Maps
          </a>
          <a
            class="primary"
            href={'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(pt)}
            target="_blank"
            rel="noopener"
          >
            <Icon i={Navigation} />
            {t('Navigovat', 'Directions')}
          </a>
        </div>
        {item.number && (
          <div class="split">
            <button class="link" onClick={move}>
              <Icon i={Move} s={16} />
              {t('Přesunout popisek', 'Move label')}
            </button>
            <button class="link" onClick={remove}>
              <Icon i={Trash2} s={16} />
              {t('Odebrat', 'Remove')}
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
export function About({ lang, close }: { lang: Lang; close: () => void }) {
  const t = uiText(lang)
  return (
    <Modal lang={lang} title={t('O projektu TerraGuide', 'About TerraGuide')} close={close}>
      <div class="modbody about">
        <p>
          {t(
            'Vytvořte si vlastní turistickou mapu a tiskového průvodce přímo v prohlížeči. Vyhledejte místo nebo zadejte souřadnice ve tvaru 50.0873, 14.414.',
            'Create a tourist map and printable guide in your browser. Search for a place or enter coordinates such as 50.0873, 14.414.',
          )}
        </p>
        <h3>{t('Pokrytí a zdroje', 'Coverage and sources')}</h3>
        <p>
          {t(
            'Ve 13 připravených oblastech najdete 110 podrobně popsaných zajímavostí. Mimo ně se mapové podklady načítají online z OpenFreeMap. Názvy a další body pocházejí z OpenStreetMap. Popisy využívají údaje Wikidat.',
            'Thirteen regional extracts include 110 curated sights. Elsewhere, maps load online from OpenFreeMap. Names and other points come from OpenStreetMap. Descriptions use data from Wikidata.',
          )}
        </p>
        <p>
          {t(
            'Waymarked Trails zobrazuje online značené trasy po celém světě podle pokrytí OSM. V 11 z 13 oblastí jsou pro tisk i offline použití k dispozici místní pěší trasy a rozcestníky. PID zahrnuje vybrané průběhy linek v Praze a u Karlštejna. Aktuální spoje vždy ověřte u dopravce.',
            'Waymarked Trails shows worldwide hiking routes online where mapped in OSM. Local paths and signposts are available in 11 of the 13 regions for printing and offline use. PID covers selected routes in Prague and around Karlštejn. Check current services with the operator.',
          )}
        </p>
        <small>
          © Waymarked Trails · CC BY-SA 3.0 DE
          <br />
          {contourCredit}
          <br />
          TerraGuide 0.2.1 · © OpenStreetMap contributors · ODbL 1.0 · Geofabrik · BBBike · OpenStreetMap
          Italia · Wikimedia Pageviews · © OpenMapTiles · OpenFreeMap · Wikidata CC0 · GeoNames (adapted) CC
          BY 4.0 · ROPID (modified) CC BY 4.0
        </small>
        <a href="./mobility/index.json" target="_blank">
          {t('Služby a pěší sítě', 'Services and walking networks')} ↗
        </a>
        <a href="./data/v1/sources.json" target="_blank">
          {t('Registr zdrojů', 'Data registry')} ↗
        </a>
        <a href="./licenses/THIRD_PARTY.txt" target="_blank">
          {t('Licence knihoven', 'Software licenses')} ↗
        </a>
        <a href="https://github.com/michaltichygoole-ui/terraguide" target="_blank" rel="noopener">
          GitHub · Apache 2.0 ↗
        </a>
      </div>
    </Modal>
  )
}
