import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { animate } from 'animejs'
import { EASE, MOTION } from '../../lib/motion'

interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

export function Modal({ open, title, onClose, children }: ModalProps) {
  const backdrop = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return

    const previous = document.activeElement as HTMLElement | null
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'

    panel.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus()

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (backdrop.current) {
        animate(backdrop.current, { opacity: [0, 1], duration: MOTION.standard - 40, ease: EASE.enter })
      }
      if (panel.current) {
        animate(panel.current, {
          opacity: [0, 1],
          scale: [0.96, 1],
          translateY: [8, 0],
          // Elemento "pesado": um pouco mais longo que um aviso, sem passar do ponto.
          duration: MOTION.standard + 40,
          ease: EASE.enter,
        })
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCloseRef.current()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div
      ref={backdrop}
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div ref={panel} className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 className="modal-title" id={titleId}>
          {title}
        </h2>
        {children}
      </div>
    </div>,
    document.body,
  )
}
