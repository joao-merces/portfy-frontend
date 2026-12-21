import { useEffect, useMemo, useState } from 'react'
import { TransactionPopover } from '../components/TransactionPopover'
import { WalletOnboarding } from '../components/WalletOnboarding'
import { WalletPicker } from '../components/WalletPicker'
import { AppRail } from '../components/AppRail'
import { EmptyState, Toast, useToast } from '../components/ui'
import { ApiError, api, clearToken, usdBrlRate } from '../lib/api'
import { marketSymbolForAsset } from '../lib/assetCatalog'
import { describeError } from '../lib/errors'
import { showFormError } from '../lib/formFeedback'
import { indexerRanges } from '../lib/fixedIncome'
import type { IndexerSeries } from '../lib/fixedIncome'
import { ratesReadyFor, toBrlPositions, toBrlTransactions } from '../lib/portfolio'
import { navigate } from '../lib/router'
import type { Tab } from '../lib/router'
import { BENCHMARK_HISTORY_SYMBOLS } from '../lib/benchmarks'
import { portfolioValuation } from '../lib/performance'
import { INDEXERS, isFixedIncome } from '../types'
import type {
  AssetProfile,
  ExchangeRates,
  Indexer,
  IndexerPoint,
  MarketDividend,
  MarketQuote,
  MonthlyHistory,
  Position,
  Transaction,
  Wallet,
} from '../types'
import { Assets } from './Assets'
import { Ranking } from './Ranking'
import { DataTransfer } from './DataTransfer'
import { Dividends } from './Dividends'
import { Movements } from './Movements'
import { Overview, OverviewSkeleton } from './Overview'
import { Performance } from './Performance'
import { Positions } from './Positions'

const PAGE_COPY: Record<Tab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Visão geral',
    subtitle: 'Aplicações, saldo e distribuição da carteira selecionada.',
  },
  positions: {
    title: 'Posições',
    subtitle: 'Como a carteira está dividida: por classe, ativo, setor, segmento e exposição ao exterior.',
  },
  performance: {
    title: 'Rentabilidade',
    subtitle: 'A carteira comparada ao CDI, à inflação e aos principais índices, ao longo do tempo.',
  },
  dividends: {
    title: 'Recebíveis',
    subtitle: 'Dividendos, JCP e rendimentos pagos pelos ativos da carteira selecionada.',
  },
  assets: {
    title: 'Ativos',
    subtitle: 'Posições abertas separadas por classe de ativo.',
  },
  ranking: {
    title: 'Ranking',
    subtitle: 'Preço-teto e margem de segurança por método, com filtros editáveis.',
  },
  movements: {
    title: 'Movimentações',
    subtitle: 'Compras e vendas registradas, da mais recente para a mais antiga.',
  },
  transfer: {
    title: 'Importar e exportar',
    subtitle: 'Importe movimentações com prévia ou exporte a carteira selecionada.',
  },
}

