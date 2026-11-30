<script setup lang="ts">
// One view on its page: running alone from its demo file, that file as
// the snippet, the install line (main view only), the Vue form, the props
// table and the events.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { HbApiTable, HbCodeBlock, HbDemo } from '@virgilvox/hackbuild-ui'
import { STUB } from '../examples/registry'
import { logEvent } from '../shell/shell'
import { STYLES, VIEWS, demoFile, hasDemo, installFor, loadDemo, loadDemoSource, vueLine, type Demo, type PartPage } from './registry'

const props = defineProps<{ page: PartPage; view: string; first: boolean }>()

const facts = computed(() => VIEWS[props.view])
const host = ref<HTMLElement | null>(null)
const code = ref('')
const failed = ref('')
const vue = computed(() => vueLine(props.view))
// the view's own doc sentence, its `names` set as code
const doc = computed(() => (facts.value?.doc ?? '').split(/`([^`]+)`/).map((text, i) => ({ text, code: i % 2 === 1 })))
// long lines wrap on a phone instead of running off the side
const narrow = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 560px)').matches
let demo: Demo | null = null
let gone = false

/** What the smokes read: each view on the page, and whether it started. */
type Seen = Record<string, 'ok' | string>
const seen = () => ((window as unknown as { hbDocs?: Seen }).hbDocs ??= {})

onMounted(async () => {
  if (!hasDemo(props.page, props.view)) return
  try {
    const [mount, src] = await Promise.all([loadDemo(props.page, props.view), loadDemoSource(props.page, props.view)])
    code.value = src
    // the gate and the smokes, and only they, open ?stub
    const hooks = STUB ? (await import('./stubs')).docsHooks() : {}
    if (gone || !host.value) return
    demo = await mount(host.value, hooks)
    if (gone) demo.dispose()
    seen()[props.view] = 'ok'
  } catch (err) {
    failed.value = `this demo did not start. ${err instanceof Error ? err.message : String(err)}`
    seen()[props.view] = failed.value
    logEvent('fail', `${props.page.id}/${props.view}: ${failed.value}`)
  }
})
onBeforeUnmount(() => {
  gone = true
  demo?.dispose()
  delete seen()[props.view]
})
</script>

<template>
  <section class="sx-doc-view" :data-view="view">
    <h2 class="sx-doc-h2">{{ first ? 'running alone' : view }}</h2>
    <p v-if="facts?.doc" class="sx-doc-line sx-doc-viewdoc"><code v-if="first">{{ view }}</code>{{ first ? ' ' : '' }}<template v-for="(d, i) in doc" :key="i"><code v-if="d.code">{{ d.text }}</code><template v-else>{{ d.text }}</template></template></p>
    <HbDemo>
      <div class="sx-doc-frame" :class="{ 'is-sized': !!page.frame?.[view] }" :style="page.frame?.[view] ? { height: `${page.frame[view]}px` } : undefined">
        <div ref="host" class="sx-doc-host" />
      </div>
      <p v-if="failed" class="hb-callout is-err">{{ failed }}</p>
    </HbDemo>
    <HbCodeBlock v-if="code" :code="code" lang="ts" :label="demoFile(page, view)" :wrap="narrow" />
    <HbCodeBlock v-if="code" :code="installFor(code)" lang="sh" label="install" :wrap="narrow" :wrap-toggle="false" />
    <HbCodeBlock v-if="first" :code="STYLES" lang="ts" label="once, in your entry: the views style nothing themselves" :wrap="narrow" :wrap-toggle="false" />
    <HbApiTable v-if="facts?.options" :title="`${facts.mount} options (${facts.options.name}), as the file above passes them`" :rows="facts.options.rows" />
    <HbCodeBlock v-if="vue" :code="vue" lang="vue" :label="`${view} in vue`" :wrap="narrow" :wrap-toggle="false" />
    <HbApiTable v-if="facts" :title="`${view} vue props`" :rows="facts.props" />
    <p v-if="facts?.events.length" class="sx-doc-events">
      <span class="hb-label">events</span>
      <code v-for="e in facts.events" :key="e">{{ e }}</code>
    </p>
  </section>
</template>
