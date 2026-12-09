// The apps (docs plan): each explorer rebuilds one of the owner's single
// file apps from the parts. Its parts and libraries are read from its own
// source files, so the list follows the code.
import { importsOf, madeFrom, type MadeFrom } from './made-from'

export const ORIGINALS: Record<string, string> = {
  yard: 'hackle',
  chat: 'clevis',
  character: 'ferrule',
  room: 'arbor',
  transcribe: 'scribe',
  masks: 'mask studio',
  vision: 'the arbor eyes and hackle senses',
  generate: 'grommet',
  relief: 'bail',
}

type Lazy = Record<string, () => Promise<string>>
const sources: Lazy = __GROUP__ ? {} : import.meta.glob<string>('../explorers/*/*.{vue,ts}', { query: '?raw', import: 'default' })

/** Every source file of one explorer folder, read and joined. */
async function sourceOf(folder: string): Promise<string> {
  const keys = Object.keys(sources).filter((k) => k.startsWith(`../explorers/${folder}/`))
  return (await Promise.all(keys.map((k) => sources[k]!()))).join('\n')
}

// libraries an app runs on through a view, not by import: the ones the yard view calls. Its
// package also lists @hackbuild/gait, which the yard imports and never calls (its dog walks on
// its own gait code), so gait is not named here; a test reads the installed yard to keep this true
export const THROUGH: Record<string, string[]> = {
  yard: ['@hackbuild/drives', '@hackbuild/senses', '@hackbuild/organic', '@hackbuild/gait', '@hackbuild/cameras', '@hackbuild/mover', '@hackbuild/motion-net', '@hackbuild/tunables', '@hackbuild/weights'],
}

export async function appParts(folder: string): Promise<MadeFrom> {
  const src = await sourceOf(folder)
  const made = madeFrom(src, importsOf(src))
  for (const l of THROUGH[folder] ?? []) if (!made.libraries.includes(l)) made.libraries.push(l)
  return made
}
