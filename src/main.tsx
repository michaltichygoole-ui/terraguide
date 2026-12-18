import { Planner } from './Planner'
import { Nearby } from './Nearby'
import { CalendarDays } from 'lucide'
import { render } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import {
  Map as MapIcon,
  BookOpen,
  FolderOpen,
  Info,
  Globe,
  Moon,
  Sun,
  Share2,
  ChevronDown,
  PanelLeftOpen,
  SlidersHorizontal,
  MapPinned,
  Download,
  Menu,
  MapPinPlus,
  Check,
} from 'lucide'
import '@fontsource-variable/inter'
import './styles.css'
import {
  defaults,
  styles,
  placesFor,
  getRegions,
  type Config,
  type Layer,
  type Region,
  type Lang,
  type Scene,
  type Item,
} from './data'
import { bundledPlaces, loadPlaces, parseGPX, geoBounds, type Place } from './search'
import { destination, local } from './destinations'
import { boundsView, type Coord } from './geo'
import { parseConfig, readLink } from './storage'
import { registerOffline } from './offline'
import { MapView } from './MapView'
import { Editor, SearchField } from './Editor'
import { About, Library, Share, Details, PrintDialog } from './Windows'
import { Icon, Button, Sample, Modal, uiText } from './ui'
import type { batchExport } from './exporter'

declare global {
  interface Window {
    terraExport: typeof batchExport
  }
}
window.terraExport = async (req) => (await import('./exporter')).batchExport(req)
type Popup =
  | 'plan'
  | 'nearby'
  | 'styles'
  | 'share'
  | 'points'
  | 'preview'
  | 'export'
  | 'guide'
  | 'library'
  | 'about'
  | 'menu'
  | 'language'
  | ''
function pref(key: string) {
  try {
    return localStorage.getItem('tg-' + key)
  } catch {
    return null
  }
}
function remember(key: string, val: string) {
  try {
    localStorage.setItem('tg-' + key, val)
  } catch {
    /* optional */
  }
}
const firstLang: Lang =
  pref('language') === 'cs' || (!pref('language') && /^cs|^sk/.test(navigator.language)) ? 'cs' : 'en'
function hikingLayers(layers: Layer[], enabled: boolean): Layer[] {
  return enabled ? [...layers.filter((k) => k !== 'hiking'), 'hiking'] : layers.filter((k) => k !== 'hiking')
}
// A project or a link with an explicit layer list takes precedence over local defaults.
function withTrailPreference(c: Config) {
  const saved = pref('hiking')
  return saved === null ? c : { ...c, layers: hikingLayers(c.layers, saved === '1') }
}
function fromLocation() {
  const shared = readLink(location.hash)
  if (shared && new URLSearchParams(location.hash.slice(1)).has('m')) return shared
  return withTrailPreference(shared ?? { ...defaults, lang: firstLang })
}
const initial = fromLocation()

