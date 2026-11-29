<script setup lang="ts">
// A page per view (research/DOCS-PLAN.md): the main view running alone,
// its file as the snippet, the install line, the Vue form, its options
// and events; then each view that only works beside it, the same way.
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { HbDocNav, HbDocPage } from '@virgilvox/hackbuild-ui'
import { VIEWS, findPage, npmUrl } from './registry'
import { docsNav } from './nav'
import ViewSection from './ViewSection.vue'

const route = useRoute()
const page = computed(() => findPage(String(route.params.id)))
const main = computed(() => (page.value ? VIEWS[page.value.views[0]!] : undefined))
const groups = docsNav()
const here = computed(() => `#${route.path}`)
</script>

<template>
  <main class="sx-doc">
    <HbDocPage>
      <template #nav><HbDocNav :groups="groups" :current="here" label="docs" /></template>
      <template v-if="page && main">
        <div class="sx-doc-head">
          <h1 class="hb-display">{{ page.title }}</h1>
          <p class="sx-doc-line">{{ page.line }}</p>
          <p class="sx-doc-links">
            <code>{{ main.pkg }}</code>
            <a class="hb-link" :href="main.source" target="_blank" rel="noopener">source</a>
            <a class="hb-link" :href="npmUrl(main.pkg)" target="_blank" rel="noopener">readme</a>
          </p>
        </div>
        <ViewSection v-for="(v, i) in page.views" :key="`${page.id}/${v}`" :page="page" :view="v" :first="i === 0" />
      </template>
      <template v-else>
        <h1 class="hb-display">no page here</h1>
        <p class="hb-note">pick a part from the list. <a class="hb-link" href="#/">back to the index</a></p>
      </template>
    </HbDocPage>
  </main>
</template>
