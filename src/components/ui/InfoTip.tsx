import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

/**
 * Ícone "?" que explica um número. Abre ao passar o mouse, ao focar pelo
 * teclado ou ao tocar; fecha com Esc ou ao sair.
 */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  const [open, setOpen] = useState(false)

  return (
    <span
      className="info-tip"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="info-tip-button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false)
        }}
      >
        <Icon name="help" size={14} />
      </button>
      {open && (
        <span className="info-tip-bubble" role="tooltip" id={id}>
          {children}
        </span>
      )}
    </span>
  )
}
