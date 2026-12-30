import { ArrowRight, Search } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { card, focusRing } from '../styles'
import { glossary, type GlossaryTerm } from './terms'

const sorted = [...glossary].sort((a, b) => a.term.localeCompare(b.term))

const matches = (t: GlossaryTerm, query: string) =>
  [t.term, ...(t.aliases ?? []), t.definition].some((text) => text.toLowerCase().includes(query))

/** The glossary page body. `?term=<id>` (used by search) highlights one entry. Needs a router. */
export function Glossary() {
  const headingId = useId()
  const [query, setQuery] = useState('')
  const [params, setParams] = useSearchParams()
  const selected = params.get('term')
  const selectedRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (selected) selectedRef.current?.scrollIntoView?.({ block: 'center' })
  }, [selected])

  // A term chosen from search wins over an earlier filter, so that it is never hidden.
  const filter = selected ? '' : query
  const needle = filter.trim().toLowerCase()
  const shown = sorted.filter((t) => matches(t, needle))

  return (
    <section aria-labelledby={headingId} className={`${card} mx-auto w-full max-w-3xl`}>
      <h1 id={headingId} className="text-2xl font-extrabold">
        Glossary
      </h1>

      <label className="mt-4 flex items-center gap-2 rounded-pill border-[1.5px] border-ink-2/50 bg-panel-2 px-3 focus-within:border-line">
        <Search aria-hidden="true" className="size-4 shrink-0 text-ink-2" />
        <span className="sr-only">Filter terms</span>
        <input
          type="search"
          value={filter}
          onChange={(e) => {
            setQuery(e.target.value)
            if (selected) setParams({}, { replace: true })
          }}
          placeholder="Filter terms…"
          className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-2"
        />
      </label>

      <p role="status" className="sr-only">
        {shown.length} terms
      </p>

      {shown.length === 0 ? (
        <p className="mt-4 text-sm text-ink-2">No terms match “{filter.trim()}”.</p>
      ) : (
        <dl className="mt-4 flex flex-col gap-2">
          {shown.map((t) => {
            const current = t.id === selected
            return (
              <div
                key={t.id}
                ref={current ? selectedRef : undefined}
                aria-current={current || undefined}
                className={`rounded-pill border-[1.5px] p-3 ${current ? 'border-line bg-accent shadow-hard' : 'border-border bg-panel-2'}`}
              >
                <dt className="text-sm font-extrabold">{t.term}</dt>
                <dd className="mt-1 text-xs leading-5 wrap-break-word">
                  {t.definition}
                  <Link to={`/${t.lesson}/1`} className={`mt-1 flex w-fit items-center gap-1 font-semibold underline ${focusRing}`}>
                    Open lesson<span className="sr-only"> about {t.term}</span>
                    <ArrowRight aria-hidden="true" className="size-3" />
                  </Link>
                </dd>
              </div>
            )
          })}
        </dl>
      )}
    </section>
  )
}
