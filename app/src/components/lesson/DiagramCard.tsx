import { useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { clsx } from 'clsx'
import { Maximize2, Minimize2, Network, Pause, Play, RotateCcw } from 'lucide-react'
import type { Step } from '@/content/schema/lesson'
import { MetricTiles } from './MetricTiles'
import { outlinedControl } from './styles'

const edgeStyles = {
  request: 'bg-req',
  response: 'bg-res',
  handshake: 'border-accent-strong bg-hs',
  replication: 'bg-repl',
  async: 'bg-async',
  error: 'bg-bad',
} satisfies Record<Step['scene']['legend'][number], string>

const surface = 'relative isolate overflow-hidden border border-border bg-canvas'
const grid =
  'before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:opacity-80 before:[mask-image:radial-gradient(ellipse_at_center,var(--color-grid)_12%,transparent_92%)] before:content-[""] before:[background-image:repeating-linear-gradient(28deg,transparent_0_13px,var(--color-grid)_13px_14px),repeating-linear-gradient(-28deg,transparent_0_13px,var(--color-grid)_13px_14px)]'
const control = clsx(
  outlinedControl,
  'min-h-8 min-w-8 shrink-0 justify-center bg-panel-2 hover:bg-page px-1.5 py-1 text-[10px] lg:min-h-7 lg:px-2',
)

interface PlaybackControls {
  paused: boolean
  onReplay: () => void
  onTogglePause: () => void
}

interface DiagramCardProps extends PlaybackControls {
  step: Step
  renderDiagram?: () => ReactNode
}

function PlaybackButtons({ paused, onReplay, onTogglePause }: PlaybackControls) {
  const PauseIcon = paused ? Play : Pause
  return (
    <>
      <button
        type="button"
        className={control}
        aria-label="Replay step"
        aria-keyshortcuts="R"
        onClick={onReplay}
      >
        <RotateCcw aria-hidden="true" className="size-3.5" />
        <span className="hidden lg:inline">Replay step</span>
      </button>
      <button
        type="button"
        className={control}
        aria-keyshortcuts="Space"
        aria-label={paused ? 'Resume' : 'Pause'}
        onClick={onTogglePause}
      >
        <PauseIcon aria-hidden="true" className="size-3.5" />
        <span className="hidden lg:inline">{paused ? 'Resume' : 'Pause'}</span>
      </button>
    </>
  )
}

function Legend({ styles }: { styles: Step['scene']['legend'] }) {
  if (!styles.length) return null

  return (
    <ul
      aria-label="Diagram legend"
      className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px] text-ink-2 md:gap-x-2.5"
    >
      {[...new Set(styles)].map((style) => (
        <li key={style} className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className={clsx('size-2 shrink-0 rounded-full border border-line', edgeStyles[style])}
          />
          {style}
        </li>
      ))}
    </ul>
  )
}

export function DiagramCard({ step, renderDiagram, paused, onReplay, onTogglePause }: DiagramCardProps) {
  const [expanded, setExpanded] = useState(false)
  const diagram = renderDiagram ? (
    renderDiagram()
  ) : (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-ink-2">
      <span className="grid size-14 place-items-center rounded-card border border-border bg-panel-2 shadow-hard">
        <Network aria-hidden="true" className="size-7" />
      </span>
      <p>{step.scene.caption ?? 'Diagram preview'}</p>
    </div>
  )

  return (
    <Dialog.Root open={expanded} onOpenChange={setExpanded}>
      <div
        className={clsx(
          surface,
          grid,
          'grid h-[302px] grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] gap-x-2 gap-y-2 rounded-xl p-2.5 md:h-[clamp(24rem,65dvh,38rem)]',
        )}
      >
        <div className="col-span-2 col-start-1 row-start-1 min-w-0 md:col-span-1">
          <MetricTiles metrics={step.metrics} />
        </div>
        <div className="col-span-2 col-start-1 row-start-2 min-h-0 min-w-0">{!expanded && diagram}</div>
        <div className="col-start-1 row-start-3 flex min-w-0 items-center md:col-span-2">
          <Legend styles={step.scene.legend} />
        </div>
        <div className="col-start-2 row-start-3 flex items-start justify-self-end gap-1.5 md:row-start-1">
          <PlaybackButtons paused={paused} onReplay={onReplay} onTogglePause={onTogglePause} />
          <Dialog.Trigger aria-label="Expand diagram" className={clsx(control, 'md:hidden')}>
            <Maximize2 aria-hidden="true" className="size-3.5" />
          </Dialog.Trigger>
        </div>
      </div>

      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          data-lesson-diagram
          className={clsx(surface, grid, 'fixed inset-0 z-50 flex flex-col gap-3 p-4')}
        >
          <Dialog.Title className="sr-only">Lesson diagram</Dialog.Title>
          <div className="min-h-0 flex-1">{expanded && diagram}</div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Legend styles={step.scene.legend} />
            <div className="flex gap-2">
              <PlaybackButtons paused={paused} onReplay={onReplay} onTogglePause={onTogglePause} />
              <Dialog.Close aria-label="Close full screen diagram" className={control}>
                <Minimize2 aria-hidden="true" className="size-3.5" />
              </Dialog.Close>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
