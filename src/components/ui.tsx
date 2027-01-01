import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { pressKey, prettyExpr, hasOperator, type CalcKey } from '../lib/calc'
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

const PAD: { key: CalcKey; text?: string; icon?: string; label: string; cls?: string }[] = [
  { key: 'clear', icon: 'close', label: 'Clear', cls: 'clear' },
  { key: '/', text: '÷', label: 'Divide', cls: 'op' },
  { key: '*', text: '×', label: 'Multiply', cls: 'op' },
  { key: 'back', icon: 'backspace', label: 'Delete', cls: 'back' },
  { key: '7', text: '7', label: '7' },
  { key: '8', text: '8', label: '8' },
  { key: '9', text: '9', label: '9' },
  { key: '-', text: '−', label: 'Minus', cls: 'op' },
  { key: '4', text: '4', label: '4' },
  { key: '5', text: '5', label: '5' },
  { key: '6', text: '6', label: '6' },
  { key: '+', text: '+', label: 'Plus', cls: 'op' },
  { key: '1', text: '1', label: '1' },
  { key: '2', text: '2', label: '2' },
  { key: '3', text: '3', label: '3' },
  { key: 'equals', icon: 'check', label: 'Calculate', cls: 'eq' },
  { key: '000', text: '000', label: '000' },
  { key: '0', text: '0', label: '0' },
  { key: '.', text: ',', label: 'Decimal' },
]

export function Keypad({ expr, onExpr }: { expr: string; onExpr: (next: string) => void }) {
  // On a computer, the number and operator keys work too (unless you're typing in a field).
  const latest = useRef({ expr, onExpr })
  latest.current = { expr, onExpr }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const tag = t?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      let k: CalcKey | null = null
      if (/^\d$/.test(e.key)) k = e.key as CalcKey
      else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') k = e.key
      else if (e.key === 'x' || e.key === 'X') k = '*'
      else if (e.key === '.' || e.key === ',') k = '.'
      else if (e.key === 'Enter' || e.key === '=') k = 'equals'
      else if (e.key === 'Backspace') k = 'back'
      else if (e.key === 'Delete' || e.key === 'c' || e.key === 'C') k = 'clear'
      if (!k) return
      e.preventDefault()
      latest.current.onExpr(pressKey(latest.current.expr, k))
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
  const last = expr.at(-1)
  return (
    <div className="keypad">
      {PAD.map((b) => (
        <button
          type="button"
          key={b.key}
          className={b.cls}
          aria-label={b.label}
          aria-pressed={b.cls === 'op' ? last === b.key : undefined}
          onClick={() => onExpr(pressKey(expr, b.key))}
        >
          {b.icon ? <Icon name={b.icon} size={b.key === 'equals' ? 24 : 22} weight={b.key === 'equals' ? 3 : 2.4} /> : b.text}
        </button>
      ))}
    </div>
  )
}

/** The small rose line above the big amount: the expression, or a hint instead. */
export function AmountLine({ expr, hint }: { expr: string; hint?: string | null }) {
  const text = expr && hint ? hint : hasOperator(expr) ? prettyExpr(expr) : ''
  return <div className="amount-expr" dir="ltr">{text}</div>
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
