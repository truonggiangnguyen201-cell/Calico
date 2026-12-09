import { describe, expect, it } from 'vitest'
import { IllegalAction, TILES_PER_POND, applyAction, chooseBotAction, createGame, legalActions, mulberry32, publicView } from '../src/index.ts'
import type { Action, GameConfig, GameState } from '../src/index.ts'

const config = (n: number, wind = false): GameConfig => ({
  seats: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, kind: 'human' as const, avatar: 'frog' })),
  options: { wind, turnSeconds: null },
})

function chooseAll(s: GameState): GameState {
  for (const p of s.players) s = applyAction(s, { type: 'CHOOSE_STONES', playerId: p.id, stones: p.stoneChoice.slice(0, 3) }).state
  return s
}

function playRandom(s: GameState, rand: () => number, preferWind: boolean): { state: GameState; turns: Record<string, number> } {
  const turns: Record<string, number> = {}
  while (s.phase !== 'ended') {
    const acts = legalActions(s)
    const wind = acts.find((a) => a.type === 'USE_WIND')
    const a: Action = preferWind && wind ? wind : acts.filter((x) => x.type !== 'USE_WIND')[Math.floor(rand() * acts.filter((x) => x.type !== 'USE_WIND').length)]!
    if (a.type === 'PLACE_TILE') turns[a.playerId] = (turns[a.playerId] ?? 0) + 1
    s = applyAction(s, a).state
  }
  return { state: s, turns }
}

describe('game flow', () => {
  it('ends after exactly 22 placements per player, with every pond full', () => {
    for (const n of [1, 2, 3, 4]) {
      const { state, turns } = playRandom(chooseAll(createGame(config(n), 42 + n)), mulberry32(n), false)
      expect(Object.values(turns)).toEqual(Array(n).fill(TILES_PER_POND))
      expect(state.players.every((p) => Object.values(p.board.cells).every((c) => c.kind !== 'empty' || c.tile))).toBe(true)
      expect(state.log.at(-1)?.type).toBe('GAME_ENDED')
    }
  })
  it('never runs the bag dry with 4 players who all use the wind', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { state } = playRandom(chooseAll(createGame(config(4, true), seed)), mulberry32(seed), true)
      expect(state.players.every((p) => p.windUsed)).toBe(true)
      expect(state.phase).toBe('ended')
    }
  })
  it('keeps two leaves in hand at the start of every turn but the last', () => {
    let s = chooseAll(createGame(config(2), 7))
    const rand = mulberry32(7)
    while (s.phase !== 'ended') {
      const p = s.players[s.current]!
      if (s.phase === 'place') expect(p.hand).toHaveLength(2)
      const acts = legalActions(s)
      s = applyAction(s, acts[Math.floor(rand() * acts.length)]!).state
    }
  })
  it('lets nobody act out of turn or place on a stone', () => {
    const s = chooseAll(createGame(config(2), 3))
    const other = s.players[(s.current + 1) % 2]!
    expect(() => applyAction(s, { type: 'PLACE_TILE', playerId: other.id, tileId: other.hand[0]!.id, hex: { q: 0, r: 3 } })).toThrow(IllegalAction)
    const me = s.players[s.current]!
    const stone = Object.values(me.board.cells).find((c) => c.kind === 'stone')!
    expect(() => applyAction(s, { type: 'PLACE_TILE', playerId: me.id, tileId: me.hand[0]!.id, hex: stone.hex })).toThrow(IllegalAction)
  })
  it('replays the same game from the same seed', () => {
    const a = playRandom(chooseAll(createGame(config(3), 99)), mulberry32(1), false).state
    const b = playRandom(chooseAll(createGame(config(3), 99)), mulberry32(1), false).state
    expect(a.log).toEqual(b.log)
  })
  it('gives each pattern to exactly one of the 3 creatures, two patterns each', () => {
    const s = createGame(config(2), 5)
    const counts = s.creatures.map((c) => Object.values(s.patternOwner).filter((x) => x === c).length)
    expect(counts).toEqual([2, 2, 2])
  })
  it('hides the bag and the seed from the public view', () => {
    const v = publicView(createGame(config(2), 5)) as Record<string, unknown>
    expect([v.bag, v.seed, v.bagCount]).toEqual([undefined, undefined, 108 - 4 - 3])
  })
  it('lets a bot finish a whole game with legal moves only', () => {
    const cfg: GameConfig = { seats: (['easy', 'medium', 'hard'] as const).map((botLevel, i) => ({ id: `b${i}`, name: botLevel, kind: 'bot' as const, botLevel, avatar: 'frog' })), options: { wind: true, turnSeconds: null } }
    let s = createGame(cfg, 11)
    const rand = mulberry32(11)
    while (s.phase !== 'ended') {
      const id = s.phase === 'stones' ? s.players.find((p) => p.board.stones.length === 0)!.id : s.players[s.current]!.id
      s = applyAction(s, chooseBotAction(s, id, rand)!).state
    }
    expect(s.players.every((p) => p.placed === TILES_PER_POND)).toBe(true)
  }, 60_000)
})
