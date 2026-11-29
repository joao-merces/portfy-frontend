import { ASSET_TYPE_LABELS, isUsdAsset } from '../types'
import type { CreateTransactionInput } from '../types'

type XlsxModule = typeof import('xlsx')

export type ImportFormat = 'csv' | 'xlsx'

export interface ParsedImportRow {
  line: number
  date: string
  assetName: string
  quantity: number | null
  price: number | null
  currency: 'BRL' | 'USD'
  currencyDeclared: boolean
  transactionType: 'BUY' | 'SELL'
  assetType: string
  errors: string[]
  valid: boolean
}

export interface ImportParseResult {
  rows: ParsedImportRow[]
  missingHeaders: string[]
  assetTypeMissing: boolean
  empty: boolean
  truncated: boolean
}

export interface ExportRow {
  data: string
  nome: string
  quantidade: number
  valor: number
  moeda: 'BRL' | 'USD'
  tipo: 'compra' | 'venda'
  classe: string
}

export interface ExportFilters {
  assetType: string
  dateFrom: string
  dateTo: string
  name: string
  transactionType: 'ALL' | 'BUY' | 'SELL'
  currency: 'ALL' | 'BRL' | 'USD'
}

export const EMPTY_EXPORT_FILTERS: ExportFilters = {
  assetType: '',
  dateFrom: '',
  dateTo: '',
  name: '',
  transactionType: 'ALL',
  currency: 'ALL',
}

function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
}

export function filterExportRows(rows: ExportRow[], filters: ExportFilters): ExportRow[] {
  const name = foldText(filters.name.trim())
  const assetType = filters.assetType
    ? ASSET_TYPE_LABELS[filters.assetType] ?? filters.assetType
    : ''

  return rows.filter((row) => {
    if (filters.dateFrom && row.data < filters.dateFrom) return false
    if (filters.dateTo && row.data > filters.dateTo) return false
    if (assetType && row.classe !== assetType) return false
    if (name && !foldText(row.nome).includes(name)) return false
    if (filters.currency !== 'ALL' && row.moeda !== filters.currency) return false
    if (filters.transactionType === 'BUY' && row.tipo !== 'compra') return false
    if (filters.transactionType === 'SELL' && row.tipo !== 'venda') return false
    return true
  })
}

const MAX_IMPORT_ROWS = 500

const HEADER_ALIASES = {
  date: ['data', 'date'],
  name: ['nome', 'ativo', 'ticker', 'symbol'],
  quantity: ['quantidade', 'qtd', 'quantity'],
  value: ['valor', 'preco', 'price'],
  dollarValue: ['preco_dolar', 'dolar', 'usd', 'price_usd'],
  type: ['tipo', 'operacao', 'type', 'transaction_type'],
  assetType: ['classe', 'tipo_ativo', 'classe_ativo', 'asset_type'],
  currency: ['moeda', 'currency'],
} as const

const ASSET_TYPE_ALIASES: Readonly<Record<string, string>> = {
  acao: 'BRAZILIAN_STOCK',
  acoes: 'BRAZILIAN_STOCK',
  stock: 'AMERICAN_STOCK',
  stocks: 'AMERICAN_STOCK',
  fii: 'BRAZILIAN_FII',
  etf: 'BRAZILIAN_ETF',
  etf_brasileiro: 'BRAZILIAN_ETF',
  etf_americano: 'AMERICAN_ETF',
  cripto: 'CRYPTO',
  criptomoeda: 'CRYPTO',
  crypto: 'CRYPTO',
  reit: 'AMERICAN_FII',
  reits: 'AMERICAN_FII',
}

const LABEL_ALIASES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ASSET_TYPE_LABELS).map(([value, label]) => [normalizeKey(label), value]),
)

function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

function normalizeText(value: unknown): string {
  return normalizeKey(String(value ?? ''))
}

function findValue(row: Record<string, unknown>, aliases: readonly string[]): string {
  for (const [key, value] of Object.entries(row)) {
    if (!aliases.includes(normalizeKey(key))) continue
    const text = String(value ?? '').trim()
    if (text.length > 0) return text
  }
  return ''
}

function hasHeader(row: Record<string, unknown>, aliases: readonly string[]): boolean {
  return Object.keys(row).some((key) => aliases.includes(normalizeKey(key)))
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function parseDate(value: unknown, xlsx: XlsxModule): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = xlsx.SSF.parse_date_code(value)
    if (!parsed) return ''
    return `${parsed.y}-${pad(parsed.m)}-${pad(parsed.d)}`
  }

  const text = String(value ?? '').trim()
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (iso) return `${iso[1]}-${pad(Number(iso[2]))}-${pad(Number(iso[3]))}`

  const br = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (br) return `${br[3]}-${pad(Number(br[1]))}-${pad(Number(br[2]))}`

  return ''
}

