import type {
  ApiErrorBody,
  CreateTransactionInput,
  CreateWalletInput,
  IndexerSeriesResponse,
  Indexer,
  LoginResponse,
  MarketDividendResponse,
  MarketFundamentalsResponse,
  MarketHistoryResponse,
  MarketProfileResponse,
  MarketQuote,
  MarketQuoteResponse,
  Position,
  TickerSuggestion,
  Transaction,
  UpdateEmailResponse,
  User,
  Wallet,
} from '../types'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'
const TOKEN_KEY = 'portfy:token'
const usdBrlCache = new Map<string, number>()
const tickerCache = new Map<string, TickerSuggestion[]>()
const quoteCache = new Map<string, MarketQuote>()
const dividendCache = new Map<string, MarketDividendResponse>()
const historyCache = new Map<string, MarketHistoryResponse>()
const indexerCache = new Map<string, IndexerSeriesResponse>()
const profileCache = new Map<string, MarketProfileResponse>()
const fundamentalsCache = new Map<string, MarketFundamentalsResponse>()

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token)
  } catch {
    return
  }
}

export function clearToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY)
  } catch {
    return
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers = new Headers(init.headers)

  headers.set('Accept', 'application/json')
  if (init.body !== undefined) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers })
  } catch {
    throw new ApiError('Não foi possível conectar à API. Tente novamente.', 0)
  }

  if (response.status === 401 && token) {
    clearToken()
  }

  const payload: ApiErrorBody | null = await response.json().catch(() => null)

  if (!response.ok) {
    const message = payload?.error ?? `A solicitação falhou (${response.status}).`
    throw new ApiError(message, response.status)
  }

  return payload as T
}

function query(walletId?: string): string {
  return walletId ? `?wallet_id=${encodeURIComponent(walletId)}` : ''
}

