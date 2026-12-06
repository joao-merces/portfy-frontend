import { ASSET_TYPE_ORDER, assetTypeLabel, isUsdAsset } from '../types'
import type { ExchangeRates, Position, Transaction } from '../types'
import { dateKey, formatMonth } from './format'

const monthKeyFormatter = new Intl.DateTimeFormat('pt-BR', {
  year: 'numeric',
  month: '2-digit',
  timeZone: 'America/Sao_Paulo',
})

/** Períodos dos filtros de data: Visão geral, Recebíveis e Movimentações. */
export type PeriodKey = '3m' | '12m' | '5y' | 'all'

export const PERIOD_FILTERS: readonly { key: PeriodKey; label: string }[] = [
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

function byDateDesc(a: Transaction, b: Transaction): number {
  return new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime()
}

export interface ContributionSummary {
  /** Compras no período, pelo valor pago. */
  bought: number
  /** Vendas no período, pelo valor recebido. */
  sold: number
  /** bought − sold: dinheiro que ficou aplicado no período. */
  net: number
  purchases: number
  sales: number
}

/**
 * Aportes líquidos do período: o que foi comprado menos o que foi vendido.
 * Não confundir com o valor investido (custo das posições abertas): uma venda
 * devolve dinheiro e zera parte do custo, então só o líquido se aproxima do
 * que continua aplicado.
 */
export function contributionSummary(transactions: Transaction[]): ContributionSummary {
  let bought = 0
  let sold = 0
  let purchases = 0
  let sales = 0

  for (const item of transactions) {
    const amount = item.quantity * item.price
    if (item.transaction_type === 'SELL') {
      sold += amount
      sales += 1
    } else {
      bought += amount
      purchases += 1
    }
  }

  return {
    bought: round(bought),
    sold: round(sold),
    net: round(bought - sold),
    purchases,
    sales,
  }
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

export interface AverageCostResult {
  /** Quantidade em carteira depois da última operação. */
  quantity: number
  /** Custo das cotas em carteira, pelo preço médio. */
  cost: number
  /** Lucro ou prejuízo das vendas: (preço de venda − preço médio) × cotas vendidas. */
  realized: number
  /** Soma de todas as compras, inclusive de cotas já vendidas. */
  bought: number
}

/**
 * Preço médio pelo método da Receita/B3, para as operações de um ativo:
 * compras somam ao custo; uma venda tira custo na proporção das cotas vendidas,
 * sem mudar o preço médio; com a posição zerada, o custo zera e a próxima
 * compra recomeça o preço médio. `priceOf` devolve o preço em reais, ou
 * undefined quando falta a cotação do dólar.
 */
export function averageCost(
  transactions: Transaction[],
  priceOf: (transaction: Transaction) => number | undefined = (transaction) => transaction.price,
): AverageCostResult | null {
  const ordered = [...transactions].sort(
    (a, b) =>
      new Date(a.transaction_date).getTime() - new Date(b.transaction_date).getTime() ||
      String(a.id).localeCompare(String(b.id), undefined, { numeric: true }),
  )
  let quantity = 0
  let cost = 0
  let realized = 0
  let bought = 0

  for (const transaction of ordered) {
    const price = priceOf(transaction)
    if (price === undefined) return null

    if (transaction.transaction_type === 'SELL') {
      const sold = Math.min(transaction.quantity, quantity)
      if (quantity > 0) {
        const average = cost / quantity
        realized += sold * (price - average)
        cost -= sold * average
      }
      quantity -= transaction.quantity
    } else {
      quantity += transaction.quantity
      cost += transaction.quantity * price
      bought += transaction.quantity * price
    }

    if (quantity <= 1e-9) {
      quantity = Math.max(quantity, 0)
      cost = 0
    }
  }

  return { quantity, cost, realized, bought }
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

    const result = averageCost(
      transactions.filter(
        (transaction) =>
          transaction.wallet_id === position.wallet_id &&
          transaction.asset_name === position.asset_name,
      ),
      (transaction) => {
        const rate = usdBrlRateFor(transaction, rates)
        return rate === undefined ? undefined : transaction.price * rate
      },
    )

    if (!result || result.quantity <= 0) {
      return position
    }

    return {
      ...position,
      avg_price: Math.round((result.cost / result.quantity) * 100) / 100,
      total_balance: Math.round(result.cost * 100) / 100,
    }
  })
}

