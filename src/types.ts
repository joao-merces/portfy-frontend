export type AssetType =
  | 'BRAZILIAN_STOCK'
  | 'BRAZILIAN_FII'
  | 'BRAZILIAN_ETF'
  | 'AMERICAN_STOCK'
  | 'AMERICAN_FII'
  | 'AMERICAN_ETF'
  | 'CRYPTO'
  | 'FIXED_INCOME'

export type Indexer = 'CDI' | 'IPCA'
export type TransactionType = 'BUY' | 'SELL'

export type ExchangeRates = Record<string, number>

export interface User {
  id: string
  name: string
  email: string
  created_at: string
  updated_at: string
}

export interface Wallet {
  id: string
  user_id: string
  name: string
  is_default: boolean
  created_at: string
  updated_at: string
}

export interface Transaction {
  id: number
  wallet_id: string
  wallet_name: string
  asset_id: number
  asset_name: string
  asset_type: AssetType | string
  transaction_type: TransactionType | string
  quantity: number
  price: number
  transaction_date: string
  indexer: Indexer | string | null
  indexer_rate: number | null
  maturity_date: string | null
  no_maturity: boolean
}

export interface Position {
  wallet_id: string
  wallet_name: string
  asset_name: string
  asset_type: AssetType | string
  quantity: number
  avg_price: number
  total_balance: number
  indexer: Indexer | string | null
  indexer_rate: number | null
  maturity_date: string | null
  no_maturity: boolean
}

export interface LoginResponse {
  token: string
}

export interface UpdateEmailResponse {
  user: User
  token: string
}

export interface CreateWalletInput {
  name: string
}

export interface CreateTransactionInput {
  wallet_id: string
  asset_name: string
  asset_type: string
  transaction_type: string
  quantity: number
  price: number
  transaction_date: string
  indexer?: string
  indexer_rate?: number
  maturity_date?: string
  no_maturity?: boolean
}

export interface ApiErrorBody {
  error?: string
}

export interface TickerSuggestion {
  symbol: string
  name: string
  assetType: string | null
  subType: string | null
  isActive: boolean
}

export interface MarketQuote {
  symbol: string
  price: number
  currency: string
  updatedAt: string
  source: string
}

export interface MarketQuoteResponse {
  quotes: Record<string, MarketQuote>
  unavailable: string[]
}

export interface MarketDividend {
  symbol: string
  amount: number
  currency: string
  paymentDate: string
  recordDate?: string
  label: string
  source: string
}

export interface MarketDividendResponse {
  dividends: MarketDividend[]
  unavailable: string[]
}

export interface MonthlyClose {
  /** AAAA-MM */
  month: string
  close: number
}

/** Desdobramento, grupamento ou bonificação: na data, cada cota vira `ratio` cotas. */
export interface MarketSplit {
  /** AAAA-MM-DD */
  date: string
  ratio: number
}

export interface MonthlyHistory {
  currency: string
  /** Fechamentos ajustados por desdobramentos e bonificações (não por proventos). */
  closes: MonthlyClose[]
  /** Eventos que o ajuste dos fechamentos considera. */
  splits?: MarketSplit[]
}

/** Fechamento mensal por ticker. `USDBRL` traz o dólar em reais. */
export interface MarketHistoryResponse {
  history: Record<string, MonthlyHistory>
  unavailable: string[]
}

/** Setor e nome de um ativo, para agrupar a carteira. */
export interface AssetProfile {
  name?: string
  sector?: string
  industry?: string
  country?: string
}

export interface MarketProfileResponse {
  profiles: Record<string, AssetProfile>
  unavailable: string[]
}

export interface AssetFundamentals {
  symbol: string
  eps?: number
  bookValuePerShare?: number
}

export interface MarketFundamentalsResponse {
  fundamentals: Record<string, AssetFundamentals>
  unavailable: string[]
}

export interface IndexerPoint {
  date: string
  value: number
}

export interface IndexerSeriesResponse {
  indexer: Indexer
  unit: string
  points: IndexerPoint[]
}

export const INDEXERS: readonly Indexer[] = ['CDI', 'IPCA']

export const ASSET_TYPE_ORDER: readonly string[] = [
  'BRAZILIAN_STOCK',
  'BRAZILIAN_FII',
  'BRAZILIAN_ETF',
  'FIXED_INCOME',
  'CRYPTO',
  'AMERICAN_STOCK',
  'AMERICAN_ETF',
  'AMERICAN_FII',
]

export const ASSET_TYPE_LABELS: Readonly<Record<string, string>> = {
  BRAZILIAN_STOCK: 'Ação',
  BRAZILIAN_FII: 'FII',
  BRAZILIAN_ETF: 'ETF brasileiro',
  FIXED_INCOME: 'Renda fixa',
  CRYPTO: 'Criptomoeda',
  AMERICAN_STOCK: 'Stocks',
  AMERICAN_ETF: 'ETFs americanos',
  AMERICAN_FII: 'REITs',
}

export function assetTypeLabel(type: string): string {
  return ASSET_TYPE_LABELS[type] ?? type
}

export function isUsdAsset(type: string): boolean {
  return type === 'AMERICAN_STOCK' || type === 'AMERICAN_ETF' || type === 'AMERICAN_FII'
}

export function isFixedIncome(type: string): boolean {
  return type === 'FIXED_INCOME'
}
