<script setup lang="ts">
// room, laid out as arbor (the owner's embodied twin, 2026-12-02): a gate
// that wakes him on a reflex brain with no download, then the stage and a
// rack of six tabs (talk, mind, memory, body, brain, voice). A body in a
// workshop room sees through its own eyes (colour, depth, a detector), keeps
// a map from what it saw, remembers, and acts on orders with an agent: rules
// with no model, a chat model in this tab, or your own endpoint, deciding in
// forced json. Status, prompted or free run, and stop sit over the rack.
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { MeshDepthMaterial, WebGLRenderer } from 'three'
import { probe, type Env } from '@hackbuild/ai-env'
import type { AgentEvent, Agent, Perception } from '@hackbuild/agent'
import { maskKey, type ChatEngine } from '@hackbuild/chat'
import { openaiCompatible } from '@hackbuild/chat/remote'
import { endpointVlm } from '@hackbuild/vision'
import { canClone, jobLoader, jobRecords, speaker, useJobsPick, type AskFn, type DepthFn, type DetectFn, type Job, type JobsPick, type Loader, type PickPreset } from '@hackbuild/ai-views'
import { MemoryPane, ModelJobs, ModelSelect, SourcesDrop, VoiceClone } from '@hackbuild/ai-views/vue'
import type { MemoryPaneHandle } from '@hackbuild/ai-views/elements'
import { DrivesBars, EyeInset, MapInset, PlanLog, StepLog } from '@hackbuild/agents-views/vue'
import { drivesBarsState, planBook, type DrivesBarsState, type EyeWho, type MapState, type PlanLogState } from '@hackbuild/agents-views'
import { load as loadDrives } from '@hackbuild/drives'
import { hashedEmbedder, loadCore, open, type Embedder, type Memory } from '@hackbuild/memory'
import type { Engine } from '@hackbuild/speak'
import { MEMORY_WASM_BASE64 } from '@hackbuild/memory/inline'
import { characterStage, type CharacterStageHandle, type Speech, type Verb } from '@hackbuild/motion-views/vanilla'
import { AvatarDrop } from '@hackbuild/motion-views/vue'
import { HbFold, HbMicButton, HbPill, HbRack, HbSeg, HbSelect, HbSlider, HbToggleRow } from '@virgilvox/hackbuild-ui'
import AppParts from '../../docs/AppParts.vue'
import { chipPick } from '../../shell/chip'
import { cloneOwnVoice, HUMAN_CLIPS, HUMAN_GLB } from '../../shell/dog'
import { World, HALF } from './world'
import { ACT_ORDER, MODES, MUTTER_EVERY, ORDERS, REFLECT_GAP, REFLECT_PLANS, SOUL, freeRun, goalLine, makeGoals, mind, mutter, reflect, type Act, type Mode, type MindOptions } from './mind'

const STUB = new URLSearchParams(location.search).has('stub')
const hooks: { env?: Env; loaderFor?: (job: Job) => Loader } = {}
// arbor's six tabs: what he does, what he thinks, what he keeps, his body, his brain and his voice
const TABS = ['talk', 'mind', 'memory', 'body', 'brain', 'voice'].map((id) => ({ id, label: id }))
const JOBS: Job[] = ['chat', 'vision', 'detect', 'depth', 'voice', 'embed']

// presets as mortise had them, by catalogue id; an id the catalogue lacks is left out
const PRESETS: PickPreset[] = [
  { id: 'feather', label: 'feather', picks: { chat: 'smollm2-360m-instruct', vision: 'smolvlm-256m-instruct', voice: 'web-speech', embed: 'potion-base-8m' } },
  { id: 'standard', label: 'standard', picks: { chat: 'qwen3-0.6b', vision: 'smolvlm-256m-instruct', detect: 'yolov10n', depth: 'depth-anything-v2-small', voice: 'bellows-voice', embed: 'potion-base-8m' } },
  { id: 'heavy', label: 'heavy', picks: { chat: 'qwen3-1.7b-mlc', vision: 'smolvlm-500m-instruct', detect: 'yolov10m', depth: 'depth-anything-v2-small', voice: 'pocket-tts', embed: 'minilm-l6' } },
].map((p) => ({ ...p, picks: Object.fromEntries(Object.entries(p.picks).filter(([job, id]) => jobRecords(job as Job).some((r) => r.id === id))) }))

// --- state
const stageEl = ref<HTMLElement | null>(null)
const stage = shallowRef<CharacterStageHandle | null>(null)
const jobs = shallowRef<JobsPick | null>(null)
const tick = ref(0)
const awake = ref(false)
const waking = ref(false)
const preset = ref('feather')
// the chip and the pickers follow the preset as soon as it is chosen, not only at wake
watch(preset, (p) => jobs.value?.applyPreset(p))
type Kind = 'eye' | 'body' | 'note' | 'heard' | 'said' | 'act'
interface Line { n: number; kind: Kind; text: string; warn: boolean }
const log = ref<Line[]>([])
let lineN = 0
const book = planBook()
const plan = shallowRef<PlanLogState>(book.state())
const mutters = ref(true)
const speakingNow = ref(false)
const order = ref('')
const busy = ref(false)
const free = ref(false)
const follow = ref(false)
const mapOn = ref(false)
const grippers = ref(true)
const drivesState = shallowRef<DrivesBarsState | null>(null)
const lastPrompt = ref('')
const lastReply = ref('')
const cost = ref('')
const inView = ref<string[]>([])
const earlier = ref<string[]>([])
const hands = ref('empty')
const eyeWho = ref('colour')
const eyeOn = ref(true)
const muted = ref(false)
const settings = reactive({ mode: 'reflex' as Mode, budget: 4096, steps: 6, cache: true, soul: '', depthFrom: 'scene', feed: 'clear', captions: false, every: 20, prompt: 'describe what is in front of you in one sentence.' })
const say = (kind: Kind, line: string, level: 'info' | 'warn' = 'info') => (log.value = [...log.value.slice(-200), { n: ++lineN, kind, text: line, warn: level === 'warn' }])
const logEl = ref<HTMLElement | null>(null)
watch(log, () => requestAnimationFrame(() => logEl.value?.scrollTo({ top: logEl.value.scrollHeight })))
const canCloneNow = computed(() => (void tick.value, canClone(jobs.value?.picks.get('voice')?.snapshot().loaded)))
// his own voice, cloned as soon as a voice that clones has loaded
watch(canCloneNow, (ok) => { if (ok && !STUB && !voice.cloned) void cloneOwnVoice(voice) })
const loaded = <T,>(job: Job) => jobs.value?.picks.get(job)?.snapshot().loaded as T | undefined

