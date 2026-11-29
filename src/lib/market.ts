import { marketSymbolForAsset } from './assetCatalog'
import { dateKey } from './format'
import type { EvolutionPoint, PeriodKey } from './portfolio'
import type { ExchangeRates, MarketDividend, MarketQuote, Position, Transaction } from '../types'

export interface PositionValue {
  value: number
  invested: number
  gain: number
  percent: number | null
}

export interface MarketSummary {
  value: number
  invested: number
  gain: number
  percent: number | null
  priced: number
  missing: number
}

export interface MarketEvolutionPoint {
  date: Date
  invested: number
  value: number
  gain: number
  priced: boolean
}

export function quoteForAsset(
  assetName: string,
  quotes: Record<string, MarketQuote>,
): MarketQuote | undefined {
  return quotes[marketSymbolForAsset(assetName)]
}

function quoteUnitBrl(quote: MarketQuote, spotRate: number | undefined): number | null {
  if (quote.currency === 'USD') {
    if (spotRate === undefined || !Number.isFinite(spotRate)) return null
    return quote.price * spotRate
  }
  return quote.price
}

export function positionValue(
  position: Position,
  quote: MarketQuote | undefined,
  spotRate: number | undefined,
): PositionValue | null {
  if (!quote || position.quantity <= 0) return null

  const unitPrice = quoteUnitBrl(quote, spotRate)
  if (unitPrice === null) return null

  const invested = position.total_balance > 0 ? position.total_balance : position.quantity * position.avg_price
  if (invested <= 0) return null

  const value = position.quantity * unitPrice
  const gain = value - invested
  return {
    value: round(value),
    invested: round(invested),
    gain: round(gain),
    percent: round((gain / invested) * 100),
  }
}

export function marketSummary(
  positions: Position[],
  quotes: Record<string, MarketQuote>,
  spotRate: number | undefined,
): MarketSummary {
  let value = 0
  let invested = 0
  let priced = 0
  let missing = 0

  for (const position of positions) {
    if (position.quantity <= 0) continue
    const result = positionValue(position, quoteForAsset(position.asset_name, quotes), spotRate)
    if (result === null) {
      missing += 1
      continue
    }
    value += result.value
    invested += result.invested
    priced += 1
  }

  const gain = value - invested
  return {
    value: round(value),
    invested: round(invested),
    gain: round(gain),
    percent: invested > 0 ? round((gain / invested) * 100) : null,
    priced,
    missing,
  }
}

export function marketEvolution(
  points: EvolutionPoint[],
  positions: Position[],
  transactions: Transaction[],
  quotes: Record<string, MarketQuote>,
  spotRate: number | undefined,
): MarketEvolutionPoint[] {
  const firstBuy = new Map<string, number>()
  for (const transaction of [...transactions].sort(
    (a, b) => new Date(a.transaction_date).getTime() - new Date(b.transaction_date).getTime(),
  )) {
    if (transaction.transaction_type !== 'BUY') continue
    const symbol = marketSymbolForAsset(transaction.asset_name)
    if (!firstBuy.has(symbol)) {
      firstBuy.set(symbol, new Date(transaction.transaction_date).getTime())
    }
  }

  const gainsByDate = new Map<number, number>()
  let priced = 0

  for (const position of positions) {
    const result = positionValue(position, quoteForAsset(position.asset_name, quotes), spotRate)
    if (result === null) continue
    priced += 1

    const symbol = marketSymbolForAsset(position.asset_name)
    const openedAt = firstBuy.get(symbol) ?? -Infinity
    gainsByDate.set(openedAt, (gainsByDate.get(openedAt) ?? 0) + result.gain)
  }

  const gains = [...gainsByDate.entries()].sort((a, b) => a[0] - b[0])
  let cursor = 0
  let runningGain = 0

  return points.map((point) => {
    if (point.value > 0) {
      while (cursor < gains.length && gains[cursor][0] <= point.date.getTime()) {
        runningGain += gains[cursor][1]
        cursor += 1
      }
    }

    const gain = round(runningGain)
    return {
      date: point.date,
      invested: point.value,
      value: round(point.value + gain),
      gain,
      priced: priced > 0,
    }
  })
}

export function dividendPoints(
  dividends: MarketDividend[],
  transactions: Transaction[],
  rates: ExchangeRates,
  spotRate: number | undefined,
  period: PeriodKey,
  now: Date,
): { date: Date; value: number }[] {
  const todayKey = dateKey(now.toISOString())
  const startKey = periodStartKey(period, now)
  const byMonth = new Map<string, number>()

  for (const dividend of dividends) {
    const paymentDate = dateKey(dividend.paymentDate)
    if (paymentDate > todayKey || paymentDate < startKey) continue

    const recordDate = dividend.recordDate ? dateKey(dividend.recordDate) : paymentDate
    const quantity = quantityAtDate(transactions, dividend.symbol, recordDate)
    if (quantity <= 0 || dividend.amount <= 0) continue

    const rate = dividendRate(dividend, paymentDate, rates, spotRate)
    if (rate === null) continue

    const month = paymentDate.slice(0, 7)
    byMonth.set(month, (byMonth.get(month) ?? 0) + dividend.amount * quantity * rate)
  }

  let running = 0
  return [...byMonth.keys()].sort().map((month) => {
    running += byMonth.get(month) ?? 0
    return { date: new Date(`${month}-01T12:00:00-03:00`), value: round(running) }
  })
}

export function dividendTotal(
  dividends: MarketDividend[],
  transactions: Transaction[],
  rates: ExchangeRates,
  spotRate: number | undefined,
  period: PeriodKey,
  now: Date,
): number {
  const points = dividendPoints(dividends, transactions, rates, spotRate, period, now)
  return points.length > 0 ? points[points.length - 1].value : 0
}

function quantityAtDate(transactions: Transaction[], symbol: string, date: string): number {
  let quantity = 0
  for (const transaction of transactions) {
    if (dateKey(transaction.transaction_date) > date) continue
    if (marketSymbolForAsset(transaction.asset_name) !== symbol) continue
    quantity += transaction.transaction_type === 'SELL' ? -transaction.quantity : transaction.quantity
  }
  return Math.max(quantity, 0)
}

function dividendRate(
  dividend: MarketDividend,
  paymentDate: string,
  rates: ExchangeRates,
  spotRate: number | undefined,
): number | null {
  if (dividend.currency === 'BRL') return 1
  const rate = rates[paymentDate] ?? spotRate
  return rate !== undefined && Number.isFinite(rate) ? rate : null
}

function periodStartKey(period: PeriodKey, now: Date): string {
  if (period === 'all') return ''
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  if (period === '12m') {
    start.setMonth(start.getMonth() - 12)
  } else {
    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
    start.setDate(start.getDate() - days)
  }
  return dateKey(start.toISOString())
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
