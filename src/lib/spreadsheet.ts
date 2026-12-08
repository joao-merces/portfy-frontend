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
  /** Só para renda fixa. Lidos sempre; validados quando a classe é renda fixa. */
  indexer: string
  indexerRate: number | null
  /** AAAA-MM-DD; vazio quer dizer sem vencimento. */
  maturityDate: string
  /** Erros que não dependem da classe (data, nome, quantidade, valor). */
  baseErrors: string[]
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
  /** Renda fixa: CDI ou IPCA. Vazio nas outras classes. */
  indexador: string
  /** Renda fixa: % do CDI, ou spread ao ano sobre o IPCA. */
  taxa: number | ''
  /** Renda fixa: AAAA-MM-DD, ou vazio quando não tem vencimento. */
  vencimento: string
}

/** Um pagamento de provento, como sai na aba Recebíveis. */
export interface ReceivableExportRow {
  data_pagamento: string
  data_com: string
  ativo: string
  classe: string
  tipo: string
  quantidade: number
  /** Em reais, já convertido pelo dólar do dia do pagamento quando vem do exterior. */
  valor_por_cota: number
  /** Moeda em que o provento foi pago; os valores da linha estão sempre em reais. */
  moeda_origem: 'BRL' | 'USD'
  bruto: number
  ir_retido: number
  liquido: number
}

