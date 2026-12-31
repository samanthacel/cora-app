// A six-digit lock for this device only. It keeps someone who picks up your
// unlocked phone out of the app. It is NOT what protects the database; your
// password, two-step login and the database rules do that.

const KEY = 'cora-passcode'
const MAX_TRIES = 5
export const LOCK_AFTER_MS = 60_000

interface Stored { salt: string; hash: string; fails: number }

const read = (): Stored | null => JSON.parse(localStorage.getItem(KEY) ?? 'null')
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')

/** Browsers only allow the needed encryption on https:// or localhost. */
export const passcodeSupported = () => window.isSecureContext && !!crypto.subtle
export const hasPasscode = () => read() !== null
export const clearPasscode = () => localStorage.removeItem(KEY)

async function derive(code: string, salt: string) {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 310_000 }, key, 256))
}

export async function setPasscode(code: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)))
  localStorage.setItem(KEY, JSON.stringify({ salt, hash: await derive(code, salt), fails: 0 } satisfies Stored))
}

/** Returns 'ok', the number of tries left, or 'locked-out'. */
export async function checkPasscode(code: string): Promise<'ok' | 'locked-out' | number> {
  const s = read()
  if (!s) return 'ok'
  // Count the try before checking it, so closing the app mid-check doesn't give a free one.
  const fails = s.fails + 1
  localStorage.setItem(KEY, JSON.stringify({ ...s, fails }))
  if ((await derive(code, s.salt)) === s.hash) {
    localStorage.setItem(KEY, JSON.stringify({ ...s, fails: 0 }))
    return 'ok'
  }
  return fails >= MAX_TRIES ? 'locked-out' : MAX_TRIES - fails
}
