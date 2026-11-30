// the twin mode's three slots (design 3.9, section 5 item 5), filled only by a dropped file. The
// body and voice are held in memory; "keep on this device" stores them as local blobs the card
// points at, and unticking it deletes them from this browser. The persona is written into the card.
import { computed, nextTick, ref, shallowRef, watch, type ComputedRef } from 'vue'
import type { HbReasonRow } from '@virgilvox/hackbuild-ui'
import type { DropRoute } from '@virgilvox/hackbuild-ui/vanilla'
import type { CardV2 } from '@hackbuild/character'
import { ws, type UseDocument } from '../workspace/state'
import { blobRef } from '../workspace/workspace.ts'
import { logEvent } from '../shell/shell'
import { EXT, extOf, setExt, withPersona } from './sheet.ts'
import { BODY_ACCEPT, PERSONA_ACCEPT, personaFrom, sizeOf, slotOf, VOICE_ACCEPT, whereLine, type SlotKey, type TwinExt } from './twin.ts'

const why = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\.+$/, '')

export function twinSlots(o: { doc: UseDocument<CardV2>; card: ComputedRef<CardV2>; name: () => string }) {
  const { doc, card } = o
  const mode = ref<'character' | 'twin'>('character')
  const twinBody = shallowRef<File | null>(null)
  const twinVoice = shallowRef<File | null>(null)
  const twinPersona = ref('')
  const twinError = ref('')
  const keep = ref(false)
  const twinEmpty = computed(() => !twinBody.value && !twinVoice.value && !twinPersona.value)
  const twinRows = computed<HbReasonRow[]>(() => {
    const where = keep.value ? 'kept in this browser, local only.' : 'in this tab only, in memory.'
    return [
      { key: 'body', label: 'body', value: twinBody.value ? `${twinBody.value.name}, ${sizeOf(twinBody.value.size)}` : 'empty', why: twinBody.value ? where : 'drop a glb, vrm, pmx or pmd. the mannequin stands in until then.' },
      { key: 'voice', label: 'voice', value: twinVoice.value ? `${twinVoice.value.name}, ${sizeOf(twinVoice.value.size)}` : 'empty', why: twinVoice.value ? `${where} pocket tts clones it at wake.` : 'drop a wav of your voice, 8 s or more.' },
      { key: 'persona', label: 'persona', value: twinPersona.value || 'empty', why: twinPersona.value ? 'written into the character. it is text and exports with it.' : 'drop a persona json or a character card.' },
    ]
  })
  async function ensureDoc(): Promise<void> {
    if (!doc.doc.value) await doc.create(o.name())
  }
  const twinOf = (): TwinExt | undefined => extOf(card.value).twin
  async function storeTwin(): Promise<void> {
    await ensureDoc()
    const before = twinOf()
    const t: TwinExt = { keep: true }
    for (const [k, f] of [['body', twinBody.value], ['voice', twinVoice.value]] as const) {
      if (f) t[k] = blobRef(await ws.putBlob(new Uint8Array(await f.arrayBuffer()), { name: f.name, type: f.type || (k === 'body' ? 'model/gltf-binary' : 'audio/wav'), local: true }))
    }
    doc.edit((c) => setExt(c, { twin: t }))
    for (const k of ['body', 'voice'] as const) {
      const h = before?.[k]?.$blob
      if (h && h !== t[k]?.$blob) await ws.deleteBlob(h)
    }
  }
  async function forgetTwin(): Promise<void> {
    const t = twinOf()
    if (!t) return
    doc.edit((c) => {
      const x = { ...extOf(c) }
      delete x.twin
      c.data.extensions = { ...c.data.extensions, [EXT]: x }
      return c
    })
    for (const k of ['body', 'voice'] as const) if (t[k]) await ws.deleteBlob(t[k]!.$blob)
  }
  let restoring = false
  watch(keep, (on) => {
    if (restoring) return
    void (on ? storeTwin() : forgetTwin()).then(() => logEvent('note', `twin: ${whereLine(on)}`))
  })
  async function restoreTwin(): Promise<void> {
    const t = twinOf()
    if (!t) return
    restoring = true
    for (const k of ['body', 'voice'] as const) {
      const b = t[k] && (await ws.getBlob(t[k]!.$blob))
      if (b) (k === 'body' ? twinBody : twinVoice).value = new File([b.data as Uint8Array<ArrayBuffer>], b.name, { type: b.type })
    }
    keep.value = true
    mode.value = 'twin'
    await nextTick()
    restoring = false
  }
  async function fillSlot(slot: SlotKey, files: File[]): Promise<void> {
    const f = files[0]
    if (!f) return
    twinError.value = ''
    if (slot === 'persona') {
      try {
        const p = personaFrom(JSON.parse(await f.text()))
        await ensureDoc()
        doc.edit((c) => withPersona(c, p))
        twinPersona.value = `${p.name}, from ${f.name}`
      } catch (e) {
        twinError.value = e instanceof SyntaxError ? `${f.name} is not json.` : why(e) + '.'
      }
      return
    }
    ;(slot === 'body' ? twinBody : twinVoice).value = f
    if (keep.value) await storeTwin()
  }
  async function clearSlot(slot: string): Promise<void> {
    if (slot === 'persona') twinPersona.value = ''
    else (slot === 'body' ? twinBody : twinVoice).value = null
    if (keep.value && slot !== 'persona') await storeTwin()
  }
  const twinRoutes: DropRoute[] = [
    { name: 'body', accept: BODY_ACCEPT, on: (f) => void fillSlot('body', f) },
    { name: 'voice', accept: VOICE_ACCEPT, on: (f) => void fillSlot('voice', f) },
    { name: 'persona', accept: PERSONA_ACCEPT, on: (f) => void fillSlot('persona', f) },
  ]
  const twinReject = (files: File[]) => {
    const f = files.find((x) => !slotOf(x))
    twinError.value = f ? `${f.name} fills no slot. the body takes a glb, vrm, pmx or pmd, the voice a wav, the persona a json.` : ''
  }
  const twinOn = computed(() => mode.value === 'twin')
  return { mode, twinBody, twinVoice, twinPersona, twinError, keep, twinEmpty, twinRows, ensureDoc, restoreTwin, fillSlot, clearSlot, twinRoutes, twinReject, twinOn }
}
