import type { SegmentedOption } from './SegmentedControl'

/** Opções de formato dos gráficos que alternam entre linha e barras. */
export const CHART_TYPE_OPTIONS = [
  { value: 'line', label: 'Linha', icon: 'line' },
  { value: 'bar', label: 'Barras', icon: 'bar' },
] as const satisfies readonly SegmentedOption<'line' | 'bar'>[]
