import { useEffect, useMemo, useState } from 'react'
import { DataTable, EmptyState, Field, InfoTip, Panel, PriceStack, SelectField } from '../components/ui'
import type { DataTableColumn } from '../components/ui'
import { api, listB3Tickers } from '../lib/api'
import { marketSymbolForAsset } from '../lib/assetCatalog'
import { assetLogoUrl, formatAssetName, formatMoney, formatSignedPercent } from '../lib/format'
import { quoteForAsset, quoteUnitBrl } from '../lib/market'
import { useSort } from '../lib/sorting'
import { fairResults, type FairMethodKey } from '../lib/valuation'
import { isFixedIncome, isUsdAsset } from '../types'
import type { AssetFundamentals, ExchangeRates, MarketDividend, MarketQuote, Position, TickerSuggestion } from '../types'

type MethodFilter = 'all' | FairMethodKey
type Universe = 'portfolio' | 'top_stocks' | 'top_fiis' | 'search'

interface RankingRow {
  symbol: string
  name: string
  assetType: string
  priceBrl: number | null
  priceUsd: number | null
  usd: boolean
  dps12m: number | null
  dps5yAvg: number | null
  eps: number | null
  bvps: number | null
  fair: number | null
  margin: number | null
  formula: string
  whenToUse: string
  unavailableReason?: string
}

interface BrListItem { stock: string; type?: string; name?: string }

const METHOD_OPTIONS: readonly { value: MethodFilter; label: string }[] = [
  { value: 'all', label: 'Todos (melhor margem)' },
  { value: 'bazin', label: 'Bazin' },
  { value: 'parisotto', label: 'Parisotto (média 5 anos)' },
  { value: 'projetivo', label: 'Projetivo (Bazin + crescimento)' },
  { value: 'gordon', label: 'Gordon (DDM)' },
  { value: 'graham', label: 'Graham' },
]

const TYPE_OPTIONS = [
  { value: 'ALL', label: 'Todas as classes' },
  { value: 'BRAZILIAN_STOCK', label: 'Ações BR' },
  { value: 'BRAZILIAN_FII', label: 'FIIs' },
]

const UNIVERSE_OPTIONS = [
  { value: 'portfolio', label: 'Minha carteira' },
  { value: 'top_stocks', label: 'Top ações BR (market cap)' },
  { value: 'top_fiis', label: 'Top FIIs BR (market cap)' },
  { value: 'search', label: 'Buscar ativo BR' },
]

