import { IllegalAction, applyAction, createGame, mulberry32, publicView } from '@aosen/engine'
import type { Action, GameEvent, GameState, SeatConfig } from '@aosen/engine'
import { useStore } from './store.ts'

const worker = new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' })
let asked = 0
function askBot(state: GameState, playerId: string, seed: number): Promise<Action | null> {
  const id = ++asked
  return new Promise((resolve) => {
    const on = (e: MessageEvent<{ id: number; action: Action | null }>) => {
      if (e.data.id !== id) return
      worker.removeEventListener('message', on)
      resolve(e.data.action)
    }
    worker.addEventListener('message', on)
    worker.postMessage({ id, state, playerId, seed })
  })
}

let generation = 0
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function startLocal(seats: SeatConfig[], wind: boolean, seed = Math.floor(Math.random() * 2 ** 31), tutorial = false): void {
  const run = ++generation
  let state = createGame({ seats, options: { wind, turnSeconds: null }, ...(tutorial ? { firstPlayer: 0 } : {}) }, seed)
  const rand = mulberry32(seed ^ 0x2545f491)
  const humans = seats.filter((s) => s.kind === 'human').map((s) => s.id)
  let me = humans[0] ?? null
  let busy = false

  const focus = (): string | null => {
    if (state.phase === 'stones') return state.players.find((p) => p.kind === 'human' && p.board.stones.length === 0)?.id ?? me
    const cur = state.players[state.current]!
    return cur.kind === 'human' ? cur.id : me
  }
  const publish = (events: GameEvent[]) => {
    me = focus()
    useStore.getState().receive(publicView(state), events, { me, deadline: null, away: [] })
  }
  const apply = (a: Action): boolean => {
    try {
      const out = applyAction(state, a)
      state = out.state
      publish(out.events)
      return true
    } catch (e) {
      if (e instanceof IllegalAction) return false
      throw e
    }
  }
  const think = async () => {
    if (busy) return
    busy = true
    try {
      while (run === generation && state.phase !== 'ended') {
        const bot = state.phase === 'stones'
          ? state.players.find((p) => p.kind === 'bot' && p.board.stones.length === 0)
          : state.players[state.current]!.kind === 'bot' ? state.players[state.current] : undefined
        if (!bot) break
        const action = await askBot(state, bot.id, Math.floor(rand() * 2 ** 31))
        if (state.phase !== 'stones') {
          const fast = useStore.getState().prefs.fast
          await wait((state.phase === 'place' ? 650 + rand() * 450 : 420) * (fast ? 0.45 : 1))
        }
        if (run !== generation || !action) break
        apply(action)
      }
    } finally {
      busy = false
    }
  }

  useStore.setState({
    screen: 'game', tutorial, humans, stickers: {},
    session: {
      kind: 'local',
      send: (a) => {
        if (run !== generation) return
        const owner = state.players.find((p) => p.id === a.playerId)
        if (owner?.kind !== 'human') return
        if (apply(a)) void think()
      },
      sticker: (kind) => me && useStore.getState().showSticker(me, kind),
      rematch: () => startLocal(seats, wind, tutorial ? seed : undefined, tutorial),
      leave: () => {
        generation++
      },
    },
  })
  publish([])
  void think()
}
