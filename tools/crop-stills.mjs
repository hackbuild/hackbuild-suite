// crop-stills: cuts each app still in public/samples/apps to the app's stage,
// leaving out the 34 px bar and the right rack (at 960 by 600 the rack starts
// at x 707), so a card shows the picture at a size you can read. Run after
// tools/app-stills.mjs or after dropping in a hand taken screenshot.
//   node tools/crop-stills.mjs [id ...]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { launch } from './browse.mjs'

const dir = 'public/samples/apps'
// per app: the stage box at 960 by 600 (chat's stage is the conversation, left)
const BOX = { default: { x: 0, y: 35, w: 706, h: 565 }, find: { x: 38, y: 35, w: 668, h: 565 }, masks: { x: 38, y: 35, w: 668, h: 565 }, generate: { x: 253, y: 35, w: 707, h: 565 }, chat: { x: 70, y: 35, w: 500, h: 400 }, transcribe: { x: 163, y: 200, w: 380, h: 304 } }
const ids = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(dir).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4))
const chrome = await launch({ prefix: 'crop-' })
try {
  const page = await chrome.browser.newPage()
  for (const id of ids) {
    const b = BOX[id] ?? BOX.default
    const src = `data:image/jpeg;base64,${readFileSync(`${dir}/${id}.jpg`).toString('base64')}`
    const out = await page.evaluate(async (src, b) => {
      const img = new Image(); img.src = src; await img.decode()
      if (img.naturalWidth !== 960) return null // already cropped
      const c = document.createElement('canvas'); c.width = b.w; c.height = b.h
      c.getContext('2d').drawImage(img, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h)
      return c.toDataURL('image/jpeg', 0.78)
    }, src, b)
    if (!out) { console.log(`crop-stills: ${id} already cropped`); continue }
    writeFileSync(`${dir}/${id}.jpg`, Buffer.from(out.split(',')[1], 'base64'))
    console.log(`crop-stills: ${dir}/${id}.jpg ${b.w} by ${b.h}`)
  }
} finally { await chrome.close() }
process.exit(0)
