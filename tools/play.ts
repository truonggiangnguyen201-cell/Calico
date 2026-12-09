import { applyAction, chooseBotAction, createGame, finalScores, mulberry32 } from '../packages/engine/src/index.ts'
import type { BotLevel, GameState, ScoreBreakdown } from '../packages/engine/src/index.ts'

export interface Played { state: GameState; scores: ScoreBreakdown[]; slowestMs: number }

export function playBots(levels: BotLevel[], seed: number, first = 0, wind = false): Played {
  let s = createGame({
    seats: levels.map((botLevel, i) => ({ id: `${botLevel}#${i}`, name: botLevel, kind: 'bot', botLevel, avatar: 'frog' })),
    options: { wind, turnSeconds: null },
    firstPlayer: first,
  }, seed)
  const rand = mulberry32(seed ^ 0x5bd1e995)
  let slowestMs = 0
  while (s.phase !== 'ended') {
    const id = s.phase === 'stones' ? s.players.find((p) => p.board.stones.length === 0)!.id : s.players[s.current]!.id
    const t = performance.now()
    const action = chooseBotAction(s, id, rand)!
    slowestMs = Math.max(slowestMs, performance.now() - t)
    s = applyAction(s, action).state
  }
  return { state: s, scores: finalScores(s), slowestMs }
}
