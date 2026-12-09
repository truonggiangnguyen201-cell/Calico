import { CREATURE_IDS, ranking } from '../packages/engine/src/index.ts'
import type { BotLevel, CreatureId } from '../packages/engine/src/index.ts'
import { playBots } from './play.ts'

const games = Number(process.argv[2] ?? 1000)
const pairs: [BotLevel, BotLevel][] = [['hard', 'medium'], ['medium', 'easy']]
const offered: Record<string, number> = {}
const earned: Record<string, number> = {}
let slowest = 0

for (const [a, b] of pairs) {
  let wins = 0
  let ties = 0
  const sum: Record<string, { lotus: number; creatures: number; stones: number; total: number }> = { [a]: { lotus: 0, creatures: 0, stones: 0, total: 0 }, [b]: { lotus: 0, creatures: 0, stones: 0, total: 0 } }
  for (let g = 0; g < games; g++) {
    const { state, scores, slowestMs } = playBots([a, b], 1000 + g, g % 2)
    slowest = Math.max(slowest, slowestMs)
    for (const c of state.creatures) offered[c] = (offered[c] ?? 0) + state.players.length
    for (const p of state.players) for (const x of p.board.creatures) earned[x.creature] = (earned[x.creature] ?? 0) + 1
    for (const s of scores) {
      const lvl = s.playerId.split('#')[0]!
      sum[lvl]!.lotus += s.lotus + s.rainbow
      sum[lvl]!.creatures += s.creatures
      sum[lvl]!.stones += s.stones
      sum[lvl]!.total += s.total
    }
    if (scores[0]!.total === scores[1]!.total && scores[0]!.lotusCount === scores[1]!.lotusCount) ties++
    else if (ranking(scores)[0]!.startsWith(a)) wins++
  }
  console.log(`${a} vs ${b}: ${a} wins ${((wins / games) * 100).toFixed(1)}%, ties ${ties}`)
  console.table(Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([m, x]) => [m, +(x / games).toFixed(1)]))])))
}
console.log('creatures per pond when in play:')
console.table(Object.fromEntries(CREATURE_IDS.map((c: CreatureId) => [c, offered[c] ? +((earned[c] ?? 0) / offered[c]).toFixed(2) : '-'])))
console.log(`slowest bot move ${slowest.toFixed(0)} ms`)
