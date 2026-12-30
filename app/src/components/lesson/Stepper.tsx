import { useEffect, useRef } from 'react'
import { clsx } from 'clsx'
import type { Step } from '@/content/schema/lesson'
import { lessonCard } from './styles'

interface StepperProps {
  steps: Step[]
  stepIndex: number
  onSelect: (index: number) => void
}

export function Stepper({ steps, stepIndex, onSelect }: StepperProps) {
  const track = useRef<HTMLOListElement>(null)
  const activeStep = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!track.current || !activeStep.current) return
    const trackBox = track.current.getBoundingClientRect()
    const stepBox = activeStep.current.getBoundingClientRect()
    if (stepBox.left < trackBox.left) {
      track.current.scrollLeft += stepBox.left - trackBox.left
    } else if (stepBox.right > trackBox.right) {
      track.current.scrollLeft += stepBox.right - trackBox.right
    }
  }, [stepIndex])

  return (
    <nav aria-label="In this lesson" className={clsx(lessonCard, 'px-2.5 py-2.5 md:px-3')}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
        <p className="font-extrabold uppercase">In this lesson</p>
        <p className="text-ink-2">
          Step {stepIndex + 1} of {steps.length}
        </p>
      </div>
      <ol ref={track} className="flex overflow-x-auto p-1">
        {steps.map((step, index) => {
          const current = index === stepIndex
          const past = index < stepIndex
          return (
            <li
              key={step.id}
              className={clsx(
                'relative min-w-7 flex-1 basis-0 md:min-w-12',
                'before:absolute before:inset-s-1/2 before:top-4 before:w-full last:before:hidden',
                past ? 'before:h-0.5 before:bg-line' : 'before:h-px before:bg-ink-2/60',
              )}
            >
              <button
                ref={current ? activeStep : undefined}
                type="button"
                aria-current={current ? 'step' : undefined}
                onClick={() => onSelect(index)}
                className="group relative flex min-h-8 w-full cursor-pointer flex-col items-center rounded-sm focus-visible:outline-2 focus-visible:outline-accent-strong"
              >
                <span className="sr-only">{`Step ${index + 1}: ${step.short}`}</span>
                <span aria-hidden="true" className="flex h-8 items-center">
                  <span
                    className={clsx(
                      'grid size-[22px] place-items-center rounded-full border border-line text-[11px] group-hover:bg-accent',
                      current && 'scale-110 border-[1.5px] bg-accent font-extrabold shadow-hard',
                      past && 'bg-accent',
                      !current && !past && 'bg-panel',
                    )}
                  >
                    {index + 1}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={clsx(
                    'hidden w-full px-0.5 text-center text-[10px] leading-tight wrap-anywhere md:block',
                    current ? 'font-extrabold' : 'text-ink-2',
                  )}
                >
                  {step.short}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      <p aria-hidden="true" className="pb-3 text-xs font-extrabold md:hidden">
        {steps[stepIndex].short}
      </p>
    </nav>
  )
}
