import { useMemo, useState } from 'react'
import { AllocationDonut } from '../components/charts/AllocationDonut'
import { DividendsChart } from '../components/charts/DividendsChart'
import {
  ALL_CLASSES,
  CHART_TYPE_OPTIONS,
  DataTable,
  DonutFilter,
  EmptyState,
  Panel,
  PeriodFilter,
  SegmentedControl,
} from '../components/ui'
import type { DataTableColumn } from '../components/ui'
import { donutByAsset } from '../lib/donut'
import { formatAssetName, formatDate, formatMoney, formatMonthYear, formatQuantity } from '../lib/format'
import { DIVIDEND_KIND_LABELS, dividendBreakdown } from '../lib/market'
import type { DividendAssetRow, DividendPayment } from '../lib/market'
import { periodStart } from '../lib/portfolio'
import type { PeriodKey } from '../lib/portfolio'
import type { ExchangeRates, MarketDividend, Transaction } from '../types'

const PAGE_SIZE = 15

const perShareFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 8,
})

const ASSET_COLUMNS: DataTableColumn<DividendAssetRow>[] = [
  {
    id: 'asset',
    header: 'Ativo',
    cell: (row) => formatAssetName(row.symbol),
    sortValue: (row) => formatAssetName(row.symbol),
    className: 'cell-name',
  },
  {
    id: 'kind',
    header: 'Tipo',
    cell: (row) => DIVIDEND_KIND_LABELS[row.kind],
    sortValue: (row) => DIVIDEND_KIND_LABELS[row.kind],
    className: 'cell-muted',
  },
  { id: 'payments', header: 'Pagamentos', numeric: true, cell: (row) => row.payments, sortValue: (row) => row.payments },
  { id: 'gross', header: 'Bruto', numeric: true, cell: (row) => formatMoney(row.gross), sortValue: (row) => row.gross },
  {
    id: 'withheld',
    header: 'IR retido',
    numeric: true,
    cell: (row) => (row.withheld > 0 ? formatMoney(row.withheld) : '—'),
    sortValue: (row) => row.withheld,
  },
  {
    id: 'total',
    header: 'Total líquido',
    numeric: true,
    cell: (row) => formatMoney(row.net),
    sortValue: (row) => row.net,
    className: 'cell-buy',
  },
]

const PAYMENT_COLUMNS: DataTableColumn<DividendPayment>[] = [
  {
    id: 'payment',
    header: 'Pagamento',
    cell: (row) => formatDate(`${row.paymentDate}T12:00:00`),
    sortValue: (row) => row.paymentDate,
    className: 'num',
  },
  {
    id: 'record',
    header: 'Data-com',
    cell: (row) => formatDate(`${row.recordDate}T12:00:00`),
    sortValue: (row) => row.recordDate,
    className: 'num cell-muted',
  },
  {
    id: 'asset',
    header: 'Ativo',
    cell: (row) => formatAssetName(row.symbol),
    sortValue: (row) => formatAssetName(row.symbol),
    className: 'cell-name',
  },
  {
    id: 'kind',
    header: 'Tipo',
    cell: (row) => DIVIDEND_KIND_LABELS[row.kind],
    sortValue: (row) => DIVIDEND_KIND_LABELS[row.kind],
    className: 'cell-muted',
  },
  {
    id: 'quantity',
    header: 'Quantidade',
    numeric: true,
    cell: (row) => formatQuantity(row.quantity),
    sortValue: (row) => row.quantity,
  },
  {
    id: 'perShare',
    header: 'Por cota',
    numeric: true,
    cell: (row) => perShareFormatter.format(row.perShare),
    sortValue: (row) => row.perShare,
  },
  {
    id: 'total',
    header: 'Total',
    numeric: true,
    cell: (row) => formatMoney(row.gross),
    sortValue: (row) => row.gross,
    className: 'cell-buy',
  },
]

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

  return (
    <div className="page-stack">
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
            <SegmentedControl
              value={chartType}
              options={CHART_TYPE_OPTIONS}
              onChange={setChartType}
              label="Formato do gráfico de dividendos"
              dataField="dividend-chart-type"
              valueAttribute="chart"
            />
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
        {assets.length > 0 ? (
          <div data-field="dividend-assets">
            <DataTable
              rows={assets}
              columns={ASSET_COLUMNS}
              rowKey={(row) => row.key}
              initialSort={{ key: 'total', direction: 'desc' }}
              pageSize={PAGE_SIZE}
              resetKey={period}
              footer={
                <tr>
                  <td colSpan={3}>Total do período</td>
                  <td className="cell-num num">{formatMoney(total)}</td>
                  <td className="cell-num num">{withheld > 0 ? formatMoney(withheld) : '—'}</td>
                  <td className="cell-num num">{formatMoney(net)}</td>
                </tr>
              }
            />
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
        {payments.length > 0 ? (
          <div data-field="dividend-payments">
            <DataTable
              rows={payments}
              columns={PAYMENT_COLUMNS}
              rowKey={(row) => row.key}
              initialSort={{ key: 'total', direction: 'desc' }}
              pageSize={PAGE_SIZE}
              itemLabel="pagamentos"
              resetKey={period}
            />
          </div>
        ) : (
          <EmptyState
            title="Sem proventos neste período"
            text="Escolha um período mais amplo para ver cada pagamento."
          />
        )}
      </Panel>
    </div>
  )
}
