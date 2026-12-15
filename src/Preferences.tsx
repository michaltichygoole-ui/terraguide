import { useState } from 'preact/hooks'
import { Pin, PinOff, Heart, SlidersHorizontal, ChevronDown, PencilLine, MapPin, RotateCcw } from 'lucide'
import { Button, Icon, Select, Toggle, uiText } from './ui'
import { type Lang, type Config, type Item, type Edit } from './data'
import {
  profiles,
  levels,
  densities,
  defaultSelection,
  thresholds,
  levelCounts,
  type Selection,
  type Profile,
  type Density,
} from './ranking'
import { visitDuration } from './trip'

export type Patch = (patch: Partial<Config>) => void
type Props = { c: Config; lang: Lang; patch: Patch }
export const selectionOf = (c: Config) => c.selection ?? defaultSelection

export function togglePin(c: Config, patch: Patch, id: string) {
  const selection = selectionOf(c),
    p = selection.pinned
  patch({
    selection: { ...selection, pinned: p.includes(id) ? p.filter((k) => k !== id) : [...p, id] },
    hidden: c.hidden.filter((k) => k !== id),
    ...(!c.layers.includes('sights') ? { layers: [...c.layers, 'sights'] } : {}),
  })
}
export function Interests({ c, lang, patch }: Props) {
  const t = uiText(lang),
    selection = selectionOf(c),
    chosen = selection.profiles
  function pick(key: Profile) {
    const prev = chosen.filter((k) => k !== 'universal')
    const keys =
      key === 'universal' ? [] : prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    patch({ selection: { ...selection, profiles: keys.length ? keys : ['universal'] } })
  }
  return (
    <div class="interests" role="group" aria-label={t('Profil cestovatele', 'Traveller profile')}>
      {(Object.keys(profiles) as Profile[]).map((key) => (
        <button type="button" aria-pressed={chosen.includes(key)} onClick={() => pick(key)}>
          {profiles[key][lang === 'cs' ? 0 : 1]}
        </button>
      ))}
    </div>
  )
}
export function Preferences({
  c,
  lang,
  patch,
  found,
  selected,
}: Props & { found: number; selected: number }) {
  const t = uiText(lang),
    sel = selectionOf(c),
    j = lang === 'cs' ? 0 : 1,
    update = (s: Partial<Selection>) => patch({ selection: { ...sel, ...s } })
  const [open, expand] = useState(false)
  const level = sel.level as keyof typeof levels
  return (
    <div class="prefbox">
      <button class="prefheading" aria-expanded={open} onClick={() => expand(!open)}>
        <Icon i={SlidersHorizontal} s={17} />
        <span>
          {t('Výběr míst', 'Sight selection')}
          <small>
            {levels[level][j]} · {selected} {t('z', 'of')} {found}
          </small>
        </span>
        <Icon i={ChevronDown} s={16} />
      </button>
      {open && (
        <div class="prefcontent">
          <label>
            {t('Turistická atraktivita', 'Tourist appeal')}
            <Select
              label={t('Turistická atraktivita', 'Tourist appeal')}
              value={sel.level}
              onChange={(v) =>
                patch({
                  selection: { ...sel, level: +v, threshold: undefined },
                  count: sel.density === 'custom' ? c.count : levelCounts[+v as keyof typeof levelCounts],
                })
              }
            >
              {([5, 4, 3, 2, 1] as const).map((n) => (
                <option value={n}>
                  {n} · {levels[n][j]}
                </option>
              ))}
            </Select>
          </label>
          <Toggle
            active={sel.strict}
            label={t('Přísně podle skóre', 'Strict score cutoff')}
            action={() => update({ strict: !sel.strict })}
          />
          {sel.strict ? (
            <label>
              {t('Minimální skóre', 'Minimum score')} · {sel.threshold ?? thresholds[level]}
              <input
                type="range"
                min="0"
                max="100"
                value={sel.threshold ?? thresholds[level]}
                onInput={(e) => update({ threshold: +e.currentTarget.value })}
              />
            </label>
          ) : (
            <small>
              {t(
                'Výběr mohou doplnit místní tipy pod hranicí skóre.',
                'Local picks may fill gaps below the score threshold.',
              )}
            </small>
          )}
          <label>
            {t('Hustota informací', 'Information density')}
            <Select
              label={t('Hustota informací', 'Information density')}
              value={sel.density}
              onChange={(v) =>
                patch({
                  selection: { ...sel, density: v as Density },
                  count: v === 'custom' ? c.count : v === 'max' ? 100 : levelCounts[level],
                })
              }
            >
              {(Object.keys(densities) as Density[]).map((k) => (
                <option value={k}>{densities[k][j]}</option>
              ))}
            </Select>
          </label>
          {sel.density === 'custom' && (
            <label>
              {t('Maximum míst', 'Maximum sights')} · {c.count}
              <input
                type="range"
                min={1}
                max={100}
                value={c.count}
                onInput={(e) => patch({ count: +e.currentTarget.value })}
              />
            </label>
          )}
          <Toggle
            active={sel.diversity}
            label={t('Rozmanitý výběr', 'Vary categories')}
            action={() => update({ diversity: !sel.diversity })}
          />
          <div class="fieldtitle">
            {t('Moje zájmy', 'My interests')}
            <Icon i={Heart} s={15} />
          </div>
          <Interests {...{ c, lang, patch }} />
          <button
            class="link"
            onClick={() => patch({ selection: { ...defaultSelection, pinned: sel.pinned }, count: 10 })}
          >
            <Icon i={RotateCcw} s={15} />
            {t('Výchozí nastavení výběru', 'Reset preferences')}
          </button>
        </div>
      )}
    </div>
  )
}
export function Catalogue({
  c,
  lang,
  patch,
  catalog,
  list,
  select,
}: Props & { catalog: Item[]; list: Item[]; select: (i: Item) => void }) {
  const [query, filter] = useState(''),
    [limit, more] = useState(25)
  const t = uiText(lang),
    pins = selectionOf(c).pinned
  const onMap = new Set(list.map((p) => p.id))
  const matches = catalog.filter(
    (i) => !onMap.has(i.id) && i.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <details class="catalogue">
      <summary>
        {t('Další a skrytá místa', 'Other and hidden sights')} ·{' '}
        {catalog.filter((i) => !onMap.has(i.id)).length}
      </summary>
      <input
        type="search"
        aria-label={t('Hledat v seznamu', 'Search catalogue')}
        placeholder={t('Hledat v seznamu', 'Search catalogue')}
        value={query}
        onInput={(e) => {
          filter(e.currentTarget.value)
          more(25)
        }}
      />
      {matches.slice(0, limit).map((i) => (
        <div class="pickrow">
          <button onClick={() => select(i)}>
            <span>
              {i.name}
              {c.hidden.includes(i.id) && <small> · {t('Skryté', 'Hidden')}</small>}
            </span>
            <b>{i.rating?.score}</b>
          </button>
          <Button
            i={pins.includes(i.id) ? PinOff : Pin}
            label={t('Připnout na mapu', 'Pin on map') + ' · ' + i.name}
            action={() => togglePin(c, patch, i.id)}
          />
        </div>
      ))}
      {matches.length > limit && (
        <button class="link" onClick={() => more(limit + 50)}>
          {t('Zobrazit další', 'Show more')}
        </button>
      )}
    </details>
  )
}
export function ItemControls({
  item,
  c,
  lang,
  patch,
  close,
  nearby,
}: Props & { item: Item; close: () => void; nearby: () => void }) {
  const t = uiText(lang),
    r = item.rating,
    pinned = selectionOf(c).pinned.includes(item.id)
  const [editing, edit] = useState(false)
  const prepared = c.edits?.[item.id]
  const editable = !!r || item.type === 'user' || !!item.number
  return (
    <>
      {item.altName && <small>{item.altName}</small>}
      {item.note && <p class="user-note">{item.note}</p>}
      {r && (
        <details class="scorecard">
          <summary>
            <b>TerraGuide Score · {r.score}/100</b>
            {r.local && <span>{t('Místní tip', 'Local pick')}</span>}
          </summary>
          <p>
            {t('Základ', 'General')} {r.base} · {t('Úplnost', 'Coverage')} {r.completeness}% ·{' '}
            {t('Důvěra', 'Confidence')} {r.confidence}%
          </p>
          {r.reasons.map((reason) => (
            <small>{reason}</small>
          ))}
          <small>
            {t(
              'Výpočet podle dostupných údajů a vašich zájmů. Nejde o uživatelskou recenzi.',
              'Calculated from available data and your interests. This is not a visitor review.',
            )}{' '}
            · {r.version}
          </small>
        </details>
      )}
      <div class="split item-buttons">
        {r && (
          <button
            class="secondary"
            onClick={() => {
              togglePin(c, patch, item.id)
              close()
            }}
          >
            <Icon i={pinned ? PinOff : Pin} s={16} />
            {pinned ? t('Odepnout', 'Unpin') : t('Připnout', 'Pin')}
          </button>
        )}
        <button class="secondary" onClick={nearby}>
          <Icon i={MapPin} s={16} />
          {t('Co je poblíž?', 'Nearby')}
        </button>
        {editable && (
          <button class="secondary" onClick={() => edit(!editing)}>
            <Icon i={PencilLine} s={16} />
            {t('Upravit', 'Edit')}
          </button>
        )}
      </div>
      {editing && (
        <form
          class="prefcontent"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            const result: Edit = { required: fd.has('required') }
            const name = String(fd.get('name')).trim(),
              note = String(fd.get('note')).trim()
            if (name && (name !== item.name || prepared?.name)) result.name = name
            if (note) result.note = note
            if (fd.get('minutes')) result.minutes = Number(fd.get('minutes'))
            if (fd.get('day')) result.day = Number(fd.get('day'))
            const sel = selectionOf(c)
            patch({
              edits: { ...c.edits, [item.id]: result },
              ...(r
                ? {
                    selection: { ...sel, pinned: [...new Set([...sel.pinned, item.id])] },
                    hidden: c.hidden.filter((k) => k !== item.id),
                  }
                : {}),
            })
            close()
          }}
        >
          <label>
            {t('Název místa', 'Place name')}
            <input name="name" required maxLength={120} value={item.name} />
          </label>
          <label>
            {t('Moje poznámka', 'My note')}
            <textarea name="note" maxLength={2000} value={item.note ?? ''} />
          </label>
          <div class="twofields">
            <label>
              {t('Návštěva (min)', 'Visit (min)')}
              <input
                name="minutes"
                type="number"
                min={1}
                max={1440}
                placeholder={String(visitDuration(item))}
                value={item.minutes ?? ''}
              />
            </label>
            <label>
              {t('Den výletu', 'Day')}
              <input
                name="day"
                type="number"
                min={1}
                max={14}
                placeholder={t('Libovolný', 'Any')}
                value={item.day ?? ''}
              />
            </label>
          </div>
          <label class="inlinecheck">
            <input name="required" type="checkbox" checked={!!item.required} />
            {t('Povinná zastávka', 'Required stop')}
          </label>
          <button class="primary">
            {r ? t('Uložit a připnout', 'Save and pin') : t('Uložit změny', 'Save changes')}
          </button>
          {prepared && (
            <button
              type="button"
              class="link"
              onClick={() => {
                const edits = { ...c.edits }
                delete edits[item.id]
                patch({ edits })
                close()
              }}
            >
              {t('Zrušit mé úpravy', 'Clear my edits')}
            </button>
          )}
        </form>
      )}
    </>
  )
}
