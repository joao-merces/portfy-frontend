import { ASSET_TYPE_ORDER, assetTypeLabel, isUsdAsset } from '../types'
import type { ExchangeRates, Position, Transaction } from '../types'
import { dateKey, formatMonth } from './format'

const monthKeyFormatter = new Intl.DateTimeFormat('pt-BR', {
  year: 'numeric',
  month: '2-digit',
  timeZone: 'America/Sao_Paulo',
})

export type PeriodKey = '7d' | '30d' | '90d' | '12m' | 'all'

export const PERIOD_FILTERS: readonly { key: PeriodKey; label: string }[] = [
  { key: '7d', label: '7 dias' },
  { key: '30d', label: '30 dias' },
  { key: '90d', label: '90 dias' },
  { key: '12m', label: '12 meses' },
  { key: 'all', label: 'Tudo' },
]

export type EvolutionPeriodKey = '3m' | '12m' | '5y' | 'all'

export const EVOLUTION_PERIOD_FILTERS: readonly {
  key: EvolutionPeriodKey
  label: string
}[] = [
  { key: '3m', label: '3 meses' },
  { key: '12m', label: '1 ano' },
  { key: '5y', label: '5 anos' },
  { key: 'all', label: 'Tudo' },
]

export interface EvolutionPoint {
  date: Date
  value: number
}

export interface AssetGroup {
  type: string
  label: string
  positions: Position[]
  total: number
}

export interface MovementGroup {
  key: string
  label: string
  transactions: Transaction[]
}

function byDateAsc(a: Transaction, b: Transaction): number {
  return new Date(a.transaction_date).getTime() - new Date(b.transaction_date).getTime()
}

function byDateDesc(a: Transaction, b: Transaction): number {
  return new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime()
}

export function totalApplied(transactions: Transaction[]): number {
  return transactions.reduce((sum, item) => {
    if (item.transaction_type === 'BUY') {
      return sum + item.quantity * item.price
    }
    return sum
  }, 0)
}

export function portfolioBalance(positions: Position[]): number {
  return positions.reduce((sum, item) => sum + item.total_balance, 0)
}

export function usdBrlRateFor(transaction: Transaction, rates: ExchangeRates): number | undefined {
  return rates[dateKey(transaction.transaction_date)]
}

export function ratesReadyFor(transactions: Transaction[], rates: ExchangeRates): boolean {
  return transactions
    .filter((transaction) => isUsdAsset(transaction.asset_type))
    .every((transaction) => rates[dateKey(transaction.transaction_date)] !== undefined)
}

export function toBrlTransactions(
  transactions: Transaction[],
  rates: ExchangeRates,
): Transaction[] {
  return transactions.map((transaction) => {
    if (!isUsdAsset(transaction.asset_type)) {
      return transaction
    }

    const rate = usdBrlRateFor(transaction, rates)
    if (rate === undefined) {
      return transaction
    }

    return {
      ...transaction,
      price: Math.round(transaction.price * rate * 100) / 100,
    }
  })
}

export function toBrlPositions(
  positions: Position[],
  transactions: Transaction[],
  rates: ExchangeRates,
): Position[] {
  return positions.map((position) => {
    if (!isUsdAsset(position.asset_type)) {
      return position
    }

    let boughtQuantity = 0
    let totalCost = 0

    for (const transaction of transactions) {
      if (
        transaction.wallet_id !== position.wallet_id ||
        transaction.asset_name !== position.asset_name ||
        transaction.transaction_type !== 'BUY'
      ) {
        continue
      }

      const rate = usdBrlRateFor(transaction, rates)
      if (rate === undefined) {
        continue
      }

      boughtQuantity += transaction.quantity
      totalCost += transaction.quantity * transaction.price * rate
    }

    if (boughtQuantity <= 0) {
      return position
    }

    const avgPrice = Math.round((totalCost / boughtQuantity) * 100) / 100
    return {
      ...position,
      avg_price: avgPrice,
      total_balance: Math.round(position.quantity * avgPrice * 100) / 100,
    }
  })
}

export function filterTransactionsByEvolutionPeriod(
  transactions: Transaction[],
  period: EvolutionPeriodKey,
  now: Date = new Date(),
): Transaction[] {
  if (period === 'all') {
    return transactions
  }

  const months = period === '3m' ? 3 : period === '12m' ? 12 : 60
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setMonth(start.getMonth() - months)

  const threshold = start.getTime()
  return transactions.filter((item) => new Date(item.transaction_date).getTime() >= threshold)
}

export function appliedEvolution(transactions: Transaction[]): EvolutionPoint[] {
  const purchases = transactions.filter((item) => item.transaction_type === 'BUY').sort(byDateAsc)

  if (purchases.length === 0) {
    return []
  }

  const byMonth = new Map<string, { date: Date; total: number }>()

  for (const purchase of purchases) {
    const date = new Date(purchase.transaction_date)
    const key = monthKeyFormatter.format(date)
    const entry = byMonth.get(key) ?? { date, total: 0 }
    entry.total += purchase.quantity * purchase.price
    if (date.getTime() > entry.date.getTime()) entry.date = date
    byMonth.set(key, entry)
  }

  let running = 0
  // A chave pt-BR é "MM/AAAA" e não ordena cronologicamente; ordena pela data.
  return [...byMonth.values()]
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .map((entry) => {
      running += entry.total
      return { date: entry.date, value: running }
    })
}

export function groupPositions(positions: Position[]): AssetGroup[] {
  const active = positions.filter((item) => item.quantity > 0)
  const byType = new Map<string, Position[]>()

  for (const position of active) {
    const bucket = byType.get(position.asset_type) ?? []
    bucket.push(position)
    byType.set(position.asset_type, bucket)
  }

  const types = [
    ...ASSET_TYPE_ORDER.filter((type) => byType.has(type)),
    ...[...byType.keys()].filter((type) => !ASSET_TYPE_ORDER.includes(type)).sort(),
  ]

  return types.map((type) => {
    const group = byType.get(type) ?? []
    return {
      type,
      label: assetTypeLabel(type),
      positions: group.sort((a, b) => a.asset_name.localeCompare(b.asset_name, 'pt-BR')),
      total: group.reduce((sum, item) => sum + item.total_balance, 0),
    }
  })
}

export function groupMovements(transactions: Transaction[]): MovementGroup[] {
  const sorted = [...transactions].sort(byDateDesc)
  const byMonth = new Map<string, Transaction[]>()

  for (const transaction of sorted) {
    const key = monthKeyFormatter.format(new Date(transaction.transaction_date))
    const bucket = byMonth.get(key) ?? []
    bucket.push(transaction)
    byMonth.set(key, bucket)
  }

  return [...byMonth.entries()].map(([key, items]) => ({
    key,
    label: formatMonth(items[0].transaction_date),
    transactions: items,
  }))
}
