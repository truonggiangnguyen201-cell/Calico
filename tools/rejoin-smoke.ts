import { Client } from '@colyseus/sdk'
import { RECONNECT_SECONDS } from '@aosen/engine'
import type { StateMessage } from '@aosen/engine'

const client = new Client(`ws://localhost:${process.argv[2] ?? '2577'}`)
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const failures: string[] = []
const check = (name: string, ok: boolean, detail = ''): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
  if (!ok) failures.push(name)
}
const listen = (room: Awaited<ReturnType<Client['create']>>) => {
  const box: { last: StateMessage | null } = { last: null }
  room.onMessage('*', (type: string | number, m: unknown) => {
    if (type === 'state') box.last = m as StateMessage
  })
  return box
}

const GUEST_KEY = 'guest-key-0123456789abcdef'
const host = await client.create('pond', { name: 'A', avatar: 'frog', key: 'host-key-0123456789abcdef' })
const a = listen(host)
const guest = await client.joinById(host.roomId, { name: 'B', avatar: 'duck', key: GUEST_KEY })
listen(guest)
await sleep(200)
host.send('config', { seats: 2, bots: [], wind: false, turnSeconds: 30 })
await sleep(200)
host.send('start')
await sleep(500)
check('stones phase has a deadline', a.last?.view.phase === 'stones' && a.last.deadline !== null)
await sleep(31_000)
check('stones clock picks stones for idle humans', a.last?.view.phase !== 'stones', a.last?.view.phase)

const seat = guest.sessionId
guest.reconnection.enabled = false
await guest.leave(false)
await sleep(RECONNECT_SECONDS * 1000 + 2000)
check('dropped seat is still away after the reconnect window', a.last?.away.includes(seat) === true)

let refused = false
try {
  await client.joinById(host.roomId, { name: 'X', avatar: 'frog', key: 'wrong-key-0123456789abcdef' })
} catch {
  refused = true
}
check('rejoin with a wrong key is refused', refused)

const back = await client.joinById(host.roomId, { name: '', avatar: 'frog', key: GUEST_KEY })
const b = listen(back)
await sleep(800)
check('rejoin with the seat key gets the old seat', b.last?.me === seat, b.last?.me)
check('host no longer sees the seat as away', a.last?.away.includes(seat) === false)

await host.leave()
await back.leave()
console.log(failures.length ? `FAILED: ${failures.join(', ')}` : 'ALL PASS')
process.exit(failures.length ? 1 : 0)
