// The docs nav: the parts by capability, then the recipes and the apps.
// One list for every docs page, so the nav reads the same everywhere.
import type { HbDocNavGroup } from '@virgilvox/hackbuild-ui'
import { CAPABILITIES, LIVE_PAGES, VIEWS, partPath } from './registry'
import { LIVE_LIBS, libPath } from './libs'
import { EXAMPLES, examplePath } from '../examples/registry'
import { EXPLORERS, explorerPath } from '../shell/explorers'

const short = (pkg: string) => pkg.replace('@hackbuild/', '')

export function docsNav(): HbDocNavGroup[] {
  const parts = CAPABILITIES.map((c) => ({
    title: c.title,
    items: [
      ...LIVE_PAGES.filter((p) => p.cap === c.id).map((p) => ({ label: p.title, href: `#${partPath(p)}`, note: short(VIEWS[p.views[0]!]?.pkg ?? '') })),
      ...LIVE_LIBS.filter((p) => p.cap === c.id).map((p) => ({ label: p.title, href: `#${libPath(p)}`, note: 'library' })),
    ],
  })).filter((g) => g.items.length)
  return [
    { title: 'home', items: [{ label: 'index', href: '#/' }] },
    ...parts,
    { title: 'recipes', items: EXAMPLES.map((e) => ({ label: e.id.replace(/-/g, ' '), href: `#${examplePath(e)}`, note: e.job })) },
    { title: 'apps', items: EXPLORERS.filter((e) => explorerPath(e)).map((e) => ({ label: e.title, href: `#${explorerPath(e)}` })) },
  ]
}
