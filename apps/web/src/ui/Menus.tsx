import { AVATARS, TURN_SECONDS } from '@aosen/engine'
import type { Avatar as AvatarId, BotLevel, SeatConfig } from '@aosen/engine'
import { motion } from 'framer-motion'
import { useState } from 'react'
import { startLocal } from '../local.ts'
import { createRoom, joinRoom, leaveRoom, sendConfig, startRoom } from '../online.ts'
import { BOT_AVATAR, BOT_NAME, LEVEL_NAME, RULES } from '../strings.ts'
import { useStore } from '../store.ts'
import { Avatar, Btn, Choice, Sheet, Toggles } from './bits.tsx'

export const TUTORIAL_SEED = 20261204
const LEVELS: BotLevel[] = ['easy', 'medium', 'hard']
const bot = (level: BotLevel, i: number): SeatConfig => ({ id: `bot${i}`, name: BOT_NAME[level], kind: 'bot', botLevel: level, avatar: BOT_AVATAR[level] })

export function MenuScreen() {
  const go = useStore((s) => s.go)
  const [sheet, setSheet] = useState<'rules' | 'settings' | null>(null)
  return (
    <main className="screen title">
      <motion.img className="logo" src="art/logo.png" alt="Ao Sen" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.8 }} />
      <p className="tagline">Vớt lá súng, xếp ao cho sen nở và mời sinh vật về ở.</p>
      <motion.nav initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        <Btn big tone="pink" onClick={() => go('solo')}>Chơi với bot</Btn>
        <Btn big onClick={() => go('friends')}>Chơi với bạn</Btn>
        <Btn big tone="cream" onClick={() => startLocal([{ id: 'you', name: 'Bạn', kind: 'human', avatar: 'frog' }, bot('easy', 1)], false, TUTORIAL_SEED, true)}>Hướng dẫn</Btn>
        <div className="pair">
          <Btn tone="ghost" onClick={() => setSheet('rules')}>Luật chơi</Btn>
          <Btn tone="ghost" onClick={() => setSheet('settings')}>Cài đặt</Btn>
        </div>
      </motion.nav>
      {sheet === 'rules' && <Sheet title="Luật chơi" onClose={() => setSheet(null)}><ol className="rules">{RULES.map((r) => <li key={r}>{r}</li>)}</ol></Sheet>}
      {sheet === 'settings' && <Sheet title="Cài đặt" onClose={() => setSheet(null)}><Toggles /></Sheet>}
    </main>
  )
}

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="menu-head">
      <Btn tone="ghost" small onClick={onBack}>← Quay lại</Btn>
      <h1>{title}</h1>
    </header>
  )
}

export function SoloScreen() {
  const go = useStore((s) => s.go)
  const [levels, setLevels] = useState<BotLevel[]>(['medium'])
  const [wind, setWind] = useState(false)
  const setCount = (n: number) => setLevels((l) => Array.from({ length: n }, (_, i) => l[i] ?? 'medium'))
  return (
    <main className="screen menu">
      <Header title="Chơi với bot" onBack={() => go('menu')} />
      <section className="setup paper">
        <Choice label="Số bot" value={levels.length} options={[1, 2, 3].map((n) => ({ value: n, label: `${n} bot` }))} onChange={setCount} />
        <div className="bots">
          {levels.map((lv, i) => (
            <div key={i} className="bot-row">
              <Avatar kind={BOT_AVATAR[lv]} size={56} />
              <Choice label={BOT_NAME[lv]} value={lv} options={LEVELS.map((l) => ({ value: l, label: LEVEL_NAME[l] }))} onChange={(l) => setLevels((x) => x.map((y, j) => (j === i ? l : y)))} />
            </div>
          ))}
        </div>
        <Choice label="Gió đổi dòng" value={wind ? 1 : 0} options={[{ value: 0, label: 'Tắt' }, { value: 1, label: 'Bật', hint: '1 lần/ván làm mới dòng nước' }]} onChange={(x) => setWind(x === 1)} />
        <Btn big tone="pink" onClick={() => startLocal([{ id: 'you', name: 'Bạn', kind: 'human', avatar: 'frog' }, ...levels.map(bot)], wind)}>Bắt đầu</Btn>
      </section>
    </main>
  )
}

