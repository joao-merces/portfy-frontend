import { useMemo, useState } from 'react'
import { EmptyState, Icon, SortHeader } from '../components/ui'
import {
  assetLogoUrl,
  formatAssetName,
  formatMoney,
  formatQuantity,
  formatSignedPercent,
  formatUsdMoney,
} from '../lib/format'
import {
  fixedIncomeReturn,
  fixedIncomeStartDate,
  type IndexerSeries,
} from '../lib/fixedIncome'
import { positionValue, quoteForAsset } from '../lib/market'
import { sortRows, useSort } from '../lib/sorting'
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

  const { sort, toggle } = useSort<AssetSortKey>({ key: 'total', direction: 'desc' })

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
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <SortHeader label="Ativo" sortKey="name" sort={sort} onSort={toggle} />
                  <SortHeader label="Carteira" sortKey="wallet" sort={sort} onSort={toggle} />
                  <SortHeader label="Quantidade" sortKey="quantity" sort={sort} onSort={toggle} numeric />
                  <SortHeader label="Preço médio" sortKey="avgPrice" sort={sort} onSort={toggle} numeric />
                  <SortHeader label="Total" sortKey="total" sort={sort} onSort={toggle} numeric />
                  <SortHeader label="Rentab." sortKey="return" sort={sort} onSort={toggle} numeric />
                </tr>
              </thead>
              <tbody>
                {sortRows(
                  group.positions.map((position) => {
                    const brlPosition =
                      brlByKey.get(positionKey(position.wallet_id, position.asset_name)) ?? position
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
                      fixedResult: fixed
                        ? fixedReturnByKey.get(positionKey(position.wallet_id, position.asset_name)) ?? null
                        : null,
                    }
                  }),
                  sort,
                  (row, key) => {
                    // Valores em reais, para comparar ativos em dólar e em real.
                    switch (key) {
                      case 'name':
                        return formatAssetName(row.position.asset_name)
                      case 'wallet':
                        return row.position.wallet_name
                      case 'quantity':
                        return row.position.quantity
                      case 'avgPrice':
                        return row.ready ? row.brlPosition.avg_price : null
                      case 'total':
                        return row.ready ? row.brlPosition.total_balance : null
                      case 'return':
                        return row.fixed ? row.fixedResult?.accumulated : row.current?.percent
                    }
                  },
                ).map(({ position, brlPosition, usd, fixed, ready, current, fixedResult }) => {
                  return (
                    <tr key={`${position.wallet_id}-${position.asset_name}`}>
                      <td className="cell-name">
                        <span className="asset-name-cell">
                          <AssetLogo name={position.asset_name} />
                          <span>{formatAssetName(position.asset_name)}</span>
                        </span>
                      </td>
                      <td className="cell-muted">{position.wallet_name}</td>
                      <td className="cell-num num">{formatQuantity(position.quantity)}</td>
                      <td className={`cell-num num${usd ? ' cell-money' : ''}`}>
                        {usd ? (
                          <span className="price-stack">
                            <span className="price-main">{formatUsdMoney(position.avg_price)}</span>
                            <span className="price-sub">
                              {ready ? formatMoney(brlPosition.avg_price) : 'Cotação pendente'}
                            </span>
                          </span>
                        ) : (
                          formatMoney(position.avg_price)
                        )}
                      </td>
                      <td className={`cell-num num${usd ? ' cell-money' : ''}`}>
                        {usd ? (
                          <span className="price-stack">
                            <span className="price-main">
                              {formatUsdMoney(position.total_balance)}
                            </span>
                            <span className="price-sub">
                              {ready ? formatMoney(brlPosition.total_balance) : 'Cotação pendente'}
                            </span>
                          </span>
                        ) : (
                          formatMoney(position.total_balance)
                        )}
                      </td>
                      <td className="cell-num num">
                        {fixed ? (
                          fixedResult ? (
                            <span className="price-stack">
                              <span
                                className={
                                  fixedResult.accumulated >= 0 ? 'cell-buy' : 'cell-sell'
                                }
                              >
                                {formatSignedPercent(fixedResult.accumulated)}
                              </span>
                              <span className="price-sub">
                                {formatSignedPercent(fixedResult.annualized)} a.a.
                              </span>
                            </span>
                          ) : (
                            'Índice pendente'
                          )
                        ) : current ? (
                          <span className={current.gain >= 0 ? 'cell-buy' : 'cell-sell'}>
                            {formatSignedPercent(current.percent)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>Total da classe</td>
                  <td className="cell-num num">
                    {groupReady ? formatMoney(group.total) : 'Cotação pendente'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
        )
      }      )}
    </>
  )
}

type AssetSortKey = 'name' | 'wallet' | 'quantity' | 'avgPrice' | 'total' | 'return'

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
