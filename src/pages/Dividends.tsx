import { useMemo, useState } from 'react'
import { AllocationDonut } from '../components/charts/AllocationDonut'
import { DividendsChart } from '../components/charts/DividendsChart'
import {
  ALL_CLASSES,
  DonutFilter,
  EmptyState,
  Icon,
  Pagination,
  Panel,
  PeriodFilter,
  SortHeader,
} from '../components/ui'
import { donutByAsset } from '../lib/donut'
import { formatAssetName, formatDate, formatMoney, formatMonthYear, formatQuantity } from '../lib/format'
import { DIVIDEND_KIND_LABELS, dividendBreakdown } from '../lib/market'
import { usePagination } from '../lib/pagination'
import { periodStart } from '../lib/portfolio'
import type { PeriodKey } from '../lib/portfolio'
import { sortRows, useSort } from '../lib/sorting'
import type { ExchangeRates, MarketDividend, Transaction } from '../types'

const PAGE_SIZE = 15

type PaymentSortKey = 'payment' | 'record' | 'asset' | 'kind' | 'quantity' | 'perShare' | 'total'

const perShareFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 8,
})

type DividendSortKey = 'asset' | 'kind' | 'payments' | 'gross' | 'withheld' | 'total'

export function Dividends({
  dividends,
  unavailable,
  transactions,
  rates,
  spotRate,
  now,
}: {
  dividends: MarketDividend[]
  /** Ativos cujos proventos o servidor não conseguiu buscar. */
  unavailable: string[]
  transactions: Transaction[]
  rates: ExchangeRates
  spotRate: number | undefined
  now: Date
}) {
  const [period, setPeriod] = useState<PeriodKey>('12m')
  const [chartType, setChartType] = useState<'line' | 'bar'>('line')

  const breakdown = useMemo(
    () => {
      const start = periodStart(period, now)
      return dividendBreakdown(
        dividends,
        transactions,
        rates,
        spotRate,
        // Dia 1 do primeiro mês do período, em data local.
        { start: start ? `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01` : '', end: '' },
        now,
      )
    },
    [dividends, transactions, rates, spotRate, period, now],
  )
  const { points, monthlyPoints, groups, assets, payments, total, withheld, net } = breakdown
  const rangeKey = period

  const [donutClass, setDonutClass] = useState(ALL_CLASSES)
  // Só as classes que pagaram no período; se a escolhida sumir, volta para todas.
  const activeDonutClass = groups.some((group) => group.type === donutClass) ? donutClass : ALL_CLASSES
  const donutGroups = useMemo(
    () =>
      activeDonutClass === ALL_CLASSES
        ? groups
        : donutByAsset(
            payments.map((payment) => ({
              symbol: payment.symbol,
              assetType: payment.assetType,
              value: payment.gross,
            })),
            activeDonutClass,
          ),
    [groups, payments, activeDonutClass],
  )

  const { sort, toggle } = useSort<DividendSortKey>({ key: 'total', direction: 'desc' })
  const assetRows = sortRows(assets, sort, (row, key) => {
    switch (key) {
      case 'asset':
        return formatAssetName(row.symbol)
      case 'kind':
        return DIVIDEND_KIND_LABELS[row.kind]
      case 'payments':
        return row.payments
      case 'gross':
        return row.gross
      case 'withheld':
        return row.withheld
      case 'total':
        return row.net
    }
  })
  const assetPages = usePagination(assetRows.length, PAGE_SIZE, `${rangeKey}|${sort.key}|${sort.direction}`)

  const paymentSort = useSort<PaymentSortKey>({ key: 'total', direction: 'desc' })
  const paymentRows = sortRows(payments, paymentSort.sort, (row, key) => {
    switch (key) {
      case 'payment':
        return row.paymentDate
      case 'record':
        return row.recordDate
      case 'asset':
        return formatAssetName(row.symbol)
      case 'kind':
        return DIVIDEND_KIND_LABELS[row.kind]
      case 'quantity':
        return row.quantity
      case 'perShare':
        return row.perShare
      case 'total':
        return row.gross
    }
  })
  const paymentPages = usePagination(
    paymentRows.length,
    PAGE_SIZE,
    `${rangeKey}|${paymentSort.sort.key}|${paymentSort.sort.direction}`,
  )

  return (
    <>
      {unavailable.length > 0 && (
        <p className="dividend-warning" role="alert" data-field="dividend-unavailable">
          Não foi possível buscar os proventos de {unavailable.map(formatAssetName).join(', ')}. Os
          valores abaixo estão incompletos; tente de novo mais tarde.
        </p>
      )}

      <Panel>
        <p className="summary-label">Recebido líquido no período</p>
        <p className="metric-value num">{formatMoney(net)}</p>
        <p className="metric-caption">
          Bruto de <span className="num">{formatMoney(total)}</span>
          {withheld > 0 ? (
            <>
              {' '}
              e <span className="num">{formatMoney(withheld)}</span> de IR retido na fonte.
            </>
          ) : (
            '. Sem IR retido na fonte.'
          )}
        </p>
      </Panel>

      <Panel
        title="Dividendos por mês"
        note="Valores recebidos em cada mês. O período escolhido vale para toda a página."
      >
        <div className="chart-toolbar">
          <PeriodFilter
            value={period}
            onChange={setPeriod}
            label="Período dos recebíveis"
            dataField="dividend-period"
          />
        </div>
        {monthlyPoints.length > 0 ? (
          <div data-field="dividend-monthly-chart">
            <DividendsChart
              points={monthlyPoints}
              type="bar"
              labelFormatter={formatMonthYear}
              summaryLabel="Último mês"
              valueLabel="Dividendos no mês"
            />
          </div>
        ) : (
          <EmptyState
            title="Sem dividendos neste período"
            text="Escolha um período mais amplo ou registre ativos com histórico de proventos."
          />
        )}
      </Panel>

      <div className="dividends-grid">
        <Panel title="Dividendos acumulados">
          <div className="chart-toolbar">
            <div className="segmented" role="group" aria-label="Formato do gráfico de dividendos">
              <button
                type="button"
                className="segment"
                data-active={chartType === 'line' || undefined}
                aria-pressed={chartType === 'line'}
                data-field="dividend-chart-type"
                data-chart="line"
                onClick={() => setChartType('line')}
              >
                <Icon name="line" />
                Linha
              </button>
              <button
                type="button"
                className="segment"
                data-active={chartType === 'bar' || undefined}
                aria-pressed={chartType === 'bar'}
                data-field="dividend-chart-type"
                data-chart="bar"
                onClick={() => setChartType('bar')}
              >
                <Icon name="bar" />
                Barras
              </button>
            </div>
          </div>
          {points.length > 0 ? (
            <div data-field="dividend-chart">
              <DividendsChart
                points={points}
                type={chartType}
                labelFormatter={formatMonthYear}
              />
            </div>
          ) : (
            <EmptyState
              title="Sem dividendos neste período"
              text="Escolha um período mais amplo para ver os proventos acumulados."
            />
          )}
        </Panel>

        <Panel title="Distribuição">
          {groups.length > 0 ? (
            <div data-field="dividend-distribution-chart">
              <DonutFilter
                value={activeDonutClass}
                classes={groups}
                onChange={setDonutClass}
                dataField="dividend-donut-filter"
              />
              <AllocationDonut groups={donutGroups} valueLabel="Recebido" />
            </div>
          ) : (
            <EmptyState
              title="Sem dividendos neste período"
              text="Escolha um período mais amplo para ver a distribuição por classe."
            />
          )}
        </Panel>
      </div>

      <Panel
        title="Proventos por ativo"
      >
        {assetRows.length > 0 ? (
          <div data-field="dividend-assets">
            <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <SortHeader label="Ativo" sortKey="asset" sort={sort} onSort={toggle} />
                  <SortHeader label="Tipo" sortKey="kind" sort={sort} onSort={toggle} />
                  <SortHeader label="Pagamentos" sortKey="payments" sort={sort} onSort={toggle} numeric />
                  <SortHeader label="Bruto" sortKey="gross" sort={sort} onSort={toggle} numeric />
                  <SortHeader label="IR retido" sortKey="withheld" sort={sort} onSort={toggle} numeric />
                  <SortHeader label="Total líquido" sortKey="total" sort={sort} onSort={toggle} numeric />
                </tr>
              </thead>
              <tbody>
                {assetRows.slice(assetPages.start, assetPages.end).map((row) => (
                  <tr key={row.key}>
                    <td className="cell-name">{formatAssetName(row.symbol)}</td>
                    <td className="cell-muted">{DIVIDEND_KIND_LABELS[row.kind]}</td>
                    <td className="cell-num num">{row.payments}</td>
                    <td className="cell-num num">{formatMoney(row.gross)}</td>
                    <td className="cell-num num">{row.withheld > 0 ? formatMoney(row.withheld) : '—'}</td>
                    <td className="cell-num num cell-buy">{formatMoney(row.net)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>Total do período</td>
                  <td className="cell-num num">{formatMoney(total)}</td>
                  <td className="cell-num num">{withheld > 0 ? formatMoney(withheld) : '—'}</td>
                  <td className="cell-num num">{formatMoney(net)}</td>
                </tr>
              </tfoot>
            </table>
            </div>
            <Pagination pagination={assetPages} itemLabel="linhas" />
          </div>
        ) : (
          <EmptyState
            title="Sem proventos neste período"
            text="Escolha um período mais amplo para ver os proventos por ativo."
          />
        )}
      </Panel>

      <Panel
        title="Extrato de proventos"
      >
        {paymentRows.length > 0 ? (
          <div data-field="dividend-payments">
            <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <SortHeader label="Pagamento" sortKey="payment" sort={paymentSort.sort} onSort={paymentSort.toggle} />
                  <SortHeader label="Data-com" sortKey="record" sort={paymentSort.sort} onSort={paymentSort.toggle} />
                  <SortHeader label="Ativo" sortKey="asset" sort={paymentSort.sort} onSort={paymentSort.toggle} />
                  <SortHeader label="Tipo" sortKey="kind" sort={paymentSort.sort} onSort={paymentSort.toggle} />
                  <SortHeader label="Quantidade" sortKey="quantity" sort={paymentSort.sort} onSort={paymentSort.toggle} numeric />
                  <SortHeader label="Por cota" sortKey="perShare" sort={paymentSort.sort} onSort={paymentSort.toggle} numeric />
                  <SortHeader label="Total" sortKey="total" sort={paymentSort.sort} onSort={paymentSort.toggle} numeric />
                </tr>
              </thead>
              <tbody>
                {paymentRows.slice(paymentPages.start, paymentPages.end).map((row) => (
                  <tr key={row.key}>
                    <td className="num">{formatDate(`${row.paymentDate}T12:00:00`)}</td>
                    <td className="num cell-muted">{formatDate(`${row.recordDate}T12:00:00`)}</td>
                    <td className="cell-name">{formatAssetName(row.symbol)}</td>
                    <td className="cell-muted">{DIVIDEND_KIND_LABELS[row.kind]}</td>
                    <td className="cell-num num">{formatQuantity(row.quantity)}</td>
                    <td className="cell-num num">{perShareFormatter.format(row.perShare)}</td>
                    <td className="cell-num num cell-buy">{formatMoney(row.gross)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <Pagination pagination={paymentPages} itemLabel="pagamentos" />
          </div>
        ) : (
          <EmptyState
            title="Sem proventos neste período"
            text="Escolha um período mais amplo para ver cada pagamento."
          />
        )}
      </Panel>
    </>
  )
}
