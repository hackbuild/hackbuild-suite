#!/usr/bin/env node
// views-catalogue: the props, events, doc line and mount function of every
// view in ai-views, motion-views and agents-views, read from each package's
// src/vue.ts in the library checkouts next to this repo, plus the Yard
// view's options from agents-views src/yard.ts. The docs pages show it as
// the options table under each live demo. Generated, never hand edited.
//
//   src/docs/views.json   { views: { Name: { pkg, doc, mount, props, events } } }
//
// Usage: node tools/views-catalogue.mjs [--check]
//   --check  fail when src/docs/views.json differs from what the sources say
//            now; skipped with a note when the library checkouts are absent (CI)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const OUT = join(root, 'src', 'docs', 'views.json')
const SOURCES = [
  { pkg: '@hackbuild/ai-views', repo: 'hackbuild-browser-ai', dir: 'packages/ai-views' },
  { pkg: '@hackbuild/motion-views', repo: 'hackbuild-motion', dir: 'packages/motion-views' },
  { pkg: '@hackbuild/agents-views', repo: 'hackbuild-agents', dir: 'packages/agents-views' },
]

/** The text between the bracket at `at` and its match, skipping strings and comments. */
function braced(text, at) {
  const open = '{([', close = '})]'
  let depth = 0
  for (let i = at; i < text.length; i++) {
    const c = text[i]
    if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i + 2) + 1; continue }
    if (c === '/' && text[i + 1] === '/') { i = text.indexOf('\n', i); continue }
    if (c === '"' || c === "'" || c === '`') { for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++; continue }
    if (open.includes(c)) depth++
    else if (close.includes(c) && --depth === 0) return text.slice(at + 1, i)
  }
  return ''
}

const docText = (s) => s.replace(/^\/\*\*?|\*\/$/g, '').split('\n').map((l) => l.replace(/^\s*\*?\s?/, '')).join(' ').replace(/\s+/g, ' ').trim()

