import { use, useEffect, useRef, useState } from 'react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { SourcesContext } from './SourcesContext'
import { focusRing } from './styles'

/**
 * A fact id chip. Hover, focus or tap shows the claim and the book it comes from.
 * Needs a `SourcesContext` above it.
 */
export function Citation({ id }: { id: string }) {
  const source = use(SourcesContext).find((s) => s.id === id)
  const [open, setOpen] = useState(false)

  // Radix closes a tooltip when the page scrolls, and tabbing to an off-screen chip scrolls it into
  // view. So open on the next frame, after that scroll has been reported.
  const frame = useRef(0)
  const cancelOpen = () => cancelAnimationFrame(frame.current)
  const openSoon = () => {
    cancelOpen()
    frame.current = requestAnimationFrame(() => setOpen(true))
  }
  useEffect(() => cancelOpen, [])

  return (
    <Tooltip.Provider delayDuration={150}>
      <Tooltip.Root open={open} onOpenChange={setOpen}>
        <Tooltip.Trigger
          type="button"
          aria-label={`Source ${id}`}
          // Radix closes a tooltip on press, which would leave touch users no way to read it.
          onPointerDown={(e) => e.preventDefault()}
          // preventDefault also stops Radix's own handlers (close on click, open at once on focus).
          onClick={(e) => {
            e.preventDefault()
            openSoon()
          }}
          onFocus={(e) => {
            e.preventDefault()
            openSoon()
          }}
          onBlur={cancelOpen}
          className={`relative mx-0.5 inline-flex min-w-6 cursor-help items-center justify-center rounded-md border border-border bg-panel-2 px-1 align-baseline text-[10px] font-extrabold leading-4 text-ink-2 after:absolute after:-inset-1 hover:border-line hover:text-ink ${focusRing}`}
        >
          {id}
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="top"
            sideOffset={6}
            collisionPadding={16}
            className="z-50 w-max max-w-[min(20rem,calc(100vw-2rem))] rounded-pill border-[1.5px] border-line bg-panel-2 p-3 text-xs leading-5 text-ink shadow-hard"
          >
            {source ? (
              <>
                <span className="block">{source.claim}</span>
                <span className="mt-1 block font-extrabold text-ink-2">{source.cite}</span>
              </>
            ) : (
              <span>Source {id} is not listed for this lesson.</span>
            )}
            <Tooltip.Arrow className="fill-line" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}

export function Citations({ ids }: { ids: readonly string[] }) {
  return ids.map((id) => <Citation key={id} id={id} />)
}
