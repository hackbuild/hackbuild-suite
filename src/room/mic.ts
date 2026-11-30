// the room's mic: a transcriber from the hub behind the character app's ears, the words heard so
// far as one live log row swapped in place, and each finished line sent as an order.
import { ref } from 'vue'
import type { MicState } from '@virgilvox/hackbuild-ui/vanilla'
import type { Ears } from '../character/ears.ts'
import * as hub from '../models/hub.ts'
import type { LiveRow, LogKind } from './world.ts'

export function roomMic(log: (kind: LogKind, text: string, row?: LiveRow) => number, send: (text: string) => unknown) {
  const mic = ref<MicState>('off')
  const micLevel = ref(0)
  let ears: Ears | null = null
  /** The live row that shows the words heard so far, swapped in place. */
  let hearingRow: number | undefined
  async function micStart() {
    mic.value = 'asking'
    try {
      const [{ addTranscribeRuntimes }, { defaultTranscribeId }, { hubTranscriber }, { openEars }] = await Promise.all([
        import('../transcribe/runtimes.ts'), import('@hackbuild/transcribe'), import('@hackbuild/listen'), import('../character/ears.ts'),
      ])
      await addTranscribeRuntimes()
      const id = defaultTranscribeId(hub.env.value?.webgpu ?? false)
      await hub.load(id)
      const ctx = new AudioContext()
      void ctx.resume().catch(() => undefined)
      ears = await openEars(ctx, hubTranscriber(hub.hub(), { model: id }), {
        state: (s) => { mic.value = s },
        level: (v) => { micLevel.value = v },
        interim: (i) => { hearingRow = log('note', `hearing: ${i.text}`, { id: hearingRow, live: true }) },
        heard: (t) => {
          if (hearingRow !== undefined) log('note', `heard: ${t}`, { id: hearingRow })
          hearingRow = undefined
          void send(t)
        },
        dropped: (why) => {
          if (hearingRow !== undefined) log('note', `heard noise, not words: ${why}.`, { id: hearingRow })
          else log('note', `the mic heard noise, not words: ${why}.`)
          hearingRow = undefined
        },
        failed: (m) => log('fail', `the mic stopped: ${m}.`),
      }, true)
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      mic.value = /blocked/.test(m) ? 'blocked' : 'off'
      log('fail', m)
    }
  }
  function micStop() {
    ears?.stop()
    ears = null
    mic.value = 'off'
  }
  return { mic, micLevel, micStart, micStop, ears: () => ears }
}
