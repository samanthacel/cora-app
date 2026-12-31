import { useState } from 'react'

/** Six boxes on top of one real input, so iPhone autofill and paste work. */
export function CodeInput({ onComplete, label, oneTime }: { onComplete: (code: string) => Promise<unknown> | void; label: string; oneTime?: boolean }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const change = async (raw: string) => {
    if (busy) return
    const next = raw.replace(/\D/g, '').slice(0, 6)
    setCode(next)
    if (next.length < 6) return
    setBusy(true)
    await onComplete(next)
    setBusy(false)
    setCode('')
  }
  return (
    <label className="code" aria-busy={busy}>
      <input autoFocus inputMode="numeric" pattern="\d*" autoComplete={oneTime ? 'one-time-code' : 'off'} aria-label={label} value={code} onChange={(e) => change(e.target.value)} />
      {Array.from({ length: 6 }, (_, i) => <i key={i} className={i < code.length ? 'filled' : undefined}>{oneTime ? code[i] : ''}</i>)}
    </label>
  )
}
