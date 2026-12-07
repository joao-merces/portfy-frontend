import { useEffect, useRef } from 'react'
import { animate, createScope } from 'animejs'
import type { JSAnimation } from 'animejs'
import { EASE, MOTION } from '../../lib/motion'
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
  // Fecha com uma saída curta (mais rápida que a entrada, acelerando); sem
  // movimento, fecha na hora. O botão de fechar usa o mesmo caminho.
  const dismissRef = useRef(onDismiss)

  useEffect(() => {
    if (!toast || !root.current) return

    let exit: JSAnimation | null = null
    function dismiss() {
      if (reduced || !root.current) {
        onDismiss()
        return
      }
      if (exit) return
      exit = animate(root.current, {
        opacity: [1, 0],
        translateY: [0, 6],
        duration: MOTION.quick + 40,
        ease: EASE.exit,
        onComplete: () => onDismiss(),
      })
    }
    dismissRef.current = dismiss

    const timer = window.setTimeout(dismiss, 4200)

    if (reduced) {
      return () => window.clearTimeout(timer)
    }

    const scope = createScope({ root }).add(() => {
      animate(root.current!, {
        opacity: [0, 1],
        translateY: [10, 0],
        duration: MOTION.standard,
        ease: EASE.enter,
      })
    })

    return () => {
      window.clearTimeout(timer)
      // Um aviso novo chegou no meio da saída: a saída não pode fechar o novo.
      exit?.cancel()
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
      <button type="button" className="toast-close" onClick={() => dismissRef.current()} aria-label="Fechar aviso">
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}
