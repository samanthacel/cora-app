import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { queryClient } from './api'
import { clearPasscode } from './passcode'
import { supabase } from './supabase'

export type AuthState = 'loading' | 'signed-out' | 'needs-code' | 'ready'

export function useAuth(): AuthState {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [state, setState] = useState<AuthState>('loading')

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (session === undefined) return
    if (!session) {
      queryClient.clear()
      return setState('signed-out')
    }
    let current = true
    // The database enforces this too; here it only decides which screen to show.
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (current) setState(data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2' ? 'needs-code' : 'ready')
    })
    return () => { current = false }
  }, [session])

  return state
}

export async function signOut(scope: 'local' | 'global' = 'local') {
  clearPasscode()
  const { error } = await supabase.auth.signOut({ scope })
  window.history.replaceState(null, '', '/') // the next login starts at the Ledger
  // Offline? Still remove the login from this device.
  if (error) {
    localStorage.removeItem('cora-auth')
    window.location.reload()
  }
}
