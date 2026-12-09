import { WEIGHTS, ranking } from '../packages/engine/src/index.ts'
import type { Weights } from '../packages/engine/src/index.ts'
import { playBots } from './play.ts'

const games = Number(process.argv[2] ?? 100)
const variants: Partial<Weights>[] = JSON.parse(process.argv[3] ?? '[{}]')
const base = { ...WEIGHTS.hard }
for (const v of variants) {
  Object.assign(WEIGHTS.hard, base, v)
  let wins = 0
  let diff = 0
  for (let g = 0; g < games; g++) {
    const { scores } = playBots(['hard', 'medium'], 5000 + g, g % 2)
    if (ranking(scores)[0]!.startsWith('hard')) wins++
    diff += scores[0]!.total - scores[1]!.total
  }
  console.log(JSON.stringify(v), `hard wins ${((wins / games) * 100).toFixed(0)}%, mean lead ${(diff / games).toFixed(1)}`)
}
