// smoke-home: the docs index (research/DOCS-PLAN.md) and the shell bar, from
// the hosted build served locally (thumbnails load samples/ beside the page). Home opens with no modal under one bar
// that holds the name and the menu; the docs nav marks the index; the marker
// title, the line on what this is and who it is for, the install line and
// the four layers lead; then a section per capability in order, a card for
// every live part page linking to it, with code and readme links; scrolling
// mounts each card's thumbnail (the part's own demo, inert) with no error;
// recipes and apps close the page with every example and app. The name
// still opens the switcher. Any request off the page's server fails the run.
//   npm run build && node tools/smoke-home.mjs
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launch, serveDir, settled } from './browse.mjs'

const argv = process.argv.slice(2)
if (!existsSync('dist/hosted/index.html')) throw new Error('no hosted build: run npm run build first')
const server = await serveDir(resolve('dist/hosted'))
const kebab = (n) => n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
const reg = readFileSync('src/docs/registry.ts', 'utf8')
const live = [...reg.matchAll(/\{ id: '([\w-]+)', title: '[^']+', cap: '(\w+)', line: '[^']*', views: \[([^\]]+)\][^\n]*\},?$/gm)]
  .map((m) => ({ id: m[1], cap: m[2], main: m[3].match(/'(\w+)'/)[1] }))
  .filter((p) => existsSync(`src/docs/parts/${p.id}/${kebab(p.main)}.ts`))
const CAPS = ['start', 'talk', 'listen', 'see', 'make', 'move', 'think']
const index = JSON.parse(readFileSync('examples/index.json', 'utf8'))
const examples = index.examples.filter((e) => existsSync(`examples/${e.job}/${e.id}/example.ts`))