/** Top level `key: value` members of an object body, each with the doc comment above it. */
function members(body, { semi = false } = {}) {
  const out = []
  let i = 0, doc = ''
  while (i < body.length) {
    const rest = body.slice(i)
    const ws = rest.match(semi ? /^[\s,;]+/ : /^[\s,]+/)
    if (ws) { i += ws[0].length; continue }
    if (rest.startsWith('/**')) { const end = body.indexOf('*/', i); doc = docText(body.slice(i, end + 2)); i = end + 2; continue }
    if (rest.startsWith('//')) { i = body.indexOf('\n', i) + 1 || body.length; continue }
    const key = rest.match(/^["']?([A-Za-z_$][\w$-]*)["']?\??\s*:\s*/)
    if (!key) break
    i += key[0].length
    // the value runs to the next comma at depth 0
    let j = i, depth = 0
    for (; j < body.length; j++) {
      const c = body[j]
      // comments first: an apostrophe in a doc line is not a string
      if (c === '/' && body[j + 1] === '*') { j = body.indexOf('*/', j + 2) + 1; if (j <= 0) j = body.length; continue }
      if (c === '/' && body[j + 1] === '/') { j = body.indexOf('\n', j); if (j < 0) j = body.length; continue }
      if (c === '"' || c === "'" || c === '`') { for (j++; j < body.length && body[j] !== c; j++) if (body[j] === '\\') j++; continue }
      if ('{(['.includes(c)) depth++
      else if ('})]'.includes(c)) depth--
      else if (c === '<') depth++
      else if (c === '>' && body[j - 1] !== '=') depth--
      else if ((c === ',' || (semi && (c === ';' || c === '\n'))) && depth === 0) break
    }
    out.push({ key: key[1], value: body.slice(i, j).trim(), doc })
    doc = ''
    i = j + 1
  }
  return out
}

const CTOR = { String: 'string', Number: 'number', Boolean: 'boolean', Object: 'object', Array: 'array', Function: 'function' }

function prop({ key, value, doc }) {
  const body = value.startsWith('{') ? braced(value, 0) : ''
  const m = Object.fromEntries(members(body).map((x) => [x.key, x.value]))
  const t = m.type ?? value
  const pt = t.match(/PropType<([\s\S]+)>\s*$/)
  const type = (pt ? pt[1] : CTOR[t.trim()] ?? t.trim()).replace(/\s+/g, ' ')
  let def = m.default
  if (def !== undefined) {
    def = def.replace(/^\(\)\s*=>\s*/, '').replace(/^\(([\s\S]*)\)$/, '$1').replace(/\s+/g, ' ')
    if (def === 'undefined') def = undefined
  }
  return { name: key, type, required: m.required === 'true', ...(def !== undefined ? { default: def } : {}), ...(doc ? { doc } : {}) }
}

function readVue(text, pkg) {
  const views = {}
  const re = /(\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*)?export const (\w+) = defineComponent\(/g
  let m
  while ((m = re.exec(text))) {
    const body = braced(text, m.index + m[0].length - 1)
    const obj = braced(body, body.indexOf('{'))
    const top = members(obj)
    const propsM = top.find((x) => x.key === 'props')
    const emitsM = top.find((x) => x.key === 'emits')
    const props = propsM ? members(braced(propsM.value, 0)).map(prop) : []
    const events = emitsM ? [...emitsM.value.matchAll(/["']([\w:-]+)["']/g)].map((x) => x[1]) : []
    const calls = [...body.matchAll(/\b((?:mount)?[A-Za-z]\w*)\(\s*(?:host|root\.value!?|el\.value!?|root\.value as HTMLElement)\s*[,)]/g)].map((x) => x[1])
    const mount = calls.find((c) => c.toLowerCase().endsWith(m[2].toLowerCase())) ?? calls[0] ?? ''
    // the doc line reads as a sentence on its own: "Vue component for a jobs rack" becomes "A jobs rack"
    const doc = (m[1] ? docText(m[1].trim()) : '').replace(/^Vue component (?:for |that )?(\w)/, (_, c) => c.toUpperCase())
    views[m[2]] = { pkg, doc, mount, props, events }
  }
  return views
}

function readOptions(text, iface) {
  const at = text.indexOf(`export interface ${iface}`)
  if (at < 0) return []
  return members(braced(text, text.indexOf('{', at)), { semi: true }).map(({ key, value, doc }) => {
    // the member's own line, not a mention inside a comment
    const opt = /\?\s*:/.test(text.slice(text.indexOf(`export interface ${iface}`)).match(new RegExp(`^\\s*${key}\\??\\s*:`, 'm'))?.[0] ?? '')
    return { name: key, type: value.replace(/;$/, '').replace(/\s+/g, ' '), required: !opt, ...(doc ? { doc } : {}) }
  })
}

const parent = resolve(root, '..')
const missing = SOURCES.filter((s) => !existsSync(join(parent, s.repo, s.dir, 'src', 'vue.ts')))
if (missing.length) {
  console.log(`views-catalogue: ${missing.map((s) => s.repo).join(', ')} not checked out next to this repo; skipped`)
  process.exit(0)
}
/** Every .ts file of a package's src, by relative path. */
function srcFiles(s) {
  const dir = join(parent, s.repo, s.dir, 'src')
  const out = {}
  const walk = (d, rel) => {
    for (const e of readdirSync(join(dir, d), { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name), `${rel}${e.name}/`)
      else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) out[`${rel}${e.name}`] = readFileSync(join(dir, d, e.name), 'utf8')
    }
  }
  walk('.', '')
  return out
}

/** Where a mount function lives, and the docs of the options its parameters take, by member name. */
function mountFacts(files, fn) {
  for (const [rel, text] of Object.entries(files)) {
    const at = text.search(new RegExp(`export (async )?function ${fn}\\b`))
    if (at < 0) continue
    const sig = braced(text, text.indexOf('(', at))
    const docs = {}
    let options = null
    for (const t of sig.match(/\b[A-Z]\w*Options\b/g) ?? []) {
      for (const text2 of Object.values(files)) {
        const rows = readOptions(text2, t)
        if (rows.length && !options) options = { name: t, rows }
        for (const o of rows) if (o.doc && !docs[o.name]) docs[o.name] = o.doc
      }
    }
    return { file: rel, docs, options }
  }
  return { file: '', docs: {}, options: null }
}

const views = {}
for (const s of SOURCES) {
  const files = srcFiles(s)
  const found = readVue(files['vue.ts'], s.pkg)
  for (const v of Object.values(found)) {
    const f = v.mount ? mountFacts(files, v.mount) : { file: '', docs: {}, options: null }
    v.source = f.file ? `https://github.com/hackbuild/${s.repo}/blob/main/${s.dir}/src/${f.file}` : ''
    // the options of the mount function the demo files call, beside the Vue props
    if (f.options) v.options = f.options
    for (const p of v.props) if (!p.doc && f.docs[p.name]) p.doc = f.docs[p.name]
  }
  Object.assign(views, found)
}
// the Yard view has no Vue wrapper: mountYard and its options
const yard = readFileSync(join(parent, 'hackbuild-agents', 'packages', 'agents-views', 'src', 'yard.ts'), 'utf8')
const yardDoc = yard.match(/(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\s*export async function mountYard/)
views.Yard = { pkg: '@hackbuild/agents-views', doc: yardDoc ? docText(yardDoc[1]) : '', mount: 'mountYard', props: readOptions(yard, 'YardOptions'), events: [], source: 'https://github.com/hackbuild/hackbuild-agents/blob/main/packages/agents-views/src/yard.ts' }

// the library pages: each library's main options, read from its source
const LIBS = [
  { pkg: '@hackbuild/avatar', repo: 'hackbuild-motion', dir: 'packages/avatar', ifaces: ['LoadOptions'] },
  { pkg: '@hackbuild/retarget', repo: 'hackbuild-motion', dir: 'packages/retarget', ifaces: ['Skeleton', 'Clip'] },
  { pkg: '@hackbuild/ik', repo: 'hackbuild-motion', dir: 'packages/ik', ifaces: ['ChainOptions'] },
  { pkg: '@hackbuild/gait', repo: 'hackbuild-motion', dir: 'packages/gait', ifaces: ['SteerParams'] },
  { pkg: '@hackbuild/lipsync', repo: 'hackbuild-motion', dir: 'packages/lipsync', ifaces: ['LipSyncOptions'] },
  { pkg: '@hackbuild/motion-match', repo: 'hackbuild-motion', dir: 'packages/motion-match', ifaces: ['MatcherOptions'] },
  { pkg: '@hackbuild/motion-net', repo: 'hackbuild-motion', dir: 'packages/motion-net', ifaces: ['LoadOptions', 'PredictorOptions'] },
  { pkg: '@hackbuild/humanoid', repo: 'hackbuild-motion', dir: 'packages/humanoid', ifaces: ['MujocoOptions', 'HumanoidViewOptions', 'BodyFollowOptions', 'PoseToRobotOptions', 'SonicOptions', 'SquatOptions', 'WaveOptions', 'FramesOptions'] },
  { pkg: '@hackbuild/senses', repo: 'hackbuild-agents', dir: 'packages/senses', ifaces: ['OdourOptions', 'VisionOptions'] },
  { pkg: '@hackbuild/drives', repo: 'hackbuild-agents', dir: 'packages/drives', ifaces: ['ChooserOptions', 'LearnerOptions'] },
  { pkg: '@hackbuild/cameras', repo: 'hackbuild-agents', dir: 'packages/cameras', ifaces: ['FollowOptions'] },
  { pkg: '@hackbuild/mover', repo: 'hackbuild-agents', dir: 'packages/mover', ifaces: ['SteerOptions', 'WorldOptions'] },
  { pkg: '@hackbuild/scenario', repo: 'hackbuild-agents', dir: 'packages/scenario', ifaces: ['BrowserSuiteOptions'] },
]
const libs = {}
for (const l of LIBS) {
  const files = srcFiles(l)
  const tables = []
  let source = `https://github.com/hackbuild/${l.repo}/tree/main/${l.dir}/src`
  for (const iface of l.ifaces) {
    const hit = Object.entries(files).find(([, t]) => t.includes(`export interface ${iface}`))
    if (!hit) throw new Error(`views-catalogue: ${l.pkg} has no ${iface}`)
    if (tables.length === 0) source = `https://github.com/hackbuild/${l.repo}/blob/main/${l.dir}/src/${hit[0]}`
    tables.push({ name: iface, rows: readOptions(hit[1], iface) })
  }
  libs[l.pkg] = { source, tables }
}

// what installing a package also needs, for complete install lines: its peers,
// required and optional apart (Vue stays out: only a Vue page needs it)
const packages = {}
for (const r of ['hackbuild-browser-ai', 'hackbuild-motion', 'hackbuild-agents']) {
  for (const d of readdirSync(join(parent, r, 'packages'))) {
    const f = join(parent, r, 'packages', d, 'package.json')
    if (!existsSync(f)) continue
    const j = JSON.parse(readFileSync(f, 'utf8'))
    const meta = j.peerDependenciesMeta ?? {}
    const peers = Object.keys(j.peerDependencies ?? {}).filter((n) => n !== 'vue')
    packages[j.name] = { peers: peers.filter((n) => !meta[n]?.optional), optional: peers.filter((n) => meta[n]?.optional) }
  }
}

const json = JSON.stringify({ views, libs, packages }, null, 1) + '\n'
if (process.argv.includes('--check')) {
  const now = existsSync(OUT) ? readFileSync(OUT, 'utf8') : ''
  if (now !== json) { console.error('views-catalogue: src/docs/views.json is stale; run node tools/views-catalogue.mjs'); process.exit(1) }
  console.log(`views-catalogue: ${Object.keys(views).length} views, ${Object.keys(libs).length} libraries, up to date`)
} else {
  writeFileSync(OUT, json)
  console.log(`views-catalogue: ${Object.keys(views).length} views, ${Object.keys(libs).length} libraries, written`)
}
