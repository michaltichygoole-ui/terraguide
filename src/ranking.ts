import type { Config, Item } from './data'
import { clamp, distance, merc, rad, world } from './geo'
import snapshot from './ranking-evidence.json'

export const profiles = {
  universal: ['Univerzální turista', 'General sightseeing'],
  history: ['Milovník historie', 'History'],
  photo: ['Fotograf', 'Photography'],
  hiking: ['Pěší turista', 'Hiking'],
  family: ['Rodina s dětmi', 'Family with children'],
  senior: ['Senior', 'Senior'],
  accessible: ['Bezbariérové cestování', 'Accessible travel'],
  food: ['Gastronomie', 'Food & drink'],
  seaside: ['Dovolená u moře', 'Seaside'],
  budget: ['Low-cost cestovatel', 'Budget travel'],
  romantic: ['Romantický výlet', 'Romantic getaway'],
  cycling: ['Cyklista', 'Cycling'],
  technical: ['Technické památky a doprava', 'Engineering & transport'],
} as const
export const densities = {
  minimal: ['Minimalistická', 'Minimal'],
  low: ['Nízká', 'Low'],
  auto: ['Automatická', 'Automatic'],
  high: ['Vysoká', 'High'],
  max: ['Maximální', 'Maximum'],
  custom: ['Vlastní', 'Custom'],
} as const
export const levels: Record<number, [string, string]> = {
  5: ['Musíte vidět', 'Must-see'],
  4: ['Doporučené', 'Recommended'],
  3: ['Zajímavosti', 'Highlights'],
  2: ['Objevování', 'Discovery'],
  1: ['Všechna místa', 'All places'],
}
export const thresholds: Record<number, number> = { 1: 0, 2: 30, 3: 50, 4: 70, 5: 85 }
export const levelCounts: Record<number, number> = { 1: 100, 2: 50, 3: 30, 4: 15, 5: 7 }
export type Profile = keyof typeof profiles
export type Density = keyof typeof densities
export type Selection = {
  level: number
  density: Density
  profiles: Profile[]
  pinned: string[]
  strict: boolean
  diversity: boolean
  threshold?: number
}
export const defaultSelection: Selection = {
  level: 4,
  density: 'auto',
  profiles: ['universal'],
  pinned: [],
  strict: false,
  diversity: true,
}
export function parseSelection(value: unknown): Selection {
  const s = value as Selection
  if (
    !s ||
    !Number.isInteger(s.level) ||
    !Object.hasOwn(levels, s.level) ||
    typeof s.density !== 'string' ||
    !Object.hasOwn(densities, s.density) ||
    typeof s.strict !== 'boolean' ||
    typeof s.diversity !== 'boolean' ||
    !Array.isArray(s.profiles) ||
    s.profiles.length > Object.keys(profiles).length ||
    !s.profiles.every((k) => typeof k === 'string' && Object.hasOwn(profiles, k)) ||
    !Array.isArray(s.pinned) ||
    s.pinned.length > 1000 ||
    !s.pinned.every(
      (id) =>
        typeof id === 'string' &&
        /^[a-z0-9+_.-]{1,128}$/i.test(id) &&
        !Object.hasOwn(Object.prototype, id) &&
        id !== 'prototype',
    ) ||
    (s.threshold !== undefined && (!Number.isFinite(s.threshold) || s.threshold < 0 || s.threshold > 100))
  )
    throw Error('Invalid TerraGuide selection')
  return {
    level: s.level,
    density: s.density,
    strict: s.strict,
    diversity: s.diversity,
    profiles: [...new Set(s.profiles)],
    pinned: [...new Set(s.pinned)],
    ...(s.threshold === undefined ? {} : { threshold: s.threshold }),
  }
}

export const weights = {
  international: 20,
  readership: 20,
  languages: 15,
  culture: 15,
  osm: 10,
  rarity: 10,
  interests: 10,
} as const
type Signals = Partial<Record<keyof typeof weights, number>>
export type Rating = {
  version: string
  score: number
  base: number
  completeness: number
  confidence: number
  reasons: string[]
  local: boolean
  signals: Signals
}
type Evidence = {
  languages: number
  views?: number
  aliases: string[]
  designations: string[]
}
const evidence: Readonly<Record<string, Evidence>> = snapshot.summary
const version = 'TG-1.0'
const general = Object.keys(weights).filter((k) => k !== 'interests') as (keyof Signals)[]
const percent = (n: number) => Math.round(clamp(n, 0, 100))

