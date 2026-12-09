import { CREATURES, LOTUS_POINTS, STONES, creatureSize } from './data.ts'
import { key, neighbors } from './hex.ts'
import { shuffle } from './rng.ts'
import { component, emptyCells, findArrival, findBloom, stoneReport, usedIds } from './scoring.ts'
import type { Action, BotLevel, CreatureId, GameState, Hex, Pattern, PlayerState, PondBoard, StoneType, Tile } from './types.ts'

export interface Weights { lotusPair: number; lotusSingle: number; creature: number; stone: number; look: number; endgame: number; takeLook: number; topShare: number }

export const WEIGHTS: Record<BotLevel, Weights> = {
  easy: { lotusPair: 0.3, lotusSingle: 0, creature: 0.3, stone: 0.2, look: 0, endgame: 0, takeLook: 0, topShare: 0.5 },
  medium: { lotusPair: 0.55, lotusSingle: 0.1, creature: 0.6, stone: 0.6, look: 0, endgame: 0, takeLook: 0, topShare: 0 },
  hard: { lotusPair: 0.55, lotusSingle: 0.1, creature: 0.6, stone: 0.9, look: 0.7, endgame: 6, takeLook: 0.5, topShare: 0 },
}

const STONE_EASE: Record<StoneType, number> = { twoTwoOneOne: 1, threeTwoOne: 0.8, twoTwoTwo: 0.75, sixDiff: 0.55, threeThree: 0.6, fourTwo: 0.5 }

function freeAround(board: PondBoard, group: Hex[]): number {
  const seen = new Set<string>()
  for (const h of group)
    for (const n of neighbors(h)) {
      const c = board.cells[key(n)]
      if (c?.kind === 'empty' && !c.tile) seen.add(key(n))
    }
  return seen.size
}

export function evaluate(board: PondBoard, owner: Record<Pattern, CreatureId>, w: Weights): number {
  let value = board.lotuses.length * LOTUS_POINTS + board.creatures.reduce((s, a) => s + CREATURES[a.creature].points, 0)
  if (new Set(board.lotuses.map((l) => l.color)).size === 6) value += 3
  const left = emptyCells(board).length
  const hope = w.endgame > 0 ? Math.min(1, left / w.endgame) : 1
  const lotusUsed = usedIds(board.lotuses)
  const creatureUsed = usedIds(board.creatures)
  const seenColor = new Set<string>()
  const seenPattern = new Set<string>()
  for (const cell of Object.values(board.cells)) {
    const t = cell.tile
    if (!t) continue
    if (!lotusUsed.has(t.id) && !seenColor.has(t.id)) {
      const g = component(board, cell.hex, (x) => x.color === t.color, lotusUsed)
      g.forEach((h) => seenColor.add(board.cells[key(h)]!.tile!.id))
      const free = freeAround(board, g)
      if (g.length === 2 && free >= 1) value += hope * w.lotusPair * LOTUS_POINTS
      else if (g.length === 1 && free >= 2) value += hope * w.lotusSingle * LOTUS_POINTS
    }
    if (!creatureUsed.has(t.id) && !seenPattern.has(t.id)) {
      const g = component(board, cell.hex, (x) => x.pattern === t.pattern, creatureUsed)
      g.forEach((h) => seenPattern.add(board.cells[key(h)]!.tile!.id))
      const def = CREATURES[owner[t.pattern]]
      const need = creatureSize(def)
      if (g.length < need && freeAround(board, g) >= need - g.length) value += hope * w.creature * def.points * (g.length / need) ** 2
    }
  }
  board.stones.forEach((stone, slot) => {
    const r = stoneReport(board, slot)
    const def = STONES[stone]
    const progress = r.filled / 6
    const live = (s: string): boolean => s !== 'dead'
    if (r.color === 'met' && r.pattern === 'met') value += def.both
    else if (r.color === 'met' || r.pattern === 'met') value += def.one + (live(r.color) && live(r.pattern) ? hope * w.stone * (def.both - def.one) * progress : 0)
    else if (live(r.color) && live(r.pattern)) value += hope * w.stone * def.both * progress
    else if (live(r.color) || live(r.pattern)) value += hope * w.stone * def.one * progress
  })
  return value
}

