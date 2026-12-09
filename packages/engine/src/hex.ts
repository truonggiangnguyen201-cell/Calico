import type { Hex, HexKey } from './types.ts'

export const DIRECTIONS: readonly Hex[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
]

export const key = (h: Hex): HexKey => `${h.q},${h.r}`
export const add = (a: Hex, b: Hex): Hex => ({ q: a.q + b.q, r: a.r + b.r })
export const neighbors = (h: Hex): Hex[] => DIRECTIONS.map((d) => add(h, d))
export const distance = (a: Hex, b: Hex): number => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2

export const fromOffset = (col: number, row: number): Hex => ({ q: col - (row - (row & 1)) / 2, r: row })
export const toOffset = (h: Hex): { col: number; row: number } => ({ col: h.q + (h.r - (h.r & 1)) / 2, row: h.r })

const rotate = (h: Hex): Hex => ({ q: -h.r, r: h.q + h.r })

const normalize = (shape: Hex[]): Hex[] => {
  const sorted = shape.toSorted((a, b) => a.r - b.r || a.q - b.q)
  const o = sorted[0]!
  return sorted.map((h) => ({ q: h.q - o.q, r: h.r - o.r }))
}

export function rotations(shape: Hex[]): Hex[][] {
  const out: Hex[][] = []
  const seen = new Set<string>()
  let cur = shape
  for (let i = 0; i < 6; i++) {
    const n = normalize(cur)
    const id = n.map(key).join(';')
    if (!seen.has(id)) {
      seen.add(id)
      out.push(n)
    }
    cur = cur.map(rotate)
  }
  return out
}
