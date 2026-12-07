import type { ReactNode } from 'react'
import type { SortDirection, SortState } from '../../lib/sorting'
import { Icon } from './Icon'

/** Cabeçalho de coluna que ordena a tabela ao ser clicado. */
export function SortHeader<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  numeric = false,
  className = '',
}: {
  label: ReactNode
  sortKey: K
  sort: SortState<K>
  onSort: (key: K, firstDirection: SortDirection) => void
  /** Colunas numéricas alinham à direita e começam do maior valor. */
  numeric?: boolean
  className?: string
}) {
  const active = sort.key === sortKey
  const ariaSort = active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={[numeric ? 'cell-num' : '', className].filter(Boolean).join(' ') || undefined}
    >
      <button
        type="button"
        className="sort-button"
        data-active={active || undefined}
        onClick={() => onSort(sortKey, numeric ? 'desc' : 'asc')}
      >
        {label}
        <Icon name={active ? (sort.direction === 'asc' ? 'sortAsc' : 'sortDesc') : 'sortNone'} size={12} />
      </button>
    </th>
  )
}
