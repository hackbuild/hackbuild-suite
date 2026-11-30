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
