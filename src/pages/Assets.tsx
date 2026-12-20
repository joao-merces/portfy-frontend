import { useMemo, useState } from 'react'
import { DataTable, EmptyState, Icon, PriceStack } from '../components/ui'
import type { DataTableColumn } from '../components/ui'
import {
  assetLogoUrl,
  formatAssetName,
  formatMoney,
  formatQuantity,
  formatSignedPercent,
} from '../lib/format'

const integerQuantityFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
})

const twoDecimalQuantityFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function isStockOrFii(type: string): boolean {
  return (
    type === 'BRAZILIAN_STOCK' ||
    type === 'BRAZILIAN_FII' ||
    type === 'AMERICAN_STOCK' ||
    type === 'AMERICAN_FII'
  )
}

function formatAssetQuantity(row: AssetRow): string {
  if (row.fixed) return '—'
  if (isStockOrFii(row.position.asset_type)) return integerQuantityFormatter.format(row.position.quantity)
  return twoDecimalQuantityFormatter.format(row.position.quantity)
}
import {
  fixedIncomeReturn,
  fixedIncomeStartDate,
  type FixedIncomeReturn,
  type IndexerSeries,
} from '../lib/fixedIncome'
import { dividendBreakdown, positionValue, quoteForAsset, quoteUnitBrl } from '../lib/market'
import { marketSymbolForAsset } from '../lib/assetCatalog'
import { useSort } from '../lib/sorting'
import { groupPositions, toBrlPositions, usdBrlRateFor } from '../lib/portfolio'
import { isFixedIncome, isUsdAsset } from '../types'
import type { ExchangeRates, MarketDividend, MarketQuote, Position, Transaction } from '../types'

