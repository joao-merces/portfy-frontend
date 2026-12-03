import { ASSET_TYPE_ORDER, assetTypeLabel, isFixedIncome } from '../types'
import { marketSymbolForAsset } from './assetCatalog'
import { averageCost } from './portfolio'
import { dateKey } from './format'
import type { EvolutionPoint } from './portfolio'
import type {
  ExchangeRates,
  MarketDividend,
  MarketQuote,
  MonthlyHistory,
  Position,
  Transaction,
} from '../types'

export interface PositionValue {
  value: number
  invested: number
  gain: number
  percent: number | null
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

export interface CapitalGain {
  /** Lucro ou prejuízo já realizado nas vendas. */
  realized: number
  /** Valorização das posições abertas: valor de mercado − custo. */
  unrealized: number
  /** realized + unrealized. */
  total: number
  /** Soma de todas as compras dos ativos considerados: base dos percentuais. */
  bought: number
  /** (total / bought) × 100, ou null sem compras. */
  percent: number | null
  /** Ativos em carteira sem cotação, que ficaram fora da conta. */
  missing: string[]
}

/**
 * Ganho de capital da carteira, sem proventos: o realizado nas vendas mais a
 * valorização do que ainda está em carteira, com preço médio pelo método da
 * Receita/B3. `transactions` já em reais. Renda fixa fica de fora (não tem
 * cotação de mercado).
 */
export function capitalGain(
  transactions: Transaction[],
  quotes: Record<string, MarketQuote>,
  spotRate: number | undefined,
): CapitalGain {
  const bySymbol = new Map<string, Transaction[]>()
  for (const transaction of transactions) {
    if (isFixedIncome(transaction.asset_type)) continue
    const symbol = marketSymbolForAsset(transaction.asset_name)
    bySymbol.set(symbol, [...(bySymbol.get(symbol) ?? []), transaction])
  }

  let realized = 0
  let unrealized = 0
  let bought = 0
  const missing: string[] = []

  for (const [symbol, items] of bySymbol) {
    const result = averageCost(items)
    if (!result) continue

    if (result.quantity > 1e-9) {
      const price = currentPrice(symbol, quotes, spotRate)
      if (price === null) {
        // Sem cotação não dá para saber o valor de hoje: o ativo fica de fora.
        missing.push(symbol)
        continue
      }
      unrealized += result.quantity * price - result.cost
    }
    realized += result.realized
    bought += result.bought
  }

  const total = realized + unrealized
  return {
    realized: round(realized),
    unrealized: round(unrealized),
    total: round(total),
    bought: round(bought),
    percent: bought > 0 ? round((total / bought) * 100) : null,
    missing: missing.sort(),
  }
}

/**
 * Evolução mês a mês: custo das posições (preço médio) e valor de mercado no
 * fechamento de cada mês. O mês corrente usa a cotação de agora. Ativos sem
 * preço no mês (renda fixa, histórico indisponível) entram pelo custo, sem
 * ganho nem perda.
 */
export function portfolioEvolution(
  transactions: Transaction[],
  history: Record<string, MonthlyHistory>,
  quotes: Record<string, MarketQuote>,
  spotRate: number | undefined,
  now: Date,
): MarketEvolutionPoint[] {
  const sorted = [...transactions].sort(
    (a, b) => new Date(a.transaction_date).getTime() - new Date(b.transaction_date).getTime(),
  )
  if (sorted.length === 0) return []

  const currentMonth = monthOf(now)
  const months = monthRange(dateKey(sorted[0].transaction_date).slice(0, 7), currentMonth)
  const holdings = new Map<string, { quantity: number; cost: number; fixed: boolean }>()
  const points: MarketEvolutionPoint[] = []
  let cursor = 0

  for (const month of months) {
    while (cursor < sorted.length && dateKey(sorted[cursor].transaction_date).slice(0, 7) <= month) {
      const transaction = sorted[cursor]
      const symbol = marketSymbolForAsset(transaction.asset_name)
      const holding = holdings.get(symbol) ?? {
        quantity: 0,
        cost: 0,
        fixed: isFixedIncome(transaction.asset_type),
      }
      if (transaction.transaction_type === 'SELL') {
        // Venda tira custo na proporção das cotas vendidas (preço médio).
        const sold = Math.min(transaction.quantity, holding.quantity)
        if (holding.quantity > 0) holding.cost -= holding.cost * (sold / holding.quantity)
        holding.quantity -= sold
      } else {
        holding.quantity += transaction.quantity
        holding.cost += transaction.quantity * transaction.price
      }
      holdings.set(symbol, holding)
      cursor += 1
    }

    let invested = 0
    let value = 0
    let priced = false
    for (const [symbol, holding] of holdings) {
      if (holding.quantity <= 1e-9) continue
      invested += holding.cost
      const price = holding.fixed
        ? null
        : month === currentMonth
          ? currentPrice(symbol, quotes, spotRate) ?? historicalPrice(symbol, month, history)
          : historicalPrice(symbol, month, history)
      if (price === null) {
        value += holding.cost
      } else {
        value += holding.quantity * price
        priced = true
      }
    }

    points.push({
      date: new Date(`${month}-01T12:00:00-03:00`),
      invested: round(invested),
      value: round(value),
      gain: round(value - invested),
      priced,
    })
  }

  return points
}

function currentPrice(
  symbol: string,
  quotes: Record<string, MarketQuote>,
  spotRate: number | undefined,
): number | null {
  const quote = quotes[symbol]
  return quote ? quoteUnitBrl(quote, spotRate) : null
}

/** Último fechamento até o mês (inclusive), em reais. */
function historicalPrice(
  symbol: string,
  month: string,
  history: Record<string, MonthlyHistory>,
): number | null {
  const series = history[symbol]
  const close = series ? closeAtOrBefore(series, month) : null
  if (close === null || !series) return null
  if (series.currency === 'BRL') return close
  if (series.currency !== 'USD') return null
  const fx = history.USDBRL ? closeAtOrBefore(history.USDBRL, month) : null
  return fx === null ? null : close * fx
}

function closeAtOrBefore(series: MonthlyHistory, month: string): number | null {
  let found: number | null = null
  for (const entry of series.closes) {
    if (entry.month > month) break
    found = entry.close
  }
  return found
}

function monthOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function monthRange(first: string, last: string): string[] {
  const months: string[] = []
  let [year, month] = first.split('-').map(Number)
  const [lastYear, lastMonth] = last.split('-').map(Number)
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    months.push(`${year}-${String(month).padStart(2, '0')}`)
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  return months
}

export interface DividendGroup {
  type: string
  label: string
  total: number
}

export type DividendKind = 'DIVIDENDO' | 'JCP' | 'RENDIMENTO' | 'EXTERIOR'

export const DIVIDEND_KIND_LABELS: Readonly<Record<DividendKind, string>> = {
  DIVIDENDO: 'Dividendo',
  JCP: 'JCP',
  RENDIMENTO: 'Rendimento',
  EXTERIOR: 'Dividendo (exterior)',
}

/**
 * IR retido na fonte: 15% sobre JCP (Lei 9.249/95) e 30% sobre dividendos de
 * ações americanas (não há tratado Brasil–EUA). Dividendos e rendimentos de
 * FII no Brasil são isentos.
 */
const WITHHOLDING_RATE: Readonly<Record<DividendKind, number>> = {
  DIVIDENDO: 0,
  JCP: 0.15,
  RENDIMENTO: 0,
  EXTERIOR: 0.3,
}

/** Proventos de um ativo, de um tipo, somados no período. */
export interface DividendAssetRow {
  key: string
  symbol: string
  kind: DividendKind
  payments: number
  gross: number
  withheld: number
  net: number
}

/** Um pagamento: o provento por cota vezes a quantidade na data-com. */
export interface DividendPayment {
  key: string
  symbol: string
  assetType: string
  kind: DividendKind
  paymentDate: string
  recordDate: string
  quantity: number
  /** Valor por cota em reais. */
  perShare: number
  gross: number
  /** IR retido na fonte neste pagamento (JCP 15%, exterior 30%). */
  withheld: number
  net: number
}

export interface DividendBreakdown {
  points: EvolutionPoint[]
  monthlyPoints: EvolutionPoint[]
  groups: DividendGroup[]
  assets: DividendAssetRow[]
  payments: DividendPayment[]
  /** Bruto: o valor declarado pela empresa, antes do IR retido. */
  total: number
  withheld: number
  net: number
}

interface DividendEntry {
  month: string
  symbol: string
  kind: DividendKind
  assetType: string
  value: number
  paymentDate: string
  recordDate: string
  quantity: number
  perShare: number
}

export function dividendKind(dividend: MarketDividend): DividendKind {
  if (dividend.currency !== 'BRL') return 'EXTERIOR'
  const label = dividend.label.toLocaleUpperCase('pt-BR')
  if (label.includes('JCP') || label.includes('JUROS')) return 'JCP'
  if (label.includes('RENDIMENTO')) return 'RENDIMENTO'
  return 'DIVIDENDO'
}

function dividendEntries(
  dividends: MarketDividend[],
  transactions: Transaction[],
  rates: ExchangeRates,
  spotRate: number | undefined,
  range: DateKeyRange,
  now: Date,
): DividendEntry[] {
  const todayKey = dateKey(now.toISOString())
  const startKey = range.start
  const endKey = range.end && range.end < todayKey ? range.end : todayKey
  const assetTypes = new Map<string, string>()

  for (const transaction of transactions) {
    const symbol = marketSymbolForAsset(transaction.asset_name)
    if (!assetTypes.has(symbol)) assetTypes.set(symbol, transaction.asset_type)
  }

  const entries: DividendEntry[] = []
  for (const dividend of dividends) {
    const paymentDate = dateKey(dividend.paymentDate)
    if (paymentDate > endKey || paymentDate < startKey) continue

    const recordDate = dividend.recordDate ? dateKey(dividend.recordDate) : paymentDate
    const quantity = quantityAtDate(transactions, dividend.symbol, recordDate)
    if (quantity <= 0 || dividend.amount <= 0) continue

    const rate = dividendRate(dividend, paymentDate, rates, spotRate)
    if (rate === null) continue

    entries.push({
      month: paymentDate.slice(0, 7),
      symbol: dividend.symbol,
      kind: dividendKind(dividend),
      assetType: assetTypes.get(dividend.symbol) ?? 'UNKNOWN',
      value: dividend.amount * quantity * rate,
      paymentDate,
      recordDate,
      quantity,
      perShare: dividend.amount * rate,
    })
  }

  return entries
}

function buildDividendBreakdown(entries: DividendEntry[]): DividendBreakdown {
  const byMonth = new Map<string, number>()
  const byType = new Map<string, number>()
  const byAsset = new Map<string, DividendAssetRow>()

  for (const entry of entries) {
    byMonth.set(entry.month, (byMonth.get(entry.month) ?? 0) + entry.value)
    byType.set(entry.assetType, (byType.get(entry.assetType) ?? 0) + entry.value)

    const key = `${entry.symbol}|${entry.kind}`
    const row = byAsset.get(key) ?? {
      key,
      symbol: entry.symbol,
      kind: entry.kind,
      payments: 0,
      gross: 0,
      withheld: 0,
      net: 0,
    }
    row.payments += 1
    row.gross += entry.value
    byAsset.set(key, row)
  }

  // Meses sem provento entram zerados, para o eixo do tempo ser contínuo.
  const knownMonths = [...byMonth.keys()].sort()
  const months: [string, number][] =
    knownMonths.length === 0
      ? []
      : monthRange(knownMonths[0], knownMonths[knownMonths.length - 1]).map((month) => [
          month,
          byMonth.get(month) ?? 0,
        ])
  let running = 0
  const points: EvolutionPoint[] = []
  const monthlyPoints: EvolutionPoint[] = []

  for (const [month, value] of months) {
    running += value
    const date = new Date(`${month}-01T12:00:00-03:00`)
    points.push({ date, value: round(running) })
    monthlyPoints.push({ date, value: round(value) })
  }

  const types = [
    ...ASSET_TYPE_ORDER.filter((type) => byType.has(type)),
    ...[...byType.keys()].filter((type) => !ASSET_TYPE_ORDER.includes(type)).sort(),
  ]
  const groups = types.map((type) => ({
    type,
    label: type === 'UNKNOWN' ? 'Outros' : assetTypeLabel(type),
    total: round(byType.get(type) ?? 0),
  }))

  // Arredonda cada linha uma vez e soma os valores já arredondados, para que
  // os totais batam com o que aparece na tabela.
  const assets = [...byAsset.values()].map((row) => {
    const gross = round(row.gross)
    const withheld = round(gross * WITHHOLDING_RATE[row.kind])
    return { ...row, gross, withheld, net: round(gross - withheld) }
  })
  const gross = round(assets.reduce((sum, row) => sum + row.gross, 0))
  const withheld = round(assets.reduce((sum, row) => sum + row.withheld, 0))

  const payments = entries.map((entry, index) => {
    const paymentGross = round(entry.value)
    const paymentWithheld = round(paymentGross * WITHHOLDING_RATE[entry.kind])
    return {
      key: `${entry.symbol}|${entry.paymentDate}|${entry.kind}|${index}`,
      symbol: entry.symbol,
      assetType: entry.assetType,
      kind: entry.kind,
      paymentDate: entry.paymentDate,
      recordDate: entry.recordDate,
      quantity: entry.quantity,
      perShare: entry.perShare,
      gross: paymentGross,
      withheld: paymentWithheld,
      net: round(paymentGross - paymentWithheld),
    }
  })

  return {
    points,
    monthlyPoints,
    groups,
    assets,
    payments,
    total: gross,
    withheld,
    net: round(gross - withheld),
  }
}

/** Datas AAAA-MM-DD, inclusive. '' deixa o lado aberto; o fim nunca passa de hoje. */
export interface DateKeyRange {
  start: string
  end: string
}

export function dividendBreakdown(
  dividends: MarketDividend[],
  transactions: Transaction[],
  rates: ExchangeRates,
  spotRate: number | undefined,
  range: DateKeyRange,
  now: Date,
): DividendBreakdown {
  return buildDividendBreakdown(dividendEntries(dividends, transactions, rates, spotRate, range, now))
}

export function dividendTotal(
  dividends: MarketDividend[],
  transactions: Transaction[],
  rates: ExchangeRates,
  spotRate: number | undefined,
  range: DateKeyRange,
  now: Date,
): number {
  return dividendBreakdown(dividends, transactions, rates, spotRate, range, now).total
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

function round(value: number): number {
  return Math.round(value * 100) / 100
}
