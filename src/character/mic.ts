// the character bench's ears (step 13): hands free or push to talk, gated while it speaks. Live
// words fill the composer after what was typed; a finished line is sent.
import { nextTick, ref, watch, type Ref } from 'vue'
import type { MicState } from '@virgilvox/hackbuild-ui/vanilla'
import * as hub from '../models/hub.ts'
import { logEvent } from '../shell/shell'
import type { Ears } from './ears.ts'

const why = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\.+$/, '')

export function benchMic(o: { draft: Ref<string>; send: (text: string) => void; speaking: () => boolean; hold: (id: string) => Promise<unknown>; audio: () => AudioContext }) {
  const handsFree = ref(false)
  const micState = ref<MicState>('off')
  const micLevel = ref(0)
  let ears: Ears | null = null
  /** What the person had typed before the first live word of an utterance. */
  let typed: string | null = null
  let opening: Promise<Ears | null> | null = null
  async function openMicEars(): Promise<Ears | null> {
    opening ??= (async () => {
      micState.value = 'asking'
      try {
        const [{ addTranscribeRuntimes }, { defaultTranscribeId }, { hubTranscriber }, { openEars }] = await Promise.all([
          import('../transcribe/runtimes.ts'), import('@hackbuild/transcribe'), import('@hackbuild/listen'), import('./ears.ts'),
        ])
        await addTranscribeRuntimes()
        const id = defaultTranscribeId(hub.env.value?.webgpu ?? false)
        await o.hold(id)
        const ctx = o.audio()
        void ctx.resume().catch(() => undefined)
        ears = await openEars(ctx, hubTranscriber(hub.hub(), { model: id }), {
          state: (s) => { micState.value = s },
          level: (v) => { micLevel.value = v },
          // live words fill the composer while the person speaks, after what was typed
          interim: (i) => {
            typed ??= o.draft.value
            o.draft.value = (typed ? `${typed} ` : '') + i.text
          },
          heard: (t) => {
            typed = null
            o.draft.value = t
            void nextTick(() => {
              o.draft.value = ''
              o.send(t)
            })
          },
          dropped: (w) => {
            if (typed !== null) o.draft.value = typed
            typed = null
            logEvent('note', `character: the mic heard noise, not words: ${w}.`)
          },
          failed: (m) => logEvent('warn', `character: the mic stopped: ${m}.`),
        }, handsFree.value)
        ears.setTalking(o.speaking())
        return ears
      } catch (e) {
        micState.value = /blocked/.test(why(e)) ? 'blocked' : 'off'
        logEvent('warn', `character: ${why(e)}.`)
        return null
      } finally {
        opening = null
      }
    })()
    return opening
  }
  async function micStart(): Promise<void> {
    const e = ears ?? (await openMicEars())
    if (!e) return
    if (handsFree.value) e.setHandsFree(true)
    else e.press()
  }
  async function micStop(): Promise<void> {
    if (!ears) return
    if (handsFree.value) {
      ears.stop()
      ears = null
    } else await ears.release()
  }
  watch(handsFree, (on) => {
    ears?.setHandsFree(on)
    if (!on && micState.value !== 'off' && ears) micState.value = 'off'
  })
  return { handsFree, micState, micLevel, micStart, micStop, ears: () => ears }
}
