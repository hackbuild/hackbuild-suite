// The library pages (docs plan): the headless libraries the old benches
// showed, each running alone. A page's demo is its recipe when one exists,
// else a demo file under ./libs/<id>.ts; the snippet is that file.
import catalogue from './views.json'
import { EXAMPLES, findExample, loadExample, loadSource, type Hooks } from '../examples/registry'
import type { Capability, Demo } from './registry'

export interface LibPage {
  id: string
  title: string
  cap: Capability
  pkg: string
  line: string
  /** the recipe that is this library's demo, as job/id */
  recipe?: string
}

export const LIB_PAGES: LibPage[] = [
  { id: 'avatar', title: 'avatar', cap: 'move', pkg: '@hackbuild/avatar', line: 'load a vrm, glb or fbx, map its bones and check what it found.' },
  { id: 'retarget', title: 'retarget', cap: 'move', pkg: '@hackbuild/retarget', line: 'put a bvh or vmd clip on any rig.', recipe: 'move/retarget' },
  { id: 'ik', title: 'ik', cap: 'move', pkg: '@hackbuild/ik', line: 'chains that reach: fabrik, ccd and two bone, with joint limits.' },
  { id: 'gait', title: 'gait', cap: 'move', pkg: '@hackbuild/gait', line: 'a walking body steered round obstacles, and a quadruped gait.' },
  { id: 'lipsync', title: 'lipsync', cap: 'move', pkg: '@hackbuild/lipsync', line: 'a mouth driven by speech timings or the audio level.' },
  { id: 'motion-match', title: 'motion match', cap: 'move', pkg: '@hackbuild/motion-match', line: 'steer a body through a clip set, frame by frame.' },
  { id: 'motion-net', title: 'motion net', cap: 'move', pkg: '@hackbuild/motion-net', line: 'the neural quadruped gait, on weights you load.' },
  { id: 'humanoid', title: 'humanoid', cap: 'move', pkg: '@hackbuild/humanoid', line: 'a robot in mujoco physics, balanced by a policy you load.' },
  { id: 'senses', title: 'senses', cap: 'think', pkg: '@hackbuild/senses', line: 'smell, sight and hearing for an agent.' },
  { id: 'drives', title: 'drives', cap: 'think', pkg: '@hackbuild/drives', line: 'needs that rise, and a chooser that acts on them.', recipe: 'think/drives' },
  { id: 'cameras', title: 'cameras', cap: 'think', pkg: '@hackbuild/cameras', line: 'camera rigs that follow, frame groups and look ahead.', recipe: 'think/cameras' },
  { id: 'mover', title: 'mover', cap: 'think', pkg: '@hackbuild/mover', line: 'bodies that steer round each other and the walls.' },
  { id: 'scenario', title: 'scenario', cap: 'think', pkg: '@hackbuild/scenario', line: 'seeded runs of a sim, judged by checks, as a report.' },
]

export interface LibFacts {
  source: string
  tables: { name: string; rows: { name: string; type: string; required: boolean; default?: string; doc?: string }[] }[]
}
export const LIBS = (catalogue as unknown as { libs: Record<string, LibFacts> }).libs

type Lazy<T> = Record<string, () => Promise<T>>
const modules: Lazy<{ default: (host: HTMLElement, hooks?: Hooks & { offline?: boolean }) => Demo | Promise<Demo> }> = __GROUP__ ? {} : import.meta.glob<{ default: (host: HTMLElement, hooks?: Hooks & { offline?: boolean }) => Demo | Promise<Demo> }>('./libs/*.ts')
const sources: Lazy<string> = __GROUP__ ? {} : import.meta.glob<string>('./libs/*.ts', { query: '?raw', import: 'default' })
const key = (p: LibPage) => `./libs/${p.id}.ts`
const recipeOf = (p: LibPage) => (p.recipe ? findExample(...(p.recipe.split('/') as [string, string])) : undefined)

/** Pages whose demo exists: a built recipe or a demo file. */
export const LIVE_LIBS = __GROUP__ ? [] : LIB_PAGES.filter((p) => (p.recipe ? !!recipeOf(p) : key(p) in modules))
export const libPath = (p: LibPage) => `/lib/${p.id}`
export const findLib = (id: string) => LIVE_LIBS.find((p) => p.id === id)
export const libFile = (p: LibPage) => (p.recipe ? `examples/${p.recipe}/example.ts` : `src/docs/libs/${p.id}.ts`)

export async function loadLibDemo(p: LibPage) {
  const r = recipeOf(p)
  if (r) return { mount: await loadExample(r), source: await loadSource(r), recipe: r }
  const [m, source] = await Promise.all([modules[key(p)]!(), sources[key(p)]!()])
  return { mount: m.default, source, recipe: undefined }
}
export const recipeCount = EXAMPLES.length
