<script setup lang="ts">
// A live thumbnail of a part page: its main view's demo file, mounted at
// twice the size and drawn at half, inert so nothing in it takes a press
// or a tab stop. It mounts once it scrolls into view, with offline set, so
// it fetches no model and no body; it stops when the card leaves the page.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { loadDemo, type Demo, type PartPage } from './registry'

const props = defineProps<{ page: PartPage }>()
const box = ref<HTMLElement | null>(null)
const host = ref<HTMLElement | null>(null)
const failed = ref(false)
let demo: Demo | null = null
let gone = false
let io: IntersectionObserver | null = null

async function start() {
  try {
    const mount = await loadDemo(props.page, props.page.views[0]!)
    if (gone || !host.value) return
    demo = await mount(host.value, { offline: true } as never)
    if (gone) demo.dispose()
  } catch {
    failed.value = true
  }
}
onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') return void start()
  io = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) {
      io?.disconnect()
      void start()
    }
  }, { rootMargin: '200px' })
  if (box.value) io.observe(box.value)
})
onBeforeUnmount(() => {
  gone = true
  io?.disconnect()
  demo?.dispose()
})
</script>

<template>
  <div ref="box" class="sx-thumb" aria-hidden="true">
    <div ref="host" class="sx-thumb-live" inert />
    <span v-if="failed" class="sx-thumb-none">{{ page.title }}</span>
  </div>
</template>
