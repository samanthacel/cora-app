import type { Factor } from '@supabase/supabase-js'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CodeInput } from '../components/CodeInput'
import { Confirm, Loading, SubHeader } from '../components/ui'
import { signOut } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'

export function Security() {
  const [ending, setEnding] = useState(false)
  return (
    <main className="page no-tabs">
      <SubHeader title="Login & security" fallback="/more" />
      <TwoStep />
      <Password />
      <section className="card pad stack">
        <h2>Lost a device?</h2>
        <p className="hint">Signs you out everywhere, including here.</p>
        <button type="button" className="secondary warn" onClick={() => setEnding(true)}>Sign out on all devices</button>
      </section>
      {ending && <Confirm title="Sign out everywhere?" text="Other devices lose access within an hour at most." action="Sign out everywhere" onClose={() => setEnding(false)} onConfirm={() => signOut('global')} />}
    </main>
  )
}

function TwoStep() {
  const [factors, setFactors] = useState<Factor[] | null>(null)
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string; uri: string } | null>(null)
  const [confirming, setConfirming] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) return toast(error.message)
    setFactors(data.all)
  }, [])
  useEffect(() => { load() }, [load])

  const verified = factors?.find((f) => f.status === 'verified' && f.factor_type === 'totp')

  const start = async () => {
    // Clear half-finished attempts, otherwise the name is already taken.
    for (const f of factors ?? []) if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'CORA', issuer: 'CORA' })
    if (error) return toast(error.message)
    setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri })
  }
  const verify = async (code: string) => {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: setup!.id, code })
    if (error) return toast('That code didn’t work. Wait for the next one.')
    setSetup(null)
    toast('Two-step login is on')
    await load()
  }
  const turnOff = async () => {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: verified!.id })
    if (error) toast(error.message)
    else await supabase.auth.refreshSession()
    setConfirming(false)
    await load()
  }

  return (
    <section className="card pad stack">
      <div className="between"><h2>Two-step login</h2>{factors && <span className="badge">{verified ? 'On' : 'Off'}</span>}</div>
      {!factors ? <Loading /> : verified ? (
        <>
          <p className="hint">Your password alone can’t open your data. The database asks for the code too.</p>
          <button type="button" className="secondary warn" onClick={() => setConfirming(true)}>Turn off</button>
        </>
      ) : setup ? (
        <>
          <p className="hint">On this iPhone, tap the button below. On another device, scan the code.</p>
          <a className="primary" href={setup.uri}>Open in Passwords app</a>
          <img className="qr" src={setup.qr} alt="QR code for your authenticator app" width="180" height="180" />
          <p className="hint">Or type this key in by hand:</p>
          <code className="secret">{setup.secret}</code>
          <p className="field-label">Then enter the 6-digit code it shows</p>
          <CodeInput onComplete={verify} label="Code from your authenticator app" oneTime />
        </>
      ) : (
        <>
          <p className="hint">Strongly recommended. After your password, CORA also asks for a code from your phone.</p>
          <button type="button" className="primary" onClick={start}>Turn on</button>
        </>
      )}
      {confirming && <Confirm title="Turn off two-step login?" text="After this, your password alone opens your data." action="Turn off" onClose={() => setConfirming(false)} onConfirm={turnOff} />}
    </section>
  )
}

function Password() {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: value })
    setBusy(false)
    toast(error ? error.message : 'Password changed')
    if (!error) setValue('')
  }
  return (
    <form className="card pad stack" onSubmit={submit}>
      <h2>Change password</h2>
      <input className="field" type="password" aria-label="New password" placeholder="New password, 12 characters or more" autoComplete="new-password" minLength={12} required value={value} onChange={(e) => setValue(e.target.value)} />
      <button className="secondary" disabled={busy || value.length < 12}>Change password</button>
    </form>
  )
}
