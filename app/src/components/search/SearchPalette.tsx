import * as Dialog from '@radix-ui/react-dialog'
import { Command } from 'cmdk'
import { BookA, FileText, ListOrdered, Search, X, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { useNavigate } from 'react-router-dom'
import { curriculum } from '../../content/curriculum'
import { useSearchStore } from '../../store/search'
import { focusRing } from '../ui/styles'
import { createSearch, lessonItems, loadStepItems, termItems, type SearchItem } from './searchIndex'

const icons: Record<SearchItem['kind'], LucideIcon> = { lesson: FileText, step: ListOrdered, term: BookA }

/**
 * Search over lessons, step titles and glossary terms. Owns the Ctrl/Cmd K shortcut.
 * Mount once, inside the router; open it from elsewhere with `openSearch()`.
 */
export function SearchPalette() {
  const open = useSearchStore((s) => s.open)
  const setOpen = useSearchStore((s) => s.setOpen)

  // Both spelled out: the library's `mod` is only one of the two, depending on the platform.
  useHotkeys(['ctrl+k', 'meta+k'], () => setOpen(!useSearchStore.getState().open), {
    preventDefault: true,
    enableOnFormTags: true,
    enableOnContentEditable: true,
  })

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40 dark:bg-page/70" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-4 top-[10dvh] z-50 mx-auto flex max-h-[75dvh] max-w-xl flex-col overflow-hidden rounded-card border-[1.5px] border-line bg-panel text-ink shadow-hard"
        >
          <Dialog.Title className="sr-only">Search lessons and concepts</Dialog.Title>
          <Results onDone={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Mounted only while the dialog is open, so every opening starts with an empty query. */
function Results({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [steps, setSteps] = useState<SearchItem[]>([])
  // The highlighted row, remembered for the query it was chosen under.
  const [picked, setPicked] = useState({ query: '', id: '' })
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    void loadStepItems().then((items) => live && setSteps(items))
    return () => {
      live = false
    }
  }, [])

  const searchLessons = useMemo(() => createSearch(lessonItems), [])
  const searchSteps = useMemo(() => createSearch(steps), [steps])
  const searchTerms = useMemo(() => createSearch(termItems), [])

  const groups = useMemo(() => {
    if (!query.trim()) {
      // Nothing typed: browse the course module by module.
      let start = 0
      return curriculum.map((module) => ({
        heading: module.title,
        items: lessonItems.slice(start, (start += module.lessons.length)),
      }))
    }
    return [
      { heading: 'Lessons', items: searchLessons(query, 8) },
      { heading: 'Steps', items: searchSteps(query, 5) },
      { heading: 'Glossary', items: searchTerms(query, 5) },
    ].filter((g) => g.items.length > 0)
  }, [query, searchLessons, searchSteps, searchTerms])

  // A new query highlights its best match.
  const active =
    picked.query === query && groups.some((g) => g.items.some((i) => i.id === picked.id))
      ? picked.id
      : (groups[0]?.items[0]?.id ?? '')

  function search(next: string) {
    setQuery(next)
    if (list.current) list.current.scrollTop = 0
  }

  function go(item: SearchItem) {
    onDone()
    navigate(item.to)
  }

  return (
    <Command label="Search lessons and concepts" shouldFilter={false} value={active} onValueChange={(id) => setPicked({ query, id })} loop className="flex min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3">
        <Search aria-hidden="true" className="size-4 shrink-0 text-ink-2" />
        <Command.Input
          autoFocus
          value={query}
          onValueChange={search}
          placeholder="Search lessons & concepts…"
          className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-2"
        />
        <Dialog.Close aria-label="Close search" className={`inline-flex size-8 shrink-0 items-center justify-center rounded-pill border border-border ${focusRing}`}>
          <X aria-hidden="true" className="size-4" />
        </Dialog.Close>
      </div>

      <Command.List ref={list} label="Search results" className="min-h-0 overflow-y-auto overscroll-contain p-2">
        <Command.Empty className="px-2 py-6 text-center text-sm text-ink-2">Nothing matches “{query.trim()}”.</Command.Empty>
        {groups.map((group) => (
          <Command.Group
            key={group.heading}
            heading={group.heading}
            className="**:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-[11px] **:[[cmdk-group-heading]]:font-extrabold **:[[cmdk-group-heading]]:uppercase **:[[cmdk-group-heading]]:text-ink-2"
          >
            {group.items.map((item) => {
              const Icon = icons[item.kind]
              return (
                <Command.Item
                  key={item.id}
                  value={item.id}
                  onSelect={() => go(item)}
                  className="group flex cursor-pointer items-start gap-2 rounded-lg border-[1.5px] border-transparent px-2 py-1.5 text-xs leading-5 data-[selected=true]:border-line data-[selected=true]:bg-accent"
                >
                  <Icon aria-hidden="true" className="mt-1 size-3 shrink-0 text-ink-2" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold wrap-break-word">{item.title}</span>
                    <span className="block truncate text-[11px] text-ink-2 group-data-[selected=true]:text-ink">{item.context}</span>
                  </span>
                  {item.soon && (
                    <span className="shrink-0 rounded border border-border bg-panel-2 px-1 text-[9px] font-semibold uppercase text-ink-2">Soon</span>
                  )}
                </Command.Item>
              )
            })}
          </Command.Group>
        ))}
      </Command.List>
    </Command>
  )
}
