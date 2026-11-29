<script setup lang="ts">
// What an app is made from (docs plan): the original it rebuilds, each part
// linked to its page and each library to its readme, read from the app's
// own source. It sits in the app's detail fold.
import { onMounted, ref } from 'vue'
import { ORIGINALS, appParts } from './apps'
import { npmUrl } from './registry'
import type { MadeFrom } from './made-from'

const props = defineProps<{ app: string }>()
const made = ref<MadeFrom | null>(null)
onMounted(async () => { made.value = await appParts(props.app) })
</script>

<template>
  <div class="sx-app-parts" data-app-parts>
    <p class="hb-note">rebuilds {{ ORIGINALS[app] ?? 'an original' }} from these parts.</p>
    <p v-if="made" class="sx-app-links">
      <span class="hb-label">parts</span>
      <RouterLink v-for="m in made.parts" :key="m.view" :to="m.path">{{ m.page.title }}</RouterLink>
    </p>
    <p v-if="made" class="sx-app-links">
      <span class="hb-label">libraries</span>
      <a v-for="l in made.libraries" :key="l" :href="npmUrl(l)" target="_blank" rel="noopener">{{ l.replace('@hackbuild/', '') }}</a>
    </p>
  </div>
</template>