async function listBrMarket(type: 'stock' | 'fund', limit: number, signal?: AbortSignal): Promise<BrListItem[]> {
  const res = await fetch(`https://brapi.dev/api/quote/list?sortBy=market_cap_basic&sortOrder=desc&limit=${limit}&type=${type}`, { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) return []
  const payload = (await res.json()) as { stocks?: BrListItem[] }
  return (payload.stocks ?? []).filter((s) => /^[A-Z]{4}\d{1,2}[A-Z]?$/.test(s.stock))
}

function sumDividendsLastYears(dividends: MarketDividend[], symbol: string, years: number, now: Date): number[] {
  const byYear = new Map<number, number>()
  for (const d of dividends) {
    if (d.symbol !== symbol) continue
    const year = Number(d.paymentDate.slice(0, 4))
    if (!Number.isFinite(year)) continue
    byYear.set(year, (byYear.get(year) ?? 0) + d.amount)
  }
  const currentYear = now.getFullYear()
  const out: number[] = []
  for (let i = 0; i < years; i++) {
    const v = byYear.get(currentYear - i)
    if (v !== undefined) out.push(v)
  }
  return out
}

function sumDps12m(dividends: MarketDividend[], symbol: string, now: Date): number {
  const cutoff = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
  let sum = 0
  for (const d of dividends) {
    if (d.symbol !== symbol) continue
    const dt = new Date(d.paymentDate)
    if (Number.isNaN(dt.getTime())) continue
    if (dt >= cutoff && dt <= now) sum += d.amount
  }
  return Math.round(sum * 10000) / 10000
}

export function Ranking({
  positions,
  quotes,
  fundamentals,
  dividends,
  rates: _rates,
  spotRate,
  now,
}: {
  positions: Position[]
  quotes: Record<string, MarketQuote>
  fundamentals: Record<string, AssetFundamentals>
  dividends: MarketDividend[]
  rates: ExchangeRates
  spotRate: number | undefined
  now: Date
}) {
  const [universe, setUniverse] = useState<Universe>('top_stocks')
  const [limit, setLimit] = useState<string>('50')
  const [query, setQuery] = useState('')
  const [loadingUniverse, setLoadingUniverse] = useState(false)
  const [searching, setSearching] = useState(false)
  const [marketItems, setMarketItems] = useState<{ symbol: string; assetType: string }[]>([])
  const [marketQuotes, setMarketQuotes] = useState<Record<string, MarketQuote>>({})
  const [marketFundamentals, setMarketFundamentals] = useState<Record<string, AssetFundamentals>>({})
  const [marketDividends, setMarketDividends] = useState<MarketDividend[]>([])

  const [method, setMethod] = useState<MethodFilter>('all')
  const [typeFilter, setTypeFilter] = useState<string>('ALL')
  const [minMargin, setMinMargin] = useState<string>('0')
  const [minYield, setMinYield] = useState<string>('6')
  const [requiredReturn, setRequiredReturn] = useState<string>('10')
  const [growth, setGrowth] = useState<string>('3')
  const [onlyWithPrice, setOnlyWithPrice] = useState(true)

  const { sort, toggle } = useSort<string>({ key: 'margin', direction: 'desc' })

  // Carrega universo top BR.
  useEffect(() => {
    if (universe !== 'top_stocks' && universe !== 'top_fiis') return
    let active = true
    const controller = new AbortController()
    const n = Math.max(10, Math.min(100, Number(limit) || 50))
    setLoadingUniverse(true)
    listBrMarket(universe === 'top_fiis' ? 'fund' : 'stock', n, controller.signal)
      .then((items) => {
        if (!active) return
        setMarketItems(items.map((i) => ({ symbol: i.stock.toUpperCase(), assetType: universe === 'top_fiis' ? 'BRAZILIAN_FII' : 'BRAZILIAN_STOCK' })))
      })
      .catch(() => { if (active) setMarketItems([]) })
      .finally(() => { if (active) setLoadingUniverse(false) })
    return () => { active = false; controller.abort() }
  }, [universe, limit])

  // Busca por nome/ticker.
  useEffect(() => {
    if (universe !== 'search') return
    const q = query.trim()
    if (q.length < 2) { setMarketItems([]); return }
    let active = true
    const controller = new AbortController()
    const t = window.setTimeout(() => {
      setSearching(true)
      listB3Tickers(q, controller.signal)
        .then((items: TickerSuggestion[]) => {
          if (!active) return
          setMarketItems(items.filter((i) => i.assetType === 'BRAZILIAN_STOCK' || i.assetType === 'BRAZILIAN_FII').map((i) => ({ symbol: i.symbol.toUpperCase(), assetType: i.assetType ?? 'BRAZILIAN_STOCK' })))
        })
        .catch(() => { if (active) setMarketItems([]) })
        .finally(() => { if (active) setSearching(false) })
    }, 250)
    return () => { active = false; controller.abort(); window.clearTimeout(t) }
  }, [universe, query])

  // Carrega quotes/fundamentos/dividendos do universo de mercado.
  useEffect(() => {
    if (universe === 'portfolio') return
    const symbols = [...new Set(marketItems.map((s) => s.symbol))]
    if (symbols.length === 0) { setMarketQuotes({}); setMarketFundamentals({}); setMarketDividends([]); return }
    let active = true
    const controller = new AbortController()
    const end = now.toISOString().slice(0, 10)
    const start = `${now.getFullYear() - 5}-01-01`
    Promise.all([
      api.listMarketQuotes(symbols, controller.signal),
      api.listMarketFundamentals(symbols, controller.signal),
      api.listMarketDividends(symbols, start, end, controller.signal),
    ])
      .then(([qRes, fRes, dRes]) => {
        if (!active) return
        setMarketQuotes(qRes.quotes); setMarketFundamentals(fRes.fundamentals); setMarketDividends(dRes.dividends)
      })
      .catch(() => undefined)
    return () => { active = false; controller.abort() }
  }, [universe, marketItems, now])

  const rows = useMemo(() => {
    const minYieldN = Number(minYield.replace(',', '.'))
    const reqN = Number(requiredReturn.replace(',', '.'))
    const growthN = Number(growth.replace(',', '.'))
    const minMarginN = Number(minMargin.replace(',', '.'))

    const source: { symbol: string; assetType: string; usd: boolean }[] = []
    if (universe === 'portfolio') {
      const bySymbol = new Map<string, { symbol: string; assetType: string; usd: boolean }>()
      for (const p of positions) {
        if (p.quantity <= 0 || isFixedIncome(p.asset_type)) continue
        const symbol = marketSymbolForAsset(p.asset_name)
        if (!bySymbol.has(symbol)) bySymbol.set(symbol, { symbol, assetType: p.asset_type, usd: isUsdAsset(p.asset_type) })
      }
      source.push(...bySymbol.values())
    } else {
      for (const s of marketItems) source.push({ symbol: s.symbol, assetType: s.assetType, usd: false })
    }

    const qMap = universe === 'portfolio' ? quotes : marketQuotes
    const fMap = universe === 'portfolio' ? fundamentals : marketFundamentals
    const dList = universe === 'portfolio' ? dividends : marketDividends

    const list: RankingRow[] = []
    for (const item of source) {
      if (typeFilter !== 'ALL' && item.assetType !== typeFilter) continue
      const quote = quoteForAsset(item.symbol, qMap)
      const priceBrl = quote ? quoteUnitBrl(quote, spotRate) : null
      const priceUsd = quote && quote.currency === 'USD' ? quote.price : null
      if (onlyWithPrice && priceBrl === null) continue

      const f = fMap[item.symbol]
      const dps12m = sumDps12m(dList, item.symbol, now)
      const dps5y = sumDividendsLastYears(dList, item.symbol, 5, now)
      const dps5yAvg = dps5y.length > 0 ? dps5y.reduce((a, b) => a + b, 0) / dps5y.length : null

      const results = fairResults({
        price: priceBrl,
        dps12m: dps12m > 0 ? dps12m : null,
        dps5y,
        eps: f?.eps ?? null,
        bvps: f?.bookValuePerShare ?? null,
        minYieldPercent: Number.isFinite(minYieldN) ? minYieldN : 6,
        requiredReturnPercent: Number.isFinite(reqN) ? reqN : 10,
        growthPercent: Number.isFinite(growthN) ? growthN : 0,
      })

      const chosen =
        method === 'all'
          ? results.filter((r) => r.fairPrice !== null && r.margin !== null).sort((a, b) => (b.margin ?? -9999) - (a.margin ?? -9999))[0] ?? results[0]
          : results.find((r) => r.key === method) ?? results[0]

      if (Number.isFinite(minMarginN) && (chosen.margin ?? -Infinity) < minMarginN) continue

      list.push({
        symbol: item.symbol, name: formatAssetName(item.symbol), assetType: item.assetType,
        priceBrl, priceUsd, usd: item.usd, dps12m: dps12m > 0 ? dps12m : null, dps5yAvg,
        eps: f?.eps ?? null, bvps: f?.bookValuePerShare ?? null,
        fair: chosen.fairPrice, margin: chosen.margin, formula: chosen.formula, whenToUse: chosen.whenToUse, unavailableReason: chosen.unavailableReason,
      })
    }
    return list
  }, [universe, positions, marketItems, quotes, marketQuotes, fundamentals, marketFundamentals, dividends, marketDividends, spotRate, now, method, typeFilter, minMargin, minYield, requiredReturn, growth, onlyWithPrice])

  const columns: DataTableColumn<RankingRow>[] = [
    { id: 'name', header: 'Ativo', cell: (row) => (<span className="asset-name-cell"><AssetLogo name={row.symbol} /><span>{row.name}</span></span>), sortValue: (row) => row.name, className: 'cell-name' },
    { id: 'price', header: 'Cotação', numeric: true, cell: (row) => row.priceUsd !== null ? <PriceStack usd={row.priceUsd} brl={row.priceBrl} /> : (row.priceBrl === null ? '—' : formatMoney(row.priceBrl)), sortValue: (row) => row.priceBrl },
    { id: 'dps', header: 'DPS 12m', numeric: true, cell: (row) => (row.dps12m === null ? '—' : formatMoney(row.dps12m)), sortValue: (row) => row.dps12m },
    { id: 'dps5', header: 'Média 5a', numeric: true, cell: (row) => (row.dps5yAvg === null ? '—' : formatMoney(row.dps5yAvg)), sortValue: (row) => row.dps5yAvg },
    { id: 'eps', header: 'LPA', numeric: true, cell: (row) => (row.eps === null ? '—' : formatMoney(row.eps)), sortValue: (row) => row.eps },
    { id: 'bvps', header: 'VPA', numeric: true, cell: (row) => (row.bvps === null ? '—' : formatMoney(row.bvps)), sortValue: (row) => row.bvps },
    {
      id: 'fair', header: 'Preço-teto', numeric: true,
      cell: (row) => row.fair === null ? <span title={row.unavailableReason}>—</span> : (
        <span className="fair-cell">
          {formatMoney(row.fair)}
          <InfoTip label={`Detalhes do cálculo: ${row.name}`}>
            <strong>Fórmula:</strong> {row.formula}<br />
            <strong>Quando usar:</strong> {row.whenToUse}
            {row.unavailableReason ? (<><br /><strong>Obs.:</strong> {row.unavailableReason}</>) : null}
          </InfoTip>
        </span>
      ),
      sortValue: (row) => row.fair,
    },
    { id: 'margin', header: 'Margem', numeric: true, cell: (row) => row.margin === null ? '—' : <span className={row.margin >= 0 ? 'cell-buy' : 'cell-sell'}>{formatSignedPercent(row.margin)}</span>, sortValue: (row) => row.margin },
  ]

  return (
    <Panel title="Ranking de ações" note="Preço-teto e margem de segurança. Empresas brasileiras (B3).">
      <div className="ranking-filters">
        <SelectField id="rank-universe" label="Universo" value={universe} options={UNIVERSE_OPTIONS} onChange={(v) => setUniverse(v as Universe)} />
        {(universe === 'top_stocks' || universe === 'top_fiis') && (
          <Field id="rank-limit" label="Qtd. (top por market cap)" value={limit} inputMode="numeric" onChange={setLimit} />
        )}
        {universe === 'search' && (
          <Field id="rank-query" label="Buscar ativo BR" value={query} placeholder="PETR, VALE, ITUB..." onChange={setQuery} />
        )}
        <SelectField id="rank-method" label="Método" value={method} options={METHOD_OPTIONS} onChange={(v) => setMethod(v as MethodFilter)} />
        <SelectField id="rank-type" label="Classe" value={typeFilter} options={TYPE_OPTIONS} onChange={setTypeFilter} />
        <Field id="rank-min-yield" label="Yield mínimo (%)" value={minYield} inputMode="decimal" onChange={setMinYield} />
        <Field id="rank-growth" label="Crescimento g (%)" value={growth} inputMode="decimal" onChange={setGrowth} />
        <Field id="rank-required" label="Retorno k (%)" value={requiredReturn} inputMode="decimal" onChange={setRequiredReturn} />
        <Field id="rank-min-margin" label="Margem mínima (%)" value={minMargin} inputMode="decimal" onChange={setMinMargin} />
        <label className="field field-checkbox">
          <span className="field-label">Só com cotação</span>
          <input type="checkbox" checked={onlyWithPrice} onChange={(e) => setOnlyWithPrice(e.target.checked)} />
        </label>
      </div>

      <p className="chart-caption">
        DPS 12m = dividendos/ação pagos nos últimos 12 meses. Média 5a = média anual (anos com pagamento) nos últimos 5 anos. LPA/VPA via brapi. Margem = (preço-teto − preço) / preço-teto.
        {universe !== 'portfolio' ? ' Fonte universo: brapi (B3). Pode haver limite/rate da fonte.' : ''}
        {loadingUniverse ? ' Carregando universo…' : ''}{searching ? ' Buscando…' : ''}
      </p>

      {rows.length === 0 ? (
        <EmptyState title="Sem ativos para rankear" text={universe === 'search' ? 'Digite ao menos 2 letras para buscar ativos BR.' : 'Ajuste filtros ou aguarde carga.'} />
      ) : (
        <DataTable rows={rows} columns={columns} rowKey={(r) => r.symbol} sort={sort} onSort={toggle} />
      )}
    </Panel>
  )
}

function AssetLogo({ name }: { name: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className="asset-logo" aria-hidden="true">
      {failed ? <span className="asset-logo-fallback">{formatAssetName(name).charAt(0)}</span> : <img src={assetLogoUrl(name)} alt="" loading="lazy" onError={() => setFailed(true)} />}
    </span>
  )
}
