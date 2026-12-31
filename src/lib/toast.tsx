import { useSyncExternalStore } from 'react'

export type ToastAction = { label: string; run: () => void }
type ToastState = { text: string; action?: ToastAction } | null

let state: ToastState = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function toast(text: string, action?: ToastAction) {
  state = { text, action }
  emit()
  clearTimeout(timer)
  timer = setTimeout(() => { state = null; emit() }, 4500)
}

export function clearToast() {
  state = null
  clearTimeout(timer)
  emit()
}

export const useToast = () =>
  useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => state)
