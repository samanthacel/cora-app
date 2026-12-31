import { useState, type FormEvent } from 'react'
import { Mascot } from '../components/Icon'
import { CodeInput } from '../components/CodeInput'
import { signOut } from '../lib/auth'
import { supabase } from '../lib/supabase'

const friendly = (e: { message: string; status?: number }) =>
  e.status === 429 ? 'Too many tries. Wait a few minutes.'
  : /invalid login/i.test(e.message) ? 'That email or password isn’t right.'
  : /fetch|load failed|network/i.test(e.message) || e.status === 0 ? 'Can’t reach the server. Check your connection.'
  : e.message

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError(friendly(error))
    setBusy(false)
  }
  return (
    <main className="gate">
      <Mascot size={88} />
      <h1>CORA</h1>
      <p>Your money, just for you.</p>
      <form onSubmit={submit}>
        <input className="field" type="email" name="email" aria-label="Email" placeholder="Email" autoComplete="username" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="field" type="password" name="password" aria-label="Password" placeholder="Password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <p className="error" role="alert">{error}</p>
        <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  )
}

export function SecondStep() {
  const [error, setError] = useState('')
  const verify = async (code: string) => {
    setError('')
    const { data, error: listError } = await supabase.auth.mfa.listFactors()
    const factor = data?.totp.find((f) => f.status === 'verified')
    if (listError || !factor) return setError('Couldn’t start two-step login. Sign out and try again.')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
    if (error) setError(/fetch|load failed/i.test(error.message) ? friendly(error) : 'That code didn’t work. Wait for the next one.')
  }
  return (
    <main className="gate">
      <Mascot size={88} />
      <h1>One more step</h1>
      <p>Enter the 6-digit code from your Passwords or authenticator app.</p>
      <CodeInput onComplete={verify} label="Two-step code" oneTime />
      <p className="error" role="alert">{error}</p>
      <button type="button" className="link" onClick={() => signOut()}>Use another account</button>
    </main>
  )
}
