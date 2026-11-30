// app-stills: the pictures on home's demo cards, each a screenshot of the app
// itself from the hosted build on ?stub (no weights), with its sample loaded.
// Saved at 960 by 600 as public/samples/apps/<id>.jpg. Apps whose stub look
// says little (generate, room, relief) keep a screenshot of a real model run
// instead, taken by hand; pass their ids to retake them on ?stub.
// With --url (the dev server, where the test hooks also exist) the stills
// come from real models: each app loads its default model and runs its
// sample, and the shot waits for the result. This downloads weights.
//   npm run build && node tools/app-stills.mjs [id ...]
//   npx vite --host 127.0.0.1 --port 8792 & node tools/app-stills.mjs --url http://127.0.0.1:8792/ chat
import { mkdirSync } from 'node:fs'
import { launch, serveDir, settled } from './browse.mjs'

const press = (label) => `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)})?.click()`
const APPS = {
  chat: { route: '#/apps/chat', setup: 'window.hbExplorer.sample()', wait: 6000 },
  // the drop screen: the stub's lines say no model ran, and the sample sound is not speech
  transcribe: { route: '#/apps/transcribe', setup: '0', wait: 2000 },
  masks: { route: '#/apps/masks', setup: press('try the sample'), wait: 4000 },
  find: { route: '#/apps/vision', setup: press('try the sample'), wait: 5000 },
  character: { route: '#/apps/character', setup: "document.querySelector('.hb-gate-go')?.click()", wait: 9000 },
  relief: { route: '#/apps/relief', setup: press('try the sample'), wait: 4000 },
  room: { route: '#/apps/room', setup: "document.querySelector('.hb-gate-card select').value = 'rules'; document.querySelector('.hb-gate-card select').dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('.hb-gate-go')?.click()", wait: 8000 },
  generate: { route: '#/apps/generate', setup: "[...document.querySelectorAll('.xg-desk')].find((b) => b.classList.contains('hb-btn-go'))?.click()", wait: 6000 },
}
// real runs: setup is awaited in the page, done is polled until true
const REAL = {
  chat: { setup: 'await window.hbExplorer.pick.load(); await window.hbExplorer.sample()' },
  find: { setup: 'await window.hbExplorer.load(); await window.hbExplorer.sample(); await new Promise((r) => setTimeout(r, 300)); await window.hbExplorer.look()', done: 'window.__stillDone && window.hbExplorer.state().found.boxes.length > 0' },
}
const args = process.argv.slice(2)
const url = args.includes('--url') ? args[args.indexOf('--url') + 1] : null
const rest = args.filter((a, i) => a !== '--url' && args[i - 1] !== '--url')
// chat and vision read best from a real run (--url); masks, transcribe and character from ?stub
const DEFAULT = ['transcribe', 'masks', 'character']
const want = rest.length ? rest : DEFAULT
const out = 'public/samples/apps'
mkdirSync(out, { recursive: true })
const server = url ? { base: url, close() {} } : await serveDir('dist/hosted')
const chrome = await launch({ prefix: 'app-stills-', blockModels: !url })
try {
  for (const id of want) {
    const a = APPS[id]
    if (!a) throw new Error(`no app ${id}`)
    const page = await chrome.browser.newPage()
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 / 3 })
    await page.goto(`${server.base}${url ? '' : '?stub'}${a.route}`, { waitUntil: 'load' })
    await settled(page)
    await new Promise((r) => setTimeout(r, 1500))
    const real = url && REAL[id]
    if (real) {
      await page.waitForFunction(() => window.hbExplorer, { timeout: 30000 })
      await page.evaluate(`void (async () => { ${real.setup}; window.__stillDone = true })().catch((e) => console.error('still', e))`)
      await page.waitForFunction(real.done ?? 'window.__stillDone', { timeout: 600000, polling: 1000 }).catch(() => console.log(`app-stills: ${id} did not finish, shot as it stands`))
      await new Promise((r) => setTimeout(r, 1500))
    } else {
      await page.evaluate(a.setup).catch(() => {})
      await new Promise((r) => setTimeout(r, a.wait))
    }
    await page.screenshot({ path: `${out}/${id}.jpg`, type: 'jpeg', quality: 72 })
    console.log(`app-stills: ${out}/${id}.jpg`)
    await page.close()
  }
} finally { await chrome.close(); server.close() }
process.exit(0)
