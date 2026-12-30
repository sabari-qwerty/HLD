import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { curriculum, findBySlug } from '@/content/curriculum'
import { availableSlugs, loadLesson } from '@/content/registry'
import type { Lesson } from '@/content/schema/lesson'
import { AppLayout } from '@/components/layout/AppLayout'
import { LessonRoute } from '@/components/layout/pages/LessonRoute'
import { moduleNumber } from '@/components/layout/moduleNumber'
import { LessonPlayer, useDiagramPlayback } from '@/components/lesson'
import { LessonExtras, SourcesContext } from '@/components/ui'
import { DiagramCanvas } from '@/engine/diagram'
import type { DiagramScene } from '@/content/schema/diagram'
import { useProgressStore } from '@/store'

function Diagram({ scene }: { scene: DiagramScene }) {
  const { paused, replayKey } = useDiagramPlayback()
  return <DiagramCanvas scene={scene} paused={paused} replayKey={replayKey} showLegend={false} />
}

/** `#/:slug/:step`: loads the lesson and plugs the diagram engine, player and extras into the shell. */
export function LessonPage() {
  const { slug = '', step = '1' } = useParams()
  const navigate = useNavigate()
  const [loaded, setLoaded] = useState<{ slug: string; lesson: Lesson | null } | null>(null)
  const visitStep = useProgressStore((s) => s.visitStep)

  useEffect(() => {
    let live = true
    loadLesson(slug).then((lesson) => live && setLoaded({ slug, lesson }))
    return () => {
      live = false
    }
  }, [slug])

  const lesson = loaded?.slug === slug ? loaded.lesson : undefined
  const stepIndex = Math.max(0, (Number.parseInt(step, 10) || 1) - 1)

  useEffect(() => {
    if (lesson) visitStep(slug, Math.min(stepIndex, lesson.steps.length - 1) + 1)
  }, [lesson, slug, stepIndex, visitStep])

  if (!availableSlugs.includes(slug) || lesson === null) return <LessonRoute />
  if (!lesson) return <AppLayout main={<div className="p-6 text-sm text-ink-2">Loading…</div>} />

  const meta = findBySlug(slug)
  const moduleIndex = curriculum.findIndex((m) => m.id === meta?.moduleId)
  const lessons = moduleIndex >= 0 ? curriculum[moduleIndex].lessons : []
  const isLast = stepIndex >= lesson.steps.length - 1

  return (
    <SourcesContext value={lesson.sources}>
      <LessonPlayer
        lesson={lesson}
        stepIndex={stepIndex}
        onStepChange={(i) => navigate(`/${slug}/${i + 1}`)}
        renderDiagram={(scene) => <Diagram scene={scene} />}
        breadcrumb={
          meta && (
            <>
              <Link to="/" className="hover:underline">
                {moduleNumber(moduleIndex)} {meta.moduleTitle}
              </Link>{' '}
              / Lesson {lessons.findIndex((l) => l.slug === slug) + 1} of {lessons.length}
            </>
          )
        }
        renderLayout={({ main, rail }) => (
          <AppLayout
            main={
              <div className="space-y-3">
                {main}
                {isLast && <LessonExtras lesson={lesson} />}
              </div>
            }
            rail={rail}
          />
        )}
      />
    </SourcesContext>
  )
}
