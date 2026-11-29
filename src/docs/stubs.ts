// Stand ins for the gate and the smokes on a docs page, loaded only under
// ?stub: the machine fixture of the examples and a loader that moves a bar
// for about a second and fetches nothing. A visitor's page never imports it.
import type { Job, Loader } from '@hackbuild/ai-views'
import { FIXTURE_ENV } from '../examples/stubs'
import type { Hooks } from './registry'

function stubLoader(_job: Job): Loader {
  return (_rec, ctx) =>
    new Promise((ok, bad) => {
      let f = 0
      const t = setInterval(() => {
        f = Math.min(1, f + 0.25)
        ctx.onProgress(f)
        if (f < 1) return
        clearInterval(t)
        ok({ stub: true })
      }, 150)
      ctx.signal.addEventListener('abort', () => (clearInterval(t), bad(new Error('stopped'))))
    })
}

export const docsHooks = (): Hooks & { offline: true } => ({ env: FIXTURE_ENV, loaderFor: stubLoader, offline: true })