export const api = {
  register(input: { name: string; email: string; password: string; captcha_token: string }): Promise<User> {
    return request<User>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  login(input: { email: string; password: string }): Promise<LoginResponse> {
    return request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  getAccount(signal?: AbortSignal): Promise<User> {
    return request<User>('/me', { signal })
  },

  updateEmail(input: { email: string; current_password: string }): Promise<UpdateEmailResponse> {
    return request<UpdateEmailResponse>('/me/email', {
      method: 'PATCH',
      body: JSON.stringify(input),
    })
  },

  updatePassword(input: { current_password: string; new_password: string }): Promise<void> {
    return request<void>('/me/password', {
      method: 'PATCH',
      body: JSON.stringify(input),
    })
  },

  deleteAccount(confirmation: string): Promise<void> {
    return request<void>('/me', {
      method: 'DELETE',
      body: JSON.stringify({ confirmation }),
    })
  },

  listWallets(signal?: AbortSignal): Promise<Wallet[]> {
    return request<Wallet[]>('/wallets', { signal })
  },

  createWallet(input: CreateWalletInput): Promise<Wallet> {
    return request<Wallet>('/wallets', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  setDefaultWallet(walletId: string): Promise<Wallet> {
    return request<Wallet>(`/wallets/${encodeURIComponent(walletId)}/default`, {
      method: 'PATCH',
    })
  },

  deleteWallet(walletId: string): Promise<void> {
    return request<void>(`/wallets/${encodeURIComponent(walletId)}`, {
      method: 'DELETE',
    })
  },

  createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    return request<Transaction>('/transactions', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  listPositions(walletId: string | undefined, signal?: AbortSignal): Promise<Position[]> {
    return request<Position[]>(`/existing-transactions${query(walletId)}`, { signal })
  },

  listTransactions(walletId: string | undefined, signal?: AbortSignal): Promise<Transaction[]> {
    return request<Transaction[]>(`/transactions${query(walletId)}`, { signal })
  },

  async listMarketQuotes(symbols: string[], signal?: AbortSignal): Promise<MarketQuoteResponse> {
    const unique = [...new Set(symbols.map((symbol) => symbol.trim().toLocaleUpperCase('pt-BR')).filter(Boolean))].sort()
    const cached: Record<string, MarketQuote> = {}
    const missing: string[] = []

    for (const symbol of unique) {
      const quote = quoteCache.get(symbol)
      if (quote) {
        cached[symbol] = quote
      } else {
        missing.push(symbol)
      }
    }

    if (missing.length === 0) {
      return { quotes: cached, unavailable: [] }
    }

    const params = new URLSearchParams({ symbols: missing.join(',') })
    const payload = await request<MarketQuoteResponse>(`/market/quotes?${params}`, { signal })
    for (const [symbol, quote] of Object.entries(payload.quotes)) {
      quoteCache.set(symbol, quote)
    }
    return { quotes: { ...cached, ...payload.quotes }, unavailable: payload.unavailable }
  },

  async listMarketDividends(
    symbols: string[],
    startDate: string,
    endDate: string,
    signal?: AbortSignal,
  ): Promise<MarketDividendResponse> {
    const unique = [...new Set(symbols.map((symbol) => symbol.trim().toLocaleUpperCase('pt-BR')).filter(Boolean))].sort()
    const key = `${startDate}|${endDate}|${unique.join(',')}`
    const cached = dividendCache.get(key)
    if (cached) {
      return cached
    }

    const params = new URLSearchParams({ symbols: unique.join(','), startDate, endDate })
    const payload = await request<MarketDividendResponse>(`/market/dividends?${params}`, { signal })
    dividendCache.set(key, payload)
    return payload
  },

  async listMarketHistory(
    symbols: string[],
    startDate: string,
    signal?: AbortSignal,
  ): Promise<MarketHistoryResponse> {
    const unique = [...new Set(symbols.map((symbol) => symbol.trim().toLocaleUpperCase('pt-BR')).filter(Boolean))].sort()
    const key = `${startDate}|${unique.join(',')}`
    const cached = historyCache.get(key)
    if (cached) {
      return cached
    }

    const params = new URLSearchParams({ symbols: unique.join(','), startDate })
    const payload = await request<MarketHistoryResponse>(`/market/history?${params}`, { signal })
    historyCache.set(key, payload)
    return payload
  },

  async listMarketProfiles(symbols: string[], signal?: AbortSignal): Promise<MarketProfileResponse> {
    const unique = [...new Set(symbols.map((symbol) => symbol.trim().toLocaleUpperCase('pt-BR')).filter(Boolean))].sort()
    const key = unique.join(',')
    const cached = profileCache.get(key)
    if (cached) {
      return cached
    }

    const params = new URLSearchParams({ symbols: key })
    const payload = await request<MarketProfileResponse>(`/market/profiles?${params}`, { signal })
    profileCache.set(key, payload)
    return payload
  },

  async listMarketFundamentals(symbols: string[], signal?: AbortSignal): Promise<MarketFundamentalsResponse> {
    const unique = [...new Set(symbols.map((symbol) => symbol.trim().toLocaleUpperCase('pt-BR')).filter(Boolean))].sort()
    const key = unique.join(',')
    const cached = fundamentalsCache.get(key)
    if (cached) {
      return cached
    }

    const params = new URLSearchParams({ symbols: key })
    const payload = await request<MarketFundamentalsResponse>(`/market/fundamentals?${params}`, { signal })
    fundamentalsCache.set(key, payload)
    return payload
  },

  async listIndexerSeries(
    indexer: Indexer,
    startDate: string,
    endDate: string,
    signal?: AbortSignal,
  ): Promise<IndexerSeriesResponse> {
    const key = `${indexer}|${startDate}|${endDate}`
    const cached = indexerCache.get(key)
    if (cached) {
      return cached
    }

    const params = new URLSearchParams({ indexer, startDate, endDate })
    const payload = await request<IndexerSeriesResponse>(`/market/indexers?${params}`, { signal })
    indexerCache.set(key, payload)
    return payload
  },
}

export async function usdBrlRate(date: string, signal?: AbortSignal): Promise<number> {
  const key = date.slice(0, 10)
  const cached = usdBrlCache.get(key)
  if (cached !== undefined) {
    return cached
  }

  const response = await fetch(
    `https://api.frankfurter.dev/v2/rate/usd/brl?date=${encodeURIComponent(key)}`,
    { signal, headers: { Accept: 'application/json' } },
  )

  if (!response.ok) {
    throw new ApiError(`Cotação indisponível (${response.status}).`, response.status)
  }

  const payload = (await response.json()) as { rate?: number }
  if (typeof payload.rate !== 'number' || !Number.isFinite(payload.rate)) {
    throw new Error('Cotação inválida.')
  }

  usdBrlCache.set(key, payload.rate)
  return payload.rate
}

export async function listB3Tickers(
  search: string,
  signal?: AbortSignal,
): Promise<TickerSuggestion[]> {
  const key = search.trim().toLocaleUpperCase('pt-BR')
  const cached = tickerCache.get(key)
  if (cached) {
    return cached
  }

  const response = await fetch(
    `https://brapi.dev/api/v2/tickers?search=${encodeURIComponent(key)}&sortBy=volume&sortOrder=desc&limit=8`,
    { signal, headers: { Accept: 'application/json' } },
  )

  if (!response.ok) {
    throw new ApiError('Busca de ativos indisponível.', response.status)
  }

  const payload = (await response.json()) as { results?: TickerSuggestion[] }
  const results = (payload.results ?? []).filter((item) => item.isActive)
  tickerCache.set(key, results)
  return results
}
