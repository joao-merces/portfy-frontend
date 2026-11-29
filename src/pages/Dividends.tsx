import { useMemo, useState } from 'react'
import { DividendsChart } from '../components/charts/DividendsChart'
import { EmptyState, Icon, Panel } from '../components/ui'
import { formatMoney } from '../lib/format'
import { dividendPoints, dividendTotal } from '../lib/market'
import { PERIOD_FILTERS } from '../lib/portfolio'
import type { PeriodKey } from '../lib/portfolio'
import type { ExchangeRates, MarketDividend, Transaction } from '../types'

export function Dividends({
  dividends,
  transactions,
  rates,
  spotRate,
  unavailable,
  now,
}: {
  dividends: MarketDividend[]
  transactions: Transaction[]
  rates: ExchangeRates
  spotRate: number | undefined
  unavailable: string[]
  now: Date
}) {
  const [period, setPeriod] = useState<PeriodKey>('12m')
  const [chartType, setChartType] = useState<'line' | 'bar'>('bar')

  const points = useMemo(
    () => dividendPoints(dividends, transactions, rates, spotRate, period, now),
    [dividends, transactions, rates, spotRate, period, now],
  )
  const total = useMemo(
    () => dividendTotal(dividends, transactions, rates, spotRate, period, now),
    [dividends, transactions, rates, spotRate, period, now],
  )
  const sources = [...new Set(dividends.map((item) => item.source))].filter(Boolean).sort()
  const note = [
    sources.length > 0 ? `Fontes: ${sources.join(', ')}.` : 'Aguardando dados de proventos.',
    unavailable.length > 0 ? `Sem dados para ${unavailable.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <>
      <Panel>
        <p className="metric-value num">{formatMoney(total)}</p>
        <p className="metric-caption">
          Dividendos recebidos no período selecionado, com a quantidade na data-com.
        </p>
      </Panel>

      <Panel
        title="Histórico de dividendos"
        note="Série acumulada por mês. Brasil: Dados B3 e brapi. Estados Unidos: Alpha Vantage."
      >
        {note && <p className="chart-caption">{note}</p>}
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
    </>
  )
}
