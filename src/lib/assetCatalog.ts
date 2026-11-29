import type { TickerSuggestion } from '../types'

interface CatalogAsset {
  symbol: string
  name: string
  assetType: string
  domain?: string
  icon?: string
}

export type CatalogGroup = 'US' | 'CRYPTO'

const US_ASSETS: readonly CatalogAsset[] = [
  { symbol: 'AAPL', name: 'Apple Inc.', assetType: 'AMERICAN_STOCK', domain: 'apple.com' },
  { symbol: 'MSFT', name: 'Microsoft Corporation', assetType: 'AMERICAN_STOCK', domain: 'microsoft.com' },
  { symbol: 'NVDA', name: 'NVIDIA Corporation', assetType: 'AMERICAN_STOCK', domain: 'nvidia.com' },
  { symbol: 'AMZN', name: 'Amazon.com, Inc.', assetType: 'AMERICAN_STOCK', domain: 'amazon.com' },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', assetType: 'AMERICAN_STOCK', domain: 'google.com' },
  { symbol: 'META', name: 'Meta Platforms, Inc.', assetType: 'AMERICAN_STOCK', domain: 'meta.com' },
  { symbol: 'TSLA', name: 'Tesla, Inc.', assetType: 'AMERICAN_STOCK', domain: 'tesla.com' },
  { symbol: 'AVGO', name: 'Broadcom Inc.', assetType: 'AMERICAN_STOCK', domain: 'broadcom.com' },
  { symbol: 'BRK.B', name: 'Berkshire Hathaway Inc.', assetType: 'AMERICAN_STOCK', domain: 'berkshirehathaway.com' },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', assetType: 'AMERICAN_STOCK', domain: 'jpmorganchase.com' },
  { symbol: 'V', name: 'Visa Inc.', assetType: 'AMERICAN_STOCK', domain: 'visa.com' },
  { symbol: 'MA', name: 'Mastercard Incorporated', assetType: 'AMERICAN_STOCK', domain: 'mastercard.com' },
  { symbol: 'UNH', name: 'UnitedHealth Group Incorporated', assetType: 'AMERICAN_STOCK', domain: 'unitedhealthgroup.com' },
  { symbol: 'XOM', name: 'Exxon Mobil Corporation', assetType: 'AMERICAN_STOCK', domain: 'corporate.exxonmobil.com' },
  { symbol: 'JNJ', name: 'Johnson & Johnson', assetType: 'AMERICAN_STOCK', domain: 'jnj.com' },
  { symbol: 'WMT', name: 'Walmart Inc.', assetType: 'AMERICAN_STOCK', domain: 'walmart.com' },
  { symbol: 'COST', name: 'Costco Wholesale Corporation', assetType: 'AMERICAN_STOCK', domain: 'costco.com' },
  { symbol: 'AMD', name: 'Advanced Micro Devices, Inc.', assetType: 'AMERICAN_STOCK', domain: 'amd.com' },
  { symbol: 'NFLX', name: 'Netflix, Inc.', assetType: 'AMERICAN_STOCK', domain: 'netflix.com' },
  { symbol: 'CRM', name: 'Salesforce, Inc.', assetType: 'AMERICAN_STOCK', domain: 'salesforce.com' },
  { symbol: 'ORCL', name: 'Oracle Corporation', assetType: 'AMERICAN_STOCK', domain: 'oracle.com' },
  { symbol: 'ADBE', name: 'Adobe Inc.', assetType: 'AMERICAN_STOCK', domain: 'adobe.com' },
  { symbol: 'CSCO', name: 'Cisco Systems, Inc.', assetType: 'AMERICAN_STOCK', domain: 'cisco.com' },
  { symbol: 'INTC', name: 'Intel Corporation', assetType: 'AMERICAN_STOCK', domain: 'intel.com' },
  { symbol: 'QCOM', name: 'QUALCOMM Incorporated', assetType: 'AMERICAN_STOCK', domain: 'qualcomm.com' },
  { symbol: 'TXN', name: 'Texas Instruments Incorporated', assetType: 'AMERICAN_STOCK', domain: 'ti.com' },
  { symbol: 'DIS', name: 'The Walt Disney Company', assetType: 'AMERICAN_STOCK', domain: 'thewaltdisneycompany.com' },
  { symbol: 'KO', name: 'The Coca-Cola Company', assetType: 'AMERICAN_STOCK', domain: 'coca-colacompany.com' },
  { symbol: 'PEP', name: 'PepsiCo, Inc.', assetType: 'AMERICAN_STOCK', domain: 'pepsico.com' },
  { symbol: 'MCD', name: "McDonald's Corporation", assetType: 'AMERICAN_STOCK', domain: 'mcdonalds.com' },
  { symbol: 'NKE', name: 'NIKE, Inc.', assetType: 'AMERICAN_STOCK', domain: 'nike.com' },
  { symbol: 'UBER', name: 'Uber Technologies, Inc.', assetType: 'AMERICAN_STOCK', domain: 'uber.com' },
  { symbol: 'ABNB', name: 'Airbnb, Inc.', assetType: 'AMERICAN_STOCK', domain: 'airbnb.com' },
  { symbol: 'SHOP', name: 'Shopify Inc.', assetType: 'AMERICAN_STOCK', domain: 'shopify.com' },
  { symbol: 'PLTR', name: 'Palantir Technologies Inc.', assetType: 'AMERICAN_STOCK', domain: 'palantir.com' },
  { symbol: 'COIN', name: 'Coinbase Global, Inc.', assetType: 'AMERICAN_STOCK', domain: 'coinbase.com' },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', assetType: 'AMERICAN_ETF', domain: 'ssga.com' },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust', assetType: 'AMERICAN_ETF', domain: 'invesco.com' },
  { symbol: 'VOO', name: 'Vanguard S&P 500 ETF', assetType: 'AMERICAN_ETF', domain: 'investor.vanguard.com' },
  { symbol: 'VTI', name: 'Vanguard Total Stock Market ETF', assetType: 'AMERICAN_ETF', domain: 'investor.vanguard.com' },
  { symbol: 'IWM', name: 'iShares Russell 2000 ETF', assetType: 'AMERICAN_ETF', domain: 'ishares.com' },
  { symbol: 'EEM', name: 'iShares MSCI Emerging Markets ETF', assetType: 'AMERICAN_ETF', domain: 'ishares.com' },
  { symbol: 'EFA', name: 'iShares MSCI EAFE ETF', assetType: 'AMERICAN_ETF', domain: 'ishares.com' },
  { symbol: 'AGG', name: 'iShares Core U.S. Aggregate Bond ETF', assetType: 'AMERICAN_ETF', domain: 'ishares.com' },
  { symbol: 'GLD', name: 'SPDR Gold Shares', assetType: 'AMERICAN_ETF', domain: 'spdrgoldshares.com' },
  { symbol: 'SLV', name: 'iShares Silver Trust', assetType: 'AMERICAN_ETF', domain: 'ishares.com' },
  { symbol: 'XLK', name: 'Technology Select Sector SPDR Fund', assetType: 'AMERICAN_ETF', domain: 'ssga.com' },
  { symbol: 'XLF', name: 'Financial Select Sector SPDR Fund', assetType: 'AMERICAN_ETF', domain: 'ssga.com' },
  { symbol: 'AMT', name: 'American Tower Corporation', assetType: 'AMERICAN_FII', domain: 'americantower.com' },
  { symbol: 'EQIX', name: 'Equinix, Inc.', assetType: 'AMERICAN_FII', domain: 'equinix.com' },
  { symbol: 'PLD', name: 'Prologis, Inc.', assetType: 'AMERICAN_FII', domain: 'prologis.com' },
  { symbol: 'SPG', name: 'Simon Property Group, Inc.', assetType: 'AMERICAN_FII', domain: 'simon.com' },
  { symbol: 'O', name: 'Realty Income Corporation', assetType: 'AMERICAN_FII', domain: 'realtyincome.com' },
]

