import { CREATURES, LOTUS_POINTS, RAINBOW_BONUS, SHAPE_ROTATIONS, STONES, STONE_SLOTS } from './data.ts'
import { add, key, neighbors } from './hex.ts'
import { COLORS } from './types.ts'
import type { Arrival, Cell, Color, CreatureId, Hex, HexKey, Lotus, Pattern, PondBoard, ScoreBreakdown, StoneType, Tile } from './types.ts'

const tileAt = (board: PondBoard, k: HexKey): Tile | undefined => board.cells[k]?.tile

export function usedIds(list: { tileIds: string[] }[]): Set<string> {
  return new Set(list.flatMap((x) => x.tileIds))
}

export function component(board: PondBoard, start: Hex, same: (t: Tile) => boolean, used: Set<string>): Hex[] {
  const first = tileAt(board, key(start))
  if (!first || used.has(first.id) || !same(first)) return []
  const seen = new Set<HexKey>([key(start)])
  const out: Hex[] = [start]
  for (let i = 0; i < out.length; i++) {
    for (const n of neighbors(out[i]!)) {
      const k = key(n)
      const t = tileAt(board, k)
      if (seen.has(k) || !t || used.has(t.id) || !same(t)) continue
      seen.add(k)
      out.push(n)
    }
  }
  return out
}

export function findBloom(board: PondBoard, at: Hex): Lotus | null {
  const tile = tileAt(board, key(at))
  if (!tile) return null
  const group = component(board, at, (t) => t.color === tile.color, usedIds(board.lotuses))
  return group.length >= 3 ? { color: tile.color, tileIds: group.map((h) => tileAt(board, key(h))!.id) } : null
}

export function findShape(group: Hex[], creature: CreatureId, must: Hex): Hex[] | null {
  const inGroup = new Set(group.map(key))
  for (const shape of SHAPE_ROTATIONS[creature] ?? []) {
    for (const anchor of shape) {
      const origin = { q: must.q - anchor.q, r: must.r - anchor.r }
      const cells = shape.map((s) => add(origin, s))
      if (cells.every((c) => inGroup.has(key(c)))) return cells
    }
  }
  return null
}

export function findArrival(board: PondBoard, at: Hex, owner: Record<Pattern, CreatureId>): Arrival | null {
  const tile = tileAt(board, key(at))
  if (!tile) return null
  const creature = owner[tile.pattern]
  const def = CREATURES[creature]
  const group = component(board, at, (t) => t.pattern === tile.pattern, usedIds(board.creatures))
  const ids = (hs: Hex[]): string[] => hs.map((h) => tileAt(board, key(h))!.id)
  if (def.rule.kind === 'minSize') return group.length >= def.rule.size ? { creature, tileIds: ids(group) } : null
  if (group.length < def.rule.shape.length) return null
  const cells = findShape(group, creature, at)
  return cells ? { creature, tileIds: ids(cells) } : null
}

export type StoneStatus = 'met' | 'open' | 'dead'
export interface StoneReport { stone: StoneType; slot: number; color: StoneStatus; pattern: StoneStatus; filled: number; points: number }

export function countsFit(current: number[], target: number[]): boolean {
  const c = current.toSorted((a, b) => b - a)
  const t = target.toSorted((a, b) => b - a)
  return c.length <= t.length && c.every((n, i) => n <= t[i]!)
}

function attrStatus(values: string[], target: number[]): StoneStatus {
  const counts = [...values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>()).values()]
  if (values.length === 6) return countsFit(counts, target) && counts.length === target.length ? 'met' : 'dead'
  return countsFit(counts, target) ? 'open' : 'dead'
}

export const stoneRing = (slot: number): Hex[] => neighbors(STONE_SLOTS[slot]!)

export function stoneReport(board: PondBoard, slot: number): StoneReport {
  const stone = board.stones[slot]!
  const def = STONES[stone]
  const tiles = stoneRing(slot).map((h) => tileAt(board, key(h))).filter((t): t is Tile => t !== undefined)
  const color = attrStatus(tiles.map((t) => t.color), def.counts)
  const pattern = attrStatus(tiles.map((t) => t.pattern), def.counts)
  const points = color === 'met' && pattern === 'met' ? def.both : color === 'met' || pattern === 'met' ? def.one : 0
  return { stone, slot, color, pattern, filled: tiles.length, points }
}

export function scoreBoard(board: PondBoard, playerId: string): ScoreBreakdown {
  const lotus = board.lotuses.length * LOTUS_POINTS
  const colors = new Set<Color>(board.lotuses.map((l) => l.color))
  const rainbow = COLORS.every((c) => colors.has(c)) ? RAINBOW_BONUS : 0
  const creatures = board.creatures.reduce((s, a) => s + CREATURES[a.creature].points, 0)
  const reports = board.stones.map((_, i) => stoneReport(board, i))
  const stones = reports.reduce((s, r) => s + r.points, 0)
  return {
    playerId, lotus, rainbow, creatures, stones,
    stoneDetail: reports.map((r) => ({ stone: r.stone, points: r.points, color: r.color === 'met', pattern: r.pattern === 'met' })),
    total: lotus + rainbow + creatures + stones,
    lotusCount: board.lotuses.length,
  }
}

export interface Preview {
  lotus: Color | null
  creature: CreatureId | null
  points: number
  broken: StoneType[]
  finished: { stone: StoneType; points: number }[]
}

export function previewPlacement(board: PondBoard, tile: Tile, at: Hex, owner: Record<Pattern, CreatureId>): Preview {
  const cell = board.cells[key(at)]!
  const before = board.stones.map((_, i) => stoneReport(board, i))
  cell.tile = tile
  const bloom = findBloom(board, at)
  if (bloom) board.lotuses.push(bloom)
  const arrival = findArrival(board, at, owner)
  const after = board.stones.map((_, i) => stoneReport(board, i))
  if (bloom) board.lotuses.pop()
  delete cell.tile
  const touches = new Set(STONE_SLOTS.flatMap((s, i) => (neighbors(s).some((h) => key(h) === key(at)) ? [i] : [])))
  const lost = (a: StoneStatus, b: StoneStatus): boolean => a !== 'dead' && b === 'dead'
  return {
    lotus: bloom ? bloom.color : null,
    creature: arrival ? arrival.creature : null,
    points: (bloom ? LOTUS_POINTS : 0) + (arrival ? CREATURES[arrival.creature].points : 0),
    broken: after.filter((r, i) => touches.has(i) && (lost(before[i]!.color, r.color) || lost(before[i]!.pattern, r.pattern))).map((r) => r.stone),
    finished: after.filter((r, i) => touches.has(i) && r.filled === 6 && r.points > 0).map((r) => ({ stone: r.stone, points: r.points })),
  }
}

export const emptyCells =(board: PondBoard): Cell[] => Object.values(board.cells).filter((c) => c.kind === 'empty' && !c.tile)

export const TITLES: [number, string][] = [[110, 'Ao thần'], [90, 'Ao hội sen'], [70, 'Ao đình'], [50, 'Ao làng'], [0, 'Ao hoang']]
export const pondTitle = (total: number): string => TITLES.find(([min]) => total >= min)![1]
