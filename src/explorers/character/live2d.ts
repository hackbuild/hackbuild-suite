// a live2d body for the character app (ferrule took live2d models too): drawn on a canvas in the
// stage's subject, under its corner tools, hidden until a model opens. Its mouth reads the same
// lip sync level the 3d body's mouth reads, its head turns toward the pointer, its hair and cloth
// swing on the model's physics, and a motion plays when asked. Live2D's cubism core loads from live2d the first time, under its own licence.
import { ref, shallowRef } from 'vue'
import { CUBISM_CORE_LICENCE, createLive2D, filesFrom, modelFromFiles, type Live2DModel } from '@hackbuild/live2d'

/** The 3d body's lip sync, as much of it as the live2d face reads. */
type Lip = { update: (t: number, dt: number) => { open: number }; __tapped?: boolean }

export function live2dBody(o: { lip: () => Lip | undefined; framing: () => 'bust' | 'full'; onName: (name: string) => void }) {
  const model = shallowRef<Live2DModel | null>(null)
  const note = ref('')
  let canvas: HTMLCanvasElement | null = null
  let mouthOpen = 0
  let raf = 0
  let ro: ResizeObserver | null = null

  // the stage's body runs a LipSync each frame; reading its frames gives the mouth level the
  // live2d face uses, without a second analyser on the same audio
  function tapLips() {
    const lip = o.lip()
    if (!lip || lip.__tapped) return
    const update = lip.update.bind(lip)
    lip.update = (t, dt) => { const f = update(t, dt); mouthOpen = f.open; return f }
    lip.__tapped = true
  }

  function look(e: PointerEvent) {
    if (!canvas || !model.value) return
    const b = canvas.getBoundingClientRect()
    model.value.look(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2)
  }

  /** Puts the canvas in the stage's subject, before its corner tools. */
  function mount(stageEl: HTMLElement) {
    const c = document.createElement('canvas')
    c.className = 'sx-l2d'
    c.setAttribute('aria-label', 'the live2d body')
    c.style.display = 'none'
    c.addEventListener('pointermove', look)
    const subject = stageEl.querySelector('.hb-lay-subject')
    subject?.insertBefore(c, subject.querySelector('.hb-ov'))
    canvas = c
    ro = new ResizeObserver(() => model.value?.resize())
    ro.observe(c)
  }

  function drop() {
    cancelAnimationFrame(raf)
    model.value?.dispose()
    model.value = null
    note.value = ''
    if (canvas) canvas.style.display = 'none'
  }

  async function use(list: FileList | null) {
    if (!list?.length || !canvas) return
    drop()
    note.value = 'reading the live2d model.'
    try {
      const src = await modelFromFiles(await filesFrom(list))
      canvas.style.display = 'block'
      note.value = `opening ${src.name}. ${CUBISM_CORE_LICENCE}`
      const m = await createLive2D(canvas, src, { frame: o.framing() })
      model.value = m
      o.onName(`${m.name}, a live2d model`)
      note.value = `${m.expressions.length} expressions, ${Object.values(m.motions).reduce((a, b) => a + b, 0)} motions, ${m.physics ? `${m.physics} physics ${m.physics === 1 ? 'chain' : 'chains'}` : 'no physics'}${m.missing.length ? `; ${m.missing.length} files it names are missing` : ''}. the cubism core is live2d's, under its own licence.`
      tapLips()
      const tick = () => { m.mouth(mouthOpen); raf = requestAnimationFrame(tick) }
      raf = requestAnimationFrame(tick)
    } catch (e) {
      note.value = e instanceof Error ? e.message : String(e)
    }
  }

  /** A motion from any group but idle, at random. */
  function motion() {
    const m = model.value
    if (!m) return
    const groups = Object.keys(m.motions).filter((g) => !/idle/i.test(g))
    if (groups.length) m.motion(groups[Math.floor(Math.random() * groups.length)]!)
  }

  function dispose() {
    drop()
    ro?.disconnect()
    canvas?.remove()
  }

  return { model, note, mount, use, drop, motion, tapLips, frame: (f: 'bust' | 'full') => model.value?.frame(f), dispose }
}
