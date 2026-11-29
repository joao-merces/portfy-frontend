import type { ReactNode } from 'react'

export function Panel({
  title,
  note,
  className = '',
  children,
}: {
  title?: string
  note?: string
  className?: string
  children: ReactNode
}) {
  return (
    <section className={['panel', className].filter(Boolean).join(' ')}>
      {(title || note) && (
        <div className="panel-head">
          {title && <h2 className="panel-title">{title}</h2>}
          {note && <p className="panel-note">{note}</p>}
        </div>
      )}
      {children}
    </section>
  )
}