function tryPlace<T>(board: PondBoard, tile: Tile, hex: Hex, owner: Record<Pattern, CreatureId>, read: () => T): T {
  const cell = board.cells[key(hex)]!
  cell.tile = tile
  const bloom = findBloom(board, hex)
  if (bloom) board.lotuses.push(bloom)
  const arrival = findArrival(board, hex, owner)
  if (arrival) board.creatures.push(arrival)
  const out = read()
  if (arrival) board.creatures.pop()
  if (bloom) board.lotuses.pop()
  delete cell.tile
  return out
}

function bestPair(board: PondBoard, tiles: Tile[], owner: Record<Pattern, CreatureId>, w: Weights): number {
  if (emptyCells(board).length < 2) return bestPlacement(board, tiles, owner, w)
  let best = -Infinity
  for (const tile of tiles) {
    const rest = tiles.filter((t) => t !== tile)
    const first = emptyCells(board).map((c) => ({ hex: c.hex, value: tryPlace(board, tile, c.hex, owner, () => evaluate(board, owner, w)) })).toSorted((x, y) => y.value - x.value).slice(0, 6)
    for (const c of first) best = Math.max(best, tryPlace(board, tile, c.hex, owner, () => bestPlacement(board, rest, owner, w)))
  }
  return best
}

function bestPlacement(board: PondBoard, tiles: Tile[], owner: Record<Pattern, CreatureId>, w: Weights): number {
  let best = -Infinity
  for (const tile of tiles) for (const c of emptyCells(board)) best = Math.max(best, tryPlace(board, tile, c.hex, owner, () => evaluate(board, owner, w)))
  return best
}

export function chooseStones(offer: StoneType[], level: BotLevel, rand: () => number): StoneType[] {
  if (level === 'easy') return shuffle(offer, rand).slice(0, 3)
  return offer.toSorted((a, b) => STONE_EASE[b] * STONES[b].both - STONE_EASE[a] * STONES[a].both).slice(0, 3)
}

function pick<T>(scored: { item: T; value: number }[], share: number, rand: () => number): T {
  const sorted = scored.toSorted((a, b) => b.value - a.value)
  if (share <= 0) return sorted[0]!.item
  const top = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * share)))
  return top[Math.floor(rand() * top.length)]!.item
}

export function choosePlacement(s: GameState, p: PlayerState, level: BotLevel, rand: () => number): Action {
  const w = WEIGHTS[level]
  const board = structuredClone(p.board)
  const scored = p.hand.flatMap((tile) =>
    emptyCells(board).map((c) => ({ item: { tile, hex: c.hex }, value: tryPlace(board, tile, c.hex, s.patternOwner, () => evaluate(board, s.patternOwner, w)) })),
  )
  if (w.look > 0 && emptyCells(board).length > 1) {
    const top = scored.toSorted((a, b) => b.value - a.value).slice(0, 6)
    for (const m of top) {
      const rest = [...p.hand.filter((t) => t.id !== m.item.tile.id), ...s.market]
      const next = tryPlace(board, m.item.tile, m.item.hex, s.patternOwner, () => bestPlacement(board, rest, s.patternOwner, w))
      m.value += w.look * (next - m.value)
    }
  }
  const choice = pick(scored, w.topShare, rand)
  return { type: 'PLACE_TILE', playerId: p.id, tileId: choice.tile.id, hex: choice.hex }
}

export function chooseTake(s: GameState, p: PlayerState, level: BotLevel, rand: () => number): Action {
  const w = WEIGHTS[level]
  if (level === 'easy') return { type: 'TAKE_MARKET', playerId: p.id, index: Math.floor(rand() * s.market.length) }
  const board = structuredClone(p.board)
  const scored = s.market.map((tile, index) => ({ item: index, value: (1 - w.takeLook) * bestPlacement(board, [...p.hand, tile], s.patternOwner, w) + (w.takeLook > 0 ? w.takeLook * bestPair(board, [...p.hand, tile], s.patternOwner, w) : 0) }))
  return { type: 'TAKE_MARKET', playerId: p.id, index: pick(scored, 0, rand) }
}

export function chooseBotAction(s: GameState, playerId: string, rand: () => number): Action | null {
  const p = s.players.find((x) => x.id === playerId)
  if (!p || p.kind !== 'bot') return null
  const level = p.botLevel ?? 'medium'
  if (s.phase === 'stones') return p.board.stones.length ? null : { type: 'CHOOSE_STONES', playerId, stones: chooseStones(p.stoneChoice, level, rand) }
  if (s.players[s.current]!.id !== playerId) return null
  if (s.phase === 'place') return choosePlacement(s, p, level, rand)
  if (s.phase === 'take') return chooseTake(s, p, level, rand)
  return null
}
