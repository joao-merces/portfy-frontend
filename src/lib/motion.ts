export function revealFieldError(field: string, root: ParentNode = document): void {
  const target = Array.from(root.querySelectorAll<HTMLElement>(`[data-field="${field}"]`))
    .reverse()
    .find((item) => item.getClientRects().length > 0)

  if (!target) return

  target.focus({ preventScroll: true })

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }

  const shakeTarget =
    target.closest('form')?.querySelector<HTMLElement>('button[type="submit"]') ?? target

  shakeTarget.classList.remove('field-shake')
  void shakeTarget.offsetWidth
  shakeTarget.classList.add('field-shake')
  window.clearTimeout(Number(shakeTarget.dataset.shakeTimer ?? 0))
  shakeTarget.dataset.shakeTimer = String(
    window.setTimeout(() => shakeTarget.classList.remove('field-shake'), 500),
  )
}

/*
 * Constantes de movimento para o animejs, as mesmas de styles/tokens.css.
 * Entradas desaceleram (`enter`), saídas aceleram (`exit`), desenhos de linha
 * usam `draw` e loops ambientes, `ambient`.
 */
export const MOTION = {
  /** Retorno de interação: clique, troca de estado. */
  quick: 120,
  /** Elementos que entram ou saem: avisos, painéis, popovers. */
  standard: 240,
  /** Foco maior: modal, barras e fatias de gráfico. */
  slow: 420,
  /** Desenho de uma linha de gráfico. */
  draw: 900,
} as const

export const EASE = {
  enter: 'outCubic',
  exit: 'inQuad',
  draw: 'outCubic',
  emphasis: 'outQuart',
  ambient: 'inOutSine',
} as const

/**
 * Intervalo da cascata para `count` itens: no máximo `step`, e encolhe para
 * a cascata inteira caber em `budget`. Com 36 barras a 55 ms, a última
 * começaria depois de 2 s; assim, nunca passa de meio segundo.
 */
export function cascadeStep(count: number, step: number, budget = 450): number {
  if (count <= 1) return 0
  return Math.min(step, budget / (count - 1))
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
