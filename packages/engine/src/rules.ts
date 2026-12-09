import { BOARD_COUNT, TIERS, TILES_PER_POND, boardCells } from './data.ts'
import { key } from './hex.ts'
import { mulberry32, shuffle } from './rng.ts'
import { emptyCells, findArrival, findBloom, scoreBoard } from './scoring.ts'
import { COLORS, PATTERNS, STONE_TYPES } from './types.ts'
import type { Action, CreatureId, GameConfig, GameEvent, GameState, Pattern, PlayerState, ScoreBreakdown, StoneType, Tile } from './types.ts'

export class IllegalAction extends Error {}

export const STONE_OFFER = 4

export function stoneOffer(seed: number, playerIndex: number): StoneType[] {
  return shuffle(STONE_TYPES, mulberry32(seed ^ (0x9e3779b9 * (playerIndex + 1)))).slice(0, STONE_OFFER)
}

export function createGame(config: GameConfig, seed: number): GameState {
  const rand = mulberry32(seed)
  const tiles: Tile[] = COLORS.flatMap((color) => PATTERNS.flatMap((pattern) => [0, 1, 2].map((n) => ({ id: `${color}-${pattern}-${n}`, color, pattern }))))
  const bag = shuffle(tiles, rand)
  const creatures: CreatureId[] = (['easy', 'medium', 'hard'] as const).map((t) => TIERS[t][Math.floor(rand() * TIERS[t].length)]!)
  const patterns = shuffle(PATTERNS, rand)
  const patternOwner = Object.fromEntries(patterns.map((p, i) => [p, creatures[Math.floor(i / 2)]!])) as Record<Pattern, CreatureId>
  const boards = shuffle(Array.from({ length: BOARD_COUNT }, (_, i) => i), rand)
  const players: PlayerState[] = config.seats.map((seat, i) => ({
    ...seat,
    board: { boardId: boards[i]!, cells: boardCells(boards[i]!), stones: [], lotuses: [], creatures: [] },
    hand: [bag.pop()!, bag.pop()!],
    stoneChoice: stoneOffer(seed, i),
    placed: 0,
    windUsed: false,
  }))
  const market = [bag.pop()!, bag.pop()!, bag.pop()!]
  const current = config.firstPlayer ?? Math.floor(rand() * players.length)
  return { seed, bag, market, players, current, phase: 'stones', creatures, patternOwner, options: config.options, turn: 0, log: [] }
}

const playerIndex = (s: GameState, id: string): number => {
  const i = s.players.findIndex((p) => p.id === id)
  if (i < 0) throw new IllegalAction(`unknown player ${id}`)
  return i
}

function requireTurn(s: GameState, id: string, phase: GameState['phase']): number {
  const i = playerIndex(s, id)
  if (s.phase !== phase) throw new IllegalAction(`phase is ${s.phase}, not ${phase}`)
  if (i !== s.current) throw new IllegalAction(`not ${id}'s turn`)
  return i
}

export function ranking(scores: ScoreBreakdown[]): string[] {
  return scores.toSorted((a, b) => b.total - a.total || b.lotusCount - a.lotusCount).map((s) => s.playerId)
}

export const finalScoresOf = (players: Pick<PlayerState, 'id' | 'board'>[]): ScoreBreakdown[] => players.map((p) => scoreBoard(p.board, p.id))
export const finalScores = (s: GameState): ScoreBreakdown[] => finalScoresOf(s.players)

function nextTurn(s: GameState, events: GameEvent[]): void {
  s.current = (s.current + 1) % s.players.length
  if (s.players.every((p) => p.placed === TILES_PER_POND)) {
    s.phase = 'ended'
    const scores = finalScores(s)
    events.push({ type: 'GAME_ENDED', scores, ranking: ranking(scores) })
    return
  }
  s.phase = 'place'
  s.turn += 1
  events.push({ type: 'TURN', playerId: s.players[s.current]!.id, turn: s.turn })
}

