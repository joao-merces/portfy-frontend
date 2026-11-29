import { useMemo, useState } from 'react'
import { AllocationDonut } from '../components/charts/AllocationDonut'
import { DividendsChart } from '../components/charts/DividendsChart'
import { EmptyState, Icon, Panel } from '../components/ui'
import { formatMoney, formatMonthYear } from '../lib/format'
import { dividendBreakdown } from '../lib/market'
import { PERIOD_FILTERS } from '../lib/portfolio'
import type { PeriodKey } from '../lib/portfolio'
import type { ExchangeRates, MarketDividend, Transaction } from '../types'

export function Dividends({
  dividends,
  transactions,
  rates,
  spotRate,
  now,
}: {
  dividends: MarketDividend[]
  transactions: Transaction[]
  rates: ExchangeRates
  spotRate: number | undefined
  now: Date
}) {
  const [period, setPeriod] = useState<PeriodKey>('12m')
  const [chartType, setChartType] = useState<'line' | 'bar'>('bar')

  const breakdown = useMemo(
    () => dividendBreakdown(dividends, transactions, rates, spotRate, period, now),
    [dividends, transactions, rates, spotRate, period, now],
  )
  const { points, monthlyPoints, groups, total } = breakdown

  return (
    <>
      <Panel>
        <p className="metric-value num">{formatMoney(total)}</p>
        <p className="metric-caption">
          Dividendos recebidos no período selecionado, com a quantidade na data-com.
        </p>
      </Panel>

      <Panel title="Dividendos acumulados">
        <div className="chart-toolbar">
          <div className="segmented" role="group" aria-label="Período dos dividendos">
            {PERIOD_FILTERS.map((filter) => (
              <button
                key={filter.key}
                type="button"
                className="segment"
                data-active={period === filter.key || undefined}
                aria-pressed={period === filter.key}
                data-field="dividend-period"
                data-period={filter.key}
                onClick={() => setPeriod(filter.key)}
              >
                {filter.label}
              </button>
            ))}
          </div>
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
            <DividendsChart points={points} type={chartType} />
          </div>
        ) : (
          <EmptyState
            title="Sem dividendos neste período"
            text="Escolha um período mais amplo ou registre ativos com histórico de proventos."
          />
        )}
      </Panel>

      <div className="dividends-grid">
        <Panel title="Dividendos por mês" note="Valores recebidos em cada mês do período selecionado.">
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
              text="Escolha um período mais amplo para ver os proventos por mês."
            />
          )}
        </Panel>

        <Panel title="Distribuição por classe" note="Participação de cada classe nos dividendos do período.">
          {groups.length > 0 ? (
            <div data-field="dividend-distribution-chart">
              <AllocationDonut groups={groups} valueLabel="Recebido" />
            </div>
          ) : (
            <EmptyState
              title="Sem dividendos neste período"
              text="Escolha um período mais amplo para ver a distribuição por classe."
            />
          )}
        </Panel>
      </div>
    </>
  )
}
