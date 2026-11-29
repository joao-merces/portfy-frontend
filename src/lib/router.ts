import { useSyncExternalStore } from 'react'

export type Tab = 'overview' | 'dividends' | 'assets' | 'movements' | 'transfer'
export type SettingsSection = 'account' | 'personalization'
export type Route =
  | { name: 'landing' }
  | { name: 'login' }
  | { name: 'register' }
  | { name: 'dashboard'; tab: Tab }
  | { name: 'settings'; section: SettingsSection }

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function getSnapshot(): string {
  return window.location.hash
}

export function useHash(): string {
  return useSyncExternalStore(subscribe, getSnapshot, () => '#/')
}

export function navigate(path: string): void {
  window.location.hash = path
}

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').replace(/\/$/, '')

  if (path === 'login') return { name: 'login' }
  if (path === 'register') return { name: 'register' }
  if (path === 'dashboard') return { name: 'dashboard', tab: 'overview' }
  if (path === 'dashboard/dividendos') return { name: 'dashboard', tab: 'dividends' }
  if (path === 'dashboard/ativos') return { name: 'dashboard', tab: 'assets' }
  if (path === 'dashboard/movimentacoes') return { name: 'dashboard', tab: 'movements' }
  if (path === 'dashboard/importar') return { name: 'dashboard', tab: 'transfer' }
  if (path === 'configuracoes' || path === 'configuracoes/conta') {
    return { name: 'settings', section: 'account' }
  }
  if (path === 'configuracoes/personalizacao') {
    return { name: 'settings', section: 'personalization' }
  }

  return { name: 'landing' }
}

export function tabHref(tab: Tab): string {
  if (tab === 'dividends') return '#/dashboard/dividendos'
  if (tab === 'assets') return '#/dashboard/ativos'
  if (tab === 'movements') return '#/dashboard/movimentacoes'
  if (tab === 'transfer') return '#/dashboard/importar'
  return '#/dashboard'
}

export function settingsHref(section: SettingsSection = 'account'): string {
  if (section === 'personalization') return '#/configuracoes/personalizacao'
  return '#/configuracoes/conta'
}
