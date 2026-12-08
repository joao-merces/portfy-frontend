import { ASSET_TYPE_ORDER, assetTypeLabel } from '../types'
import { marketSymbolForAsset } from './assetCatalog'
import { dateKey } from './format'
import { monthRange } from './performance'
import type { EvolutionPoint } from './portfolio'
import type {
  ExchangeRates,
  MarketDividend,
  MarketQuote,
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

export function quoteUnitBrl(quote: MarketQuote, spotRate: number | undefined): number | null {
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
