import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ChartLine,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  FileInput,
  Layers,
  LayoutGrid,
  LogOut,
  Plus,
  Settings,
  TrendingUp,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'

export type IconName =
  | 'overview'
  | 'dividends'
  | 'assets'
  | 'movements'
  | 'wallet'
  | 'plus'
  | 'chevron'
  | 'check'
  | 'close'
  | 'buy'
  | 'sell'
  | 'logout'
  | 'line'
  | 'bar'
  | 'transfer'
  | 'settings'
  | 'clock'
  | 'growth'

const ICONS: Readonly<Record<IconName, LucideIcon>> = {
  overview: LayoutGrid,
  dividends: CircleDollarSign,
  assets: Layers,
  movements: ArrowLeftRight,
  wallet: Wallet,
  plus: Plus,
  chevron: ChevronDown,
  check: Check,
  close: X,
  buy: ArrowDownToLine,
  sell: ArrowUpFromLine,
  logout: LogOut,
  line: ChartLine,
  bar: ChartNoAxesColumn,
  transfer: FileInput,
  settings: Settings,
  clock: Clock3,
  growth: TrendingUp,
}

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const Component = ICONS[name]
  return <Component className="icon" size={size} strokeWidth={1.6} aria-hidden="true" />
}
