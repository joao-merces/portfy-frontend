import { useMemo, useState } from 'react'
import { ComparisonChart } from '../components/charts/ComparisonChart'
import type { ComparisonSeries } from '../components/charts/ComparisonChart'
import { DataTable, EmptyState, InfoTip, Panel, PeriodFilter } from '../components/ui'
import type { DataTableColumn } from '../components/ui'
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

  // A carteira primeiro, depois cada índice com a diferença para ela.
  const lastMonth = months[months.length - 1]?.month
  const comparisonRows: ComparisonRow[] = [
    { key: 'portfolio', label: 'Sua carteira', color: PORTFOLIO_COLOR, value: portfolioReturn, difference: null },
    ...benchmarks.map(({ benchmark, values }): ComparisonRow => {
      const last = lastValue(values)
      return {
        key: benchmark.key,
        label: benchmark.label,
        description: benchmark.description,
        color: benchmark.color,
        value: last?.value ?? null,
        difference:
          last && portfolioReturn !== null ? Math.round((portfolioReturn - last.value) * 100) / 100 : null,
        staleMonth: last && lastMonth && last.month < lastMonth ? last.month : undefined,
        loading: benchmarksLoading,
      }
    }),
  ]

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
        <DataTable rows={comparisonRows} columns={COMPARISON_COLUMNS} rowKey={(row) => row.key} />
      </Panel>

      <Panel className="page-section" title="Rentabilidade mês a mês" note="Rentabilidade da carteira em cada mês, com proventos, e o acumulado do ano.">
        <DataTable
          rows={years}
          columns={MONTHLY_COLUMNS}
          rowKey={(row) => row.year}
          className="monthly-returns"
        />
      </Panel>
    </>
  )
}

interface ComparisonRow {
  key: string
  label: string
  description?: string
  color: string
  /** Acumulado no período, em %. */
  value: number | null
  /** Carteira − índice, em pontos percentuais; null na própria carteira. */
  difference: number | null
  /** Último mês com dado, quando o índice ainda não publicou o mês corrente. */
  staleMonth?: string
  loading?: boolean
}

const COMPARISON_COLUMNS: DataTableColumn<ComparisonRow>[] = [
  {
    id: 'label',
    header: 'Índice',
    className: 'cell-name',
    cell: (row) => (
      <>
        <span className="benchmark-swatch" style={{ background: row.color }} aria-hidden="true" />
        {row.label}
        {row.description && <span className="cell-muted benchmark-description"> · {row.description}</span>}
      </>
    ),
  },
  {
    id: 'value',
    header: 'Acumulado',
    numeric: true,
    className: (row) => tone(row.value),
    cell: (row) => (
      <>
        {row.value !== null ? formatSignedPercent(row.value) : row.loading ? '…' : 'Indisponível'}
        {row.staleMonth && (
          <small className="stat-detail">até {formatMonthYear(`${row.staleMonth}-15T12:00:00`)}</small>
        )}
      </>
    ),
  },
  {
    id: 'difference',
    header: (
      <>
        Carteira − índice
        <InfoTip label="O que é carteira menos índice">
          Diferença, em pontos percentuais, entre a rentabilidade da carteira e a do índice no mesmo
          período. Positivo: a carteira foi melhor.
        </InfoTip>
      </>
    ),
    numeric: true,
    className: (row) => (row.key === 'portfolio' ? 'cell-muted' : tone(row.difference)),
    cell: (row) =>
      row.difference === null
        ? '—'
        : `${row.difference > 0 ? '+' : ''}${percentFormatter.format(row.difference)} p.p.`,
  },
]

type MonthlyRow = ReturnType<typeof monthlyTable>[number]

const MONTHLY_COLUMNS: DataTableColumn<MonthlyRow>[] = [
  { id: 'year', header: 'Ano', rowHeader: true, cell: (row) => row.year },
  ...MONTH_LABELS.map(
    (label, index): DataTableColumn<MonthlyRow> => ({
      id: label,
      header: label,
      numeric: true,
      className: (row) => tone(row.months[index]),
      cell: (row) => {
        const value = row.months[index]
        return value === null ? '' : percentFormatter.format(value)
      },
    }),
  ),
  {
    id: 'total',
    header: 'No ano',
    numeric: true,
    className: (row) => `monthly-returns-year ${tone(row.total)}`,
    cell: (row) => percentFormatter.format(row.total),
  },
]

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
