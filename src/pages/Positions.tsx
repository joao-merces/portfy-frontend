import { useMemo } from 'react'
import { AllocationDonut } from '../components/charts/AllocationDonut'
import type { DonutGroup } from '../components/charts/AllocationDonut'
import { EmptyState, Panel } from '../components/ui'
import { marketSymbolForAsset } from '../lib/assetCatalog'
import { exposure, fiiClass, stockIndustry, stockSector } from '../lib/classification'
import { formatAssetName, formatMoney } from '../lib/format'
import type { HoldingValue } from '../lib/performance'
import { ASSET_TYPE_ORDER, assetTypeLabel } from '../types'
import type { AssetProfile, Transaction } from '../types'

interface Chart {
  key: string
  title: string
  groups: DonutGroup[]
}

/** Soma o valor por grupo, do maior para o menor. Todos os grupos aparecem: a legenda rola depois do 5º. */
function donutBy(holdings: readonly HoldingValue[], label: (holding: HoldingValue) => string): DonutGroup[] {
  const totals = new Map<string, number>()
  for (const holding of holdings) {
    if (holding.value <= 0) continue
    const key = label(holding)
    totals.set(key, (totals.get(key) ?? 0) + holding.value)
  }
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, total]) => ({ type: key, label: key, total: Math.round(total * 100) / 100 }))
}

const INDEXER_LABELS: Readonly<Record<string, string>> = { CDI: 'Pós-fixado (CDI)', IPCA: 'Inflação (IPCA+)' }

export function Positions({
  holdings,
  profiles,
  profilesLoading,
  transactions,
}: {
  holdings: HoldingValue[]
  profiles: Record<string, AssetProfile>
  profilesLoading: boolean
  transactions: Transaction[]
}) {
  const types = useMemo(() => {
    const present = new Set(holdings.map((holding) => holding.assetType))
    return [
      ...ASSET_TYPE_ORDER.filter((type) => present.has(type)),
      ...[...present].filter((type) => !ASSET_TYPE_ORDER.includes(type)).sort(),
    ]
  }, [holdings])

  const indexerOf = useMemo(() => {
    const result = new Map<string, string>()
    for (const transaction of transactions) {
      if (transaction.indexer) result.set(marketSymbolForAsset(transaction.asset_name), transaction.indexer)
    }
    return result
  }, [transactions])

  const total = holdings.reduce((sum, holding) => sum + holding.value, 0)

  if (holdings.length === 0) {
    return (
      <EmptyState
        title="Nenhuma posição aberta"
        text="As posições aparecem aqui depois da primeira compra."
      />
    )
  }

  const byAsset = (holding: HoldingValue) => formatAssetName(holding.symbol)
  const overall: Chart[] = [
    { key: 'class', title: 'Por classe', groups: donutBy(holdings, (holding) => assetTypeLabel(holding.assetType)) },
    {
      key: 'exposure',
      title: 'Brasil e exterior',
      groups: donutBy(holdings, (holding) => exposure(holding.symbol, holding.assetType)),
    },
    { key: 'assets', title: 'Maiores posições', groups: donutBy(holdings, byAsset) },
  ]

  function chartsFor(type: string, items: HoldingValue[]): Chart[] {
    const charts: Chart[] = [{ key: 'asset', title: 'Por ativo', groups: donutBy(items, byAsset) }]
    const profile = (holding: HoldingValue) => profiles[holding.symbol]

    switch (type) {
      case 'BRAZILIAN_STOCK':
        charts.push(
          { key: 'sector', title: 'Por setor', groups: donutBy(items, (holding) => stockSector(profile(holding), false)) },
          { key: 'industry', title: 'Por subsetor', groups: donutBy(items, (holding) => stockIndustry(profile(holding))) },
        )
        break
      case 'BRAZILIAN_FII':
        charts.push(
          { key: 'segment', title: 'Por segmento', groups: donutBy(items, (holding) => fiiClass(holding.symbol, profile(holding)).segment) },
          { key: 'kind', title: 'Por tipo', groups: donutBy(items, (holding) => fiiClass(holding.symbol, profile(holding)).kind) },
        )
        break
      case 'BRAZILIAN_ETF':
        charts.push({
          key: 'exposure',
          title: 'Brasil e exterior',
          groups: donutBy(items, (holding) => exposure(holding.symbol, holding.assetType)),
        })
        break
      case 'AMERICAN_STOCK':
      case 'AMERICAN_FII':
        charts.push({
          key: 'sector',
          title: 'Por setor',
          groups: donutBy(items, (holding) => stockSector(profile(holding), true)),
        })
        break
      case 'FIXED_INCOME':
        charts.push({
          key: 'indexer',
          title: 'Por indexador',
          groups: donutBy(items, (holding) => INDEXER_LABELS[indexerOf.get(holding.symbol) ?? ''] ?? 'Outros'),
        })
        break
    }
    return charts
  }

  return (
    <>
      <Panel
        title="Carteira"
        note="Valor de mercado de hoje. Renda fixa corrigida pelo indexador; ativos sem cotação entram pelo custo."
      >
        <p className="summary-label">Patrimônio total</p>
        <p className="metric-value num positions-total">{formatMoney(total)}</p>
        <PositionGrid charts={overall} />
      </Panel>

      {types.map((type) => {
        const items = holdings.filter((holding) => holding.assetType === type)
        const subtotal = items.reduce((sum, holding) => sum + holding.value, 0)
        const share = total > 0 ? (subtotal / total) * 100 : 0
        return (
          <Panel
            key={type}
            title={assetTypeLabel(type)}
            note={`${formatMoney(subtotal)} · ${share.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% da carteira · ${items.length} ${items.length === 1 ? 'ativo' : 'ativos'}`}
            className="page-section"
          >
            <PositionGrid charts={chartsFor(type, items)} />
            {profilesLoading && (type === 'BRAZILIAN_STOCK' || type === 'AMERICAN_STOCK' || type === 'BRAZILIAN_FII') && (
              <p className="field-hint">Carregando setores…</p>
            )}
          </Panel>
        )
      })}
    </>
  )
}

/** Grade centralizada: 3 gráficos não sobram na esquerda de uma grade de 4. */
function PositionGrid({ charts }: { charts: Chart[] }) {
  return (
    <div className="positions-grid">
      {charts.map((chart) => (
        <PositionDonut key={chart.key} chart={chart} />
      ))}
    </div>
  )
}

function PositionDonut({ chart }: { chart: Chart }) {
  return (
    <figure className="positions-chart">
      <figcaption className="positions-chart-title">{chart.title}</figcaption>
      <AllocationDonut groups={chart.groups} valueLabel="Valor" />
    </figure>
  )
}
