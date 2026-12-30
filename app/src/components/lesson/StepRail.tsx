import { useId } from 'react'
import Markdown from 'markdown-to-jsx'
import { clsx } from 'clsx'
import {
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  Check,
  CircleAlert,
  Keyboard,
  Lightbulb,
  Minus,
  Plus,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import type { Callout, Step } from '@/content/schema/lesson'
import { lessonCard, outlinedControl } from './styles'

const stepKinds = {
  problem: { label: 'Problem', tone: 'bg-warn' },
  naive: { label: 'Naive', tone: 'bg-amber-2' },
  break: { label: 'Breaks', tone: 'bg-bad' },
  technique: { label: 'Technique', tone: 'bg-sky' },
  tradeoff: { label: 'Trade-off', tone: 'bg-lavender' },
  case: { label: 'Case', tone: 'bg-good' },
  recap: { label: 'Recap', tone: 'bg-accent' },
} satisfies Record<Step['kind'], { label: string; tone: string }>

const calloutKinds = {
  'key-idea': { label: 'Key idea', tone: 'border-lavender bg-lavender/55', Icon: Sparkles },
  'good-to-know': { label: 'Good to know', tone: 'border-accent-strong/35 bg-good', Icon: Lightbulb },
  warning: { label: 'Warning', tone: 'border-warn bg-warn/70', Icon: TriangleAlert },
  'anti-pattern': { label: 'Anti-pattern', tone: 'border-bad bg-bad/25', Icon: CircleAlert },
} satisfies Record<Callout['kind'], { label: string; tone: string; Icon: typeof Lightbulb }>

const changeKinds = {
  '+': { label: 'Added:', tone: 'bg-accent', Icon: Plus },
  '-': { label: 'Removed:', tone: 'bg-bad/40', Icon: Minus },
  '~': { label: 'Changed:', tone: 'bg-amber-2', Icon: RefreshCw },
}

const keyStyle = 'rounded-sm border border-border bg-panel-2 px-1'
const markdownOptions = { forceInline: true, disableParsingRawHTML: true }
const prose =
  'leading-relaxed wrap-anywhere [&_a]:underline [&_code]:rounded-sm [&_code]:border [&_code]:border-border [&_code]:bg-page [&_code]:px-1 [&_strong]:font-extrabold'

interface StepRailProps {
  step: Step
  stepIndex: number
  stepCount: number
  nextStep?: Step
  learn: string[]
  furthestStepIndex: number
  onBack: () => void
  onNext: () => void
}

export function StepRail({
  step,
  stepIndex,
  stepCount,
  nextStep,
  learn,
  furthestStepIndex,
  onBack,
  onNext,
}: StepRailProps) {
  const stepHeadingId = useId()
  const learnHeadingId = useId()
  const kind = stepKinds[step.kind]

  return (
    <div className="flex min-w-0 flex-col gap-3 md:h-full">
      <article aria-labelledby={stepHeadingId} className={clsx(lessonCard, 'flex flex-1 flex-col')}>
        <div className="flex-1 space-y-3 px-4 pt-4 pb-5 md:px-3 md:pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold uppercase">
            <p>
              Step {stepIndex + 1} / {stepCount}
            </p>
            <span
              className={clsx(
                'rounded-full border-[1.5px] border-line px-2 py-0.5 text-[10px] shadow-hard',
                kind.tone,
              )}
            >
              {kind.label}
            </span>
          </div>
          <h2
            id={stepHeadingId}
            aria-live="polite"
            className="text-xl font-extrabold leading-tight wrap-anywhere md:text-lg"
          >
            {step.title}
          </h2>
          {step.body.map((paragraph, index) => (
            <p key={index} className={clsx(prose, 'text-[13px] md:text-xs')}>
              <Markdown options={markdownOptions}>{paragraph}</Markdown>
            </p>
          ))}
          {step.callouts.map((callout, index) => {
            const { label, tone, Icon } = calloutKinds[callout.kind]
            return (
              <div
                key={index}
                className={clsx('flex items-start gap-2.5 rounded-xl border p-3 md:p-2.5', tone)}
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-line bg-panel/35 md:size-6">
                  <Icon aria-hidden="true" className="size-4 md:size-3.5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[10px] font-extrabold tracking-wide uppercase">
                    {callout.title ?? label}
                  </h3>
                  <p className={clsx(prose, 'mt-0.5 text-[13px] md:text-xs')}>
                    <Markdown options={markdownOptions}>{callout.body}</Markdown>
                  </p>
                </div>
              </div>
            )
          })}
          {step.whatChanged.length > 0 && (
            <section>
              <h3 className="mb-2 text-[11px] font-semibold tracking-wide text-ink-2 uppercase">
                What changed
              </h3>
              <ul className="space-y-1.5">
                {step.whatChanged.map((change, index) => {
                  const prefix = change.match(/^([+\-−~])\s+/)
                  const symbol = prefix?.[1].replace('−', '-') ?? '+'
                  const { label, tone, Icon } = changeKinds[symbol as keyof typeof changeKinds]
                  return (
                    <li key={index} className="flex items-start gap-2 text-xs wrap-anywhere">
                      <span
                        className={clsx('mt-0.5 grid size-3.5 shrink-0 place-items-center rounded-sm', tone)}
                      >
                        <Icon aria-hidden="true" className="size-2.5" />
                      </span>
                      <span className="sr-only">{label} </span>
                      <span>
                        <Markdown options={markdownOptions}>
                          {prefix ? change.slice(prefix[0].length) : change}
                        </Markdown>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
        <footer className="sticky bottom-0 z-10 border-t border-border bg-page px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:rounded-b-card md:border-0 md:bg-transparent md:pt-0">
          <nav aria-label="Step navigation" className="flex gap-2.5">
            <button
              type="button"
              onClick={onBack}
              disabled={stepIndex === 0}
              aria-keyshortcuts="ArrowLeft"
              className={clsx(
                outlinedControl,
                'min-h-9 shrink-0 justify-center bg-panel-2 px-3 hover:bg-page py-1.5 text-xs md:min-h-8 md:px-2.5',
              )}
            >
              <ArrowLeft aria-hidden="true" className="size-3.5 shrink-0" /> Back
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!nextStep}
              aria-keyshortcuts="ArrowRight"
              className={clsx(
                outlinedControl,
                'min-h-9 flex-1 justify-between bg-accent px-3 py-1.5 text-xs font-extrabold hover:bg-accent/75 md:min-h-8 md:px-2.5',
              )}
            >
              <span className="text-start wrap-anywhere">
                {nextStep ? `Next: ${nextStep.short}` : 'Next'}
              </span>
              <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
            </button>
          </nav>
          <p className="mt-2 hidden flex-wrap items-center justify-center gap-1 text-[9px] text-ink-2 md:flex">
            <Keyboard aria-hidden="true" className="size-3" />
            <kbd className={keyStyle}>←</kbd> <kbd className={keyStyle}>→</kbd> step
            <span aria-hidden="true">·</span> <kbd className={keyStyle}>R</kbd> replay
            <span aria-hidden="true">·</span> <kbd className={keyStyle}>Space</kbd> pause
          </p>
        </footer>
      </article>

      <section aria-labelledby={learnHeadingId} className={clsx(lessonCard, 'p-3')}>
        <h2 id={learnHeadingId} className="mb-2.5 text-xs font-extrabold uppercase">
          You'll learn
        </h2>
        <ul className="space-y-2">
          {learn.map((goal, index) => {
            // Objectives have no step IDs. Spread them from the second step through the recap.
            const milestone = 1 + Math.round((index * (stepCount - 2)) / Math.max(learn.length - 1, 1))
            const reached = furthestStepIndex >= milestone
            return (
              <li
                key={index}
                className={clsx(
                  'flex items-start gap-2 text-xs leading-snug wrap-anywhere',
                  !reached && 'text-ink-2',
                )}
              >
                <span
                  aria-hidden="true"
                  className={clsx(
                    'mt-px grid size-3.5 shrink-0 place-items-center rounded-xs border',
                    reached ? 'border-accent-ink bg-accent' : 'border-ink-2/70 bg-panel-2',
                  )}
                >
                  {reached && <Check className="size-3" />}
                </span>
                <span className="sr-only">{reached ? 'Reached:' : 'Upcoming:'} </span>
                <span>{goal}</span>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