export function Assets({
  positions,
  transactions,
  rates,
  quotes,
  spotRate,
  indexerSeries,
  dividends,
  now,
}: {
  positions: Position[]
  transactions: Transaction[]
  rates: ExchangeRates
  quotes: Record<string, MarketQuote>
  spotRate: number | undefined
  indexerSeries: IndexerSeries
  dividends: MarketDividend[]
  now: Date
}) {
  const brlPositions = useMemo(
    () => toBrlPositions(positions, transactions, rates),
    [positions, transactions, rates],
  )
  const brlByKey = useMemo(
    () =>
      new Map(
        brlPositions.map((position) => [
          positionKey(position.wallet_id, position.asset_name),
          position,
        ]),
      ),
    [brlPositions],
  )
  const groups = useMemo(() => groupPositions(brlPositions), [brlPositions])
  const fixedStartByKey = useMemo(
    () =>
      new Map(
        brlPositions.map((position) => [
          positionKey(position.wallet_id, position.asset_name),
          fixedIncomeStartDate(position, transactions),
        ]),
      ),
    [brlPositions, transactions],
  )
  const fixedReturnByKey = useMemo(
    () =>
      new Map(
        brlPositions.map((position) => {
          const key = positionKey(position.wallet_id, position.asset_name)
          return [key, fixedIncomeReturn(position, fixedStartByKey.get(key) ?? null, indexerSeries, now)]
        }),
      ),
    [brlPositions, fixedStartByKey, indexerSeries, now],
  )

  // Proventos líquidos recebidos por ativo, desde a primeira compra.
  const dividendsBySymbol = useMemo(() => {
    const { assets } = dividendBreakdown(dividends, transactions, rates, spotRate, { start: '', end: '' }, now)
    const map = new Map<string, number>()
    for (const row of assets) {
      map.set(row.symbol, (map.get(row.symbol) ?? 0) + row.net)
    }
    return map
  }, [dividends, transactions, rates, spotRate, now])

  const { sort, toggle } = useSort<string>({ key: 'total', direction: 'desc' })
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())

  function toggleGroup(type: string) {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }

  if (groups.length === 0) {
    return (
      <EmptyState
        title="Nenhuma posição aberta"
        text="Quando você registrar uma compra, o ativo aparece aqui com quantidade e preço médio."
      />
    )
  }

  return (
    <>
      <p className="chart-caption">
        Totais em reais. Ativos americanos mostram dólar e conversão na data da compra. Renda fixa mostra acumulada e anualizada pelo índice oficial até hoje ou vencimento. Nos demais ativos, a rentabilidade soma a variação de preço aos proventos recebidos.
      </p>
      {groups.map((group) => {
        const groupReady = group.positions.every((position) =>
          positionRateReady(position, transactions, rates),
        )
        const expanded = !collapsed.has(group.type)
        const tableId = `asset-group-${group.type}`

        return (
        <section className="asset-group" key={group.type}>
          <div className="group-head">
            <h2 className="group-title">
              <Icon name="assets" />
              {group.label}
            </h2>
            <button
              type="button"
              className="group-toggle group-head-meta"
              aria-expanded={expanded}
              aria-controls={tableId}
              onClick={() => toggleGroup(group.type)}
            >
              <span className="group-meta num">
                {group.positions.length} {group.positions.length === 1 ? 'ativo' : 'ativos'},{' '}
                {groupReady ? formatMoney(group.total) : 'Cotação pendente'}
              </span>
              <Icon name={expanded ? 'chevron' : 'chevronRight'} />
            </button>
          </div>
          <div
            id={tableId}
            className={expanded ? 'asset-collapse is-open' : 'asset-collapse'}
            inert={!expanded}
          >
            <div className="asset-collapse-inner">
              <DataTable
              rows={group.positions.map((position): AssetRow => {
                const key = positionKey(position.wallet_id, position.asset_name)
                const brlPosition = brlByKey.get(key) ?? position
                const fixed = isFixedIncome(position.asset_type)
                const quote = fixed ? undefined : quoteForAsset(position.asset_name, quotes)
                return {
                  position,
                  brlPosition,
                  usd: isUsdAsset(position.asset_type),
                  fixed,
                  ready: positionRateReady(position, transactions, rates),
                  current: fixed ? null : positionValue(brlPosition, quote, spotRate),
                  priceBrl: quote ? quoteUnitBrl(quote, spotRate) : null,
                  priceUsd: quote && quote.currency === 'USD' ? quote.price : null,
                  fixedResult: fixed ? fixedReturnByKey.get(key) ?? null : null,
                  dividends: dividendsBySymbol.get(marketSymbolForAsset(position.asset_name)) ?? 0,
                }
              })}
              columns={ASSET_COLUMNS}
              rowKey={(row) => positionKey(row.position.wallet_id, row.position.asset_name)}
              sort={sort}
              onSort={toggle}
              footer={
                <tr>
                  <td colSpan={6}>Total da classe</td>
                  <td className="cell-num num">{groupReady ? formatMoney(group.total) : 'Cotação pendente'}</td>
                </tr>
              }
            />
            </div>
          </div>
        </section>
        )
      }      )}
    </>
  )
}

interface AssetRow {
  position: Position
  /** A mesma posição com preço médio e total em reais. */
  brlPosition: Position
  usd: boolean
  fixed: boolean
  /** Há cotação do dólar para todas as compras (ativos em dólar). */
  ready: boolean
  current: ReturnType<typeof positionValue>
  /** Preço atual por cota, em reais e, quando em dólar, também em dólar. */
  priceBrl: number | null
  priceUsd: number | null
  fixedResult: FixedIncomeReturn | null
  /** Proventos líquidos recebidos desde a compra. */
  dividends: number
}

/**
 * `value` na moeda do ativo; `brlValue`, o mesmo em reais. Ativos em dólar
 * mostram o dólar e a conversão logo abaixo.
 */
function money(row: AssetRow, value: number, brlValue: number) {
  return row.usd ? <PriceStack usd={value} brl={row.ready ? brlValue : null} /> : formatMoney(value)
}

const moneyClass = (row: AssetRow) => (row.usd ? 'cell-money' : undefined)

/** Rentabilidade: variação de preço mais proventos líquidos, sobre o custo. */
function totalReturn(row: AssetRow): number | null {
  if (!row.current || row.current.invested <= 0) return null
  return ((row.current.gain + row.dividends) / row.current.invested) * 100
}

