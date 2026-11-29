import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export function Stat({
  term,
  icon,
  children,
}: {
  term: string
  icon?: IconName
  children: ReactNode
}) {
  return (
    <div className="stat">
      <dt className="stat-term">
        {icon && <Icon name={icon} size={15} />}
        {term}
      </dt>
      <dd className="stat-value num">{children}</dd>
    </div>
  )
}
