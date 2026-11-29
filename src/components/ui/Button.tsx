import type { ButtonHTMLAttributes } from 'react'
import { buttonClass } from './buttonClass'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'quiet'
  block?: boolean
  small?: boolean
}

export function Button({ variant = 'primary', block = false, small = false, className = '', ...props }: ButtonProps) {
  const extras = [block ? 'button--block' : '', small ? 'button--small' : '', className]
    .filter(Boolean)
    .join(' ')

  return <button type="button" className={buttonClass(variant, extras)} {...props} />
}