const CRYPTO_ASSETS: readonly CatalogAsset[] = [
  { symbol: 'BTC', name: 'Bitcoin', assetType: 'CRYPTO', icon: 'bitcoin' },
  { symbol: 'ETH', name: 'Ethereum', assetType: 'CRYPTO', icon: 'ethereum' },
  { symbol: 'SOL', name: 'Solana', assetType: 'CRYPTO', icon: 'solana' },
  { symbol: 'XRP', name: 'XRP', assetType: 'CRYPTO', icon: 'xrp' },
  { symbol: 'ADA', name: 'Cardano', assetType: 'CRYPTO', icon: 'cardano' },
  { symbol: 'DOGE', name: 'Dogecoin', assetType: 'CRYPTO', icon: 'dogecoin' },
  { symbol: 'LTC', name: 'Litecoin', assetType: 'CRYPTO', icon: 'litecoin' },
  { symbol: 'DOT', name: 'Polkadot', assetType: 'CRYPTO', icon: 'polkadot' },
  { symbol: 'LINK', name: 'Chainlink', assetType: 'CRYPTO', icon: 'chainlink' },
  { symbol: 'MATIC', name: 'Polygon', assetType: 'CRYPTO', icon: 'polygon' },
  { symbol: 'USDT', name: 'Tether', assetType: 'CRYPTO', icon: 'tether' },
]

function normalize(value: string): string {
  return value.trim().toLocaleUpperCase('pt-BR')
}

function rank(item: CatalogAsset, query: string): number {
  const symbol = normalize(item.symbol)
  if (symbol === query) return 0
  if (symbol.startsWith(query)) return 1
  return 2
}

function toSuggestion(item: CatalogAsset): TickerSuggestion {
  return {
    symbol: normalize(item.symbol),
    name: item.name,
    assetType: item.assetType,
    subType: null,
    isActive: true,
  }
}

function findAsset(assetName: string): CatalogAsset | undefined {
  const symbol = normalize(assetName)
  return [...US_ASSETS, ...CRYPTO_ASSETS].find((item) => normalize(item.symbol) === symbol)
}

export function marketSymbolForAsset(assetName: string): string {
  const value = normalize(assetName)
  const asset = findAsset(value)
  return asset ? normalize(asset.symbol) : value
}

export function searchCatalogAssets(group: CatalogGroup, search: string): TickerSuggestion[] {
  const query = normalize(search)
  if (query.length < 2) return []

  const source = group === 'US' ? US_ASSETS : CRYPTO_ASSETS
  return source
    .filter(
      (item) =>
        normalize(item.symbol).includes(query) || normalize(item.name).includes(query),
    )
    .sort((left, right) => {
      const difference = rank(left, query) - rank(right, query)
      if (difference !== 0) return difference
      return normalize(left.symbol).localeCompare(normalize(right.symbol))
    })
    .slice(0, 8)
    .map(toSuggestion)
}

export function catalogLogoUrl(assetName: string): string | undefined {
  const asset = findAsset(assetName)
  if (!asset) return undefined
  if (asset.icon) {
    return `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${asset.icon}.svg`
  }
  if (asset.domain) {
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(asset.domain)}&sz=64`
  }
  return undefined
}