/** Normalize observed criteria, then shrink toward the prior as coverage falls.
 * A missing interest preference leaves the general score unchanged. */
export function combineSignals(signals: Signals, prior = 50) {
  let total = 0,
    coverage = 0,
    sum = 0
  for (const key of general) {
    const value = signals[key]
    if (value === undefined || !Number.isFinite(value)) continue
    const weight = weights[key]
    coverage += weight
    // Wikipedia language spread and readership are related. Keep full nominal
    // coverage but downweight language count when both have been measured.
    const adjusted = key === 'languages' && Number.isFinite(signals.readership) ? weight * 0.75 : weight
    sum += adjusted * clamp(value, 0, 100)
    total += adjusted
  }
  const regularizer = (90 - total) * 0.4
  const base = percent((sum + clamp(prior, 25, 70) * regularizer) / (total + regularizer))
  const score = Number.isFinite(signals.interests)
    ? percent((base * 90 + clamp(signals.interests!, 0, 100) * weights.interests) / 100)
    : base
  return {
    base,
    score,
    completeness: percent((coverage * 100) / 90),
    confidence: percent((total * 100) / 90),
  }
}

// The reference distribution uses complete series only. A recorded zero is valid.
const annual = Object.values(evidence)
  .flatMap((s) => (s.views === undefined ? [] : [s.views]))
  .sort((a, b) => a - b)
const p95 = annual[Math.floor(annual.length * 0.95)] || 1
export const readershipScore = (views: number) =>
  percent((100 * Math.log1p(Math.max(0, views))) / Math.log1p(p95))
const languagesScore = (n: number) => percent((100 * Math.log1p(n)) / Math.log1p(120))

const groupByType: Record<string, string> = {
  castle: 'history',
  ruins: 'archaeology',
  archaeological_site: 'archaeology',
  church: 'religion',
  place_of_worship: 'religion',
  memorial: 'history',
  monument: 'history',
  view: 'viewpoint',
  tower: 'viewpoint',
  park: 'garden',
  peak: 'nature',
  waterfall: 'nature',
  zoo: 'family',
  aquarium: 'family',
  amusement_park: 'family',
  playground: 'family',
  theatre: 'culture',
  artwork: 'culture',
  bridge: 'technical',
  street: 'street',
  restaurant: 'food',
  cafe: 'food',
  bakery: 'food',
}
// Refine broad icon families using the existing editorial descriptions.
const groupById: Record<string, string> = {
  Q729370: 'technical',
  Q732697: 'culture',
  Q1130137: 'culture',
  Q244816: 'architecture',
  Q421678: 'square',
  Q1630131: 'culture',
  Q2334312: 'architecture',
  Q12043334: 'culture',
  Q10285: 'archaeology',
  Q180212: 'archaeology',
  Q207808: 'archaeology',
  Q463400: 'square',
  Q187840: 'culture',
  Q461371: 'architecture',
  Q207870: 'architecture',
  Q327940: 'culture',
  Q209937: 'culture',
  Q493126: 'architecture',
  Q129143: 'square',
  Q180788: 'gallery',
  Q283196: 'technical',
  Q3082575: 'culture',
  Q1134652: 'culture',
  Q11259: 'square',
  Q11290: 'technical',
  Q11274: 'architecture',
  Q7013887: 'culture',
  w197843510: 'technical',
}
const group = (p: Item) => groupById[p.id] || groupByType[p.type] || p.type
const interests: Record<Profile, string[]> = {
  universal: [],
  history: ['history', 'religion', 'archaeology', 'museum', 'architecture'],
  photo: ['viewpoint', 'architecture', 'nature', 'beach', 'square', 'technical'],
  hiking: ['viewpoint', 'nature', 'garden'],
  family: ['family', 'garden', 'museum', 'beach'],
  senior: ['garden', 'square', 'museum', 'gallery'],
  accessible: [],
  food: ['food', 'marketplace'],
  seaside: ['beach', 'viewpoint', 'nature', 'harbour'],
  budget: ['garden', 'square', 'viewpoint', 'nature', 'street'],
  romantic: ['viewpoint', 'garden', 'square', 'beach', 'street', 'technical'],
  cycling: ['nature', 'garden', 'technical'],
  technical: ['technical', 'architecture'],
}
function matchProfiles(p: Item, chosen: Profile[], c: Config, category: string) {
  if (!chosen.length) return undefined
  let sum = 0,
    near: number | undefined
  for (const profile of chosen) {
    // Proximity is a convenience preference, never evidence of accessibility.
    const match = interests[profile].includes(category) ? 100 : 10
    if (profile === 'accessible' || profile === 'senior') {
      near ??= 100 * (1 - clamp(distance(c.view, p) / c.view.radius, 0, 1))
      sum += profile === 'senior' ? (near + match) / 2 : near
    } else sum += match
  }
  return percent(sum / chosen.length)
}

