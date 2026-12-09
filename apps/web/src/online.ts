import { Client, type Room } from '@colyseus/sdk'
import type { JoinOptions, LobbyState, RoomConfig, StateMessage, Sticker } from '@aosen/engine'
import { useStore } from './store.ts'

const SERVER = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:2577` : location.origin)
const TOKEN = 'ao-sen-seat'
const SEAT = 'ao-sen-seat-key'
const client = new Client(SERVER)
let room: Room | null = null
let prevEvents = -1

function attach(r: Room): void {
  room = r
  prevEvents = -1
  Object.assign(r.reconnection, { minUptime: 0, maxDelay: 2000, maxRetries: 25 })
  sessionStorage.setItem(TOKEN, r.reconnectionToken)
  const key = (sessionStorage.getItem(SEAT) ?? '').split(' ').pop()
  if (key) sessionStorage.setItem(SEAT, `${r.roomId} ${key}`)
  useStore.setState({ myId: r.sessionId, notice: '' })
  r.onMessage('lobby', (lobby: LobbyState) => {
    if (room !== r) return
    useStore.setState({ lobby, ...(lobby.started ? {} : { screen: 'room' as const }) })
  })
  r.onMessage('state', (m: StateMessage) => {
    if (room !== r) return
    const s = useStore.getState()
    if (s.screen !== 'game')
      useStore.setState({
        screen: 'game', tutorial: false, humans: [], stickers: {},
        session: {
          kind: 'online',
          send: (action) => r.connection.isOpen && r.send('act', action),
          sticker: (kind: Sticker) => r.send('sticker', { kind }),
          rematch: () => r.send('rematch'),
          leave: leaveRoom,
        },
      })
    const fresh = prevEvents < 0 ? [] : m.view.log.length < prevEvents ? m.view.log : m.view.log.slice(prevEvents)
    prevEvents = m.view.log.length
    useStore.getState().receive(m.view, fresh, { me: m.me, deadline: m.deadline, away: m.away })
  })
  r.onMessage('sticker', (m: { id: string; kind: Sticker }) => room === r && useStore.getState().showSticker(m.id, m.kind))
  r.onDrop(() => useStore.setState({ notice: 'Mất kết nối, đang nối lại…' }))
  r.onReconnect(() => {
    sessionStorage.setItem(TOKEN, r.reconnectionToken)
    useStore.setState({ notice: '' })
  })
  r.onLeave(async () => {
    if (room !== r) return
    room = null
    sessionStorage.removeItem(TOKEN)
    if (await rejoin()) return
    sessionStorage.removeItem(SEAT)
    useStore.setState({ session: null, view: null, lobby: null, screen: 'friends', notice: 'Đã rời phòng.' })
  })
}

const fail = (e: unknown, what: string) => useStore.setState({ notice: `${what}: ${e instanceof Error && e.message ? e.message : 'không kết nối được máy chủ'}` })

function withKey(opts: JoinOptions): JoinOptions {
  const key = crypto.randomUUID()
  sessionStorage.setItem(SEAT, key)
  return { ...opts, key }
}

async function rejoin(): Promise<boolean> {
  const [code, key] = (sessionStorage.getItem(SEAT) ?? '').split(' ')
  if (!code || !key) return false
  try {
    attach(await client.joinById(code, { name: '', avatar: 'frog', key }))
    return true
  } catch {
    return false
  }
}

export async function createRoom(opts: JoinOptions): Promise<void> {
  try {
    attach(await client.create('pond', withKey(opts)))
  } catch (e) {
    fail(e, 'Không tạo được phòng')
  }
}

export async function joinRoom(code: string, opts: JoinOptions): Promise<void> {
  try {
    attach(await client.joinById(code.trim().toUpperCase(), withKey(opts)))
  } catch (e) {
    fail(e, 'Không vào được phòng')
  }
}

export async function resumeRoom(): Promise<boolean> {
  const token = sessionStorage.getItem(TOKEN)
  if (token) {
    try {
      attach(await client.reconnect(token))
      return true
    } catch {
      sessionStorage.removeItem(TOKEN)
    }
  }
  return rejoin()
}

export const sendConfig = (config: RoomConfig) => room?.send('config', config)
export const startRoom = () => room?.send('start')

export function leaveRoom(): void {
  const r = room
  room = null
  sessionStorage.removeItem(TOKEN)
  sessionStorage.removeItem(SEAT)
  void r?.leave(true)
}
