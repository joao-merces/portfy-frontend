export type UiMode = 'flat' | 'cards'

const UI_MODE_KEY = 'portfy:ui-mode'

function storedUiMode(): UiMode | null {
  try {
    const value = window.localStorage.getItem(UI_MODE_KEY)
    return value === 'flat' || value === 'cards' ? value : null
  } catch {
    return null
  }
}

export function initUiMode(): void {
  document.documentElement.dataset.ui = storedUiMode() ?? 'cards'
}

export function currentUiMode(): UiMode {
  return document.documentElement.dataset.ui === 'flat' ? 'flat' : 'cards'
}

export function setUiMode(mode: UiMode): void {
  document.documentElement.dataset.ui = mode
  try {
    window.localStorage.setItem(UI_MODE_KEY, mode)
  } catch {
    return
  }
}