// --- the world and the body
const world = new World({
  log: (k, l) => say(k, l),
  say: async (text) => (say('said', text), await speak(text)),
  gesture: (g) => stage.value?.gesture(g),
})
const voice = speaker(() => loaded<Engine>('voice') ?? null, {
  onError: (err) => say('note', `he could not say that: ${err instanceof Error ? err.message : String(err)}`, 'warn'),
  play: async (line) => {
    const s = stage.value
    if (!s) return
    speakingNow.value = true
    try { await s.say(line as Speech) } finally { speakingNow.value = false }
  },
  halt: () => stage.value?.stop(),
})
const bodyName = ref('mannequin')
const TOOLS = world.tools().map((t) => ({ name: t.name, description: t.description ?? '' }))
const bodyLoaded = ref(false)
let head = 1.6

// --- memory
let mem: Memory | null = null
const memRef = shallowRef<Memory | null>(null)
const count = ref(0)
const memNote = ref('')
const memLine = ref('')
const KINDS: Record<string, string> = { episode: 'episodes', gist: 'gists', fact: 'facts', rule: 'rules', lesson: 'lessons', doc: 'imported', lore: 'background' }
const ACTS = [{ id: 'consolidate', label: 'consolidate' }]
const core = loadCore({ base64: MEMORY_WASM_BASE64 })
const openMem = (embed: Embedder) => core.then((c) => open('room', { core: c, embed })).then((m) => ((mem = m), (memRef.value = m), (count.value = m.all().length)))
const memReady = openMem(hashedEmbedder())
const pane = shallowRef<MemoryPaneHandle | null>(null)
const onPane = (h: MemoryPaneHandle) => (pane.value = h)
const memChanged = () => (count.value = mem?.all().length ?? 0)
const memWrote = () => (memChanged(), pane.value?.refresh())
const memory = {
  recall: async (q: string) => (await memReady, mem ? (await mem.recall(q, { k: 4 })).hits.map((h) => h.item.text) : []),
  write: async (kind: 'episode' | 'lesson' | 'gist', text: string) => { await memReady; await mem?.add(text, { kind }); memWrote() },
}
async function memAdd() {
  await memReady
  const t = memNote.value.trim()
  if (!mem || !t) return
  await mem.add(t.replace(/^rule:\s*/i, ''), { kind: /^rule:/i.test(t) ? 'rule' : 'fact' })
  memNote.value = ''
  memWrote()
}
async function memAct(id: string) {
  if (id !== 'consolidate' || !mem) return
  const r = await mem.compact()
  memWrote()
  memLine.value = r ? `consolidated: ${JSON.stringify(r).slice(0, 80)}` : ''
}
async function forgetEpisodes() {
  await memReady
  if (!mem) return
  const gone = mem.all().filter((m) => m.kind === 'episode')
  await mem.remove(gone.map((m) => m.id))
  memWrote()
  memLine.value = `forgot ${gone.length} episodes.`
}
const readIn = async (files: File[], o: { onFile: (e: { name: string; chunks: number; note?: string }) => void }) => {
  await memReady
  if (!mem) return { files: 0, chunks: 0 }
  const { ingest } = await import('@hackbuild/memory/ingest')
  const r = await ingest(mem, files, { onFile: o.onFile })
  memWrote()
  return r
}

// --- eyes: an offscreen renderer draws what the body sees
let eyeGL: WebGLRenderer | null = null
const depthMat = new MeshDepthMaterial()
let depthCache: { at: number; img: ImageBitmap | null } = { at: 0, img: null }
let gone = false // after unmount a depth run that lands closes its bitmap
let detectCache: { at: number; boxes: { label: string; x: number; y: number; w: number; h: number }[] } = { at: 0, boxes: [] }
let caption = ''
const EYES: EyeWho[] = [{ id: 'colour', label: 'colour', title: 'what he sees' }, { id: 'depth', label: 'depth', title: 'how far things are' }, { id: 'detector', label: 'detector', title: 'what he recognizes' }]
const eyeRef = ref<{ frame(): void } | null>(null)
const mapRef = ref<{ frame(): void } | null>(null)

