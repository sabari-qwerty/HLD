import { useEffect } from 'react'
import { ArrowRight, BookOpenCheck, Lightbulb, TriangleAlert, Wrench } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { allLessons, curriculum } from '../../../content/curriculum'
import { availableSlugs } from '../../../content/registry'
import { AppLayout } from '../AppLayout'
import { ModuleFolder } from '../ModuleFolder'
import { moduleNumber } from '../moduleNumber'
import { focusRing, panel, pill } from '../styles'

const available = new Set(availableSlugs)

const howItWorks = [
  { icon: Lightbulb, tone: 'bg-lavender', title: 'Start with a problem', body: 'Each lesson opens with a concrete scenario and the first design a beginner would try.' },
  { icon: TriangleAlert, tone: 'bg-warn', title: 'Watch it break', body: 'Step through an animated diagram and see exactly where that design fails.' },
  { icon: Wrench, tone: 'bg-accent', title: 'Fix it', body: 'Apply the technique, then weigh why, when and how to use it, and what it costs.' },
  { icon: BookOpenCheck, tone: 'bg-sky', title: 'Check the sources', body: 'Take a quick quiz. Claims are cited back to the books they come from.' },
]

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth' })
}

export function LandingPage() {
  const { state, key } = useLocation()
  const scrollTo = (state as { scrollTo?: string } | null)?.scrollTo

  useEffect(() => {
    if (scrollTo) scrollToSection(scrollTo)
  }, [scrollTo, key])

  const first = allLessons.find((l) => available.has(l.slug)) ?? allLessons[0]

  return (
    <AppLayout
      main={
        <div className="mx-auto flex max-w-5xl flex-col gap-4">
          <section className={`${panel} flex items-center gap-6 p-5 md:p-8`}>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-ink-2">
                {curriculum.length} modules · {allLessons.length} lessons
              </p>
              <h1 className="mt-2 text-2xl font-extrabold leading-tight md:text-4xl">Learn system design one step at a time</h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-ink-2">
                Animated, step-through lessons on high-level design, from a single web request to full case studies.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to={`/${first.slug}/1`} className={`${pill} bg-accent px-4 py-2 text-sm`}>
                  Start learning
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
                <button type="button" onClick={() => scrollToSection('outline')} className={`${pill} bg-panel-2 px-4 py-2 text-sm`}>
                  See the outline
                </button>
              </div>
            </div>
            <HeroArt />
          </section>

          <section aria-labelledby="how" className={`${panel} p-5`}>
            <h2 id="how" className="text-lg font-extrabold">
              How it works
            </h2>
            <ol className="mt-3 grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
              {howItWorks.map(({ icon: Icon, tone, title, body }, i) => (
                <li key={title} className="rounded-card border border-border bg-panel-2 p-4">
                  <span className={`inline-flex size-8 items-center justify-center rounded-pill border-[1.5px] border-line shadow-hard ${tone}`}>
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <h3 className="mt-3 text-sm font-extrabold">
                    {i + 1}. {title}
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-ink-2">{body}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="outline" aria-labelledby="outline-title" className={`${panel} scroll-mt-[calc(var(--header-h)+12px)] p-5`}>
            <h2 id="outline-title" className="text-lg font-extrabold">
              Course outline
            </h2>
            <div className="mt-3 gap-3 lg:columns-2">
              {curriculum.map((module, index) => (
                <section key={module.id} className="mb-3 break-inside-avoid rounded-card border border-border bg-panel-2 p-4">
                  <h3 className="flex items-start gap-2 text-sm font-extrabold">
                    <ModuleFolder index={index} />
                    <span className="text-ink-2">{moduleNumber(index)}</span>
                    <span className="min-w-0">{module.title}</span>
                  </h3>
                  <ol className="mt-2 flex flex-col gap-1.5 text-xs leading-5">
                    {module.lessons.map((lesson) => (
                      <li key={lesson.slug} className="flex gap-2">
                        <span aria-hidden="true" className="w-7 shrink-0 text-right text-ink-2">
                          {lesson.num}
                        </span>
                        {available.has(lesson.slug) ? (
                          <Link to={`/${lesson.slug}/1`} className={`min-w-0 font-semibold underline underline-offset-2 ${focusRing}`}>
                            {lesson.title}
                          </Link>
                        ) : (
                          <span className="min-w-0 text-ink-2">
                            {lesson.title}
                            <span className="ml-2 rounded border border-border px-1 text-[9px] font-semibold uppercase">Soon</span>
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          </section>
        </div>
      }
    />
  )
}

/** Three isometric blocks joined by dashed links. */
function HeroArt() {
  const blocks = [
    { x: 8, y: 88, top: 'fill-panel-2' },
    { x: 98, y: 44, top: 'fill-accent' },
    { x: 188, y: 92, top: 'fill-amber' },
  ]
  return (
    <svg viewBox="0 0 272 170" aria-hidden="true" className="hidden w-64 shrink-0 lg:block">
      <path d="M46 98 136 54l90 50" fill="none" strokeWidth="1.6" strokeDasharray="5 5" className="stroke-ink-2" />
      {blocks.map(({ x, y, top }) => (
        <g key={x} transform={`translate(${x} ${y})`} strokeWidth="1.6" strokeLinejoin="round" className="stroke-line">
          <path d="M0 20 38 39v18L0 38z" className="fill-border" />
          <path d="M76 20 38 39v18l38-19z" className="fill-panel" />
          <path d="M38 1 76 20 38 39 0 20z" className={top} />
        </g>
      ))}
    </svg>
  )
}
