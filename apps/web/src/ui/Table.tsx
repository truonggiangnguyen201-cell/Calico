import { CREATURES, STONES, STICKERS, key, scoreBoard, stoneReport } from '@aosen/engine'
import type { CreatureId, GameEvent, HexKey, Pattern, PondBoard, PublicState, Tile } from '@aosen/engine'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { COLOR_NAME, CREATURE_NAME, CREATURE_NEED, PATTERN_NAME, RULES, STICKER_NAME, STONE_NAME, STONE_NEED } from '../strings.ts'
import { useStore } from '../store.ts'
import { Coach } from './Coach.tsx'
import { Pond, R, VIEW, center, tileSrc } from './Pond.tsx'
import { Result } from './Result.tsx'
import { StonePicker } from './StonePicker.tsx'
import { Avatar, Btn, Sheet, Toggles } from './bits.tsx'

type Gain = { n: number; id: string; text: string; x: number; y: number; tone: 'lotus' | 'creature' }

function useGains(view: PublicState, focus: string): Gain[] {
  const events = useStore((s) => s.events)
  const [gains, setGains] = useState<Gain[]>([])
  const seen = useRef(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {
    if (events.n === seen.current) return
    seen.current = events.n
    const board = view.players.find((p) => p.id === focus)?.board
    if (!board) return
    const add = events.list.flatMap((e: GameEvent, i): Gain[] => {
      if ((e.type !== 'LOTUS_BLOOMED' && e.type !== 'CREATURE_ARRIVED') || e.playerId !== focus) return []
      const cell = Object.values(board.cells).find((c) => c.tile && e.tileIds.includes(c.tile.id))
      const at = cell ? center(cell.hex) : { x: VIEW.w / 2, y: VIEW.h / 2 }
      return e.type === 'LOTUS_BLOOMED'
        ? [{ n: events.n * 10 + i, id: focus, text: `+3 Sen ${COLOR_NAME[e.color].toLowerCase()}`, x: at.x, y: at.y, tone: 'lotus' }]
        : [{ n: events.n * 10 + i, id: focus, text: `+${CREATURES[e.creature].points} ${CREATURE_NAME[e.creature]}`, x: at.x, y: at.y, tone: 'creature' }]
    })
    if (add.length === 0) return
    setGains((g) => [...g, ...add])
    timers.current.push(setTimeout(() => setGains((g) => g.filter((x) => !add.includes(x))), 1700))
  }, [events, view, focus])
  return gains.filter((g) => g.id === focus)
}

function freshCell(events: GameEvent[], focus: string): HexKey | null {
  const e = events.find((x) => x.type === 'TILE_PLACED' && x.playerId === focus)
  return e && e.type === 'TILE_PLACED' ? key(e.hex) : null
}

const liveScore = (b: PondBoard, id: string) => {
  const s = scoreBoard(b, id)
  return { now: s.lotus + s.rainbow + s.creatures, stones: s.stones }
}

function Rivals({ view, focus, onView }: { view: PublicState; focus: string; onView: (id: string) => void }) {
  const stickers = useStore((s) => s.stickers)
  const away = useStore((s) => s.away)
  return (
    <div className="rivals">
      {view.players.map((p, i) => {
        const sc = liveScore(p.board, p.id)
        const turn = view.phase !== 'ended' && view.phase !== 'stones' && view.current === i
        return (
          <button key={p.id} type="button" className={`rival ${turn ? 'turn' : ''} ${p.id === focus ? 'mine' : ''}`} onClick={() => onView(p.id)} aria-label={`Xem ao của ${p.name}`}>
            <Avatar kind={p.avatar} />
            <span className="who"><b>{p.name}</b><small>{away.includes(p.id) ? 'Mất kết nối' : `${sc.now} điểm · ${p.placed}/22 lá`}</small></span>
            {turn && <i className="turn-dot" aria-label="Đang đi" />}
            <AnimatePresence>
              {stickers[p.id] && (
                <motion.img key={stickers[p.id]!.n} className="sticker" src={`art/stickers_${stickers[p.id]!.kind}.png`} alt=""
                  initial={{ scale: 0, y: 10 }} animate={{ scale: [0, 1.2, 1, 1], y: 0, opacity: [1, 1, 1, 0] }} transition={{ duration: 2.6, times: [0, 0.12, 0.2, 1] }} />
              )}
            </AnimatePresence>
          </button>
        )
      })}
    </div>
  )
}

