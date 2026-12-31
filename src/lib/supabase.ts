import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

if (!url || !key) throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_KEY are missing. See README.md.')
if (key.startsWith('sb_secret_')) throw new Error('That is the SECRET key. Use the publishable key instead.')

export const supabase = createClient(new URL(url, window.location.origin).href, key, {
  auth: { storageKey: 'cora-auth', detectSessionInUrl: false },
})
