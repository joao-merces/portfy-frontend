import { useState } from 'react'

/**
 * Página atual de uma lista. Volta para a primeira página quando `resetKey`
 * muda (outra ordenação ou outro filtro) e nunca passa da última.
 */
export function usePagination(totalItems: number, pageSize: number, resetKey: string) {
  const [state, setState] = useState({ page: 0, key: resetKey })
  const pageCount = Math.max(1, Math.ceil(totalItems / pageSize))
  const page = state.key === resetKey ? Math.min(state.page, pageCount - 1) : 0

  return {
    page,
    pageCount,
    pageSize,
    totalItems,
    start: page * pageSize,
    end: Math.min(totalItems, (page + 1) * pageSize),
    setPage: (next: number) =>
      setState({ page: Math.max(0, Math.min(next, pageCount - 1)), key: resetKey }),
  }
}
