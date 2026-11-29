import type { ReactNode } from 'react'

export function Stat({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="stat">
      <dt className="stat-term">{term}</dt>
      <dd className="stat-value num">{children}</dd>
    </div>
  )
}
