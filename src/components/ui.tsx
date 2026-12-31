import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { MONTHS, monthLabel } from '../lib/dates'
import { useMoney } from '../lib/money'
import { Icon } from './Icon'

export const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

export function RoundButton({ icon, label, onClick, dark, plain, type = 'button' }: {
  icon: string; label: string; onClick?: () => void; dark?: boolean; plain?: boolean; type?: 'button' | 'submit'
}) {
  return (
    <button type={type} className={cx(plain ? 'eye' : 'round', dark && 'dark')} aria-label={label} onClick={onClick}>
      <Icon name={icon} weight={icon === 'plus' ? 3 : 2.4} />
    </button>
  )
}

export function HideButton({ plain }: { plain?: boolean }) {
  const { hidden, toggle } = useMoney()
  return (
    <button type="button" className={plain ? 'eye' : 'round'} aria-pressed={hidden} aria-label={hidden ? 'Show amounts' : 'Hide amounts'} onClick={toggle}>
      <Icon name={hidden ? 'eyeOff' : 'eye'} weight={2.2} />
    </button>
  )
}

/** Title bar for sub-pages. Goes back in history, or to `fallback` after a direct visit. */
export function SubHeader({ title, sub, fallback, icon = 'left', right }: {
  title: string; sub?: string; fallback: string; icon?: 'left' | 'close'; right?: ReactNode
}) {
  const navigate = useNavigate()
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }))
  return (
    <header className="sub-header">
      <div className="side"><RoundButton icon={icon} label={icon === 'close' ? 'Close' : 'Back'} onClick={back} /></div>
      <div className="mid"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      <div className="side end">{right}</div>
    </header>
  )
}

export function Segmented<T extends string>({ options, value, onChange, label, wide }: {
  options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string; wide?: boolean
}) {
  return (
    <div role="group" aria-label={label} className={cx('segmented', wide && 'wide')}>
      {options.map(([v, text]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

export function Stepper({ label, onStep, className }: { label: string; onStep: (by: 1 | -1) => void; className?: string }) {
  return (
    <div className={cx('stepper', className)}>
      <button type="button" aria-label="Previous" onClick={() => onStep(-1)}><Icon name="left" size={16} weight={2.6} /></button>
      <span aria-live="polite">{label}</span>
      <button type="button" aria-label="Next" onClick={() => onStep(1)}><Icon name="right" size={16} weight={2.6} /></button>
    </div>
  )
}
export const MonthStepper = ({ month, onChange, className }: { month: number; onChange: (m: number) => void; className?: string }) => (
  <Stepper label={monthLabel(month)} onStep={(by) => onChange(month + by)} className={className} />
)

/** Bottom pop-up on phones, centred box on larger screens. */
export function Sheet({ title, onClose, children, head, className }: {
  title: string; onClose: () => void; children: ReactNode; head?: ReactNode; className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; t: number; dy: number; active: boolean; veto: boolean } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    d.focus() // not the first field: that would pop the iPhone keyboard open
    document.documentElement.classList.add('sheet-open')
    return () => {
      clearTimeout(timer.current)
      d.close()
      if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('sheet-open')
    }
  }, [])

  const down = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const veto = !!(e.target as HTMLElement).closest('input, textarea, select, button, a, .keypad, .tiles, .chips, .inset-chips')
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), dy: 0, active: false, veto }
  }
  const move = (e: ReactPointerEvent) => {
    const d = drag.current
    const el = ref.current
    if (!d || d.id !== e.pointerId || d.veto || !el) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.active) {
      if (dy <= 8 || Math.abs(dx) > Math.abs(dy) || (body.current?.scrollTop ?? 0) > 0) return
      d.active = true
      d.t = performance.now()
      el.classList.add('dragging')
      el.setPointerCapture(e.pointerId)
    }
    d.dy = dy
    el.style.transform = `translateY(${dy}px)`
    el.style.setProperty('--fade', String(Math.max(0, 1 - dy / 300)))
  }
  const end = (e: ReactPointerEvent) => {
    const d = drag.current
    const el = ref.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.active || !el) return
    el.classList.remove('dragging')
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
    const velocity = d.dy / Math.max(1, performance.now() - d.t)
    if (d.dy > 120 || velocity > 0.5) {
      const instant = matchMedia('(prefers-reduced-motion: reduce)').matches
      el.style.transform = 'translateY(100%)'
      el.style.setProperty('--fade', '0')
      timer.current = setTimeout(onClose, instant ? 0 : 200)
    } else {
      el.style.transform = ''
      el.style.setProperty('--fade', '1')
    }
  }

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={cx('sheet', className)}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === ref.current && onClose()}
      onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
    >
      <div ref={body} className="sheet-body">
        <div className="grabber" />
        <div className="sheet-head">
          <RoundButton icon="close" label="Close" onClick={onClose} />
          {head ?? <h2>{title}</h2>}
          <div className="spacer" />
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({ title, text, action, onConfirm, onClose, busy }: {
  title: string; text: string; action: string; onConfirm: () => void; onClose: () => void; busy?: boolean
}) {
  return (
    <Sheet title={title} onClose={onClose} className="small">
      <p className="note center">{text}</p>
      <button type="button" className="primary danger" onClick={onConfirm} disabled={busy}>{action}</button>
    </Sheet>
  )
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'back']
export const press = (amount: string, key: string) => {
  const next = key === 'back' ? amount.slice(0, -1) : (amount + key).replace(/^0+/, '')
  return next.length > 12 ? amount : next
}

export function Keypad({ onKey }: { onKey: (key: string) => void }) {
  // On a computer, the number keys work too (unless you're typing in a field).
  const latest = useRef(onKey)
  latest.current = onKey
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey) return
      if (/^\d$/.test(e.key)) latest.current(e.key)
      if (e.key === 'Backspace') latest.current('back')
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
  return (
    <div className="keypad">
      {KEYS.map((k) => (
        <button type="button" key={k} className={k === 'back' ? 'back' : undefined} aria-label={k === 'back' ? 'Delete' : k} onClick={() => onKey(k)}>
          {k === 'back' ? <Icon name="backspace" size={22} /> : k}
        </button>
      ))}
    </div>
  )
}

export function MonthGrid({ year, isOn, isMid, onPick, range }: {
  year: number; isOn: (m: number) => boolean; isMid?: (m: number) => boolean; onPick: (m: number) => void
  range?: { start: number; end: number | null; today: number }
}) {
  return (
    <div className={cx('month-grid', range && 'range')}>
      {MONTHS.map((label, i) => {
        const m = year * 12 + i
        const start = range?.start === m
        const end = range?.end === m
        const selected = !!range && (range.end === null ? start : m >= range.start && m <= range.end)
        const band = selected && range.end !== null && range.end !== range.start
        return (
          <button type="button" key={label} aria-label={monthLabel(m)} aria-pressed={range ? (start || end) : isOn(m)}
            className={cx('outline', !range && isMid?.(m) && 'between', range && cx(
              band && 'band', band && (i % 4 === 0 || start) && 'row-start', band && (i % 4 === 3 || end) && 'row-end',
              (start || end) && 'solid', range.today === m && 'today'))}
            onClick={() => onPick(m)}>
            {label}
          </button>
        )
      })}
    </div>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="empty"><p>{children}</p></div>
export const Loading = () => <div className="empty" role="status">Loading…</div>
