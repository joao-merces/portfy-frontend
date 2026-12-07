import { useMemo } from 'react'
import type { ExchangeRates, MarketDividend, MarketQuote, MonthlyHistory, Transaction } from '../types'
import type { IndexerSeries } from './fixedIncome'
import { dividendBreakdown } from './market'
import { portfolioValuation, variation, weightedReturns } from './performance'

/**
 * Valor da carteira mês a mês, variação de hoje e rentabilidade ponderada.
 * `transactions` em reais (toBrlTransactions).
 */
export function usePortfolioPerformance({
  transactions,
  priceHistory,
  quotes,
  spotRate,
  indexerSeries,
  dividends,
  rates,
  now,
}: {
  transactions: Transaction[]
  priceHistory: Record<string, MonthlyHistory>
  quotes: Record<string, MarketQuote>
  spotRate: number | undefined
  indexerSeries: IndexerSeries
  dividends: MarketDividend[]
  rates: ExchangeRates
  now: Date
}) {
  const valuation = useMemo(
    () => portfolioValuation(transactions, priceHistory, quotes, spotRate, indexerSeries, now),
    [transactions, priceHistory, quotes, spotRate, indexerSeries, now],
  )

  // Proventos líquidos (o que caiu na conta) por mês de pagamento.
  const dividendsByMonth = useMemo(() => {
    const { payments } = dividendBreakdown(dividends, transactions, rates, spotRate, { start: '', end: '' }, now)
    const byMonth = new Map<string, number>()
    for (const payment of payments) {
      const month = payment.paymentDate.slice(0, 7)
      byMonth.set(month, (byMonth.get(month) ?? 0) + payment.net)
    }
    return byMonth
  }, [dividends, transactions, rates, spotRate, now])

  const returns = useMemo(
    () => weightedReturns(valuation.points, dividendsByMonth),
    [valuation, dividendsByMonth],
  )
  const current = useMemo(() => variation(valuation), [valuation])
  // Proventos líquidos recebidos desde a primeira operação até hoje.
  const dividendsReceived = useMemo(
    () => Math.round([...dividendsByMonth.values()].reduce((sum, value) => sum + value, 0) * 100) / 100,
    [dividendsByMonth],
  )

  return { valuation, variation: current, returns, dividendsReceived }
}
