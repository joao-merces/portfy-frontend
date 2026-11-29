import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
import { Register } from './pages/Register'
import { Dashboard } from './pages/Dashboard'
import { Settings } from './pages/Settings'
import { parseRoute, useHash } from './lib/router'

export default function App() {
  const route = parseRoute(useHash())

  if (route.name === 'login') return <Login />
  if (route.name === 'register') return <Register />
  if (route.name === 'dashboard') return <Dashboard tab={route.tab} />
  if (route.name === 'settings') return <Settings section={route.section} />

  return <Landing />
}
