// the room's depth model: on the eye image through the hub, once a second while the stage runs,
// and its first reading as soon as it loads. Until it is in, or when it fails, depth comes from
// the eye's own render and the line says so.
import { computed, watch, type Ref } from 'vue'
import type { SenseRig } from '../senses/bind.ts'
import { tone } from '../vision/frame'
import * as hub from '../models/hub.ts'
import * as room from './state.ts'

export function roomDepth(o: { rig: () => SenseRig | null; eye: () => HTMLCanvasElement | null; source: Ref<string>; line: Ref<string> }) {
  let at = 0
  let busy = false
  const id = computed(() => room.picks.value.depth ?? room.slots.value.find((s) => s.slot === 'depth')?.options?.[0]?.value ?? null)
  const state = computed(() => (id.value ? hub.states.value[id.value]?.state ?? 'none' : 'none'))
  /** The depth model on the eye image, through the hub; until it is in, depth is the eye's own render. */
  async function read() {
    const model = id.value
    const r = o.rig()
    if (busy || !model || !r || state.value !== 'loaded') return
    // the eye image: the inset when it shows, else a frame drawn for the model alone
    let cv = o.eye()
    if (!cv) {
      cv = document.createElement('canvas')
      cv.width = 192
      cv.height = 108
      r.drawInset(cv, 'what it sees', tone('--hb-pink') || '#e0457b')
    }
    busy = true
    const t0 = performance.now()
    try {
      const { depth } = await import('@hackbuild/vision')
      const m = await depth(hub.hub(), cv, { model })
      const mid = m.data[Math.floor(m.height / 2) * m.width + Math.floor(m.width / 2)] ?? 0
      o.line.value = `model depth ahead ${mid.toFixed(2)} of ${m.range[1].toFixed(2)} (relative), ${m.width} by ${m.height}, ${Math.round(performance.now() - t0)} ms (measured)`
    } catch (e) {
      o.line.value = `the depth model failed: ${e instanceof Error ? e.message : String(e)}. depth comes from the eye's own render.`
      o.source.value = 'own render'
    } finally {
      busy = false
    }
  }
  // the first reading as soon as the model is in, even while the stage loop is paused off screen
  watch(state, (st) => { if (st === 'loaded' && o.source.value === 'depth model') void read() })
  watch(o.source, async (v) => {
    if (v !== 'depth model') { o.line.value = ''; return }
    const { addVisionRuntimes } = await import('../vision/runtimes.ts')
    await addVisionRuntimes()
    const model = id.value
    if (!model) { o.line.value = 'no depth model in the rack. depth comes from the eye\'s own render.'; o.source.value = 'own render'; return }
    o.line.value = `loading ${model}. until it is in, depth comes from the eye's own render.`
    if (state.value !== 'loaded') await hub.load(model)
    else void read()
  })
  /** Called each frame: a reading a second while the depth model is the source. */
  function tick(t: number) {
    if (o.source.value === 'depth model' && t - at >= 1) { at = t; void read() }
  }
  return { state, read, tick }
}