type Input = { item: Item; rank: number; aliases: string[] }
type Candidate = {
  item: Item
  rank?: number
  editorial?: number
  generic: boolean
  category: string
}
function norm(name: string) {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}
const genericName =
  /^(aviao|theatro|theatre|monument|statue|church|building|unknown|attraction|kostel|socha|pamatnik|muzeum|museum|chapel|viewpoint|vyhlidka)$/
function dedupe(authored: Item[], possible: Input[]) {
  const found: Candidate[] = []
  const byId = new Map<string, Candidate>()
  const byName = new Map<string, Candidate[]>()
  function insert(item: Item, names: string[], editorial?: number, rank?: number) {
    if (!item.name.trim()) return
    const category = group(item)
    const aliases: string[] = []
    let duplicate = byId.get(item.id)
    if (!duplicate) {
      // Preserve alias and insertion order when more than one place matches.
      for (const name of names) {
        if (!name) continue
        const alias = norm(name)
        if (!alias || genericName.test(alias) || aliases.includes(alias)) continue
        aliases.push(alias)
        const matches = byName.get(alias)
        if (!matches) continue
        duplicate = matches.find((other) => {
          if (editorial !== undefined && other.editorial !== undefined) return false
          const a = other.item
          if (
            other.category !== category &&
            a.type !== 'attraction' &&
            item.type !== 'attraction' &&
            other.editorial === undefined
          )
            return false
          return distance(item, a) <= (other.editorial === undefined ? 50 : 200)
        })
        if (duplicate) break
      }
    }
    if (duplicate) {
      if (rank !== undefined) duplicate.rank = Math.min(duplicate.rank ?? Infinity, rank)
      byId.set(item.id, duplicate)
      return
    }
    const candidate = { item, rank, editorial, category, generic: !aliases.length }
    found.push(candidate)
    byId.set(item.id, candidate)
    for (const alias of aliases) {
      const bucket = byName.get(alias) || []
      bucket.push(candidate)
      byName.set(alias, bucket)
    }
  }
  authored.forEach((p, index) => {
    const extra = p as Item & { aliases?: string[] }
    insert(p, [p.name, ...(extra.aliases || []), ...(evidence[p.id]?.aliases || [])], index)
  })
  for (const { item, aliases, rank } of [...possible].sort((a, b) =>
    a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0,
  ))
    insert(item, [item.name, ...aliases], undefined, rank > 0 && rank < 100 ? rank : undefined)
  return found
}

// A single designation contributes to one criterion only. Do not extrapolate
// from a surrounding protected area, a place's age or the presence of a QID.
const national = new Set(['Q649434', 'Q26971668', 'Q624232', 'Q1019352', 'Q1188622'])
const cultural = new Set([
  'Q385405',
  'Q10387575',
  'Q10387684',
  'Q11579194',
  'Q1188447',
  'Q11910250',
  'Q120763427',
  'Q15700818',
  'Q19558910',
  'Q19825927',
  'Q23712',
  'Q26789527',
  'Q498842',
  'Q56637937',
])

