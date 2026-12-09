import { CREATURES, STONE_SLOTS, key, neighbors, previewPlacement, stoneReport, toOffset } from '@aosen/engine'
import type { Cell, CreatureId, Hex, HexKey, Pattern, PondBoard, Preview, Tile } from '@aosen/engine'
import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { COLOR_MARK, CREATURE_NAME, STONE_NAME } from '../strings.ts'
import { useStore } from '../store.ts'

export const R = 50
export const W = Math.sqrt(3) * R
const PAD = 8
export const VIEW = { w: W * 7.5 + PAD * 2, h: R * 11 + PAD * 2 }

export function center(h: Hex): { x: number; y: number } {
  const { col, row } = toOffset(h)
  return { x: PAD + W * (col + 0.5 + 0.5 * (row & 1)), y: PAD + R + 1.5 * R * row }
}

const corners = (x: number, y: number, r: number): string =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90)
    return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')

export const tileSrc = (t: Tile): string => `art/tile_${t.color}_${t.pattern}.png`

export function TileArt({ tile, x, y, r = R, symbols }: { tile: Tile; x: number; y: number; r?: number; symbols: boolean }) {
  const w = Math.sqrt(3) * r
  return (
    <g>
      <image href={tileSrc(tile)} x={x - w / 2} y={y - r} width={w} height={r * 2} clipPath="url(#hexclip)" preserveAspectRatio="none" />
      {symbols && <text className="mark" x={x} y={y + r * 0.72} fontSize={r * 0.3} textAnchor="middle">{COLOR_MARK[tile.color]}</text>}
    </g>
  )
}

export function HexDefs() {
  return (
    <defs>
      <clipPath id="hexclip" clipPathUnits="objectBoundingBox">
        <polygon points="0.5,0 1,0.25 1,0.75 0.5,1 0,0.75 0,0.25" />
      </clipPath>
      <radialGradient id="slot" cx="50%" cy="40%" r="65%">
        <stop offset="0" stopColor="#bfeee6" stopOpacity=".55" />
        <stop offset="1" stopColor="#3aa9a0" stopOpacity=".35" />
      </radialGradient>
    </defs>
  )
}

function groupAnchor(board: PondBoard, ids: string[]): { x: number; y: number } {
  const cells = Object.values(board.cells).filter((c) => c.tile && ids.includes(c.tile.id))
  const pts = cells.map((c) => center(c.hex))
  const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const my = pts.reduce((s, p) => s + p.y, 0) / pts.length
  return pts.reduce((best, p) => ((p.x - mx) ** 2 + (p.y - my) ** 2 < (best.x - mx) ** 2 + (best.y - my) ** 2 ? p : best))
}

export interface PondProps {
  board: PondBoard
  owner: Record<Pattern, CreatureId>
  holding?: Tile | null
  onPlace?: (h: Hex) => void
  focusCreature?: CreatureId | null
  focusStone?: number | null
  onStone?: (slot: number | null) => void
  fresh?: HexKey | null
  className?: string
}