export function applyAction(state: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const s = structuredClone(state)
  const events: GameEvent[] = []
  switch (action.type) {
    case 'CHOOSE_STONES': {
      const p = s.players[playerIndex(s, action.playerId)]!
      if (s.phase !== 'stones' || p.board.stones.length > 0) throw new IllegalAction('stones already chosen')
      const picks = action.stones
      if (picks.length !== 3 || new Set(picks).size !== 3 || !picks.every((x) => p.stoneChoice.includes(x))) throw new IllegalAction('pick 3 different offered stones')
      p.board.stones = [...picks]
      if (s.players.every((x) => x.board.stones.length === 3)) {
        s.phase = 'place'
        s.turn = 1
        events.push({ type: 'TURN', playerId: s.players[s.current]!.id, turn: 1 })
      }
      break
    }
    case 'PLACE_TILE': {
      const p = s.players[requireTurn(s, action.playerId, 'place')]!
      const tile = p.hand.find((t) => t.id === action.tileId)
      const cell = p.board.cells[key(action.hex)]
      if (!tile) throw new IllegalAction('tile not in hand')
      if (!cell || cell.kind !== 'empty' || cell.tile) throw new IllegalAction('cell not free')
      cell.tile = tile
      p.hand = p.hand.filter((t) => t.id !== tile.id)
      p.placed += 1
      events.push({ type: 'TILE_PLACED', playerId: p.id, tile, hex: cell.hex })
      const bloom = findBloom(p.board, cell.hex)
      if (bloom) {
        p.board.lotuses.push(bloom)
        events.push({ type: 'LOTUS_BLOOMED', playerId: p.id, ...bloom })
      }
      const arrival = findArrival(p.board, cell.hex, s.patternOwner)
      if (arrival) {
        p.board.creatures.push(arrival)
        events.push({ type: 'CREATURE_ARRIVED', playerId: p.id, ...arrival })
      }
      if (p.placed === TILES_PER_POND) nextTurn(s, events)
      else s.phase = 'take'
      break
    }
    case 'USE_WIND': {
      const p = s.players[requireTurn(s, action.playerId, 'take')]!
      if (!canWind(s, p)) throw new IllegalAction('wind not available')
      p.windUsed = true
      s.market = [s.bag.pop()!, s.bag.pop()!, s.bag.pop()!]
      events.push({ type: 'WIND', playerId: p.id })
      break
    }
    case 'TAKE_MARKET': {
      const p = s.players[requireTurn(s, action.playerId, 'take')]!
      const tile = s.market[action.index]
      if (!tile) throw new IllegalAction('no tile there')
      p.hand.push(tile)
      const refill = s.bag.pop()
      s.market = s.market.flatMap((t, i) => (i !== action.index ? [t] : refill ? [refill] : []))
      events.push({ type: 'MARKET_TAKEN', playerId: p.id, tile, index: action.index })
      nextTurn(s, events)
      break
    }
  }
  s.log.push(...events)
  return { state: s, events }
}

export const canWind = (s: GameState, p: PlayerState): boolean => s.options.wind && !p.windUsed && s.bag.length >= 3

export function legalActions(s: GameState, playerId?: string): Action[] {
  if (s.phase === 'ended') return []
  if (s.phase === 'stones') return []
  const p = s.players[s.current]!
  if (playerId && playerId !== p.id) return []
  if (s.phase === 'place') {
    const cells = emptyCells(p.board)
    return p.hand.flatMap((t) => cells.map((c) => ({ type: 'PLACE_TILE' as const, playerId: p.id, tileId: t.id, hex: c.hex })))
  }
  const takes: Action[] = s.market.map((_, index) => ({ type: 'TAKE_MARKET', playerId: p.id, index }))
  return canWind(s, p) ? [...takes, { type: 'USE_WIND', playerId: p.id }] : takes
}

export const currentPlayer = (s: GameState): PlayerState => s.players[s.current]!
