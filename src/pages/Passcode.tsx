import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { CodeInput } from '../components/CodeInput'
import { Mascot } from '../components/Icon'
import { SubHeader } from '../components/ui'
import { signOut } from '../lib/auth'
import { checkPasscode, clearPasscode, hasPasscode, LOCK_AFTER_MS, passcodeSupported, setPasscode } from '../lib/passcode'
import { toast } from '../lib/toast'

/** Covers the whole app until the passcode is entered. */
export function PasscodeGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(hasPasscode)
  const [error, setError] = useState('')
  const left = useRef(0)
  useEffect(() => {
    const change = () => {
      if (document.hidden) left.current = Date.now()
      else if (left.current && Date.now() - left.current > LOCK_AFTER_MS && hasPasscode()) setLocked(true)
    }
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  if (!locked) return children

  const check = async (code: string) => {
    const result = await checkPasscode(code)
    if (result === 'ok') { setError(''); setLocked(false) }
    else if (result === 'locked-out') await signOut()
    else setError(`Wrong passcode. ${result} ${result === 1 ? 'try' : 'tries'} left.`)
  }
  return (
    <main className="gate">
      <Mascot size={88} />
      <h1>Welcome back</h1>
      <p>Enter your passcode.</p>
      <CodeInput onComplete={check} label="Passcode" />
      <p className="error" role="alert">{error}</p>
      <button type="button" className="link" onClick={() => signOut()}>Forgot it? Sign out</button>
    </main>
  )
}

export function PasscodeSettings() {
  const navigate = useNavigate()
  const [on, setOn] = useState(hasPasscode)
  const [first, setFirst] = useState('')
  const done = (text: string) => { toast(text); navigate('/more', { replace: true }) }

  const enter = async (code: string) => {
    if (on) {
      const result = await checkPasscode(code)
      if (result === 'locked-out') return signOut()
      if (result !== 'ok') return toast(`Wrong passcode. ${result} left.`)
      clearPasscode()
      setOn(false)
      return done('Passcode turned off')
    }
    if (!first) return setFirst(code)
    if (first !== code) { setFirst(''); return toast('Those didn’t match. Start again.') }
    await setPasscode(code)
    done('Passcode turned on')
  }
  return (
    <main className="page no-tabs">
      <SubHeader title="Passcode" fallback="/more" />
      <div className="gate inline">
        {!passcodeSupported() ? <p>The passcode needs a secure (https) address. It works on your real site and on localhost, but not when testing over Wi-Fi.</p> : (
          <>
            <h2>{on ? 'Enter your passcode to turn it off' : first ? 'Type it once more' : 'Choose a 6-digit passcode'}</h2>
            <CodeInput key={first} onComplete={enter} label="Passcode" />
            <p>CORA asks for it when you open the app or come back after a minute. After 5 wrong tries it signs you out. It covers this device only.</p>
          </>
        )}
      </div>
    </main>
  )
}
