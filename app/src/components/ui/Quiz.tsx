import { ArrowRight, Check, RotateCcw, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { QuizQuestion } from '../../content/schema/lesson'
import { Citations } from './Citation'
import { InlineText } from './InlineText'
import { card, eyebrow, focusRing, pillButton } from './styles'

export interface QuizProps {
  questions: QuizQuestion[]
  /** Called once when the last question has been answered and the result is shown. */
  onComplete?: (score: number, total: number) => void
}

/** One question at a time with instant feedback. Give it a `key` per lesson so it restarts. */
export function Quiz({ questions, onComplete }: QuizProps) {
  const headingId = useId()
  const questionId = useId()
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)

  // The pressed button disappears on "Next"/"Try again", so move focus to what replaced it.
  const focusTarget = useRef<HTMLParagraphElement>(null)
  const moveFocus = useRef(false)
  useEffect(() => {
    if (moveFocus.current) focusTarget.current?.focus()
    moveFocus.current = false
  }, [index, done])

  const question = questions[index]
  const answered = picked !== null
  const last = index === questions.length - 1

  function choose(option: number) {
    if (answered) return
    setPicked(option)
    if (option === question.answer) setScore((s) => s + 1)
  }

  function advance() {
    moveFocus.current = true
    if (last) {
      setDone(true)
      onComplete?.(score, questions.length)
    } else {
      setIndex(index + 1)
      setPicked(null)
    }
  }

  function restart() {
    moveFocus.current = true
    setIndex(0)
    setPicked(null)
    setScore(0)
    setDone(false)
  }

  return (
    <section aria-labelledby={headingId} className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-lg font-extrabold">
          Quick check
        </h2>
        {!done && (
          <span className={eyebrow}>
            Question {index + 1} of {questions.length}
          </span>
        )}
      </div>

      {done ? (
        <div className="mt-3 flex flex-col items-start gap-3">
          <p ref={focusTarget} tabIndex={-1} className={`text-sm font-semibold ${focusRing}`}>
            You got {score} of {questions.length} right.
          </p>
          <button type="button" onClick={restart} className={`${pillButton} bg-panel-2`}>
            <RotateCcw aria-hidden="true" className="size-3.5" />
            Try again
          </button>
        </div>
      ) : (
        <>
          <p id={questionId} ref={focusTarget} tabIndex={-1} className={`mt-3 text-sm font-semibold leading-6 ${focusRing}`}>
            <InlineText>{question.q}</InlineText>
          </p>

          <ul aria-labelledby={questionId} className="mt-3 flex flex-col gap-2">
            {question.options.map((option, i) => {
              const correct = answered && i === question.answer
              const wrong = answered && i === picked && !correct
              return (
                <li key={`${index}-${i}`}>
                  <button
                    type="button"
                    onClick={() => choose(i)}
                    // aria-disabled, not disabled: the chosen button must keep keyboard focus.
                    aria-disabled={answered}
                    aria-pressed={i === picked}
                    className={`flex w-full items-center gap-2 rounded-pill border-[1.5px] px-3 py-2 text-left text-xs leading-5 ${focusRing} ${
                      correct
                        ? 'border-line bg-accent font-semibold'
                        : wrong
                          ? 'border-line bg-bad font-semibold'
                          : answered
                            ? 'cursor-default border-border bg-panel-2 text-ink-2'
                            : 'border-ink-2/50 bg-panel-2 hover:border-line'
                    }`}
                  >
                    <span className="min-w-0 flex-1 wrap-break-word">{option}</span>
                    {correct && (
                      <>
                        <Check aria-hidden="true" className="size-4 shrink-0" />
                        <span className="sr-only">(correct answer)</span>
                      </>
                    )}
                    {wrong && (
                      <>
                        <X aria-hidden="true" className="size-4 shrink-0" />
                        <span className="sr-only">(your answer, incorrect)</span>
                      </>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>

          <div role="status">
            {answered && (
              <div className="mt-3 rounded-pill border border-border bg-panel-2 p-3 text-xs leading-5">
                <p className="font-extrabold">{picked === question.answer ? 'Correct' : 'Not quite'}</p>
                <p className="mt-1">
                  <InlineText>{question.explain}</InlineText> <Citations ids={question.facts} />
                </p>
              </div>
            )}
          </div>

          {answered && (
            <button type="button" onClick={advance} className={`${pillButton} mt-3 bg-accent`}>
              {last ? 'See result' : 'Next question'}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </button>
          )}
        </>
      )}
    </section>
  )
}
