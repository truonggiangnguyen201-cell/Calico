import type { Action, GameEvent, LobbyState, PublicState, Sticker } from '@aosen/engine'
import { create } from 'zustand'

export interface Session {
  kind: 'local' | 'online'
  send: (a: Action) => void
  sticker: (k: Sticker) => void
  rematch: () => void
  leave: () => void
}

export type Screen = 'menu' | 'solo' | 'friends' | 'room' | 'game'

export interface Prefs { symbols: boolean; fast: boolean }

interface Store {
  screen: Screen
  view: PublicState | null
  me: string | null
  humans: string[]
  deadline: number | null
  away: string[]
  events: { n: number; list: GameEvent[] }
  session: Session | null
  lobby: LobbyState | null
  myId: string | null
  notice: string
  tutorial: boolean
  stickers: Record<string, { n: number; kind: Sticker }>
  prefs: Prefs
  go: (screen: Screen) => void
  receive: (view: PublicState, events: GameEvent[], extra?: Partial<Pick<Store, 'me' | 'deadline' | 'away'>>) => void
  showSticker: (id: string, kind: Sticker) => void
  setPrefs: (p: Partial<Prefs>) => void
  quit: () => void
}

const PREFS = 'ao-sen-prefs'
const loadPrefs = (): Prefs => ({ symbols: true, fast: false, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') })

export const useStore = create<Store>((set, get) => ({
  screen: 'menu',
  view: null,
  me: null,
  humans: [],
  deadline: null,
  away: [],
  events: { n: 0, list: [] },
  session: null,
  lobby: null,
  myId: null,
  notice: '',
  tutorial: false,
  stickers: {},
  prefs: loadPrefs(),
  go: (screen) => set({ screen, notice: '' }),
  receive: (view, list, extra) => set((s) => ({ view, events: { n: s.events.n + 1, list }, ...extra })),
  showSticker: (id, kind) => set((s) => ({ stickers: { ...s.stickers, [id]: { n: (s.stickers[id]?.n ?? 0) + 1, kind } } })),
  setPrefs: (p) => {
    const prefs = { ...get().prefs, ...p }
    localStorage.setItem(PREFS, JSON.stringify(prefs))
    set({ prefs })
  },
  quit: () => {
    get().session?.leave()
    set({ session: null, view: null, me: null, humans: [], screen: 'menu', tutorial: false, lobby: null, deadline: null, away: [], stickers: {} })
  },
}))
