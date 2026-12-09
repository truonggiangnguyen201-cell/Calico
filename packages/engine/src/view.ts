import type { GameState } from './types.ts'

export type PublicState = Omit<GameState, 'bag' | 'seed'> & { bagCount: number }

export function publicView(s: GameState): PublicState {
  const { bag, seed: _seed, ...rest } = s
  return { ...rest, bagCount: bag.length }
}
