import { AppLayout } from '../AppLayout'
import { panel } from '../styles'

/** Placeholder. T4 owns the glossary; integration passes it to `<App glossaryElement>`. */
export function GlossaryPage() {
  return (
    <AppLayout
      main={
        <div className={`${panel} mx-auto max-w-3xl p-5 md:p-8`}>
          <h1 className="text-2xl font-extrabold">Glossary</h1>
          <p className="mt-2 text-sm text-ink-2">Coming soon.</p>
        </div>
      }
    />
  )
}
