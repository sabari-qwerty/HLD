import { useEffect, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { ShellContext } from './components/layout/shellContext'
import { initTheme } from './components/layout/theme'
import { GlossaryPage } from './components/layout/pages/GlossaryPage'
import { LandingPage } from './components/layout/pages/LandingPage'
import { LessonRoute } from './components/layout/pages/LessonRoute'
import { SourcesPage } from './components/layout/pages/SourcesPage'

initTheme()

export interface AppProps {
  /** Element for `#/:slug/:step`. Integration passes T3's `<LessonPage />` here. */
  lessonElement?: ReactNode
  /** Element for `#/glossary`. Integration passes T4's glossary here. */
  glossaryElement?: ReactNode
  /** Fired by the header search trigger. T4's palette plugs in here. */
  onOpenSearch?: () => void
  /** Rendered inside the router, e.g. T4's search palette. */
  overlays?: ReactNode
}

/** A new page starts at the top; moving between steps of one lesson keeps the scroll. */
function ScrollToTop() {
  const page = useLocation().pathname.split('/')[1]
  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [page])
  return null
}

function FirstStepRedirect() {
  const { slug } = useParams()
  return <Navigate to={`/${slug}/1`} replace />
}

const noop = () => {}

export default function App({
  lessonElement = <LessonRoute />,
  glossaryElement = <GlossaryPage />,
  onOpenSearch = noop,
  overlays,
}: AppProps) {
  return (
    <HashRouter>
      <ShellContext value={{ onOpenSearch }}>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/sources" element={<SourcesPage />} />
          <Route path="/glossary" element={glossaryElement} />
          <Route path="/:slug" element={<FirstStepRedirect />} />
          <Route path="/:slug/:step" element={lessonElement} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {overlays}
      </ShellContext>
    </HashRouter>
  )
}
