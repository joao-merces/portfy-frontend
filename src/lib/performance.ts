import { isFixedIncome } from '../types'
import type { IndexerPoint, MarketQuote, MonthlyClose, MonthlyHistory, Transaction } from '../types'
import { marketSymbolForAsset } from './assetCatalog'
import type { IndexerSeries } from './fixedIncome'
import { dateKey } from './format'

/*
 * Valor da carteira mês a mês, variação e rentabilidade ponderada.
 *
 * Tudo em reais: `transactions` já convertidas (toBrlTransactions). Ações,
 * FIIs, ETFs e cripto usam o fechamento de cada mês (e a cotação de agora no
 * mês corrente); renda fixa é corrigida pelo indexador; o que não tem preço
 * entra pelo custo, sem ganho nem perda.
 */

export interface HoldingValue {
  symbol: string
  assetType: string
  quantity: number
  /** Custo das cotas em carteira, pelo preço médio. */
  cost: number
  /** Valor de mercado; igual ao custo quando falta preço. */
  value: number
  priced: boolean
}

export interface ValuationPoint {
  /** Dia 1 do mês, ao meio-dia de Brasília (para não virar o mês por fuso). */
  date: Date
  month: string
  /** Custo das posições abertas no fim do mês. */
  invested: number
  /** Valor de mercado no fim do mês. */
  value: number
  /** Compras − vendas no mês. */
  flow: number
  /** Fluxo ponderado pelos dias em que o dinheiro ficou aplicado no mês. */
  weightedFlow: number
}

export interface Valuation {
  points: ValuationPoint[]
  /** Posições abertas hoje, com valor de mercado. */
  holdings: HoldingValue[]
  /** Ativos em carteira sem cotação hoje (entram pelo custo). */
  missing: string[]
  /**
   * Lucro ou prejuízo das vendas: valor vendido menos o custo que saiu da
   * posição (preço médio; na renda fixa, a parte do custo resgatada).
   */
  realized: number
}

interface Holding {
  symbol: string
  assetType: string
  quantity: number
  cost: number
  /** Renda fixa: cotas do índice do indexador (custo ÷ índice na compra). */
  units: number
  index: ((date: string) => number | null) | null
  maturity: string | null
}

