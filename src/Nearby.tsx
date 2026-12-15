import { useState, useMemo, useEffect, useRef } from 'preact/hooks'
import {
  Toilet,
  Armchair,
  Droplet,
  TentTree,
  MapPin,
  LocateFixed,
  Route,
  Pin,
  PinOff,
  EyeOff,
  MapPinCheck,
  Footprints,
} from 'lucide'
import { type Config, type Scene, type Lang, type Item, placesFor, points } from './data'
import { distance, type Coord } from './geo'
import { Modal, Select, Icon, Toggle, uiText, saveFile } from './ui'
import {
  serviceKinds,
  serviceLayers,
  serviceItem,
  serviceName,
  serviceCatalog,
  serviceId,
  matches,
  openAt,
  toiletInfo,
  alongRoute,
  restStops,
  type ServiceSettings,
  type Service,
} from './services'
import { walkingDistances, walkingPath } from './trip'
import { exchange } from './exchange'
import './nearby.css'

type Controls = { c: Config; lang: Lang; patch: (p: Partial<Config>) => void }
const basics = [
  ['toilets', Toilet],
  ['bench', Armchair],
  ['drinking_water', Droplet],
  ['rest', TentTree],
] as const
const toggle = (keys: string[], key: string) =>
  keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]
export function ServiceControls({ c, lang, patch }: Controls) {
  const layers = serviceLayers(c),
    t = uiText(lang)
  return (
    <div class="svc-controls">
      {basics.map(([kind, icon]) => (
        <button
          type="button"
          key={kind}
          role="switch"
          aria-checked={layers.includes(kind)}
          onClick={() => patch({ services: { ...c.services, layers: toggle(layers, kind) } })}
        >
          <Icon i={icon} s={16} />
          {kind === 'toilets' ? t('Veřejná WC', 'Toilets') : serviceName(kind, lang)}
        </button>
      ))}
    </div>
  )
}

type Point = { lon: number; lat: number; name?: string }
type Props = Controls & { scene: Scene; close: () => void; origin?: Point; tracks: Coord[][] }
const timezones: Record<string, string> = {
  prague: 'Europe/Prague',
  karlstejn: 'Europe/Prague',
  'cesky-krumlov': 'Europe/Prague',
  krkonose: 'Europe/Prague',
  vienna: 'Europe/Vienna',
  rome: 'Europe/Rome',
  barcelona: 'Europe/Madrid',
  'santa-maria': 'Atlantic/Cape_Verde',
  sal: 'Atlantic/Cape_Verde',
  paris: 'Europe/Paris',
  london: 'Europe/London',
  tokyo: 'Asia/Tokyo',
  'new-york': 'America/New_York',
}
function localTime(zone: string | undefined) {
  if (!zone) return ''
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date())
    .replace(' ', 'T')
}
type Match = { item: Service; distance: number; at: number }
const empty: ServiceSettings = {}
const metric = (m: number, lang: Lang) =>
  m < 1000 ? Math.round(m) + ' m' : (m / 1000).toLocaleString(lang, { maximumFractionDigits: 2 }) + ' km'

