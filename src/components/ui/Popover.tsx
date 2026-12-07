import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { animate, createScope } from 'animejs'
import { EASE, MOTION } from '../../lib/motion'

interface PopoverProps {
  label: ReactNode
  panelLabel: string
  align?: 'start' | 'end'
  className?: string
  panelClassName?: string
  dataField?: string
  disabled?: boolean
  children: (close: () => void) => ReactNode
}

export function Popover({
  label,
  panelLabel,
  align = 'end',
  className = '',
  panelClassName = '',
  dataField,
  disabled = false,
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const wasOpen = useRef(false)

  useEffect(() => {
    if (wasOpen.current && !open) {
      trigger.current?.focus()
    }
    wasOpen.current = open
  }, [open])

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (!open || !panel.current) return

    panel.current.querySelector<HTMLElement>('input, select, button, textarea')?.focus()

    if (reduced) return

    const scope = createScope({ root: panel }).add(() => {
      animate(panel.current!, {
        opacity: [0, 1],
        translateY: [-6, 0],
        duration: MOTION.standard - 40,
        ease: EASE.enter,
      })
    })

    return () => scope.revert()
  }, [open, reduced])

  function close() {
    setOpen(false)
  }

  return (
    <div className="popover" ref={root}>
      <button
        ref={trigger}
        type="button"
        className={['popover-trigger', className].filter(Boolean).join(' ')}
        data-field={dataField}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </button>
      {open && (
        <div
          ref={panel}
          className={['popover-panel', `popover-panel--${align}`, panelClassName]
            .filter(Boolean)
            .join(' ')}
          id={panelId}
          role="dialog"
          aria-label={panelLabel}
        >
          {children(close)}
        </div>
      )}
    </div>
  )
}
