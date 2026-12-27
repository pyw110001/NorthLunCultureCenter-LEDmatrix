/** Build a single local HTML, using exactly the assets that the app references.
 * Every binary remains inert until a view actually asks for it. No localhost,
 * installation or runtime network connection needed.
 */
import { readFile, mkdir, writeFile, rename, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { strict as assert } from 'node:assert'
import { build } from 'vite'
import { checkModel } from './model-contract.mjs'

const files = [
  'models/beilun.glb',
  'models/dusk.webp',
  'models/light-data.png',
  'models/context-data.png',
  'reference/aerial.webp',
  'reference/street.mp4',
  ...['Tide', 'Onsite', 'DragonV2', 'FlightV2', 'Rise'].map((name) => 'shows/' + name + '.mp4'),
  ...['chroma', 'fluid', 'field', 'micro-slats', 'line-spiral', 'glow-cursor'].map(
    (name) => 'effects/' + name + '-thumb.webp',
  ),
  'effects/chroma.webp',
  ...['facade-clip.png', 'led-mask.png', 'neutral.jpg', 'original.jpg', 'scene.json'].map(
    (name) => 'scene/' + name,
  ),
]
const types = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
}
const release = 'release/北仑文化中心-三维映射模拟器.html'
const protect = (text) => text.replace(/<\/script/gi, '<\\/script')
function registerAssets() {
  const cache = new Map()
  window.__beilunAsset = (path) => {
    if (cache.has(path)) return cache.get(path)
    const block = document.getElementById('file/' + path)
    if (!block) throw new Error('缺少离线资源 ' + path)
    const encoded = block.textContent
    let bytes
    if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(encoded)
    else {
      const decoded = atob(encoded)
      bytes = new Uint8Array(decoded.length)
      for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i)
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: block.dataset.mime }))
    cache.set(path, url)
    block.remove()
    return url
  }
}

await checkModel()
const result = await build({
  logLevel: 'error',
  configFile: false,
  base: './',
  publicDir: false,
  build: {
    write: false,
    target: 'es2022',
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { input: 'src/main.tsx', output: { format: 'es', codeSplitting: false } },
  },
})
const [main] = result.output
assert.equal(result.output.length, 1, 'The portable version must have a single embedded script')
assert.equal(main.type, 'chunk')
assert.equal(main.imports.length, 0)
// Rolldown also lists lazy modules inlined into this same output chunk.
assert.ok(main.dynamicImports.every((id) => id === main.fileName))
assert.doesNotMatch(main.code, /\bimport\s*\(/)
const icon = (await readFile('public/favicon.svg')).toString('base64')
const template = (await readFile('index.html', 'utf8')).replace(
  '/favicon.svg',
  'data:image/svg+xml;base64,' + icon,
)
const marker = '<script type="module" src="/src/main.tsx"></script>'
assert.ok(template.includes(marker))
const pieces = [template.slice(0, template.indexOf(marker))]
const notices = [
  'public/licenses/project.md',
  'public/licenses/three-MIT.txt',
  'public/licenses/react-bits.md',
  'public/licenses/field.md',
  'public/licenses/runtime.txt',
]
for (const src of notices)
  pieces.push(
    '<script type="text/plain" data-origin="' +
      src +
      '">\n' +
      protect(await readFile(src, 'utf8')) +
      '</script>\n',
  )
for (const name of files) {
  const mime = types[extname(name)]
  assert.ok(mime)
  const data = await readFile('public/' + name)
  assert.ok(data.length > 0)
  pieces.push(
    '<script type="application/octet-stream" data-mime="' +
      mime +
      '" id="file/' +
      name +
      '">' +
      data.toString('base64') +
      '</script>\n',
  )
}
pieces.push(
  '<script>(' + registerAssets.toString() + ')()</script>\n',
  '<script type="module">\n' + protect(main.code) + '\n</script>',
  template.slice(template.indexOf(marker) + marker.length),
)
await mkdir('release', { recursive: true })
await writeFile(release + '.tmp', pieces.join(''), 'utf8')
await rename(release + '.tmp', release)
console.log(
  release,
  files.length + ' embedded assets',
  ((await stat(release)).size / 1048576).toFixed(2) + ' MiB',
)
