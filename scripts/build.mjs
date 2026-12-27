import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const read = file => readFile(new URL(file, root), 'utf8')
const result = await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  write: false,
  legalComments: 'none',
})
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const license = [await read('node_modules/three/LICENSE'), await read('QRCODE-LICENSE.txt')].join('\n\n')
const css = await read('src/features.css')
const template = (await read('src/template.html')).replace('/*FEATURES*/', () => css)
if (template.split('/*GAME*/').length !== 2) throw new Error('Missing or duplicate game slot')
const html = template.replace('/*GAME*/', () => '/*\n' + license + '\n*/\n' + js)
await mkdir(new URL('docs/', root), { recursive: true })
await writeFile(new URL('docs/index.html', root), html)
console.log('Built docs/index.html (' + Buffer.byteLength(html) + ' bytes)')