export function Pond({ board, owner, holding, onPlace, focusCreature, focusStone, onStone, fresh, className = '' }: PondProps) {
  const symbols = useStore((s) => s.prefs.symbols)
  const [hover, setHover] = useState<HexKey | null>(null)
  const [armed, setArmed] = useState<HexKey | null>(null)
  const cells = Object.values(board.cells)
  const active = !!holding && !!onPlace
  const preview: Preview | null = useMemo(() => {
    const k = armed ?? hover
    if (!holding || !k || !active) return null
    const c = board.cells[k]
    return c?.kind === 'empty' && !c.tile ? previewPlacement(structuredClone(board), holding, c.hex, owner) : null
  }, [hover, armed, holding, board, owner, active])
  const hints = useMemo(() => {
    if (!holding || !active) return null
    const scratch = structuredClone(board)
    const out = new Map<HexKey, { gain: number; bad: boolean }>()
    for (const c of Object.values(scratch.cells)) {
      if (c.kind !== 'empty' || c.tile) continue
      const p = previewPlacement(scratch, holding, c.hex, owner)
      out.set(key(c.hex), { gain: p.points + p.finished.reduce((s, f) => s + f.points, 0), bad: p.broken.length > 0 })
    }
    return out
  }, [holding, board, owner, active])
  const stoneRing = focusStone != null ? new Set(neighbors(STONE_SLOTS[focusStone]!).map(key)) : null
  const patterns = focusCreature ? new Set(Object.entries(owner).filter(([, c]) => c === focusCreature).map(([p]) => p)) : null
  const touch = matchMedia('(hover: none)').matches

  const click = (c: Cell) => {
    const k = key(c.hex)
    if (c.kind === 'stone') return onStone?.(focusStone === c.slot ? null : c.slot!)
    if (!active || c.kind !== 'empty' || c.tile) return
    if (touch && armed !== k) return setArmed(k)
    setArmed(null)
    setHover(null)
    onPlace!(c.hex)
  }

  const tip = preview && (armed ?? hover) ? center(board.cells[(armed ?? hover)!]!.hex) : null
  return (
    <svg className={`pond ${active ? 'active' : ''} ${className}`} viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} role="grid" aria-label="Ao">
      <HexDefs />
      {cells.map((c) => {
        const k = key(c.hex)
        const { x, y } = center(c.hex)
        const dim = (patterns && !(c.tile && patterns.has(c.tile.pattern))) || (stoneRing && !stoneRing.has(k) && !(c.kind === 'stone' && c.slot === focusStone))
        const open = c.kind === 'empty' && !c.tile
        return (
          <g key={k} className={`cell ${c.kind} ${open ? 'open' : ''} ${dim ? 'dim' : ''} ${armed === k ? 'armed' : ''}`} transform={`translate(${x} ${y})`}
            onPointerEnter={() => setHover(k)} onPointerLeave={() => setHover((h) => (h === k ? null : h))} onClick={() => click(c)}
            role="gridcell" aria-label={c.tile ? `${c.tile.color} ${c.tile.pattern}` : c.kind === 'stone' ? `Đá ${STONE_NAME[board.stones[c.slot!]!]}` : 'Ô trống'}>
            {open && <polygon className="slot" points={corners(0, 0, R - 3)} />}
            {open && k !== (armed ?? hover) && <HintBadge hint={hints?.get(k)} />}
            {c.tile && (
              <motion.g key={c.tile.id} initial={fresh === k ? { scale: 1.35, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 22 }}>
                <TileArt tile={c.tile} x={0} y={0} r={R - 1.5} symbols={symbols} />
                <polygon className={`rim ${c.kind}`} points={corners(0, 0, R - 2)} />
              </motion.g>
            )}
            {c.kind === 'stone' && <StoneCell board={board} slot={c.slot!} focused={focusStone === c.slot} />}
            {fresh === k && <motion.circle className="ripple" r={R} initial={{ scale: 0.6, opacity: 0.8 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} />}
          </g>
        )
      })}
      {board.lotuses.map((l, i) => {
        const p = groupAnchor(board, l.tileIds)
        return (
          <motion.image key={`l${i}`} className="token" href={`art/lotus_${l.color}.png`} x={p.x - R * 0.62} y={p.y - R * 0.78} width={R * 1.24} height={R * 1.24}
            initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.15 }} style={{ transformOrigin: `${p.x}px ${p.y}px` }} />
        )
      })}
      {board.creatures.map((a, i) => {
        const p = groupAnchor(board, a.tileIds)
        return (
          <motion.image key={`c${i}`} className="token" href={`art/creature_${a.creature}.png`} x={p.x - R * 0.7} y={p.y - R * 0.55} width={R * 1.4} height={R * 1.4}
            initial={{ y: 70, opacity: 0, rotate: -20 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 13, delay: 0.35 }} style={{ transformOrigin: `${p.x}px ${p.y}px` }} />
        )
      })}
      <AnimatePresence>
        {preview && tip && <PreviewTip key={`${tip.x},${tip.y}`} preview={preview} x={tip.x} y={tip.y} touch={touch} />}
      </AnimatePresence>
    </svg>
  )
}

function HintBadge({ hint }: { hint: { gain: number; bad: boolean } | undefined }) {
  if (!hint || (hint.gain === 0 && !hint.bad)) return null
  return (
    <g className="hint" pointerEvents="none">
      {hint.gain > 0 && (
        <g className="gain-badge" transform={`translate(0 ${hint.bad ? -9 : 0})`}>
          <rect x={-22} y={-13} width={44} height={26} rx={13} />
          <text y={6} textAnchor="middle">+{hint.gain}</text>
        </g>
      )}
      {hint.bad && (
        <g className="bad-badge" transform={`translate(0 ${hint.gain > 0 ? 17 : 0})`}>
          <circle r={11} />
          <text y={5} textAnchor="middle">✗</text>
        </g>
      )}
    </g>
  )
}

function StoneCell({ board, slot, focused }: { board: PondBoard; slot: number; focused: boolean }) {
  const stone = board.stones[slot]
  if (!stone) return <polygon className="stone-empty" points={corners(0, 0, R - 4)} />
  const r = stoneReport(board, slot)
  const state = (s: string) => (s === 'met' ? 'met' : s === 'dead' ? 'dead' : 'open')
  return (
    <g className={`stone ${focused ? 'focused' : ''}`}>
      <image href={`art/stone_${stone}.png`} x={-R} y={-R} width={R * 2} height={R * 2} />
      <circle className={`pip ${state(r.color)}`} cx={-R * 0.42} cy={R * 0.62} r={R * 0.16} />
      <circle className={`pip pat ${state(r.pattern)}`} cx={R * 0.42} cy={R * 0.62} r={R * 0.16} />
    </g>
  )
}

function PreviewTip({ preview, x, y, touch }: { preview: Preview; x: number; y: number; touch: boolean }) {
  const lines: { text: string; tone: string }[] = []
  if (preview.lotus) lines.push({ text: '+3 Sen nở', tone: 'good' })
  if (preview.creature) lines.push({ text: `+${CREATURES[preview.creature].points} ${CREATURE_NAME[preview.creature]}`, tone: 'good' })
  for (const f of preview.finished) lines.push({ text: `+${f.points} đá ${STONE_NAME[f.stone]}`, tone: 'good' })
  for (const b of preview.broken) lines.push({ text: `Phá đá ${STONE_NAME[b]}`, tone: 'bad' })
  if (lines.length === 0 && !touch) return null
  if (touch) lines.push({ text: 'Chạm lần nữa để đặt', tone: 'hint' })
  const h = lines.length * 30 + 12
  const top = y - R - h - 6 < 0
  return (
    <motion.g className="tip" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} pointerEvents="none">
      <foreignObject x={x - 110} y={top ? y + R + 4 : y - R - h - 6} width={220} height={h}>
        <div className="tip-box">{lines.map((l) => <span key={l.text} className={l.tone}>{l.text}</span>)}</div>
      </foreignObject>
    </motion.g>
  )
}
