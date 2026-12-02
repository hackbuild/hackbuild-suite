// smoke-x-room: the room explorer (#/apps/room) on ?stub, from the hosted
// build, with model hosts and weight files blocked, laid out as arbor (the
// owner's embodied twin, 2026-12-02). The gate wakes him on the reflex brain
// with one pink and no download; the rack has arbor's six tabs; the bar over
// it holds his status, prompted or free run, and stop; the chip "pick up the
// ball and toss it" runs walk_to, pick_up and toss on the rules and shows as
// act lines in the talk log; the eye inset draws at the bottom left and the
// map opens from the body tab; memory takes a rule; tier 1 in the brain tab
// loads the standard set's stand ins and the brain answers in json.
//   npm run build && node tools/smoke-x-room.mjs
import { existsSync } from 'node:fs'
import { launch, serveDir, settled } from './browse.mjs'

if (!existsSync('dist/hosted/index.html')) throw new Error('no hosted build: run npm run build first')
const server = await serveDir('dist/hosted')
const chrome = await launch({ prefix: 'smoke-x-room-', blockModels: true })
const errors = []
const fail = (m) => { throw new Error(m) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  const page = await chrome.browser.newPage()
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.setViewport({ width: 1440, height: 900 })
  await page.goto(`${server.base}?stub#/apps/room`, { waitUntil: 'load' })
  await settled(page)
  await page.waitForSelector('.hb-gate-go', { timeout: 10000 }).catch(() => fail('no gate'))
  const gate = await page.evaluate(() => ({
    pink: [...document.querySelectorAll('.hb-btn-go')].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()),
    selects: document.querySelectorAll('.hb-gate-card select').length,
    note: document.querySelector('.hb-gate-note')?.textContent ?? '',
  }))
  if (gate.pink.length !== 1 || gate.pink[0] !== 'wake him up') fail(`gate pink: ${gate.pink.join(', ')}`)
  if (gate.selects) fail('the gate asks for models; arbor wakes on the reflex brain')
  if (!/reflex brain with no model/.test(gate.note)) fail(`gate note: ${gate.note}`)
  const parts = await page.evaluate(() => { const b = document.querySelector('[data-app-parts]'); return b ? { original: b.textContent.includes('arbor'), links: b.querySelectorAll('a[href*="/parts/"]').length } : null })
  if (!parts || !parts.original || parts.links < 8) fail(`made from block: ${JSON.stringify(parts)}`)

  // the reflex brain: no download, arbor's six tabs and the bar over the rack
  await page.click('.hb-gate-go')
  await page.waitForSelector('.hb-rack [role=tab]', { timeout: 8000 }).catch(() => fail('waking did not open the rack'))
  const tabs = await page.$$eval('.hb-rack [role=tab]', (t) => t.map((x) => x.textContent.trim()))
  if (tabs.join(' ') !== 'talk mind memory body brain voice') fail(`tabs: ${tabs.join(', ')}`)
  const bar = await page.evaluate(() => { const b = document.querySelector('.sx-x-bar'); return b ? b.textContent.replace(/\s+/g, ' ').trim().toLowerCase() : '' })
  for (const w of ['idle', 'prompted', 'free run', 'stop']) if (!bar.includes(w)) fail(`the bar lacks ${w}: ${bar}`)
  const chip = (label) => page.evaluate((l) => [...document.querySelectorAll('.sx-x-chip')].find((b) => b.textContent.trim() === l)?.click(), label)
  const chips = await page.$$eval('.sx-x-chip', (b) => b.map((x) => x.textContent.trim()))
  if (chips.length !== 11 || chips[0] !== 'look around' || !chips.includes('pick up the ball and toss it')) fail(`chips: ${chips.join(' | ')}`)
  await chip('pick up the ball and toss it')
  await page.waitForFunction(() => /toss\(\) : i tossed the ball/.test(document.querySelector('.sx-x-log').textContent), { timeout: 20000 }).catch(() => fail('the toss did not run'))
  const acts = await page.$$eval('.sx-x-log li.is-act', (l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()))
  if (!acts.some((a) => /^act ?walk_to\(ball\)/.test(a)) || !acts.some((a) => /^act ?pick_up\(ball\)/.test(a))) fail(`act lines: ${acts.join(' | ')}`)
  if (!(await page.$('.sx-x-compose button[aria-label]'))) fail('talk has no mic')
  await chip('bring me the wrench')
  await page.waitForFunction(() => /here is the wrench/.test(document.querySelector('.sx-x-log').textContent), { timeout: 30000 }).catch(() => fail('bring me the wrench did not finish'))

  // the eye draws at the bottom left of the stage
  const eye = await page.evaluate(() => {
    const c = document.querySelector('.hb-lay-inset canvas')
    if (!c) return null
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let n = 0
    for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2] > 0 ? 1 : 0
    const r = c.closest('.hb-lay-inset').getBoundingClientRect()
    const s = c.closest('.hb-lay-body').querySelector('section').getBoundingClientRect()
    return { lit: n, bottomGap: Math.round(s.bottom - r.bottom), leftGap: Math.round(r.left - s.left) }
  })
  if (!eye || !eye.lit) fail('the eye inset drew nothing')
  if (eye.bottomGap > 40 || eye.leftGap > 40) fail(`the eye inset is not at the bottom left: ${JSON.stringify(eye)}`)

  const tab = (name) => page.evaluate((n) => [...document.querySelectorAll('.hb-rack [role=tab]')].find((t) => t.textContent.trim() === n).click(), name)
  const pane = () => page.$eval('.hb-rack-pane:not([hidden])', (p) => p.textContent)
  await tab('mind')
  const mind = await pane()
  for (const w of ['state', 'reflex (no model)', 'drives', 'in view', 'seen earlier', 'last prompt and reply', 'pick_up(ball)']) if (!mind.includes(w)) fail(`mind tab lacks ${w}`)

  // memory takes a rule
  await tab('memory')
  await page.type('.hb-rack-pane:not([hidden]) input[type=text][placeholder^="rule"]', 'rule: mugs live on the shelf')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => /mugs live on the shelf/.test(document.querySelector('.hb-rack-pane:not([hidden]) .hb-mempanel').textContent), { timeout: 4000 }).catch(() => fail('the rule did not land in memory'))
  const mem = await pane()
  for (const w of ['rules', 'consolidate', 'bake into a file', 'forget episodes']) if (!mem.includes(w)) fail(`memory tab lacks ${w}`)

  // the body: its file, its tools, and the map from its toggle
  await tab('body')
  const body = await pane()
  for (const w of ['load model', 'tools', 'toss', 'walk_to', 'grippers', 'camera follows him', 'map', 'new random room']) if (!body.includes(w)) fail(`body tab lacks ${w}`)
  await page.evaluate(() => [...document.querySelectorAll('.hb-rack-pane:not([hidden]) [role=switch]')].find((b) => b.querySelector('.hb-togrow-label')?.textContent.trim() === 'map')?.click())
  await wait(600)
  if ((await page.$$('.hb-lay-inset canvas')).length < 2) fail('the map toggle did not open the map inset')

  await tab('voice')
  const voice = await pane()
  for (const w of ['test line', 'mute', 'voice clone']) if (!voice.includes(w)) fail(`voice tab lacks ${w}`)

  // tier 1: the standard set loads its stand ins, and the brain decides in json
  await tab('brain')
  const brain = await pane()
  for (const w of ['tier 0', 'tier 1', 'tier 2', 'use reflex brain', 'download and use', 'connect and use', 'send the eye frame', 'it stays in this browser', 'extra soul']) if (!brain.includes(w)) fail(`brain tab lacks ${w}`)
  await page.evaluate(() => {
    const s = [...document.querySelectorAll('.hb-rack-pane:not([hidden]) select')].find((x) => [...x.options].some((o) => o.value === 'standard'))
    s.value = 'standard'
    s.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.evaluate(() => [...document.querySelectorAll('.hb-rack-pane:not([hidden]) button')].find((b) => b.textContent.trim() === 'download and use').click())
  await page.waitForFunction(() => /the model decides in json/.test(document.querySelector('.hb-rack-pane:not([hidden])').textContent), { timeout: 15000 }).catch(() => fail('tier 1 did not load the standard stand ins'))
  await tab('talk')
  await page.type('.sx-x-compose input', 'where are you')
  await page.click('.sx-x-compose .hb-btn-go')
  await page.waitForFunction(() => /stand in reply/.test(document.body.textContent), { timeout: 15000 }).catch(() => fail('the brain did not answer in json'))
  // choosing another set without loading it keeps the loaded brain (review)
  await tab('brain')
  await page.evaluate(() => {
    const s = [...document.querySelectorAll('.hb-rack-pane:not([hidden]) select')].find((x) => [...x.options].some((o) => o.value === 'feather'))
    s.value = 'feather'
    s.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await wait(800)
  await tab('talk')
  const before = await page.$$eval('.sx-x-log li', (l) => l.length)
  await page.type('.sx-x-compose input', 'where are you now')
  await page.click('.sx-x-compose .hb-btn-go')
  await page.waitForFunction((n) => document.querySelectorAll('.sx-x-log li').length > n + 1, { timeout: 15000 }, before).catch(() => fail('no answer after choosing another set'))
  await wait(1500)
  const after = await page.$$eval('.sx-x-log li', (l) => l.slice(-4).map((x) => x.textContent).join(' | '))
  if (/no brain is loaded/.test(after)) fail(`choosing another set dropped the brain: ${after}`)
  if (errors.length) fail(`console errors:\n${errors.join('\n')}`)
  console.log(`smoke-x-room: ok. arbor's gate with one pink and no download, ${tabs.length} tabs, the bar (${bar}), ${chips.length} chips, the toss ran on the rules as ${acts.length} act lines, the eye drew ${eye.lit} lit pixels at the bottom left, the map opened from the body tab, a rule landed in memory, tier 1 loaded the standard stand ins and the brain answered in json (measured)`)
} finally {
  await chrome.close()
  server.close?.()
}
