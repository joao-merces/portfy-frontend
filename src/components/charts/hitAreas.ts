/**
 * Faixas de hover centradas em cada ponto: cada uma vai do ponto médio com o
 * vizinho anterior até o ponto médio com o próximo, cobrindo de 0 a `width`.
 */
export function hitAreas(xs: number[], width: number): { x: number; width: number }[] {
  return xs.map((x, index) => {
    const start = index === 0 ? 0 : (xs[index - 1] + x) / 2
    const end = index === xs.length - 1 ? width : (x + xs[index + 1]) / 2
    return { x: start, width: Math.max(end - start, 0) }
  })
}