export function portfolioValuation(
  transactions: Transaction[],
  history: Record<string, MonthlyHistory>,
  quotes: Record<string, MarketQuote>,
  spotRate: number | undefined,
  indexerSeries: IndexerSeries,
  now: Date,
): Valuation {
  const sorted = [...transactions].sort(
    (a, b) =>
      dateKey(a.transaction_date).localeCompare(dateKey(b.transaction_date)) ||
      String(a.id).localeCompare(String(b.id), undefined, { numeric: true }),
  )
  if (sorted.length === 0) return { points: [], holdings: [], missing: [], realized: 0 }

  const today = localDateKey(now)
  const currentMonth = today.slice(0, 7)
  const months = monthRange(dateKey(sorted[0].transaction_date).slice(0, 7), currentMonth)
  const holdings = new Map<string, Holding>()
  const points: ValuationPoint[] = []
  let cursor = 0
  let realized = 0

  for (const month of months) {
    const monthEnd = month === currentMonth ? today : lastDayOfMonth(month)
    const days = Number(monthEnd.slice(8, 10))
    let flow = 0
    let weightedFlow = 0

    while (cursor < sorted.length && dateKey(sorted[cursor].transaction_date).slice(0, 7) <= month) {
      const transaction = sorted[cursor]
      cursor += 1
      const date = dateKey(transaction.transaction_date)
      const symbol = marketSymbolForAsset(transaction.asset_name)
      const holding = holdings.get(symbol) ?? newHolding(symbol, transaction, indexerSeries)
      const amount = transaction.quantity * transaction.price

      if (transaction.transaction_type === 'SELL') {
        // Venda tira custo (e cotas do índice) na proporção vendida. Na renda
        // fixa a proporção é a do valor resgatado sobre o saldo corrigido do
        // dia: "1 cota" de um CDB com vários aportes não diz quanto saiu.
        const sold = Math.min(transaction.quantity, holding.quantity)
        const index = holding.index?.(date)
        const balance = index && holding.units > 0 ? holding.units * index : 0
        const share = balance > 0
          ? Math.min(1, amount / balance)
          : holding.quantity > 0 ? sold / holding.quantity : 0
        const costOut = holding.cost * share
        // Vende só o que havia: uma venda maior que a posição não inventa lucro.
        const proceeds = balance > 0 ? Math.min(amount, balance) : sold * transaction.price
        if (share > 0) realized += proceeds - costOut
        holding.cost -= costOut
        holding.units -= holding.units * share
        holding.quantity -= balance > 0 ? holding.quantity * share : sold
        if (holding.quantity <= 1e-9 || share >= 1 - 1e-9) {
          holding.quantity = 0
          holding.cost = 0
          holding.units = 0
        }
      } else {
        holding.quantity += transaction.quantity
        holding.cost += amount
        const index = holding.index?.(date)
        if (index) holding.units += amount / index
      }
      holdings.set(symbol, holding)

      const signed = transaction.transaction_type === 'SELL' ? -amount : amount
      // Dietz modificado: o dinheiro que entra no dia d rende (dias − d + 1) dos dias do mês.
      const day = Number(date.slice(8, 10))
      flow += signed
      weightedFlow += signed * Math.max(0, days - day + 1) / days
    }

    let invested = 0
    let value = 0
    for (const holding of holdings.values()) {
      if (holding.quantity <= 1e-9) continue
      invested += holding.cost
      value += holdingValue(holding, month, monthEnd, month === currentMonth, history, quotes, spotRate).value
    }

    points.push({
      date: new Date(`${month}-01T12:00:00-03:00`),
      month,
      invested: round(invested),
      value: round(value),
      flow: round(flow),
      weightedFlow: round(weightedFlow),
    })
  }

  const current: HoldingValue[] = []
  const missing: string[] = []
  for (const holding of holdings.values()) {
    if (holding.quantity <= 1e-9) continue
    const result = holdingValue(holding, currentMonth, today, true, history, quotes, spotRate)
    if (!result.priced && !isFixedIncome(holding.assetType)) missing.push(holding.symbol)
    current.push({
      symbol: holding.symbol,
      assetType: holding.assetType,
      quantity: holding.quantity,
      cost: round(holding.cost),
      value: round(result.value),
      priced: result.priced,
    })
  }

  return { points, holdings: current, missing: missing.sort(), realized: round(realized) }
}

function newHolding(symbol: string, transaction: Transaction, series: IndexerSeries): Holding {
  const fixed = isFixedIncome(transaction.asset_type)
  return {
    symbol,
    assetType: transaction.asset_type,
    quantity: 0,
    cost: 0,
    units: 0,
    index: fixed ? fixedIncomeIndex(transaction, series) : null,
    maturity: fixed && !transaction.no_maturity && transaction.maturity_date
      ? transaction.maturity_date.slice(0, 10)
      : null,
  }
}

function holdingValue(
  holding: Holding,
  month: string,
  date: string,
  isCurrent: boolean,
  history: Record<string, MonthlyHistory>,
  quotes: Record<string, MarketQuote>,
  spotRate: number | undefined,
): { value: number; priced: boolean } {
  if (holding.index) {
    // Depois do vencimento o título para de render.
    const until = holding.maturity && holding.maturity < date ? holding.maturity : date
    const index = holding.index(until)
    return index && holding.units > 0
      ? { value: holding.units * index, priced: true }
      : { value: holding.cost, priced: false }
  }

  // As quantidades são as das operações, da época: o preço também precisa ser.
  const historical = historicalPrice(holding.symbol, month, history, { asTraded: true })
  const current = currentPrice(holding.symbol, quotes, spotRate)
  // Sem histórico mensal: mês atual usa cotação atual; meses passados ficam no custo (sem curva fictícia).
  const price = isCurrent ? current ?? historical : historical
  return price === null
    ? { value: holding.cost, priced: false }
    : { value: holding.quantity * price, priced: true }
}