function Creatures({ view, focus, onFocus }: { view: PublicState; focus: CreatureId | null; onFocus: (c: CreatureId | null) => void }) {
  return (
    <section className="panel creatures" aria-label="Sinh vật">
      <h3>Sinh vật ván này</h3>
      {view.creatures.map((c) => {
        const pats = (Object.entries(view.patternOwner) as [Pattern, CreatureId][]).filter(([, x]) => x === c).map(([p]) => p)
        return (
          <button key={c} type="button" className={`creature ${focus === c ? 'on' : ''}`} aria-pressed={focus === c} onClick={() => onFocus(focus === c ? null : c)}
            onPointerEnter={() => onFocus(c)} onPointerLeave={() => onFocus(null)}>
            <img src={`art/creature_${c}.png`} alt="" />
            <span className="info">
              <b>{CREATURE_NAME[c]}</b>
              <small>{CREATURE_NEED[c]}</small>
              <span className="pats">{pats.map((p) => <span key={p} className="pat" title={PATTERN_NAME[p]}><img src={`art/pattern_${p}.png`} alt="" />{PATTERN_NAME[p]}</span>)}</span>
            </span>
            <em className="pts">{CREATURES[c].points}</em>
          </button>
        )
      })}
    </section>
  )
}

function Stones({ board, focus, onFocus }: { board: PondBoard; focus: number | null; onFocus: (s: number | null) => void }) {
  return (
    <section className="panel stones" aria-label="Đá cảnh">
      <h3>Đá cảnh <small>chấm cuối ván</small></h3>
      {board.stones.map((s, i) => {
        const r = stoneReport(board, i)
        const mark = (x: string) => (x === 'met' ? '✓' : x === 'dead' ? '✗' : '')
        return (
          <button key={i} type="button" className={`stone-card ${focus === i ? 'on' : ''}`} onClick={() => onFocus(focus === i ? null : i)} onPointerEnter={() => onFocus(i)} onPointerLeave={() => onFocus(null)}>
            <img src={`art/stone_${s}.png`} alt="" />
            <span className="info"><b>{STONE_NAME[s]}</b><small>{STONE_NEED[s]}</small></span>
            <span className="checks">
              <span className={r.color}>Màu {mark(r.color)}</span>
              <span className={r.pattern}>Hoa văn {mark(r.pattern)}</span>
            </span>
            <em className="pts">{STONES[s].one}<small>/{STONES[s].both}</small></em>
          </button>
        )
      })}
    </section>
  )
}

function Score({ board, id }: { board: PondBoard; id: string }) {
  const s = scoreBoard(board, id)
  return (
    <section className="panel score">
      <span><b>{s.lotus + s.rainbow}</b><small>Sen</small></span>
      <span><b>{s.creatures}</b><small>Sinh vật</small></span>
      <span><b>{s.stones}</b><small>Đá (dự kiến)</small></span>
      <span className="total"><b>{s.total}</b><small>Tổng</small></span>
    </section>
  )
}

