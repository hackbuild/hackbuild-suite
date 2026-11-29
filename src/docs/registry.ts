// The docs pages (research/DOCS-PLAN.md): a page per view, grouped by
// capability. A page lists its main view first, then the views that only
// work beside it. Each view has a demo file under ./parts/<page>/<view>.ts
// that mounts it alone; the page shows that file as its snippet, so the
// code on screen is the code that runs. A page shows in the nav once its
// demo files exist.
import catalogue from './views.json'

export type Capability = 'start' | 'talk' | 'listen' | 'see' | 'make' | 'move' | 'think'
export const CAPABILITIES: { id: Capability; title: string; line: string }[] = [
  { id: 'start', title: 'start', line: 'the model picker every page uses' },
  { id: 'talk', title: 'talk', line: 'chat with a model in the tab' },
  { id: 'listen', title: 'listen', line: 'speech in and out' },
  { id: 'see', title: 'see', line: 'cameras, pictures and what is in them' },
  { id: 'make', title: 'make', line: 'images and printable things' },
  { id: 'move', title: 'move', line: 'bodies, clips and stages' },
  { id: 'think', title: 'think', line: 'memory, drives and plans' },
]

type Row = { name: string; type: string; required: boolean; default?: string; doc?: string }
export interface ViewFacts {
  pkg: string
  doc: string
  mount: string
  source: string
  props: Row[]
  events: string[]
  /** the options object the mount function takes, when it has a named one */
  options?: { name: string; rows: Row[] }
}
export const VIEWS = (catalogue as { views: Record<string, ViewFacts> }).views

export interface PartPage {
  id: string
  title: string
  cap: Capability
  /** One plain line: what you get. */
  line: string
  /** The main view, then the views that only work beside it. */
  views: string[]
  /** A frame height in px for views that fill their container (a drop zone, a stage). */
  frame?: Record<string, number>
}

export const PAGES: PartPage[] = [
  { id: 'model-select', title: 'model select', cap: 'start', line: 'pick a model for a job, see its size and licence, load it in the tab.', views: ['ModelSelect', 'ModelJobs'] },
  { id: 'chat-pane', title: 'chat pane', cap: 'talk', line: 'the turns of a chat and the box you type in, with thinking folded.', views: ['ChatPane', 'Composer', 'ContextMeter'] },
  { id: 'chat-list', title: 'chat list', cap: 'talk', line: 'every chat in a rail, and a menu to export, import and clear them.', views: ['ChatList', 'SessionMenu'] },
  { id: 'persona-rack', title: 'persona rack', cap: 'talk', line: 'who the model plays: a name, a prompt and a few presets.', views: ['PersonaRack'] },
  { id: 'transcribe-drop', title: 'transcribe drop', cap: 'listen', line: 'drop recordings, get text you can edit and export.', views: ['TranscribeDrop', 'TranscribeQueue', 'TranscriptView', 'ExportMenu'], frame: { TranscribeDrop: 420 } },
  { id: 'voice-row', title: 'voice row', cap: 'listen', line: 'pick a voice and hear a line read aloud.', views: ['VoiceRow'] },
  { id: 'voice-clone', title: 'voice clone', cap: 'listen', line: 'give a voice a few seconds of someone speaking.', views: ['VoiceClone'] },
  { id: 'frame-view', title: 'frame view', cap: 'see', line: 'a picture with boxes, landmarks and a caption drawn on it.', views: ['FrameView'], frame: { FrameView: 420 } },
  { id: 'camera-feed', title: 'camera feed', cap: 'see', line: 'open the camera and hand its frames on.', views: ['CameraFeed'] },
  { id: 'mask-studio', title: 'mask studio', cap: 'see', line: 'cut things out of a picture by pointing at them.', views: ['MaskStudio', 'MaskTools', 'MaskVerbs', 'MaskRack'], frame: { MaskStudio: 460, MaskTools: 460, MaskVerbs: 460, MaskRack: 600 } },
  { id: 'eye-inset', title: 'eye inset', cap: 'see', line: 'a small card of what an agent sees.', views: ['EyeInset'] },
  { id: 'character-stage', title: 'character stage', cap: 'move', line: 'a body on a lit stage with verbs under it.', views: ['CharacterStage'], frame: { CharacterStage: 540 } },
  { id: 'avatar-drop', title: 'avatar drop', cap: 'move', line: 'drop a vrm, glb or fbx and check its rig.', views: ['AvatarDrop'] },
  { id: 'clip-strip', title: 'clip strip', cap: 'move', line: 'stills of clips to pick from, and one play button.', views: ['ClipStrip'] },
  { id: 'memory-pane', title: 'memory pane', cap: 'think', line: 'what a character remembers, to read, edit and forget.', views: ['MemoryPane', 'SourcesDrop'] },
  { id: 'memory-inspector', title: 'memory inspector', cap: 'think', line: 'which memories a reply used, and why.', views: ['MemoryInspector'] },
  { id: 'drives-bars', title: 'drives bars', cap: 'think', line: 'needs rising, and the choice they make.', views: ['DrivesBars'] },
  { id: 'associations-table', title: 'associations table', cap: 'think', line: 'what an agent has learned goes with what.', views: ['AssociationsTable'] },
  { id: 'plan-log', title: 'plan log', cap: 'think', line: 'the last plan, its goals and every tool call.', views: ['PlanLog', 'StepLog'] },
  { id: 'map-inset', title: 'map inset', cap: 'think', line: 'a small map of where an agent is.', views: ['MapInset'] },
  { id: 'yard', title: 'yard', cap: 'think', line: 'the dog simulator as one view.', views: ['Yard'], frame: { Yard: 560 } },
]

