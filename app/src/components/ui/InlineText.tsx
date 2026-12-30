import { Fragment, type ReactNode } from 'react'
import { Citation } from './Citation'

/** `code`, **bold**, *em* and [f3], which is all the lesson contract allows inline. */
const token = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|\[f\d+\])/

function format(text: string): ReactNode {
  // split() with a capturing group puts the matched tokens at the odd positions.
  return text.split(token).map((part, i) => {
    if (i % 2 === 0) return part
    if (part.startsWith('`')) {
      return (
        <code key={i} className="rounded border border-border bg-panel-2 px-1 text-[0.95em]">
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('**')) return <strong key={i}>{format(part.slice(2, -2))}</strong>
    if (part.startsWith('*')) return <em key={i}>{format(part.slice(1, -1))}</em>
    return <Citation key={i} id={part.slice(1, -1)} />
  })
}

export function InlineText({ children }: { children: string }) {
  return <Fragment>{format(children)}</Fragment>
}
