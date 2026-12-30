import { use } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { BookA, BookOpen, Menu, Moon, Search, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { bookCount } from './books'
import { LogoMark } from './LogoMark'
import { ShellContext } from './shellContext'
import { focusRing, iconButton, pill } from './styles'
import { toggleTheme, useTheme } from './theme'

/** Must sit inside the drawer's `Dialog.Root`, so focus returns to the hamburger on close. */
export function Header() {
  const { onOpenSearch } = use(ShellContext)
  const theme = useTheme()

  return (
    <header className="sticky top-0 z-30 flex h-(--header-h) items-center gap-2 border-b border-border bg-page px-4 md:grid md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-3 xl:grid-cols-[1fr_auto_1fr] xl:px-6">
      <div className="flex shrink-0 items-center gap-2">
        <Dialog.Trigger aria-label="Open course menu" className={`${iconButton} xl:hidden`}>
          <Menu aria-hidden="true" className="size-5" />
        </Dialog.Trigger>
        <Link to="/" aria-label="Scale by Design, home" className={`flex items-center gap-2 rounded-pill ${focusRing}`}>
          <LogoMark />
          <span className="hidden whitespace-nowrap text-base font-extrabold min-[560px]:inline xl:text-lg">
            Scale by <span className="bg-linear-to-t from-accent from-35% to-transparent to-35%">Design</span>
          </span>
        </Link>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-2 md:ml-0 md:justify-center">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-keyshortcuts="Control+K Meta+K"
          className={`${iconButton} md:h-9 md:w-full md:max-w-72 md:shrink md:justify-start md:gap-2 md:px-2.5 xl:h-7 xl:w-72`}
        >
          <Search aria-hidden="true" className="size-4 shrink-0 md:size-3.5" />
          {/* Names the button at every width; only painted from `md` up. */}
          <span className="sr-only md:not-sr-only md:min-w-0 md:flex-1 md:text-left">
            <span className="block truncate text-xs text-ink-2">Search lessons & concepts…</span>
          </span>
          <kbd className="hidden shrink-0 rounded border border-border px-1 text-[10px] text-ink-2 md:block">Ctrl K</kbd>
        </button>
        <Link to="/sources" className={`${pill} h-9 shrink-0 bg-amber px-2.5 text-xs text-ink xl:h-7 dark:text-page`}>
          <BookOpen aria-hidden="true" className="size-3.5" />
          Books
          <span className="hidden rounded-full bg-ink px-1.5 text-[10px] text-page sm:inline dark:bg-page dark:text-ink">{bookCount}</span>
        </Link>
      </div>

      <div className="flex shrink-0 items-center gap-2 md:justify-self-end">
        <Link to="/glossary" aria-label="Glossary" title="Glossary" className={iconButton}>
          <BookA aria-hidden="true" className="size-4" />
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className={iconButton}
        >
          {theme === 'dark' ? <Sun aria-hidden="true" className="size-4" /> : <Moon aria-hidden="true" className="size-4" />}
        </button>
      </div>
    </header>
  )
}
