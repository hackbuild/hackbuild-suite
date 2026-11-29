// Which views a recipe is made from, read from its own source: the element
// tags it writes and the mount functions it calls. Each view maps to its
// part page; the other packages it imports are listed as libraries.
import { PAGES, VIEWS, partPath, type PartPage } from './registry'

// tags whose name is not the view's own, in kebab case
const TAGS: Record<string, string> = { 'chat-composer': 'Composer', 'chat-context': 'ContextMeter', 'transcript-exports': 'TranscriptView' }
const kebab = (n: string) => n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
const MOUNTS: Record<string, string> = { mountTranscriptExports: 'TranscriptView' }

export interface MadeFrom {
  parts: { view: string; page: PartPage; path: string }[]
  libraries: string[]
}

export function madeFrom(source: string, packages: readonly string[]): MadeFrom {
  const found = new Set<string>()
  for (const [view, facts] of Object.entries(VIEWS)) {
    if (new RegExp(`<${kebab(view)}\\b`).test(source) || new RegExp(`<${view}\\b`).test(source)) found.add(view)
    if (facts.mount && new RegExp(`\\b${facts.mount}\\(`).test(source)) found.add(view)
  }
  for (const [tag, view] of Object.entries(TAGS)) if (new RegExp(`<${tag}\\b`).test(source)) found.add(view)
  for (const [fn, view] of Object.entries(MOUNTS)) if (new RegExp(`\\b${fn}\\(`).test(source)) found.add(view)
  const parts = [...found].flatMap((view) => {
    const page = PAGES.find((p) => p.views.includes(view))
    return page ? [{ view, page, path: partPath(page) }] : []
  })
  const viewPkgs = new Set(Object.values(VIEWS).map((v) => v.pkg))
  return { parts, libraries: packages.filter((p) => !viewPkgs.has(p)) }
}

/** The @hackbuild and three packages a source imports, in order of first use. */
export function importsOf(source: string): string[] {
  const out: string[] = []
  for (const m of source.matchAll(/from\s+['"]((?:@hackbuild\/[\w-]+)|three)(?:\/[^'"]*)?['"]/g)) if (!out.includes(m[1]!)) out.push(m[1]!)
  for (const m of source.matchAll(/import\(\s*['"]((?:@hackbuild\/[\w-]+)|three)(?:\/[^'"]*)?['"]\s*\)/g)) if (!out.includes(m[1]!)) out.push(m[1]!)
  return out
}
