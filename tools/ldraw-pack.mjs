// Packs an LDraw model and every part it uses into one file, so the page loads
// one request instead of hundreds. The colour table comes first.
//
//   node tools/ldraw-pack.mjs <model.ldr> <out.mpd> <library dir> [more library dirs]
//
// A library dir is an LDraw library root that holds parts/ and p/ (the
// official library, or the unofficial one). The LDraw library is licensed
// under CC BY; the packed file keeps each part's own header lines.

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'

const [model, out, ...libraries] = process.argv.slice(2)
if (!model || !out || !libraries.length) {
  console.error('usage: node tools/ldraw-pack.mjs <model.ldr> <out.mpd> <library dir> [more]')
  process.exit(1)
}

// Every file the library holds, by lower-case name with forward slashes.
// The first library wins, so list the official one first.
const index = new Map()
function walk(root, dir, prefix) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(root, full, `${prefix}${name}/`)
    else if (name.toLowerCase().endsWith('.dat') || name.toLowerCase().endsWith('.ldr')) {
      const key = `${prefix}${name}`.toLowerCase()
      if (!index.has(key)) index.set(key, full)
    }
  }
}
for (const lib of libraries) {
  for (const sub of ['parts', 'p']) if (existsSync(join(lib, sub))) walk(lib, join(lib, sub), '')
}

const text = readFileSync(model, 'utf8').replace(/\r/g, '')
// Sub-models that the model file defines itself with 0 FILE.
const own = new Set([...text.matchAll(/^0 FILE (.+)$/gm)].map((m) => m[1].trim().toLowerCase()))
const packed = new Map()
const missing = new Set()

function references(body) {
  return [...body.matchAll(/^[ \t]*1[ \t]+\S+(?:[ \t]+\S+){12}[ \t]+(.+?)[ \t]*$/gm)].map((m) => m[1].replace(/\\/g, '/'))
}

function add(name) {
  const key = name.toLowerCase()
  if (own.has(key) || packed.has(key) || missing.has(key)) return
  const file = index.get(key)
  if (!file) return missing.add(key)
  const body = readFileSync(file, 'utf8').replace(/\r/g, '').trimEnd()
  packed.set(key, { name, body })
  for (const ref of references(body)) add(ref)
}
for (const ref of references(text)) add(ref)

const config = libraries.map((lib) => join(lib, 'LDConfig.ldr')).find(existsSync)
const colours = config ? readFileSync(config, 'utf8').replace(/\r/g, '').split('\n').filter((l) => l.startsWith('0 !COLOUR')) : []

// The main model goes first and holds the colour table.
const main = text.startsWith('0 FILE') ? text : `0 FILE ${basename(model)}\n${text}`
const [first, ...rest] = main.split('\n')
// three.js looks up s/ sub-parts as parts/s/ and 48/ primitives as p/48/.
const packedName = (name) => name.replace(/^s\//i, 'parts/s/').replace(/^48\//, 'p/48/')
const parts = [...packed.values()].map(({ name, body }) => `0 FILE ${packedName(name)}\n${body}`)
writeFileSync(out, [first, ...colours, ...rest].join('\n').trimEnd() + '\n\n' + parts.join('\n\n') + '\n')
console.log(`packed ${packed.size} files into ${out}`)
if (missing.size) console.log(`missing: ${[...missing].join(', ')}`)
