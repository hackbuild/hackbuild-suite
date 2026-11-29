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

export async function appParts(folder: string): Promise<MadeFrom> {
  const src = await sourceOf(folder)
  return madeFrom(src, importsOf(src))
}
