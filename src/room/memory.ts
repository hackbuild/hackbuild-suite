// the room agent's memory: opened on first use, searched with the recall trace, added to, forgotten,
// imported and consolidated by hand, and read back as the three notes a turn recalls. Every change
// is a line in the room's log.
import { ref, shallowRef } from 'vue'
import type { HbMemoryEntry } from '@virgilvox/hackbuild-ui'
import type { Memory } from '@hackbuild/memory'
import { toEntries, traceEntries } from '../memory/lines.ts'
import type { LogKind } from './world.ts'

export function roomMemory(log: (kind: LogKind, text: string) => unknown) {
  const mem = shallowRef<Memory | null>(null)
  const memItems = ref<HbMemoryEntry[]>([])
  const memQuery = ref('')
  const memKind = ref('')
  const memFound = ref<HbMemoryEntry[] | null>(null)
  async function memOpen(): Promise<Memory | null> {
    if (mem.value) return mem.value
    try {
      const { memory } = await import('../memory/store.ts')
      mem.value = await memory('room')
      await memRefresh()
    } catch (e) {
      log('fail', `memory did not open: ${e instanceof Error ? e.message : String(e)}.`)
    }
    return mem.value
  }
  async function memRefresh() {
    const m = mem.value
    if (m) memItems.value = toEntries(m.all(), m.core.lines)
  }
  async function memSearch(q: string) {
    const m = mem.value
    if (!m || !q.trim()) { memFound.value = null; return }
    memFound.value = traceEntries(await m.explain(q, { k: 6 }), m.all())
  }
  async function memAdd(e: { text: string; kind: string }) {
    const m = await memOpen()
    if (!m) return
    const r = await m.add(e.text, { kind: e.kind as 'fact', meta: { from: 'room' } })
    log('note', r.merged ? `strengthened a memory like: ${e.text}` : `kept in memory: ${e.text}`)
    await memRefresh()
  }
  async function memForget(id: string) {
    const m = mem.value
    if (!m) return
    await m.remove([Number(id)])
    log('note', 'forgot one memory.')
    await memRefresh()
  }
  async function memImport(file: File) {
    const m = await memOpen()
    if (!m) return
    try {
      const { readExport } = await import('../memory/kind.ts')
      const n = await m.import(readExport(await file.text(), file.name))
      log('note', `imported ${n} memories from ${file.name}.`)
      await memRefresh()
    } catch (e) {
      log('fail', e instanceof Error ? e.message : String(e))
    }
  }
  async function memConsolidate() {
    const m = mem.value
    if (!m) return
    const r = await m.consolidate()
    log('note', `consolidated memory: ${JSON.stringify(r)}.`.replace(/[{}"]/g, ''))
    await memRefresh()
  }
  async function recall(text: string): Promise<string[]> {
    const m = mem.value
    if (!m || !m.size) return []
    const r = await m.recall(text, { k: 3 })
    return r.hits.map((h) => h.item.text)
  }
  return { mem, memItems, memQuery, memKind, memFound, memOpen, memRefresh, memSearch, memAdd, memForget, memImport, memConsolidate, recall }
}
