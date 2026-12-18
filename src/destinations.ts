import type { Place } from './search'
import {
  type Config,
  type Lang,
  type Template,
  type Layer,
  type Theme,
  defaults,
  templateSettings,
} from './data'
import { boundsView } from './geo'
import { sights } from './sights'
export function names<T extends string>(cs: Record<T, string>, en: Record<T, string>) {
  return (lang: Lang, key: T) => (lang === 'cs' ? cs : en)[key]
}
export const templateName = names<Template>(
  {
    city: 'Městská mapa',
    heritage: 'Historie a kultura',
    hiking: 'Pěší turistika',
    transit: 'Veřejná doprava',
    holiday: 'Dovolená',
    nature: 'Příroda',
    cycling: 'Cykloturistika',
    custom: 'Vlastní mapa',
  },
  {
    city: 'City Explorer',
    heritage: 'Heritage Explorer',
    hiking: 'Hiking Explorer',
    transit: 'Transport Explorer',
    holiday: 'Holiday Explorer',
    nature: 'Nature Explorer',
    cycling: 'Cycling Explorer',
    custom: 'Custom map',
  },
)
export const themeName = names<Theme>(
  {
    classic: 'Klasický',
    modern: 'Moderní',
    history: 'Historický',
    nature: 'Přírodní',
    outdoor: 'Turistický',
    minimal: 'Jednoduchý',
    contrast: 'Kontrastní',
    dark: 'Tmavý',
    mono: 'Černobílý',
    transport: 'Dopravní',
  },
  {
    classic: 'Classic',
    modern: 'Modern',
    history: 'Historical',
    nature: 'Nature',
    outdoor: 'Outdoor',
    minimal: 'Minimal',
    contrast: 'Contrast',
    dark: 'Dark',
    mono: 'Monochrome',
    transport: 'Transit',
  },
)
export const layerName = names<Layer>(
  {
    sights: 'Památky a zajímavosti',
    hiking: 'Turistické trasy',
    contours: 'Vrstevnice',
    transit: 'Veřejná doprava',
    food: 'Restaurace a kavárny',
    hotel: 'Ubytování',
    service: 'Praktické služby',
    labels: 'Názvy a popisky',
    art: 'Ilustrace památek',
    bike: 'Cyklostezky',
  },
  {
    sights: 'Sights & landmarks',
    hiking: 'Hiking trails',
    contours: 'Contours',
    transit: 'Public transport',
    food: 'Food & cafés',
    hotel: 'Accommodation',
    service: 'Visitor services',
    labels: 'Names & labels',
    art: 'Landmark artwork',
    bike: 'Cycle paths',
  },
)
const localNames: Record<string, [string, string]> = {
  prague: ['Praha', 'Prague'],
  rome: ['Řím', 'Rome'],
  paris: ['Paříž', 'Paris'],
  london: ['Londýn', 'London'],
  tokyo: ['Tokio', 'Tokyo'],
  vienna: ['Vídeň', 'Vienna'],
  krkonose: ['Krkonoše', 'Giant Mountains'],
}
export function local(p: Place, l: Lang) {
  return localNames[p.id || '']?.[l === 'cs' ? 0 : 1] || p.name
}
export function country(p: Place, l: Lang) {
  return /^[A-Z]{2}$/.test(p.country) ? new Intl.DisplayNames(l, { type: 'region' }).of(p.country) : ''
}
export function destination(p: Place, c: Config): Config {
  const { lon, lat } = p,
    id = p.id || ''
  const radii: Record<string, number> = {
    prague: 1500,
    'cesky-krumlov': 670,
    karlstejn: 2050,
    krkonose: 4600,
    paris: 2350,
    rome: 1880,
    barcelona: 1860,
    london: 2180,
    'santa-maria': 1510,
    vienna: 1880,
    sal: 19200,
    tokyo: 2200,
    'new-york': 1420,
  }
  const radius = radii[id] || 1500
  const template = ['karlstejn', 'krkonose'].includes(id) ? 'hiking' : c.template
  return {
    ...defaults,
    lang: c.lang,
    accent: c.accent,
    size: c.size,
    place: p,
    view: p.bounds ? boundsView(p.bounds) : { lon, lat, radius },
    ...(template !== c.template
      ? templateSettings(template)
      : { template, theme: c.theme, layers: c.layers }),
    count: c.count,
    selection: c.selection && { ...c.selection, pinned: [] },
    services: c.services && { ...c.services, pins: [], hidden: [] },
    bilingual: c.bilingual,
  }
}
export function searchSights(q: string, lang: Lang): Place[] {
  function norm(s: string) {
    return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  }
  return q.length < 3
    ? []
    : sights
        .filter((s) => norm(s.name + ' ' + s.en).includes(norm(q)))
        .slice(0, 4)
        .map((s) => ({ name: lang === 'cs' ? s.name : s.en, country: '', lat: s.lat, lon: s.lon }))
}
