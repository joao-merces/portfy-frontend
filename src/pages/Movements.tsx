import { useMemo, useState } from 'react'
import { MovementsChart } from '../components/charts/MovementsChart'
import { DataTable, EmptyState, Icon, Pagination, Panel, PeriodFilter, PriceStack } from '../components/ui'
import type { DataTableColumn } from '../components/ui'
import { dateKey, formatAssetName, formatDate, formatMoney, formatQuantity } from '../lib/format'
import { usePagination } from '../lib/pagination'
import { groupMovements, monthlyMovements, periodStart } from '../lib/portfolio'
import type { MovementGroup, PeriodKey } from '../lib/portfolio'
import { sortRows, useSort } from '../lib/sorting'
import { isUsdAsset } from '../types'
import type { ExchangeRates, Transaction } from '../types'

type MovementSortKey = 'date' | 'asset' | 'operation' | 'quantity' | 'price' | 'total'

const PAGE_SIZE = 20

export function Movements({
  transactions,
  rates,
  now,
}: {
  transactions: Transaction[]
  rates: ExchangeRates
  now: Date
}) {
  const groups = useMemo(() => groupMovements(transactions), [transactions])
  const monthly = useMemo(() => monthlyMovements(transactions, rates), [transactions, rates])
  const [period, setPeriod] = useState<PeriodKey>('12m')
  const chartPoints = useMemo(() => {
    const start = periodStart(period, now)
    return start === null ? monthly : monthly.filter((point) => point.date >= start)
  }, [monthly, period, now])
  const { sort, toggle } = useSort<MovementSortKey>({ key: 'total', direction: 'desc' })
  const columns = useMemo(() => movementColumns(rates), [rates])

  // Meses do mais recente para o mais antigo; dentro do mês, a ordem escolhida.
  // A paginação conta linhas, então um mês pode continuar na página seguinte.
  const rows = groups.flatMap((group) =>
    sortRows(group.transactions, sort, (transaction, key) =>
      columns.find((column) => column.id === key)?.sortValue?.(transaction),
    ).map((transaction) => ({ group, transaction })),
  )
  const pagination = usePagination(rows.length, PAGE_SIZE, `${sort.key}|${sort.direction}`)
  const pageGroups = chunkByGroup(rows.slice(pagination.start, pagination.end))

  if (groups.length === 0) {
    return (
      <EmptyState
        title="Nenhuma movimentação"
        text="Compras e vendas aparecem aqui com data, preço e valor total."
      />
    )
  }

  return (
    <>
      <Panel
        title="Compras e vendas por mês"
        className="movements-panel"
      >
        <div className="chart-legend" aria-hidden="true">
          <span>
            <i className="chart-legend-swatch chart-legend-swatch--gain" />Compras
          </span>
          <span>
            <i className="chart-legend-swatch chart-legend-swatch--loss" />Vendas
          </span>
        </div>
        <div className="chart-toolbar">
          <PeriodFilter
            value={period}
            onChange={setPeriod}
            label="Período das compras e vendas"
            dataField="movements-period"
          />
        </div>
        {chartPoints.length > 0 ? (
          <div data-field="movements-chart">
            <MovementsChart points={chartPoints} />
          </div>
        ) : (
          <EmptyState
            title="Sem movimentações neste período"
            text="Escolha um período mais amplo para ver as compras e vendas."
          />
        )}
      </Panel>

      {pageGroups.map(({ group, transactions: pageTransactions }) => (
        <section className="movement-group" key={group.key}>
          <div className="group-head">
            <h2 className="group-title">
              <Icon name="movements" />
              {group.label}
            </h2>
            <p className="group-meta">
              {group.transactions.length} {group.transactions.length === 1 ? 'operação' : 'operações'}
            </p>
          </div>
          {/* A ordem já vem de fora: é a mesma em todos os meses e a paginação cruza os meses. */}
          <DataTable
            rows={pageTransactions}
            columns={columns}
            rowKey={(transaction) => transaction.id}
            sort={sort}
            onSort={(key, direction) => toggle(key as MovementSortKey, direction)}
          />
        </section>
      ))}
      <Pagination pagination={pagination} itemLabel="operações" />
    </>
  )
}

/** Junta linhas seguidas do mesmo mês, para cada mês ter seu título na página. */
function chunkByGroup(
  rows: { group: MovementGroup; transaction: Transaction }[],
): { group: MovementGroup; transactions: Transaction[] }[] {
  const chunks: { group: MovementGroup; transactions: Transaction[] }[] = []
  for (const row of rows) {
    const last = chunks[chunks.length - 1]
    if (last && last.group.key === row.group.key) {
      last.transactions.push(row.transaction)
    } else {
      chunks.push({ group: row.group, transactions: [row.transaction] })
    }
  }
  return chunks
}

function brlRate(transaction: Transaction, rates: ExchangeRates): number | undefined {
  return isUsdAsset(transaction.asset_type) ? rates[dateKey(transaction.transaction_date)] : 1
}

/** Colunas do extrato. Preço e total de ativos em dólar trazem a conversão em reais do dia. */
function movementColumns(rates: ExchangeRates): DataTableColumn<Transaction>[] {
  const isBuy = (transaction: Transaction) => transaction.transaction_type === 'BUY'
  const tone = (transaction: Transaction) => (isBuy(transaction) ? 'cell-buy' : 'cell-sell')
  const money = (transaction: Transaction, value: number) => {
    if (!isUsdAsset(transaction.asset_type)) return formatMoney(value)
    const rate = brlRate(transaction, rates)
    return <PriceStack usd={value} brl={rate === undefined ? null : value * rate} />
  }
  const moneyClass = (transaction: Transaction) => (isUsdAsset(transaction.asset_type) ? 'cell-money' : undefined)
  // Preço e total em reais, para comparar ativos em dólar e em real.
  const brl = (transaction: Transaction, value: number) => {
    const rate = brlRate(transaction, rates)
    return rate === undefined ? null : value * rate
  }

  return [
    {
      id: 'date',
      header: 'Data',
      cell: (transaction) => formatDate(transaction.transaction_date),
      sortValue: (transaction) => new Date(transaction.transaction_date).getTime(),
      className: 'num',
    },
    {
      id: 'asset',
      header: 'Ativo',
      cell: (transaction) => formatAssetName(transaction.asset_name),
      sortValue: (transaction) => formatAssetName(transaction.asset_name),
      className: 'cell-name',
    },
    {
      id: 'operation',
      header: 'Operação',
      cell: (transaction) => (
        <span className="operation-label">
          <Icon name={isBuy(transaction) ? 'buy' : 'sell'} />
          {isBuy(transaction) ? 'Compra' : 'Venda'}
        </span>
      ),
      sortValue: (transaction) => (isBuy(transaction) ? 'Compra' : 'Venda'),
      className: tone,
    },
    {
      id: 'quantity',
      header: 'Quantidade',
      numeric: true,
      cell: (transaction) => formatQuantity(transaction.quantity),
      sortValue: (transaction) => transaction.quantity,
    },
    {
      id: 'price',
      header: 'Preço',
      numeric: true,
      cell: (transaction) => money(transaction, transaction.price),
      sortValue: (transaction) => brl(transaction, transaction.price),
      className: moneyClass,
    },
    {
      id: 'total',
      header: 'Total',
      numeric: true,
      cell: (transaction) => money(transaction, transaction.quantity * transaction.price),
      sortValue: (transaction) => brl(transaction, transaction.quantity * transaction.price),
      className: (transaction) => [moneyClass(transaction), tone(transaction)].filter(Boolean).join(' '),
    },
  ]
}
