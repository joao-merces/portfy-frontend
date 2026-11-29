import { useMemo } from 'react'
import { EmptyState, Icon } from '../components/ui'
import {
  dateKey,
  formatAssetName,
  formatDate,
  formatMoney,
  formatQuantity,
  formatUsdMoney,
} from '../lib/format'
import { groupMovements } from '../lib/portfolio'
import { isUsdAsset } from '../types'
import type { ExchangeRates, Transaction } from '../types'

export function Movements({
  transactions,
  rates,
}: {
  transactions: Transaction[]
  rates: ExchangeRates
}) {
  const groups = useMemo(() => groupMovements(transactions), [transactions])

  if (groups.length === 0) {
    return (
      <EmptyState
        title="Nenhuma movimentação"
        text="Compras e vendas aparecem aqui com data, preço e valor total."
      />
    )
  }

  return (
    <>
      <p className="chart-caption">
        Da movimentação mais recente para a mais antiga. Ativos americanos mostram dólar e conversão na data da compra.
      </p>
      {groups.map((group) => (
        <section className="movement-group" key={group.key}>
          <div className="group-head">
            <h2 className="group-title">
              <Icon name="movements" />
              {group.label}
            </h2>
            <p className="group-meta">
              {group.transactions.length} {group.transactions.length === 1 ? 'operação' : 'operações'}
            </p>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Ativo</th>
                  <th scope="col">Operação</th>
                  <th scope="col" className="cell-num">Quantidade</th>
                  <th scope="col" className="cell-num">Preço</th>
                  <th scope="col" className="cell-num">Total</th>
                </tr>
              </thead>
              <tbody>
                {group.transactions.map((transaction) => (
                  <MovementRow key={transaction.id} transaction={transaction} rates={rates} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </>
  )
}

function MovementRow({
  transaction,
  rates,
}: {
  transaction: Transaction
  rates: ExchangeRates
}) {
  const isBuy = transaction.transaction_type === 'BUY'
  const usd = isUsdAsset(transaction.asset_type)
  const rate = usd ? rates[dateKey(transaction.transaction_date)] : undefined

  return (
    <tr>
      <td className="num">{formatDate(transaction.transaction_date)}</td>
      <td className="cell-name">{formatAssetName(transaction.asset_name)}</td>
      <td className={isBuy ? 'cell-buy' : 'cell-sell'}>
        <span className="operation-label">
          <Icon name={isBuy ? 'buy' : 'sell'} />
          {isBuy ? 'Compra' : 'Venda'}
        </span>
      </td>
      <td className="cell-num num">{formatQuantity(transaction.quantity)}</td>
      <td className={`cell-num num${usd ? ' cell-money' : ''}`}>
        {usd ? (
          <span className="price-stack">
            <span className="price-main">{formatUsdMoney(transaction.price)}</span>
            <span className="price-sub">
              {rate === undefined ? 'Cotação pendente' : formatMoney(transaction.price * rate)}
            </span>
          </span>
        ) : (
          formatMoney(transaction.price)
        )}
      </td>
      <td className={`cell-num num${usd ? ' cell-money' : ''} ${isBuy ? 'cell-buy' : 'cell-sell'}`}>
        {usd ? (
          <span className="price-stack">
            <span className="price-main">
              {formatUsdMoney(transaction.quantity * transaction.price)}
            </span>
            <span className="price-sub">
              {rate === undefined
                ? 'Cotação pendente'
                : formatMoney(transaction.quantity * transaction.price * rate)}
            </span>
          </span>
        ) : (
          formatMoney(transaction.quantity * transaction.price)
        )}
      </td>
    </tr>
  )
}
