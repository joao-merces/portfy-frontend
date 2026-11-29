import { useMemo, useState } from 'react'
import { AllocationDonut } from '../components/charts/AllocationDonut'
import { EvolutionBarChart } from '../components/charts/EvolutionBarChart'
import { EvolutionChart } from '../components/charts/EvolutionChart'
import { EmptyState, Icon, Panel, Stat } from '../components/ui'
import { readChartType, saveChartType } from '../lib/chartPreference'
import type { ChartType } from '../lib/chartPreference'
import { formatDate, formatMoney, formatSignedPercent } from '../lib/format'
import { dividendTotal, marketEvolution, marketSummary } from '../lib/market'
import {
  EVOLUTION_PERIOD_FILTERS,
  appliedEvolution,
  filterTransactionsByEvolutionPeriod,
  groupPositions,
  portfolioBalance,
  totalApplied,
} from '../lib/portfolio'
import type { EvolutionPeriodKey } from '../lib/portfolio'
import type { ExchangeRates, MarketDividend, MarketQuote, Position, Transaction } from '../types'

export function OverviewSkeleton() {
  return (
    <div className="overview-skeleton" aria-hidden="true">
      <div className="skeleton-panel skeleton-summary">
        <span className="skeleton-line skeleton-line--label" />
        <span className="skeleton-line skeleton-line--value" />
        <span className="skeleton-line skeleton-line--text" />
      </div>
      <div className="overview-grid">
        <div className="skeleton-panel skeleton-chart">
          <span className="skeleton-line skeleton-line--label" />
          <span className="skeleton-chart-body" />
        </div>
        <div className="skeleton-panel skeleton-donut">
          <span className="skeleton-line skeleton-line--label" />
          <span className="skeleton-donut-body" />
        </div>
      </div>
      <div className="stats stats--market">
        {Array.from({ length: 5 }).map((_, index) => (
          <div className="stat skeleton-panel skeleton-stat" key={index}>
            <span className="skeleton-line skeleton-line--label" />
            <span className="skeleton-line skeleton-line--value" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function Overview({
  positions,
  transactions,
  quotes,
  spotRate,
  dividends,
  rates,
  now,
}: {
  positions: Position[]
  transactions: Transaction[]
  quotes: Record<string, MarketQuote>
  spotRate: number | undefined
  dividends: MarketDividend[]
  rates: ExchangeRates
  now: Date
}) {
  const [period, setPeriod] = useState<EvolutionPeriodKey>('12m')
  const [chartType, setChartType] = useState<ChartType>(readChartType)

  function chooseChartType(next: ChartType) {
    saveChartType(next)
    setChartType(next)
  }

  const filtered = useMemo(
    () => filterTransactionsByEvolutionPeriod(transactions, period, now),
    [transactions, period, now],
  )
  const applied = useMemo(() => totalApplied(filtered), [filtered])
  const balance = useMemo(() => portfolioBalance(positions), [positions])
  const points = useMemo(() => appliedEvolution(filtered), [filtered])
  const marketPoints = useMemo(
    () => marketEvolution(points, positions, transactions, quotes, spotRate),
    [points, positions, transactions, quotes, spotRate],
  )
  const groups = useMemo(() => groupPositions(positions), [positions])
  const summary = useMemo(
    () => marketSummary(positions, quotes, spotRate),
    [positions, quotes, spotRate],
  )
  const dividendValue = useMemo(
    () => dividendTotal(dividends, transactions, rates, spotRate, '12m', now),
    [dividends, transactions, rates, spotRate, now],
  )
  const purchases = filtered.filter((item) => item.transaction_type === 'BUY').length
  const latest = [...filtered].sort(
    (a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime(),
  )[0]

  return (
    <>
      <Panel className="overview-summary-panel">
        <div aria-live="polite">
          <p className="summary-label">Total aplicado no período</p>
          <p className="metric-value num">{formatMoney(applied)}</p>
          <p className="metric-caption">
            {purchases} {purchases === 1 ? 'compra registrada' : 'compras registradas'} no período
            selecionado
          </p>
        </div>
      </Panel>

      <div className="overview-grid">
        <Panel
          title="Evolução das aplicações"
          note="Aplicações e valorização atual das posições."
        >
          <div className="chart-legend" aria-hidden="true">
            <span>
              <i className="chart-legend-swatch chart-legend-swatch--invested" />Aplicado
            </span>
            <span>
              <i className="chart-legend-swatch chart-legend-swatch--market" />Valorização
            </span>
          </div>
          <div className="chart-toolbar">
            <div className="segmented" role="group" aria-label="Período das aplicações">
              {EVOLUTION_PERIOD_FILTERS.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  className="segment"
                  data-active={period === filter.key || undefined}
                  aria-pressed={period === filter.key}
                  data-field="evolution-period"
                  data-period={filter.key}
                  onClick={() => setPeriod(filter.key)}
                >
                  {filter.label}
                </button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="Formato do gráfico">
              <button
                type="button"
                className="segment"
                data-active={chartType === 'line' || undefined}
                aria-pressed={chartType === 'line'}
                onClick={() => chooseChartType('line')}
              >
                <Icon name="line" />
                Linha
              </button>
              <button
                type="button"
                className="segment"
                data-active={chartType === 'bar' || undefined}
                aria-pressed={chartType === 'bar'}
                onClick={() => chooseChartType('bar')}
              >
                <Icon name="bar" />
                Barras
              </button>
            </div>
          </div>

          {marketPoints.length > 0 ? (
            chartType === 'line' ? (
              <EvolutionChart points={marketPoints} />
            ) : (
              <EvolutionBarChart points={marketPoints} />
            )
          ) : (
            <EmptyState
              title="Ainda não há aplicações neste período"
              text="Registre uma compra ou escolha um período mais amplo."
            />
          )}
        </Panel>

        <Panel title="Distribuição">
          {groups.length > 0 ? (
            <AllocationDonut groups={groups} />
          ) : (
            <EmptyState
              title="Nenhuma posição aberta"
              text="As posições aparecem aqui depois da primeira compra."
            />
          )}
        </Panel>
      </div>

      <dl className="stats stats--market">
        <Stat term="Saldo em carteira" icon="wallet">
          {formatMoney(balance)}
        </Stat>
        <Stat term="Posições abertas" icon="assets">
          {positions.length}
        </Stat>
        <Stat term="Última movimentação" icon="clock">
          {latest ? formatDate(latest.transaction_date) : 'Nenhuma no período'}
        </Stat>
        <Stat term="Valorização" icon="growth">
          {summary.priced > 0 ? (
            <span className={summary.gain >= 0 ? 'cell-buy' : 'cell-sell'}>
              {formatMoney(summary.gain)}{' '}
              <small className="stat-detail num">{formatSignedPercent(summary.percent)}</small>
            </span>
          ) : (
            'Cotação pendente'
          )}
        </Stat>
        <Stat term="Dividendos (12m)" icon="dividends">
          {formatMoney(dividendValue)}
        </Stat>
      </dl>
    </>
  )
}