export function Dashboard({ tab }: { tab: Tab }) {
  const [wallets, setWallets] = useState<Wallet[]>([])
  const [walletId, setWalletId] = useState('')
  const [positions, setPositions] = useState<Position[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [rates, setRates] = useState<ExchangeRates>({})
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({})
  const [quotesLoading, setQuotesLoading] = useState(true)
  const [dividends, setDividends] = useState<MarketDividend[]>([])
  const [dividendsUnavailable, setDividendsUnavailable] = useState<string[]>([])
  const [priceHistory, setPriceHistory] = useState<Record<string, MonthlyHistory>>({})
  const [indexerSeries, setIndexerSeries] = useState<IndexerSeries>({})
  const [profiles, setProfiles] = useState<Record<string, AssetProfile>>({})
  const [profilesLoading, setProfilesLoading] = useState(false)
  const [fundamentals, setFundamentals] = useState<Record<string, import('../types').AssetFundamentals>>({})
  const [benchmarkHistory, setBenchmarkHistory] = useState<Record<string, MonthlyHistory>>({})
  const [benchmarkIndexers, setBenchmarkIndexers] = useState<IndexerSeries>({})
  const [benchmarksLoading, setBenchmarksLoading] = useState(false)
  const [spotRate, setSpotRate] = useState<number | undefined>(undefined)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const now = useMemo(() => new Date(), [])
  const todayKey = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10)
  const fixedRanges = useMemo(
    () => indexerRanges(positions, transactions, now),
    [positions, transactions, now],
  )
  const visibleIndexerSeries = useMemo(
    () => (fixedRanges.size > 0 ? indexerSeries : {}),
    [fixedRanges, indexerSeries],
  )
  const { toast, showToast, dismissToast } = useToast()

  useEffect(() => {
    let active = true
    const controller = new AbortController()

    api
      .listWallets(controller.signal)
      .then((nextWallets) => {
        const preferredId = walletId || nextWallets.find((wallet) => wallet.is_default)?.id || ''
        const nextWalletId = nextWallets.some((wallet) => wallet.id === preferredId)
          ? preferredId
          : nextWallets.find((wallet) => wallet.is_default)?.id || nextWallets[0]?.id || ''
        return Promise.all([
          api.listPositions(nextWalletId || undefined, controller.signal),
          api.listTransactions(nextWalletId || undefined, controller.signal),
        ]).then(([nextPositions, nextTransactions]) => ({
          nextWallets,
          nextWalletId,
          nextPositions,
          nextTransactions,
        }))
      })
      .then(({ nextWallets, nextWalletId, nextPositions, nextTransactions }) => {
        if (!active) return
        setError('')
        setWallets(nextWallets)
        setWalletId(nextWalletId)
        setPositions(nextPositions)
        setTransactions(nextTransactions)
        setQuotesLoading(true)
        setStatus('ready')
      })
      .catch((cause: unknown) => {
        if (!active) return
        if (cause instanceof ApiError && cause.status === 401) {
          clearToken()
          navigate('/login')
          return
        }
        setError(cause instanceof ApiError ? cause.message : 'Não foi possível carregar a carteira.')
        setStatus('error')
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [walletId, reloadKey])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const dates = [...new Set(transactions.map((item) => item.transaction_date.slice(0, 10)))]

    if (dates.length > 0) {
      Promise.all(
        dates.map(async (date) => {
          try {
            const rate = await usdBrlRate(date, controller.signal)
            return [date, rate] as const
          } catch {
            return null
          }
        }),
      ).then((entries) => {
        if (!active) return
        const loaded = Object.fromEntries(
          entries.filter((entry): entry is readonly [string, number] => entry !== null),
        )
        if (Object.keys(loaded).length > 0) {
          setRates((current) => ({ ...current, ...loaded }))
        }
      })
    }

    return () => {
      active = false
      controller.abort()
    }
  }, [transactions])

  useEffect(() => {
    let active = true
    const controller = new AbortController()

    usdBrlRate(todayKey, controller.signal)
      .then((rate) => {
        if (active) setSpotRate(rate)
      })
      .catch(() => undefined)

    return () => {
      active = false
      controller.abort()
    }
  }, [todayKey])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const symbols = [
      ...new Set(
        positions
          .filter((position) => position.quantity > 0)
          .map((position) => marketSymbolForAsset(position.asset_name)),
      ),
    ]
    // Proventos valem para tudo que já esteve na carteira: um ativo vendido
    // continua com os pagamentos de quando era mantido.
    const dividendSymbols = [
      ...new Set(transactions.map((transaction) => marketSymbolForAsset(transaction.asset_name))),
    ]
    const startDate = transactions.reduce(
      (earliest, item) => (item.transaction_date.slice(0, 10) < earliest ? item.transaction_date.slice(0, 10) : earliest),
      todayKey,
    )

    if (symbols.length === 0 && dividendSymbols.length === 0) {
      Promise.resolve().then(() => {
        if (!active) return
        setQuotes({})
        setDividends([])
        setDividendsUnavailable([])
        setQuotesLoading(false)
      })
      return () => {
        active = false
        controller.abort()
      }
    }

    Promise.all([
      api.listMarketQuotes(symbols, controller.signal),
      api.listMarketDividends(dividendSymbols, startDate, todayKey, controller.signal),
    ])
      .then(([quoteData, dividendData]) => {
        if (!active) return
        setQuotes(quoteData.quotes)
        setDividends(dividendData.dividends)
        setDividendsUnavailable(dividendData.unavailable)
        setQuotesLoading(false)
      })
      .catch(() => {
        if (!active) return
        setQuotes({})
        setDividends([])
        setDividendsUnavailable([])
        setQuotesLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [positions, transactions, todayKey])

  // Fechamento mensal de tudo que já esteve na carteira, para a evolução
  // mostrar a valorização de cada mês. Renda fixa não tem cotação.
  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const symbols = [
      ...new Set(
        transactions
          .filter((transaction) => !isFixedIncome(transaction.asset_type))
          .map((transaction) => marketSymbolForAsset(transaction.asset_name)),
      ),
    ]
    const startDate = transactions.reduce(
      (earliest, item) => (item.transaction_date.slice(0, 10) < earliest ? item.transaction_date.slice(0, 10) : earliest),
      todayKey,
    )

    if (symbols.length === 0) {
      Promise.resolve().then(() => {
        if (active) setPriceHistory({})
      })
      return () => {
        active = false
        controller.abort()
      }
    }

    api
      .listMarketHistory([...symbols, 'USDBRL'], startDate, controller.signal)
      .then((data) => {
        if (active) setPriceHistory(data.history)
      })
      .catch(() => {
        if (active) setPriceHistory({})
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [transactions, todayKey])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    if (fixedRanges.size === 0) {
      return
    }

    Promise.all(
      [...fixedRanges].map(async ([indexer, range]) => {
        try {
          const data = await api.listIndexerSeries(indexer, range.start, range.end, controller.signal)
          return [indexer, data.points] as const
        } catch {
          return null
        }
      }),
    ).then((entries) => {
      if (!active) return
      setIndexerSeries(Object.fromEntries(entries.filter((entry) => entry !== null)))
    })

    return () => {
      active = false
      controller.abort()
    }
  }, [fixedRanges])

  // Setor e nome dos ativos, só quando a aba Posições abre.
  const profileSymbols = useMemo(
    () =>
      [
        ...new Set(
          positions
            .filter(
              (position) =>
                position.quantity > 0 &&
                !isFixedIncome(position.asset_type) &&
                position.asset_type !== 'CRYPTO',
            )
            .map((position) => marketSymbolForAsset(position.asset_name)),
        ),
      ].sort(),
    [positions],
  )
  useEffect(() => {
    if (tab !== 'positions' || profileSymbols.length === 0) return
    let active = true
    const controller = new AbortController()
    Promise.resolve().then(() => {
      if (active) setProfilesLoading(true)
    })
    api
      .listMarketProfiles(profileSymbols, controller.signal)
      .then((data) => {
        if (active) setProfiles(data.profiles)
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setProfilesLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [tab, profileSymbols])

  // Fundamentos (LPA/VPA) para Ranking.
  const fundamentalSymbols = useMemo(
    () =>
      [
        ...new Set(
          positions
            .filter((position) => position.quantity > 0 && !isFixedIncome(position.asset_type) && position.asset_type !== 'CRYPTO')
            .map((position) => marketSymbolForAsset(position.asset_name)),
        ),
      ].sort(),
    [positions],
  )
  useEffect(() => {
    if (tab !== 'ranking' || fundamentalSymbols.length === 0) return
    let active = true
    const controller = new AbortController()
    api
      .listMarketFundamentals(fundamentalSymbols, controller.signal)
      .then((data) => {
        if (active) setFundamentals(data.fundamentals)
      })
      .catch(() => undefined)
    return () => {
      active = false
      controller.abort()
    }
  }, [tab, fundamentalSymbols])

  // Índices de comparação, só quando a aba Rentabilidade abre. O histórico
  // começa um mês antes da carteira, para servir de base ao primeiro mês.
  const firstMonth = useMemo(
    () =>
      transactions.reduce(
        (earliest, item) => (item.transaction_date.slice(0, 7) < earliest ? item.transaction_date.slice(0, 7) : earliest),
        todayKey.slice(0, 7),
      ),
    [transactions, todayKey],
  )
  useEffect(() => {
    if (tab !== 'performance' || transactions.length === 0) return
    let active = true
    const controller = new AbortController()
    const [year, month] = firstMonth.split('-').map(Number)
    const before = new Date(year, month - 2, 1)
    const historyStart = `${before.getFullYear()}-${String(before.getMonth() + 1).padStart(2, '0')}-01`
    const indexerStart = `${firstMonth}-01`

    Promise.resolve().then(() => {
      if (active) setBenchmarksLoading(true)
    })
    Promise.all([
      api.listMarketHistory(BENCHMARK_HISTORY_SYMBOLS, historyStart, controller.signal).catch(() => null),
      ...INDEXERS.map((indexer) =>
        api
          .listIndexerSeries(indexer, indexerStart, todayKey, controller.signal)
          .then((data) => [indexer, data.points] as const)
          .catch(() => null),
      ),
    ]).then(([history, ...series]) => {
      if (!active) return
      setBenchmarkHistory(history && 'history' in history ? history.history : {})
      setBenchmarkIndexers(
        Object.fromEntries(
          series.filter((entry): entry is readonly [Indexer, IndexerPoint[]] => Array.isArray(entry)),
        ),
      )
      setBenchmarksLoading(false)
    })
    return () => {
      active = false
      controller.abort()
    }
  }, [tab, firstMonth, todayKey, transactions.length])

  const brlTransactions = useMemo(
    () => toBrlTransactions(transactions, rates),
    [transactions, rates],
  )
  const brlPositions = useMemo(
    () => toBrlPositions(positions, transactions, rates),
    [positions, transactions, rates],
  )
  // Posições abertas com valor de mercado de hoje (renda fixa corrigida).
  const holdings = useMemo(
    () =>
      tab === 'positions'
        ? portfolioValuation(brlTransactions, priceHistory, quotes, spotRate, visibleIndexerSeries, now).holdings
        : [],
    [tab, brlTransactions, priceHistory, quotes, spotRate, visibleIndexerSeries, now],
  )
  const readyForOverview = useMemo(
    () => ratesReadyFor(transactions, rates) && !quotesLoading,
    [transactions, rates, quotesLoading],
  )

  function handleSelectWallet(id: string) {
    setWalletId(id)
    setStatus('loading')
    setError('')
  }

  function reportError(cause: unknown) {
    const detail = describeError(cause)

    if (detail.status === 401) {
      clearToken()
      navigate('/login')
      return
    }

    showFormError(cause, { notify: showToast })
  }

  function handleWalletCreated(wallet: Wallet) {
    setWallets((current) =>
      [...current.filter((item) => item.id !== wallet.id), wallet].sort((a, b) =>
        a.name.localeCompare(b.name, 'pt-BR'),
      ),
    )
    setWalletId(wallet.id)
    setStatus('loading')
    setError('')
    setReloadKey((value) => value + 1)
    showToast('Carteira criada.', 'success')
  }

  function handleTransactionCreated() {
    setStatus('loading')
    setError('')
    setReloadKey((value) => value + 1)
    showToast('Movimentação registrada.', 'success')
  }

  function handleTransactionsImported() {
    setStatus('loading')
    setError('')
    setReloadKey((value) => value + 1)
    showToast('Movimentações importadas.', 'success')
  }

  const copy = PAGE_COPY[tab]

  return (
    <div className="app-shell">
      <AppRail active={tab} />

      <main
        className={
          tab === 'overview' || tab === 'positions' || tab === 'performance'
            ? 'content content--overview'
            : tab === 'transfer'
              ? 'content content--transfer'
              : 'content'
        }
      >
        <div className="page-head">
          <div>
            <h1 className="page-title">{copy.title}</h1>
            <p className="page-sub">{copy.subtitle}</p>
          </div>
          <div className="page-actions">
            <WalletPicker
              wallets={wallets}
              selectedId={walletId}
              onSelect={handleSelectWallet}
              onCreated={handleWalletCreated}
              onError={reportError}
            />
            <TransactionPopover
              walletId={walletId}
              positions={positions}
              onCreated={handleTransactionCreated}
              onError={reportError}
              notify={showToast}
            />
          </div>
        </div>

        {status === 'loading' &&
          (tab === 'overview' || tab === 'positions' || tab === 'performance' ? (
            <OverviewSkeleton />
          ) : (
            <p className="loading">Carregando carteira…</p>
          ))}
        {status === 'error' && (
          <EmptyState title="Não foi possível carregar a carteira" text={error} />
        )}
        {status === 'ready' && wallets.length > 0 &&
          (tab === 'overview' ? (
            readyForOverview ? (
              <Overview
                positions={brlPositions}
                transactions={brlTransactions}
                quotes={quotes}
                priceHistory={priceHistory}
                spotRate={spotRate}
                indexerSeries={visibleIndexerSeries}
                dividends={dividends}
                rates={rates}
                now={now}
              />
            ) : (
              <OverviewSkeleton />
            )
          ) : tab === 'positions' ? (
            readyForOverview ? (
              <Positions
                holdings={holdings}
                profiles={profiles}
                profilesLoading={profilesLoading}
                transactions={transactions}
              />
            ) : (
              <OverviewSkeleton />
            )
          ) : tab === 'performance' ? (
            readyForOverview ? (
              <Performance
                transactions={brlTransactions}
                priceHistory={priceHistory}
                quotes={quotes}
                spotRate={spotRate}
                indexerSeries={visibleIndexerSeries}
                dividends={dividends}
                rates={rates}
                now={now}
                benchmarkHistory={benchmarkHistory}
                benchmarkIndexers={benchmarkIndexers}
                benchmarksLoading={benchmarksLoading}
              />
            ) : (
              <OverviewSkeleton />
            )
          ) : tab === 'dividends' ? (
            <Dividends
              dividends={dividends}
              unavailable={dividendsUnavailable}
              transactions={transactions}
              rates={rates}
              spotRate={spotRate}
              now={now}
            />
          ) : tab === 'assets' ? (
            <Assets
              positions={positions}
              transactions={transactions}
              rates={rates}
              quotes={quotes}
              spotRate={spotRate}
              indexerSeries={visibleIndexerSeries}
              dividends={dividends}
              now={now}
            />
          ) : tab === 'ranking' ? (
            <Ranking
              positions={positions}
              quotes={quotes}
              fundamentals={fundamentals}
              dividends={dividends}
              rates={rates}
              spotRate={spotRate}
              now={now}
            />
          ) : tab === 'movements' ? (
            <Movements transactions={transactions} rates={rates} now={now} />
          ) : (
            <DataTransfer
              walletId={walletId}
              transactions={transactions}
              dividends={dividends}
              rates={rates}
              spotRate={spotRate}
              now={now}
              onImported={handleTransactionsImported}
              onError={reportError}
            />
          ))}
      </main>

      {status === 'ready' && wallets.length === 0 && (
        <WalletOnboarding onCreated={handleWalletCreated} onError={reportError} />
      )}

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  )
}
