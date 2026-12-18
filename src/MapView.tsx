import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { TargetedPointerEvent } from 'preact'
import {
  LocateFixed,
  Plus,
  Minus,
  Maximize2,
  Minimize2,
  Scan,
  MapPinPlus,
  Route,
  Focus,
  Radar,
  X,
} from 'lucide'
import { Button, Icon, uiText } from './ui'
import { type Config, type Scene, type Region, type Lang, type Item, loadScene, regionFor } from './data'
import { projection, clamp, boundsView, type Coord, type View } from './geo'
import { type Hit, draw, artworks } from './draw'
import { useTrails } from './trails'
import { contourInterval } from './contours'
type Mode = 'point' | 'bbox' | 'label' | ''
type Gesture = {
  x: number
  y: number
  dist?: number
  cx?: number
  cy?: number
  box?: number[]
  pinch?: number
}
type Props = {
  c: Config
  lang: Lang
  scene: Scene
  regions: Region[]
  list: Item[]
  extras: Item[]
  setScene: (v: Scene) => void
  select: (i: Item | null) => void
  item: Item | null
  move: (v: View) => void
  panel: boolean
  fullscreen: boolean
  full: () => void
  gps: () => void
  fit: () => void
  gpx: () => void
  nearby: () => void
  toggleHiking: () => void
  mode: Mode
  setMode: (m: Mode) => void
  add: (pt: Coord) => void
  offset: (id: string, delta: Coord) => void
  setBusy: (b: boolean) => void
}
export function MapView({
  c,
  lang,
  scene,
  regions,
  list,
  extras,
  setScene,
  item,
  select,
  move,
  panel,
  fullscreen,
  full,
  gps,
  fit,
  gpx,
  nearby,
  toggleHiking,
  mode,
  setMode,
  add,
  offset,
  setBusy,
}: Props) {
  const t = uiText(lang),
    canvas = useRef<HTMLCanvasElement>(null),
    hits = useRef<Hit[]>([])
  const [size, resize] = useState([innerWidth, innerHeight - 68]),
    [ready, readySet] = useState(false),
    [progress, tick] = useState(''),
    [box, setBox] = useState<number[]>([])
  const [width, height] = size
  const mobile = width <= 760
  const p = useMemo(
    () =>
      projection(
        c.view,
        width,
        height,
        !mobile && panel && !fullscreen ? Math.min(382, Math.max(343, width * 0.37)) : 0,
        mobile ? (fullscreen ? 35 : 95) : 0,
        false,
        regionFor(c.view, regions)?.bounding_box,
      ),
    [c.view, width, height, panel, fullscreen, regions],
  )
  const hiking = c.layers.includes('hiking')
  // A fractional supersample on a 1× display resamples labels a second time.
  const dpr = clamp(devicePixelRatio, 1, 2.6)
  const { frame, online, retry } = useTrails(p, hiking && regions.length > 0, dpr)
  const showContours = c.layers.includes('contours') && scene.reg?.id === 'krkonose'
  const gesture = useRef<Gesture | null>(null),
    touch = useRef(new Map<number, Coord>())
  useEffect(() => {
    const el = canvas.current!
    const observer = new ResizeObserver(([e]) => resize([e.contentRect.width, e.contentRect.height]))
    observer.observe(el.parentElement!)
    Promise.all([document.fonts.ready, artworks()]).then(() => readySet(true))
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!regions.length || !width || !height) return
    const ctl = new AbortController()
    setBusy(true)
    const timer = setTimeout(() => {
      loadScene(c.view, regions, p, ctl.signal, (n, m) => tick(n + '/' + m))
        .then((sc) => {
          if (ctl.signal.aborted) return
          setScene(sc)
          tick('')
          setBusy(false)
        })
        .catch(() => {
          if (!ctl.signal.aborted) {
            setScene({ tiles: [], missed: 1, online: true })
            tick('')
            setBusy(false)
          }
        })
    }, 95)
    return () => {
      clearTimeout(timer)
      ctl.abort()
    }
  }, [regions, p])
  useEffect(() => {
    const el = canvas.current!
    if (!width || !height) return
    el.width = Math.round(width * dpr)
    el.height = Math.round(height * dpr)
    hits.current = draw(el, dpr, c, scene, p, list, extras, false, item?.id, frame)
    if (!gesture.current) el.style.transform = ''
  }, [c, scene, ready, p, item, list, extras, frame, online, dpr])
  const zoom = (factor: number, x = p.cx, y = p.cy) => {
    const radius = clamp(c.view.radius * factor, 100, 100000)
    const [lon, lat] = p.unproject(
      x + ((p.cx - x) * radius) / c.view.radius,
      y + ((p.cy - y) * radius) / c.view.radius,
    )
    move({ lon, lat, radius })
  }
  useEffect(() => {
    const el = canvas.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (gesture.current) return
      zoom(Math.exp(clamp(e.deltaY * 0.0018, -0.4, 0.4)), e.offsetX, e.offsetY)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [p])
  const at = (x: number, y: number) =>
    hits.current.find((m) => Math.abs(m.x - x) <= m.w / 2 && Math.abs(m.y - y) <= m.h / 2)?.item
  type Event = TargetedPointerEvent<HTMLCanvasElement>
  function down(e: Event) {
    if (e.button !== 0) return
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const x = e.offsetX,
      y = e.offsetY
    touch.current.set(e.pointerId, [x, y])
    if (touch.current.size === 1) gesture.current = { x, y }
    if (touch.current.size === 2) {
      const [[a, b], [u, v]] = [...touch.current.values()]
      gesture.current = { x: (a + u) / 2, y: (b + v) / 2, dist: Math.hypot(u - a, v - b) }
    }
  }
  function drag(e: Event) {
    const g = gesture.current,
      x = e.offsetX,
      y = e.offsetY,
      el = e.currentTarget
    el.style.cursor = mode ? 'crosshair' : g ? 'grabbing' : at(x, y) ? 'pointer' : 'grab'
    if (!g || !touch.current.has(e.pointerId)) return
    touch.current.set(e.pointerId, [x, y])
    if (g.dist && touch.current.size >= 2) {
      const [[a, b], [u, v]] = [...touch.current.values()]
      g.pinch = clamp(Math.hypot(a - u, b - v) / g.dist, 0.25, 5)
      el.style.transformOrigin = g.x + 'px ' + g.y + 'px'
      el.style.transform = 'scale(' + g.pinch + ')'
      return
    }
    // Client coordinates remain stable while a translated canvas follows the finger.
    const dx = e.clientX - g.x,
      dy = e.clientY - el.parentElement!.getBoundingClientRect().top - g.y
    if (mode === 'bbox') {
      g.box = [Math.min(g.x, x), Math.min(g.y, y), Math.abs(x - g.x), Math.abs(y - g.y)]
      setBox(g.box)
    } else if (!mode) {
      g.cx = dx
      g.cy = dy
      el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'
    }
  }
  function up(e: Event, cancel = false) {
    const g = gesture.current,
      x = e.offsetX,
      y = e.offsetY
    touch.current.delete(e.pointerId)
    if (!g) return
    gesture.current = null
    setBox([])
    e.currentTarget.style.transform = ''
    if (cancel) return
    if (g.dist) {
      zoom(1 / (g.pinch || 1), g.x, g.y)
      return
    }
    if (mode === 'point') {
      add(p.unproject(x, y))
      setMode('')
      return
    }
    if (mode === 'label' && item) {
      const [a, b] = p.project(item.lon, item.lat)
      offset(item.id, [clamp(Math.round(x - a), -300, 300), clamp(Math.round(y - b), -300, 300)])
      setMode('')
      return
    }
    if (mode === 'bbox') {
      if (g.box && g.box[2] > 10 && g.box[3] > 10) {
        const [l, h, w, j] = g.box
        move(boundsView([...p.unproject(l, h + j), ...p.unproject(l + w, h)]))
        setMode('')
      }
      return
    }
    if (Math.abs(g.cx || 0) + Math.abs(g.cy || 0) > 4) {
      const [lon, lat] = p.unproject(p.cx - (g.cx || 0), p.cy - (g.cy || 0))
      move({ ...c.view, lon, lat })
    } else select(at(x, y) || null)
  }
  function keyboard(k: string) {
    const delta: Record<string, Coord> = {
      ArrowDown: [0, 80],
      ArrowUp: [0, -80],
      ArrowLeft: [-80, 0],
      ArrowRight: [80, 0],
    }
    if (delta[k]) {
      const [lon, lat] = p.unproject(p.cx + delta[k][0], p.cy + delta[k][1])
      move({ ...c.view, lon, lat })
    } else if (k === '+' || k === '=') zoom(0.72)
    else if (k === '-') zoom(1.38)
    else if (k === 'Escape') {
      setMode('')
      select(null)
    }
  }
  return (
    <div class={'surface ' + (mode ? 'picking' : '')}>
      <canvas
        tabIndex={0}
        role="img"
        aria-label={t(
          'Turistická mapa, přesouvání šipkami, přiblížení plus a minus',
          'Tourist map, pan with arrows and zoom with plus or minus',
        )}
        ref={canvas}
        onKeyDown={(e) => keyboard(e.key)}
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={(e) => up(e)}
        onPointerCancel={(e) => up(e, true)}
        onDblClick={(e) => zoom(0.6, e.offsetX, e.offsetY)}
      />
      {box.length === 4 && (
        <div class="box" style={{ left: box[0], top: box[1], width: box[2], height: box[3] }} />
      )}
      <div class="mapcontrols">
        <button
          class="north glass"
          onClick={fit}
          title={t('Zpět na destinaci', 'Return to destination')}
          aria-label={t('Zpět na destinaci', 'Return to destination')}
        >
          <svg viewBox="0 0 42 46" width="38" height="42" aria-hidden="true">
            <text x="21" y="10" text-anchor="middle" font-size="10" font-weight="800" fill="currentColor">
              N
            </text>
            <path d="M21 13L13 39L21 33Z" fill="#d55c3b" />
            <path d="M21 13L29 39L21 33Z" fill="#7d3527" />
          </svg>
        </button>
        <div class="glass zoom">
          <Button i={Plus} size={22} label={t('Přiblížit', 'Zoom in')} action={() => zoom(0.67)} />
          <Button i={Minus} size={22} label={t('Oddálit', 'Zoom out')} action={() => zoom(1.5)} />
        </div>
        <div class="glass zoom">
          <Button i={LocateFixed} label={t('Moje poloha', 'My location')} action={gps} />
          <Button i={Focus} label={t('Vycentrovat', 'Recenter')} action={fit} />
        </div>
        {(!panel || fullscreen) && (
          <button
            type="button"
            class="glass icon trail-toggle"
            role="switch"
            aria-checked={hiking}
            title={t('Turistické trasy', 'Hiking trails')}
            aria-label={t('Turistické trasy', 'Hiking trails')}
            onClick={toggleHiking}
          >
            <Icon i={Route} s={21} />
          </button>
        )}
        <Button
          cls="glass"
          i={fullscreen ? Minimize2 : Maximize2}
          action={full}
          label={
            fullscreen ? t('Zavřít celou obrazovku', 'Exit full screen') : t('Celá obrazovka', 'Full screen')
          }
        />
      </div>
      {mode ? (
        <button class="tools glass notice" onClick={() => setMode('')}>
          <Icon i={mode === 'bbox' ? Scan : MapPinPlus} />
          {mode === 'point'
            ? t('Klikněte do mapy', 'Click the map')
            : mode === 'bbox'
              ? t('Tažením vyberte výřez', 'Drag to select area')
              : t('Vyberte polohu popisku', 'Choose a label position')}
          <Icon i={X} />
        </button>
      ) : (
        <div class="tools glass">
          <button
            class="near-tool"
            aria-label={t('Co je poblíž?', 'What’s nearby?')}
            title={t('Co je poblíž?', 'What’s nearby?')}
            onClick={nearby}
          >
            <Icon i={Radar} />
            <span>{t('Poblíž', 'Nearby')}</span>
          </button>
          <button onClick={() => setMode('point')}>
            <Icon i={MapPinPlus} />
            {t('Přidat bod', 'Add point')}
          </button>
          <button onClick={() => setMode('bbox')}>
            <Icon i={Scan} />
            {t('Vybrat oblast', 'Select area')}
          </button>
          <button onClick={gpx}>
            <Icon i={Route} />
            GPX
          </button>
        </div>
      )}
      {(!scene.tiles.length || progress || scene.missed > 0) && (
        <div class="load glass" role="status">
          {progress || !scene.missed ? (
            <>
              <i class="spin" />
              {t('Načítám mapu', 'Loading map')} {progress}
            </>
          ) : (
            <>
              {t('Část dat se nenačetla.', 'Some map data is missing.')}{' '}
              <button onClick={() => move({ ...c.view })}>{t('Opakovat', 'Retry')}</button>
            </>
          )}
        </div>
      )}
      {hiking && (!online || (!frame?.loading && !!frame?.missing.length)) && (
        <div class="trail-warning glass" aria-live="polite">
          {frame?.tiles.length
            ? t('Část turistických tras chybí.', 'Some trail tiles are missing.')
            : scene.hiking
              ? t('Zobrazuji místní turistické trasy.', 'Showing local trails.')
              : t('Turistické trasy nejsou dostupné.', 'Hiking trails are unavailable.')}
          {online && <button onClick={retry}>{t('Opakovat', 'Retry')}</button>}
        </div>
      )}
      <div
        class="credits"
        data-trails={
          !hiking
            ? 'off'
            : !online
              ? 'offline'
              : !frame || frame.loading
                ? 'loading'
                : frame.missing.length
                  ? 'partial'
                  : 'ready'
        }
      >
        {hiking && 'Map data: '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
          © OpenStreetMap contributors
        </a>
        {hiking && (
          <>
            {' | Trails: '}
            <a href="https://hiking.waymarkedtrails.org/" target="_blank" rel="noopener">
              © Waymarked Trails
            </a>{' '}
            <a href="https://creativecommons.org/licenses/by-sa/3.0/de/" target="_blank" rel="noopener">
              (CC BY-SA 3.0)
            </a>
          </>
        )}
        {showContours && (
          <>
            {' '}
            ·{' '}
            <a
              href="https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM"
              target="_blank"
              rel="noopener"
            >
              Copernicus DEM GLO-30
            </a>{' '}
            · {contourInterval(p)} m
          </>
        )}
        {' · '}
        <a href="https://openmaptiles.org/" target="_blank" rel="noopener">
          © OpenMapTiles
        </a>{' '}
        ·{' '}
        <a href="https://openfreemap.org/" target="_blank" rel="noopener">
          OpenFreeMap
        </a>
        {scene.transport && c.layers.includes('transit') && (
          <>
            {' '}
            ·{' '}
            <a href="https://pid.cz/o-systemu/opendata/" target="_blank" rel="noopener">
              ROPID · PID GTFS {t('(úprava)', '(modified)')} CC BY 4.0
            </a>
          </>
        )}
      </div>
    </div>
  )
}