function TileButton({ tile, on, disabled, onClick, label, glow }: { tile: Tile; on?: boolean; disabled?: boolean; onClick?: () => void; label: string; glow?: boolean }) {
  return (
    <motion.button type="button" layout className={`tile-btn ${on ? 'on' : ''} ${glow ? 'glow' : ''}`} disabled={disabled} onClick={onClick} aria-pressed={on} aria-label={label}
      initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0, y: on ? -4 : 0, scale: on ? 1.04 : 1 }} exit={{ opacity: 0, scale: 0.6 }}
      whileHover={!disabled && !on ? { y: -3 } : {}} transition={{ type: 'spring', stiffness: 400, damping: 26 }}>
      <img src={tileSrc(tile)} alt="" />
      <span className="tile-name">{COLOR_NAME[tile.color]}<br />{PATTERN_NAME[tile.pattern]}</span>
    </motion.button>
  )
}

function Countdown({ deadline }: { deadline: number | null }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!deadline) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [deadline])
  if (!deadline) return null
  const left = Math.max(0, Math.ceil((deadline - now) / 1000))
  return <span className={`clock ${left <= 10 ? 'urgent' : ''}`}>{left}s</span>
}

export function TableScreen() {
  const { view, me, humans, session, quit, deadline, tutorial } = useStore()
  const [picked, setPicked] = useState<string | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const [creature, setCreature] = useState<CreatureId | null>(null)
  const [stone, setStone] = useState<number | null>(null)
  const [menu, setMenu] = useState(false)
  const [stickerBox, setStickerBox] = useState(false)
  const v = view!
  const meP = v.players.find((p) => p.id === me) ?? v.players[0]!
  const focusId = viewing ?? meP.id
  const focusP = v.players.find((p) => p.id === focusId)!
  const cur = v.players[v.current]!
  const myTurn = v.phase !== 'ended' && v.phase !== 'stones' && cur.id === meP.id
  const placing = myTurn && v.phase === 'place' && focusId === meP.id
  const taking = myTurn && v.phase === 'take'
  const holding = placing ? meP.hand.find((t) => t.id === picked) ?? null : null
  const gains = useGains(v, focusId)
  const fresh = freshCell(useStore((s) => s.events.list), focusId)
  const hotseat = humans.length > 1

  useEffect(() => setPicked(null), [v.turn, v.phase])
  useEffect(() => {
    if (placing && meP.hand.length === 1) setPicked(meP.hand[0]!.id)
  }, [placing, meP.hand])
  useEffect(() => setViewing(null), [me])

  if (v.phase === 'stones') return <StonePicker />
  const step = placing ? (holding ? 'Chọn ô trên ao để đặt lá' : 'Chọn 1 lá trên tay') : taking ? 'Vớt 1 lá từ dòng nước' : ''
  const banner = v.phase === 'ended' ? 'Hết ván' : myTurn ? `${hotseat ? `${meP.name}: ` : 'Lượt của bạn: '}${step}` : `${cur.name} đang ${v.phase === 'take' ? 'vớt lá' : 'đặt lá'}…`

  return (
    <main className={`table ${myTurn ? 'my-turn' : ''}`}>
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label="Menu" onClick={() => setMenu(true)}>☰</button>
        <Rivals view={v} focus={focusId} onView={(id) => setViewing(id === meP.id ? null : id)} />
        <span className="bag" title="Lá còn trong túi">{v.bagCount}<small>lá trong túi</small></span>
      </header>

      <aside className="left">
        <Creatures view={v} focus={creature} onFocus={setCreature} />
        <Stones board={focusP.board} focus={stone} onFocus={setStone} />
      </aside>

      <section className="stage">
        <div className={`banner ${myTurn ? 'me' : ''}`} role="status">
          {myTurn && <span className="steps"><i className={v.phase === 'place' ? 'on' : 'done'}>1 Đặt lá</i><i className={v.phase === 'take' ? 'on' : ''}>2 Vớt lá</i></span>}
          <span>{viewing ? `Đang xem ao của ${focusP.name}` : banner}</span>
          <Countdown deadline={deadline} />
          {viewing && <Btn tone="ghost" small onClick={() => setViewing(null)}>Về ao của {hotseat ? meP.name : 'bạn'}</Btn>}
        </div>
        <div className="pond-wrap">
          <AnimatePresence mode="popLayout">
            <motion.div key={focusId} className="pond-slide" initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -80, opacity: 0 }} transition={{ duration: 0.35 }}>
              <Pond board={focusP.board} owner={v.patternOwner} holding={holding} focusCreature={creature} focusStone={stone} onStone={setStone} fresh={fresh}
                onPlace={(hex) => holding && session?.send({ type: 'PLACE_TILE', playerId: meP.id, tileId: holding.id, hex })} />
              <svg className="gains" viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} aria-hidden>
                <AnimatePresence>
                  {gains.map((g) => (
                    <motion.text key={g.n} className={`gain ${g.tone}`} x={g.x} y={g.y - R * 0.4} textAnchor="middle" initial={{ opacity: 0, y: g.y }} animate={{ opacity: [0, 1, 1, 0], y: g.y - R * 1.6 }} transition={{ duration: 1.6, times: [0, 0.15, 0.7, 1] }}>{g.text}</motion.text>
                  ))}
                </AnimatePresence>
              </svg>
            </motion.div>
          </AnimatePresence>
        </div>
        <Score board={focusP.board} id={focusP.id} />
      </section>

      <aside className="right">
        <section className={`panel hand ${placing ? 'act' : ''}`}>
          <h3>Trên tay {hotseat && <small>{meP.name}</small>}</h3>
          <div className="tiles">
            <AnimatePresence mode="popLayout">
              {meP.hand.map((t) => <TileButton key={t.id} tile={t} on={picked === t.id} glow={placing && !picked} disabled={!placing} onClick={() => setPicked(picked === t.id ? null : t.id)} label={`Lá ${COLOR_NAME[t.color]} ${PATTERN_NAME[t.pattern]}`} />)}
            </AnimatePresence>
          </div>
        </section>
        <section className={`panel market ${taking ? 'act' : ''}`}>
          <h3>Dòng nước <small>{taking ? 'chọn 1 lá' : ''}</small></h3>
          <div className="tiles">
            <AnimatePresence mode="popLayout">
              {v.market.map((t, i) => <TileButton key={t.id} tile={t} glow={taking} disabled={!taking} onClick={() => session?.send({ type: 'TAKE_MARKET', playerId: meP.id, index: i })} label={`Vớt lá ${COLOR_NAME[t.color]} ${PATTERN_NAME[t.pattern]}`} />)}
            </AnimatePresence>
          </div>
          {v.options.wind && (
            <Btn tone="ghost" small disabled={!taking || meP.windUsed || v.bagCount < 3} onClick={() => session?.send({ type: 'USE_WIND', playerId: meP.id })}>
              {meP.windUsed ? 'Đã dùng Gió' : 'Gió đổi dòng (1 lần)'}
            </Btn>
          )}
        </section>
        {session?.kind === 'online' && (
          <div className="sticker-box">
            <Btn tone="ghost" small onClick={() => setStickerBox(!stickerBox)}>Sticker</Btn>
            {stickerBox && <div className="sticker-list">{STICKERS.map((k) => <button key={k} type="button" aria-label={STICKER_NAME[k]} onClick={() => { session.sticker(k); setStickerBox(false) }}><img src={`art/stickers_${k}.png`} alt="" /></button>)}</div>}
          </div>
        )}
      </aside>

      {tutorial && <Coach view={v} me={meP} picked={!!holding} />}
      <AnimatePresence>
        {v.phase === 'ended' && <Result key="result" />}
        {menu && (
          <Sheet key="menu" title="Luật chơi" onClose={() => setMenu(false)}>
            <ol className="rules">{RULES.map((r) => <li key={r}>{r}</li>)}</ol>
            <Toggles />
            <Btn tone="pink" onClick={quit}>Rời bàn</Btn>
          </Sheet>
        )}
      </AnimatePresence>
    </main>
  )
}
