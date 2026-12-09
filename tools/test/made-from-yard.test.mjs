// The yard's "made from" line names the libraries it runs on through its view. Each one named must
// be called in the installed yard (a namespace import used at least once), and one imported but never
// called is not named. The page once listed @hackbuild/gait while the yard only imported it; since agents-views 0.3.10 the yard walks on it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const apps = readFileSync(new URL('../../src/docs/apps.ts', import.meta.url), 'utf8')
const named = [...(apps.match(/yard: \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1])
const yard = readFileSync(new URL('../../node_modules/@hackbuild/agents-views/dist/yard/scope.js', import.meta.url), 'utf8')
const imports = Object.fromEntries([...yard.matchAll(/import \* as (\w+) from '(@hackbuild\/[\w-]+)'/g)].map((m) => [m[2], m[1]]))
const calls = (pkg) => (yard.match(new RegExp(`\\b${imports[pkg]}\\.`, 'g')) ?? []).length

test('the yard names every library it calls, and none it only imports', () => {
  assert.ok(named.length > 3, 'the yard list was read')
  for (const pkg of named) assert.ok(imports[pkg] && calls(pkg) > 0, `${pkg} is named but the yard never calls it`)
  for (const pkg of Object.keys(imports)) if (calls(pkg) > 0) assert.ok(named.includes(pkg), `the yard calls ${pkg} but the page does not name it`)
})