const chrome = await launch({ prefix: 'smoke-home-', blockModels: true })
const page = await chrome.browser.newPage()
const errors = []
const off = []
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()) })
page.on('pageerror', (x) => errors.push(String(x)))
page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(server.base)) off.push(r.url()) })
const fail = (m) => { throw new Error(`smoke-home: ${m}`) }
try {
  await page.setViewport({ width: 1440, height: 900 })
  await page.goto(`${server.base}#/`, { waitUntil: 'load' })
  await settled(page)
  await page.waitForSelector('.sx-index .hb-docnav', { timeout: 10000 }).catch(() => fail('no docs nav'))
  const home = await page.evaluate(() => {
    const vis = (el) => el.checkVisibility({ checkVisibilityCSS: true }) && el.getBoundingClientRect().width > 0
    const bar = document.querySelector('[data-ux~="bar"]')
    return {
      modal: [...document.querySelectorAll('.hb-modal, [role=dialog]')].some(vis),
      bars: document.querySelectorAll('[data-ux~="bar"]').length,
      barHeight: bar?.getBoundingClientRect().height ?? 0,
      // the mark is the way home, not a control: counted on its own
      barControls: bar ? [...bar.querySelectorAll('button,a,input,select')].filter(vis).filter((e) => !e.classList.contains('sx-home')).length : 0,
      home: bar?.querySelector('a.sx-home')?.getAttribute('href') ?? '',
      here: document.querySelector('.hb-docnav-link.is-here')?.getAttribute('href') ?? '',
      title: document.querySelector('.sx-index h1.hb-display')?.textContent?.trim() ?? '',
      who: document.querySelector('.sx-index-who')?.textContent?.trim() ?? '',
      install: document.querySelector('.sx-index .hb-codeblock pre')?.textContent ?? '',
      layers: document.querySelectorAll('.sx-layers li').length,
      caps: [...document.querySelectorAll('#parts .sx-cap h2')].map((h) => h.id.replace('cap-', '')),
      cards: [...document.querySelectorAll('.sx-pcard:not(.is-lib) .sx-pcard-name')].map((a) => a.getAttribute('href') ?? ''),
      links: [...document.querySelectorAll('.sx-pcard:not(.is-lib)')].every((c) => [...c.querySelectorAll('.sx-pcard-links a')].map((a) => a.textContent.trim()).join() === 'page,code,readme'),
      recipes: document.querySelectorAll('#h-recipes ~ .sx-recipes li').length,
      apps: document.querySelectorAll('#apps .sx-recipes li').length,
    }
  })
  if (home.modal) fail('a modal over the first view')
  if (home.bars !== 1) fail(`${home.bars} bars`)
  if (home.barHeight > 52) fail(`the bar is ${home.barHeight} px`)
  if (home.barControls !== 2) fail(`the bar should hold the name and the menu, not ${home.barControls} controls`)
  if (!/#\/$/.test(home.home)) fail(`the mark should lead to the index, not ${home.home || 'nowhere'}`)
  if (home.here !== '#/') fail(`the nav marks ${home.here || 'nothing'} as here`)
  if (!home.title || !home.who) fail('no title or no line on who it is for')
  if (!/npm install/.test(home.install)) fail('no install line')
  if (home.layers !== 4) fail(`${home.layers} layers, not 4`)
  if (home.caps.join() !== CAPS.join()) fail(`capabilities ${home.caps.join()} not ${CAPS.join()}`)
  for (const p of live) if (!home.cards.some((h) => h.endsWith(`/parts/${p.id}`))) fail(`no card for ${p.id}`)
  if (!home.links) fail('a card without its page, code and readme links')
  if (home.recipes !== examples.length) fail(`${home.recipes} recipes, ${examples.length} examples built`)
  if (home.apps < 9) fail(`${home.apps} apps`)
  // scrolling mounts each thumbnail
  // each thumbnail draws while in view, and stops when it scrolls away
  const total = await page.$$eval('.sx-thumb', (t) => t.length)
  const drawn = new Set()
  let inert = true
  for (let i = 0; i < total; i++) {
    await page.evaluate((i) => document.querySelectorAll('.sx-thumb')[i].scrollIntoView({ block: 'center' }), i)
    await page.waitForFunction((i) => { const t = document.querySelectorAll('.sx-thumb')[i]; return [...t.querySelectorAll('.sx-thumb-live *')].some((el) => el.getBoundingClientRect().height > 4) || !!t.querySelector('.sx-thumb-none') }, { timeout: 8000 }, i).catch(() => {})
    const t = await page.evaluate((i) => { const t = document.querySelectorAll('.sx-thumb')[i]; return { ok: [...t.querySelectorAll('.sx-thumb-live *')].some((el) => el.getBoundingClientRect().height > 4) && !t.querySelector('.sx-thumb-none'), inert: !!t.querySelector('.sx-thumb-live')?.hasAttribute('inert') } }, i)
    if (t.ok) drawn.add(i)
    inert &&= t.inert
  }
  if (drawn.size !== total) fail(`${total - drawn.size} of ${total} thumbnails drew nothing in view`)
  if (!inert) fail('a thumbnail takes presses')
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await new Promise((r) => setTimeout(r, 600))
  const stillOn = await page.evaluate(() => document.querySelectorAll('.sx-thumb')[0].querySelectorAll('.sx-thumb-live *').length)
  if (stillOn) fail('the first thumbnail kept running out of view')
  const thumbs = { length: total }
  // the name still opens the switcher
  await page.evaluate(() => scrollTo(0, 0))
  await page.click('[data-ux~="bar"] button')
  await page.waitForSelector('.hb-palette:not([hidden])', { timeout: 3000 }).catch(() => fail('the name did not open the switcher'))
  if (errors.length) fail(`console errors: ${errors.slice(0, 3).join(' | ')}`)
  if (off.length) fail(`requests off the page's server: ${off.slice(0, 3).join(' ')}`)
  console.log(`smoke-home: ok. no modal, one ${home.barHeight} px bar with the name and the menu, the index marked in the nav, title, who it is for, install line, 4 layers, 7 capabilities in order, ${home.cards.length} part cards with page, code and readme, ${thumbs.length} live thumbnails drawn and inert in view and stopped out of it, ${home.recipes} recipes, ${home.apps} apps, the switcher opens, 0 requests off the page's server (measured)`)
} finally {
  await chrome.close()
  server.close()
}
