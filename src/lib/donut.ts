import { formatAssetName } from './format'
import type { DonutGroup } from '../components/charts/AllocationDonut'

/** Fatias que cabem numa rosca legível; o resto vira "Outros". */
const MAX_SLICES = 7

/**
 * Agrupa por ativo os itens de uma classe, para a rosca mostrar cada ativo.
 * Itens do mesmo ativo (em carteiras ou pagamentos diferentes) são somados.
 */
export function donutByAsset(
  items: readonly { symbol: string; assetType: string; value: number }[],
  assetType: string,
): DonutGroup[] {
  const totals = new Map<string, number>()
  for (const item of items) {
    if (item.assetType !== assetType || item.value <= 0) continue
    const symbol = formatAssetName(item.symbol)
    totals.set(symbol, (totals.get(symbol) ?? 0) + item.value)
  }

  const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1])
  const visible = sorted.length > MAX_SLICES ? sorted.slice(0, MAX_SLICES - 1) : sorted
  const rest = sorted.slice(visible.length)
  const groups = visible.map(([symbol, total]) => ({
    type: symbol,
    label: symbol,
    total: Math.round(total * 100) / 100,
  }))
  if (rest.length > 0) {
    groups.push({
      type: '__others',
      label: `Outros (${rest.length})`,
      total: Math.round(rest.reduce((sum, [, total]) => sum + total, 0) * 100) / 100,
    })
  }
  return groups
}
