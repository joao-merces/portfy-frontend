import type { RefObject } from 'react'
import { describeError } from './errors'
import { revealFieldError } from './motion'

export type FormNotify = (message: string, tone?: 'success' | 'error') => void

export interface FormErrorFeedback {
  notify: FormNotify
  setErrors?: (errors: Record<string, string>) => void
  root?: RefObject<HTMLElement | null>
}

export function showFormError(
  cause: unknown,
  feedback: FormErrorFeedback,
  field?: string,
): void {
  const detail = describeError(cause)
  const message = field
    ? cause instanceof Error
      ? cause.message
      : detail.message
    : detail.message
  const target = field ?? detail.field

  feedback.setErrors?.({ [target ?? 'form']: message })
  feedback.notify(message, 'error')

  if (!target) return

  window.requestAnimationFrame(() => {
    revealFieldError(target, feedback.root?.current ?? document)
  })
}