function rate(
  candidate: Candidate,
  c: Config,
  s: Selection,
  count: number,
  size: number,
  chosen: Profile[],
): Rating {
  const { item, rank, editorial } = candidate
  const facts = Object.hasOwn(evidence, item.id) ? evidence[item.id] : undefined
  const claims = facts?.designations || []
  const cs = c.lang === 'cs'
  const signals: Signals = {}
  const reasons: string[] = []
  if (facts) {
    if (claims.includes('Q43113623') || claims.includes('Q9259')) {
      const component = claims.includes('Q43113623')
      signals.international = component ? 90 : 95
      reasons.push(
        component
          ? cs
            ? 'Součást lokality UNESCO dle Wikidat'
            : 'Part of a UNESCO site per Wikidata'
          : cs
            ? 'Vazba na UNESCO dle Wikidat'
            : 'UNESCO association per Wikidata',
      )
    } else if (claims.some((q) => national.has(q))) {
      signals.international = 94
      reasons.push(cs ? 'Národní památková ochrana dle Wikidat' : 'National designation per Wikidata')
    } else if (claims.some((q) => cultural.has(q))) {
      signals.culture = 85
      reasons.push(cs ? 'Kulturní ochrana dle Wikidat' : 'Cultural designation per Wikidata')
    }
    signals.languages = languagesScore(facts.languages)
    reasons.push(
      cs
        ? `Počet jazykových verzí Wikipedie dle Wikidat – ${facts.languages}`
        : `Wikipedia editions per Wikidata – ${facts.languages}`,
    )
    if (facts.views !== undefined) {
      signals.readership = readershipScore(facts.views)
      reasons.push(
        cs
          ? `Zobrazení článku na anglické Wikipedii za 12 měsíců – ${facts.views.toLocaleString('cs-CZ')}`
          : `English Wikipedia article views in 12 months – ${facts.views.toLocaleString('en-GB')}`,
      )
    }
    reasons.push(cs ? `Data Wikimedia k ${snapshot.checked}` : `Wikimedia data checked ${snapshot.checked}`)
  }
  if (rank !== undefined) {
    signals.osm = percent(100 - 11 * Math.log(rank))
    reasons.push(cs ? `Pořadí v mapové dlaždici OSM – ${rank}` : `OSM tile rank – ${rank}`)
  }
  if (size >= 2) {
    signals.rarity = percent(100 / (1 + (4 * (count - 1)) / (size - 1)))
    reasons.push(
      cs
        ? `Ve stejné kategorii v oblasti – ${count} z ${size}`
        : `In this category locally – ${count} of ${size}`,
    )
  }
  const match = matchProfiles(item, chosen, c, candidate.category)
  if (match !== undefined) {
    signals.interests = match
    const locationBased = s.profiles.includes('accessible') || s.profiles.includes('senior')
    reasons.push(
      locationBased
        ? cs
          ? 'Profil zohledňuje blízkost středu mapy. Přístupnost není ověřena.'
          : 'The profile considers proximity to the map centre. Access is unverified.'
        : cs
          ? `Shoda s profilem – ${match} %`
          : `Interest match – ${match}%`,
    )
  }
  if (editorial !== undefined && !facts) reasons.push(cs ? 'Místo ve výběru redakce' : 'Editorial selection')
  if (candidate.generic)
    reasons.push(cs ? 'Obecný název snižuje prioritu výběru.' : 'A generic name lowers selection priority.')
  // The prior is an estimate, never evidence of a classification.
  const strong = ['castle', 'museum', 'nature', 'viewpoint', 'peak', 'view', 'archaeological_site'].includes(
    item.type,
  )
  const prior = (editorial !== undefined ? 63 : 43) + (strong ? 4 : 0) + (size < 12 ? 2 : 0)
  const summary = combineSignals(signals, prior)
  if (summary.completeness < 50)
    reasons.push(
      cs
        ? 'Málo údajů. Skóre částečně vychází z odhadu.'
        : 'Limited evidence. The score partly relies on an estimate.',
    )
  return {
    version,
    ...summary,
    signals,
    reasons,
    local: summary.score < (s.threshold ?? thresholds[s.level]),
  }
}

/** Width and height are logical drawing units of the usable map frame.
 * The default is a nominal portrait frame shared across editor and export. */
export function selectionCapacity(c: Config, items: Item[], width = 864, height = 910): number {
  const s = c.selection ?? defaultSelection
  if (s.density === 'custom') return c.count
  const labelLength =
    items.reduce((len, p) => len + Math.min(p.name.length, 45), 0) / Math.max(1, items.length)
  const reserved = (80 + labelLength * 5.5) * 80 * clamp(c.size, 0.6, 2.2) ** 2
  const scaleFactor = clamp(1 - 0.12 * Math.log2(Math.max(1, c.view.radius / 2000)), 0.45, 1)
  const density = { minimal: 0.4, low: 0.68, auto: 1, high: 1.4, max: 2 }[s.density]
  const detail = c.layers.includes('art') ? 0.72 : 0.9
  const capacity = Math.floor((width * height * density * scaleFactor * detail) / reserved)
  return Math.min(c.count, Math.max(1, Math.round(levelCounts[s.level] * density)), Math.max(1, capacity))
}

function templateBonus(c: Config, category: string) {
  if (
    ['nature', 'hiking', 'cycling'].includes(c.template) &&
    ['viewpoint', 'nature', 'garden'].includes(category)
  )
    return 35
  if (c.template === 'heritage' && interests.history.includes(category)) return 14
  if (c.template === 'holiday' && category === 'beach') return 25
  return 0
}

