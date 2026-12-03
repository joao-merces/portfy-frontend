import { useState } from 'react'

export type SortDirection = 'asc' | 'desc'

export interface SortState<K extends string> {
  key: K
  direction: SortDirection
}

export type SortValue = string | number | null | undefined

/**
 * Estado de ordenação de uma tabela. Clicar na coluna ativa inverte a direção;
 * clicar em outra começa pela direção mais útil para ela (texto de A a Z,
 * números do maior para o menor).
 */
export function useSort<K extends string>(initial: SortState<K>) {
  const [sort, setSort] = useState<SortState<K>>(initial)

  function toggle(key: K, firstDirection: SortDirection) {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'desc' ? 'asc' : 'desc' }
        : { key, direction: firstDirection },
    )
  }

  return { sort, toggle }
}

const textCollator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

/** Ordena sem alterar a lista. Valores ausentes ficam sempre no fim. */
export function sortRows<T, K extends string>(
  rows: readonly T[],
  sort: SortState<K>,
  valueOf: (row: T, key: K) => SortValue,
): T[] {
  const factor = sort.direction === 'asc' ? 1 : -1

  return rows
    .map((row, index) => ({ row, index, value: valueOf(row, sort.key) }))
    .sort((left, right) => {
      const leftMissing = left.value === null || left.value === undefined || Number.isNaN(left.value)
      const rightMissing = right.value === null || right.value === undefined || Number.isNaN(right.value)
      if (leftMissing || rightMissing) {
        return leftMissing === rightMissing ? left.index - right.index : leftMissing ? 1 : -1
      }

      const order =
        typeof left.value === 'number' && typeof right.value === 'number'
          ? left.value - right.value
          : textCollator.compare(String(left.value), String(right.value))
      // Empates mantêm a ordem original, deixando a ordenação estável.
      return order === 0 ? left.index - right.index : order * factor
    })
    .map(({ row }) => row)
}