/** Soma por ano, ativo e tipo, como pede a declaração. */
export interface ReceivableSummaryRow {
  ano: string
  ativo: string
  classe: string
  tipo: string
  pagamentos: number
  bruto: number
  ir_retido: number
  liquido: number
  valor_a_declarar: number
  onde_declarar: string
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

export function filterReceivableRows(
  rows: ReceivableExportRow[],
  filters: ExportFilters,
): ReceivableExportRow[] {
  const name = foldText(filters.name.trim())
  const assetType = filters.assetType
    ? ASSET_TYPE_LABELS[filters.assetType] ?? filters.assetType
    : ''

  // Compra/venda não se aplica a proventos; os outros filtros valem igual.
  return rows.filter((row) => {
    if (filters.dateFrom && row.data_pagamento < filters.dateFrom) return false
    if (filters.dateTo && row.data_pagamento > filters.dateTo) return false
    if (assetType && row.classe !== assetType) return false
    if (name && !foldText(row.ativo).includes(name)) return false
    if (filters.currency !== 'ALL' && row.moeda_origem !== filters.currency) return false
    return true
  })
}

/**
 * Onde cada tipo costuma entrar na declaração do IRPF. É uma orientação: o
 * informe de rendimentos da corretora e as regras do ano valem mais.
 */
const WHERE_TO_DECLARE: Readonly<Record<string, string>> = {
  Dividendo: 'Rendimentos Isentos e Não Tributáveis — dividendos',
  JCP: 'Rendimentos Sujeitos à Tributação Exclusiva — juros sobre capital próprio (valor líquido)',
  Rendimento: 'Rendimentos Isentos e Não Tributáveis — rendimentos de FII/Fiagro',
  'Dividendo (exterior)': 'Aplicações no exterior (Lei 14.754/2023) — confira as regras do ano',
}

export function summarizeReceivables(rows: ReceivableExportRow[]): ReceivableSummaryRow[] {
  const groups = new Map<string, ReceivableSummaryRow>()
  for (const row of rows) {
    const year = row.data_pagamento.slice(0, 4)
    const key = `${year}|${row.ativo}|${row.tipo}`
    const group = groups.get(key) ?? {
      ano: year,
      ativo: row.ativo,
      classe: row.classe,
      tipo: row.tipo,
      pagamentos: 0,
      bruto: 0,
      ir_retido: 0,
      liquido: 0,
      valor_a_declarar: 0,
      onde_declarar: WHERE_TO_DECLARE[row.tipo] ?? '',
    }
    group.pagamentos += 1
    group.bruto += row.bruto
    group.ir_retido += row.ir_retido
    group.liquido += row.liquido
    groups.set(key, group)
  }

  const cents = (value: number) => Math.round(value * 100) / 100
  return [...groups.values()]
    .map((group) => ({
      ...group,
      bruto: cents(group.bruto),
      ir_retido: cents(group.ir_retido),
      liquido: cents(group.liquido),
      // JCP entra pelo líquido (o IR já foi retido); os isentos, pelo valor recebido.
      valor_a_declarar: cents(group.tipo === 'JCP' ? group.liquido : group.bruto),
    }))
    .sort(
      (a, b) =>
        b.ano.localeCompare(a.ano) ||
        a.tipo.localeCompare(b.tipo, 'pt-BR') ||
        a.ativo.localeCompare(b.ativo, 'pt-BR'),
    )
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
  indexer: ['indexador', 'indexer'],
  indexerRate: ['taxa', 'indexer_rate', 'taxa_indexador'],
  maturityDate: ['vencimento', 'maturity_date', 'data_vencimento'],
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

function parseRate(value: string): number | null {
  return parseDecimal(value.replace('%', ''))
}

/** Revalida a linha para a classe dada; a classe pode mudar depois da leitura. */
export function withAssetType(row: ParsedImportRow, assetType: string): ParsedImportRow {
  const errors = [...row.baseErrors]
  if (assetType === 'FIXED_INCOME') {
    if (!row.indexer) errors.push('Indexador ausente (CDI ou IPCA).')
    else if (row.indexer !== 'CDI' && row.indexer !== 'IPCA') errors.push('Indexador inválido.')
    if (row.indexerRate === null) errors.push('Taxa ausente.')
    else if (row.indexer === 'CDI' && (row.indexerRate <= 0 || row.indexerRate > 1000)) {
      errors.push('Taxa do CDI deve estar entre 0 e 1000%.')
    }
    if (row.maturityDate && row.date && row.maturityDate <= row.date) {
      errors.push('Vencimento deve ser depois da data.')
    }
  }
  return { ...row, assetType, errors, valid: errors.length === 0 }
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
    const indexer = findValue(item, HEADER_ALIASES.indexer).toUpperCase()
    const indexerRate = parseRate(findValue(item, HEADER_ALIASES.indexerRate))
    const maturityValue = findValue(item, HEADER_ALIASES.maturityDate)
    const maturityDate = maturityValue ? parseDate(maturityValue, XLSX) : ''
    const errors: string[] = []

    if (!date) errors.push('Data inválida.')
    else if (date > maxDate) errors.push('Data futura.')
    if (!assetName) errors.push('Nome ausente.')
    if (quantity === null || quantity <= 0) errors.push('Quantidade inválida.')
    if (price === null || price <= 0) errors.push('Valor inválido.')
    if (maturityValue && !maturityDate) errors.push('Vencimento inválido.')

    const row: ParsedImportRow = {
      line: index + 2,
      date,
      assetName,
      quantity,
      price,
      currency,
      currencyDeclared,
      transactionType,
      assetType,
      indexer,
      indexerRate,
      maturityDate,
      baseErrors: errors,
      errors,
      valid: false,
    }
    return withAssetType(row, assetType)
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
  const input: CreateTransactionInput = {
    wallet_id: walletId,
    asset_name: row.assetName,
    asset_type: row.assetType,
    transaction_type: row.transactionType,
    quantity: row.quantity ?? 0,
    price: row.price ?? 0,
    transaction_date: new Date(`${row.date}T00:00:00`).toISOString(),
  }
  if (row.assetType !== 'FIXED_INCOME') return input

  return {
    ...input,
    indexer: row.indexer,
    indexer_rate: row.indexerRate ?? undefined,
    ...(row.maturityDate
      ? { maturity_date: new Date(`${row.maturityDate}T00:00:00`).toISOString() }
      : { no_maturity: true }),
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

function rowsToCsv<T extends object>(rows: readonly T[], header: readonly (keyof T & string)[]): string {
  const lines = rows.map((row) =>
    header.map((column) => escapeCsv(row[column] as string | number)).join(';'),
  )
  return `\uFEFF${[header.map(escapeCsv).join(';'), ...lines].join('\r\n')}`
}

const MOVEMENT_COLUMNS = [
  'data',
  'nome',
  'quantidade',
  'valor',
  'moeda',
  'tipo',
  'classe',
  'indexador',
  'taxa',
  'vencimento',
] as const

const RECEIVABLE_COLUMNS = [
  'data_pagamento',
  'data_com',
  'ativo',
  'classe',
  'tipo',
  'quantidade',
  'valor_por_cota',
  'moeda_origem',
  'bruto',
  'ir_retido',
  'liquido',
] as const

function exportRowsToCsv(rows: ExportRow[]): string {
  return rowsToCsv(rows, MOVEMENT_COLUMNS)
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
    indexador: '',
    taxa: '',
    vencimento: '',
  },
  {
    data: '2026-01-16',
    nome: 'AAPL',
    quantidade: 2,
    valor: 180.5,
    moeda: 'USD',
    tipo: 'compra',
    classe: 'Stocks',
    indexador: '',
    taxa: '',
    vencimento: '',
  },
  {
    data: '2026-01-20',
    nome: 'CDB BANCO X',
    quantidade: 1,
    valor: 1000,
    moeda: 'BRL',
    tipo: 'compra',
    classe: 'Renda fixa',
    indexador: 'CDI',
    taxa: 110,
    vencimento: '2028-01-20',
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
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: [...MOVEMENT_COLUMNS] })
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Movimentacoes')
  XLSX.writeFile(workbook, `${filename}.xlsx`)
}

/**
 * Exporta movimentações e recebíveis. No Excel, um arquivo com três abas; a
 * primeira continua sendo Movimentacoes, para o arquivo poder ser importado de
 * volta. Em CSV, que não tem abas, saem dois arquivos.
 */
export async function downloadPortfolio(
  movements: ExportRow[],
  receivables: ReceivableExportRow[],
  format: ImportFormat,
  filename: string,
): Promise<void> {
  if (format === 'csv') {
    triggerDownload(exportRowsToCsv(movements), `${filename}-movimentacoes.csv`, 'text/csv;charset=utf-8')
    if (receivables.length > 0) {
      // Um pequeno intervalo evita que o navegador descarte o segundo download.
      await new Promise((resolve) => setTimeout(resolve, 400))
      triggerDownload(
        rowsToCsv(receivables, RECEIVABLE_COLUMNS),
        `${filename}-recebiveis.csv`,
        'text/csv;charset=utf-8',
      )
    }
    return
  }

  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(movements, { header: [...MOVEMENT_COLUMNS] }),
    'Movimentacoes',
  )
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(receivables, { header: [...RECEIVABLE_COLUMNS] }),
    'Recebiveis',
  )
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(summarizeReceivables(receivables)),
    'Resumo IR',
  )
  XLSX.writeFile(workbook, `${filename}.xlsx`)
}