/** Stable greedy marginal selection. Manual choices and the strict threshold
 * precede soft spatial and category penalties. All pins may exceed the cap. */
export function selectPlaces(
  c: Config,
  authored: Item[],
  possible: Input[],
  frame?: { width: number; height: number },
) {
  const s = c.selection ?? defaultSelection
  const candidates = dedupe(authored, possible)
  const quota = selectionCapacity(
    c,
    candidates.map((p) => p.item),
    frame?.width,
    frame?.height,
  )
  const chosen = [...new Set(s.profiles)].filter((profile) => profile !== 'universal')
  const scarcityType = (p: Candidate) => (p.item.type === 'castle' ? 'castle' : p.category)
  const frequencies = new Map<string, number>()
  for (const candidate of candidates) {
    const key = scarcityType(candidate)
    frequencies.set(key, (frequencies.get(key) || 0) + 1)
  }
  const hidden = new Set(c.hidden)
  const manual = new Map(c.order.map((id, i) => [id, i]))
  const pins = new Set(s.pinned)
  const cellSize = Math.max(15, (c.view.radius * 1.15) / Math.sqrt(quota))
  const cells = (world * Math.cos(Math.round(c.view.lat) * rad)) / cellSize
  const rows = candidates.map((candidate) => {
    const p = candidate.item
    const key = candidate.category
    const rating = rate(candidate, c, s, frequencies.get(scarcityType(candidate))!, candidates.length, chosen)
    const item = { ...p, rating }
    const [x, y] = merc(p.lon, p.lat)
    const bucket = Math.floor(x * cells) + ',' + Math.floor(y * cells)
    const pos = candidate.editorial
    const editorial = pos === undefined ? 0 : 6 + 22 / (1 + pos)
    const pinned = pins.has(item.id)
    const priority = rating.score + editorial + templateBonus(c, key) - (candidate.generic ? 25 : 0)
    return { item, priority, pinned, bucket, key }
  })
  rows.sort((a, b) => b.priority - a.priority || (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0))
  const catalog: Item[] = rows.map((r) => r.item)
  const zones = new Map<string, number>()
  const categories = new Map<string, number>()
  const selected: Item[] = []
  function add(row: (typeof rows)[number]) {
    selected.push(row.item)
    zones.set(row.bucket, (zones.get(row.bucket) || 0) + 1)
    categories.set(row.key, (categories.get(row.key) || 0) + 1)
  }

  // With identical penalties, a lower-priority row can never beat the first
  // remaining row of its group. Only the first quota entries can be selected.
  type Group = { queue: number[]; categoryPenalty: number; zonePenalty: number; order?: number }
  const groups = new Map<string, Group>()
  for (let i = 0; i < rows.length; i++) {
    const { item, pinned, bucket, key } = rows[i]
    if (hidden.has(item.id)) continue
    if (pinned) {
      add(rows[i])
      continue
    }
    const { signals, local, score } = item.rating
    if (s.strict && local) continue
    const order = manual.get(item.id)
    const categoryPenalty = (signals.interests ?? 0) >= 70 ? 2 : 6
    const zonePenalty = score >= 85 ? 2 : 8
    const id =
      order === undefined ? `${bucket}/${categoryPenalty}/${zonePenalty}/${local}/${key}` : 'manual' + order
    const group = groups.get(id)
    if (!group) groups.set(id, { queue: [i], categoryPenalty, zonePenalty, order })
    else if (group.queue.length < quota) group.queue.push(i)
  }
  const pool = [...groups.values()]
  while (selected.length < quota && pool.length) {
    let best = -Infinity,
      index = 0
    for (let i = 0; i < pool.length; i++) {
      const { queue, categoryPenalty, zonePenalty, order } = pool[i]
      const { item, bucket, key, priority } = rows[queue[0]]
      const repetition = s.diversity ? Math.log2(1 + (categories.get(key) || 0)) * categoryPenalty : 0
      const crowding = Math.log2(1 + (zones.get(bucket) || 0)) * zonePenalty
      const fallback = item.rating.local ? 20 : 0
      const merit = order !== undefined ? 2000 - order : priority - repetition - crowding - fallback
      if (merit > best || (merit === best && queue[0] < pool[index].queue[0])) {
        best = merit
        index = i
      }
    }
    add(rows[pool[index].queue.shift()!])
    if (!pool[index].queue.length) pool.splice(index, 1)
  }
  return { selected, catalog }
}
