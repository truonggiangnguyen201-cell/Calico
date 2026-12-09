import { randomInt } from 'node:crypto'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CloseCode, Room, Server } from 'colyseus'
import type { Client } from 'colyseus'
import express from 'express'
import {
  AVATARS, IllegalAction, RECONNECT_SECONDS, ROOM_CODE_LENGTH, STICKERS, STONE_TYPES, TURN_SECONDS,
  applyAction, chooseBotAction, createGame, publicView,
} from '@aosen/engine'
import type { Action, Avatar, BotLevel, GameState, Guest, LobbyState, RoomConfig, SeatConfig, StateMessage, StoneType, Sticker } from '@aosen/engine'

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const MAX_SEATS = 4
const LEVELS: BotLevel[] = ['easy', 'medium', 'hard']
const BOTS: Record<BotLevel, { name: string; avatar: Avatar }> = {
  easy: { name: 'Bé Tí', avatar: 'frog' },
  medium: { name: 'Cô Lành', avatar: 'duck' },
  hard: { name: 'Ông Đồ', avatar: 'turtle' },
}

const record = (x: unknown): Record<string, unknown> => (typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {})
const unwrap = (raw: unknown, key: string): unknown => record(raw)[key] ?? raw
const isInt = (x: unknown): x is number => Number.isInteger(x)
const isLevel = (x: unknown): x is BotLevel => LEVELS.includes(x as BotLevel)
const isStone = (x: unknown): x is StoneType => STONE_TYPES.includes(x as StoneType)
const isAvatar = (x: unknown): x is Avatar => AVATARS.includes(x as Avatar)
const isSticker = (x: unknown): x is Sticker => STICKERS.includes(x as Sticker)
const cryptoRandom = (): number => randomInt(2 ** 32) / 2 ** 32
const botDelay = (): number => {
  const fixed = process.env.BOT_DELAY_MS
  return fixed !== undefined && fixed !== '' && Number.isFinite(Number(fixed)) ? Math.max(0, Number(fixed)) : randomInt(700, 1101)
}

const clockKey = (s: GameState): string => (s.phase === 'stones' ? 'stones' : `${s.turn}/${s.phase}/${s.current}`)

function parseAction(raw: unknown, playerId: string): Action | null {
  const m = record(unwrap(raw, 'action'))
  switch (m.type) {
    case 'CHOOSE_STONES':
      return Array.isArray(m.stones) && m.stones.every(isStone) ? { type: 'CHOOSE_STONES', playerId, stones: m.stones } : null
    case 'PLACE_TILE': {
      const hex = record(m.hex)
      return typeof m.tileId === 'string' && isInt(hex.q) && isInt(hex.r) ? { type: 'PLACE_TILE', playerId, tileId: m.tileId, hex: { q: hex.q, r: hex.r } } : null
    }
    case 'USE_WIND':
      return { type: 'USE_WIND', playerId }
    case 'TAKE_MARKET':
      return isInt(m.index) ? { type: 'TAKE_MARKET', playerId, index: m.index } : null
    default:
      return null
  }
}

class PondRoom extends Room {
  maxClients = MAX_SEATS
  maxMessagesPerSecond = 20
  private guests: Guest[] = []
  private hostId = ''
  private config: RoomConfig = { seats: 2, bots: ['medium'], wind: false, turnSeconds: null }
  private game: GameState | null = null
  private auto = new Set<string>()
  private deadline: number | null = null
  private deadlineKey = ''
  private botTimer: ReturnType<typeof setTimeout> | undefined
  private turnTimer: ReturnType<typeof setTimeout> | undefined
  private lastSticker = new Map<string, number>()
  private keys = new Map<string, string>()
  private seatOf = new Map<string, string>()

  private seat(c: Client): string {
    return this.seatOf.get(c.sessionId) ?? c.sessionId
  }

