import { animate } from 'animejs'

export function revealFieldError(field: string, root: ParentNode = document): void {
  const target = root.querySelector<HTMLElement>(`[data-field="${field}"]`)
  if (!target) return

  target.focus({ preventScroll: true })

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }

  animate(target, {
    translateX: [0, -7, 6, -4, 3, 0],
    duration: 420,
    ease: 'inOutQuad',
  })
}
