import { finalScoresOf, pondTitle, ranking } from '@aosen/engine'
import { motion } from 'framer-motion'
import { STONE_NAME } from '../strings.ts'
import { useStore } from '../store.ts'
import { Avatar, Btn } from './bits.tsx'

export function Result() {
  const { view, me, session, quit, lobby, humans } = useStore()
  const v = view!
  const scores = finalScoresOf(v.players)
  const order = ranking(scores)
  const top = scores.find((s) => s.playerId === order[0])!
  const winners = scores.filter((s) => s.total === top.total && s.lotusCount === top.lotusCount)
  const won = winners.some((w) => w.playerId === me) && humans.length <= 1
  const name = (id: string) => v.players.find((p) => p.id === id)!.name
  const canRematch = session?.kind === 'local' || lobby?.hostId === me
  return (
    <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <motion.div className="sheet paper result" initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }}>
        <h2>{winners.length > 1 ? 'Đồng hạng!' : won ? 'Bạn thắng!' : `${name(top.playerId)} thắng`}</h2>
        <table>
          <thead><tr><th>Ao</th><th>Sen</th><th>Sinh vật</th><th>Đá cảnh</th><th>Tổng</th></tr></thead>
          <tbody>
            {order.map((id, i) => {
              const s = scores.find((x) => x.playerId === id)!
              const p = v.players.find((x) => x.id === id)!
              return (
                <motion.tr key={id} className={i === 0 ? 'first' : ''} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.18 }}>
                  <td className="who"><Avatar kind={p.avatar} size={34} /><span><b>{p.name}</b><small>{pondTitle(s.total)}</small></span></td>
                  <td>{s.lotus + s.rainbow}{s.rainbow > 0 && <small> (ngũ sắc +3)</small>}</td>
                  <td>{s.creatures}</td>
                  <td title={s.stoneDetail.map((d) => `${STONE_NAME[d.stone]}: ${d.points}`).join(', ')}>{s.stones}</td>
                  <td className="total">{s.total}</td>
                </motion.tr>
              )
            })}
          </tbody>
        </table>
        <div className="pair">
          {canRematch && <Btn big onClick={() => session?.rematch()}>Chơi lại</Btn>}
          <Btn big tone="ghost" onClick={quit}>Về menu</Btn>
        </div>
      </motion.div>
    </motion.div>
  )
}
