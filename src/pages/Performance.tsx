import { useMemo, useState } from 'react'
import { ComparisonChart } from '../components/charts/ComparisonChart'
import type { ComparisonSeries } from '../components/charts/ComparisonChart'
import { EmptyState, InfoTip, Panel, PeriodFilter } from '../components/ui'
import { BENCHMARKS, benchmarkSeries } from '../lib/benchmarks'
import type { BenchmarkKey } from '../lib/benchmarks'
import type { IndexerSeries } from '../lib/fixedIncome'
import { formatMonthYear, formatSignedPercent } from '../lib/format'
import { monthKey, rebase } from '../lib/performance'
import { returnPeriodStart } from '../lib/portfolio'
import type { PeriodKey } from '../lib/portfolio'
import { usePortfolioPerformance } from '../lib/usePortfolioPerformance'
import type { ExchangeRates, MarketDividend, MarketQuote, MonthlyHistory, Transaction } from '../types'

const PORTFOLIO_COLOR = 'var(--chart-1)'
const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const percentFormatter = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function Performance({
  transactions,
  priceHistory,
  quotes,
  spotRate,
  indexerSeries,
  dividends,
  rates,
  now,
  benchmarkHistory,
  benchmarkIndexers,
  benchmarksLoading,
}: {
  transactions: Transaction[]
  priceHistory: Record<string, MonthlyHistory>
  quotes: Record<string, MarketQuote>
  spotRate: number | undefined
  indexerSeries: IndexerSeries
  dividends: MarketDividend[]
  rates: ExchangeRates
  now: Date
  benchmarkHistory: Record<string, MonthlyHistory>
  benchmarkIndexers: IndexerSeries
  benchmarksLoading: boolean
}) {
  const [period, setPeriod] = useState<PeriodKey>('12m')
  const [visible, setVisible] = useState<ReadonlySet<BenchmarkKey>>(
    () => new Set(BENCHMARKS.filter((item) => item.visible).map((item) => item.key)),
  )

  const { returns } = usePortfolioPerformance({
    transactions,
    priceHistory,
    quotes,
    spotRate,
    indexerSeries,
    dividends,
    rates,
    now,
  })

  // "Tudo" começa no primeiro mês da carteira, para os índices largarem junto.
  const startMonth = useMemo(() => {
    const start = returnPeriodStart(period, now)
    const first = returns[0]?.month ?? monthKey(now)
    const month = start ? monthKey(start) : first
    return month < first ? first : month
  }, [period, now, returns])

  const portfolio = useMemo(() => rebase(returns, startMonth), [returns, startMonth])
  const months = useMemo(() => portfolio.map(({ date, month }) => ({ date, month })), [portfolio])

  const benchmarks = useMemo(
    () =>
      BENCHMARKS.map((benchmark) => {
        const series = benchmarkSeries(benchmark.key, benchmarkHistory, benchmarkIndexers)
        // CDI e IPCA já começam em 1; preços de índice usam o primeiro mês como base.
        const fromOne = benchmark.key === 'CDI' || benchmark.key === 'IPCA'
        const points = rebase(series, startMonth, fromOne)
        return { benchmark, values: new Map(points.map((point) => [point.month, point.percent])) }
      }),
    [benchmarkHistory, benchmarkIndexers, startMonth],
  )

  const chartSeries: ComparisonSeries[] = [
    {
      key: 'portfolio',
      label: 'Sua carteira',
      color: PORTFOLIO_COLOR,
      values: new Map(portfolio.map((point) => [point.month, point.percent])),
      primary: true,
    },
    ...benchmarks
      .filter(({ benchmark }) => visible.has(benchmark.key))
      .map(({ benchmark, values }) => ({
        key: benchmark.key,
        label: benchmark.label,
        color: benchmark.color,
        values,
      })),
  ]

  const portfolioReturn = portfolio[portfolio.length - 1]?.percent ?? null
  const cdi = benchmarks.find(({ benchmark }) => benchmark.key === 'CDI')
  const cdiReturn = cdi ? lastValue(cdi.values) : null
  const ofCdi =
    portfolioReturn !== null && cdiReturn !== null && cdiReturn.value > 0
      ? (portfolioReturn / cdiReturn.value) * 100
      : null

  const years = useMemo(() => monthlyTable(returns), [returns])

  function toggle(key: BenchmarkKey) {
    setVisible((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  if (returns.length === 0) {
    return (
      <EmptyState
        title="Ainda não há rentabilidade"
        text="Registre a primeira compra para acompanhar a rentabilidade da carteira."
      />
    )
  }

  return (
    <>
      <Panel className="overview-summary-panel">
        <div className="performance-summary">
          <div className="performance-headline">
            <p className="summary-label">
              Rentabilidade da carteira
              {months.length > 0 ? ` de ${formatMonthYear(months[0].date)} até hoje` : ''}
            </p>
            <p
              className={`metric-value num${portfolioReturn !== null && portfolioReturn < 0 ? ' cell-sell' : ' cell-buy'}`}
            >
              {formatSignedPercent(portfolioReturn)}
            </p>
            <p className="metric-caption">
              Rentabilidade ponderada pelo tempo, com proventos.
              {ofCdi !== null && (
                <>
                  {' '}Equivale a <strong className="num">{percentFormatter.format(ofCdi)}% do CDI</strong> no
                  período.
                </>
              )}
            </p>
          </div>
        </div>
      </Panel>

      <Panel
        className="page-section"
        title="Carteira x índices"
        note="Rentabilidade acumulada desde o início do período. Clique num índice para mostrar ou esconder."
      >
        <div className="chart-toolbar">
          <PeriodFilter value={period} onChange={setPeriod} label="Período da rentabilidade" dataField="performance-period" />
        </div>
        <div className="benchmark-chips" role="group" aria-label="Índices no gráfico">
          <span className="benchmark-chip benchmark-chip--fixed">
            <i style={{ background: PORTFOLIO_COLOR }} aria-hidden="true" />
            Sua carteira
          </span>
          {BENCHMARKS.map((benchmark) => (
            <button
              key={benchmark.key}
              type="button"
              className="benchmark-chip"
              aria-pressed={visible.has(benchmark.key)}
              title={benchmark.description}
              onClick={() => toggle(benchmark.key)}
            >
              <i style={{ background: benchmark.color }} aria-hidden="true" />
              {benchmark.label}
            </button>
          ))}
        </div>
        {benchmarksLoading && <p className="field-hint">Carregando índices…</p>}
        {months.length > 0 ? (
          <ComparisonChart months={months} series={chartSeries} />
        ) : (
          <EmptyState title="Sem dados neste período" text="Escolha um período mais amplo." />
        )}
      </Panel>

      <Panel className="page-section" title="Comparativo no período">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Índice</th>
                <th scope="col" className="cell-num">Acumulado</th>
                <th scope="col" className="cell-num">
                  Carteira − índice
                  <InfoTip label="O que é carteira menos índice">
                    Diferença, em pontos percentuais, entre a rentabilidade da carteira e a do índice no
                    mesmo período. Positivo: a carteira foi melhor.
                  </InfoTip>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="cell-name">
                  <span className="benchmark-swatch" style={{ background: PORTFOLIO_COLOR }} aria-hidden="true" />
                  Sua carteira
                </td>
                <td className={`cell-num num ${tone(portfolioReturn)}`}>{formatSignedPercent(portfolioReturn)}</td>
                <td className="cell-num num cell-muted">—</td>
              </tr>
              {benchmarks.map(({ benchmark, values }) => {
                const last = lastValue(values)
                const difference =
                  last && portfolioReturn !== null
                    ? Math.round((portfolioReturn - last.value) * 100) / 100
                    : null
                const stale = last && months.length > 0 && last.month < months[months.length - 1].month
                return (
                  <tr key={benchmark.key}>
                    <td className="cell-name">
                      <span className="benchmark-swatch" style={{ background: benchmark.color }} aria-hidden="true" />
                      {benchmark.label}
                      <span className="cell-muted benchmark-description"> · {benchmark.description}</span>
                    </td>
                    <td className={`cell-num num ${tone(last?.value ?? null)}`}>
                      {last ? formatSignedPercent(last.value) : benchmarksLoading ? '…' : 'Indisponível'}
                      {stale && last && (
                        <small className="stat-detail">até {formatMonthYear(`${last.month}-15T12:00:00`)}</small>
                      )}
                    </td>
                    <td className={`cell-num num ${tone(difference)}`}>
                      {difference === null ? '—' : `${difference > 0 ? '+' : ''}${percentFormatter.format(difference)} p.p.`}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="page-section" title="Rentabilidade mês a mês" note="Rentabilidade da carteira em cada mês, com proventos, e o acumulado do ano.">
        <div className="table-scroll">
          <table className="data-table monthly-returns">
            <thead>
              <tr>
                <th scope="col">Ano</th>
                {MONTH_LABELS.map((label) => (
                  <th scope="col" className="cell-num" key={label}>
                    {label}
                  </th>
                ))}
                <th scope="col" className="cell-num">No ano</th>
              </tr>
            </thead>
            <tbody>
              {years.map((row) => (
                <tr key={row.year}>
                  <th scope="row">{row.year}</th>
                  {row.months.map((value, index) => (
                    <td className={`cell-num num ${tone(value)}`} key={index}>
                      {value === null ? '' : percentFormatter.format(value)}
                    </td>
                  ))}
                  <td className={`cell-num num monthly-returns-year ${tone(row.total)}`}>
                    {percentFormatter.format(row.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}

function tone(value: number | null): string {
  if (value === null || value === 0) return ''
  return value > 0 ? 'cell-buy' : 'cell-sell'
}

function lastValue(values: ReadonlyMap<string, number>): { month: string; value: number } | null {
  let result: { month: string; value: number } | null = null
  for (const [month, value] of values) {
    if (!result || month > result.month) result = { month, value }
  }
  return result
}

/** Tabela ano × mês com a rentabilidade de cada mês (%) e o acumulado do ano. */
function monthlyTable(returns: { month: string; monthly: number }[]) {
  const byYear = new Map<string, (number | null)[]>()
  for (const point of returns) {
    const [year, month] = point.month.split('-')
    const row = byYear.get(year) ?? Array<number | null>(12).fill(null)
    row[Number(month) - 1] = Math.round(point.monthly * 10_000) / 100
    byYear.set(year, row)
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([year, months]) => ({
      year,
      months,
      total:
        Math.round(
          (months.reduce<number>((factor, value) => factor * (1 + (value ?? 0) / 100), 1) - 1) * 10_000,
        ) / 100,
    }))
}
