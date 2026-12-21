import { useSyncExternalStore } from 'react'

export type Tab = 'overview' | 'positions' | 'performance' | 'dividends' | 'assets' | 'ranking' | 'movements' | 'transfer'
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

const TAB_PATHS: Readonly<Record<Tab, string>> = {
  overview: 'dashboard',
  positions: 'dashboard/positions',
  performance: 'dashboard/performance',
  dividends: 'dashboard/income',
  assets: 'dashboard/assets',
  ranking: 'dashboard/ranking',
  movements: 'dashboard/transactions',
  transfer: 'dashboard/import',
}

const SETTINGS_PATHS: Readonly<Record<SettingsSection, string>> = {
  account: 'settings/account',
  personalization: 'settings/personalization',
}

// Endereços antigos, em português, continuam abrindo a mesma tela.
const LEGACY_PATHS: Readonly<Record<string, Route>> = {
  'dashboard/posicoes': { name: 'dashboard', tab: 'positions' },
  'dashboard/rentabilidade': { name: 'dashboard', tab: 'performance' },
  'dashboard/recebiveis': { name: 'dashboard', tab: 'dividends' },
  'dashboard/dividendos': { name: 'dashboard', tab: 'dividends' },
  'dashboard/ativos': { name: 'dashboard', tab: 'assets' },
  'dashboard/ranking': { name: 'dashboard', tab: 'ranking' },
  'dashboard/movimentacoes': { name: 'dashboard', tab: 'movements' },
  'dashboard/importar': { name: 'dashboard', tab: 'transfer' },
  configuracoes: { name: 'settings', section: 'account' },
  'configuracoes/conta': { name: 'settings', section: 'account' },
  'configuracoes/personalizacao': { name: 'settings', section: 'personalization' },
}

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').replace(/\/$/, '')

  if (path === 'login') return { name: 'login' }
  if (path === 'register') return { name: 'register' }
  if (path === 'settings') return { name: 'settings', section: 'account' }

  for (const [tab, tabPath] of Object.entries(TAB_PATHS) as [Tab, string][]) {
    if (path === tabPath) return { name: 'dashboard', tab }
  }
  for (const [section, sectionPath] of Object.entries(SETTINGS_PATHS) as [SettingsSection, string][]) {
    if (path === sectionPath) return { name: 'settings', section }
  }

  return LEGACY_PATHS[path] ?? { name: 'landing' }
}

export function tabHref(tab: Tab): string {
  return `#/${TAB_PATHS[tab]}`
}

export function settingsHref(section: SettingsSection = 'account'): string {
  return `#/${SETTINGS_PATHS[section]}`
}
