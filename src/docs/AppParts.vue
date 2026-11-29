<script setup lang="ts">
// What an app is made from (docs plan): the original it rebuilds, each part
// linked to its page and each library to its page or readme, read from the
// app's own source. One line at the top of the app's first panel.
import { onMounted, ref } from 'vue'
import { ORIGINALS, appParts } from './apps'
import { libraryHref, type MadeFrom } from './made-from'
import { LIVE_LIBS } from './libs'

const props = defineProps<{ app: string }>()
const made = ref<MadeFrom | null>(null)
onMounted(async () => { made.value = await appParts(props.app) })
const short = (pkg: string) => pkg.replace('@hackbuild/', '')
</script>

<template>
  <p class="sx-app-line" data-app-parts>
    rebuilds <b>{{ ORIGINALS[app] ?? 'an original' }}</b>
    <template v-if="made && made.parts.length"> from <template v-for="(m, i) in made.parts" :key="m.view"><RouterLink :to="m.path">{{ m.page.title }}</RouterLink>{{ i < made.parts.length - 1 ? ', ' : '' }}</template></template>
    <template v-if="made && made.libraries.length">{{ made.parts.length ? '; on ' : ' on ' }}<template v-for="(l, i) in made.libraries" :key="l"><RouterLink v-if="libraryHref(l, LIVE_LIBS).internal" :to="libraryHref(l, LIVE_LIBS).href">{{ short(l) }}</RouterLink><a v-else :href="libraryHref(l, LIVE_LIBS).href" target="_blank" rel="noopener">{{ short(l) }}</a>{{ i < made.libraries.length - 1 ? ', ' : '' }}</template></template>.
  </p>
</template>
