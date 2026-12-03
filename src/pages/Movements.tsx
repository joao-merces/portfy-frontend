import { useMemo, useState } from 'react'
import { MovementsChart } from '../components/charts/MovementsChart'
import { EmptyState, Icon, Pagination, Panel, PeriodFilter, SortHeader } from '../components/ui'
import {
  dateKey,
  formatAssetName,
  formatDate,
  formatMoney,
  formatQuantity,
  formatUsdMoney,
} from '../lib/format'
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

  // Meses do mais recente para o mais antigo; dentro do mês, a ordem escolhida.
  // A paginação conta linhas, então um mês pode continuar na página seguinte.
  const rows = groups.flatMap((group) =>
    sortRows(group.transactions, sort, (transaction, key) => {
      // Preço e total em reais, para comparar ativos em dólar e em real.
      const rate = brlRate(transaction, rates)
      switch (key) {
        case 'date':
          return new Date(transaction.transaction_date).getTime()
        case 'asset':
          return formatAssetName(transaction.asset_name)
        case 'operation':
          return transaction.transaction_type === 'BUY' ? 'Compra' : 'Venda'
        case 'quantity':
          return transaction.quantity
        case 'price':
          return rate === undefined ? null : transaction.price * rate
        case 'total':
          return rate === undefined ? null : transaction.quantity * transaction.price * rate
      }
    }).map((transaction) => ({ group, transaction })),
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
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <SortHeader label="Data" sortKey="date" sort={sort} onSort={toggle} />
                  <SortHeader label="Ativo" sortKey="asset" sort={sort} onSort={toggle} />
                  <SortHeader label="Operação" sortKey="operation" sort={sort} onSort={toggle} />
                  <SortHeader label="Quantidade" sortKey="quantity" sort={sort} onSort={toggle} numeric />
                  <SortHeader label="Preço" sortKey="price" sort={sort} onSort={toggle} numeric />
                  <SortHeader label="Total" sortKey="total" sort={sort} onSort={toggle} numeric />
                </tr>
              </thead>
              <tbody>
                {pageTransactions.map((transaction) => (
                  <MovementRow key={transaction.id} transaction={transaction} rates={rates} />
                ))}
              </tbody>
            </table>
          </div>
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

function MovementRow({
  transaction,
  rates,
}: {
  transaction: Transaction
  rates: ExchangeRates
}) {
  const isBuy = transaction.transaction_type === 'BUY'
  const usd = isUsdAsset(transaction.asset_type)
  const rate = usd ? rates[dateKey(transaction.transaction_date)] : undefined

  return (
    <tr>
      <td className="num">{formatDate(transaction.transaction_date)}</td>
      <td className="cell-name">{formatAssetName(transaction.asset_name)}</td>
      <td className={isBuy ? 'cell-buy' : 'cell-sell'}>
        <span className="operation-label">
          <Icon name={isBuy ? 'buy' : 'sell'} />
          {isBuy ? 'Compra' : 'Venda'}
        </span>
      </td>
      <td className="cell-num num">{formatQuantity(transaction.quantity)}</td>
      <td className={`cell-num num${usd ? ' cell-money' : ''}`}>
        {usd ? (
          <span className="price-stack">
            <span className="price-main">{formatUsdMoney(transaction.price)}</span>
            <span className="price-sub">
              {rate === undefined ? 'Cotação pendente' : formatMoney(transaction.price * rate)}
            </span>
          </span>
        ) : (
          formatMoney(transaction.price)
        )}
      </td>
      <td className={`cell-num num${usd ? ' cell-money' : ''} ${isBuy ? 'cell-buy' : 'cell-sell'}`}>
        {usd ? (
          <span className="price-stack">
            <span className="price-main">
              {formatUsdMoney(transaction.quantity * transaction.price)}
            </span>
            <span className="price-sub">
              {rate === undefined
                ? 'Cotação pendente'
                : formatMoney(transaction.quantity * transaction.price * rate)}
            </span>
          </span>
        ) : (
          formatMoney(transaction.quantity * transaction.price)
        )}
      </td>
    </tr>
  )
}
