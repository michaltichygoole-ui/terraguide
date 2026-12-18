import { useEffect, useRef, useState } from 'preact/hooks'
import { CalendarDays, BookOpen, Map, Footprints, MapPinned, ChevronRight, Landmark } from 'lucide'
import { Icon, Modal, Select, Toggle, uiText } from './ui'
import { type Config, type Scene, type Lang, type Item } from './data'
import { Interests, selectionOf, type Patch } from './Preferences'
import { ServiceControls } from './Nearby'
import {
  defaultTripSettings,
  runTrip,
  describeDay,
  omissionReason,
  type OpeningHours,
  type TripSettings,
} from './trip'
import { SearchField } from './Editor'
import { local } from './destinations'
import type { Place } from './search'
import type { Coord } from './geo'
type Props = {
  list: Item[]
  c: Config
  lang: Lang
  places: Place[]
  choose: (place: Place) => void
  scene: Scene
  busy: boolean
  close: () => void
  patch: Patch
  guide: () => void
  nearby: () => void
}
const point = (i: Item): Coord => [i.lon, i.lat]
function clock(value: string, minutes: number) {
  const [h, m] = value.split(':').map(Number),
    time = h * 60 + m + Math.round(minutes)
  return (
    String(Math.floor(time / 60) % 24).padStart(2, '0') +
    ':' +
    String(time % 60).padStart(2, '0') +
    (time >= 1440 ? ' +1' : '')
  )
}
function dateLabel(date: string | undefined, index: number, lang: Lang) {
  if (!date) return ''
  const day = new Date(date + 'T12:00Z')
  day.setUTCDate(day.getUTCDate() + index)
  return (
    ' · ' +
    day.toLocaleDateString(lang, { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'UTC' })
  )
}
const everyDay = [1, 2, 3, 4, 5, 6, 7]