export function Nearby({ c, scene, lang, patch, close, origin, tracks }: Props) {
  const t = uiText(lang),
    settings = c.services ?? empty,
    layers = serviceLayers(c)
  const set = (p: Partial<ServiceSettings>) => patch({ services: { ...settings, ...p } })
  const region = scene.reg?.id
  const [kind, pick] = useState('toilets')
  const [point, setPoint] = useState<Point>(origin ?? c.view)
  const [error, warn] = useState('')
  const [corridor, setCorridor] = useState('100')
  const [interval, setInterval] = useState('500')
  const [spaced, spread] = useState(false)
  const [route, along] = useState(false)
  const [open, atTime] = useState(false)
  const [time, selectTime] = useState(() => localTime(timezones[region ?? '']))
  const [visible, show] = useState(8)
  const [avoid, avoidSteps] = useState(false)
  const [pathBusy, loading] = useState('')
  const [ranking, rank] = useState<{ input: Match[]; walk?: (number | undefined)[] }>()
  const request = useRef<AbortController | null>(null)
  // Reuse the editor's visible stops and numbered places for reference points.
  const { stops, list } = useMemo(() => placesFor(c, scene), [c, scene])
  const catalog = useMemo(() => serviceCatalog(scene, points(scene, c.view), stops), [scene, c.view, stops])
  const hasTrack = tracks.some((segment) => segment.length > 1)
  const isRest = ['rest', 'bench', 'picnic_site', 'picnic_table', 'shelter'].includes(kind)
  const hits = useMemo(() => {
    const selected = catalog.filter(
      (s) =>
        matches(s, kind, settings) &&
        !settings.hidden?.includes(serviceId(s)) &&
        (kind !== 'toilets' || !open || openAt(toiletInfo(s).hours, time) === true),
    )
    if (route) {
      if (!(+corridor >= 1 && +corridor <= 2000)) return []
      const near = alongRoute(selected, tracks, +corridor)
      return isRest && spaced
        ? +interval >= 50 && +interval <= 5000
          ? restStops(near, +interval)
          : []
        : near
    }
    return selected
      .map((item) => ({ item, distance: distance(point, item), at: 0 }))
      .sort((a, b) => a.distance - b.distance)
  }, [catalog, kind, settings, route, point, open, time, corridor, spaced, interval, isRest, tracks])
  const originPoint = route ? tracks : point
  useEffect(() => {
    const abort = new AbortController()
    show(8)
    warn('')
    loading('')
    if (!hits.length) return
    const timeout = setTimeout(() => {
      const targets = hits.map(({ item: { lon, lat } }) => ({ lon, lat }))
      walkingDistances(originPoint, targets, region, abort.signal, avoid)
        .then((walk) => {
          if (!abort.signal.aborted) rank({ input: hits, walk })
        })
        .catch(() => {
          if (!abort.signal.aborted) rank({ input: hits })
        })
    }, 90)
    return () => {
      clearTimeout(timeout)
      abort.abort()
      request.current?.abort()
    }
  }, [hits, originPoint, region, avoid])
  const pending = hits.length > 0 && ranking?.input !== hits
  const walked = ranking?.input === hits ? ranking.walk : undefined
  const ordered = useMemo(() => {
    const results = hits.map((h, i) => ({ ...h, walk: walked?.[i] }))
    if (!route && walked)
      results.sort((a, b) => (a.walk ?? Infinity) - (b.walk ?? Infinity) || a.distance - b.distance)
    return results
  }, [hits, walked, route])
  function gps() {
    if (!navigator.geolocation) {
      warn(t('Poloha není k dispozici.', 'Location is unavailable.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPoint({ lon: coords.longitude, lat: coords.latitude, name: t('Moje poloha', 'My location') })
        along(false)
      },
      () => warn(t('Polohu se nepodařilo zjistit.', 'Unable to get your location.')),
      { timeout: 10000 },
    )
  }
  async function path(item: Item) {
    request.current?.abort()
    const ctl = new AbortController()
    request.current = ctl
    loading(item.id)
    try {
      const coords = await walkingPath(point, item, region, ctl.signal, avoid)
      if (!coords?.length) throw Error()
      const credit =
        '© OpenStreetMap contributors · https://openstreetmap.org/copyright · ODbL 1.0'
      saveFile(exchange('gpx', item.name, [item], [coords], credit), 'terraguide-' + kind + '.gpx')
    } catch {
      if (!ctl.signal.aborted) warn(t('Samostatná trasa není k dispozici.', 'No separate route available.'))
    } finally {
      if (!ctl.signal.aborted) loading('')
    }
  }
  function filter(key: keyof Omit<ServiceSettings, 'layers' | 'pins' | 'hidden'>, label: string) {
    return (
      <Toggle
        label={label}
        active={!!settings[key]}
        action={() =>
          set({
            [key]: !settings[key],
            ...(key === 'publicOnly'
              ? { customers: false }
              : key === 'customers'
                ? { publicOnly: false }
                : {}),
          })
        }
      />
    )
  }
  function addStop(item: Item) {
    patch({
      custom: [
        ...c.custom,
        {
          type: 'user',
          id: 'user' + crypto.randomUUID(),
          name: item.name.slice(0, 200),
          description: (item.description + ' · ' + item.source + ' ' + (item.date || '')).slice(0, 1500),
          lon: item.lon,
          lat: item.lat,
        },
      ],
    })
  }
  const routeLabel = t('Podél trasy', 'Along the route')
  const kindLabel = t('Druh služby', 'Service type')
  return (
    <Modal title={t('Co je poblíž?', 'What’s nearby?')} lang={lang} close={close}>
      <div class="modbody nearby">
        <div class="nearby-origin">
          <Icon i={route ? Route : MapPin} />
          <Select
            label={t('Hledat od', 'Search from')}
            value={
              route
                ? 'route'
                : point === c.view
                  ? 'center'
                  : point === origin
                    ? 'origin'
                    : (list.find((i) => i.id === (point as Item).id)?.id ?? 'gps')
            }
            onChange={(v) => {
              along(v === 'route')
              if (v !== 'route')
                setPoint(
                  v === 'center'
                    ? c.view
                    : v === 'origin' && origin
                      ? origin
                      : (list.find((i) => i.id === v) ?? point),
                )
            }}
          >
            <option value="center">{t('Střed mapy', 'Map centre')}</option>
            {origin && <option value="origin">{origin.name || t('Zvolené místo', 'Selected point')}</option>}
            {hasTrack && <option value="route">{routeLabel}</option>}
            {point !== origin && point !== c.view && !('id' in point) && (
              <option value="gps">{point.name}</option>
            )}
            {list.map((i) => (
              <option key={i.id} value={i.id}>
                {i.number}. {i.name}
              </option>
            ))}
          </Select>
          <button
            class="secondary"
            aria-label={t('Použít moji polohu pro hledání', 'Search from my location')}
            onClick={gps}
          >
            <Icon i={LocateFixed} />
            <span>GPS</span>
          </button>
        </div>
        <div class="svc-controls nearby-kinds">
          {basics.slice(0, 3).map(([k, icon]) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => pick(k)}>
              <Icon i={icon} s={16} />
              {serviceName(k, lang)}
            </button>
          ))}
        </div>
        <Select label={kindLabel} value={kind} onChange={pick}>
          {serviceKinds.map((k) => (
            <option value={k} key={k}>
              {serviceName(k, lang)}
            </option>
          ))}
        </Select>
        {route && (
          <div class="nearby-settings">
            <label>
              {t('Vzdálenost od trasy v metrech', 'Distance from route in metres')}
              <input
                type="number"
                value={corridor}
                min={1}
                max={2000}
                list="svc-range"
                required
                onInput={(e) => setCorridor(e.currentTarget.value)}
              />
            </label>
            <datalist id="svc-range">
              {[25, 50, 100, 200, 500].map((m) => (
                <option value={m} />
              ))}
            </datalist>
            {isRest && (
              <Toggle
                label={t('Pravidelné přestávky', 'Regular rest stops')}
                active={spaced}
                action={() => spread(!spaced)}
              />
            )}
            {isRest && spaced && (
              <label>
                {t('Interval odpočinku v metrech', 'Rest interval in metres')}
                <input
                  type="number"
                  value={interval}
                  min={50}
                  max={5000}
                  list="svc-interval"
                  required
                  onInput={(e) => setInterval(e.currentTarget.value)}
                />
              </label>
            )}
            <datalist id="svc-interval">
              {[250, 500, 750, 1000, 2000].map((m) => (
                <option value={m} />
              ))}
            </datalist>
          </div>
        )}
        <div class="nearby-settings">
          {kind === 'toilets' && filter('free', t('Pouze bezplatné WC', 'Free toilets only'))}
          {kind === 'toilets' && filter('wheelchair', t('Pouze bezbariérové', 'Wheelchair accessible only'))}
          {isRest && filter('backrest', t('S opěradlem', 'With backrest'))}
          {isRest && filter('covered', t('Krytá místa', 'Covered places'))}
          <details>
            <summary>{t('Filtry a dostupnost', 'Filters and access')}</summary>
            {kind === 'toilets' && (
              <>
                {filter('publicOnly', t('Jen výslovně veřejné', 'Explicitly public only'))}
                {filter('customers', t('Zahrnout WC pro zákazníky', 'Include customer toilets'))}
                {filter('changing', t('S přebalovacím pultem', 'With changing table'))}
                <Toggle
                  label={t('V seznamu jen otevřené', 'List open toilets only')}
                  active={open}
                  action={() => atTime(!open)}
                />
                {open && (
                  <label>
                    {t('Místní čas v cíli', 'Local time at destination')}
                    <input
                      type="datetime-local"
                      value={time}
                      required
                      onInput={(e) => selectTime(e.currentTarget.value)}
                    />
                    <small>
                      {t(
                        'Nejasné nebo chybějící údaje se do výběru nezahrnou.',
                        'Unknown or missing hours are excluded.',
                      )}
                    </small>
                  </label>
                )}
                <small>
                  {t(
                    'Bez omezení na veřejné WC uvidíte i neověřený přístup. Filtry poplatků a vybavení vyžadují výslovný údaj v OSM.',
                    'Default results include unverified access. Fee and facility filters require explicit OSM data.',
                  )}
                </small>
              </>
            )}
            <Toggle
              label={t('Vynechat schody', 'Avoid steps')}
              active={avoid}
              action={() => avoidSteps(!avoid)}
            />
            {!!settings.hidden?.length && (
              <button class="link" onClick={() => set({ hidden: [] })}>
                {t('Obnovit skryté služby', 'Restore hidden services')} ({settings.hidden.length})
              </button>
            )}
          </details>
          <Toggle
            label={t('Vrstva v mapě', 'Layer on map') + ' · ' + serviceName(kind, lang)}
            active={layers.includes(kind)}
            action={() => set({ layers: toggle(layers, kind) })}
          />
        </div>
        {error && <p role="alert">{error}</p>}
        <div class="nearby-info" role="status">
          <strong>
            {t('Nalezeno', 'Matches')} · {ordered.length}
          </strong>
          <small>
            {scene.mobility
              ? 'OSM · ' + scene.mobility.date
              : t(
                  'Pouze viditelné podklady, podrobné údaje chybí.',
                  'Only loaded map data. Detailed tags unavailable.',
                )}
          </small>
          <small>
            {pending
              ? t('Počítám pěší vzdálenosti…', 'Calculating walking distances…')
              : walked
                ? t(
                    'Odhad po síti včetně přístupu vzdušnou čarou do 75 m na každém konci. GPX obsahuje pouze část po síti.',
                    'Network estimate includes straight-line access up to 75 m at either end. GPX contains only the network section.',
                  )
                : t(
                    'Pěší síť není k dispozici. Údaje jsou vzdušnou čarou.',
                    'Walking network unavailable. Distances are straight-line.',
                  )}
          </small>
          {route && (
            <small>
              {t(
                'Vzdálenost od trasy je geometrická. Zacházka zahrnuje návrat.',
                'Distance from route is geometric. Detours include the return leg.',
              )}
            </small>
          )}
          {['drinking_water', 'water', 'spring', 'water_tap', 'fountain'].includes(kind) && (
            <small>
              {t('Aktuální kvalitu vody si ověřte na místě.', 'Check current water quality locally.')}
            </small>
          )}
          {!ordered.length && (
            <small>
              {t(
                'V dostupných datech není shoda. Zkuste jiný filtr nebo oblast.',
                'No matches in the available data. Try another filter or area.',
              )}
            </small>
          )}
        </div>
        {!pending &&
          ordered.slice(0, visible).map(({ item: s, distance: metres, at, walk }) => {
            const item = serviceItem(s, scene, lang),
              pinned = !!settings.pins?.includes(item.id)
            const added = c.custom.some((p) => p.lon === s.lon && p.lat === s.lat)
            return (
              <article key={item.id}>
                <div class="nearby-result">
                  <h3>{item.name}</h3>
                  <button
                    type="button"
                    aria-pressed={pinned}
                    class="secondary"
                    disabled={!pinned && (settings.pins?.length ?? 0) >= 500}
                    onClick={() => set({ pins: toggle(settings.pins ?? [], item.id) })}
                  >
                    <Icon i={pinned ? PinOff : Pin} s={15} />
                    {pinned ? t('Odepnout', 'Unpin') : t('Připnout', 'Pin')}
                  </button>
                </div>
                <b>
                  {route ? metric(at, lang) + t(' po trase · ', ' along route · ') : ''}
                  {walk != null
                    ? metric(walk, lang) + (route ? t(' zacházka', ' detour') : t(' pěšky', ' walk'))
                    : metric(metres, lang) + t(' vzdušnou čarou', ' straight-line')}
                </b>
                {walked && walk == null && (
                  <small>{t('Bez doloženého pěšího spojení.', 'No mapped walking connection.')}</small>
                )}
                <p>{item.description}</p>
                <details>
                  <summary>{t('Podrobnosti a zdroj', 'Details and source')}</summary>
                  <small>
                    {s.lat.toFixed(5)}°, {s.lon.toFixed(5)}° ·{' '}
                    <a target="_blank" rel="noopener" href={item.url}>
                      {item.source} ↗
                    </a>{' '}
                    {item.date}
                  </small>
                  {!!Object.keys(s.tags).length && (
                    <dl>
                      {Object.entries(s.tags).map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <button
                    class="link"
                    disabled={(settings.hidden?.length ?? 0) >= 500}
                    onClick={() =>
                      set({
                        hidden: [...(settings.hidden ?? []), item.id],
                        pins: settings.pins?.filter((id) => id !== item.id),
                      })
                    }
                  >
                    <Icon i={EyeOff} s={14} />
                    {t('Skrýt službu', 'Hide service')}
                  </button>
                </details>
                <div class="nearby-links">
                  <button
                    class="link"
                    disabled={added || c.custom.length >= 100}
                    onClick={() => addStop(item)}
                  >
                    <Icon i={MapPinCheck} s={15} />
                    {added ? t('V seznamu', 'Added') : t('Přidat zastávku', 'Add stop')}
                  </button>
                  {walk != null && !route && (
                    <button class="link" disabled={!!pathBusy} onClick={() => path(item)}>
                      <Icon i={Footprints} s={15} />
                      {pathBusy === item.id ? '…' : t('Pěší trasa GPX', 'Walking route GPX')}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        {!pending && visible < ordered.length && (
          <button class="secondary" onClick={() => show((n) => n + 20)}>
            {t('Ukázat další', 'Show more')}
          </button>
        )}
        <button class="primary" onClick={close}>
          {t('Zpět na mapu', 'Back to map')}
        </button>
      </div>
    </Modal>
  )
}
