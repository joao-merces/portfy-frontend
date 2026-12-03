function niceStep(raw: number): number {
  const exponent = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / exponent
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  return nice * exponent
}

/** Centro da faixa `index` quando o eixo X é dividido em `count` faixas iguais. */
export function slotCenter(index: number, count: number, width: number): number {
  const slot = width / Math.max(count, 1)
  return slot * index + slot / 2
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

/**
 * Escala que cruza o zero: vai de `-maxBelow` a `maxAbove` com o mesmo passo
 * "redondo" dos dois lados, para o zero cair numa linha de grade.
 */
export function divergingScale(
  maxAbove: number,
  maxBelow: number,
  segments = 4,
): { min: number; max: number; ticks: number[] } {
  const above = maxAbove > 0 && Number.isFinite(maxAbove) ? maxAbove : 0
  const below = maxBelow > 0 && Number.isFinite(maxBelow) ? maxBelow : 0
  const span = above + below || 1
  const step = niceStep(span / segments)
  const max = Math.max(Math.ceil(above / step - 1e-9), above > 0 || below === 0 ? 1 : 0) * step
  const min = -Math.ceil(below / step - 1e-9) * step
  const ticks: number[] = []
  for (let value = min; value <= max + step / 2; value += step) {
    ticks.push(Number(value.toPrecision(12)))
  }
  return { min, max, ticks }
}
