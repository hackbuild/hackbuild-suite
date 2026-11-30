// the relief's print checks, as plain functions of the built relief: a closed solid, loose
// pieces, cells against the nozzle, enough relief for two layers, and colour strips at least one
// nozzle line wide. Each check is a [level, line] pair the print tab lists.
import { piecesLine } from './kind.ts'

/** The printer maker's defaults the checks measure against, in mm. */
export const NOZZLE = 0.4
export const LAYER = 0.2

export type Check = [string, string]

/** A relief grid as the colour check reads it: cells, their heights and the cell size in mm. */
export interface ReliefGrid {
  cols: number
  rows: number
  heights: ArrayLike<number>
  px: number
}

/**
 * The colour width check: per colour cell, the narrower of its row and column run on the grid the
 * colour parts are cut by; a strip under one nozzle line prints thin. `masks` are the colour masks,
 * any size, read at each cell's centre.
 */
export function colourWidth(r: ReliefGrid, masks: { width: number; height: number; data: ArrayLike<number> }[]): Check[] {
  const { cols, rows, heights, px } = r
  const lab = new Uint8Array(cols * rows)
  masks.forEach((m, k) => {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const v = m.data[Math.floor(((j + 0.5) / rows) * m.height) * m.width + Math.floor(((i + 0.5) / cols) * m.width)]!
        if (v >= 128 || v === 1) lab[j * cols + i] = k
      }
  })
  const run = (q: number, d: number, n: number, at: (t: number) => number) => {
    let a = 0, b = 0
    while (at(-a - 1) >= 0 && at(-a - 1) < n && lab[q - (a + 1) * d] === lab[q] && heights[q - (a + 1) * d]! > 0) a++
    while (at(b + 1) >= 0 && at(b + 1) < n && lab[q + (b + 1) * d] === lab[q] && heights[q + (b + 1) * d]! > 0) b++
    return a + b + 1
  }
  const need = Math.ceil(NOZZLE / px)
  let thin = 0, coloured = 0
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const q = j * cols + i
      if (!lab[q] || !(heights[q]! > 0)) continue
      coloured++
      if (Math.min(run(q, 1, cols, (t) => i + t), run(q, cols, rows, (t) => j + t)) < need) thin++
    }
  if (!coloured) return []
  const share = Math.round((thin / coloured) * 100)
  return [share > 5 ? ['warn', `${share}% of the colour is in strips under one ${NOZZLE} mm line; they print thin or drop out. fewer colours or a wider print helps.`] : ['ok', `colour strips are at least one ${NOZZLE} mm line wide${thin ? `, but for ${share}%` : ''}.`]]
}

const bare = (t: string) => t.replace(/ \((computed|measured|vendor|inferred|unknown)\)/g, '')

/** Every print check of a built relief, the builder's own notes first and the colour checks last. */
export function printChecks(o: {
  notes: Check[]
  open: number
  pieces: number
  px: number
  height: number
  base: number
  keepLargest: boolean
  /** A lower background cut can add a floor (a photo's depth or brightness, not inflate or a model). */
  cutHelps: boolean
  colour: Check[]
}): Check[] {
  const out: Check[] = o.notes.map(([l, t]) => [l, bare(t)])
  out.push(o.open ? ['err', `${o.open} open edges: the solid is not closed. raise the base.`] : ['ok', 'closed solid, no open edges.'])
  const loose = piecesLine(o.pieces, { keepLargest: o.keepLargest, keepLabel: 'keep largest piece', cutHelps: o.cutHelps })
  if (loose) out.push(['warn', loose])
  out.push(o.px < NOZZLE / 2 ? ['warn', `cells are ${o.px.toFixed(2)} mm, finer than half a ${NOZZLE} mm nozzle. detail under that will not print.`] : ['ok', `cells are ${o.px.toFixed(2)} mm, fine for a ${NOZZLE} mm nozzle.`])
  if (o.height - o.base < 2 * LAYER) out.push(['warn', `under ${2 * LAYER} mm of relief: two layers at ${LAYER} mm show little.`])
  return [...out, ...o.colour]
}
