function niceStep(raw: number): number {
  const exponent = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / exponent
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  return nice * exponent
}

/** Escala de 0 até um teto "redondo", com `segments` divisões aproximadas. */
export function niceScale(maxValue: number, segments = 4): { max: number; ticks: number[] } {
  const safeMax = maxValue > 0 && Number.isFinite(maxValue) ? maxValue : 1
  const step = niceStep(safeMax / segments)
  const max = Math.ceil(safeMax / step - 1e-9) * step
  const ticks: number[] = []
  for (let value = 0; value <= max + step / 2; value += step) {
    ticks.push(Number(value.toPrecision(12)))
  }
  return { max, ticks }
}
