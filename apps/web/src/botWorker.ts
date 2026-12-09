import { chooseBotAction, mulberry32 } from '@aosen/engine'
import type { GameState } from '@aosen/engine'

self.onmessage = (e: MessageEvent<{ id: number; state: GameState; playerId: string; seed: number }>) => {
  const { id, state, playerId, seed } = e.data
  postMessage({ id, action: chooseBotAction(state, playerId, mulberry32(seed)) })
}