type SeatKind = 'human' | BotLevel | 'empty'

function Hotseat() {
  const [seats, setSeats] = useState<SeatKind[]>(['human', 'human', 'empty', 'empty'])
  const [names, setNames] = useState(['Người 1', 'Người 2', 'Người 3', 'Người 4'])
  const [wind, setWind] = useState(false)
  const filled = seats.filter((s) => s !== 'empty')
  const ok = filled.length >= 2 && seats.includes('human')
  const start = () => {
    const cfg = seats.flatMap((s, i): SeatConfig[] => (s === 'empty' ? [] : s === 'human' ? [{ id: `p${i}`, name: names[i]!.trim() || `Người ${i + 1}`, kind: 'human', avatar: AVATARS[i % 3]! }] : [bot(s, i)]))
    startLocal(cfg, wind)
  }
  return (
    <section className="setup paper">
      <p className="muted">Một máy, chuyền nhau chơi. Ao của người đang đi hiện ở giữa.</p>
      {seats.map((s, i) => (
        <div key={i} className="seat-row">
          <span className="seat-no">{i + 1}</span>
          {s === 'human' ? <input aria-label={`Tên ghế ${i + 1}`} value={names[i]} maxLength={16} onChange={(e) => setNames((n) => n.map((x, j) => (j === i ? e.target.value : x)))} /> : <span className="seat-bot">{s === 'empty' ? 'Ghế trống' : `${BOT_NAME[s]} (bot ${LEVEL_NAME[s].toLowerCase()})`}</span>}
          <select aria-label={`Ghế ${i + 1}`} value={s} onChange={(e) => setSeats((x) => x.map((y, j) => (j === i ? (e.target.value as SeatKind) : y)))}>
            <option value="human">Người</option>
            {LEVELS.map((l) => <option key={l} value={l}>Bot {LEVEL_NAME[l]}</option>)}
            <option value="empty">Trống</option>
          </select>
        </div>
      ))}
      <Choice label="Gió đổi dòng" value={wind ? 1 : 0} options={[{ value: 0, label: 'Tắt' }, { value: 1, label: 'Bật' }]} onChange={(x) => setWind(x === 1)} />
      <Btn big tone="pink" disabled={!ok} onClick={start}>{ok ? `Bắt đầu (${filled.length} người)` : 'Cần ít nhất 2 ghế và 1 người'}</Btn>
    </section>
  )
}

function Online() {
  const notice = useStore((s) => s.notice)
  const [name, setName] = useState(() => localStorage.getItem('ao-sen-name') ?? '')
  const [avatar, setAvatar] = useState<AvatarId>('frog')
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('room') ?? '')
  const [busy, setBusy] = useState(false)
  const opts = () => {
    localStorage.setItem('ao-sen-name', name.trim())
    return { name: name.trim(), avatar }
  }
  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    await f()
    setBusy(false)
  }
  return (
    <section className="setup paper">
      <label className="field">Tên của bạn<input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Lan" /></label>
      <fieldset className="choice">
        <legend>Hình đại diện</legend>
        <div className="avatars">{AVATARS.map((a) => <button key={a} type="button" aria-pressed={a === avatar} onClick={() => setAvatar(a)}><Avatar kind={a} size={60} /></button>)}</div>
      </fieldset>
      <Btn big tone="pink" disabled={!name.trim() || busy} onClick={() => run(() => createRoom(opts()))}>Tạo phòng mới</Btn>
      <div className="join">
        <input className="code" aria-label="Mã phòng" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MÃ PHÒNG" />
        <Btn disabled={!name.trim() || code.trim().length !== 6 || busy} onClick={() => run(() => joinRoom(code, opts()))}>Vào phòng</Btn>
      </div>
      <p className="notice" role="alert">{notice}</p>
    </section>
  )
}

