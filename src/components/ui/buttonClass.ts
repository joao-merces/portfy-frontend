export function buttonClass(variant: 'primary' | 'quiet' = 'primary', extra = ''): string {
  return ['button', variant === 'quiet' ? 'button--quiet' : '', extra].filter(Boolean).join(' ')
}