function render(w: number, h: number, depth: boolean) {
  const s = stage.value
  if (!s) return null
  eyeGL ??= new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
  eyeGL.setSize(w, h, false)
  world.eye.aspect = w / h
  world.eye.updateProjectionMatrix()
  world.mover.visible = false
  const scene = s.stage.scene
  const prev = scene.overrideMaterial
  if (depth) scene.overrideMaterial = depthMat
  eyeGL.render(scene, world.eye)
  scene.overrideMaterial = prev
  world.mover.visible = true
  return eyeGL.domElement
}
function drawEye(canvas: HTMLCanvasElement, who: EyeWho): string {
  const g = canvas.getContext('2d')
  if (!g) return ''
  const depthModel = settings.depthFrom === 'model' ? loaded<DepthFn>('depth') : undefined
  const src = render(canvas.width, canvas.height, who.id === 'depth' && !depthModel)
  if (!src) return ''
  g.drawImage(src, 0, 0, canvas.width, canvas.height)
  if (who.id === 'depth' && depthModel) {
    if (performance.now() - depthCache.at > 1500) {
      depthCache.at = performance.now()
      const frame = g.getImageData(0, 0, canvas.width, canvas.height)
      void depthModel(frame).then((d) => {
        const img = new ImageData(d.width, d.height)
        for (let i = 0; i < d.data.length; i++) img.data.set([d.data[i]! * 255, d.data[i]! * 255, d.data[i]! * 255, 255], i * 4)
        return createImageBitmap(img)
      }).then((b) => { if (gone) return b.close(); depthCache.img?.close(); depthCache.img = b }).catch(() => undefined)
    }
    // one bitmap per depth run, drawn in the same frame as the colour under it
    if (depthCache.img) g.drawImage(depthCache.img, 0, 0, canvas.width, canvas.height)
    return 'depth anything'
  }
  if (who.id === 'detector') {
    const model = loaded<DetectFn>('detect')
    if (model && performance.now() - detectCache.at > 1000) {
      detectCache.at = performance.now()
      void model(canvas).then((b) => (detectCache.boxes = b.map((x) => ({ label: x.label ?? 'thing', x: x.x, y: x.y, w: x.w, h: x.h })))).catch(() => undefined)
    }
    const boxes = model ? detectCache.boxes : world.boxes(canvas.width, canvas.height)
    g.strokeStyle = '#fe0386'
    g.fillStyle = '#fe0386'
    g.lineWidth = 2
    g.font = '11px "IBM Plex Mono", monospace'
    for (const b of boxes) (g.strokeRect(b.x, b.y, b.w, b.h), g.fillText(b.label, b.x + 2, Math.max(10, b.y - 2)))
    return model ? 'detector model' : 'scene labels'
  }
  return who.id === 'depth' ? 'depth from the scene' : 'colour'
}
const mapState = (): MapState => ({ cols: 30, rows: 30, cells: world.map, half: HALF, trail: world.trail, at: world.at })

// --- perception
let depthText = ''
let selfNote = ''
function perceive(): Perception<World> {
  const seen = world.seen()
  const scene = stage.value?.stage.scene
  if (scene) {
    if (settings.feed === 'clear') {
      const d = world.depth(3, 1, scene)
      depthText = `clear ahead: left ${d[0]!.toFixed(1)} m, centre ${d[1]!.toFixed(1)} m, right ${d[2]!.toFixed(1)} m`
    } else {
      const d = world.depth(8, 5, scene)
      depthText = Array.from({ length: 5 }, (_, r) => Array.from(d.slice(r * 8, r * 8 + 8)).map((v) => v.toFixed(1)).join(' ')).join('\n')
    }
  }
  const seenIds = new Set(seen.map((s) => s.id))
  const before = [...world.beliefs.entries()].filter(([id]) => !seenIds.has(id))
  hands.value = world.held ? `holding the ${world.held.name}` : 'empty'
  inView.value = seen.map((s) => `${s.name}, ${s.dist.toFixed(1)} m, ${s.bearing > 0 ? 'right' : s.bearing < 0 ? 'left' : 'ahead'} ${Math.abs(s.bearing)} deg`)
  earlier.value = before.map(([id, b]) => `${world.things.find((t) => t.id === id)?.name ?? id}${b.on ? ` on the ${b.on}` : ''}, ${Math.round((Date.now() - b.at) / 1000)} s ago`)
  return {
    sections: [
      { name: 'I SEE NOW', priority: 8, text: seen.map((s) => `${s.name} ${s.dist.toFixed(1)} m at ${s.bearing} deg`).join('\n') || 'nothing' },
      { name: 'DEPTH', priority: 7, text: depthText },
      { name: 'I SAW EARLIER', priority: 6, text: earlier.value.join('\n') },
      ...(caption ? [{ name: 'MY EYES SAY', priority: 5, text: caption }] : []),
      ...(selfNote ? [{ name: 'MY ATTENTION', priority: 4, text: selfNote }] : []),
    ],
    fixed: [`HANDS: ${world.held ? `holding the ${world.held.name}` : 'empty'}`],
    state: world,
  }
}

// --- the mind
let agent: Agent<World> | null = null
let running: Agent<World> | null = null
let saying = ''
const goalBook = makeGoals(world)
const options = (): MindOptions => ({
    world,
    goals: goalBook,
    brain: currentBrain,
    memory,
    mode: settings.mode,
    budgetTokens: Math.round(settings.budget / 4),
    steps: settings.steps,
    cache: settings.cache,
    soul: settings.soul.trim() ? `${SOUL}\n${settings.soul.trim()}` : SOUL,
    perceive,
    onEvent: onAgent,
    onSay: (text, final) => {
      saying += text
      if (final && saying.trim()) (say('said', saying.trim()), void speak(saying.trim()), (saying = ''))
    },
  })
const build = () => (agent = mind(options()))
function onAgent(e: AgentEvent) {
  if (e.type === 'step') say('act', `${e.result.step.tool}(${e.result.step.args.join(', ')}) : ${e.result.text}`, e.result.ok ? 'info' : 'warn')
  if (book.push(e)) {
    plan.value = book.state()
    if (e.type === 'plan') void maybeReflect()
  } else if (e.type === 'goal') say('note', `goal ${goalLine(e.goal)}`)
  else if (e.type === 'end' && agent) {
    const c = agent.cost
    cost.value = `${c.modelCalls} model calls, ${c.reflexHits} rule hits, ${c.cacheHits} reused plans, last prompt ${c.lastPromptTokens} tokens, last reply ${c.lastReplyMs} ms`
    lastPrompt.value = agent.system().slice(0, 1200)
    lastReply.value = e.result.said.join(' ') || `no words; the turn ended ${e.result.ended}.`
  }
}
async function run(text: string, why: 'heard' | 'free' = 'heard', once = false) {
  if (!text.trim() || !agent) return
  if (why === 'heard') say('heard', text)
  busy.value = true
  try {
    // step once: the same mind with one model call per order
    const a = once ? mind({ ...options(), steps: 1 }) : agent
    running = a
    const r = await a.handle(text.trim().toLowerCase(), 'heard')
    // an order the rules could not run but that set a goal (bring me the wrench) keeps going on goal
    // turns until it is done or stuck; look around runs its own step and stays a look
    if (r.goal && !r.results.length) {
      for (let i = 0; i < 10 && goalBook.active() && running === a; i++) {
        const g = await a.handle('', 'goal')
        if (!g.results.length) break
      }
      return
    }
    if (r.ended === 'no-brain' && !r.results.length) say('note', 'no rule fits that, and no brain is loaded. load one in the brain tab, or try an order below.', 'warn')
  } catch (err) {
    say('note', err instanceof Error ? err.message : String(err), 'warn')
  } finally {
    busy.value = false
    book.setGoals(goalBook.list().filter((g) => g.status === 'active' || Date.now() - g.updated < 60000).map(goalLine))
    plan.value = book.state()
  }
}
function send() {
  const t = order.value
  order.value = ''
  void run(t)
}
function stopAll() {
  agent?.cancel()
  running?.cancel()
  clearInterval(freeTimer)
  world.stop()
  voice.stop()
  free.value = false
  busy.value = false
}

