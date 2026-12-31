import { useSyncExternalStore } from 'react'

let message = ''
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function toast(text: string) {
  message = text
  emit()
  clearTimeout(timer)
  timer = setTimeout(() => { message = ''; emit() }, 4500)
}

export const useToast = () =>
  useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => message)
