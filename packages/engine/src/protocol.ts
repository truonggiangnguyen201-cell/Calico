import type { Action, BotLevel } from './types.ts'
import type { PublicState } from './view.ts'

export const STICKERS = ['happy', 'laugh', 'shock', 'think', 'sad', 'cheer'] as const
export type Sticker = (typeof STICKERS)[number]
export const AVATARS = ['frog', 'duck', 'turtle'] as const
export type Avatar = (typeof AVATARS)[number]
export const TURN_SECONDS = [null, 30, 60, 90] as const
export const RECONNECT_SECONDS = 60
export const ROOM_CODE_LENGTH = 6

export interface RoomConfig { seats: number; bots: BotLevel[]; wind: boolean; turnSeconds: number | null }
export interface Guest { id: string; name: string; avatar: Avatar; online: boolean }
export interface LobbyState { code: string; hostId: string; guests: Guest[]; config: RoomConfig; started: boolean }
export interface StateMessage { view: PublicState; me: string; deadline: number | null; away: string[] }

export type ClientMessage =
  | { type: 'config'; config: RoomConfig }
  | { type: 'start' }
  | { type: 'act'; action: Action }
  | { type: 'sticker'; kind: Sticker }
  | { type: 'rematch' }

export interface JoinOptions { name: string; avatar: Avatar; key?: string }
