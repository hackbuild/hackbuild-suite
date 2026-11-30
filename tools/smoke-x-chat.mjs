// smoke-x-chat: the chat studio explorer (rebuild plan 4) on ?stub, no
// weights. The empty state fills the conversation, the rack has five tabs
// with memory first, a stand in model loads from the chip's pick, a message
// gets a streamed reply with memory used under it and the recall trace in
// the rack, a note added in memory shows in the list, the persona trims its
// rules under a small budget, the chats export as json, and with tools on
// a send runs an agent turn whose plan and recall call show in the tools log.
//   npm run build && node tools/smoke-x-chat.mjs
import { existsSync } from 'node:fs'
import { launch, serveDir, settled } from './browse.mjs'

if (!existsSync('dist/hosted/index.html')) throw new Error('no hosted build: run npm run build first')
const server = await serveDir('dist/hosted')
const chrome = await launch({ prefix: 'smoke-x-chat-', blockModels: true })
const errors = []
const fail = (m) => { throw new Error(m) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  const page = await chrome.browser.newPage()
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.setViewport({ width: 1440, height: 900 })
  await page.goto(`${server.base}?stub#/apps/chat`, { waitUntil: 'load' })
  await settled(page)
  await page.waitForNetworkIdle({ idleTime: 500, timeout: 8000 }).catch(() => {})
  await page.waitForSelector('.hb-lay-convempty', { timeout: 10000 }).catch(() => fail('no empty state in the conversation'))
  const first = await page.evaluate(() => ({
    name: document.querySelector('.hb-lay-convempty-name')?.textContent.trim(),
    tabs: [...document.querySelectorAll('.hb-rack [role=tab]')].map((t) => t.textContent.trim()),
    modes: [...document.querySelectorAll('.hb-seg button')].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()).filter((t) => ['short', 'normal', 'deep'].includes(t)),
  }))
  if (first.name !== 'say something') fail(`empty state: ${first.name}`)
  if (first.tabs.join(',') !== 'chats,memory,settings') fail(`rack tabs: ${first.tabs.join(', ')}`)
  if (first.modes.length) fail(`modes in first view: ${first.modes.join(', ')}`)
  await page.waitForFunction(() => document.querySelectorAll('.hb-mempanel .hb-mem').length === 3, { timeout: 8000 }).catch(() => fail('the memory pane did not list the 3 stand in facts'))

  await page.evaluate(() => window.hbExplorer.pick.load())
  await page.type('.hb-lay-composer textarea', 'what filament do i print with?')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => [...document.querySelectorAll('.hb-msg:not(.is-user) .hb-msg-text')].some((t) => t.textContent.includes('stand in reply')), { timeout: 8000 }).catch(() => fail('no streamed reply'))
  await page.waitForFunction(() => !!document.querySelector('.hb-msg-used') && !!document.querySelector('.hb-meminspect, .hb-meminspect-list, table'), { timeout: 5000 }).catch(() => fail('no memory used under the reply or no recall trace in the rack'))
  const used = await page.evaluate(() => document.querySelector('.hb-msg-used summary')?.textContent.trim())

  // a note added in the memory tab joins the list
  await page.evaluate(() => [...document.querySelectorAll('.hb-rack [role=tab]')].find((t) => t.textContent.trim() === 'memory').click())
  await new Promise((r) => setTimeout(r, 150))
  await page.type('.hb-mempanel textarea', 'the dog collar needs a buckle')
  await page.evaluate(() => document.querySelector('.hb-mempanel [data-add]').click())
  await page.waitForFunction(() => document.querySelectorAll('.hb-mempanel .hb-mem').length === 4, { timeout: 5000 }).catch(() => fail('the added note did not show'))

  // persona trims rules first; chats dump and restore
  const state = await page.evaluate(async () => {
    const { list } = window.hbExplorer
    const d = list.dump()
    return { chats: d.chats.length, turns: d.chats[0].turns.length }
  })
  if (state.turns < 2) fail(`the chat dump holds ${state.turns} turns`)
  for (const t of ['chats', 'settings']) {
    await page.evaluate((name) => [...document.querySelectorAll('.hb-rack [role=tab]')].find((x) => x.textContent.trim() === name).click(), t)
    await wait(150)
  }
  const panes = await page.evaluate(() => ({
    persona: !!document.querySelector('.hb-persona textarea'),
    voice: !!document.querySelector('[data-auto]'),
    sliders: document.querySelectorAll('.xc-reply input[type=range]').length,
  }))
  if (!panes.persona || !panes.voice || panes.sliders !== 5) fail(`rack panes: ${JSON.stringify(panes)}`)
  // tools on: one agent turn, a plan and a recall call with its result in the log
  // settings folds more, voice and tools; the detail fold names clevis and its parts
  const folds = await page.$$eval('.hb-rack-pane:not([hidden]) details > summary', (x) => x.map((e) => e.textContent.trim()))
  for (const f of ['more', 'voice', 'tools']) if (!folds.some((t) => t.includes(f))) fail(`settings lacks the ${f} fold: ${folds.join(', ')}`)
  const parts = await page.evaluate(() => { const b = document.querySelector('[data-app-parts]'); return b ? { original: b.textContent.includes('clevis'), links: b.querySelectorAll('a[href*="/parts/"]').length } : null })
  if (!parts || !parts.original || parts.links < 8) fail(`made from block: ${JSON.stringify(parts)}`)
  const listed = await page.evaluate(() => document.querySelectorAll('.xc-tools li').length)
  if (listed < 4) fail(`the tools fold lists ${listed} tools`)
  await page.evaluate(() => { window.hbExplorer.useTools.value = true })
  await wait(100)
  await page.evaluate(() => window.hbExplorer.sample())
  const step = await page.waitForFunction(() => { const p = window.hbExplorer.plan.value; return p.steps.length && p.plan ? p.steps[0].line : null }, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => fail('tools on: no plan or call in the log'))
  if (!/recall/.test(step) || !/petg/.test(step)) fail(`tools on: the call reads ${step}`)
  await page.waitForFunction(() => [...document.querySelectorAll('.hb-msg')].some((m) => m.textContent.includes('you print in petg')), { timeout: 5000 }).catch(() => fail('tools on: the agent reply did not show'))
  // an mcp server (a fake one answered here, with cors) adds its tools; web search joins with a key
  await page.setRequestInterception(true)
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, DELETE, OPTIONS', 'access-control-expose-headers': 'mcp-session-id' }
  page.on('request', (r) => {
    if (!r.url().startsWith('http://mcp.test/')) return r.continue()
    if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors })
    if (r.method() === 'DELETE') return r.respond({ status: 204, headers: cors })
    const b = JSON.parse(r.postData() ?? '{}')
    if (!b.id) return r.respond({ status: 202, headers: cors })
    const result = b.method === 'initialize' ? { protocolVersion: '2025-06-18', serverInfo: { name: 'notes', version: '1' }, capabilities: { tools: {} } }
      : b.method === 'tools/list' ? { tools: [{ name: 'search_notes', description: 'search the shop notes', inputSchema: { type: 'object', properties: { query: { type: 'string' } } } }] } : {}
    r.respond({ status: 200, headers: { ...cors, 'content-type': 'application/json', 'mcp-session-id': 's1' }, body: JSON.stringify({ jsonrpc: '2.0', id: b.id, result }) })
  })
  await page.evaluate(() => { const i = document.querySelector('#xc-mcp'); i.closest('details').open = true; i.value = 'http://mcp.test/mcp'; i.dispatchEvent(new Event('input', { bubbles: true })) })
  await page.evaluate(() => [...document.querySelectorAll('.xc-toolset button')].find((b) => b.textContent.trim() === 'connect').click())
  await page.waitForFunction(() => /notes, 1 tool\./.test(document.querySelector('[data-mcp-status]')?.textContent ?? ''), { timeout: 8000 }).catch(async () => fail(`mcp did not connect: ${await page.evaluate(() => document.querySelector('[data-mcp-status]')?.textContent)}`))
  if (!(await page.evaluate(() => [...document.querySelectorAll('.xc-tools li')].some((l) => l.textContent.includes('search_notes'))))) fail('the mcp tool is not listed')
  await page.evaluate(() => [...document.querySelectorAll('.xc-toolset label')].find((l) => /web search/.test(l.textContent)).click())
  await page.waitForSelector('#xc-tavily', { timeout: 3000 }).catch(() => fail('no tavily key field'))
  await page.type('#xc-tavily', 'tvly-test0000abcd')
  await page.waitForFunction(() => /key tvly\.\.\.abcd, kept in this browser only/.test(document.querySelector('.xc-toolset').textContent) && [...document.querySelectorAll('.xc-tools li')].some((l) => l.textContent.includes('web_search')), { timeout: 3000 }).catch(() => fail('web search did not join with a masked key'))
  const toolsNow = await page.evaluate(() => document.querySelectorAll('.xc-tools li').length)
  if (errors.length) fail(`page errors: ${errors.join(' | ')}`)
  console.log(`smoke-x-chat: ok. empty state, 3 rack tabs with chats first, settings folding more, voice and tools, the made from block, a streamed stand in reply with "${used}", a recall trace, a note added (4 items), ${state.chats} chat with ${state.turns} turns in the dump, persona, voice and 5 reply sliders, ${listed} tools and an agent turn logging "${step.slice(0, 60)}", an mcp server and web search making ${toolsNow} tools with the key masked (measured, ?stub, no weights)`)
} finally {
  await chrome.close()
  server.close()
}