// Ordenação em reais, para comparar ativos em dólar e em real.
const ASSET_COLUMNS: DataTableColumn<AssetRow>[] = [
  {
    id: 'name',
    header: 'Ativo',
    cell: (row) => (
      <span className="asset-name-cell">
        <AssetLogo name={row.position.asset_name} />
        <span>{formatAssetName(row.position.asset_name)}</span>
      </span>
    ),
    sortValue: (row) => formatAssetName(row.position.asset_name),
    className: 'cell-name',
  },
  {
    id: 'quantity',
    header: 'Quantidade',
    numeric: true,
    cell: (row) => formatAssetQuantity(row),
    sortValue: (row) => (row.fixed ? null : row.position.quantity),
  },
  {
    id: 'avgPrice',
    header: 'Preço médio',
    numeric: true,
    cell: (row) => money(row, row.position.avg_price, row.brlPosition.avg_price),
    sortValue: (row) => (row.ready ? row.brlPosition.avg_price : null),
    className: moneyClass,
  },
  {
    id: 'price',
    header: 'Preço atual',
    numeric: true,
    cell: (row) => {
      if (row.priceUsd !== null) return <PriceStack usd={row.priceUsd} brl={row.priceBrl} />
      return row.priceBrl === null ? '—' : formatMoney(row.priceBrl)
    },
    sortValue: (row) => row.priceBrl,
    className: moneyClass,
  },
  {
    id: 'variation',
    header: 'Variação',
    numeric: true,
    cell: (row) => {
      if (row.fixed || !row.current) return '—'
      return (
        <span className={row.current.gain >= 0 ? 'cell-buy' : 'cell-sell'}>
          {formatSignedPercent(row.current.percent)}
        </span>
      )
    },
    sortValue: (row) => (row.fixed ? null : row.current?.percent),
  },
  {
    id: 'return',
    header: 'Rentabilidade',
    numeric: true,
    cell: (row) => {
      if (row.fixed) {
        if (!row.fixedResult) return 'Índice pendente'
        return (
          <span className="price-stack">
            <span className={row.fixedResult.accumulated >= 0 ? 'cell-buy' : 'cell-sell'}>
              {formatSignedPercent(row.fixedResult.accumulated)}
            </span>
            <span className="price-sub">{formatSignedPercent(row.fixedResult.annualized)} a.a.</span>
          </span>
        )
      }
      const percent = totalReturn(row)
      if (percent === null) return '—'
      return (
        <span className={percent >= 0 ? 'cell-buy' : 'cell-sell'}>
          {formatSignedPercent(percent)}
        </span>
      )
    },
    sortValue: (row) => (row.fixed ? row.fixedResult?.accumulated : totalReturn(row)),
  },
  {
    id: 'total',
    header: 'Saldo total',
    numeric: true,
    cell: (row) => money(row, row.position.total_balance, row.brlPosition.total_balance),
    sortValue: (row) => (row.ready ? row.brlPosition.total_balance : null),
    className: moneyClass,
  },
]

function positionKey(walletId: string, assetName: string): string {
  return `${walletId}|${assetName}`
}

function positionRateReady(
  position: Position,
  transactions: Transaction[],
  rates: ExchangeRates,
): boolean {
  if (!isUsdAsset(position.asset_type)) {
    return true
  }

  const buys = transactions.filter(
    (transaction) =>
      transaction.wallet_id === position.wallet_id &&
      transaction.asset_name === position.asset_name &&
      transaction.transaction_type === 'BUY',
  )

  return buys.length > 0 && buys.every((transaction) => usdBrlRateFor(transaction, rates) !== undefined)
}

function AssetLogo({ name }: { name: string }) {
  const [failed, setFailed] = useState(false)

  return (
    <span className="asset-logo" aria-hidden="true">
      {failed ? (
        <span className="asset-logo-fallback">{formatAssetName(name).charAt(0)}</span>
      ) : (
        <img src={assetLogoUrl(name)} alt="" loading="lazy" onError={() => setFailed(true)} />
      )}
    </span>
  )
}