export function FriendsScreen() {
  const go = useStore((s) => s.go)
  const [tab, setTab] = useState<'local' | 'online'>(() => (new URLSearchParams(location.search).get('room') ? 'online' : 'local'))
  return (
    <main className="screen menu">
      <Header title="Chơi với bạn" onBack={() => go('menu')} />
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'local'} onClick={() => setTab('local')}>Cùng máy</button>
        <button type="button" role="tab" aria-selected={tab === 'online'} onClick={() => setTab('online')}>Online</button>
      </div>
      {tab === 'local' ? <Hotseat /> : <Online />}
    </main>
  )
}

export function RoomScreen() {
  const { lobby, myId, notice } = useStore()
  const [copied, setCopied] = useState(false)
  if (!lobby) return null
  const host = lobby.hostId === myId
  const c = lobby.config
  const humans = lobby.guests.length
  const set = (patch: Partial<typeof c>) => {
    const next = { ...c, ...patch }
    const seats = Math.max(next.seats, humans)
    sendConfig({ ...next, seats, bots: Array.from({ length: seats - humans }, (_, i) => next.bots[i] ?? 'medium') })
  }
  const link = `${location.origin}${location.pathname}?room=${lobby.code}`
  return (
    <main className="screen menu">
      <header className="menu-head">
        <Btn tone="ghost" small onClick={() => { leaveRoom(); useStore.setState({ screen: 'friends', lobby: null }) }}>← Rời phòng</Btn>
        <h1>Phòng chơi</h1>
      </header>
      <section className="setup paper room">
        <div className="code-box">
          <small>Mã phòng</small>
          <b className="room-code">{lobby.code}</b>
          <Btn small tone="ghost" onClick={() => { void navigator.clipboard?.writeText(link); setCopied(true) }}>{copied ? 'Đã chép link mời' : 'Chép link mời'}</Btn>
        </div>
        <ul className="seats">
          {lobby.guests.map((g) => <li key={g.id}><Avatar kind={g.avatar} size={44} /><b>{g.name}</b>{g.id === lobby.hostId && <small>Chủ phòng</small>}{!g.online && <small>Mất kết nối</small>}</li>)}
          {c.bots.map((b, i) => <li key={`b${i}`} className="bot"><Avatar kind={BOT_AVATAR[b]} size={44} /><b>{BOT_NAME[b]}</b><small>Bot {LEVEL_NAME[b].toLowerCase()}</small></li>)}
        </ul>
        {host ? (
          <>
            <Choice label="Số ghế" value={c.seats} options={[2, 3, 4].map((n) => ({ value: n, label: `${n}` }))} onChange={(n) => set({ seats: n })} />
            {c.bots.length > 0 && <Choice label="Độ khó bot" value={c.bots[0]!} options={LEVELS.map((l) => ({ value: l, label: LEVEL_NAME[l] }))} onChange={(l) => set({ bots: c.bots.map(() => l) })} />}
            <Choice label="Đồng hồ lượt" value={c.turnSeconds ?? 0} options={TURN_SECONDS.map((t) => ({ value: t ?? 0, label: t ? `${t} giây` : 'Tắt' }))} onChange={(t) => set({ turnSeconds: t || null })} />
            <Choice label="Gió đổi dòng" value={c.wind ? 1 : 0} options={[{ value: 0, label: 'Tắt' }, { value: 1, label: 'Bật' }]} onChange={(x) => set({ wind: x === 1 })} />
            <Btn big tone="pink" disabled={humans + c.bots.length < 2} onClick={startRoom}>{humans + c.bots.length < 2 ? 'Chờ bạn vào, hoặc thêm ghế bot' : 'Bắt đầu'}</Btn>
          </>
        ) : <p className="muted">Chờ chủ phòng bắt đầu…</p>}
        <p className="notice" role="alert">{notice}</p>
      </section>
    </main>
  )
}
