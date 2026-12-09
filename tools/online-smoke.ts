import { randomInt } from 'node:crypto'
import { Client } from '@colyseus/sdk'
import { TILES_PER_POND, legalActions } from '@aosen/engine'
import type { GameState, LobbyState, RoomConfig, StateMessage } from '@aosen/engine'

const port = process.argv[2] ?? '2577'
const client = new Client(`ws://localhost:${port}`)
const failures: string[] = []
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
  if (!ok) failures.push(name)
}

async function until(label: string, ms: number, cond: () => boolean): Promise<boolean> {
  const stop = Date.now() + ms
  while (Date.now() < stop) {
    if (cond()) return true
    await sleep(15)
  }
  console.log(`FAIL timeout waiting for ${label}`)
  for (const peer of peers) {
    const v = peer.last?.view
    console.log(`  ${peer.label} me=${peer.me} states=${peer.stateCount} turn=${v?.turn} phase=${v?.phase} current=${v?.players[v.current]?.id} away=${peer.last?.away.join(',')} sentKey=${peer.sentKey}`)
  }
  failures.push(`timeout ${label}`)
  return false
}

const peers: Peer[] = []
const leaks: string[] = []
function scan(value: unknown, path: string): void {
  if (typeof value !== 'object' || value === null) return
  for (const [k, v] of Object.entries(value)) {
    if (k === 'bag' || k === 'seed') leaks.push(`${path}.${k}`)
    scan(v, `${path}.${k}`)
  }
}

interface Sticker { id: string; kind: string }
interface Peer {
  label: string
  room: Awaited<ReturnType<Client['create']>>
  me: string
  lobby: LobbyState | null
  last: StateMessage | null
  stateCount: number
  stickers: Sticker[]
  stonesSent: boolean
  sentKey: string
  playing: boolean
}

function attach(label: string, room: Peer['room'], me: string): Peer {
  const peer: Peer = { label, room, me, lobby: null, last: null, stateCount: 0, stickers: [], stonesSent: false, sentKey: '', playing: true }
  room.onMessage('*', (type: string | number, msg: unknown) => {
    scan(msg, `${label}:${String(type)}`)
    if (type === 'lobby') peer.lobby = msg as LobbyState
    else if (type === 'sticker') peer.stickers.push(msg as Sticker)
    else if (type === 'state') {
      peer.last = msg as StateMessage
      peer.stateCount += 1
      play(peer)
    }
  })
  peers.push(peer)
  return peer
}

function paced(peer: Peer, action: unknown): void {
  setTimeout(() => {
    if (peer.playing) peer.room.send('act', action)
  }, 60)
}

function play(peer: Peer): void {
  const msg = peer.last
  if (!msg || !peer.playing) return
  const { view, me } = msg
  if (view.phase === 'ended') return
  if (view.phase === 'stones') {
    const mine = view.players.find((p) => p.id === me)
    if (mine && mine.board.stones.length === 0 && !peer.stonesSent) {
      peer.stonesSent = true
      paced(peer, { type: 'CHOOSE_STONES', playerId: 'ignored', stones: mine.stoneChoice.slice(0, 3) })
    }
    return
  }
  if (view.players[view.current]?.id !== me) return
  const key = `${view.turn}/${view.phase}/${view.players[view.current]?.windUsed}`
  if (peer.sentKey === key) return
  peer.sentKey = key
  const asState = { ...view, bag: new Array(view.bagCount) } as unknown as GameState
  const options = legalActions(asState, me)
  paced(peer, options[randomInt(options.length)])
}

const config: RoomConfig = { seats: 3, bots: ['medium'], wind: true, turnSeconds: null }

const room1 = await client.create('pond', { name: 'Lan', avatar: 'frog' })
const host = attach('host', room1, room1.sessionId)
check('room code has 6 characters from the allowed alphabet', /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(room1.roomId), room1.roomId)

const badJoin = await client.joinById(room1.roomId, { name: '   ', avatar: 'frog' }).then(() => false, () => true)
check('join with a blank name is rejected', badJoin)

const room2 = await client.joinById(room1.roomId, { name: 'Minh', avatar: 'duck' })
let guest = attach('guest', room2, room2.sessionId)
await until('lobby with 2 guests', 3000, () => host.lobby?.guests.length === 2 && guest.lobby?.guests.length === 2)
check('first client is host', host.lobby?.hostId === host.me)