// --- mutters and reflections: only with a brain, and never over an order
let mutterAt = 0
let plans = 0
let reflectAt = 0
let thinking = false
const recent = () => log.value.slice(-5).map((l) => `${l.kind}: ${l.text}`).join(' / ')
async function maybeMutter(t: number) {
  const b = currentBrain()
  if (!b || !mutters.value || busy.value || thinking || t - mutterAt < MUTTER_EVERY * 1000) return
  mutterAt = t
  thinking = true
  try {
    const line = await mutter(b, settings.soul, `holding ${world.held?.name ?? 'nothing'}. just now: ${log.value.at(-1)?.text ?? 'nothing'}.`)
    if (!line) return
    book.think('mutter', line)
    plan.value = book.state()
    // now and then he says it, under his breath (mortise: about one in six)
    if (!speakingNow.value && Math.random() < 0.16) void speak(line)
  } catch { /* a mutter that fails is dropped */ } finally { thinking = false }
}
async function maybeReflect() {
  const b = currentBrain()
  if (!b || ++plans % REFLECT_PLANS || performance.now() - reflectAt < REFLECT_GAP * 1000) return
  reflectAt = performance.now()
  try {
    const line = await reflect(b, `${goalBook.list().map(goalLine).join('; ') || 'no goal'}. recent: ${recent()}`)
    if (!line) return
    selfNote = line
    book.think('reflection', line)
    plan.value = book.state()
    await memory.write('gist', line)
  } catch { /* dropped */ }
}

// --- free run with drives
let drivesLoop: ReturnType<typeof freeRun> | null = null
let freeTimer = 0
watch(free, async (on) => {
  clearInterval(freeTimer)
  if (!on) return
  await loadDrives()
  if (!free.value) return
  drivesLoop ??= freeRun()
  freeTimer = window.setInterval(() => {
    const r = drivesLoop!.tick(1)
    drivesState.value = drivesBarsState(r.decision, drivesLoop!.drives, { now: r.now, seconds: r.seconds })
    if (!busy.value && !world.busy) {
      const act = r.decision.current as Act
      say('note', `${act}: ${r.decision.why}`)
      void run(ACT_ORDER[act], 'free').then(() => drivesLoop?.done(act))
    }
  }, 1000)
})

// --- captions on a timer
let captionAt = 0
// with the endpoint connected and the eye frame on, the endpoint's own model looks
function remoteEyes(): AskFn | null {
  if (brainTier.value !== 'remote' || !endpoint.eye) return null
  const vlm = endpointVlm({ base: endpoint.base.trim(), model: endpoint.model.trim(), ...(endpoint.key ? { apiKey: endpoint.key } : {}) })
  return (image, question) => vlm.ask(image, question)
}
async function glance() {
  const ask = remoteEyes() ?? loaded<AskFn>('vision')
  const src = render(320, 160, false)
  if (!ask || !src) return say('eye', 'no eyes model loaded. pick one in the brain tab.', 'warn')
  try {
    caption = await ask(src, settings.prompt)
    say('eye', caption)
  } catch (err) {
    say('eye', err instanceof Error ? err.message : String(err), 'warn')
  }
}

// --- the brain: tier 0 reflex (no model), tier 1 a model in this tab, tier 2 your own endpoint
const brainTier = ref<'reflex' | 'web' | 'remote'>('reflex')
const remote = shallowRef<ChatEngine | null>(null)
const endpoint = reactive({ base: 'http://localhost:11434/v1', model: '', key: '', eye: false })
const remoteNote = ref('')
const webNote = ref('')
const keyShown = computed(() => (endpoint.key ? maskKey(endpoint.key) : ''))
// the engine the in tab tier uses, kept when the pickers change their choice
const webBrain = shallowRef<ChatEngine | null>(null)
/** The brain of the chosen tier, for orders, mutters and reflections alike. */
const currentBrain = (): ChatEngine | null => (brainTier.value === 'remote' ? remote.value : brainTier.value === 'web' ? webBrain.value : null)
const webName = ref('')
const brainLine = computed(() => (brainTier.value === 'remote' ? `your endpoint, ${endpoint.model}` : brainTier.value === 'web' && webBrain.value ? `in this tab, ${webName.value}` : 'reflex (no model)'))
function useReflex() {
  brainTier.value = 'reflex'
  build()
  say('note', 'the reflex brain decides: rules, drives and memory lookups.')
}
const presetOptions = computed(() => {
  void tick.value
  const totals = new Map((jobs.value?.presets() ?? []).map((p) => [p.id, p.total]))
  return PRESETS.map((p) => ({ value: p.id, label: `${p.label}, ${totals.get(p.id) ?? ''}`.replace(/, $/, '') }))
})
async function useWeb() {
  if (!jobs.value || waking.value) return
  waking.value = true
  webNote.value = 'downloading.'
  try {
    jobs.value.applyPreset(preset.value)
    await jobs.value.loadAll().catch((err: unknown) => say('note', `not everything loaded: ${err instanceof Error ? err.message : String(err)}. he uses what did.`, 'warn'))
    const engine = loaded<ChatEngine>('chat') ?? null
    if (engine) (webBrain.value = engine, (webName.value = jobs.value.picks.get('chat')?.snapshot().chosen ?? 'a model'))
    if (brainTier.value !== 'remote') brainTier.value = webBrain.value ? 'web' : 'reflex'
    webNote.value = engine ? 'loaded. the model decides in json.' : 'no chat model loaded. he stays on the brain he had.'
    build()
  } finally {
    waking.value = false
  }
}
function onWebLoaded() {
  const engine = loaded<ChatEngine>('chat') ?? null
  if (!engine) return
  webBrain.value = engine
  webName.value = jobs.value?.picks.get('chat')?.snapshot().chosen ?? 'a model'
  // a download that lands after you connected an endpoint does not take him off it
  if (brainTier.value === 'remote') return
  brainTier.value = 'web'
  build()
  say('note', 'a model in this tab decides now, in json.')
}
async function useRemote() {
  if (!endpoint.base.trim() || !endpoint.model.trim()) return (remoteNote.value = 'name the endpoint and its model first.')
  remoteNote.value = 'connecting.'
  const engine = openaiCompatible({ base: endpoint.base.trim(), model: endpoint.model.trim(), ...(endpoint.key ? { apiKey: endpoint.key } : {}), llamaParams: true })
  try {
    await engine.complete([{ role: 'user', content: 'reply with the word ready.' }], { maxTokens: 8 })
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err)
    remoteNote.value = `the endpoint did not answer: ${endpoint.key ? why.split(endpoint.key).join('[key]') : why}`
    return
  }
  remote.value = engine
  brainTier.value = 'remote'
  remoteNote.value = `connected to ${endpoint.model}${keyShown.value ? `, key ${keyShown.value}` : ''}.`
  build()
  say('note', `your endpoint decides now: ${endpoint.model}.`)
}

