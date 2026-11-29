// smoke-docs: every docs part page (research/DOCS-PLAN.md) from the hosted
// build served locally (the demos load samples/ beside the page), with ?stub (stand ins for this machine and the
// network, never weights). Each page opens under the one bar with the docs
// nav and its marker title; every view on it has a section whose demo
// starts (window.hbDocs says ok) and draws something, whose snippet is the
// demo file byte for byte, and whose props table has a row per prop of
// src/docs/views.json. Any console error or request off the page's server fails it.
//   npm run build && node tools/smoke-docs.mjs [page ...]
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launch, serveDir, settled } from './browse.mjs'

const argv = process.argv.slice(2)
if (!existsSync('dist/hosted/index.html')) throw new Error('no hosted build: run npm run build first')
const server = await serveDir(resolve('dist/hosted'))
const kebab = (n) => n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
// the pages, read from the registry source: id and views
const reg = readFileSync('src/docs/registry.ts', 'utf8')
const all = [...reg.matchAll(/\{ id: '([\w-]+)', title: '[^']+', cap: '\w+', line: '[^']*', views: \[([^\]]+)\][^\n]*\},?$/gm)]
  .map((m) => ({ id: m[1], views: [...m[2].matchAll(/'(\w+)'/g)].map((x) => x[1]) }))
  .filter((p) => existsSync(`src/docs/parts/${p.id}/${kebab(p.views[0])}.ts`))
