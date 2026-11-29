<script setup lang="ts">
// A live thumbnail of a part page: its main view's demo file, mounted at
// twice the size and drawn at half, inert so nothing in it takes a press
// or a tab stop. It mounts when it scrolls into view, with offline set, so
// it fetches no model and no body, and stops again when it leaves the view.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { loadDemo, type Demo, type PartPage } from './registry'

const props = defineProps<{ page: PartPage }>()
const box = ref<HTMLElement | null>(null)
const host = ref<HTMLElement | null>(null)
const failed = ref(false)
let demo: Demo | null = null
let gone = false
let run = 0
let io: IntersectionObserver | null = null

async function start() {
  const mine = ++run
  try {
    const mount = await loadDemo(props.page, props.page.views[0]!)
    if (gone || mine !== run || !host.value) return
    const d = await mount(host.value, { offline: true } as never)
    if (gone || mine !== run) return void d.dispose()
    demo = d
  } catch {
    failed.value = true
  }
}
function stop() {
  run++
  demo?.dispose()
  demo = null
  host.value?.replaceChildren()
}
onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') return void start()
  // live while on screen (with a margin), stopped when it leaves
  io = new IntersectionObserver((es) => {
    const on = es.some((e) => e.isIntersecting)
    if (on && !demo) void start()
    else if (!on && demo) stop()
  }, { rootMargin: '200px' })
  if (box.value) io.observe(box.value)
})
onBeforeUnmount(() => {
  gone = true
  io?.disconnect()
  stop()
})
</script>

<template>
  <div ref="box" class="sx-thumb" aria-hidden="true">
    <div ref="host" class="sx-thumb-live" inert />
    <span v-if="failed" class="sx-thumb-none">{{ page.title }}</span>
  </div>
</template>
