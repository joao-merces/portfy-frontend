import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { currentTheme, toggleTheme } from '../../lib/theme'

export function ThemeToggle() {
  const [theme, setTheme] = useState(currentTheme)

  function handleClick() {
    setTheme(toggleTheme())
  }

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={handleClick}
      aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
      title={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
    >
      {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      <span>{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span>
    </button>
  )
}
