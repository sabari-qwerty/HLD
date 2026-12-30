import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock,
  Cloud,
  Copy,
  Cpu,
  Database,
  File,
  FileText,
  Film,
  Flag,
  Gauge,
  Globe,
  HardDrive,
  Image,
  Layers,
  Network,
  PenTool,
  Search,
  Send,
  Server,
  Sigma,
  Timer,
  TrendingUp,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react'
import { clsx } from 'clsx'
import type { Metric } from '@/content/schema/lesson'

const icons = {
  activity: Activity,
  'arrow-down-to-line': ArrowDownToLine,
  'arrow-up-from-line': ArrowUpFromLine,
  clock: Clock,
  cloud: Cloud,
  copy: Copy,
  cpu: Cpu,
  database: Database,
  download: ArrowDownToLine,
  file: File,
  'file-text': FileText,
  film: Film,
  flag: Flag,
  gauge: Gauge,
  globe: Globe,
  'hard-drive': HardDrive,
  image: Image,
  layers: Layers,
  network: Network,
  'pen-tool': PenTool,
  search: Search,
  send: Send,
  server: Server,
  sigma: Sigma,
  timer: Timer,
  'trending-up': TrendingUp,
  upload: ArrowUpFromLine,
  'user-plus': UserPlus,
  users: Users,
  zap: Zap,
}

export function MetricTiles({ metrics }: { metrics: Metric[] }) {
  if (!metrics.length) return null

  return (
    <dl
      aria-label="Step metrics"
      tabIndex={0}
      className="flex min-w-0 gap-1.5 overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-strong"
    >
      {metrics.map(({ id, label, icon, value, emphasis, illustrative }) => {
        const iconName = icon?.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
        const Icon =
          iconName && (Object.hasOwn(icons, iconName) ? icons[iconName as keyof typeof icons] : Activity)

        return (
          <div
            key={id}
            className={clsx(
              'min-w-[5.5rem] shrink-0 rounded-lg border border-border bg-panel-2 px-2.5 py-1',
              emphasis && 'border-s-[3px] border-s-accent-strong',
            )}
          >
            <dt className="flex items-center gap-1 text-[10px] uppercase tracking-tight text-ink-2">
              {Icon && <Icon aria-hidden="true" className="size-3 shrink-0" />}
              {label}
            </dt>
            <dd className="text-sm font-extrabold">
              <span>{value ?? '—'}</span>
              {value !== null && illustrative && (
                <small className="block text-[9px] leading-tight font-normal text-ink-2">illustrative</small>
              )}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
