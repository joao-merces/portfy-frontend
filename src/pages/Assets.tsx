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
import {
  fixedIncomeReturn,
  fixedIncomeStartDate,
  type FixedIncomeReturn,
  type IndexerSeries,
} from '../lib/fixedIncome'
import { positionValue, quoteForAsset } from '../lib/market'
import { useSort } from '../lib/sorting'
import { groupPositions, toBrlPositions, usdBrlRateFor } from '../lib/portfolio'
import { isFixedIncome, isUsdAsset } from '../types'
import type { ExchangeRates, MarketQuote, Position, Transaction } from '../types'

export function Assets({
  positions,
  transactions,
  rates,
  quotes,
  spotRate,
  indexerSeries,
  now,
}: {
  positions: Position[]
  transactions: Transaction[]
  rates: ExchangeRates
  quotes: Record<string, MarketQuote>
  spotRate: number | undefined
  indexerSeries: IndexerSeries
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

  const { sort, toggle } = useSort<string>({ key: 'total', direction: 'desc' })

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
        Totais em reais. Ativos americanos mostram dólar e conversão na data da compra. Renda fixa mostra acumulada e anualizada pelo índice oficial até hoje ou vencimento. Outros ativos usam cotação atual e não incluem dividendos.
      </p>
      {groups.map((group) => {
        const groupReady = group.positions.every((position) =>
          positionRateReady(position, transactions, rates),
        )

        return (
        <section className="asset-group" key={group.type}>
          <div className="group-head">
            <h2 className="group-title">
              <Icon name="assets" />
              {group.label}
            </h2>
            <p className="group-meta num">
              {group.positions.length} {group.positions.length === 1 ? 'ativo' : 'ativos'},{' '}
              {groupReady ? formatMoney(group.total) : 'Cotação pendente'}
            </p>
          </div>
          <DataTable
            rows={group.positions.map((position): AssetRow => {
              const key = positionKey(position.wallet_id, position.asset_name)
              const brlPosition = brlByKey.get(key) ?? position
              const fixed = isFixedIncome(position.asset_type)
              return {
                position,
                brlPosition,
                usd: isUsdAsset(position.asset_type),
                fixed,
                ready: positionRateReady(position, transactions, rates),
                current: fixed
                  ? null
                  : positionValue(brlPosition, quoteForAsset(position.asset_name, quotes), spotRate),
                fixedResult: fixed ? fixedReturnByKey.get(key) ?? null : null,
              }
            })}
            columns={ASSET_COLUMNS}
            rowKey={(row) => positionKey(row.position.wallet_id, row.position.asset_name)}
            sort={sort}
            onSort={toggle}
            footer={
              <tr>
                <td colSpan={5}>Total da classe</td>
                <td className="cell-num num">{groupReady ? formatMoney(group.total) : 'Cotação pendente'}</td>
              </tr>
            }
          />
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
  fixedResult: FixedIncomeReturn | null
}

/**
 * `value` na moeda do ativo; `brlValue`, o mesmo em reais. Ativos em dólar
 * mostram o dólar e a conversão logo abaixo.
 */
function money(row: AssetRow, value: number, brlValue: number) {
  return row.usd ? <PriceStack usd={value} brl={row.ready ? brlValue : null} /> : formatMoney(value)
}

const moneyClass = (row: AssetRow) => (row.usd ? 'cell-money' : undefined)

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
    id: 'wallet',
    header: 'Carteira',
    cell: (row) => row.position.wallet_name,
    sortValue: (row) => row.position.wallet_name,
    className: 'cell-muted',
  },
  {
    id: 'quantity',
    header: 'Quantidade',
    numeric: true,
    cell: (row) => formatQuantity(row.position.quantity),
    sortValue: (row) => row.position.quantity,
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
    id: 'total',
    header: 'Total',
    numeric: true,
    cell: (row) => money(row, row.position.total_balance, row.brlPosition.total_balance),
    sortValue: (row) => (row.ready ? row.brlPosition.total_balance : null),
    className: moneyClass,
  },
  {
    id: 'return',
    header: 'Rentab.',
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
      return row.current ? (
        <span className={row.current.gain >= 0 ? 'cell-buy' : 'cell-sell'}>
          {formatSignedPercent(row.current.percent)}
        </span>
      ) : (
        '—'
      )
    },
    sortValue: (row) => (row.fixed ? row.fixedResult?.accumulated : row.current?.percent),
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