// --- the bar over the rack, as arbor's header: status, prompted or free run, stop
const runMode = computed({ get: () => (free.value ? 'free' : 'prompted'), set: (v: string) => (free.value = v === 'free') })
const status = computed(() => (waking.value ? { s: 'load' as const, t: 'waking' } : busy.value ? { s: 'busy' as const, t: 'acting' } : speakingNow.value ? { s: 'live' as const, t: 'speaking' } : free.value ? { s: 'live' as const, t: 'free run' } : { s: 'ok' as const, t: 'idle' }))

// --- gate: he wakes on the reflex brain, with nothing to download
async function wake() {
  if (waking.value) return
  waking.value = true
  try {
    await memReady
    build()
    awake.value = true
    stage.value?.setVerbs([])
    say('note', 'awake on the reflex brain. give an order, or load a model in the brain tab.')
  } finally {
    waking.value = false
  }
}
async function testLine() {
  await voice.say('this is how i sound.')
}
// mute silences what he says; the words still show in the talk log
function speak(text: string): Promise<void> {
  return muted.value ? Promise.resolve() : voice.say(text)
}
watch(() => muted.value, (m) => { if (m) voice.stop() })
watch(follow, (on) => { const s = stage.value; if (s) (s.stage.setFollow(on), on || placeCamera()) })

// his own body by default, from the dog site; the mannequin offline or on ?stub
let ownTry = false
function wearOwn() {
  const s = stage.value
  if (!s || STUB) return
  ownTry = true
  void s.show(HUMAN_GLB).then((b) => { if (!b) s.showPlaceholder() }, () => s.showPlaceholder())
}
function heard(text: string) {
  if (text.trim()) void run(text)
}
function useBody(e: { files: readonly unknown[] }) {
  void stage.value?.show(e.files as never)
}
function newRoom() {
  world.build(Math.floor(Math.random() * 1e6) + 1)
  world.trail.length = 0
  say('note', 'a new room.')
}
function forgetRoom() {
  world.map.fill(0)
  world.beliefs.clear()
  world.trail.length = 0
  say('note', 'forgot this room: the map and what he saw.')
}

watch(() => settings.mode + settings.budget + settings.steps + settings.cache + settings.soul, () => { if (awake.value) build() })

// arbor's view: three quarters from the front right, the back wall and the bench in frame
function placeCamera() {
  const s = stage.value
  if (!s) return
  s.stage.camera.position.set(4.4, 3.3, 6.2)
  s.stage.controls.target.set(-0.4, 0.6, -0.5)
  s.stage.controls.update()
}