  onCreate(): void {
    this.roomId = Array.from({ length: ROOM_CODE_LENGTH }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('')
    void this.setPrivate(true)
    this.onMessage('config', (c: Client, raw: unknown) => {
      if (this.seat(c) !== this.hostId || this.game) return
      const config = this.parseConfig(raw)
      if (!config) return
      this.config = config
      this.fit()
      this.sendLobby()
    })
    this.onMessage('start', (c: Client) => {
      if (this.seat(c) === this.hostId && !this.game) this.begin()
    })
    this.onMessage('rematch', (c: Client) => {
      if (this.seat(c) === this.hostId && this.game?.phase === 'ended') this.begin()
    })
    this.onMessage('act', (c: Client, raw: unknown) => {
      const g = this.game
      if (!g || !g.players.some((p) => p.id === this.seat(c))) return
      const action = parseAction(raw, this.seat(c))
      if (action && this.apply(action)) this.commit()
    })
    this.onMessage('sticker', (c: Client, raw: unknown) => {
      const kind = record(raw).kind
      const now = Date.now()
      if (!isSticker(kind) || now - (this.lastSticker.get(this.seat(c)) ?? 0) < 1000) return
      this.lastSticker.set(this.seat(c), now)
      this.broadcast('sticker', { id: this.seat(c), kind })
    })
  }

  onJoin(c: Client, raw: unknown): void {
    const o = record(raw)
    if (this.game) return this.rejoin(c, o.key)
    if (this.guests.length >= MAX_SEATS) throw new Error('room is full')
    const name = typeof o.name === 'string' ? o.name.trim() : ''
    if (name.length < 1 || name.length > 16) throw new Error('name must be 1-16 characters')
    if (!isAvatar(o.avatar)) throw new Error('unknown avatar')
    const taken = new Set(this.guests.map((g) => g.avatar))
    const avatar = taken.has(o.avatar) ? (AVATARS.find((a) => !taken.has(a)) ?? o.avatar) : o.avatar
    this.guests.push({ id: this.seat(c), name, avatar, online: true })
    if (typeof o.key === 'string' && o.key.length >= 16) this.keys.set(this.seat(c), o.key)
    this.hostId ||= this.seat(c)
    this.fit()
    this.sendLobby()
  }

  private rejoin(c: Client, key: unknown): void {
    const id = [...this.keys].find(([seat, k]) => k === key && this.auto.has(seat))?.[0]
    if (!id) throw new Error('game already started')
    this.seatOf.set(c.sessionId, id)
    this.auto.delete(id)
    this.hostId ||= id
    this.setOnline(id, true)
    this.clock.setTimeout(() => {
      this.sendLobby()
      this.commit()
    }, 100)
  }

  onDrop(c: Client): void {
    this.setOnline(this.seat(c), false)
    this.allowReconnection(c, RECONNECT_SECONDS).catch(() => {})
  }

  onReconnect(c: Client): void {
    if (!this.guests.some((g) => g.id === this.seat(c))) {
      c.leave(CloseCode.CONSENTED)
      return
    }
    this.hostId ||= this.seat(c)
    this.setOnline(this.seat(c), true)
  }

  onLeave(c: Client): void {
    if (this.game) {
      this.setOnline(this.seat(c), false, false)
      this.auto.add(this.seat(c))
    } else {
      this.guests = this.guests.filter((g) => g.id !== this.seat(c))
      this.fit()
    }
    if (this.hostId === this.seat(c)) this.hostId = this.guests.find((g) => g.online)?.id ?? ''
    this.sendLobby()
    if (this.game) this.commit()
  }

  onDispose(): void {
    clearTimeout(this.botTimer)
    clearTimeout(this.turnTimer)
  }

  private setOnline(id: string, online: boolean, notify = true): void {
    const g = this.guests.find((x) => x.id === id)
    if (g) g.online = online
    if (!notify) return
    this.sendLobby()
    if (this.game) this.commit()
  }

  private parseConfig(raw: unknown): RoomConfig | null {
    const m = record(unwrap(raw, 'config'))
    const { seats, bots, wind, turnSeconds } = m
    if (!isInt(seats) || seats < 2 || seats > MAX_SEATS) return null
    if (!Array.isArray(bots) || !bots.every(isLevel)) return null
    if (typeof wind !== 'boolean') return null
    if (!(TURN_SECONDS as readonly unknown[]).includes(turnSeconds)) return null
    const total = this.guests.length + bots.length
    if (total < 2 || total > MAX_SEATS) return null
    return { seats, bots, wind, turnSeconds: turnSeconds as RoomConfig['turnSeconds'] }
  }

  private fit(): void {
    const humans = this.guests.length
    const seats = Math.min(MAX_SEATS, Math.max(this.config.seats, humans, 2))
    const bots = Array.from({ length: seats - humans }, (_, i) => this.config.bots[i] ?? 'medium')
    this.config = { ...this.config, seats, bots }
  }

  private begin(): void {
    this.guests = this.guests.filter((g) => g.online)
    if (!this.guests.some((g) => g.id === this.hostId)) this.hostId = this.guests[0]?.id ?? ''
    this.fit()
    const seats: SeatConfig[] = [
      ...this.guests.map((g): SeatConfig => ({ id: g.id, name: g.name, kind: 'human', avatar: g.avatar })),
      ...this.config.bots.map((level, i): SeatConfig => ({ id: `bot${i}`, name: BOTS[level].name, kind: 'bot', botLevel: level, avatar: BOTS[level].avatar })),
    ]
    this.auto.clear()
    this.game = createGame({ seats, options: { wind: this.config.wind, turnSeconds: this.config.turnSeconds } }, randomInt(2 ** 32))
    this.deadlineKey = ''
    this.sendLobby()
    this.commit()
  }

  private apply(action: Action): boolean {
    try {
      this.game = applyAction(this.game!, action).state
      return true
    } catch (e) {
      if (e instanceof IllegalAction) return false
      throw e
    }
  }

  private playAsBot(id: string): void {
    const s = this.game!
    const seat = s.players.find((p) => p.id === id)!
    const view: GameState = seat.kind === 'bot' ? s : { ...s, players: s.players.map((p) => (p.id === id ? { ...p, kind: 'bot', botLevel: 'medium' } : p)) }
    const action = chooseBotAction(view, id, cryptoRandom)
    if (action) this.apply(action)
  }

  private serverSeats(s: GameState): string[] {
    const played = (id: string, kind: string): boolean => kind === 'bot' || this.auto.has(id)
    if (s.phase === 'stones') return s.players.filter((p) => p.board.stones.length === 0 && played(p.id, p.kind)).map((p) => p.id)
    const cur = s.players[s.current]!
    return s.phase !== 'ended' && played(cur.id, cur.kind) ? [cur.id] : []
  }

  private pump(): void {
    clearTimeout(this.botTimer)
    clearTimeout(this.turnTimer)
    const s = this.game
    if (!s || s.phase === 'ended') {
      this.deadline = null
      this.deadlineKey = ''
      return
    }
    const key = clockKey(s)
    const waiting = this.waitingHumans(s)
    if (waiting.length > 0 && s.options.turnSeconds) {
      if (this.deadline === null || this.deadlineKey !== key) {
        this.deadline = Date.now() + s.options.turnSeconds * 1000
        this.deadlineKey = key
      }
      if (waiting.some((id) => this.guests.find((g) => g.id === id)?.online)) this.turnTimer = setTimeout(() => this.expire(key), Math.max(0, this.deadline - Date.now()))
    } else {
      this.deadline = null
      this.deadlineKey = ''
    }
    if (this.serverSeats(s).length > 0) this.botTimer = setTimeout(() => this.runBots(), botDelay())
  }

  private runBots(): void {
    const s = this.game
    if (!s) return
    for (const id of this.serverSeats(s)) this.playAsBot(id)
    this.commit()
  }

  private waitingHumans(s: GameState): string[] {
    const human = (p: GameState['players'][number]): boolean => p.kind === 'human' && !this.auto.has(p.id)
    if (s.phase === 'stones') return s.players.filter((p) => human(p) && p.board.stones.length === 0).map((p) => p.id)
    const cur = s.players[s.current]!
    return s.phase !== 'ended' && human(cur) ? [cur.id] : []
  }

  private expire(key: string): void {
    const s = this.game
    if (!s || clockKey(s) !== key) return
    for (const id of this.waitingHumans(s)) this.playAsBot(id)
    this.commit()
  }

  private awayIds(): string[] {
    return this.guests.filter((g) => !g.online).map((g) => g.id)
  }

  private commit(): void {
    this.pump()
    const g = this.game
    if (!g) return
    const view = publicView(g)
    const away = this.awayIds()
    for (const c of this.clients) {
      const message: StateMessage = { view, me: this.seat(c), deadline: this.deadline, away }
      c.send('state', message)
    }
  }

  private sendLobby(): void {
    const lobby: LobbyState = { code: this.roomId, hostId: this.hostId, guests: this.guests, config: this.config, started: this.game !== null }
    this.broadcast('lobby', lobby)
  }
}

const port = Number(process.env.PORT ?? 2577)
const dist = process.env.WEB_DIST ?? fileURLToPath(new URL('../../web/dist', import.meta.url))
const indexHtml = `${dist}/index.html`
const server = new Server({
  express: (app) => {
    app.get('/healthz', (_req, res) => { res.send('ok') })
    app.use(express.static(dist))
    app.use((req, res, next) => {
      if (req.method === 'GET' && req.accepts('html') && existsSync(indexHtml)) res.sendFile(indexHtml)
      else next()
    })
  },
})
server.define('pond', PondRoom)
await server.listen(port)
console.log(`Ao Sen server on port ${port}`)
