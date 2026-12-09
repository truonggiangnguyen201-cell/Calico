import { STONES } from '@aosen/engine'
import type { StoneType } from '@aosen/engine'
import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { STONE_NAME, STONE_NEED } from '../strings.ts'
import { useStore } from '../store.ts'
import { Pond } from './Pond.tsx'
import { Btn } from './bits.tsx'

export function StonePicker() {
  const { view, me, session, humans } = useStore()
  const v = view!
  const p = v.players.find((x) => x.id === me)!
  const [chosen, setChosen] = useState<StoneType[]>([])
  useEffect(() => setChosen([]), [me])
  const done = p.board.stones.length === 3
  const toggle = (s: StoneType) => setChosen((c) => (c.includes(s) ? c.filter((x) => x !== s) : c.length < 3 ? [...c, s] : c))
  const preview = { ...p.board, stones: [...chosen] }
  return (
    <main className="screen picker">
      <header className="paper picker-head">
        <h1>{humans.length > 1 ? `${p.name}: ` : ''}Chọn 3 hòn đá cảnh</h1>
        <p>Đá được chấm cuối ván theo 6 lá quanh nó. Khớp màu <b>hoặc</b> hoa văn được điểm thấp, khớp <b>cả hai</b> được điểm cao.</p>
      </header>
      <div className="picker-body">
        <div className="picker-pond"><Pond board={preview} owner={v.patternOwner} /></div>
        <div className="offer">
          {p.stoneChoice.map((s) => {
            const at = chosen.indexOf(s)
            return (
              <motion.button key={s} type="button" className={`offer-card paper ${at >= 0 ? 'on' : ''}`} aria-pressed={at >= 0} disabled={done} onClick={() => toggle(s)} whileHover={{ y: -4 }}>
                <img src={`art/stone_${s}.png`} alt="" />
                <span><b>{STONE_NAME[s]}</b><small>{STONE_NEED[s]}</small></span>
                <em>{STONES[s].one} / {STONES[s].both}</em>
                {at >= 0 && <i className="order">{at + 1}</i>}
              </motion.button>
            )
          })}
          <Btn big disabled={chosen.length !== 3 || done} onClick={() => session?.send({ type: 'CHOOSE_STONES', playerId: p.id, stones: chosen })}>
            {done ? 'Chờ người khác chọn…' : chosen.length === 3 ? 'Đặt đá vào ao' : `Chọn thêm ${3 - chosen.length} hòn`}
          </Btn>
        </div>
      </div>
    </main>
  )
}
