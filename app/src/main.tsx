import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/index.css'
import App from './App'
import { SearchPalette, openSearch } from './components/search'
import { GlossaryRoute } from './integration/GlossaryRoute'
import { LessonPage } from './integration/LessonPage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App
      lessonElement={<LessonPage />}
      glossaryElement={<GlossaryRoute />}
      onOpenSearch={openSearch}
      overlays={<SearchPalette />}
    />
  </StrictMode>,
)
