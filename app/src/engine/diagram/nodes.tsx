import { Handle, Position, type NodeProps, type NodeTypes } from '@xyflow/react'
import {
  Boxes,
  Cloud,
  Cpu,
  Database,
  Globe,
  HardDrive,
  Layers,
  Laptop,
  ListOrdered,
  MapPin,
  MessageSquareText,
  Network,
  Plus,
  Radio,
  Server,
  Smartphone,
  Split,
  Workflow,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { DNode } from '../../content/schema/diagram'
import type { FlowNode } from './layout'

const blockKinds = {
  client: { icon: Laptop, top: 'fill-panel-2', side: 'fill-page', ink: 'text-ink' },
  mobile: { icon: Smartphone, top: 'fill-panel-2', side: 'fill-page', ink: 'text-ink' },
  server: { icon: Server, top: 'fill-sky', side: 'fill-sky', ink: 'text-ink' },
  dns: { icon: Globe, top: 'fill-amber-2', side: 'fill-amber-2', ink: 'text-ink' },
  loadbalancer: { icon: Network, top: 'fill-lavender', side: 'fill-lavender', ink: 'text-ink' },
  cache: { icon: Zap, top: 'fill-amber-2', side: 'fill-amber-2', ink: 'text-ink' },
  database: { icon: Database, top: 'fill-sky', side: 'fill-sky', ink: 'text-ink' },
  replica: { icon: Layers, top: 'fill-sky', side: 'fill-sky', ink: 'text-ink' },
  shard: { icon: Split, top: 'fill-sky', side: 'fill-sky', ink: 'text-ink' },
  queue: { icon: ListOrdered, top: 'fill-lavender', side: 'fill-lavender', ink: 'text-ink' },
  topic: { icon: Radio, top: 'fill-lavender', side: 'fill-lavender', ink: 'text-ink' },
  worker: { icon: Cpu, top: 'fill-good', side: 'fill-accent', ink: 'text-accent-ink' },
  cdn: { icon: Cloud, top: 'fill-sky', side: 'fill-sky', ink: 'text-ink' },
  storage: { icon: HardDrive, top: 'fill-lavender', side: 'fill-lavender', ink: 'text-ink' },
  gateway: { icon: Workflow, top: 'fill-good', side: 'fill-accent', ink: 'text-accent-ink' },
  service: { icon: Boxes, top: 'fill-good', side: 'fill-accent', ink: 'text-accent-ink' },
  user: { icon: MapPin, top: 'fill-panel-2', side: 'fill-page', ink: 'text-ink' },
} satisfies Record<
  Exclude<DNode['kind'], 'region' | 'note'>,
  {
    icon: LucideIcon
    top: string
    side: string
    ink: string
  }
>

const pill =
  'max-w-full rounded-pill border-[1.5px] border-line bg-panel-2 px-2 font-semibold text-ink shadow-hard'
const states = {
  idle: '',
  active: '',
  new: 'diagram-node-enter',
  failed: 'diagram-node-shake',
  slow: 'diagram-node-slow',
  dimmed: 'opacity-40',
} satisfies Record<DNode['state'], string>

function NodeHandles() {
  return (
    <>
      <Handle type="target" position={Position.Left} className="opacity-0" />
      <Handle type="source" position={Position.Right} className="opacity-0" />
    </>
  )
}

function Status({ state }: { state: DNode['state'] }) {
  if (state !== 'new' && state !== 'failed') return null
  const Icon = state === 'new' ? Plus : X
  return (
    <span
      aria-hidden="true"
      className={`grid size-5 shrink-0 place-items-center rounded-full border border-line ${state === 'new' ? 'bg-accent text-accent-ink' : 'bg-bad text-ink'}`}
    >
      <Icon size={13} strokeWidth={2.5} />
    </span>
  )
}

function IsometricNode({ data }: NodeProps<FlowNode>) {
  if (data.kind === 'region' || data.kind === 'note') return null
  const { icon: Icon, top, side, ink } = blockKinds[data.kind]
  const glow = data.state === 'slow' ? 'stroke-amber' : 'stroke-accent-strong'
  const highlighted = data.state === 'active' || data.state === 'new' || data.state === 'slow'
  const failed = data.state === 'failed'
  const low = data.kind === 'client' || data.kind === 'mobile' || data.kind === 'user'

  return (
    <>
      <NodeHandles />
      <div data-state={data.state} className={`relative size-full font-mono ${states[data.state]}`}>
        {data.badge && (
          <span
            className={`${pill} absolute top-0 left-1/2 -translate-x-1/2 truncate py-0.5 text-[11px]`}
            title={data.badge}
          >
            {data.badge}
          </span>
        )}
        <svg
          className="absolute top-5 left-1/2 h-[108px] w-[140px] -translate-x-1/2 overflow-visible"
          viewBox="0 0 140 108"
          aria-hidden="true"
        >
          <ellipse cx="70" cy="91" rx="46" ry="10" className="fill-ink/20 blur-[4px]" />
          {highlighted && (
            <path
              d="M 4 75 Q 2 72 7 69 L 65 39 Q 70 37 75 39 L 133 69 Q 138 72 136 75 L 75 106 Q 70 109 65 106 Z"
              className={`fill-none stroke-2 ${glow}`}
            />
          )}
          <g transform={low ? 'translate(0 12) scale(1 .85)' : undefined}>
            <path
              d="M 9 57 L 70 83 L 131 57 V 72 Q 131 77 126 80 L 75 105 Q 70 108 65 105 L 14 80 Q 9 77 9 72 Z"
              className={`stroke-line stroke-[1.5] ${failed ? 'fill-bad' : side}`}
            />
            <path
              d="M 70 83 L 131 57 V 72 Q 131 77 126 80 L 75 105 Q 72 107 70 106 Z"
              className="fill-ink/10"
            />
            <path
              d="M 14 52 L 65 27 Q 70 24 75 27 L 126 52 Q 136 57 126 62 L 75 88 Q 70 91 65 88 L 14 62 Q 4 57 14 52 Z"
              className={`stroke-line stroke-[1.5] ${failed ? 'fill-warn' : top}`}
            />
          </g>
          <g transform="translate(7 0) skewX(-9)" className={ink}>
            <Icon x={47} y={low ? 18 : 10} width={48} height={50} strokeWidth={1.6} />
          </g>
        </svg>
        <div className="absolute top-8 right-2">
          <Status state={data.state} />
        </div>
        <div className="absolute inset-x-1 top-[119px] flex flex-col items-center gap-1 text-center">
          <div className={`${pill} min-w-0 py-0.5 text-[12px] leading-tight${failed ? ' bg-bad' : ''}`}>
            <div className="truncate" title={data.label}>
              {data.label}
            </div>
            {data.sub && (
              <div className="truncate text-[10px] font-normal text-ink-2" title={data.sub}>
                {data.sub}
              </div>
            )}
          </div>
          {data.tag && (
            <span className={`${pill} truncate text-[10px]`} title={data.tag}>
              {data.tag}
            </span>
          )}
        </div>
      </div>
    </>
  )
}

function RegionNode({ data }: NodeProps<FlowNode>) {
  const border = {
    idle: 'border-line/40',
    active: 'border-accent-strong ring-2 ring-accent-strong/40',
    new: 'border-accent-strong',
    failed: 'border-bad',
    slow: 'border-amber',
    dimmed: 'border-line/40',
  }[data.state]
  return (
    <>
      <NodeHandles />
      <div
        data-state={data.state}
        className={`size-full rounded-card border-2 border-dashed p-2 font-mono ${data.state === 'failed' ? 'bg-bad/20' : 'bg-panel/35'} ${border} ${states[data.state]}`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`${pill} text-[11px]`}>{data.label}</span>
          <Status state={data.state} />
          {data.sub && <span className="text-[10px] text-ink-2">{data.sub}</span>}
          {data.badge && <span className={`${pill} text-[10px]`}>{data.badge}</span>}
        </div>
        {data.tag && <span className={`${pill} absolute right-2 bottom-2 text-[10px]`}>{data.tag}</span>}
      </div>
    </>
  )
}

function NoteNode({ data }: NodeProps<FlowNode>) {
  const border = {
    idle: '',
    active: 'ring-2 ring-accent-strong',
    new: 'ring-2 ring-accent-strong/50',
    failed: 'bg-bad',
    slow: 'ring-2 ring-amber',
    dimmed: '',
  }[data.state]
  return (
    <>
      <NodeHandles />
      <div
        data-state={data.state}
        className={`flex h-full flex-col items-center justify-center gap-1 font-mono ${states[data.state]}`}
      >
        {data.badge && <span className={`${pill} truncate text-[10px]`}>{data.badge}</span>}
        <div className={`${pill} flex w-full items-center gap-1.5 py-1.5 text-[11px] ${border}`}>
          <MessageSquareText size={14} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 wrap-break-word">
            {data.label}
            {data.sub && <span className="block text-[10px] font-normal text-ink-2">{data.sub}</span>}
          </span>
          <Status state={data.state} />
        </div>
        {data.tag && <span className={`${pill} truncate text-[10px]`}>{data.tag}</span>}
      </div>
    </>
  )
}

export const nodeTypes = {
  ...Object.fromEntries(Object.keys(blockKinds).map((kind) => [kind, IsometricNode])),
  region: RegionNode,
  note: NoteNode,
} satisfies NodeTypes
