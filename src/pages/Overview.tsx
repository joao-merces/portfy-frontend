import { useMemo, useState } from 'react'
import { AllocationDonut } from '../components/charts/AllocationDonut'
import { EvolutionBarChart } from '../components/charts/EvolutionBarChart'
import { EvolutionChart } from '../components/charts/EvolutionChart'
import { ALL_CLASSES, DonutFilter, EmptyState, Icon, Panel, PeriodFilter, Stat } from '../components/ui'
import { donutByAsset } from '../lib/donut'
import { readChartType, saveChartType } from '../lib/chartPreference'
import type { ChartType } from '../lib/chartPreference'
import { formatAssetName, formatDate, formatMoney, formatSignedPercent } from '../lib/format'
import { capitalGain, dividendTotal, portfolioEvolution } from '../lib/market'
import {
  periodStart,
  filterTransactionsByEvolutionPeriod,
  groupPositions,
  portfolioBalance,
  totalApplied,
} from '../lib/portfolio'
import type { PeriodKey } from '../lib/portfolio'
import type {
  ExchangeRates,
  MarketDividend,
  MarketQuote,
  MonthlyHistory,
  Position,
  Transaction,
} from '../types'

export function OverviewSkeleton() {
  return (
    <div className="overview-skeleton" aria-hidden="true">
      <div className="skeleton-panel skeleton-summary">
        <span className="skeleton-line skeleton-line--label" />
        <span className="skeleton-line skeleton-line--value" />
        <span className="skeleton-line skeleton-line--text" />
      </div>
      <div className="overview-grid">
        <div className="skeleton-panel skeleton-chart">
          <span className="skeleton-line skeleton-line--label" />
          <span className="skeleton-chart-body" />
        </div>
        <div className="skeleton-panel skeleton-donut">
          <span className="skeleton-line skeleton-line--label" />
          <span className="skeleton-donut-body" />
        </div>
      </div>
      <div className="stats stats--market">
        {Array.from({ length: 5 }).map((_, index) => (
          <div className="stat skeleton-panel skeleton-stat" key={index}>
            <span className="skeleton-line skeleton-line--label" />
            <span className="skeleton-line skeleton-line--value" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function Overview({
  positions,
  transactions,
  quotes,
  priceHistory,
  spotRate,
  dividends,
  rates,
  now,
}: {
  positions: Position[]
  transactions: Transaction[]
  quotes: Record<string, MarketQuote>
  priceHistory: Record<string, MonthlyHistory>
  spotRate: number | undefined
  dividends: MarketDividend[]
  rates: ExchangeRates
  now: Date
}) {
  const [period, setPeriod] = useState<PeriodKey>('12m')
  const [chartType, setChartType] = useState<ChartType>(readChartType)

  function chooseChartType(next: ChartType) {
    saveChartType(next)
    setChartType(next)
  }

  const filtered = useMemo(
    () => filterTransactionsByEvolutionPeriod(transactions, period, now),
    [transactions, period, now],
  )
  const applied = useMemo(() => totalApplied(filtered), [filtered])
  const balance = useMemo(() => portfolioBalance(positions), [positions])
  // A evolução usa todo o histórico, para o custo de cada mês incluir o que
  // foi comprado antes; o período só escolhe quais meses aparecem.
  const evolution = useMemo(
    () => portfolioEvolution(transactions, priceHistory, quotes, spotRate, now),
    [transactions, priceHistory, quotes, spotRate, now],
  )
  const marketPoints = useMemo(() => {
    const start = periodStart(period, now)
    return start === null ? evolution : evolution.filter((point) => point.date >= start)
  }, [evolution, period, now])
  const groups = useMemo(() => groupPositions(positions), [positions])
  const [donutClass, setDonutClass] = useState(ALL_CLASSES)
  // Se a classe escolhida sumir (outra carteira, tudo vendido), volta para todas.
  const activeDonutClass = groups.some((group) => group.type === donutClass) ? donutClass : ALL_CLASSES
  const donutGroups = useMemo(
    () =>
      activeDonutClass === ALL_CLASSES
        ? groups
        : donutByAsset(
            positions
              .filter((position) => position.quantity > 0)
              .map((position) => ({
                symbol: position.asset_name,
                assetType: position.asset_type,
                value: position.total_balance,
              })),
            activeDonutClass,
          ),
    [groups, positions, activeDonutClass],
  )
  const gain = useMemo(
    () => capitalGain(transactions, quotes, spotRate),
    [transactions, quotes, spotRate],
  )
  // Todos os proventos já recebidos, para a rentabilidade desde o início.
  const allDividends = useMemo(
    () => dividendTotal(dividends, transactions, rates, spotRate, { start: '', end: '' }, now),
    [dividends, transactions, rates, spotRate, now],
  )
  const profit = Math.round((gain.total + allDividends) * 100) / 100
  const profitPercent = gain.bought > 0 ? (profit / gain.bought) * 100 : null
  const dividendValue = useMemo(() => {
    // Últimos 12 meses corridos até hoje.
    const start = new Date(now)
    start.setMonth(start.getMonth() - 12)
    return dividendTotal(
      dividends,
      transactions,
      rates,
      spotRate,
      { start: start.toISOString().slice(0, 10), end: '' },
      now,
    )
  }, [dividends, transactions, rates, spotRate, now])
  const purchases = filtered.filter((item) => item.transaction_type === 'BUY').length
  const latest = [...filtered].sort(
    (a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime(),
  )[0]

  return (
    <>
      <Panel className="overview-summary-panel">
        <div aria-live="polite">
          <p className="summary-label">Total aplicado no período</p>
          <p className="metric-value num">{formatMoney(applied)}</p>
          <p className="metric-caption">
            {purchases} {purchases === 1 ? 'compra registrada' : 'compras registradas'} no período
            selecionado
          </p>
        </div>
      </Panel>

      <div className="overview-grid">
        <Panel
          title="Evolução das aplicações"
        >
          <div className="chart-legend" aria-hidden="true">
            <span>
              <i className="chart-legend-swatch chart-legend-swatch--invested" />Aplicado
            </span>
            <span>
              <i className="chart-legend-swatch chart-legend-swatch--market" />Valorização
            </span>
          </div>
          <div className="chart-toolbar">
            <PeriodFilter
              value={period}
              onChange={setPeriod}
              label="Período das aplicações"
              dataField="evolution-period"
            />
            <div className="segmented" role="group" aria-label="Formato do gráfico">
              <button
                type="button"
                className="segment"
                data-active={chartType === 'line' || undefined}
                aria-pressed={chartType === 'line'}
                onClick={() => chooseChartType('line')}
              >
                <Icon name="line" />
                Linha
              </button>
              <button
                type="button"
                className="segment"
                data-active={chartType === 'bar' || undefined}
                aria-pressed={chartType === 'bar'}
                onClick={() => chooseChartType('bar')}
              >
                <Icon name="bar" />
                Barras
              </button>
            </div>
          </div>

          {marketPoints.length > 0 ? (
            chartType === 'line' ? (
              <EvolutionChart points={marketPoints} />
            ) : (
              <EvolutionBarChart points={marketPoints} />
            )
          ) : (
            <EmptyState
              title="Ainda não há aplicações neste período"
              text="Registre uma compra ou escolha um período mais amplo."
            />
          )}
        </Panel>

        <Panel title="Distribuição">
          {groups.length > 0 ? (
            <>
              <DonutFilter
                value={activeDonutClass}
                classes={groups}
                onChange={setDonutClass}
                dataField="overview-donut-filter"
              />
              <AllocationDonut groups={donutGroups} />
            </>
          ) : (
            <EmptyState
              title="Nenhuma posição aberta"
              text="As posições aparecem aqui depois da primeira compra."
            />
          )}
        </Panel>
      </div>

      <dl className="stats stats--market">
        <Stat term="Saldo em carteira" icon="wallet">
          {formatMoney(balance)}
        </Stat>
        <Stat term="Posições abertas" icon="assets">
          {positions.length}
        </Stat>
        <Stat term="Última movimentação" icon="clock">
          {latest ? formatDate(latest.transaction_date) : 'Nenhuma no período'}
        </Stat>
        <Stat
          term="Ganho de capital"
          icon="growth"
          hint={
            <>
              Quanto os preços renderam, sem contar proventos.
              <br />
              <strong>Vendas:</strong> (preço de venda − preço médio) × cotas vendidas ={' '}
              <span className="num">{formatMoney(gain.realized)}</span>
              <br />
              <strong>Em carteira:</strong> cotação de hoje × quantidade − custo pelo preço médio ={' '}
              <span className="num">{formatMoney(gain.unrealized)}</span>
              <br />
              Percentual sobre o total já comprado (
              <span className="num">{formatMoney(gain.bought)}</span>). Preço médio pelo método da
              Receita. Renda fixa e ativos sem cotação ficam de fora.
            </>
          }
        >
          {gain.bought > 0 ? (
            <span className={gain.total >= 0 ? 'cell-buy' : 'cell-sell'}>
              {formatMoney(gain.total)}{' '}
              <small className="stat-detail num">{formatSignedPercent(gain.percent)}</small>
            </span>
          ) : (
            'Cotação pendente'
          )}
        </Stat>
        <Stat
          term="Rentabilidade"
          icon="growth"
          hint={
            <>
              Ganho de capital mais tudo o que a carteira já recebeu.
              <br />
              <span className="num">{formatMoney(gain.total)}</span> de ganho de capital +{' '}
              <span className="num">{formatMoney(allDividends)}</span> de recebíveis (dividendos,
              JCP e rendimentos, valores brutos).
              <br />
              Percentual sobre o total já comprado (
              <span className="num">{formatMoney(gain.bought)}</span>).
            </>
          }
        >
          {gain.bought > 0 ? (
            <span className={profit >= 0 ? 'cell-buy' : 'cell-sell'}>
              {formatMoney(profit)}{' '}
              <small className="stat-detail num">{formatSignedPercent(profitPercent)}</small>
            </span>
          ) : (
            'Cotação pendente'
          )}
        </Stat>
        <Stat term="Recebíveis (12m)" icon="dividends">
          {formatMoney(dividendValue)}
        </Stat>
      </dl>
      {gain.missing.length > 0 && (
        <p className="stats-warning" role="note" data-field="quote-missing">
          Sem cotação para {gain.missing.map(formatAssetName).join(', ')}: fica fora do ganho de
          capital e da rentabilidade. Confira se o ticker está certo.
        </p>
      )}
    </>
  )
}
