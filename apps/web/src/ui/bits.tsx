import { motion } from 'framer-motion'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useStore } from '../store.ts'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'pink' | 'teal' | 'cream' | 'ghost'; small?: boolean; big?: boolean }
export function Btn({ tone = 'teal', small, big, className = '', ...rest }: BtnProps) {
  return <button type="button" className={`btn ${tone} ${small ? 'small' : ''} ${big ? 'big' : ''} ${className}`} {...rest} />
}

export const Avatar = ({ kind, size }: { kind: string; size?: number }) => (
  <img className="avatar" src={`art/avatar_${kind}.png`} alt="" style={size ? { width: size, height: size } : undefined} />
)

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="sheet paper" role="dialog" aria-label={title} initial={{ y: 24, scale: 0.98 }} animate={{ y: 0, scale: 1 }} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
        <Btn tone="ghost" onClick={onClose}>Đóng</Btn>
      </motion.div>
    </motion.div>
  )
}

export function Toggles() {
  const { prefs, setPrefs } = useStore()
  return (
    <div className="toggles">
      <button type="button" className="toggle" aria-pressed={prefs.symbols} onClick={() => setPrefs({ symbols: !prefs.symbols })}>Ký hiệu màu<i /></button>
      <button type="button" className="toggle" aria-pressed={prefs.fast} onClick={() => setPrefs({ fast: !prefs.fast })}>Bot đi nhanh<i /></button>
    </div>
  )
}

export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; hint?: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div>
        {options.map((o) => (
          <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
            {o.label}{o.hint && <small>{o.hint}</small>}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