/**
 * Índice acumulado do título até uma data, numa base arbitrária: o valor do
 * título é custo × índice(hoje) ÷ índice(compra). CDI: % do CDI diário, como
 * os bancos aplicam (1 + CDI do dia × percentual). IPCA:
 * IPCA mensal mais a taxa prefixada ao ano. Null sem série do indexador.
 */
function fixedIncomeIndex(
  transaction: Transaction,
  series: IndexerSeries,
): ((date: string) => number | null) | null {
  const rate = transaction.indexer_rate
  if (rate === null || !Number.isFinite(rate)) return null

  if (transaction.indexer === 'CDI') {
    const points = series.CDI
    if (!points || points.length === 0) return null
    const cumulative = accumulate(points, (value) => 1 + (value / 100) * (rate / 100))
    return (date) => cumulative.at(date)
  }

  if (transaction.indexer === 'IPCA') {
    const points = series.IPCA
    if (!points || points.length === 0) return null
    // A série do IPCA é mensal: conta o mês inteiro a partir do mês seguinte.
    const cumulative = accumulate(points, (value) => 1 + value / 100, (date) => date.slice(0, 7))
    const spread = 1 + rate / 100
    if (spread <= 0) return null
    return (date) => {
      const years = (Date.parse(`${date}T12:00:00Z`) - Date.parse('2000-01-01T12:00:00Z')) / (365.2425 * 86_400_000)
      return cumulative.at(date.slice(0, 7)) * Math.pow(spread, years)
    }
  }

  return null
}

function accumulate(
  points: IndexerPoint[],
  factor: (value: number) => number,
  key: (date: string) => string = (date) => date.slice(0, 10),
): { at: (date: string) => number } {
  const ordered = points
    .filter((point) => Number.isFinite(point.value))
    .map((point) => ({ key: key(point.date), factor: factor(point.value) }))
    .sort((a, b) => a.key.localeCompare(b.key))
  const keys: string[] = []
  const totals: number[] = []
  let total = 1
  for (const point of ordered) {
    total *= point.factor
    keys.push(point.key)
    totals.push(total)
  }

  return {
    at: (date) => {
      // Busca binária do último ponto até a data.
      let low = 0
      let high = keys.length - 1
      let found = -1
      while (low <= high) {
        const middle = (low + high) >> 1
        if (keys[middle] <= date) {
          found = middle
          low = middle + 1
        } else {
          high = middle - 1
        }
      }
      return found < 0 ? 1 : totals[found]
    },
  }
}

export interface Variation {
  /** Custo das posições abertas. */
  invested: number
  /** Valor de mercado das posições abertas. */
  value: number
  /** value − invested. */
  amount: number
  /** amount ÷ invested × 100, ou null sem posições. */
  percent: number | null
}

/** Variação: saldo atual menos o valor investido nas posições abertas, sem proventos. */
export function variation(valuation: Valuation): Variation {
  const invested = valuation.holdings.reduce((sum, holding) => sum + holding.cost, 0)
  const value = valuation.holdings.reduce((sum, holding) => sum + holding.value, 0)
  const amount = value - invested
  return {
    invested: round(invested),
    value: round(value),
    amount: round(amount),
    percent: invested > 0 ? round((amount / invested) * 100) : null,
  }
}

export interface ReturnPoint {
  date: Date
  month: string
  /** Rentabilidade do mês, em fração (0,01 = 1%). */
  monthly: number
  /** Fator acumulado desde o primeiro mês (1,10 = +10%). */
  factor: number
}

/**
 * Rentabilidade ponderada pelo tempo (TWR): a de cada mês pelo método de
 * Dietz modificado, encadeadas. Aportes e retiradas não distorcem o resultado
 * porque cada mês mede o rendimento sobre o dinheiro que estava aplicado.
 * Proventos entram como ganho no mês em que foram pagos.
 */
