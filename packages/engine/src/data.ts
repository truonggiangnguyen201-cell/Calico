import { fromOffset, key, neighbors, rotations } from './hex.ts'
import { mulberry32, shuffle } from './rng.ts'
import { COLORS, PATTERNS } from './types.ts'
import type { Cell, Color, CreatureDef, CreatureId, Hex, HexKey, Pattern, StoneDef, StoneType, Tier } from './types.ts'

const line = (n: number): Hex[] => Array.from({ length: n }, (_, i) => ({ q: i, r: 0 }))

export const CREATURES: Record<CreatureId, CreatureDef> = {
  frog: { id: 'frog', tier: 'easy', points: 3, rule: { kind: 'minSize', size: 3 } },
  snail: { id: 'snail', tier: 'easy', points: 4, rule: { kind: 'shape', shape: line(3) } },
  crab: { id: 'crab', tier: 'easy', points: 4, rule: { kind: 'shape', shape: [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 0, r: 1 }] } },
  dragonfly: { id: 'dragonfly', tier: 'medium', points: 5, rule: { kind: 'minSize', size: 4 } },
  perch: { id: 'perch', tier: 'medium', points: 6, rule: { kind: 'shape', shape: [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 0, r: 1 }, { q: 1, r: 1 }] } },
  duck: { id: 'duck', tier: 'medium', points: 7, rule: { kind: 'minSize', size: 5 } },
  heron: { id: 'heron', tier: 'hard', points: 8, rule: { kind: 'shape', shape: line(4) } },
  turtle: { id: 'turtle', tier: 'hard', points: 9, rule: { kind: 'minSize', size: 6 } },
  koi: { id: 'koi', tier: 'hard', points: 11, rule: { kind: 'minSize', size: 7 } },
  goldCarp: { id: 'goldCarp', tier: 'hard', points: 13, rule: { kind: 'shape', shape: [{ q: 0, r: 0 }, ...neighbors({ q: 0, r: 0 })] } },
}

export const creatureSize = (c: CreatureDef): number => (c.rule.kind === 'minSize' ? c.rule.size : c.rule.shape.length)

export const SHAPE_ROTATIONS: Partial<Record<CreatureId, Hex[][]>> = Object.fromEntries(
  Object.values(CREATURES).flatMap((c) => (c.rule.kind === 'shape' ? [[c.id, rotations(c.rule.shape)]] : [])),
)

export const TIERS: Record<Tier, CreatureId[]> = {
  easy: ['frog', 'snail', 'crab'],
  medium: ['dragonfly', 'perch', 'duck'],
  hard: ['heron', 'turtle', 'koi', 'goldCarp'],
}

export const STONES: Record<StoneType, StoneDef> = {
  sixDiff: { id: 'sixDiff', counts: [1, 1, 1, 1, 1, 1], one: 10, both: 15 },
  fourTwo: { id: 'fourTwo', counts: [4, 2], one: 7, both: 14 },
  threeThree: { id: 'threeThree', counts: [3, 3], one: 8, both: 13 },
  twoTwoTwo: { id: 'twoTwoTwo', counts: [2, 2, 2], one: 7, both: 11 },
  threeTwoOne: { id: 'threeTwoOne', counts: [3, 2, 1], one: 7, both: 11 },
  twoTwoOneOne: { id: 'twoTwoOneOne', counts: [2, 2, 1, 1], one: 5, both: 8 },
}

export const LOTUS_POINTS = 3
export const RAINBOW_BONUS = 3
export const TILES_PER_POND = 22

export const BOARD_SIZE = 7
export const STONE_SLOTS: Hex[] = [fromOffset(2, 2), fromOffset(4, 3), fromOffset(2, 4)]

export const isRing = (col: number, row: number): boolean => col === 0 || row === 0 || col === BOARD_SIZE - 1 || row === BOARD_SIZE - 1

export const ALL_HEXES: Hex[] = Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, i) => fromOffset(i % BOARD_SIZE, Math.floor(i / BOARD_SIZE)))
const RING: Hex[] = ALL_HEXES.filter((_, i) => isRing(i % BOARD_SIZE, Math.floor(i / BOARD_SIZE)))

function paintRing(seed: number): { color: Color; pattern: Pattern }[] {
  const rand = mulberry32(seed)
  const keys = new Set(RING.map(key))
  const adj = RING.map((h) => neighbors(h).map(key).filter((k) => keys.has(k)).map((k) => RING.findIndex((x) => key(x) === k)))
  const pairs = shuffle(COLORS.flatMap((color) => PATTERNS.map((pattern) => ({ color, pattern }))), rand)
  const out: ({ color: Color; pattern: Pattern } | undefined)[] = []
  const colorUse = new Map<Color, number>()
  const patternUse = new Map<Pattern, number>()
  const used = new Set<number>()
  const fill = (i: number): boolean => {
    if (i === RING.length) return true
    for (let p = 0; p < pairs.length; p++) {
      const pair = pairs[p]!
      if (used.has(p) || (colorUse.get(pair.color) ?? 0) >= 4 || (patternUse.get(pair.pattern) ?? 0) >= 4) continue
      if (adj[i]!.some((j) => out[j] && (out[j]!.color === pair.color || out[j]!.pattern === pair.pattern))) continue
      out[i] = pair
      used.add(p)
      colorUse.set(pair.color, (colorUse.get(pair.color) ?? 0) + 1)
      patternUse.set(pair.pattern, (patternUse.get(pair.pattern) ?? 0) + 1)
      if (fill(i + 1)) return true
      out[i] = undefined
      used.delete(p)
      colorUse.set(pair.color, colorUse.get(pair.color)! - 1)
      patternUse.set(pair.pattern, patternUse.get(pair.pattern)! - 1)
    }
    return false
  }
  if (!fill(0)) throw new Error(`ring ${seed} cannot be painted`)
  return out as { color: Color; pattern: Pattern }[]
}

export const BOARD_COUNT = 4
const RINGS = Array.from({ length: BOARD_COUNT }, (_, i) => paintRing(1301 + i * 7919))

export function boardCells(boardId: number): Record<HexKey, Cell> {
  const ring = RINGS[boardId]!
  const cells: Record<HexKey, Cell> = {}
  for (const hex of ALL_HEXES) {
    const k = key(hex)
    const r = RING.findIndex((h) => key(h) === k)
    const slot = STONE_SLOTS.findIndex((h) => key(h) === k)
    if (r >= 0) cells[k] = { hex, kind: 'border', tile: { id: `b${boardId}-${r}`, ...ring[r]! } }
    else if (slot >= 0) cells[k] = { hex, kind: 'stone', slot }
    else cells[k] = { hex, kind: 'empty' }
  }
  return cells
}
