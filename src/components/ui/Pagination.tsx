import type { usePagination } from '../../lib/pagination'

/** Navegação entre páginas de uma tabela. Some quando tudo cabe numa página. */
export function Pagination({
  pagination,
  itemLabel,
}: {
  pagination: ReturnType<typeof usePagination>
  /** Plural do que está sendo listado, ex.: "operações". */
  itemLabel: string
}) {
  const { page, pageCount, start, end, totalItems, setPage } = pagination
  if (pageCount <= 1) return null

  return (
    <nav className="pagination" aria-label={`Páginas de ${itemLabel}`}>
      <span className="pagination-status num">
        {start + 1}–{end} de {totalItems} {itemLabel}
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="pagination-button"
          onClick={() => setPage(page - 1)}
          disabled={page === 0}
        >
          Anterior
        </button>
        <span className="pagination-page num" aria-current="page">
          {page + 1} / {pageCount}
        </span>
        <button
          type="button"
          className="pagination-button"
          onClick={() => setPage(page + 1)}
          disabled={page >= pageCount - 1}
        >
          Próxima
        </button>
      </div>
    </nav>
  )
}
