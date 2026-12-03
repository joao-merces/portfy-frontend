import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { InfoTip } from './InfoTip'

export function Stat({
  term,
  icon,
  hint,
  children,
}: {
  term: string
  icon?: IconName
  /** Explicação de como o número é calculado, mostrada num "?" ao lado do nome. */
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="stat">
      <dt className="stat-term">
        {icon && <Icon name={icon} size={15} />}
        {term}
        {hint && <InfoTip label={`Como ${term.toLocaleLowerCase('pt-BR')} é calculado`}>{hint}</InfoTip>}
      </dt>
      <dd className="stat-value num">{children}</dd>
    </div>
  )
}