/** What a demo file hands back. */
export interface Demo {
  dispose(): void
}
/** Stand ins the gate and the smokes pass in under ?stub; a visitor's page passes nothing. */
export type { Hooks } from '../examples/registry'
import type { Hooks } from '../examples/registry'

type Lazy<T> = Record<string, () => Promise<T>>
const modules: Lazy<{ default: (host: HTMLElement, hooks?: Hooks) => Demo | Promise<Demo> }> = __GROUP__ ? {} : import.meta.glob<{ default: (host: HTMLElement, hooks?: Hooks) => Demo | Promise<Demo> }>('./parts/*/*.ts')
const sources: Lazy<string> = __GROUP__ ? {} : import.meta.glob<string>('./parts/*/*.ts', { query: '?raw', import: 'default' })

const kebab = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
const key = (page: PartPage, view: string) => `./parts/${page.id}/${kebab(view)}.ts`

/** The demo file of a view, as the page shows it. */
export const demoFile = (page: PartPage, view: string) => `src/docs/parts/${page.id}/${kebab(view)}.ts`
export const hasDemo = (page: PartPage, view: string) => key(page, view) in modules
export const loadDemo = (page: PartPage, view: string) => modules[key(page, view)]!().then((m) => m.default)
export const loadDemoSource = (page: PartPage, view: string) => sources[key(page, view)]!()

/** Pages whose main view has a demo file. */
export const LIVE_PAGES = PAGES.filter((p) => hasDemo(p, p.views[0]!))
export const partPath = (p: PartPage) => `/parts/${p.id}`
export const findPage = (id: string) => LIVE_PAGES.find((p) => p.id === id)

/** What each package needs installed beside it: required peers, and optional ones a subpath entry uses. */
const PACKAGES = (catalogue as unknown as { packages: Record<string, { peers: string[]; optional: string[] }> }).packages

/**
 * The install line of a demo file: every package it imports, the peers those
 * need (a subpath entry other than /vue also brings its optional peers: the
 * yard needs its libraries and three, a stage needs three), and the kit.
 */
export function installFor(source: string): string {
  const out = new Set<string>()
  for (const m of source.matchAll(/from\s+["']((?:@[\w-]+\/)?[\w.-]+)(\/[\w./-]+)?["']/g)) {
    const pkg = m[1]!
    if (pkg.startsWith('.')) continue
    out.add(pkg)
    const facts = PACKAGES[pkg]
    for (const p of facts?.peers ?? []) out.add(p)
    if (m[2] && m[2] !== '/vue') for (const p of facts?.optional ?? []) out.add(p)
  }
  out.delete('vue')
  out.add('@virgilvox/hackbuild-ui')
  return `npm install ${[...out].join(' ')}`
}

/** The stylesheet every view draws with: the views style nothing themselves. */
export const STYLES = `import "@virgilvox/hackbuild-ui/tokens.css";\nimport "@virgilvox/hackbuild-ui/styles.css";`
export const npmUrl = (pkg: string) => `https://www.npmjs.com/package/${pkg}`

/** The Vue form of a view: the import and the tag with its required props. */
export function vueLine(view: string): string {
  const v = VIEWS[view]
  if (!v || view === 'Yard') return ''
  const req = v.props.filter((p) => p.required).map((p) => ` :${kebab(p.name)}="${p.name}"`).join('')
  return `import { ${view} } from '${v.pkg}/vue'\n\n<${view}${req} />`
}