/** Primeiro mês exibido no período (dia 1), ou null para todo o histórico. */
export function periodStart(period: PeriodKey, now: Date): Date | null {
  if (period === 'all') return null
  const months = period === '3m' ? 3 : period === '12m' ? 12 : 60
  // Inclui o mês corrente: 12 meses = este mês e os 11 anteriores.
  return new Date(now.getFullYear(), now.getMonth() - (months - 1), 1)
}

/**
 * Primeiro mês da rentabilidade do período, com a janela móvel que corretoras e
 * consolidadores usam: "12 meses" em 6/dez mede de 1º/dez do ano anterior até
 * hoje (a base é o fechamento de novembro). `periodStart` começa um mês depois
 * (mês corrente e os 11 anteriores), o que mediria só 11 meses e poucos dias.
 */
export function returnPeriodStart(period: PeriodKey, now: Date): Date | null {
  if (period === 'all') return null
  const months = period === '3m' ? 3 : period === '12m' ? 12 : 60
  return new Date(now.getFullYear(), now.getMonth() - months, 1)
}

/**
 * Transações do mesmo intervalo do gráfico de evolução: do primeiro mês do
 * período (inclusive) até hoje. Usa `periodStart`, para o cartão de aportes e
 * as barras cobrirem exatamente os mesmos meses.
 */
export function filterTransactionsByEvolutionPeriod(
  transactions: Transaction[],
  period: PeriodKey,
  now: Date = new Date(),
): Transaction[] {
  const start = periodStart(period, now)
  if (start === null) {
    return transactions
  }

  const threshold = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01`
  return transactions.filter((item) => dateKey(item.transaction_date) >= threshold)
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

export interface MonthlyMovement {
  date: Date
  buys: number
  sells: number
  /** Operações em dólar sem cotação do dia, que ficaram fora da soma. */
  pending: number
}

/**
 * Compras e vendas somadas por mês, em reais, do primeiro ao último mês com
 * operação. Meses sem operação entram zerados para o eixo do tempo ser contínuo.
 */
export function monthlyMovements(transactions: Transaction[], rates: ExchangeRates): MonthlyMovement[] {
  const byMonth = new Map<string, { buys: number; sells: number; pending: number }>()

  for (const transaction of transactions) {
    const month = dateKey(transaction.transaction_date).slice(0, 7)
    const bucket = byMonth.get(month) ?? { buys: 0, sells: 0, pending: 0 }
    const rate = isUsdAsset(transaction.asset_type) ? usdBrlRateFor(transaction, rates) : 1
    if (rate === undefined) {
      bucket.pending += 1
    } else {
      const value = transaction.quantity * transaction.price * rate
      if (transaction.transaction_type === 'SELL') bucket.sells += value
      else bucket.buys += value
    }
    byMonth.set(month, bucket)
  }

  const months = [...byMonth.keys()].sort()
  if (months.length === 0) return []

  const [firstYear, firstMonth] = months[0].split('-').map(Number)
  const [lastYear, lastMonth] = months[months.length - 1].split('-').map(Number)
  const result: MonthlyMovement[] = []

  for (let year = firstYear, month = firstMonth; year < lastYear || (year === lastYear && month <= lastMonth); ) {
    const key = `${year}-${String(month).padStart(2, '0')}`
    const bucket = byMonth.get(key) ?? { buys: 0, sells: 0, pending: 0 }
    result.push({
      date: new Date(`${key}-01T12:00:00-03:00`),
      buys: Math.round(bucket.buys * 100) / 100,
      sells: Math.round(bucket.sells * 100) / 100,
      pending: bucket.pending,
    })
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }

  return result
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
