import { useEffect, useRef } from 'react'
import { animate, createScope } from 'animejs'
import type { ToastMessage } from './useToast'
import { Icon } from './Icon'

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null
  onDismiss: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    if (!toast || !root.current) return

    const timer = window.setTimeout(onDismiss, 4200)

    if (reduced) {
      return () => window.clearTimeout(timer)
    }

    const scope = createScope({ root }).add(() => {
      animate(root.current!, {
        opacity: [0, 1],
        translateY: [10, 0],
        duration: 220,
        ease: 'outQuad',
      })
    })

    return () => {
      window.clearTimeout(timer)
      scope.revert()
    }
  }, [toast, reduced, onDismiss])

  if (!toast) return null

  return (
    <div
      ref={root}
      className={`toast toast--${toast.tone}`}
      role={toast.tone === 'error' ? 'alert' : 'status'}
    >
      <span>{toast.message}</span>
      <button type="button" className="toast-close" onClick={onDismiss} aria-label="Fechar aviso">
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}
