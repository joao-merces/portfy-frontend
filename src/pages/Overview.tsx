import { useMemo, useState } from 'react'
import { AllocationDonut } from '../components/charts/AllocationDonut'
import { EvolutionBarChart } from '../components/charts/EvolutionBarChart'
import { EvolutionChart } from '../components/charts/EvolutionChart'
import type { ReactNode } from 'react'
import {
  ALL_CLASSES,
  CHART_TYPE_OPTIONS,
  DonutFilter,
  EmptyState,
  InfoTip,
  Panel,
  PeriodFilter,
  SegmentedControl,
  Stat,
} from '../components/ui'
import { donutByAsset } from '../lib/donut'
import { readChartType, saveChartType } from '../lib/chartPreference'
import type { ChartType } from '../lib/chartPreference'
import {
  formatAssetName,
  formatDate,
  formatMoney,
  formatMonthYear,
  formatSignedMoney,
  formatSignedPercent,
} from '../lib/format'
import type { IndexerSeries } from '../lib/fixedIncome'
import { dividendTotal } from '../lib/market'
import type { MarketEvolutionPoint } from '../lib/market'
import { monthKey, returnSince } from '../lib/performance'
import {
  periodStart,
  returnPeriodStart,
  filterTransactionsByEvolutionPeriod,
  groupPositions,
  contributionSummary,
} from '../lib/portfolio'
import type { PeriodKey } from '../lib/portfolio'
import { tabHref } from '../lib/router'
import { usePortfolioPerformance } from '../lib/usePortfolioPerformance'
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
      <div className="overview-metrics">
        <div className="skeleton-panel skeleton-summary overview-metric--hero">
          <span className="skeleton-line skeleton-line--label" />
          <span className="skeleton-line skeleton-line--value" />
          <span className="skeleton-line skeleton-line--text" />
        </div>
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            className={`skeleton-panel skeleton-stat${index >= 2 ? ' overview-metric--wide' : ''}`}
            key={index}
          >
            <span className="skeleton-line skeleton-line--label" />
            <span className="skeleton-line skeleton-line--value" />
          </div>
        ))}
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
        {Array.from({ length: 4 }).map((_, index) => (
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
  indexerSeries,
  dividends,
  rates,
  now,
}: {
  positions: Position[]
  transactions: Transaction[]
  quotes: Record<string, MarketQuote>
  priceHistory: Record<string, MonthlyHistory>
  spotRate: number | undefined
  indexerSeries: IndexerSeries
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
  // Aportes líquidos: compras menos vendas no mesmo período do gráfico. Não é
  // o valor investido, que é o custo das posições que continuam abertas.
  const contributions = useMemo(() => contributionSummary(filtered), [filtered])
  const performance = usePortfolioPerformance({
    transactions,
    priceHistory,
    quotes,
    spotRate,
    indexerSeries,
    dividends,
    rates,
    now,
  })
  const { variation: change, returns, valuation, dividendsReceived } = performance
  // Lucro total, como o do Investidor10: ganho de capital (valorização das
  // posições abertas + lucro das vendas) mais os proventos recebidos.
  const capitalGain = Math.round((change.amount + valuation.realized) * 100) / 100
  const totalProfit = Math.round((capitalGain + dividendsReceived) * 100) / 100
  const totalProfitPercent = change.invested > 0 ? (totalProfit / change.invested) * 100 : null
  // A evolução usa todo o histórico, para o custo de cada mês incluir o que
  // foi comprado antes; o período só escolhe quais meses aparecem.
  const marketPoints = useMemo<MarketEvolutionPoint[]>(() => {
    const start = periodStart(period, now)
    return valuation.points
      .filter((point) => start === null || point.date >= start)
      .map((point) => ({
        date: point.date,
        invested: point.invested,
        value: point.value,
        gain: Math.round((point.value - point.invested) * 100) / 100,
        priced: true,
      }))
  }, [valuation, period, now])
  const lastYearStart = returnPeriodStart('12m', now)
  const return12m = returnSince(returns, lastYearStart ? monthKey(lastYearStart) : null)
  const returnTotal = returnSince(returns, null)
  const firstMonth = returns[0]?.date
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
  const latest = [...filtered].sort(
    (a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime(),
  )[0]

  return (
    <>
      <section className="overview-summary" aria-live="polite">
        <a className="performance-link" href={tabHref('performance')}>
          Comparar com CDI, Ibovespa e outros índices →
        </a>
        <div className="overview-metrics">
          <Panel className="overview-metric overview-metric--hero overview-summary-panel">
            <div className="performance-headline">
              <p className="summary-label">Patrimônio atual</p>
              <p className="metric-value num">{formatMoney(change.value)}</p>
              <p className="metric-caption">
                Valor de mercado das posições abertas
                {valuation.missing.length > 0 ? ' (ativos sem cotação entram pelo custo)' : ''}.
              </p>
            </div>
          </Panel>

          <Panel className="overview-metric">
            <PerformanceFigure
              term="Valor investido"
              hint="Quanto custaram as posições que você tem hoje, pelo preço médio (método da Receita). Uma venda tira custo na proporção das cotas vendidas."
            >
              <span className="num">{formatMoney(change.invested)}</span>
            </PerformanceFigure>
          </Panel>

          <Panel className="overview-metric">
            <PerformanceFigure
              term="Variação"
              tone={change.amount}
              hint={
                <>
                  Quanto você ganhou de fato com as posições abertas: saldo atual (
                  <span className="num">{formatMoney(change.value)}</span>) menos o valor investido (
                  <span className="num">{formatMoney(change.invested)}</span>).
                  <br />
                  Não considera dividendos nem o lucro de vendas já feitas.
                </>
              }
            >
              <span className="num">{formatSignedMoney(change.amount)}</span>
              <small className="performance-percent num">{formatSignedPercent(change.percent)}</small>
            </PerformanceFigure>
          </Panel>

          <Panel className="overview-metric overview-metric--wide">
            <PerformanceFigure
              term="Rentabilidade"
              tone={return12m}
              hint={
                <>
                  Rentabilidade ponderada pelo tempo: mede quanto a carteira rendeu sem a distorção
                  de aportes e retiradas, como as cotas de um fundo.
                  <br />
                  A de cada mês é o ganho (valorização + proventos líquidos recebidos) sobre o valor
                  aplicado, contando cada aporte pelos dias em que ficou investido. Os meses são
                  encadeados.
                  <br />
                  Considera dividendos, JCP e rendimentos. Usa o fechamento de cada mês e a cotação
                  de agora.
                </>
              }
            >
              <span className="performance-returns">
                <span>
                  <small>12 meses</small>
                  <span className="num">{formatSignedPercent(return12m)}</span>
                </span>
                <span>
                  <small>Total{firstMonth ? ` (desde ${formatMonthYear(firstMonth)})` : ''}</small>
                  <span className="num">{formatSignedPercent(returnTotal)}</span>
                </span>
              </span>
            </PerformanceFigure>
          </Panel>

          <Panel className="overview-metric overview-metric--wide">
            <PerformanceFigure
              term="Lucro total"
              tone={totalProfit}
              hint={
                <>
                  Seu resultado acumulado na carteira: ganho de capital somado aos proventos recebidos.
                  <br />
                  Ganho de capital = variação das posições abertas (
                  <span className="num">{formatSignedMoney(change.amount)}</span>) + lucro das vendas já
                  feitas (<span className="num">{formatSignedMoney(valuation.realized)}</span>).
                  <br />
                  Proventos: dividendos, JCP e rendimentos líquidos do IR retido, desde a primeira
                  operação.
                  <br />O percentual é o lucro total sobre o valor investido.
                </>
              }
            >
              <span className="num">{formatSignedMoney(totalProfit)}</span>
              <small className="performance-percent num">{formatSignedPercent(totalProfitPercent)}</small>
              <span className="performance-breakdown">
                <span>
                  <small>Ganho de capital</small>
                  <span className="num">{formatSignedMoney(capitalGain)}</span>
                </span>
                <span>
                  <small>Proventos recebidos</small>
                  <span className="num">{formatMoney(dividendsReceived)}</span>
                </span>
              </span>
            </PerformanceFigure>
          </Panel>
        </div>
      </section>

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
            <SegmentedControl
              value={chartType}
              options={CHART_TYPE_OPTIONS}
              onChange={chooseChartType}
              label="Formato do gráfico"
            />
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
        <Stat
          term="Aportes líquidos"
          icon="wallet"
          hint={
            <>
              Compras menos vendas no período: <span className="num">{formatMoney(contributions.bought)}</span>{' '}
              em compras − <span className="num">{formatMoney(contributions.sold)}</span> em vendas.
              <br />
              É diferente do valor investido, que é o custo das posições abertas hoje. Uma venda
              devolve dinheiro, mas não apaga o lucro ou o prejuízo já realizados.
            </>
          }
        >
          {formatMoney(contributions.net)}
          <small className="stat-detail num">
            {contributions.purchases} {contributions.purchases === 1 ? 'compra' : 'compras'}
            {contributions.sales > 0
              ? ` · ${contributions.sales} ${contributions.sales === 1 ? 'venda' : 'vendas'}`
              : ''}
          </small>
        </Stat>
        <Stat term="Posições abertas" icon="assets">
          {positions.filter((position) => position.quantity > 0).length}
        </Stat>
        <Stat term="Última movimentação" icon="clock">
          {latest ? formatDate(latest.transaction_date) : 'Nenhuma no período'}
        </Stat>
        <Stat term="Recebíveis (12m)" icon="dividends">
          {formatMoney(dividendValue)}
        </Stat>
      </dl>
      {valuation.missing.length > 0 && (
        <p className="stats-warning" role="note" data-field="quote-missing">
          Sem cotação para {valuation.missing.map(formatAssetName).join(', ')}: entra pelo custo,
          sem ganho nem perda, na variação e na rentabilidade. Confira se o ticker está certo.
        </p>
      )}
    </>
  )
}

function PerformanceFigure({
  term,
  hint,
  tone,
  children,
}: {
  term: string
  hint: ReactNode
  /** Valor que decide a cor: positivo em verde, negativo em vermelho. */
  tone?: number | null
  children: ReactNode
}) {
  const toneClass =
    tone === undefined || tone === null || tone === 0
      ? ''
      : tone > 0
        ? ' performance-figure--gain'
        : ' performance-figure--loss'
  return (
    <div className={`performance-figure${toneClass}`}>
      <div className="performance-term">
        {term}
        <InfoTip label={`Como ${term.toLocaleLowerCase('pt-BR')} é calculado`}>{hint}</InfoTip>
      </div>
      <div className="performance-value">{children}</div>
    </div>
  )
}
