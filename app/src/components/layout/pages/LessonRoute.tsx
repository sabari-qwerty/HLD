import { Link, useParams } from 'react-router-dom'
import { curriculum, findBySlug } from '../../../content/curriculum'
import { availableSlugs } from '../../../content/registry'
import { AppLayout } from '../AppLayout'
import { moduleNumber } from '../moduleNumber'
import { panel, pill } from '../styles'

/**
 * Placeholder slot for `#/:slug/:step`. T3's `<LessonPage />` replaces it
 * (`<App lessonElement={<LessonPage />} />`) and renders `<AppLayout main rail />` itself.
 */
export function LessonRoute() {
  const { slug = '', step = '1' } = useParams()
  const lesson = findBySlug(slug)

  if (!lesson) {
    return (
      <AppLayout
        main={
          <div className={`${panel} p-6`}>
            <h1 className="text-2xl font-extrabold">Lesson not found</h1>
            <Link to="/" className={`${pill} mt-4 bg-accent px-4 py-2 text-sm`}>
              Back to the course
            </Link>
          </div>
        }
      />
    )
  }

  const moduleIndex = curriculum.findIndex((m) => m.id === lesson.moduleId)
  const lessons = curriculum[moduleIndex].lessons
  const status = availableSlugs.includes(slug) ? 'The lesson player plugs in here.' : 'This lesson is coming soon.'

  return (
    <AppLayout
      main={
        <div className={`${panel} flex min-h-[calc(100dvh-var(--header-h)-24px)] flex-col p-4`}>
          <p className="text-xs font-semibold text-ink-2">
            {moduleNumber(moduleIndex)} {lesson.moduleTitle} / Lesson {lessons.findIndex((l) => l.slug === slug) + 1} of {lessons.length}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold leading-tight md:text-3xl">{lesson.title}</h1>
          <div className="mt-4 flex min-h-72 flex-1 items-center justify-center rounded-card border border-border bg-canvas p-4 text-center text-sm text-ink-2">
            {status}
          </div>
        </div>
      }
      rail={
        <div className={`${panel} p-4 md:h-full`}>
          <p className="text-xs font-extrabold">STEP {step}</p>
          <p className="mt-2 text-sm text-ink-2">{status}</p>
        </div>
      }
    />
  )
}
