import { pondTitle, ranking } from '../packages/engine/src/index.ts'
import { playBots } from './play.ts'

const seed = Number(process.argv[2] ?? Date.now() % 1e9)
const { state, scores, slowestMs } = playBots(['easy', 'medium', 'hard'], seed, 0, true)
console.log(`seed ${seed}, creatures ${state.creatures.join(', ')}, slowest bot move ${slowestMs.toFixed(0)} ms`)
console.table(scores.map((s) => ({ player: s.playerId, lotus: s.lotus, rainbow: s.rainbow, creatures: s.creatures, stones: s.stones, total: s.total, title: pondTitle(s.total) })))
console.log('ranking', ranking(scores).join(' > '))
