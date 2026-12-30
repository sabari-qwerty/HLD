import { useId } from 'react'
import { Citation } from './Citation'
import { SourcesContext, type Source } from './SourcesContext'
import { card } from './styles'

/** The lesson's numbered citations. */
export function SourcesPanel({ sources }: { sources: Source[] }) {
  const headingId = useId()

  return (
    <SourcesContext value={sources}>
      <section aria-labelledby={headingId} className={card}>
        <h2 id={headingId} className="text-lg font-extrabold">
          Sources
        </h2>
        <ol className="mt-3 flex flex-col gap-2">
          {sources.map((source) => (
            <li key={source.id} className="flex items-start gap-2 text-xs leading-5">
              <span className="w-10 shrink-0">
                <Citation id={source.id} />
              </span>
              <span className="min-w-0 wrap-break-word">
                {source.claim} <span className="font-semibold text-ink-2">({source.cite})</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
    </SourcesContext>
  )
}