function HoursEditor({
  list,
  lang,
  trip,
  edit,
}: Pick<Props, 'list' | 'lang'> & {
  trip: TripSettings
  edit: (change: Partial<TripSettings>) => void
}) {
  const t = uiText(lang)
  const hours = trip.openingHours ?? {}
  const names = t('Po Út St Čt Pá So Ne', 'Mon Tue Wed Thu Fri Sat Sun').split(' ')
  const known = list.filter((item) => hours[item.id])
  const add = t('Vybrat místo', 'Choose a stop')
  function update(id: string, value?: OpeningHours) {
    const next = { ...hours }
    if (value) next[id] = value
    else delete next[id]
    edit({ openingHours: next })
  }
  return (
    <details class="planextras">
      <summary>
        {t('Otevírací doba míst', 'Opening hours')} · {known.length}/{list.length}
      </summary>
      <div class="prefcontent">
        <small>
          {t(
            'Zadejte ověřené místní časy. U ostatních míst je otevírací doba neznámá a plán ji nezohlední.',
            'Enter verified local times. Other stops have unknown hours and are scheduled without this constraint.',
          )}
        </small>
        {!trip.startDate && (
          <small>
            {t(
              'Pro výběr dnů v týdnu vyplňte první den výletu v části Čas, zastávky a ubytování.',
              'To choose weekdays, enter a start date under Schedule, stops and accommodation.',
            )}
          </small>
        )}
        {known.map(({ id, name, number }) => {
          const value = hours[id]
          const days = value.weekdays ?? everyDay
          const toggle = (day: number) => {
            const selected = days.includes(day) ? days.filter((n) => n !== day) : [...days, day]
            update(id, { ...value, weekdays: selected.length === 7 ? undefined : selected })
          }
          return (
            <div class="prefcontent" key={id} role="group" aria-label={name}>
              <div class="split">
                <strong>
                  {number} · {name}
                </strong>
                <button class="link" type="button" onClick={() => update(id)}>
                  {t('Odebrat', 'Remove')}
                </button>
              </div>
              <div class="twofields" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                {(['open', 'close'] as const).map((field) => (
                  <label>
                    {field === 'open' ? t('Otevírá', 'Opens') : t('Zavírá', 'Closes')}
                    <input
                      type="time"
                      required
                      value={value[field]}
                      onChange={(e) => update(id, { ...value, [field]: e.currentTarget.value })}
                    />
                  </label>
                ))}
              </div>
              {value.open && value.close && value.close < value.open && (
                <small>{t('Zavírá následující den.', 'Closes the next day.')}</small>
              )}
              {(trip.startDate || value.weekdays) && (
                <div class="interests" role="group" aria-label={t('Otevřeno ve dnech', 'Open on')}>
                  {everyDay.map((day) => (
                    <button type="button" aria-pressed={days.includes(day)} onClick={() => toggle(day)}>
                      {names[day - 1]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
        {known.length < list.length && (
          <Select
            value=""
            label={add}
            onChange={(id) => {
              if (id) update(id, { open: '', close: '' })
            }}
          >
            <option value="">{add}</option>
            {list
              .filter((item) => !hours[item.id])
              .map((item) => (
                <option value={item.id}>
                  {item.number} · {item.name}
                </option>
              ))}
          </Select>
        )}
      </div>
    </details>
  )
}
function TripResults({ c, lang, patch, guide, close, nearby, revise }: Props & { revise: () => void }) {
  const t = uiText(lang),
    plan = c.itinerary!,
    trip = c.trip!
  const missing = plan.omitted
  return (
    <div class="modbody trip-summary">
      <div class="split">
        <h3>
          {local(c.place, lang)} · {plan.days.reduce((n, d) => n + d.items.length, 0)}{' '}
          {t('zastávek', 'stops')}
        </h3>
        <button class="link" onClick={revise}>
          {t('Upravit plán', 'Edit plan')}
        </button>
      </div>
      <small>
        {plan.network
          ? t(
              'Odhad podle dostupných pěších cest OSM. Ověřte průchodnost i otevírací dobu jednotlivých míst.',
              'Estimated from available OSM paths. Check access and opening hours.',
            )
          : t(
              'Pěší síť není dostupná. Pořadí vychází ze vzdušných vzdáleností. Skutečný denní limit nelze ověřit.',
              'Walking network unavailable. The order uses straight-line distances. The actual walking limit cannot be verified.',
            )}{' '}
        {plan.date}
      </small>
      {plan.days.map((d, i) => (
        <div class="day-card">
          <div class="split">
            <h3>
              {t('Den', 'Day')} {i + 1}
              {dateLabel(trip.startDate, i, lang)}
            </h3>
            {!!d.tracks.length && (
              <button
                class="link"
                onClick={() => {
                  patch({ activeDay: i + 1 })
                  close()
                }}
              >
                <Icon i={Map} s={15} />
                {t('Trasa dne', 'Day route')}
              </button>
            )}
          </div>
          <p>{describeDay(d, lang)}</p>
          {d.items.map((it, n) => (
            <div class="trip-stop">
              <time>{clock(trip.startTime || '09:00', d.arrivals[n])}</time>
              <b>{it.number}</b>
              <div>
                {it.name}
                {trip.openingHours?.[it.id] && (
                  <div>
                    {trip.openingHours[it.id].open}–{trip.openingHours[it.id].close}
                    {!!d.waits?.[n] && ' · ' + t('čekání ', 'wait ') + d.waits[n] + ' min'}
                  </div>
                )}
              </div>
              <small>{d.visits[n]} min</small>
            </div>
          ))}
        </div>
      ))}
      {!!missing.length && (
        <details
          class="scorecard"
          open={missing.some((p) => p.required) || !plan.days.some((d) => d.items.length)}
        >
          <summary>
            {t('Nezařazená místa', 'Unscheduled stops')} · {missing.length}
          </summary>
          {missing.map((it) => (
            <small>
              {it.required ? '★ ' : ''}
              {it.name} — {omissionReason(plan.reasons[it.id], lang)}
            </small>
          ))}
          <small>
            {t(
              'Zkuste přidat den, změnit délku návštěvy nebo upravit výchozí bod.',
              'Try adding a day, changing a visit duration or moving the start.',
            )}
          </small>
        </details>
      )}
      <button class="link" onClick={nearby}>
        <Icon i={MapPinned} />
        {t('Služby poblíž trasy', 'Services near the route')}
      </button>
      <div class="split">
        <button
          class="secondary"
          onClick={() => {
            patch({ activeDay: undefined })
            close()
          }}
        >
          <Icon i={Map} />
          {t('Mapa', 'Map')}
        </button>
        <button class="primary" onClick={guide}>
          <Icon i={BookOpen} />
          {t('Průvodce PDF', 'PDF guide')}
        </button>
      </div>
      <button
        class="link"
        onClick={() => {
          patch({ itinerary: undefined, trip: undefined, activeDay: undefined })
          close()
        }}
      >
        {t('Odebrat plán výletu', 'Remove trip plan')}
      </button>
    </div>
  )
}
export function Planner(props: Props) {
  const { c, lang, places, choose, scene, busy, close, patch } = props,
    t = uiText(lang)
  const [configure, form] = useState(!c.itinerary)
  const [trip, settings] = useState<TripSettings>(
    c.trip || { ...defaultTripSettings, avoidSteps: selectionOf(c).profiles.includes('accessible') },
  )
  const [progress, setProgress] = useState(''),
    [error, warn] = useState('')
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])
  const edit = (change: Partial<TripSettings>) => settings((prev) => ({ ...prev, ...change }))
  const title = t('Naplánovat výlet', 'Plan a trip')
  const list = props.list
  const entered = list.flatMap(({ id }) =>
    trip.openingHours?.[id] ? [[id, trip.openingHours[id]] as const] : [],
  )
  const hoursError = entered.some(([, h]) => h.weekdays && !trip.startDate)
    ? t(
        'Zadejte první den výletu nebo zvolte všechny dny v týdnu.',
        'Enter a start date or select all weekdays.',
      )
    : entered.some(([, h]) => !h.open || !h.close || h.open === h.close || h.weekdays?.length === 0)
      ? t(
          'Doplňte různé časy otevření a zavření a alespoň jeden den.',
          'Enter distinct opening and closing times and select at least one weekday.',
        )
      : ''
  const update: Patch = (v) => {
    patch(v)
    if (v.selection) {
      const p = v.selection.profiles
      if (p.includes('accessible')) edit({ avoidSteps: true })
    }
  }
  const options = [60, 120, 240, 300, 480, 600, 720]
  const number = (
    key: 'days' | 'dayMinutes' | 'maxKm' | 'breakMinutes' | 'speed' | 'photoMinutes' | 'reserveMinutes',
    label: string,
    min: number,
    max: number,
    step = 1,
  ) => (
    <label>
      {label}
      <input
        type="number"
        required
        min={min}
        max={max}
        step={step}
        value={trip[key] ?? 0}
        onChange={(e) => edit({ [key]: Number(e.currentTarget.value) })}
      />
    </label>
  )
  const selectPoint = (key: 'start' | 'end', label: string) => {
    const selected = trip[key]
    const current = selected?.join(',')
    const known = [
      { name: t('Střed mapy', 'Map centre'), coords: [c.view.lon, c.view.lat] as Coord },
      ...list.map((i) => ({ coords: point(i), name: i.name })),
    ]
    return (
      <label>
        {label}
        <Select
          value={current ?? ''}
          label={label}
          onChange={(v) => edit({ [key]: v ? v.split(',').map(Number) : undefined })}
        >
          <option value="">
            {key === 'start' ? t('První místo', 'First stop') : t('Poslední místo', 'Last stop')}
          </option>
          {current && !known.some((k) => k.coords.join(',') === current) && (
            <option value={current}>
              {selected?.[1].toFixed(4)}, {selected?.[0].toFixed(4)}
            </option>
          )}
          {known.map((x) => (
            <option value={x.coords.join(',')}>{x.name}</option>
          ))}
        </Select>
      </label>
    )
  }
  async function calculate() {
    warn('')
    const ctl = new AbortController()
    abort.current = ctl
    setProgress(t('Připravuji výpočet…', 'Preparing…'))
    try {
      const request = { ...trip, openingHours: entered.length ? Object.fromEntries(entered) : undefined }
      const result = await runTrip(list, request, scene.reg?.id, ctl.signal, (n, m) =>
        setProgress(n + ' / ' + m),
      )
      if (!ctl.signal.aborted) {
        patch({
          trip: request,
          itinerary: { ...result, selection: list, view: c.view },
          activeDay: undefined,
        })
        form(false)
        document.querySelector('dialog[open]')?.scrollTo(0, 0)
      }
    } catch {
      if (!ctl.signal.aborted)
        warn(
          t(
            'Výpočet selhal. Zkontrolujte hodnoty a zkuste výlet naplánovat znovu.',
            'Could not calculate the trip. Check your settings and try again.',
          ),
        )
    } finally {
      setProgress('')
    }
  }
  return (
    <Modal title={title} lang={lang} close={close}>
      {c.itinerary && c.trip && !configure ? (
        <TripResults {...props} revise={() => form(true)} />
      ) : (
        <form
          class="modbody planner"
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy && list.length && !progress && !hoursError) void calculate()
          }}
        >
          <fieldset disabled={!!progress}>
            <div>
              <div class="fieldtitle">
                <span>{t('Kam jedete?', 'Where are you going?')}</span>
                <small>
                  {list.length} {t('míst', 'sights')}
                </small>
              </div>
              <SearchField
                {...{ c, lang, places }}
                choose={(p) => {
                  choose(p)
                  edit({ start: undefined, end: undefined, openingHours: undefined })
                }}
              />
            </div>
            <div>
              <div class="fieldtitle">
                {t('Co vás zajímá?', 'What interests you?')}
                <Icon i={Landmark} />
              </div>
              <Interests c={c} lang={lang} patch={update} />
            </div>
            <div>
              <div class="fieldtitle">
                {t('Kolik máte času na návštěvu?', 'How much time do you have?')}
                <Icon i={CalendarDays} />
              </div>
              <div class="twofields">
                {number('days', t('Počet dní', 'Days'), 1, 14)}
                <label>
                  {t('Čas denně', 'Daily time')}
                  <Select
                    label={t('Čas denně', 'Daily time')}
                    value={options.includes(trip.dayMinutes) ? trip.dayMinutes : 'custom'}
                    onChange={(v) =>
                      edit({
                        dayMinutes: v === 'custom' ? 450 : +v,
                        breakMinutes: +v <= 120 ? 0 : trip.breakMinutes,
                      })
                    }
                  >
                    {options.map((n) => (
                      <option value={n}>
                        {n / 60} h
                        {n === 300
                          ? t(' · půl dne', ' · half day')
                          : n === 480
                            ? t(' · celý den', ' · full day')
                            : ''}
                      </option>
                    ))}
                    <option value="custom">{t('Vlastní', 'Custom')}</option>
                  </Select>
                </label>
              </div>
            </div>
            {!options.includes(trip.dayMinutes) &&
              number('dayMinutes', t('Minut denně', 'Minutes per day'), 1, 1440)}
            <div class="twofields">
              {number('maxKm', t('Limit km za den', 'Daily limit (km)'), 0.1, 200, 0.1)}
              {number('speed', t('Chůze (km/h)', 'Pace (km/h)'), 0.5, 12, 0.1)}
            </div>
            <details class="planextras">
              <summary>{t('Čas, zastávky a ubytování', 'Schedule, stops and accommodation')}</summary>
              <div class="prefcontent">
                <div class="twofields">
                  <label>
                    {t('První den', 'Start date')}
                    <input
                      type="date"
                      value={trip.startDate ?? ''}
                      onChange={(e) => edit({ startDate: e.currentTarget.value || undefined })}
                    />
                  </label>
                  <label>
                    {t('Začátek dne', 'Start time')}
                    <input
                      type="time"
                      required
                      value={trip.startTime || '09:00'}
                      onChange={(e) => edit({ startTime: e.currentTarget.value })}
                    />
                  </label>
                  {number('breakMinutes', t('Pauza denně (min)', 'Daily break (min)'), 0, 1440)}
                  {number('reserveMinutes', t('Rezerva (min)', 'Buffer (min)'), 0, 1440)}
                </div>
                {number('photoMinutes', t('Focení na zastávku (min)', 'Photos per stop (min)'), 0, 1440)}
                {selectPoint('start', t('Start nebo ubytování', 'Start or accommodation'))}
                <small>
                  {t(
                    'Vlastní ubytování můžete nejdřív přidat do mapy jako bod.',
                    'You can add your accommodation as a point on the map first.',
                  )}
                </small>
                <Toggle
                  active={!!trip.roundTrip}
                  action={() => edit({ roundTrip: !trip.roundTrip })}
                  label={t('Návrat na začátek', 'Return to start')}
                />
                {!trip.roundTrip && selectPoint('end', t('Konec dne', 'End of day'))}
                <Toggle
                  active={!!trip.avoidSteps}
                  action={() => edit({ avoidSteps: !trip.avoidSteps })}
                  label={t('Vynechat značené schody', 'Avoid mapped steps')}
                />
                <small>
                  {t(
                    'Schůdnost a bezbariérový přístup nelze zaručit.',
                    'Accessible passage cannot be guaranteed.',
                  )}
                </small>
              </div>
            </details>
            <HoursEditor {...{ list, lang, trip, edit }} />
            {hoursError && <p role="alert">{hoursError}</p>}
            <div>
              <div class="fieldtitle">
                {t('Co potřebujete cestou?', 'What will you need?')}
                <Icon i={Footprints} />
              </div>
              <ServiceControls {...{ c, lang, patch }} />
            </div>
            <small>
              {t(
                'Doba návštěv je orientační. U vybraných míst můžete upravit čas a určit povinné zastávky. Otevírací dobu ověřte před cestou.',
                'Visit times are estimates. Edit individual sights to set durations and required stops. Check opening hours before leaving.',
              )}
            </small>
          </fieldset>
          {!busy && !list.length && (
            <p role="alert">
              {t('Zvolte širší výřez nebo zapněte památky.', 'Expand the area or turn on sights.')}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {progress ? (
            <button class="secondary" type="button" onClick={() => abort.current?.abort()}>
              {progress} · {t('Zrušit', 'Cancel')}
            </button>
          ) : (
            <button class="primary" type="submit" disabled={busy || !list.length || !!hoursError}>
              {t('Sestavit itinerář', 'Build itinerary')}
              <Icon i={ChevronRight} s={17} />
            </button>
          )}
        </form>
      )}
    </Modal>
  )
}
