import type { ReactNode } from 'react'
import { usePagination } from '../../lib/pagination'
import { sortRows, useSort } from '../../lib/sorting'
import type { SortDirection, SortState, SortValue } from '../../lib/sorting'
import { Pagination } from './Pagination'
import { SortHeader } from './SortHeader'

export interface DataTableColumn<T> {
  /** Identifica a coluna; nas ordenáveis, é também a chave da ordenação. */
  id: string
  header: ReactNode
  /** Conteúdo da célula. */
  cell: (row: T) => ReactNode
  /** Alinha à direita, usa algarismos tabulares e ordena do maior para o menor. */
  numeric?: boolean
  /** Valor usado para ordenar; sem ele, a coluna não ordena. */
  sortValue?: (row: T) => SortValue
  /** Classes da célula, fixas ou por linha (ex.: verde/vermelho pelo sinal). */
  className?: string | ((row: T) => string | undefined)
  headerClassName?: string
  /** A célula identifica a linha (`<th scope="row">`), como o ano numa tabela por mês. */
  rowHeader?: boolean
}

/**
 * Tabela de dados do app: cabeçalhos ordenáveis, paginação opcional, rodapé
 * de totais e rolagem horizontal em telas estreitas.
 *
 * A ordenação fica dentro da tabela, a partir de `initialSort`, ou fora dela
 * com `sort` e `onSort`, quando várias tabelas compartilham a mesma ordem.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  initialSort,
  sort: controlledSort,
  onSort,
  pageSize,
  itemLabel = 'linhas',
  resetKey = '',
  footer,
  className,
  scrollClassName,
  dataField,
}: {
  rows: readonly T[]
  columns: readonly DataTableColumn<T>[]
  rowKey: (row: T) => string | number
  initialSort?: SortState<string>
  sort?: SortState<string>
  onSort?: (key: string, firstDirection: SortDirection) => void
  /** Linhas por página; sem ele, mostra todas. */
  pageSize?: number
  /** Plural do que está sendo listado, para a paginação: "pagamentos". */
  itemLabel?: string
  /** Muda quando os dados mudam de recorte (outro período): volta à primeira página. */
  resetKey?: string
  /** Linhas do rodapé (`<tr>`), como totais. */
  footer?: ReactNode
  className?: string
  /** Classe extra da área de rolagem (ex.: altura máxima de uma prévia). */
  scrollClassName?: string
  dataField?: string
}) {
  const internal = useSort<string>(initialSort ?? { key: '', direction: 'desc' })
  const sort = controlledSort ?? internal.sort
  const toggle = onSort ?? internal.toggle

  const sortColumn = columns.find((column) => column.id === sort.key && column.sortValue)
  const sorted = sortColumn?.sortValue
    ? sortRows(rows, sort, (row) => sortColumn.sortValue!(row))
    : rows

  const pagination = usePagination(
    sorted.length,
    pageSize ?? Math.max(1, sorted.length),
    `${resetKey}|${sort.key}|${sort.direction}`,
  )
  const visible = pageSize ? sorted.slice(pagination.start, pagination.end) : sorted

  return (
    <>
      <div className={['table-scroll', scrollClassName].filter(Boolean).join(' ')} data-field={dataField}>
        <table className={['data-table', className].filter(Boolean).join(' ')}>
          <thead>
            <tr>
              {columns.map((column) => {
                const headerClass = [column.headerClassName].filter(Boolean).join(' ') || undefined
                return column.sortValue ? (
                  <SortHeader
                    key={column.id}
                    label={column.header}
                    sortKey={column.id}
                    sort={sort}
                    onSort={toggle}
                    numeric={column.numeric}
                    className={headerClass}
                  />
                ) : (
                  <th
                    key={column.id}
                    scope="col"
                    className={[column.numeric ? 'cell-num' : '', headerClass].filter(Boolean).join(' ') || undefined}
                  >
                    {column.header}
                  </th>
                )
              })}
            </tr>
          </thead>
          {/* Remonta ao ordenar ou paginar: as linhas novas assentam com uma animação curta. */}
          <tbody className="data-table-body" key={`${sort.key}|${sort.direction}|${pagination.page}`}>
            {visible.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((column) => {
                  const extra = typeof column.className === 'function' ? column.className(row) : column.className
                  const cellClass =
                    [column.numeric ? 'cell-num num' : '', extra].filter(Boolean).join(' ') || undefined
                  return column.rowHeader ? (
                    <th key={column.id} scope="row" className={cellClass}>
                      {column.cell(row)}
                    </th>
                  ) : (
                    <td key={column.id} className={cellClass}>
                      {column.cell(row)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>
      {pageSize && <Pagination pagination={pagination} itemLabel={itemLabel} />}
    </>
  )
}
