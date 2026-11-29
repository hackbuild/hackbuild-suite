<script setup lang="ts">
// A library page (docs plan): the library running alone (its recipe, or a
// demo file), that file as the snippet, the install line, its main options
// and its package. Recipes fill a sized frame; demo files take their height.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { HbApiTable, HbCodeBlock, HbDemo, HbDocNav, HbDocPage } from '@virgilvox/hackbuild-ui'
import { STUB, examplePath } from '../examples/registry'
import { logEvent } from '../shell/shell'
import { LIBS, findLib, libFile, loadLibDemo } from './libs'
import { STYLES, installFor, npmUrl, type Demo } from './registry'
import { docsNav } from './nav'

const route = useRoute()
const page = computed(() => findLib(String(route.params.id)))
const facts = computed(() => (page.value ? LIBS[page.value.pkg] : undefined))
const groups = docsNav()
const here = computed(() => `#${route.path}`)
const host = ref<HTMLElement | null>(null)
const code = ref('')
const failed = ref('')
const recipe = ref<{ job: string; id: string; title: string } | null>(null)
const narrow = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 560px)').matches
// every package the file imports, and their peers
const install = computed(() => (code.value ? installFor(code.value) : page.value ? `npm install ${page.value.pkg}` : ''))
const usesViews = computed(() => /@hackbuild\/(ai|motion|agents)-views|@virgilvox\/hackbuild-ui/.test(code.value))
let demo: Demo | null = null
let run = 0

/** What the smokes read: the library on the page, and whether it started. */
const seen = () => ((window as unknown as { hbDocs?: Record<string, string> }).hbDocs ??= {})

watch([page, host], async ([p, h]) => {
  const mine = ++run
  demo?.dispose()
  demo = null
  code.value = ''
  failed.value = ''
  recipe.value = null
  if (!p || !h) return
  try {
    const d = await loadLibDemo(p)
    if (mine !== run) return
    code.value = d.source
    recipe.value = d.recipe ?? null
    // the gate and the smokes, and only they, open ?stub
    const hooks = STUB ? (d.recipe ? (await import('../examples/stubs')).stubHooks(d.recipe) : (await import('./stubs')).docsHooks()) : {}
    if (mine !== run) return
    demo = await d.mount(h, hooks as never)
    if (mine !== run) demo.dispose()
    seen()[p.id] = 'ok'
  } catch (err) {
    failed.value = `this demo did not start. ${err instanceof Error ? err.message : String(err)}`
    seen()[p.id] = failed.value
    logEvent('fail', `lib ${p.id}: ${failed.value}`)
  }
}, { immediate: true })
onBeforeUnmount(() => { run++; demo?.dispose(); if (page.value) delete seen()[page.value.id] })
</script>

<template>
  <main class="sx-doc">
    <HbDocPage>
      <template #nav><HbDocNav :groups="groups" :current="here" label="docs" /></template>
      <template v-if="page && facts">
        <div class="sx-doc-head">
          <h1 class="hb-display">{{ page.title }}</h1>
          <p class="sx-doc-line">{{ page.line }}</p>
          <p class="sx-doc-links">
            <code>{{ page.pkg }}</code>
            <a class="hb-link" :href="facts.source" target="_blank" rel="noopener">source</a>
            <a class="hb-link" :href="npmUrl(page.pkg)" target="_blank" rel="noopener">readme</a>
          </p>
        </div>
        <section class="sx-doc-view" :data-lib="page.id">
          <h2 class="sx-doc-h2">running alone</h2>
          <p v-if="recipe" class="sx-doc-line">this is the recipe <RouterLink :to="examplePath(recipe)">{{ recipe.title }}</RouterLink>, its smallest live use.</p>
          <HbDemo>
            <div class="sx-doc-frame" :class="{ 'is-sized sx-lib-recipe': !!page.recipe }">
              <div ref="host" class="sx-doc-host" />
            </div>
            <p v-if="failed" class="hb-callout is-err">{{ failed }}</p>
          </HbDemo>
          <HbCodeBlock v-if="code" :code="code" lang="ts" :label="libFile(page)" :wrap="narrow" />
          <HbCodeBlock :code="install" lang="sh" label="install" :wrap="narrow" :wrap-toggle="false" />
          <HbCodeBlock v-if="usesViews" :code="STYLES" lang="ts" label="once, in your entry: the views style nothing themselves" :wrap="narrow" :wrap-toggle="false" />
          <HbApiTable v-for="t in facts.tables" :key="t.name" :title="`${t.name}, from ${page.pkg}`" :rows="t.rows" />
        </section>
      </template>
      <template v-else>
        <h1 class="hb-display">no page here</h1>
        <p class="hb-note">pick a library from the list. <a class="hb-link" href="#/">back to the index</a></p>
      </template>
    </HbDocPage>
  </main>
</template>
