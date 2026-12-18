import { Preferences, Catalogue, togglePin, selectionOf } from './Preferences'
import { ServiceControls } from './Nearby'
import { Pin, PinOff, Undo2, Redo2, CalendarDays } from 'lucide'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  Building2,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  MapPinned,
  MapPin,
  MapPinPlus,
  Search,
  Landmark,
  TreePine,
  Utensils,
  Hotel,
  TramFront,
  Store,
  Mountain,
  Bike,
  Palette,
  Eye,
  Download,
  ArrowUp,
  ArrowDown,
  X,
  Flag,
  Route,
  Settings2,
  PanelLeftClose,
  RotateCcw,
} from 'lucide'
import { Icon, Button, Select, Toggle, Sample, uiText } from './ui'
import {
  type Lang,
  type Config,
  type Item,
  type Scene,
  type Layer,
  layers,
  templates,
  styles,
  templateSettings,
} from './data'
import { templateName, layerName, local, country, searchSights } from './destinations'
import { findPlaces, bundledPlaces, type Place } from './search'
const layerIcons = {
  sights: Landmark,
  hiking: Route,
  contours: Mountain,
  transit: TramFront,
  food: Utensils,
  hotel: Hotel,
  service: Store,
  labels: Flag,
  art: Palette,
  bike: Bike,
}
const colors = {
  sights: '#b66b35',
  hiking: '#358951',
  contours: '#966d50',
  transit: '#3177b6',
  food: '#d76930',
  hotel: '#8557b7',
  service: '#26778c',
  labels: '#495f6d',
  art: '#a86d3e',
  bike: '#14767e',
}
type Props = {
  c: Config
  lang: Lang
  places: Place[]
  choose: (p: Place) => void
  change: (v: Partial<Config>) => void
  list: Item[]
  catalog: Item[]
  plan: () => void
  nearby: () => void
  undo?: () => void
  redo?: () => void
  reset: () => void
  select: (i: Item) => void
  item: Item | null
  close: () => void
  openStyles: () => void
  showExport: (guide?: boolean) => void
  openPrint: () => void
  tab: number
  setTab: (v: number) => void
  add: () => void
  remove: (i: Item) => void
  scene: Scene
  busy: boolean
}
export function SearchField({ places, c, choose, lang }: Pick<Props, 'places' | 'c' | 'choose' | 'lang'>) {
  const [open, setOpen] = useState(false),
    [q, setQ] = useState(''),
    [cursor, setCursor] = useState(0)
  const t = uiText(lang)
  const matches = q.trim()
    ? [...findPlaces(places, q, 6), ...searchSights(q, lang)].slice(0, 8)
    : bundledPlaces()
  const info = (p: Place) => [local(p, lang), country(p, lang)].filter(Boolean).join(', ')
  function pick(p: Place) {
    choose(p)
    setQ('')
    setOpen(false)
    setCursor(0)
  }
  return (
    <div
      class="search"
      onFocusOut={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false)
      }}
    >
      <Icon i={Search} s={19} />
      <input
        data-testid="destination"
        autoComplete="off"
        aria-label={t('Destinace', 'Destination')}
        value={open ? q : info(c.place)}
        placeholder={t('Město, památka nebo souřadnice', 'City, sight or coordinates')}
        onFocus={() => {
          setQ('')
          setCursor(0)
          setOpen(true)
        }}
        onClick={() => setOpen(true)}
        onInput={(e) => {
          setQ(e.currentTarget.value)
          setOpen(true)
          setCursor(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false)
            e.currentTarget.blur()
          }
          if (e.key === 'Enter') e.preventDefault()
          if (e.key === 'Enter' && matches[cursor]) {
            pick(matches[cursor])
            e.currentTarget.blur()
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const ix = Math.max(0, Math.min(matches.length - 1, cursor + (e.key === 'ArrowDown' ? 1 : -1)))
            setCursor(ix)
            e.currentTarget.parentElement
              ?.querySelectorAll('button')
              [ix]?.scrollIntoView({ block: 'nearest' })
          }
        }}
      />
      <Icon i={ChevronDown} s={16} />
      {open && (
        <div class="suggestions">
          <small>{q ? t('Výsledky', 'Results') : t('Připravené oblasti', 'Featured areas')}</small>
          {!matches.length && (
            <p>{t('Zkuste jiný název nebo souřadnice.', 'Try another name or coordinates.')}</p>
          )}
          {matches.map((p, i) => (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              class={cursor === i ? 'focus' : ''}
              onClick={() => pick(p)}
            >
              <Icon i={MapPin} s={16} />
              <span>{info(p)}</span>
              {p.id && <Icon i={MapPinned} s={15} />}
            </button>
          ))}
          <small>© GeoNames · CC BY 4.0</small>
        </div>
      )}
    </div>
  )
}
export function Editor(pr: Props) {
  const { lang, c, change, list, tab, setTab, scene } = pr,
    t = uiText(lang)
  const [more, setMore] = useState(false),
    scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
  }, [tab])
  const switchLayer = (k: Layer) =>
    change({ layers: c.layers.includes(k) ? c.layers.filter((it) => it !== k) : [...c.layers, k] })
  function reorder(i: number, by: number) {
    const ids = list.map((p) => p.id)
    const next = ids.splice(i, 1)
    ids.splice(i + by, 0, ...next)
    change({ order: ids })
  }
  const custom = c.view.radius,
    options = [100, 250, 500, 1000, 1500, 2000, 5000, 10000, 25000, 50000, 100000]
  const radiusText = (n: number) =>
    n < 1000 ? Math.round(n) + ' m' : (n / 1000).toLocaleString(lang, { maximumFractionDigits: 2 }) + ' km'
  const available = layers.filter((k) => k !== 'contours' || scene.reg?.id === 'krkonose')
  const rows = more ? available : available.slice(0, 5)
  const swatches = styles.slice(0, 3)
  if (!swatches.includes(c.theme)) swatches[2] = c.theme
  const pins = selectionOf(c).pinned
  const absent = pins.filter((id) => !list.some((i) => i.id === id)).length
  const count = (
    <Select
      label={t('Počet míst', 'Number of sights')}
      value={c.count}
      onChange={(v) => change({ count: +v, selection: { ...selectionOf(c), density: 'custom' } })}
    >
      {[...new Set([5, 7, 10, 15, 20, 30, 50, 100, c.count])]
        .sort((a, b) => a - b)
        .map((n) => (
          <option value={n}>{n}</option>
        ))}
    </Select>
  )
  return (
    <aside class="editor glass">
      <div class="tabrow">
        <button class={!tab ? 'on' : ''} onClick={() => setTab(0)}>
          <Icon i={SlidersHorizontal} s={17} />
          {t('Nastavení', 'Settings')}
        </button>
        <button class={tab ? 'on' : ''} onClick={() => setTab(1)}>
          <Icon i={MapPinned} s={17} />
          {t('Místa', 'Places')} <b>{list.length}</b>
        </button>
        <Button i={PanelLeftClose} action={pr.close} label={t('Skrýt panel', 'Hide panel')} />
      </div>
      <div class="editorbody" ref={scroll}>
        {!tab ? (
          <div class="fields">
            <section>
              <div class="fieldtitle">
                {t('Destinace', 'Destination')}
                <div class="history">
                  <button
                    title={t('Vrátit změnu', 'Undo')}
                    aria-label={t('Vrátit změnu', 'Undo')}
                    disabled={!pr.undo}
                    onClick={pr.undo}
                  >
                    <Icon i={Undo2} s={15} />
                  </button>
                  <button
                    title={t('Opakovat změnu', 'Redo')}
                    aria-label={t('Opakovat změnu', 'Redo')}
                    disabled={!pr.redo}
                    onClick={pr.redo}
                  >
                    <Icon i={Redo2} s={15} />
                  </button>
                </div>
              </div>
              <SearchField {...pr} />
            </section>
            <section class="twofields">
              <div>
                <div class="fieldtitle">{t('Typ mapy', 'Map type')}</div>
                <Select
                  label={t('Typ mapy', 'Map type')}
                  icon={
                    c.template === 'hiking'
                      ? Mountain
                      : c.template === 'transit'
                        ? TramFront
                        : c.template === 'nature'
                          ? TreePine
                          : c.template === 'cycling'
                            ? Bike
                            : Building2
                  }
                  value={c.template}
                  onChange={(v) => change(templateSettings(v as Config['template']))}
                >
                  {templates.map((i) => (
                    <option value={i}>{templateName(lang, i)}</option>
                  ))}
                </Select>
              </div>
              <div>
                <div class="fieldtitle">{t('Poloměr', 'Radius')}</div>
                <Select
                  label={t('Poloměr', 'Radius')}
                  value={custom}
                  onChange={(v) => {
                    if (v === 'custom') {
                      setMore(true)
                      setTimeout(
                        () => scroll.current?.querySelector<HTMLInputElement>('#radius')?.focus(),
                        50,
                      )
                    } else change({ view: { ...c.view, radius: +v } })
                  }}
                >
                  {(!options.includes(custom) ? [custom, ...options] : options).map((i) => (
                    <option value={i}>{radiusText(i)}</option>
                  ))}
                  <option value="custom">{t('Vlastní…', 'Custom…')}</option>
                </Select>
              </div>
            </section>
            <section>
              <div class="fieldtitle">
                {t('Styl mapy', 'Map style')}{' '}
                <button class="link" onClick={pr.openStyles}>
                  {t('Všechny styly', 'All styles')}
                  <Icon i={ChevronRight} s={14} />
                </button>
              </div>
              <div class="samples">
                {swatches.map((s) => (
                  <Sample lang={lang} theme={s} onClick={() => change({ theme: s })} active={c.theme === s} />
                ))}
              </div>
            </section>
            <div class="edit-prefs">
              {c.itinerary && (
                <small>
                  {t(
                    'Plán zachovává vybraná místa i při přiblížení.',
                    'The plan keeps its stops as you zoom.',
                  )}{' '}
                  <button class="link" onClick={() => change({ itinerary: undefined, activeDay: undefined })}>
                    {t('Uvolnit výběr', 'Unlock selection')}
                  </button>
                </small>
              )}
              <Preferences
                {...{
                  c,
                  lang,
                  patch: change,
                  found: pr.catalog.length,
                  selected: list.filter((i) => i.type !== 'user').length,
                }}
              />
              <button class="tripaction" onClick={pr.plan} disabled={pr.busy}>
                <Icon i={CalendarDays} s={17} />
                {c.itinerary ? t('Můj itinerář', 'My itinerary') : t('Naplánovat výlet', 'Plan a trip')}
                <Icon i={ChevronRight} s={15} />
              </button>
            </div>
            <section class="group">
              <div class="fieldtitle">{t('Vrstvy mapy', 'Map layers')}</div>
              {rows.map((k) => (
                <Toggle
                  label={layerName(lang, k)}
                  active={c.layers.includes(k)}
                  action={() => switchLayer(k)}
                  icon={layerIcons[k]}
                  color={colors[k]}
                />
              ))}
              {c.layers.includes('hiking') && (
                <small>
                  {t(
                    scene.hiking
                      ? 'Waymarked Trails online. Pro tisk a offline použití jsou zde k dispozici místní trasy.'
                      : 'Waymarked Trails online. Pro tuto oblast nejsou k dispozici trasy k tisku ani offline.',
                    scene.hiking
                      ? 'Waymarked Trails online. Local trails are available here for print and offline use.'
                      : 'Waymarked Trails online. No local trails are available here for print or offline use.',
                  )}
                </small>
              )}
              {!scene.transport && c.layers.includes('transit') && (
                <small>{t('Pouze zastávky dostupné v OSM.', 'Only stops available in OSM.')}</small>
              )}
              {scene.online && (
                <small>
                  {t('Online podklad • mimo uložený rozsah', 'Online map • outside the saved area')}
                </small>
              )}
            </section>
            <section class="group">
              <div class="fieldtitle">
                {t('Praktické služby', 'Practical services')}
                <button class="link" onClick={pr.nearby}>
                  {t('V okolí', 'Nearby')}
                  <Icon i={ChevronRight} s={14} />
                </button>
              </div>
              <ServiceControls {...{ c, lang, patch: change }} />
              {scene.mobilityError && (
                <small>
                  {t(
                    'Podrobné údaje se nenačetly. Služby pocházejí jen z mapy.',
                    'Detailed data unavailable. Showing services from the map only.',
                  )}
                </small>
              )}
            </section>
            <button class="details" aria-expanded={more} onClick={() => setMore(!more)}>
              <Icon i={Settings2} s={17} />
              {t('Pokročilé nastavení', 'Advanced settings')}
              <Icon i={ChevronDown} s={15} />
            </button>
            {more && (
              <section class="advanced">
                <label>
                  {t('Název mapy', 'Map title')}
                  <input
                    maxLength={90}
                    value={c.title}
                    placeholder={local(c.place, c.lang)}
                    onInput={(e) => change({ title: e.currentTarget.value })}
                  />
                </label>
                <label>
                  {t('Jazyk mapy', 'Map language')}
                  <Select
                    label={t('Jazyk mapy', 'Map language')}
                    value={c.lang}
                    onChange={(v) => change({ lang: v as Lang })}
                  >
                    <option value="cs">Čeština</option>
                    <option value="en">English</option>
                  </Select>
                </label>
                <Toggle
                  label={t('Dvojjazyčné názvy', 'Bilingual names')}
                  active={!!c.bilingual}
                  action={() => change({ bilingual: !c.bilingual })}
                />
                <label>
                  {t('Počet míst', 'Number of sights')}
                  {count}
                </label>
                <label>
                  {t('Poloměr v metrech', 'Radius in metres')}
                  <input
                    id="radius"
                    type="number"
                    min={100}
                    max={100000}
                    value={Math.round(custom)}
                    onChange={(e) =>
                      change({
                        view: { ...c.view, radius: Math.min(1e5, Math.max(100, +e.currentTarget.value)) },
                      })
                    }
                  />
                </label>
                <label>
                  {t('Velikost popisků', 'Label size')}
                  <input
                    type="range"
                    min=".7"
                    max="1.6"
                    step=".1"
                    value={c.size}
                    onInput={(e) => change({ size: +e.currentTarget.value })}
                  />
                </label>
                <label>
                  {t('Barva značek', 'Marker colour')}
                  <input
                    type="color"
                    value={c.accent}
                    onChange={(e) => change({ accent: e.currentTarget.value })}
                  />
                </label>
                {c.tracks.length > 0 && (
                  <button class="secondary" onClick={() => change({ tracks: [] })}>
                    {t('Odstranit GPX', 'Remove GPX')}
                  </button>
                )}
                {scene.transport && (
                  <small>
                    PID · {scene.transport.metadata.valid_from} – {scene.transport.metadata.valid_until}
                    <br />
                    {t(
                      'Výběr průběhů linek bez živých odjezdů.',
                      'Selected route shapes, no live departures.',
                    )}
                  </small>
                )}
                <button class="link" onClick={pr.reset}>
                  {t('Obnovit výchozí nastavení', 'Reset map settings')}
                </button>
              </section>
            )}
          </div>
        ) : (
          <div class="poi-list">
            <div class="fieldtitle">
              {t('Místa na mapě', 'Places on the map')} {count}
            </div>
            {!!absent && (
              <small>
                {t('Připnutá místa mimo aktuální výběr', 'Pins outside this selection')} · {absent}.{' '}
                {t('Zvětšete oblast nebo zapněte vrstvu památek.', 'Widen the area or enable sights.')}
              </small>
            )}
            {!list.length && (
              <p>
                {t(
                  'Zapněte vrstvu památek, změňte poloměr nebo přidejte vlastní bod.',
                  'Enable landmarks, change the radius or add a point.',
                )}
              </p>
            )}
            {list.map((i, n) => (
              <div class={'poirow' + (pr.item?.id === i.id ? ' chosen' : '')}>
                <button aria-label={i.name} onClick={() => pr.select(i)}>
                  <b style={{ background: i.color || c.accent }}>{i.number}</b>
                  <span>
                    {i.name}
                    {i.rating && (
                      <small>
                        {i.rating.score} / 100 {i.rating.local ? t(' · místní tip', ' · local pick') : ''}
                      </small>
                    )}
                    {i.altName && <small>{i.altName}</small>}
                  </span>
                </button>
                {i.rating && (
                  <Button
                    i={pins.includes(i.id) ? PinOff : Pin}
                    active={pins.includes(i.id)}
                    action={() => togglePin(c, change, i.id)}
                    label={
                      (pins.includes(i.id) ? t('Odepnout', 'Unpin') : t('Připnout', 'Pin')) + ' · ' + i.name
                    }
                  />
                )}
                {n > 0 && (
                  <Button i={ArrowUp} action={() => reorder(n, -1)} label={t('Posunout výš', 'Move up')} />
                )}
                {n < list.length - 1 && (
                  <Button i={ArrowDown} action={() => reorder(n, 1)} label={t('Posunout níž', 'Move down')} />
                )}
                <Button i={X} action={() => pr.remove(i)} label={t('Odebrat místo', 'Remove place')} />
              </div>
            ))}
            <Catalogue {...{ c, lang, patch: change, catalog: pr.catalog, list, select: pr.select }} />
            <button class="secondary" onClick={pr.add}>
              <Icon i={MapPinPlus} />
              {t('Přidat vlastní bod', 'Add a custom point')}
            </button>
            {(c.hidden.length > 0 || c.order.length > 0) && (
              <button class="link" onClick={() => change({ hidden: [], order: [] })}>
                <Icon i={RotateCcw} s={15} />
                {t('Obnovit výběr', 'Reset selection')}
              </button>
            )}
            <p>
              {t(
                'Pořadí odpovídá číslování v mapě i průvodci.',
                'The same numbers appear on the map and in the guide.',
              )}
            </p>
          </div>
        )}
      </div>
      <div class="actions">
        <button class="secondary" onClick={pr.openPrint} disabled={pr.busy}>
          <Icon i={Eye} />
          {t('Náhled', 'Preview')}
        </button>
        <button class="primary" data-testid="export" onClick={() => pr.showExport()} disabled={pr.busy}>
          <Icon i={Download} />
          {t('Exportovat', 'Export map')}
        </button>
      </div>
    </aside>
  )
}