const configBefore = JSON.stringify(host.lobby?.config)
guest.room.send('config', config)
await sleep(150)
check('config from a non-host is ignored', JSON.stringify(host.lobby?.config) === configBefore)
host.room.send('config', { ...config, bots: ['medium', 'hard', 'easy'] })
await sleep(150)
check('config with 5 players is rejected', JSON.stringify(host.lobby?.config) === configBefore)
host.room.send('config', config)
await until('lobby config applied', 3000, () => host.lobby?.config.wind === true)
check('host config reaches both clients', JSON.stringify(guest.lobby?.config) === JSON.stringify(config), JSON.stringify(guest.lobby?.config))

host.room.send('start')
await until('first state on both clients', 5000, () => host.last !== null && guest.last !== null)
const first = host.last?.view
check('game has 2 humans and 1 medium bot', first?.players.length === 3 && first.players.filter((p) => p.kind === 'bot' && p.botLevel === 'medium' && p.name === 'Cô Lành').length === 1)
check('each client gets its own seat id as me', host.last?.me === host.me && guest.last?.me === guest.me && host.me !== guest.me)
const lateJoin = await new Client(`ws://localhost:${port}`).joinById(room1.roomId, { name: 'Late', avatar: 'turtle' }).then(() => false, () => true)
check('room is locked after start', lateJoin)

host.room.send('sticker', { kind: 'cheer' })
host.room.send('sticker', { kind: 'happy' })
await until('sticker on both clients', 3000, () => host.stickers.length >= 1 && guest.stickers.length >= 1)
await sleep(300)
check('sticker round-trips with the sender seat id', guest.stickers[0]?.id === host.me && guest.stickers[0]?.kind === 'cheer', JSON.stringify(guest.stickers))
check('second sticker within 1 s is dropped', guest.stickers.length === 1 && host.stickers.length === 1)

await until('a few turns played', 20000, () => (guest.last?.view.turn ?? 0) >= 5)
const token = guest.room.reconnectionToken
const seatBefore = guest.me
guest.room.reconnection.enabled = false
guest.playing = false
await guest.room.leave(false)
const awayShown = await until('host sees guest as away', 3000, () => host.last?.away.includes(seatBefore) === true)
check('away list marks the dropped seat', awayShown)
const guestToMove = await until('dropped guest is to move', 15000, () => {
  const v = host.last?.view
  return v?.players[v.current]?.id === seatBefore
})
const stateAtDrop = host.last
await sleep(1500)
if (guestToMove) check('game waits while the dropped human is to move', host.last?.view.turn === stateAtDrop?.view.turn && host.last?.view.phase === stateAtDrop?.view.phase)

const room2b = await client.reconnect(token)
guest = attach('guest', room2b, seatBefore)
const gotState = await until('state after reconnect', 5000, () => guest.last !== null)
check('reconnect returns state with the same seat id', gotState && guest.last?.me === seatBefore && room2b.sessionId === seatBefore)
await until('away list cleared', 3000, () => host.last?.away.length === 0)
check('away list is empty after reconnect', host.last?.away.length === 0)

await until('game ended on both clients', 120000, () => host.last?.view.phase === 'ended' && guest.last?.view.phase === 'ended')
const end = host.last?.view
check('game ended', end?.phase === 'ended')
check(`every seat placed ${TILES_PER_POND} tiles`, end?.players.every((p) => p.placed === TILES_PER_POND && Object.values(p.board.cells).filter((c) => c.kind === 'empty' && c.tile).length === TILES_PER_POND) === true, end?.players.map((p) => p.placed).join(','))
check('no message ever contained a bag or seed key', leaks.length === 0, leaks.slice(0, 3).join(' '))

guest.room.send('rematch')
await sleep(200)
check('rematch from a non-host is ignored', host.last?.view.phase === 'ended')
host.playing = false
guest.playing = false
host.room.send('rematch')
await until('new game after rematch', 5000, () => host.last?.view.phase === 'stones' && host.last.view.players.every((p) => p.placed === 0))
check('rematch keeps the same seats', host.last?.view.players.length === 3 && host.last.me === host.me && guest.last?.me === guest.me)

await host.room.leave()
await guest.room.leave()
console.log(failures.length === 0 ? 'ALL PASS' : `FAILED ${failures.length}: ${failures.join('; ')}`)
process.exit(failures.length === 0 ? 0 : 1)
