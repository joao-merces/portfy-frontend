import type { Indexer, IndexerPoint, Position, Transaction } from '../types'
import { isFixedIncome } from '../types'

export interface FixedIncomeReturn {
  accumulated: number
  annualized: number
  endedAt: string
}

export interface IndexerRange {
  start: string
  end: string
}

export type IndexerSeries = Partial<Record<Indexer, IndexerPoint[]>>

const MS_PER_DAY = 24 * 60 * 60 * 1000
const DAYS_PER_YEAR = 365.2425

export function fixedIncomeStartDate(
  position: Position,
  transactions: Transaction[],
): string | null {
  const dates = transactions
    .filter(
      (transaction) =>
        transaction.wallet_id === position.wallet_id &&
        transaction.asset_name === position.asset_name &&
        transaction.transaction_type === 'BUY',
    )
    .map((transaction) => transaction.transaction_date.slice(0, 10))
    .sort()

  return dates[0] ?? null
}

export function indexerRanges(
  positions: Position[],
  transactions: Transaction[],
  now: Date,
): Map<Indexer, IndexerRange> {
  const today = dateKey(now)
  const ranges = new Map<Indexer, IndexerRange>()

  for (const position of positions) {
    if (!isFixedIncome(position.asset_type)) continue

    const indexer = normalizeIndexer(position.indexer)
    const start = fixedIncomeStartDate(position, transactions)
    if (!indexer || !start) continue

    const end = position.no_maturity
      ? today
      : position.maturity_date
        ? minDate(position.maturity_date.slice(0, 10), today)
        : null
    if (!end || end <= start) continue

    const current = ranges.get(indexer)
    ranges.set(indexer, {
      start: current ? minDate(current.start, start) : start,
      end: current ? maxDate(current.end, end) : end,
    })
  }

  return ranges
}

export function fixedIncomeReturn(
  position: Position,
  start: string | null,
  series: IndexerSeries,
  now: Date,
): FixedIncomeReturn | null {
  if (!isFixedIncome(position.asset_type) || !start) return null

  const indexer = normalizeIndexer(position.indexer)
  const rate = position.indexer_rate
  if (!indexer || rate === null || !Number.isFinite(rate)) return null

  const today = dateKey(now)
  const end = position.no_maturity
    ? today
    : position.maturity_date
      ? minDate(position.maturity_date.slice(0, 10), today)
      : null
  if (!end || end <= start) return null

  const points = (series[indexer] ?? []).filter((point) => {
    const pointDate = point.date.slice(0, 10)
    if (!Number.isFinite(point.value)) return false
    if (indexer === 'CDI') return pointDate > start && pointDate <= end
    return pointDate.slice(0, 7) > start.slice(0, 7) && pointDate.slice(0, 7) <= end.slice(0, 7)
  })
  if (points.length === 0) return null

  let factor = 1
  for (const point of points) {
    if (indexer === 'CDI') {
      factor *= Math.pow(1 + point.value / 100, rate / 100)
    } else {
      factor *= 1 + point.value / 100
    }
  }

  if (indexer === 'IPCA') {
    const spreadFactor = 1 + rate / 100
    const years = (Date.parse(`${end}T12:00:00`) - Date.parse(`${start}T12:00:00`)) / (MS_PER_DAY * DAYS_PER_YEAR)
    if (spreadFactor <= 0 || !Number.isFinite(spreadFactor) || years <= 0) return null
    factor *= Math.pow(spreadFactor, years)
  }

  if (!Number.isFinite(factor) || factor <= 0) return null

  const periodsPerYear = indexer === 'CDI' ? 252 : 12
  const accumulated = (factor - 1) * 100
  const annualized = (Math.pow(factor, periodsPerYear / points.length) - 1) * 100
  if (!Number.isFinite(accumulated) || !Number.isFinite(annualized)) return null

  return {
    accumulated: round(accumulated),
    annualized: round(annualized),
    endedAt: end,
  }
}

function normalizeIndexer(value: string | null): Indexer | null {
  if (value === 'CDI' || value === 'IPCA') return value
  return null
}

function dateKey(value: Date): string {
  const offset = value.getTimezoneOffset() * 60_000
  return new Date(value.getTime() - offset).toISOString().slice(0, 10)
}

function minDate(a: string, b: string): string {
  return a < b ? a : b
}

function maxDate(a: string, b: string): string {
  return a > b ? a : b
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
