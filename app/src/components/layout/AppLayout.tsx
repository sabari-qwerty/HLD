import { useEffect, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { iconButton } from './styles'

export interface AppLayoutProps {
  /** Centre column. Unstyled: bring your own cards. */
  main: ReactNode
  /** Right column: 300px from 768px up, stacked under `main` on phones. */
  rail?: ReactNode
}

const DESKTOP = '(min-width: 1280px)'

/**
 * The page frame. Must be rendered inside the router.
 * The document scrolls (not an inner box), so `sticky` works inside both slots;
 * `--header-h` is the sticky header's height.
 */
export function AppLayout({ main, rail }: AppLayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()
  const closeMenu = () => setMenuOpen(false)

  // Back/forward must also close the drawer, so reset it whenever the path changes.
  const [menuPath, setMenuPath] = useState(pathname)
  if (menuPath !== pathname) {
    setMenuPath(pathname)
    closeMenu()
  }

  // The drawer only exists below the desktop breakpoint.
  useEffect(() => {
    const query = window.matchMedia?.(DESKTOP)
    if (!query) return
    const onChange = () => query.matches && setMenuOpen(false)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return (
    <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <div className="flex min-h-dvh flex-col [--header-h:56px] md:[--header-h:52px] xl:[--header-h:44px]">
        <Header />

        <div className="flex flex-1 items-start xl:gap-1">
          <aside
            aria-label="Course sidebar"
            className="sticky top-(--header-h) hidden h-[calc(100dvh-var(--header-h))] w-[230px] shrink-0 xl:block"
          >
            <Sidebar />
          </aside>

          <div
            className={`grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] items-stretch gap-3 self-stretch px-4 py-3 md:px-3 xl:pl-0 ${
              rail ? 'md:grid-cols-[minmax(0,1fr)_300px]' : ''
            }`}
          >
            <main className="min-w-0">{main}</main>
            {rail && (
              <aside aria-label="Lesson panel" className="min-w-0">
                {rail}
              </aside>
            )}
          </div>
        </div>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40 dark:bg-page/70" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 w-[330px] max-w-[85vw] border-r-[1.5px] border-line bg-page transition-transform starting:-translate-x-full"
          >
            <Sidebar
              title={<Dialog.Title className="text-[15px] font-extrabold">Course</Dialog.Title>}
              onNavigate={closeMenu}
              action={
                <Dialog.Close aria-label="Close course menu" className={iconButton}>
                  <X aria-hidden="true" className="size-4" />
                </Dialog.Close>
              }
            />
          </Dialog.Content>
        </Dialog.Portal>
      </div>
    </Dialog.Root>
  )
}
