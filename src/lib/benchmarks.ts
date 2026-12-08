import type { IndexerPoint, MonthlyHistory } from '../types'
import type { IndexerSeries } from './fixedIncome'
import { historicalPrice } from './performance'
import type { ReturnPoint } from './performance'

/** Índices para comparar com a carteira na aba Rentabilidade. */
export type BenchmarkKey = 'CDI' | 'IPCA' | 'IBOV' | 'IFIX' | 'IDIV' | 'IVVB11' | 'IVV'

export interface Benchmark {
  key: BenchmarkKey
  label: string
  description: string
  color: string
  /** Ligado quando a aba abre. */
  visible: boolean
}

export const BENCHMARKS: readonly Benchmark[] = [
  { key: 'CDI', label: 'CDI', description: 'Juros dos depósitos interbancários (Banco Central).', color: 'var(--chart-3)', visible: false },
  { key: 'IPCA', label: 'IPCA', description: 'Inflação oficial do Brasil (IBGE).', color: 'var(--chart-4)', visible: false },
  { key: 'IBOV', label: 'Ibovespa', description: 'Principais ações da B3.', color: 'var(--chart-5)', visible: true },
  { key: 'IFIX', label: 'IFIX', description: 'Fundos imobiliários da B3.', color: 'var(--chart-6)', visible: false },
  { key: 'IDIV', label: 'IDIV', description: 'Ações que mais pagam dividendos na B3.', color: 'var(--chart-7)', visible: false },
  { key: 'IVVB11', label: 'IVVB11', description: 'ETF da B3 que replica o S&P 500, em reais.', color: 'var(--chart-8)', visible: false },
  { key: 'IVV', label: 'IVV', description: 'ETF americano do S&P 500, convertido para reais pelo dólar de cada mês.', color: 'var(--chart-2)', visible: false },
]

/** Tickers pedidos ao histórico mensal (USDBRL converte o IVV). */
export const BENCHMARK_HISTORY_SYMBOLS = ['IBOV', 'IFIX', 'IDIV', 'IVVB11', 'IVV', 'USDBRL']

/**
 * Série acumulada de um índice, no mesmo formato da carteira: o fator de cada
 * mês. Índices de mercado usam o fechamento do mês; CDI e IPCA compõem as
 * taxas publicadas pelo Banco Central.
 */
export function benchmarkSeries(
  key: BenchmarkKey,
  history: Record<string, MonthlyHistory>,
  indexers: IndexerSeries,
): ReturnPoint[] {
  if (key === 'CDI') return compoundRates(indexers.CDI ?? [])
  if (key === 'IPCA') return compoundRates(indexers.IPCA ?? [])

  const series = history[key]
  if (!series) return []
  return series.closes
    .map(({ month }) => ({ month, price: historicalPrice(key, month, history) }))
    .filter((point): point is { month: string; price: number } => point.price !== null && point.price > 0)
    .map(({ month, price }) => ({
      date: new Date(`${month}-01T12:00:00-03:00`),
      month,
      monthly: 0,
      factor: price,
    }))
}

/** Compõe taxas (% ao dia ou ao mês) em um fator acumulado por mês. */
function compoundRates(points: IndexerPoint[]): ReturnPoint[] {
  const byMonth = new Map<string, number>()
  for (const point of points) {
    if (!Number.isFinite(point.value)) continue
    const month = point.date.slice(0, 7)
    byMonth.set(month, (byMonth.get(month) ?? 1) * (1 + point.value / 100))
  }

  let factor = 1
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, monthly]) => {
      factor *= monthly
      return { date: new Date(`${month}-01T12:00:00-03:00`), month, monthly: monthly - 1, factor }
    })
}