export function weightedReturns(
  points: ValuationPoint[],
  dividendsByMonth: ReadonlyMap<string, number>,
): ReturnPoint[] {
  const result: ReturnPoint[] = []
  let factor = 1
  let previous = 0

  for (const point of points) {
    const income = dividendsByMonth.get(point.month) ?? 0
    const base = previous + point.weightedFlow
    const gain = point.value - previous - point.flow + income
    // Base muito pequena (carteira vazia) daria um percentual sem sentido.
    const monthly = base > 1 ? gain / base : 0
    factor *= 1 + monthly
    result.push({ date: point.date, month: point.month, monthly, factor })
    previous = point.value
  }

  return result
}

/** Rentabilidade acumulada (em %) dos meses a partir de `startMonth`. */
export function returnSince(series: ReturnPoint[], startMonth: string | null): number | null {
  if (series.length === 0) return null
  const last = series[series.length - 1]
  if (startMonth === null) return round((last.factor - 1) * 100)
  const before = [...series].reverse().find((point) => point.month < startMonth)
  const base = before ? before.factor : 1
  return round((last.factor / base - 1) * 100)
}

/**
 * Série acumulada (em %) a partir do mês `startMonth`, recomeçando do zero:
 * a base é o mês anterior ao início. Sem mês anterior, `fromOne` usa 1 (séries
 * que já começam em 1, como a carteira e o CDI); senão, o primeiro mês vira a
 * base (preços de índices, que começam em qualquer valor).
 */
export function rebase(
  series: ReturnPoint[],
  startMonth: string | null,
  fromOne = true,
): { date: Date; month: string; percent: number }[] {
  const visible = startMonth === null ? series : series.filter((point) => point.month >= startMonth)
  if (visible.length === 0) return []
  const index = series.indexOf(visible[0])
  const base = index > 0 ? series[index - 1].factor : fromOne ? 1 : visible[0].factor
  return visible.map((point) => ({
    date: point.date,
    month: point.month,
    percent: round((point.factor / base - 1) * 100),
  }))
}

function currentPrice(
  symbol: string,
  quotes: Record<string, MarketQuote>,
  spotRate: number | undefined,
): number | null {
  const quote = quotes[symbol]
  if (!quote) return null
  if (quote.currency === 'USD') {
    return spotRate === undefined || !Number.isFinite(spotRate) ? null : quote.price * spotRate
  }
  return quote.price
}

/**
 * Último fechamento até o mês (inclusive), em reais. O histórico vem ajustado
 * por desdobramentos e bonificações, o que serve para comparar índices; com
 * `asTraded`, o ajuste é desfeito e o preço é o negociado na época, o que
 * casa com as quantidades das operações (o evento entra como compra quando
 * rende cotas inteiras).
 */
export function historicalPrice(
  symbol: string,
  month: string,
  history: Record<string, MonthlyHistory>,
  { asTraded = false }: { asTraded?: boolean } = {},
): number | null {
  const series = history[symbol]
  const entry = series ? closeAtOrBefore(series, month) : null
  if (entry === null || !series) return null
  const close = asTraded ? entry.close * splitFactorAfter(series, entry.month) : entry.close
  if (series.currency === 'BRL') return close
  if (series.currency !== 'USD') return null
  const fx = history.USDBRL ? closeAtOrBefore(history.USDBRL, month) : null
  return fx === null ? null : close * fx.close
}

function closeAtOrBefore(series: MonthlyHistory, month: string): MonthlyClose | null {
  let found: MonthlyClose | null = null
  for (const entry of series.closes) {
    if (entry.month > month) break
    found = entry
  }
  return found
}

/** Produto dos eventos depois do mês: o fechamento do mês do evento já é posterior a ele. */
function splitFactorAfter(series: MonthlyHistory, month: string): number {
  let factor = 1
  for (const split of series.splits ?? []) {
    if (split.date.slice(0, 7) > month && split.ratio > 0) factor *= split.ratio
  }
  return factor
}

export function monthRange(first: string, last: string): string[] {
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

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function lastDayOfMonth(month: string): string {
  const [year, value] = month.split('-').map(Number)
  const day = new Date(year, value, 0).getDate()
  return `${month}-${String(day).padStart(2, '0')}`
}

function localDateKey(date: Date): string {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
