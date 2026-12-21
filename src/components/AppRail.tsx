import { buttonClass, Icon, Logo, ThemeToggle } from './ui'
import type { IconName } from './ui'
import { clearToken } from '../lib/api'
import { accountEmail } from '../lib/auth'
import { navigate, settingsHref, tabHref } from '../lib/router'
import type { Tab } from '../lib/router'

const NAV_ITEMS: readonly { tab: Tab; label: string; icon: IconName }[] = [
  { tab: 'overview', label: 'Visão geral', icon: 'overview' },
  { tab: 'positions', label: 'Posições', icon: 'positions' },
  { tab: 'performance', label: 'Rentabilidade', icon: 'performance' },
  { tab: 'dividends', label: 'Recebíveis', icon: 'dividends' },
  { tab: 'assets', label: 'Ativos', icon: 'assets' },
  { tab: 'ranking', label: 'Ranking', icon: 'performance' },
  { tab: 'movements', label: 'Movimentações', icon: 'movements' },
  { tab: 'transfer', label: 'Importar e exportar', icon: 'transfer' },
]

export function AppRail({ active }: { active: Tab | 'settings' }) {
  function handleLogout() {
    clearToken()
    navigate('/')
  }

  return (
    <aside className="rail">
      <div className="rail-brand">
        <Logo href="#/dashboard" />
      </div>

      <nav className="rail-nav" aria-label="Seções da carteira">
        {NAV_ITEMS.map((item) => (
          <a
            key={item.tab}
            className="rail-link"
            href={tabHref(item.tab)}
            aria-current={active === item.tab ? 'page' : undefined}
          >
            <Icon name={item.icon} />
            {item.label}
          </a>
        ))}
      </nav>

      <div className="rail-foot">
        <a
          className="rail-link rail-link--settings"
          href={settingsHref()}
          aria-current={active === 'settings' ? 'page' : undefined}
        >
          <Icon name="settings" />
          Configurações
        </a>
        <ThemeToggle />
        <div className="account">
          <span className="account-label">Conta conectada</span>
          <span className="account-name" title={accountEmail()}>
            {accountEmail() || 'Sua conta'}
          </span>
          <button type="button" className={buttonClass('quiet', 'button--small')} onClick={handleLogout}>
            <Icon name="logout" />
            Sair
          </button>
        </div>
      </div>
    </aside>
  )
}
