import { Check, CircleCheckBig } from 'lucide-react'
import type { Lesson } from '../../content/schema/lesson'
import { useProgressStore } from '../../store/progress'
import { Quiz } from './Quiz'
import { SourcesContext } from './SourcesContext'
import { SourcesPanel } from './SourcesPanel'
import { pillButton } from './styles'
import { WhyWhenHowCard } from './WhyWhenHowCard'

/** Everything shown under the last step: Why/When/How, quiz, sources and "mark complete". */
export function LessonExtras({ lesson }: { lesson: Lesson }) {
  const completed = useProgressStore((s) => s.completed.includes(lesson.slug))
  const setCompleted = useProgressStore((s) => s.setCompleted)
  const recordQuiz = useProgressStore((s) => s.recordQuiz)

  return (
    <SourcesContext value={lesson.sources}>
      <div className="flex min-w-0 flex-col gap-3">
        <WhyWhenHowCard wwh={lesson.wwh} />
        <Quiz key={lesson.slug} questions={lesson.quiz} onComplete={(score, total) => recordQuiz(lesson.slug, score, total)} />
        <SourcesPanel sources={lesson.sources} />
        <button
          type="button"
          aria-pressed={completed}
          onClick={() => setCompleted(lesson.slug, !completed)}
          className={`${pillButton} self-start ${completed ? 'bg-accent' : 'bg-panel-2'}`}
        >
          {completed ? <CircleCheckBig aria-hidden="true" className="size-4" /> : <Check aria-hidden="true" className="size-4" />}
          {completed ? 'Lesson completed' : 'Mark lesson complete'}
        </button>
      </div>
    </SourcesContext>
  )
}