let raf = 0
let last = 0
let perceiveAt = 0
const offs: Array<() => void> = []
onMounted(async () => {
  if (STUB) Object.assign(hooks, await import('./stubs').then((m) => ({ env: m.env, loaderFor: m.loaderFor })))
  const shared = hooks.env ? { env: hooks.env } : {}
  jobs.value = useJobsPick(JOBS.map((job) => ({ job, required: job === 'chat', options: { ...shared, loader: hooks.loaderFor?.(job) ?? jobLoader(job) } })), PRESETS, shared)
  offs.push(jobs.value.subscribe(() => tick.value++))
  jobs.value.applyPreset(preset.value)
  chipPick.value = jobs.value.picks.get('chat') ?? null
  if (!hooks.env) void probe().then((env) => jobs.value?.update({ env }))

  const s = characterStage(stageEl.value!, { name: 'him', clips: HUMAN_CLIPS, verbs: [], framing: 'full', hello: 'hello.' })
  stage.value = s
  s.stage.scene.add(world.group)
  const place = () => {
    world.wear(s.body?.avatar.root ?? null)
    head = s.body?.avatar.humanoid?.headHeight ?? 1.6
    s.stage.setFollow(follow.value)
    placeCamera()
  }
  offs.push(s.on((e) => {
    if (e.type === 'loaded') {
      place()
      bodyName.value = e.placeholder ? (ownTry ? 'mannequin. his own body did not load here.' : 'mannequin') : ownTry ? 'his own body' : e.name
      bodyLoaded.value = !e.placeholder
      ownTry = false
    } else if (e.type === 'failed') {
      bodyName.value = ownTry ? 'mannequin. his own body did not load here.' : e.message
      ownTry = false
    }
  }))
  place()
  wearOwn()
  const frame = (t: number) => {
    const dt = Math.min(0.1, (t - (last || t)) / 1000)
    last = t
    const mx = world.mover.position.x, mz = world.mover.position.z
    world.tick(dt, head)
    // his walk clip plays while the mover carries him, the idle when it stops
    if (dt > 0) s.move(Math.hypot(world.mover.position.x - mx, world.mover.position.z - mz) / dt)
    world.hands.visible = grippers.value
    s.stage.loop.invalidate()
    if (awake.value) {
      eyeRef.value?.frame()
      if (mapOn.value) mapRef.value?.frame()
      void maybeMutter(t)
      if (t - perceiveAt > 700) (perceiveAt = t, perceive())
      if (settings.captions && (loaded('vision') || remoteEyes()) && t - captionAt > settings.every * 1000) (captionAt = t, void glance())
    }
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => {
  gone = true
  depthCache.img?.close()
  depthCache.img = null
  cancelAnimationFrame(raf)
  clearInterval(freeTimer)
  offs.forEach((f) => f())
  agent?.cancel()
  voice.stop()
  eyeGL?.dispose()
  stage.value?.dispose()
  chipPick.value = null
})
</script>

<template>
  <div class="hb-lay hb sx-x" :class="awake ? 'is-stage-rack' : 'is-gate'" :data-layout="awake ? 'stage-rack' : 'gate'">
    <div class="hb-lay-body">
      <section ref="stageEl" />
      <Teleport v-if="stage && !awake" :to="stageEl as HTMLElement">
        <div class="hb-gate-wrap">
          <section class="hb-gate-card" aria-label="wake him up">
            <div class="hb-gate-head"><span>room</span><span>embodied twin</span></div>
            <div class="hb-gate-body">
              <h2 class="hb-gate-name">room</h2>
              <p class="hb-gate-note">a body, eyes, two hands, a memory and a voice in a small workshop. he starts on a reflex brain with no model. load a language model from the brain tab when you want him to think.</p>
              <AppParts app="room" />
              <div class="hb-gate-acts">
                <button type="button" class="hb-btn hb-btn-go hb-btn-lg hb-gate-go" :aria-busy="waking || undefined" @click="wake">{{ waking ? 'waking...' : 'wake him up' }}</button>
              </div>
            </div>
          </section>
        </div>
      </Teleport>
      <Teleport v-if="stage && awake" :to="stageEl as HTMLElement">
        <div class="sx-x-bar" role="toolbar" aria-label="what he is doing">
          <HbPill :status="status.s">{{ status.t }}</HbPill>
          <HbSeg v-model="runMode" :options="[{ label: 'prompted', value: 'prompted' }, { label: 'free run', value: 'free' }]" />
          <button type="button" class="hb-btn hb-btn-sm" title="stop what he is doing" @click="stopAll">stop</button>
        </div>
        <p class="sx-x-hint">drag to orbit. drop a .vrm, .glb or .fbx on the stage to change the body.</p>
      </Teleport>
      <Teleport v-if="stage && awake" :to="stage.inset">
        <EyeInset v-if="eyeOn" ref="eyeRef" v-model:selected="eyeWho" :who="EYES" :draw="drawEye" :width="320" :height="160" />
        <MapInset v-if="mapOn" ref="mapRef" :map="mapState" :size="160" />
      </Teleport>

      <HbRack v-if="awake" :tabs="TABS" label="room">
        <template #talk>
          <div class="sx-x-talk">
            <ol ref="logEl" class="sx-x-log" aria-label="what happened" aria-live="polite">
              <li v-if="!log.length" class="sx-x-empty">nothing yet. give him an order.</li>
              <li v-for="l in log" :key="l.n" :class="[`is-${l.kind}`, { 'is-warn': l.warn }]"><b>{{ l.kind }}</b><span>{{ l.text }}</span></li>
            </ol>
            <p class="sx-x-row"><button v-for="o in ORDERS" :key="o.label" type="button" class="hb-btn hb-btn-sm sx-x-chip" @click="run(o.say ?? o.label)">{{ o.label }}</button></p>
            <form class="sx-x-compose" @submit.prevent="send">
              <input v-model="order" class="hb-input" type="text" placeholder="say something or give an order" aria-label="order" autocomplete="off">
              <HbMicButton listen :speaking="speakingNow" @final="heard" />
              <button type="submit" class="hb-btn hb-btn-go" aria-label="send">send</button>
            </form>
          </div>
        </template>
        <template #mind>
          <section class="sx-x-pad">
            <h3 class="hb-panel-hd">state</h3>
            <dl class="sx-x-kv"><dt>brain</dt><dd>{{ brainLine }}</dd><dt>doing</dt><dd>{{ busy ? 'acting on an order' : free ? 'free run' : 'waiting' }}</dd><dt>hands</dt><dd>{{ hands }}</dd></dl>
            <h3 class="hb-panel-hd">drives <small>free run</small></h3>
            <DrivesBars v-if="drivesState" :state="drivesState" />
            <p v-else class="hb-note">drives move in free run. switch to free run over the rack.</p>
            <h3 class="hb-panel-hd">in view <small>the eye</small></h3>
            <ul v-if="inView.length" class="hb-list"><li v-for="l in inView" :key="l">{{ l }}</li></ul>
            <p v-else class="hb-note">nothing he knows is in front of him.</p>
            <h3 class="hb-panel-hd">seen earlier <small>beliefs</small></h3>
            <ul v-if="earlier.length" class="hb-list"><li v-for="l in earlier" :key="l">{{ l }}</li></ul>
            <p v-else class="hb-note">nothing yet.</p>
            <PlanLog :state="plan" :steps="false" />
            <h3 class="hb-panel-hd">steps</h3>
            <StepLog :steps="plan.steps" />
            <h3 class="hb-panel-hd">last prompt and reply</h3>
            <pre class="sx-x-pre">{{ lastPrompt ? `${lastPrompt}\n\nreply: ${lastReply}` : 'no language model has been asked yet.' }}</pre>
            <p class="hb-note">session cost: {{ cost || 'nothing run yet' }}</p>
            <HbToggleRow v-model="eyeOn" label="show the eye view on the stage" />
            <HbToggleRow v-model="mutters" label="mutters" description="thoughts of his own between orders, with a brain loaded" />
          </section>
        </template>
        <template #memory>
          <section class="sx-x-pad">
            <p class="hb-note">{{ count }} memories. he writes an episode each turn, a lesson when something fails twice, and a gist when he reflects.</p>
            <MemoryPane v-if="memRef" :memory="memRef" name="his memory" by="kind" :kinds="KINDS" :acts="ACTS" export-label="bake into a file" @pane="onPane" @change="memChanged" @act="memAct" />
            <label class="hb-field"><span class="hb-label">teach him a rule</span><input v-model="memNote" class="hb-input" type="text" placeholder="rule: mugs live on the shelf" @keydown.enter="memAdd"></label>
            <p v-if="memNote.trim()" class="sx-x-row"><button type="button" class="hb-btn" @click="memAdd">add</button></p>
            <SourcesDrop :ingest="readIn" />
            <p class="sx-x-row"><button type="button" class="hb-btn" @click="forgetEpisodes">forget episodes</button></p>
            <p class="hb-note">episodes are written as he lives and kept in this browser. drop your own notes or profile files here to deepen what he knows; nothing leaves the tab.</p>
            <p v-if="memLine" class="hb-note">{{ memLine }}</p>
          </section>
        </template>
        <template #body>
          <section class="sx-x-pad">
            <h3 class="hb-panel-hd">body</h3>
            <dl class="sx-x-kv"><dt>model</dt><dd>{{ bodyName }}</dd></dl>
            <AvatarDrop :options="{ label: 'load model', hint: 'drop a vrm, glb, gltf or fbx' }" @use="useBody" />
            <p class="sx-x-row"><button v-if="bodyLoaded" type="button" class="hb-btn" @click="stage?.showPlaceholder()">mannequin</button><button v-else-if="!STUB" type="button" class="hb-btn" @click="wearOwn">his own body</button></p>
            <HbToggleRow v-model="grippers" label="grippers" description="the two hands he picks things up with" />
            <HbToggleRow v-model="follow" label="camera follows him" />
            <HbToggleRow v-model="mapOn" label="map" description="the floor plan he built from what he saw" />
            <h3 class="hb-panel-hd">tools <small>the body api</small></h3>
            <ul class="sx-x-tools"><li v-for="t in TOOLS" :key="t.name"><code>{{ t.name }}</code> <span>{{ t.description }}</span></li></ul>
            <HbFold summary="room" persist-key="x-room-room">
              <p class="sx-x-row"><button type="button" class="hb-btn" @click="newRoom">new random room</button><button type="button" class="hb-btn" @click="forgetRoom">forget this room</button></p>
            </HbFold>
          </section>
        </template>
        <template #brain>
          <section class="sx-x-pad">
            <div class="sx-x-tier" :class="{ 'is-on': brainTier === 'reflex' }">
              <h3 class="hb-panel-hd">tier 0 <small>reflex</small></h3>
              <p class="hb-note">rules, drives and memory lookups. no model, no download, runs anywhere.</p>
              <p class="sx-x-row"><button type="button" class="hb-btn" :aria-pressed="brainTier === 'reflex'" @click="useReflex">use reflex brain</button></p>
            </div>
            <div class="sx-x-tier" :class="{ 'is-on': brainTier === 'web' }">
              <h3 class="hb-panel-hd">tier 1 <small>in this tab, webgpu</small></h3>
              <ModelSelect v-if="jobs" :pick="jobs.picks.get('chat')" @loaded="onWebLoaded" />
              <label class="hb-field"><span class="hb-label">or a set for every job</span><HbSelect v-model="preset" :options="presetOptions" /></label>
              <p class="sx-x-row"><button type="button" class="hb-btn" :aria-busy="waking || undefined" @click="useWeb">download and use</button></p>
              <p v-if="webNote" class="hb-note">{{ webNote }}</p>
            </div>
            <div class="sx-x-tier" :class="{ 'is-on': brainTier === 'remote' }">
              <h3 class="hb-panel-hd">tier 2 <small>any openai style endpoint</small></h3>
              <label class="hb-field"><span class="hb-label">base url</span><input v-model="endpoint.base" class="hb-input" type="url" placeholder="http://localhost:11434/v1" autocomplete="off"></label>
              <label class="hb-field"><span class="hb-label">model</span><input v-model="endpoint.model" class="hb-input" type="text" placeholder="gemma4:e4b" autocomplete="off"></label>
              <label class="hb-field"><span class="hb-label">key, optional. it stays in this browser.</span><input v-model="endpoint.key" class="hb-input" type="password" autocomplete="off"></label>
              <HbToggleRow v-model="endpoint.eye" label="send the eye frame" description="for a model that takes images: gemma4, qwen3.5, or janus-pro-7b on llama-server" />
              <p class="sx-x-row"><button type="button" class="hb-btn" @click="useRemote">connect and use</button></p>
              <p class="hb-note">{{ remoteNote || 'ollama, llama.cpp server, lm studio, or a machine on your network.' }}</p>
            </div>
            <h3 class="hb-panel-hd">free run</h3>
            <HbSlider v-model="settings.steps" label="max steps per order" :min="1" :max="14" :step="1" />
            <label class="hb-field"><span class="hb-label">who decides with a model</span><HbSelect v-model="settings.mode" :options="MODES" /></label>
            <HbToggleRow v-model="settings.cache" label="reuse plans" description="an order heard before runs its old plan" />
            <HbSlider v-model="settings.budget" label="context" :min="2048" :max="12288" :step="1024" unit=" tokens" />
            <label class="hb-field"><span class="hb-label">extra soul, added to the prompt</span><textarea v-model="settings.soul" class="hb-input" rows="3" placeholder="anything else he should always know about himself" /></label>
            <HbFold summary="eyes" persist-key="x-room-eyes">
              <div class="sx-x-pad">
                <label class="hb-field"><span class="hb-label">depth from</span><HbSelect v-model="settings.depthFrom" :options="[{ value: 'scene', label: 'the scene, no model' }, { value: 'model', label: 'the depth model' }]" /></label>
                <label class="hb-field"><span class="hb-label">depth goes to the mind as</span><HbSelect v-model="settings.feed" :options="[{ value: 'clear', label: 'three clearances' }, { value: 'grid', label: 'an 8 by 5 grid' }]" /></label>
                <HbToggleRow v-model="settings.captions" label="describe the scene on a timer" description="needs an eyes model" />
                <HbSlider v-if="settings.captions" v-model="settings.every" label="every" :min="5" :max="120" :step="5" unit=" s" />
                <label class="hb-field"><span class="hb-label">what the eyes are asked</span><textarea v-model="settings.prompt" class="hb-input" rows="2" /></label>
                <p class="sx-x-row"><button type="button" class="hb-btn" @click="glance">glance now</button></p>
              </div>
            </HbFold>
            <HbFold summary="every job's model" persist-key="x-room-jobs">
              <ModelJobs v-if="jobs" :jobs="jobs" :go="false" />
            </HbFold>
          </section>
        </template>
        <template #voice>
          <section class="sx-x-pad">
            <h3 class="hb-panel-hd">voice <small>{{ muted ? 'muted' : 'on' }}</small></h3>
            <ModelSelect v-if="jobs" :pick="jobs.picks.get('voice')" />
            <p class="sx-x-row"><button type="button" class="hb-btn" @click="testLine">test line</button></p>
            <HbToggleRow v-model="muted" label="mute" />
            <HbFold summary="voice clone" persist-key="x-room-voice">
              <VoiceClone :speaker="voice" :can="canCloneNow" />
            </HbFold>
            <p class="hb-note">he speaks with the voice picked here; a voice that clones takes his own voice from the dog site.</p>
          </section>
        </template>
        <template #detail>
          <AppParts app="room" />
        </template>
      </HbRack>
    </div>
  </div>
</template>

<style scoped>
.sx-x { height: calc(100svh - 52px); grid-template-rows: minmax(0, 1fr); }
.sx-x > .hb-lay-body { grid-row: 1; }
/* the doing chip in ink: the one pink in view is the action */
.sx-x :deep(.hb-stage-tag > span) { background: var(--hb-paper); color: var(--hb-ink); box-shadow: inset 0 0 0 1.5px var(--hb-ink); }
/* arbor keeps the eye view at the bottom left of the stage */
.sx-x :deep(.hb-lay-inset) { top: auto; bottom: var(--hb-s3); }
.sx-x-bar { position: absolute; top: var(--hb-s3); right: calc(var(--hb-s3) + 52px); z-index: 3; display: flex; align-items: center; gap: var(--hb-s2); }
.sx-x-hint { position: absolute; right: var(--hb-s3); bottom: var(--hb-s3); left: calc(min(320px, 46%) + var(--hb-s5)); z-index: 2; margin: 0; padding: 4px 8px; font: 11px/1.4 var(--hb-utility); color: var(--hb-ink-2); background: color-mix(in srgb, var(--hb-paper) 85%, transparent); pointer-events: none; }
.sx-x-pad { display: grid; gap: var(--hb-s3); }
.sx-x-pad h3 small { font-weight: 400; color: var(--hb-ink-3); margin-left: 6px; }
.sx-x-row { display: flex; flex-wrap: wrap; gap: var(--hb-s2); margin: 0; }
.sx-x-talk { display: flex; flex-direction: column; gap: var(--hb-s2); height: 100%; min-height: 0; }
.sx-x-log { flex: 1; min-height: 160px; overflow: auto; margin: 0; padding: var(--hb-s2) var(--hb-s3); list-style: none; border: var(--hb-border) solid var(--hb-ink); background: var(--hb-paper-raised); font: 12px/1.45 var(--hb-utility); }
.sx-x-log li { display: grid; grid-template-columns: 46px 1fr; gap: var(--hb-s2); padding: 4px 0; }
.sx-x-log b { text-transform: uppercase; font-size: 11px; color: var(--hb-ink-2); }
.sx-x-log .is-act span { color: var(--hb-ok, #1f7a3c); }
.sx-x-log .is-said span, .sx-x-log .is-heard span { color: var(--hb-ink); font-weight: 600; }
.sx-x-log .is-warn span { color: var(--hb-err, #b00020); }
.sx-x-empty { display: block; color: var(--hb-ink-3); }
.sx-x-compose { position: sticky; bottom: 0; display: flex; gap: var(--hb-s2); padding-top: var(--hb-s2); background: var(--hb-paper); }
.sx-x-compose .hb-input { flex: 1; min-width: 0; }
.sx-x-kv { display: grid; grid-template-columns: 70px 1fr; gap: 4px var(--hb-s2); margin: 0; font-size: 12px; }
.sx-x-kv dt { color: var(--hb-ink-3); }
.sx-x-kv dd { margin: 0; }
.sx-x-tier { display: grid; gap: var(--hb-s2); padding: var(--hb-s3); border: var(--hb-border) solid var(--hb-ink); }
.sx-x-tier.is-on { box-shadow: 4px 4px 0 var(--hb-ink); }
.sx-x-tools { margin: 0; padding: 0; list-style: none; font-size: 12px; display: grid; gap: 2px; }
.sx-x-tools span { color: var(--hb-ink-3); }
.sx-x-pre { white-space: pre-wrap; font-size: 11px; max-height: 200px; overflow: auto; margin: 0; }
@media (max-width: 900px) {
  .sx-x { height: auto; min-height: calc(100svh - 52px); }
  .sx-x-bar { left: var(--hb-s3); right: auto; }
  .sx-x-hint { display: none; }
}
</style>
