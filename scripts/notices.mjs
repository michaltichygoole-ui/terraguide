/** Assemble the installed production dependency notices for the static site.
 * Includes packages eliminated by bundling. All inputs are local. */
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const read = file => readFileSync(join(root, file), 'utf8').replaceAll('\r\n', '\n').trimEnd()
const { packages } = JSON.parse(read('package-lock.json'))
const sections = [
  'TerraGuide • Software notices\n\n' +
  'Includes installed production dependencies. Some modules may be removed by the bundler.\n' +
  'Map and data credits are listed separately in data/v1/sources.json and DATA_LICENSES.md.\n' +
  'https://github.com/michaltichygoole-ui/terraguide',
  'TerraGuide application code\n\n' + read('LICENSE'),
]
let count = 0
for (const path of Object.keys(packages).sort()) {
  const pkg = packages[path]
  if (!path || pkg.dev) continue
  if (!path.startsWith('node_modules/') || path.includes('..') ||
      relative(resolve(root, 'node_modules'), resolve(root, path)).startsWith('..')) {
    throw Error('Unsupported runtime package path ' + path)
  }
  const { name, version } = JSON.parse(read(path + '/package.json'))
  if (version !== pkg.version || !pkg.license) throw Error('Review dependency ' + path)
  const files = readdirSync(join(root, path), { withFileTypes: true })
    .filter(f => f.isFile() && /^(license|licence|notice|copyright|copying)/i.test(f.name))
    .map(f => f.name).sort()
  const texts = files.map(file => read(path + '/' + file))
  if (name === '@pdf-lib/fontkit' && version === '1.1.1') {
    // The distributed bundle includes a Node notice in its source.
    const code = read(path + '/dist/fontkit.es.js')
    const notice = code.match(/^ *\/\/ Copyright Joyent,[^\n]*(?:\n *\/\/[^\n]*)+/m)
    if (!notice?.[0].includes('USE OR OTHER DEALINGS IN THE SOFTWARE')) throw Error('Review fontkit notice')
    texts.push(read('docs/licenses/fontkit.txt'), notice[0].replace(/^ *\/\/ ?/gm, ''))
  }
  if (name === 'pako') {
    // The package-level LICENSE contains MIT. The deflate code also uses Zlib.
    const zlib = read(path + '/lib/zlib/deflate.js').match(/^\/\/ \(C\)[^\n]*(?:\n\/\/[^\n]*)+/m)
    if (!zlib?.[0].includes('from any source distribution')) throw Error('Review pako Zlib notice')
    texts.push(zlib[0].replace(/^\/\/ ?/gm, ''))
  }
  if (!texts.length || texts.some(t => !t.trim())) throw Error('Missing license for ' + name)
  sections.push([name + '@' + version + ' (' + pkg.license + ')', ...texts].join('\n\n'))
  count++
}
mkdirSync(join(root, 'public/licenses'), { recursive: true })
writeFileSync(join(root, 'public/licenses/THIRD_PARTY.txt'), sections.join('\n\n' + '='.repeat(72) + '\n\n') + '\n')
console.log('Software notices generated for ' + count + ' production packages')
