export const COLORS = ['pink', 'teal', 'yellow', 'purple', 'orange', 'green'] as const
export const PATTERNS = ['wave', 'dew', 'vein', 'blossom', 'cloud', 'scale'] as const
export type Color = (typeof COLORS)[number]
export type Pattern = (typeof PATTERNS)[number]

export interface Tile { id: string; color: Color; pattern: Pattern }
export interface Hex { q: number; r: number }
export type HexKey = `${number},${number}`

export type CellKind = 'border' | 'stone' | 'empty'
export interface Cell { hex: Hex; kind: CellKind; tile?: Tile; slot?: number }

export const STONE_TYPES = ['sixDiff', 'fourTwo', 'threeThree', 'twoTwoTwo', 'threeTwoOne', 'twoTwoOneOne'] as const
export type StoneType = (typeof STONE_TYPES)[number]
export interface StoneDef { id: StoneType; counts: number[]; one: number; both: number }

export const CREATURE_IDS = ['frog', 'snail', 'crab', 'dragonfly', 'perch', 'duck', 'heron', 'turtle', 'koi', 'goldCarp'] as const
export type CreatureId = (typeof CREATURE_IDS)[number]
export type Tier = 'easy' | 'medium' | 'hard'
export type CreatureRule = { kind: 'minSize'; size: number } | { kind: 'shape'; shape: Hex[] }
export interface CreatureDef { id: CreatureId; tier: Tier; points: number; rule: CreatureRule }

export interface Lotus { color: Color; tileIds: string[] }
export interface Arrival { creature: CreatureId; tileIds: string[] }

export interface PondBoard {
  boardId: number
  cells: Record<HexKey, Cell>
  stones: StoneType[]
  lotuses: Lotus[]
  creatures: Arrival[]
}

export type BotLevel = 'easy' | 'medium' | 'hard'
export interface PlayerState {
  id: string
  name: string
  kind: 'human' | 'bot'
  botLevel?: BotLevel
  avatar: string
  board: PondBoard
  hand: Tile[]
  stoneChoice: StoneType[]
  placed: number
  windUsed: boolean
}

export type Phase = 'stones' | 'place' | 'take' | 'ended'
export interface GameOptions { wind: boolean; turnSeconds: number | null }

export interface GameState {
  seed: number
  bag: Tile[]
  market: Tile[]
  players: PlayerState[]
  current: number
  phase: Phase
  creatures: CreatureId[]
  patternOwner: Record<Pattern, CreatureId>
  options: GameOptions
  turn: number
  log: GameEvent[]
}

export interface SeatConfig { id: string; name: string; kind: 'human' | 'bot'; botLevel?: BotLevel; avatar: string }
export interface GameConfig { seats: SeatConfig[]; options: GameOptions; firstPlayer?: number }

export type Action =
  | { type: 'CHOOSE_STONES'; playerId: string; stones: StoneType[] }
  | { type: 'PLACE_TILE'; playerId: string; tileId: string; hex: Hex }
  | { type: 'USE_WIND'; playerId: string }
  | { type: 'TAKE_MARKET'; playerId: string; index: number }

export interface ScoreBreakdown {
  playerId: string
  lotus: number
  rainbow: number
  creatures: number
  stones: number
  stoneDetail: { stone: StoneType; points: number; color: boolean; pattern: boolean }[]
  total: number
  lotusCount: number
}

export type GameEvent =
  | { type: 'TILE_PLACED'; playerId: string; tile: Tile; hex: Hex }
  | { type: 'LOTUS_BLOOMED'; playerId: string; color: Color; tileIds: string[] }
  | { type: 'CREATURE_ARRIVED'; playerId: string; creature: CreatureId; tileIds: string[] }
  | { type: 'MARKET_TAKEN'; playerId: string; tile: Tile; index: number }
  | { type: 'WIND'; playerId: string }
  | { type: 'TURN'; playerId: string; turn: number }
  | { type: 'GAME_ENDED'; scores: ScoreBreakdown[]; ranking: string[] }
