import { getToken } from './api'

export function accountEmail(): string {
  const token = getToken()
  if (!token) return ''

  try {
    const segment = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(segment)) as { email?: unknown }
    return typeof payload.email === 'string' ? payload.email : ''
  } catch {
    return ''
  }
}