function parseDecimal(value: string): number | null {
  const trimmed = value.trim()
  if (trimmed.length === 0) return null

  const hasComma = trimmed.includes(',')
  const hasDot = trimmed.includes('.')
  const normalized =
    hasComma && hasDot
      ? trimmed.lastIndexOf(',') > trimmed.lastIndexOf('.')
        ? trimmed.replace(/\./g, '').replace(',', '.')
        : trimmed.replace(/,/g, '')
      : trimmed.replace(',', '.')

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function parseTransactionType(value: string): 'BUY' | 'SELL' {
  const key = normalizeText(value)
  return key === 'venda' || key === 'sell' || key === 's' ? 'SELL' : 'BUY'
}

function parseAssetType(value: string): string {
  const key = normalizeText(value)
  return ASSET_TYPE_ALIASES[key] ?? LABEL_ALIASES[key] ?? 'BRAZILIAN_STOCK'
}

function parseCurrency(value: string, assetType: string, hasDollarValue: boolean): 'BRL' | 'USD' {
  const key = normalizeText(value)
  if (key === 'brl' || key === 'real' || key === 'reais') return 'BRL'
  if (key === 'usd' || key === 'dolar' || key === 'dollar' || hasDollarValue) return 'USD'
  return isUsdAsset(assetType) ? 'USD' : 'BRL'
}

export async function parseImportFile(file: File, maxDate: string): Promise<ImportParseResult> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!['csv', 'xlsx', 'xls'].includes(extension)) {
    throw new Error('Use um arquivo CSV, XLSX ou XLS.')
  }

  const XLSX = await import('xlsx')
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) {
    return { rows: [], missingHeaders: [], assetTypeMissing: false, empty: true, truncated: false }
  }

  const source = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], {
    defval: '',
    raw: false,
  })
  if (source.length === 0) {
    return { rows: [], missingHeaders: [], assetTypeMissing: false, empty: true, truncated: false }
  }

  const first = source[0]
  const missingHeaders = [
    ...(!hasHeader(first, HEADER_ALIASES.date) ? ['data'] : []),
    ...(!hasHeader(first, HEADER_ALIASES.name) ? ['nome'] : []),
    ...(!hasHeader(first, HEADER_ALIASES.quantity) ? ['quantidade'] : []),
    ...(!hasHeader(first, HEADER_ALIASES.value) && !hasHeader(first, HEADER_ALIASES.dollarValue)
      ? ['valor']
      : []),
  ]
  const assetTypeMissing = !hasHeader(first, HEADER_ALIASES.assetType)
  const currencyHeaderPresent = hasHeader(first, HEADER_ALIASES.currency)

  if (missingHeaders.length > 0) {
    return { rows: [], missingHeaders, assetTypeMissing, empty: false, truncated: false }
  }

  const rows = source.slice(0, MAX_IMPORT_ROWS).map((item, index) => {
    const dateValue = findValue(item, HEADER_ALIASES.date)
    const date = parseDate(dateValue, XLSX)
    const assetName = findValue(item, HEADER_ALIASES.name).toLocaleUpperCase('pt-BR')
    const quantity = parseDecimal(findValue(item, HEADER_ALIASES.quantity))
    const dollarValue = findValue(item, HEADER_ALIASES.dollarValue)
    const value = findValue(item, HEADER_ALIASES.value)
    const price = dollarValue.length > 0 ? parseDecimal(dollarValue) : parseDecimal(value)
    const assetType = parseAssetType(findValue(item, HEADER_ALIASES.assetType))
    const currencyValue = findValue(item, HEADER_ALIASES.currency)
    const currencyDeclared = currencyHeaderPresent && currencyValue.length > 0
    const currency = parseCurrency(currencyValue, assetType, dollarValue.length > 0)
    const transactionType = parseTransactionType(findValue(item, HEADER_ALIASES.type))
    const errors: string[] = []

    if (!date) errors.push('Data inválida.')
    else if (date > maxDate) errors.push('Data futura.')
    if (!assetName) errors.push('Nome ausente.')
    if (quantity === null || quantity <= 0) errors.push('Quantidade inválida.')
    if (price === null || price <= 0) errors.push('Valor inválido.')

    return {
      line: index + 2,
      date,
      assetName,
      quantity,
      price,
      currency,
      currencyDeclared,
      transactionType,
      assetType,
      errors,
      valid: errors.length === 0,
    }
  })

  return {
    rows,
    missingHeaders: [],
    assetTypeMissing,
    empty: false,
    truncated: source.length > MAX_IMPORT_ROWS,
  }
}

export function toCreateTransactionInput(
  row: ParsedImportRow,
  walletId: string,
): CreateTransactionInput {
  return {
    wallet_id: walletId,
    asset_name: row.assetName,
    asset_type: row.assetType,
    transaction_type: row.transactionType,
    quantity: row.quantity ?? 0,
    price: row.price ?? 0,
    transaction_date: new Date(`${row.date}T00:00:00`).toISOString(),
  }
}

function triggerDownload(content: BlobPart, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function escapeCsv(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`
}

function exportRowsToCsv(rows: ExportRow[]): string {
  const header = ['data', 'nome', 'quantidade', 'valor', 'moeda', 'tipo', 'classe']
  const lines = rows.map((row) =>
    [
      row.data,
      row.nome,
      row.quantidade,
      row.valor,
      row.moeda,
      row.tipo,
      row.classe,
    ]
      .map(escapeCsv)
      .join(';'),
  )
  return `\uFEFF${[header.map(escapeCsv).join(';'), ...lines].join('\r\n')}`
}

const TEMPLATE_ROWS: readonly ExportRow[] = [
  {
    data: '2026-01-15',
    nome: 'PETR4',
    quantidade: 10,
    valor: 37.5,
    moeda: 'BRL',
    tipo: 'compra',
    classe: 'Ação',
  },
  {
    data: '2026-01-16',
    nome: 'AAPL',
    quantidade: 2,
    valor: 180.5,
    moeda: 'USD',
    tipo: 'compra',
    classe: 'Stocks',
  },
]

export function downloadTemplate(format: ImportFormat): Promise<void> {
  return downloadTransactions([...TEMPLATE_ROWS], format, 'portfy-modelo')
}

export async function downloadTransactions(
  rows: ExportRow[],
  format: ImportFormat,
  filename: string,
): Promise<void> {
  if (format === 'csv') {
    triggerDownload(exportRowsToCsv(rows), `${filename}.csv`, 'text/csv;charset=utf-8')
    return
  }

  const XLSX = await import('xlsx')
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Movimentacoes')
  XLSX.writeFile(workbook, `${filename}.xlsx`)
}
