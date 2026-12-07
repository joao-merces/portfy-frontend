import { formatMoney, formatUsdMoney } from '../../lib/format'

/**
 * Valor de ativo em dólar com a conversão para reais logo abaixo. Sem a
 * cotação do dólar da data, avisa que a conversão está pendente.
 */
export function PriceStack({ usd, brl }: { usd: number; brl: number | null | undefined }) {
  return (
    <span className="price-stack">
      <span className="price-main">{formatUsdMoney(usd)}</span>
      <span className="price-sub">{brl === null || brl === undefined ? 'Cotação pendente' : formatMoney(brl)}</span>
    </span>
  )
}
