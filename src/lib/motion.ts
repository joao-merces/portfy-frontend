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
