import { useEffect, useRef, type ReactNode } from 'react'
import * as Collapsible from '@radix-ui/react-collapsible'
import { ChevronRight, FileCheck2, FileText, Folder, Route } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { allLessons, curriculum, findBySlug, type CurriculumModule } from '../../content/curriculum'
import { availableSlugs } from '../../content/registry'
import { ModuleFolder } from './ModuleFolder'
import { moduleNumber } from './moduleNumber'
import { useSidebarStore } from './sidebarStore'
import { focusRing } from './styles'
import { useProgressSummary, type ProgressSummary } from './useProgressSummary'

const available = new Set(availableSlugs)

export interface SidebarProps {
  /** Heading element; the drawer passes its Dialog title. */
  title?: ReactNode
  /** Extra control beside the heading (the drawer's close button). */
  action?: ReactNode
  /** Called when a link is followed, so the drawer can close. */
  onNavigate?: () => void
}

export function Sidebar({ title = <h2 className="text-[15px] font-extrabold">Course</h2>, action, onNavigate }: SidebarProps) {
  const { slug } = useParams()
  const activeModuleId = slug ? findBySlug(slug)?.moduleId : undefined
  const { open, setOpen } = useSidebarStore()
  const progress = useProgressSummary()
  const activeOpen = activeModuleId !== undefined && open[activeModuleId]
  const scroller = useRef<HTMLElement>(null)

  useEffect(() => {
    if (activeModuleId !== undefined) setOpen(activeModuleId, true)
  }, [activeModuleId, slug, setOpen])

  // Bring the current lesson into view without scrolling the page itself.
  useEffect(() => {
    const box = scroller.current
    const current = box?.querySelector('[aria-current="page"]')
    if (!box || !current) return
    const b = box.getBoundingClientRect()
    const c = current.getBoundingClientRect()
    if (c.top < b.top || c.bottom > b.bottom) box.scrollTop += c.top - b.top - b.height / 3
  }, [slug, activeOpen])

  const defaultModuleId = activeModuleId ?? curriculum[0].id

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 px-3 pt-4 pb-3 xl:pl-5 xl:pr-1">
      <div className="flex items-center gap-2 px-1">
        <Folder aria-hidden="true" className="size-4 shrink-0 fill-ink text-ink" />
        {title}
        <span className="ml-auto text-[11px] font-semibold text-ink-2">{allLessons.length} lessons</span>
        {action}
      </div>

      <nav ref={scroller} aria-label="Course" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
        {curriculum.map((module, index) => (
          <div key={module.id}>
            <ModuleItem
              module={module}
              index={index}
              open={open[module.id] ?? module.id === defaultModuleId}
              onOpenChange={(value) => setOpen(module.id, value)}
              activeSlug={slug}
              progress={progress}
              onNavigate={onNavigate}
            />
            {index === 0 && <LearningPathCard progress={progress} onNavigate={onNavigate} />}
          </div>
        ))}
      </nav>

      <Link
        to="/"
        state={{ scrollTo: 'outline' }}
        onClick={onNavigate}
        className={`flex shrink-0 items-center gap-2 rounded-card border border-border bg-panel px-3 py-3 text-xs ${focusRing}`}
      >
        <span className="font-extrabold tracking-wide">PROGRESS</span>
        <span className="ml-auto font-semibold">
          {progress.done} / {progress.total}
        </span>
        <ChevronRight aria-hidden="true" className="size-3.5 text-ink-2" />
      </Link>
    </div>
  )
}

interface ModuleItemProps {
  module: CurriculumModule
  index: number
  open: boolean
  onOpenChange: (open: boolean) => void
  activeSlug?: string
  progress: ProgressSummary
  onNavigate?: () => void
}

function ModuleItem({ module, index, open, onOpenChange, activeSlug, progress, onNavigate }: ModuleItemProps) {
  const done = module.lessons.filter((l) => progress.completedSlugs.has(l.slug)).length

  return (
    <Collapsible.Root open={open} onOpenChange={onOpenChange} data-testid="module" className="mb-1">
      <Collapsible.Trigger className={`group w-full rounded-lg px-1.5 py-1.5 text-left hover:bg-panel data-[state=open]:bg-panel ${focusRing}`}>
        <span className="flex items-start gap-1.5 text-[13px] font-semibold leading-5">
          <ChevronRight aria-hidden="true" className="mt-1 size-3 shrink-0 transition-transform group-data-[state=open]:rotate-90" />
          <ModuleFolder index={index} className="mt-0.5 size-4" />
          <span className="text-ink-2">{moduleNumber(index)}</span>
          <span className="min-w-0">{module.title}</span>
        </span>
        <span className="block text-right text-[11px] font-semibold text-ink-2">
          {done}/{module.lessons.length}
        </span>
      </Collapsible.Trigger>
      <Collapsible.Content>
        <ul className="ml-3 pt-0.5 pb-2">
          {module.lessons.map((lesson) => {
            const current = lesson.slug === activeSlug
            const ready = available.has(lesson.slug)
            const Icon = progress.completedSlugs.has(lesson.slug) ? FileCheck2 : FileText
            const row = `flex items-start gap-1.5 rounded-lg border-[1.5px] px-2 py-1.5 text-xs leading-[1.45] ${
              current ? 'border-line bg-accent font-extrabold text-ink shadow-hard' : 'border-transparent font-semibold'
            }`
            const content = (
              <>
                <Icon aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-ink-2" />
                <span className="line-clamp-3 min-w-0 flex-1 break-words">{lesson.title}</span>
                {!ready && (
                  <span className="shrink-0 rounded border border-border bg-panel-2 px-1 text-[9px] font-semibold uppercase text-ink-2">
                    Soon
                  </span>
                )}
              </>
            )
            return (
              // The two pseudo elements draw the tree connector.
              <li
                key={lesson.slug}
                data-testid="lesson"
                className="relative pl-3 before:absolute before:top-0 before:bottom-0 before:left-0 before:border-l before:border-ink-2/50 after:absolute after:top-4 after:left-0 after:w-2 after:border-t after:border-ink-2/50 last:before:bottom-auto last:before:h-4"
              >
                {ready || current ? (
                  <Link
                    to={`/${lesson.slug}/1`}
                    title={lesson.title}
                    aria-current={current ? 'page' : undefined}
                    onClick={onNavigate}
                    className={`${row} ${current ? '' : 'text-ink hover:bg-panel'} ${focusRing}`}
                  >
                    {content}
                  </Link>
                ) : (
                  <span aria-disabled="true" title={`${lesson.title} (coming soon)`} className={`${row} text-ink-2`}>
                    {content}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </Collapsible.Content>
    </Collapsible.Root>
  )
}

/** Sits where the reference puts its upsell: points at the next lesson to take. */
function LearningPathCard({ progress, onNavigate }: { progress: ProgressSummary; onNavigate?: () => void }) {
  const next = allLessons.find((l) => available.has(l.slug) && !progress.completedSlugs.has(l.slug))

  return (
    <Link
      to={next ? `/${next.slug}/1` : '/'}
      state={next ? undefined : { scrollTo: 'outline' }}
      onClick={onNavigate}
      className={`mb-2 block rounded-pill border-[1.5px] border-line bg-amber p-2 text-ink dark:text-page ${focusRing}`}
    >
      <span className="flex items-center gap-1.5 text-xs font-extrabold">
        <Route aria-hidden="true" className="size-3.5" />
        Learning path
      </span>
      <span className="mt-1 line-clamp-2 text-[11px] font-semibold">
        {next ? `Next: ${next.title}` : `${curriculum.length} modules, from basics to case studies`}
      </span>
    </Link>
  )
}
