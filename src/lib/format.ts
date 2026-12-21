import { catalogLogoUrl } from './assetCatalog'

const moneyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

const usdMoneyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'USD',
})

const compactMoneyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
})

const quantityFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 8,
})

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
})

const monthFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
})

const monthYearFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'short',
  year: '2-digit',
  timeZone: 'America/Sao_Paulo',
})

export function formatMoney(value: number): string {
  return moneyFormatter.format(value)
}

/** Valor com sinal explícito: +R$ 10,00, −R$ 5,00 (sinal de menos tipográfico). */
export function formatSignedMoney(value: number): string {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatMoney(Math.abs(value))}`
}

export function formatUsdMoney(value: number): string {
  return usdMoneyFormatter.format(value)
}

const axisMoneyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 2,
})

/** Valores do eixo Y: compacto, mas sem arredondar ticks como 1,25 mil. */
export function formatAxisMoney(value: number): string {
  return axisMoneyFormatter.format(value)
}

export function formatCompactMoney(value: number): string {
  return compactMoneyFormatter.format(value)
}

export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return quantityFormatter.format(value)
}

export function formatAssetName(value: string): string {
  return value.toLocaleUpperCase('pt-BR')
}

export function dateKey(value: string): string {
  return value.slice(0, 10)
}

export function assetLogoUrl(assetName: string): string {
  return (
    catalogLogoUrl(assetName) ??
    `https://icons.brapi.dev/icons/${encodeURIComponent(assetName.trim())}.svg`
  )
}

export function formatDate(value: string | Date): string {
  return dateFormatter.format(new Date(value))
}

export function formatMonth(value: string | Date): string {
  const label = monthFormatter.format(new Date(value))
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function formatMonthYear(value: string | Date): string {
  const parts = monthYearFormatter.formatToParts(new Date(value))
  const month = parts.find((part) => part.type === 'month')?.value.replace('.', '') ?? ''
  const year = parts.find((part) => part.type === 'year')?.value ?? ''
  return `${month}/${year}`
}

export function formatPercent(value: number): string {
  return `${percentFormatter.format(value)}%`
}

export function formatSignedPercent(value: number | null): string {
  if (value === null) return '—'
  return `${value > 0 ? '+' : ''}${formatPercent(value)}`
}

const MAX_MASK_DIGITS = 15

/**
 * Máscara de entrada numérica no padrão pt-BR, preenchida da direita para a
 * esquerda: digitar "12345" com 2 casas resulta em "123,45".
 */
export function maskDecimalInput(raw: string, decimals: number): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_MASK_DIGITS)
  if (!digits) return ''

  const padded = digits.padStart(decimals + 1, '0')
  const integer = padded.slice(0, padded.length - decimals)
  const fraction = padded.slice(padded.length - decimals)
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return decimals > 0 ? `${grouped},${fraction}` : grouped
}

/** Converte um número para o formato da máscara (ex.: 1.5 com 2 casas → "1,50"). */
export function toMaskedDecimal(value: number, decimals: number): string {
  if (!Number.isFinite(value) || value <= 0) return ''
  return maskDecimalInput(value.toFixed(decimals), decimals)
}

/** Lê tanto valores mascarados ("1.234,56") quanto números simples ("1234.56"). */
export function parseDecimalInput(value: string): number {
  const trimmed = value.trim()
  if (!trimmed) return Number.NaN
  if (trimmed.includes(',')) {
    return Number(trimmed.replace(/\./g, '').replace(',', '.'))
  }
  return Number(trimmed)
}
