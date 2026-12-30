import { ExternalLink } from 'lucide-react'
import { AppLayout } from '../AppLayout'
import { coreBooks, supplementaryBooks, type Book } from '../books'
import { focusRing, panel } from '../styles'

export function SourcesPage() {
  return (
    <AppLayout
      main={
        <div className={`${panel} mx-auto max-w-3xl p-5 md:p-8`}>
          <h1 className="text-2xl font-extrabold">Sources</h1>
          <p className="mt-2 text-sm leading-6 text-ink-2">
            Lessons are written from these books, and each lesson lists its page or section citations. Where the books do not
            cover a topic, the lesson cites Wikipedia and the primary source behind it.
          </p>
          <BookList title="Core books" books={coreBooks} />
          <BookList title="Supplementary books" books={supplementaryBooks} />
        </div>
      }
    />
  )
}

function BookList({ title, books }: { title: string; books: Book[] }) {
  return (
    <section className="mt-6">
      <h2 className="text-sm font-extrabold">{title}</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {books.map((book) => (
          <li key={book.code} className="flex flex-col items-start gap-2 rounded-card border border-border bg-panel-2 p-3 sm:flex-row sm:gap-3">
            <span className="shrink-0 rounded-pill border-[1.5px] border-line bg-amber-2 px-2 text-[11px] font-extrabold sm:w-16 sm:text-center">
              {book.code}
            </span>
            <span className="min-w-0 text-sm">
              <span className="block font-semibold">{book.title}</span>
              <span className="block text-xs text-ink-2">{book.authors}</span>
              {book.url && (
                <a
                  href={book.url}
                  target="_blank"
                  rel="noreferrer"
                  className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold underline ${focusRing}`}
                >
                  Read free online
                  <ExternalLink aria-hidden="true" className="size-3" />
                </a>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
