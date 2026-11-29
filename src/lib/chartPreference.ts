export type ChartType = 'line' | 'bar'

const CHART_TYPE_KEY = 'portfy:evolution-chart'

export function readChartType(): ChartType {
  try {
    const value = window.localStorage.getItem(CHART_TYPE_KEY)
    return value === 'bar' ? 'bar' : 'line'
  } catch {
    return 'line'
  }
}

export function saveChartType(type: ChartType): void {
  try {
    window.localStorage.setItem(CHART_TYPE_KEY, type)
  } catch {
    return
  }
}
