import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'tsdown'

const root = fileURLToPath(new URL('..', import.meta.url))
const metadata = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
await build({
  cwd: root,
  config: false,
  entry: { graph: 'src/client.jsx' },
  outDir: 'dist',
  format: 'cjs',
  platform: 'neutral',
  inputOptions: { platform: 'browser' },
  target: 'chrome140',
  deps: { neverBundle: ['react', 'react/jsx-runtime', 'react-dom'], alwaysBundle: [/^d3-/], onlyBundle: [/^d3-/] },
  css: false,
  loader: { '.css': 'text' },
  minify: true,
})

const bundle = await readFile(new URL('../dist/graph.cjs', import.meta.url), 'utf8')
const client = `// 由 npm run build 生成。\nwindow.__ModuleLoader__.load({\n  id: ${JSON.stringify(metadata.name)},\n  factory(require) {\n    const module = { exports: {} }\n    const exports = module.exports\n${bundle}\n    return module.exports\n  },\n})\n`
await writeFile(new URL('../client.js', import.meta.url), client)