function App() {
  const [lang, setLang] = useState<Lang>(firstLang),
    [dark, setDark] = useState(pref('theme') === 'dark')
  const [c, config] = useState<Config>(initial),
    [places, setPlaces] = useState<Place[]>(bundledPlaces()),
    [regions, setRegions] = useState<Region[]>([])
  const [scene, setScene] = useState<Scene>({ tiles: [], missed: 0, online: false }),
    [busy, setBusy] = useState(true)
  const [panel, setPanel] = useState(innerWidth > 760),
    [fullscreen, full] = useState(false),
    [tab, setTab] = useState(0)
  const [popup, show] = useState<Popup>(''),
    [item, select] = useState<Item | null>(null),
    [mode, modeSet] = useState<'' | 'point' | 'bbox' | 'label'>('')
  const [pin, setPin] = useState<Coord>([0, 0]),
    [notice, message] = useState(''),
    [mobile, small] = useState(innerWidth <= 760)
  const gpx = useRef<HTMLInputElement>(null),
    json = useRef<HTMLInputElement>(null)
  const t = uiText(lang)
  const { list, extras, catalog } = useMemo(() => placesFor(c, scene), [c, scene])
  const history = useRef<{ past: Config[]; future: Config[] }>({ past: [], future: [] })
  const [origin, near] = useState<Item | undefined>()
  const openNearby = (point?: Item) => {
    near(point)
    select(null)
    show('nearby')
  }
  const route = useMemo(
    () =>
      c.itinerary?.days.filter((_, i) => !c.activeDay || i + 1 === c.activeDay).flatMap((d) => d.tracks) ??
      [],
    [c.itinerary, c.activeDay],
  )
  const change = (v: Partial<Config>) => {
    const hist = history.current
    hist.past = [...hist.past.slice(-24), c]
    hist.future = []
    const next = { ...c, ...v }
    if (v.layers && !v.template && v.layers.includes('hiking') !== c.layers.includes('hiking'))
      remember('hiking', v.layers.includes('hiking') ? '1' : '0')
    if (
      !('itinerary' in v) &&
      ([
        'edits',
        'lang',
        'custom',
        'count',
        'hidden',
        'order',
        'selection',
        'template',
        'size',
        'bilingual',
        'trip',
      ].some((k) => k in v) ||
        (v.layers && v.layers.includes('sights') !== c.layers.includes('sights')))
    ) {
      if (c.itinerary && !popup)
        message(
          t(
            'Výběr se změnil. Itinerář můžete přepočítat v plánu výletu.',
            'Selection changed. Rebuild the itinerary in the trip planner.',
          ),
        )
      next.itinerary = undefined
      next.activeDay = undefined
    }
    config(next)
  }
  function step(back: boolean) {
    const hist = history.current,
      dest = back ? hist.future : hist.past
    const saved = (back ? hist.past : hist.future).pop()
    if (saved) {
      dest.push(c)
      if (saved.layers.includes('hiking') !== c.layers.includes('hiking'))
        remember('hiking', saved.layers.includes('hiking') ? '1' : '0')
      config(saved)
      select(null)
      setMode('')
    }
  }
  function reset() {
    const next = destination(c.place, { ...defaults, lang: c.lang })
    change({
      ...next,
      custom: c.custom,
      tracks: c.tracks,
      edits: c.edits,
      trip: undefined,
      itinerary: undefined,
      activeDay: undefined,
    })
  }
  const close = () => show('')
  function setMode(m: typeof mode) {
    modeSet(m)
    if (mobile && m) setPanel(false)
    if (m !== 'label') select(null)
  }
  function restore(next: Config, planner = false) {
    history.current = { past: [], future: [] }
    config(next)
    setMode('')
    if (planner || next.trip) show('plan')
    else close()
    if (mobile) setPanel(false)
  }
  function choose(p: Place, planner = false) {
    const next = destination(p, c)
    if (
      ['karlstejn', 'krkonose'].includes(c.place.id || '') &&
      !['karlstejn', 'krkonose'].includes(p.id || '') &&
      c.template === 'hiking'
    )
      Object.assign(next, { template: 'city', layers: defaults.layers, theme: 'classic' })
    restore(withTrailPreference(next), planner)
  }
  function gps() {
    if (!navigator.geolocation) {
      message(t('Prohlížeč nepodporuje polohu.', 'Location is unavailable.'))
      return
    }
    if (
      !confirm(
        t(
          'Použít aktuální polohu? Souřadnice dlaždic může získat OpenFreeMap mimo místní pokrytí a Waymarked Trails při zapnutých trasách.',
          'Use current location? Tile coordinates can be sent to OpenFreeMap outside local coverage and to Waymarked Trails when trails are enabled.',
        ),
      )
    )
      return
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        choose({
          name: t('Moje poloha', 'My location'),
          country: '',
          lat: coords.latitude,
          lon: coords.longitude,
        }),
      () =>
        message(
          t(
            'Polohu se nepodařilo získat. Zkontrolujte oprávnění.',
            'Unable to locate you. Check browser permissions.',
          ),
        ),
      { timeout: 10000 },
    )
  }
  async function file(e: Event, kind: 'json' | 'gpx') {
    const field = e.currentTarget as HTMLInputElement
    const f = field.files?.[0]
    field.value = ''
    if (!f) return
    try {
      if (f.size > 5_000_000) throw Error('limit')
      if (kind === 'json') restore(parseConfig(await f.text()))
      else {
        const tracks = parseGPX(await f.text()),
          bounds = geoBounds(tracks)
        const view = boundsView(bounds)
        if (view.radius >= 100000) throw Error('bounds')
        restore({
          ...destination(
            {
              name: f.name.replace(/\.gpx$/i, '').slice(0, 100) || 'GPX',
              country: '',
              lat: view.lat,
              lon: view.lon,
              bounds,
            },
            c,
          ),
          tracks,
          view,
        })
      }
    } catch {
      message(
        t(
          'Soubor nelze otevřít. Zkontrolujte formát, velikost (max. 5 MB) a rozsah.',
          'Cannot open the file. Check its format, extent and size (up to 5 MB).',
        ),
      )
      close()
    }
  }
  function remove(i: Item) {
    if (i.type === 'user') change({ custom: c.custom.filter((p) => p.id !== i.id) })
    else
      change({
        hidden: [...new Set([...c.hidden, i.id])],
        selection: c.selection && { ...c.selection, pinned: c.selection.pinned.filter((id) => id !== i.id) },
      })
    select(null)
  }
  useEffect(() => {
    void registerOffline().catch(() => {})
    getRegions()
      .then(setRegions)
      .catch(() => {
        setBusy(false)
        setScene({ tiles: [], missed: 1, online: false })
        message(
          t('Chybí regionální data. Zkuste obnovit stránku.', 'Region data unavailable. Try reloading.'),
        )
      })
    loadPlaces()
      .then(setPlaces)
      .catch(() =>
        message(t('K dispozici je místní výběr destinací.', 'Only the built-in destinations are available.')),
      )
    const mq = matchMedia('(max-width:760px)')
    const resize = () => {
      small(mq.matches)
      setPanel(!mq.matches)
    }
    const link = () => {
      if (readLink(location.hash)) restore(fromLocation())
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        full(false)
        setMode('')
        select(null)
      }
    }
    mq.addEventListener('change', resize)
    window.addEventListener('hashchange', link)
    window.addEventListener('keydown', escape)
    return () => {
      mq.removeEventListener('change', resize)
      window.removeEventListener('hashchange', link)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = local(c.place, lang) + ' · TerraGuide – ' + t('Turistické mapy', 'Tourist maps')
    document
      .querySelector('meta[name=description]')
      ?.setAttribute(
        'content',
        t(
          'Vytvořte mapu s památkami, pěšími trasami a dopravou. Stáhněte si mapu a průvodce do PDF.',
          'Create a tourist map with landmarks, trails and public transport. Download a map and travel guide in PDF.',
        ),
      )
  }, [lang, c.place])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => message(''), 5200)
    return () => clearTimeout(id)
  }, [notice])
  const props = { c, lang, close }
  const nav = (
    <>
      <button
        class="current"
        onClick={() => {
          close()
          setPanel(true)
          setTab(0)
        }}
      >
        <Icon i={MapIcon} />
        {t('Editor mapy', 'Map editor')}
      </button>
      <button class="navplan" onClick={() => show('plan')} disabled={busy}>
        <Icon i={CalendarDays} />
        {c.itinerary ? t('Itinerář', 'Itinerary') : t('Plán výletu', 'Plan a trip')}
      </button>
      <button onClick={() => show('guide')} disabled={busy}>
        <Icon i={BookOpen} />
        {t('Průvodce', 'Travel guide')}
      </button>
      <button onClick={() => show('library')}>
        <Icon i={FolderOpen} />
        {t('Moje mapy', 'My maps')}
      </button>
    </>
  )
  const language = (
    <button class="language" onClick={() => show('language')}>
      <Icon i={Globe} s={17} />
      {lang === 'cs' ? 'Čeština' : 'English'}
      <Icon i={ChevronDown} s={14} />
    </button>
  )
  const theme = (
    <Button
      i={dark ? Sun : Moon}
      label={dark ? t('Světlý režim', 'Light mode') : t('Tmavý režim', 'Dark mode')}
      action={() => {
        remember('theme', dark ? 'light' : 'dark')
        setDark(!dark)
      }}
    />
  )
  const about = <Button i={Info} label={t('O projektu', 'About')} action={() => show('about')} />
  return (
    <div
      class={'shell' + (dark ? ' dark' : '') + (panel ? ' panel' : '') + (fullscreen ? ' full' : '')}
      data-ready={!busy && !!scene.tiles.length ? 'true' : 'false'}
    >
      {!fullscreen && (
        <header>
          <div class="brand">
            <img src="./logo.svg" alt="" width="39" height="39" />
            <strong>
              Terra<span>Guide</span>
            </strong>
          </div>
          <nav>{nav}</nav>
          <div class="topactions">
            {!mobile && (
              <>
                {language}
                {theme}
                {about}
                <i />
              </>
            )}
            <button class="share" aria-label={t('Sdílet', 'Share')} onClick={() => show('share')}>
              <Icon i={Share2} s={17} />
              {!mobile && t('Sdílet', 'Share')}
            </button>
            {mobile && <Button i={Menu} label="Menu" action={() => show('menu')} />}
          </div>
        </header>
      )}
      <main>
        <MapView
          c={c}
          lang={lang}
          scene={scene}
          regions={regions}
          list={list}
          extras={extras}
          setScene={setScene}
          setBusy={setBusy}
          select={select}
          item={item}
          move={(view) => change({ view })}
          panel={panel}
          fullscreen={fullscreen}
          full={() => full(!fullscreen)}
          gps={gps}
          fit={() => change({ view: destination(c.place, c).view })}
          nearby={() => openNearby()}
          toggleHiking={() => change({ layers: hikingLayers(c.layers, !c.layers.includes('hiking')) })}
          gpx={() => gpx.current?.click()}
          mode={mode}
          setMode={setMode}
          add={(pt) => {
            setPin(pt)
            show('points')
          }}
          offset={(id, delta) => change({ offsets: { ...c.offsets, [id]: delta } })}
        />
        {!fullscreen && (!mobile || panel) && panel && (
          <Editor
            {...props}
            busy={busy}
            change={change}
            catalog={catalog}
            undo={history.current.past.length ? () => step(true) : undefined}
            redo={history.current.future.length ? () => step(false) : undefined}
            reset={reset}
            nearby={() => openNearby()}
            plan={() => show('plan')}
            choose={choose}
            places={places}
            item={item}
            select={select}
            list={list}
            openStyles={() => show('styles')}
            showExport={() => show('export')}
            openPrint={() => show('preview')}
            scene={scene}
            tab={tab}
            setTab={setTab}
            add={() => setMode('point')}
            remove={remove}
            close={() => setPanel(false)}
          />
        )}
        {!fullscreen && !panel && !mobile && (
          <Button
            cls="expand glass"
            i={PanelLeftOpen}
            label={t('Zobrazit panel', 'Show panel')}
            action={() => setPanel(true)}
          />
        )}
        {!fullscreen && mobile && !panel && (
          <>
            <div class="mobileSearch">
              <SearchField places={places} c={c} choose={choose} lang={lang} />
            </div>
            <div class="mobilebar glass">
              <button
                onClick={() => {
                  setTab(0)
                  setPanel(true)
                }}
              >
                <Icon i={SlidersHorizontal} />
                {t('Nastavení', 'Settings')}
              </button>
              <button
                onClick={() => {
                  setTab(1)
                  setPanel(true)
                }}
              >
                <Icon i={MapPinned} />
                {t('Místa', 'Places')} ({list.length})
              </button>
              <button class="primary" data-testid="export" disabled={busy} onClick={() => show('export')}>
                <Icon i={Download} />
                {t('Export', 'Export')}
              </button>
            </div>
          </>
        )}
        {notice && (
          <div class="toast" role="status">
            {notice}
          </div>
        )}
      </main>
      <input
        hidden
        ref={gpx}
        type="file"
        accept=".gpx,application/gpx+xml"
        onChange={(e) => file(e, 'gpx')}
      />
      <input
        hidden
        ref={json}
        type="file"
        accept=".json,application/json"
        onChange={(e) => file(e, 'json')}
      />
      {popup === 'plan' && (
        <Planner
          {...props}
          list={list}
          patch={change}
          guide={() => show('guide')}
          nearby={() => openNearby()}
          scene={scene}
          busy={busy}
          places={places}
          choose={(p) => choose(p, true)}
        />
      )}
      {popup === 'nearby' && (
        <Nearby
          {...props}
          patch={change}
          scene={scene}
          origin={origin}
          tracks={route.length ? route : c.tracks}
        />
      )}
      {popup === 'points' && (
        <Modal {...props} title={t('Přidat vlastní bod', 'Add a point')}>
          <form
            class="modbody"
            onSubmit={(e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget),
                name = String(fd.get('name')).trim(),
                description = String(fd.get('description')).trim()
              if (!name) return
              if (c.custom.length >= 100) {
                message(t('Lze přidat 100 bodů.', 'You can add up to 100 points.'))
                close()
                return
              }
              const user: Item = {
                name,
                description,
                id: 'user' + crypto.randomUUID(),
                type: 'user',
                lon: pin[0],
                lat: pin[1],
                color: String(fd.get('color')),
              }
              change({ custom: [...c.custom, user] })
              close()
            }}
          >
            <small>
              {pin[1].toFixed(5)}, {pin[0].toFixed(5)}
            </small>
            <label>
              {t('Název místa', 'Place name')}
              <input name="name" required maxLength={70} autoFocus />
            </label>
            <label>
              {t('Vlastní poznámka', 'Personal note')}
              <textarea name="description" rows={3} maxLength={320} />
            </label>
            <label>
              {t('Barva bodu', 'Colour')}
              <input name="color" type="color" value="#d46833" />
            </label>
            <button class="primary">
              <Icon i={MapPinPlus} />
              {t('Přidat bod', 'Add point')}
            </button>
          </form>
        </Modal>
      )}
      {popup === 'styles' && (
        <Modal {...props} title={t('Styl mapy', 'Map style')}>
          <div class="samples all">
            {styles.map((theme) => (
              <Sample
                lang={lang}
                active={theme === c.theme}
                theme={theme}
                onClick={() => {
                  change({ theme })
                  close()
                }}
              />
            ))}
          </div>
        </Modal>
      )}
      {popup === 'menu' && (
        <Modal {...props} title="TerraGuide">
          <div class="modbody menu">
            {nav}
            {language}
            <div class="split">
              {theme}
              {about}
            </div>
          </div>
        </Modal>
      )}
      {popup === 'language' && (
        <Modal {...props} title={t('Jazyk rozhraní', 'Interface language')}>
          <div class="modbody menu">
            {(['cs', 'en'] as const).map((l) => (
              <button
                onClick={() => {
                  remember('language', l)
                  setLang(l)
                  close()
                }}
              >
                {l === 'cs' ? 'Čeština' : 'English'}
                {l === lang && <Icon i={Check} />}
              </button>
            ))}
            <p>
              {t(
                'Jazyk mapy zvolíte v pokročilém nastavení.',
                'Choose the map language in advanced settings.',
              )}
            </p>
          </div>
        </Modal>
      )}
      {popup === 'library' && (
        <Library {...props} regions={regions} restore={restore} openFile={() => json.current?.click()} />
      )}
      {popup === 'share' && <Share {...props} />}
      {popup === 'about' && <About {...props} />}
      {['preview', 'export', 'guide'].includes(popup) && (
        <PrintDialog
          {...props}
          c={c.itinerary?.view ? { ...c, view: c.itinerary.view } : c}
          scene={scene}
          initial={popup === 'guide' ? 'guide' : 'pdf'}
          preview={popup === 'preview'}
        />
      )}
      {item && !popup && mode !== 'label' && (
        <Details
          c={c}
          patch={change}
          nearby={() => openNearby(item)}
          lang={lang}
          item={item}
          close={() => select(null)}
          move={() => setMode('label')}
          remove={() => remove(item)}
        />
      )}
    </div>
  )
}
render(<App />, document.getElementById('app')!)
