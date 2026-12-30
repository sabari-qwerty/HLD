import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { clsx } from 'clsx'
import { Clock, ListOrdered, Signal } from 'lucide-react'
import { useHotkeys } from 'react-hotkeys-hook'
import { useStore } from 'zustand'
import type { DiagramScene } from '@/content/schema/diagram'
import type { Lesson, Step } from '@/content/schema/lesson'
import { clampStepIndex, createStepPlayer } from '@/engine/player'
import { DiagramCard } from './DiagramCard'
import { DiagramPlaybackContext } from './diagramPlayback'
import { Stepper } from './Stepper'
import { StepRail } from './StepRail'
import { lessonCard } from './styles'

export interface LessonPlayerProps {
  lesson: Lesson
  renderDiagram?: (scene: DiagramScene, step: Step) => ReactNode
  /** Current zero-based step for controlled routing. Omit to let the player navigate locally. */
  stepIndex?: number
  /** Reports the requested zero-based step. */
  onStepChange?: (stepIndex: number) => void
  breadcrumb?: ReactNode
  /** Places the same player in an app shell that owns the main column and right rail. */
  renderLayout?: (slots: { main: ReactNode; rail: ReactNode }) => ReactNode
}

const chip =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-line px-2.5 py-0.5 text-[11px] font-extrabold shadow-hard'
const iconSize = 'size-3.5'

function hotkeyEnabled(event: KeyboardEvent) {
  if (event.repeat || event.defaultPrevented) return false
  if (!(event.target instanceof Element)) return true
  if (event.target.closest('[role="dialog"]:not([data-lesson-diagram]), [role="menu"], [role="listbox"]'))
    return false

  // Space also activates focused controls using their native keyboard behavior.
  return (
    event.code !== 'Space' ||
    !event.target.closest('button, a[href], summary, [role="button"], [role="checkbox"]')
  )
}

const hotkeyOptions = {
  ignoreEventWhen: (event: KeyboardEvent) => !hotkeyEnabled(event),
  preventDefault: true,
}

export function LessonPlayer(props: LessonPlayerProps) {
  return <LessonSession key={`${props.lesson.slug}:${props.lesson.steps.length}`} {...props} />
}

function LessonSession({
  lesson,
  renderDiagram,
  stepIndex: controlledStep,
  onStepChange,
  breadcrumb,
  renderLayout,
}: LessonPlayerProps) {
  const { steps } = lesson
  const [store] = useState(() => createStepPlayer(steps.length, controlledStep))
  const { stepIndex, furthestStepIndex, paused, replayKey, goToStep, togglePause, replay } = useStore(store)
  const index = controlledStep === undefined ? stepIndex : clampStepIndex(controlledStep, steps.length)
  const step = steps[index]

  useLayoutEffect(() => {
    if (controlledStep !== undefined) goToStep(index)
  }, [controlledStep, goToStep, index])

  const selectStep = (requested: number) => {
    const next = clampStepIndex(requested, steps.length)
    if (next === index) return

    if (controlledStep === undefined) goToStep(next)
    onStepChange?.(next)
  }
  const back = () => selectStep(index - 1)
  const next = () => selectStep(index + 1)

  useHotkeys('left', back, hotkeyOptions, [index, steps.length, controlledStep, onStepChange])
  useHotkeys('right', next, hotkeyOptions, [index, steps.length, controlledStep, onStepChange])
  useHotkeys('r', replay, hotkeyOptions, [replay])
  useHotkeys('space', togglePause, hotkeyOptions, [togglePause])

  const playback = useMemo(() => ({ paused, replayKey }), [paused, replayKey])
  const main = (
    <section className={clsx(lessonCard, 'min-w-0 space-y-3 p-2.5 md:p-3.5')}>
      <header className="space-y-2 px-1 md:space-y-1">
        {breadcrumb && <div className="text-xs font-semibold text-ink-2">{breadcrumb}</div>}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <h1 className="text-[25px] font-extrabold leading-[1.08] wrap-anywhere md:text-[28px]">
            {lesson.title}
          </h1>
          <ul aria-label="Lesson details" className="flex flex-wrap gap-2.5">
            <li className={clsx(chip, 'bg-amber-2')}>
              <Clock aria-hidden="true" className={iconSize} /> {lesson.minutes} min
            </li>
            <li className={clsx(chip, 'bg-good')}>
              <Signal aria-hidden="true" className={iconSize} /> {lesson.level}
            </li>
            <li className={clsx(chip, 'bg-lavender')}>
              <ListOrdered aria-hidden="true" className={iconSize} /> {steps.length} steps
            </li>
          </ul>
        </div>
        <p className="text-[13px] leading-snug text-ink-2 md:text-xs">{lesson.summary}</p>
      </header>
      <DiagramCard
        step={step}
        paused={paused}
        onReplay={replay}
        onTogglePause={togglePause}
        renderDiagram={renderDiagram && (() => renderDiagram(step.scene, step))}
      />
      <Stepper steps={steps} stepIndex={index} onSelect={selectStep} />
    </section>
  )
  const rail = (
    <StepRail
      step={step}
      stepIndex={index}
      stepCount={steps.length}
      nextStep={steps[index + 1]}
      learn={lesson.learn}
      furthestStepIndex={Math.max(furthestStepIndex, index)}
      onBack={back}
      onNext={next}
    />
  )

  return (
    <DiagramPlaybackContext value={playback}>
      {renderLayout ? (
        renderLayout({ main, rail })
      ) : (
        <div className="grid min-w-0 items-start gap-3 md:grid-cols-[minmax(0,1fr)_300px] md:items-stretch">
          {main}
          {rail}
        </div>
      )}
    </DiagramPlaybackContext>
  )
}
