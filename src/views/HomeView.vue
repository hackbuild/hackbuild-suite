<script setup lang="ts">
// Home (docs plan): an index by capability. What this is and who it is for,
// the install line and the layers; then a card per part under talk, listen,
// see, make, move and think. A card's thumbnail is the part's own demo file
// mounted small and inert once it scrolls into view, offline: it fetches no
// model and no body. Recipes and apps close the page.
import { useRoute } from 'vue-router'
import { HbCodeBlock, HbDocNav, HbDocPage } from '@virgilvox/hackbuild-ui'
import { CAPABILITIES, LIVE_PAGES, VIEWS, partPath, npmUrl } from '../docs/registry'
import { docsNav } from '../docs/nav'
import { EXAMPLES, examplePath } from '../examples/registry'
import { EXPLORERS, explorerPath } from '../shell/explorers'
import PartThumb from '../docs/PartThumb.vue'
import { LIVE_LIBS, libPath } from '../docs/libs'
import { TOOLS } from '../tools/registry'
import { toolPath } from '../tools/define'

const route = useRoute()
// a group single file carries its benches and none of the docs
const GROUP = __GROUP__
const groups = docsNav()

// make has no view of its own yet: its libraries, each shown by a recipe
const MAKE = [
  { name: 'imagegen', line: 'a prompt becomes a picture, in the tab.', pkg: '@hackbuild/imagegen', recipe: EXAMPLES.find((e) => e.id === 'image') },
  { name: 'depth mesh', line: 'a photo becomes a relief you can print.', pkg: '@hackbuild/depth-mesh', recipe: EXAMPLES.find((e) => e.id === 'relief') },
]
const LAYERS = [
  { name: 'look', line: 'hackbuild-ui: classes and parts', href: 'https://hackbuild.github.io/hackbuild-ui/' },
  { name: 'libraries', line: 'headless: chat, speech, vision, motion, drives', href: 'https://github.com/hackbuild' },
  { name: 'views', line: 'ai-views, motion-views, agents-views', href: '#parts' },
  { name: 'apps', line: 'your apps rebuilt from the parts', href: '#apps' },
]
const apps = EXPLORERS.filter((e) => explorerPath(e))
const install = 'npm install @virgilvox/hackbuild-ui @hackbuild/ai-views'
// the install line wraps on a phone instead of running off the side
const narrow = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 560px)').matches
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
</script>

<template>
  <main v-if="GROUP" class="sx-doc">
    <h1 class="hb-display">benches</h1>
    <ul class="sx-recipes"><li v-for="t in TOOLS" :key="t.id"><RouterLink :to="toolPath(t, TOOLS)">{{ t.title }}</RouterLink><span>{{ t.job }}</span></li></ul>
  </main>
  <main v-else class="sx-doc sx-index">
    <HbDocPage>
      <template #nav><HbDocNav :groups="groups" :current="`#${route.path}`" label="docs" /></template>
      <div class="sx-doc-head">
        <h1 class="hb-display">hackbuild parts</h1>
        <p class="sx-doc-line">single file apps broken into parts you can use alone. every part runs on this page, in your browser tab.</p>
        <p class="sx-index-who">for developers building ai and 3d apps that run in a browser: chat, speech, vision, bodies and agents, with no server.</p>
      </div>
      <HbCodeBlock :code="install" lang="sh" label="install" :wrap="narrow" :wrap-toggle="false" />
      <ol class="sx-layers" aria-label="the layers">
        <li v-for="l in LAYERS" :key="l.name">
          <a v-if="l.href.startsWith('#')" class="sx-layer" :href="l.href" @click.prevent="go(l.href.slice(1))"><b>{{ l.name }}</b><span>{{ l.line }}</span></a>
          <a v-else class="sx-layer" :href="l.href" target="_blank" rel="noopener"><b>{{ l.name }}</b><span>{{ l.line }}</span></a>
        </li>
      </ol>

      <div id="parts" class="sx-caps">
        <section v-for="c in CAPABILITIES" :key="c.id" class="sx-cap" :aria-labelledby="`cap-${c.id}`">
          <h2 :id="`cap-${c.id}`" class="sx-doc-h2">{{ c.title }} <span class="sx-cap-line">{{ c.line }}</span></h2>
          <div class="sx-cards-doc">
            <article v-for="p in LIVE_PAGES.filter((x) => x.cap === c.id)" :key="p.id" class="sx-pcard">
              <RouterLink :to="partPath(p)" class="sx-pcard-thumb" :aria-label="`open ${p.title}`" tabindex="-1">
                <PartThumb :page="p" />
              </RouterLink>
              <RouterLink :to="partPath(p)" class="sx-pcard-name">{{ p.title }}</RouterLink>
              <p class="sx-pcard-line">{{ p.line }}</p>
              <p class="sx-pcard-links">
                <RouterLink class="hb-link" :to="partPath(p)">page</RouterLink>
                <a class="hb-link" :href="VIEWS[p.views[0]!]?.source" target="_blank" rel="noopener">code</a>
                <a class="hb-link" :href="npmUrl(VIEWS[p.views[0]!]?.pkg ?? '')" target="_blank" rel="noopener">readme</a>
                <span v-if="p.views.length > 1" class="sx-pcard-more">and {{ p.views.length - 1 }} more</span>
              </p>
            </article>
            <article v-for="l in LIVE_LIBS.filter((x) => x.cap === c.id)" :key="l.id" class="sx-pcard is-lib">
              <RouterLink :to="libPath(l)" class="sx-pcard-name">{{ l.title }}</RouterLink>
              <p class="sx-pcard-line">{{ l.line }}</p>
              <p class="sx-pcard-links">
                <RouterLink class="hb-link" :to="libPath(l)">page</RouterLink>
                <a class="hb-link" :href="npmUrl(l.pkg)" target="_blank" rel="noopener">readme</a>
              </p>
            </article>
            <template v-if="c.id === 'make'">
              <article v-for="m in MAKE" :key="m.name" class="sx-pcard is-lib">
                <RouterLink v-if="m.recipe" :to="examplePath(m.recipe)" class="sx-pcard-name">{{ m.name }}</RouterLink>
                <p class="sx-pcard-line">{{ m.line }}</p>
                <p class="sx-pcard-links">
                  <RouterLink v-if="m.recipe" class="hb-link" :to="examplePath(m.recipe)">recipe</RouterLink>
                  <a class="hb-link" :href="npmUrl(m.pkg)" target="_blank" rel="noopener">readme</a>
                </p>
              </article>
            </template>
          </div>
        </section>
      </div>

      <section class="sx-cap" aria-labelledby="h-recipes">
        <h2 id="h-recipes" class="sx-doc-h2">recipes <span class="sx-cap-line">two or three parts together, each one file</span></h2>
        <ul class="sx-recipes">
          <li v-for="e in EXAMPLES" :key="`${e.job}/${e.id}`"><RouterLink :to="examplePath(e)">{{ e.title }}</RouterLink><span>{{ e.job }}</span></li>
        </ul>
      </section>

      <section id="apps" class="sx-cap" aria-labelledby="h-apps">
        <h2 id="h-apps" class="sx-doc-h2">apps <span class="sx-cap-line">your apps rebuilt from these parts</span></h2>
        <ul class="sx-recipes">
          <li v-for="e in apps" :key="e.id"><RouterLink :to="explorerPath(e)!">{{ e.title }}</RouterLink><span>{{ e.line }}</span></li>
        </ul>
      </section>
    </HbDocPage>
  </main>
</template>
