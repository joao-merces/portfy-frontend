import { useCallback, useRef, useState } from 'react'

export type ToastTone = 'success' | 'error'

export interface ToastMessage {
  id: number
  message: string
  tone: ToastTone
}

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const nextId = useRef(0)

  const showToast = useCallback((message: string, tone: ToastTone = 'success') => {
    nextId.current += 1
    setToast({ id: nextId.current, message, tone })
  }, [])

  const dismissToast = useCallback(() => {
    setToast(null)
  }, [])

  return { toast, showToast, dismissToast }
}