const named = argv.filter((a) => !a.startsWith('--'))
const pages = named.length ? all.filter((p) => named.includes(p.id)) : all
const catalogue = JSON.parse(readFileSync('src/docs/views.json', 'utf8')).views
const chrome = await launch({ prefix: 'smoke-docs-', blockModels: true })
const done = []
try {
  for (const p of pages) {
    const page = await chrome.browser.newPage()
    const errors = []
    const off = []
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()) })
    page.on('pageerror', (x) => errors.push(String(x)))
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(server.base)) off.push(r.url()) })
    await page.setViewport({ width: 1440, height: 900 })
    const fail = (m) => { throw new Error(`${p.id}: ${m}`) }
    await page.goto(`${server.base}?stub#/parts/${p.id}`, { waitUntil: 'load' })
    await settled(page)
    await page.waitForSelector('.sx-doc .hb-docnav', { timeout: 10000 }).catch(() => fail('no docs nav'))
    await page.waitForFunction((n) => Object.keys(window.hbDocs ?? {}).length >= n, { timeout: 10000 }, p.views.length).catch(() => fail('not every demo reported'))
    const seen = await page.evaluate(() => ({ ...window.hbDocs }))
    for (const v of p.views) if (seen[v] !== 'ok') fail(`${v} did not start: ${seen[v]}`)
    const facts = await page.evaluate((views) => ({
      bars: document.querySelectorAll('[data-ux~="bar"]').length,
      title: document.querySelector('.sx-doc h1.hb-display')?.textContent?.trim() ?? '',
      here: document.querySelector('.hb-docnav-link.is-here')?.getAttribute('href') ?? '',
      views: views.map((v) => {
        const s = document.querySelector(`.sx-doc-view[data-view="${v}"]`)
        const host = s?.querySelector('.sx-doc-host')
        return {
          v,
          section: !!s,
          // a mount may make its host display: contents, so measure what it drew
          drawn: host ? [...host.querySelectorAll('*')].some((el) => el.getBoundingClientRect().height > 8) : false,
          code: s?.querySelector('.hb-codeblock pre')?.textContent ?? '',
          install: [...(s?.querySelectorAll('.hb-codeblock pre') ?? [])].map((x) => x.textContent).find((t) => t.startsWith('npm install')) ?? '',
          rows: s ? s.querySelectorAll('.hb-api tbody tr').length : 0,
        }
      }),
    }), p.views)
    if (facts.bars !== 1) fail(`${facts.bars} bars`)
    if (!facts.title) fail('no marker title')
    if (facts.here !== `#/parts/${p.id}`) fail(`nav marks ${facts.here || 'nothing'} as here`)
    for (const f of facts.views) {
      if (!f.section) fail(`${f.v} has no section`)
      if (!f.drawn) fail(`${f.v} drew nothing`)
      const src = readFileSync(`src/docs/parts/${p.id}/${kebab(f.v)}.ts`, 'utf8')
      if (f.code.trim() !== src.trim()) fail(`${f.v} snippet is not its demo file`)
      for (const m of src.matchAll(/from\s+["']((?:@[\w-]+\/)?[\w.-]+)/g)) if (!m[1].startsWith('.') && !f.install.split(' ').includes(m[1])) fail(`${f.v} install line lacks ${m[1]}: ${f.install}`)
      const want = (catalogue[f.v]?.props.length ?? 0) + (catalogue[f.v]?.options?.rows.length ?? 0)
      if (f.rows !== want) fail(`${f.v} tables have ${f.rows} rows, the catalogue ${want}`)
    }
    if (errors.length) fail(`console errors: ${errors.slice(0, 3).join(' | ')}`)
    if (off.length) fail(`requests off the page's server: ${off.slice(0, 3).join(' ')}`)
    done.push(`${p.id} (${p.views.length})`)
    await page.close()
  }
  // the library pages: the recipe or demo file runs, the snippet is that file, a table per options interface
  const libsSrc = readFileSync('src/docs/libs.ts', 'utf8')
  const libs = [...libsSrc.matchAll(/\{ id: '([\w-]+)', title: '[^']+', cap: '\w+', pkg: '([^']+)', line: '[^']*'(?:, recipe: '([\w/-]+)')? \}/g)]
    .map((m) => ({ id: m[1], pkg: m[2], recipe: m[3] }))
    .filter((l) => (l.recipe ? existsSync(`examples/${l.recipe}/example.ts`) : existsSync(`src/docs/libs/${l.id}.ts`)))
    .filter((l) => !named.length || named.includes(l.id))
  for (const l of libs) {
    const page = await chrome.browser.newPage()
    const errors = []
    const off = []
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()) })
    page.on('pageerror', (x) => errors.push(String(x)))
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(server.base)) off.push(r.url()) })
    await page.setViewport({ width: 1440, height: 900 })
    const fail = (m) => { throw new Error(`lib ${l.id}: ${m}`) }
    await page.goto(`${server.base}?stub#/lib/${l.id}`, { waitUntil: 'load' })
    await settled(page)
    await page.waitForFunction((id) => window.hbDocs?.[id], { timeout: 15000 }, l.id).catch(() => fail('the demo did not report'))
    const seen = await page.evaluate((id) => window.hbDocs[id], l.id)
    if (seen !== 'ok') fail(`did not start: ${seen}`)
    await new Promise((r) => setTimeout(r, 600))
    const facts = await page.evaluate(() => ({
      drawn: [...document.querySelectorAll('.sx-doc-host *')].some((el) => el.getBoundingClientRect().height > 8),
      code: document.querySelector('.sx-doc-view .hb-codeblock pre')?.textContent ?? '',
      install: [...document.querySelectorAll('.sx-doc-view .hb-codeblock pre')].map((x) => x.textContent).find((t) => t.startsWith('npm install')) ?? '',
      tables: document.querySelectorAll('.sx-doc-view .hb-api').length,
      here: document.querySelector('.hb-docnav-link.is-here')?.getAttribute('href') ?? '',
    }))
    if (!facts.drawn) fail('drew nothing')
    const src = readFileSync(l.recipe ? `examples/${l.recipe}/example.ts` : `src/docs/libs/${l.id}.ts`, 'utf8')
    if (facts.code.trim() !== src.trim()) fail('the snippet is not its file')
    for (const m of src.matchAll(/from\s+["']((?:@[\w-]+\/)?[\w.-]+)/g)) if (!m[1].startsWith('.') && !facts.install.split(' ').includes(m[1])) fail(`install line lacks ${m[1]}: ${facts.install}`)
    const want = JSON.parse(readFileSync('src/docs/views.json', 'utf8')).libs[l.pkg]?.tables.length ?? 0
    if (facts.tables !== want) fail(`${facts.tables} options tables, the catalogue ${want}`)
    if (facts.here !== `#/lib/${l.id}`) fail(`nav marks ${facts.here || 'nothing'}`)
    if (errors.length) fail(`console errors: ${errors.slice(0, 3).join(' | ')}`)
    if (off.length) fail(`requests off the page's server: ${off.slice(0, 3).join(' ')}`)
    done.push(`lib ${l.id}`)
    await page.close()
  }
} finally {
  await chrome.close()
  server.close()
}
console.log(`smoke-docs: ${done.length} pages pass: ${done.join(', ')}`)
