/**
 * Compile an offline snapshot. Input is a pair of reviewed local directories.
 * No request to a remote service is made during build, tests or normal editing.
 * Run from the repository root. See docs/ranking.md for source URLs and dates.
 */
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { sights } from '../src/sights.ts'

const [entities, pages, checked] = process.argv.slice(2)
if (!entities || !pages || !/^\d{4}-\d{2}-\d{2}$/.test(checked)) {
  throw Error('Usage: node scripts/ranking.mjs ENTITIES_DIR PAGEVIEWS_DIR CHECKED_YYYY-MM-DD')
}
const start = new Date(checked + 'T00:00:00Z')
if (start.toISOString().slice(0, 10) !== checked) throw Error('Invalid check date')
start.setUTCDate(1)
start.setUTCFullYear(start.getUTCFullYear() - 1)
const months = Array.from({ length: 12 }, () => {
  const month = start.toISOString().slice(0, 7)
  start.setUTCMonth(start.getUTCMonth() + 1)
  return month
})
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const summary = {}
for (const { id, region } of sights) {
  if (!/^Q\d+$/.test(id)) continue
  const obj = read(join(entities, id + '.json')).entities[id]
  if (obj.id !== id || !obj.lastrevid || !obj.sitelinks) throw Error('Bad entity ' + id)
  const links = Object.values(obj.sitelinks).filter(
    link => /^https:\/\/[\w-]+\.wikipedia\.org\/wiki\//.test(link.url) && !link.title.includes('#'),
  )
  const designations = (obj.claims.P1435 || [])
    .filter(s => s.rank !== 'deprecated' && !s.qualifiers?.P582 && !s.qualifiers?.P518)
    .map(s => s.mainsnak.datavalue?.value?.id)
    .filter(Boolean)
  const aliases = [...new Set(['en', 'cs', ({
    tokyo: 'ja', paris: 'fr', barcelona: 'ca', vienna: 'de', rome: 'it', 'santa-maria': 'pt',
  })[region]].map(key => obj.labels[key]?.value).filter(Boolean))]
  const record = {
    revision: obj.lastrevid,
    languages: links.length,
    designations: [...new Set(designations)].sort(),
    aliases,
  }
  const path = join(pages, id + '.views.json')
  if (existsSync(path)) {
    const article = obj.sitelinks.enwiki?.title.replaceAll(' ', '_')
    const rows = read(path).items
    if (!article || rows.length !== months.length || rows.some((row, i) =>
      row.project !== 'en.wikipedia' || row.article !== article || row.agent !== 'user' ||
      row.granularity !== 'monthly' || row.access !== 'all-access' ||
      row.timestamp !== months[i].replace('-', '') + '0100' ||
      !Number.isSafeInteger(row.views) || row.views < 0
    )) throw Error('Invalid or incomplete monthly series for ' + id)
    record.article = article
    record.views = rows.reduce((total, row) => total + row.views, 0)
  }
  summary[id] = record
}
console.log(JSON.stringify({ checked, first: months[0], last: months.at(-1), summary }, null, 2))
