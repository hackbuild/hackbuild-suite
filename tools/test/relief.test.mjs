import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meshPieces, piecesLine } from '../../src/relief/kind.ts'

test('loose pieces: triangles that share a vertex are one piece, unused vertices count for nothing', () => {
  assert.equal(meshPieces(new Uint32Array([0, 1, 2, 2, 3, 0])), 1)
  assert.equal(meshPieces(new Uint32Array([0, 1, 2, 5, 6, 7])), 2)
  // a chain joined only through later triangles still ends as one piece
  assert.equal(meshPieces(new Uint32Array([0, 1, 2, 3, 4, 5, 2, 6, 3])), 1)
  assert.equal(meshPieces(new Uint32Array([])), 0)
})

test('the loose pieces line names only the controls the screen shows', () => {
  assert.equal(piecesLine(1, { keepLargest: false, keepLabel: 'keep largest piece', cutHelps: true }), null)
  assert.equal(piecesLine(2, { keepLargest: false, keepLabel: 'keep largest piece', cutHelps: true }), '2 loose pieces print apart. keep largest piece keeps the main one. a lower background cut may join them with a floor.')
  // inflate and a posed model have no cut that can add a floor
  assert.equal(piecesLine(3, { keepLargest: false, keepLabel: 'keep largest', cutHelps: false }), '3 loose pieces print apart. keep largest keeps the main one.')
  assert.equal(piecesLine(2, { keepLargest: true, keepLabel: 'keep largest', cutHelps: false }), '2 loose pieces print apart.')
})

test('print checks: a thin colour strip warns, a wide one passes, and every check says why', async () => {
  const { colourWidth, printChecks, NOZZLE } = await import('../../src/relief/checks.ts')
  // 10 by 4 cells of 0.1 mm: a colour one cell wide is under a 0.4 mm line
  const grid = { cols: 10, rows: 4, heights: new Float32Array(40).fill(1), px: 0.1 }
  const strip = { width: 10, height: 4, data: Uint8Array.from({ length: 40 }, (_, i) => (i % 10 === 5 ? 255 : 0)) }
  assert.equal(colourWidth(grid, [{ width: 10, height: 4, data: new Uint8Array(40) }, strip])[0][0], 'warn')
  const block = { width: 10, height: 4, data: Uint8Array.from({ length: 40 }, (_, i) => (i % 10 >= 3 && i % 10 <= 8 ? 255 : 0)) }
  assert.equal(colourWidth(grid, [{ width: 10, height: 4, data: new Uint8Array(40) }, block])[0][0], 'ok')
  assert.deepEqual(colourWidth(grid, [{ width: 10, height: 4, data: new Uint8Array(40) }]), [])
  const c = printChecks({ notes: [['ok', 'built (measured)']], open: 0, pieces: 2, px: 0.1, height: 3, base: 2.9, keepLargest: false, cutHelps: false, colour: [] })
  assert.deepEqual(c.map((x) => x[0]), ['ok', 'ok', 'warn', 'warn', 'warn'])
  assert.equal(c[0][1], 'built')
  assert.match(c[3][1], new RegExp(`half a ${NOZZLE} mm nozzle`))
})
