import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../App'
import { allLessons, curriculum } from '../../../content/curriculum'
import { Sidebar } from '../Sidebar'
import { useSidebarStore } from '../sidebarStore'
import { initTheme, THEME_KEY } from '../theme'

beforeEach(() => {
  localStorage.clear()
  window.location.hash = '#/'
  useSidebarStore.setState({ open: {} })
  initTheme()
})

function expandAll() {
  for (const trigger of screen.getAllByRole('button', { expanded: false })) fireEvent.click(trigger)
}

describe('sidebar', () => {
  it('renders all 13 modules and 117 lessons', () => {
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    )
    expandAll()

    const modules = screen.getAllByTestId('module')
    expect(modules).toHaveLength(13)
    modules.forEach((node, i) => {
      expect(node).toHaveTextContent(curriculum[i].title)
      expect(node).toHaveTextContent(`0/${curriculum[i].lessons.length}`)
      expect(within(node).getAllByTestId('lesson')).toHaveLength(curriculum[i].lessons.length)
    })
    const lessons = screen.getAllByTestId('lesson')
    expect(lessons).toHaveLength(117)
    lessons.forEach((node, i) => expect(node).toHaveTextContent(allLessons[i].title))
    expect(screen.getByRole('link', { name: /progress/i })).toHaveTextContent('0 / 117')
  })

  it('opens the active lesson’s module and marks the lesson', () => {
    window.location.hash = '#/load-balancing/1'
    render(<App />)

    const sidebar = screen.getByRole('navigation', { name: 'Course' })
    const current = within(sidebar).getByRole('link', { current: 'page' })
    expect(current).toHaveTextContent('Load balancing')
  })
})

describe('shell', () => {
  it('toggles the theme and persists it', () => {
    const first = render(<App />)
    expect(document.documentElement.dataset.theme).toBe('light')

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')

    // A reload starts with a bare <html> and restores the saved choice.
    first.unmount()
    delete document.documentElement.dataset.theme
    initTheme()
    render(<App />)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument()
  })

  it('still toggles when storage throws', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    spy.mockRestore()
  })

  it('fires onOpenSearch from the header', () => {
    const onOpenSearch = vi.fn()
    render(<App onOpenSearch={onOpenSearch} />)
    fireEvent.click(screen.getByRole('button', { name: /^Search lessons & concepts/ }))
    expect(onOpenSearch).toHaveBeenCalledOnce()
  })

  it('renders the injected lesson element and redirects a bare slug to step 1', () => {
    window.location.hash = '#/request-lifecycle'
    render(<App lessonElement={<p>player here</p>} />)
    expect(screen.getByText('player here')).toBeInTheDocument()
    expect(window.location.hash).toBe('#/request-lifecycle/1')
  })

  it('lists the books on the sources page', () => {
    window.location.hash = '#/sources'
    render(<App />)
    expect(screen.getByText('Designing Data-Intensive Applications')).toBeInTheDocument()
    expect(screen.getByText('API Security in Action')).toBeInTheDocument()
  })

  it('scrolls to the outline on every PROGRESS click', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    render(<App />)
    const progress = screen.getByRole('link', { name: /progress/i })

    fireEvent.click(progress)
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))
    fireEvent.click(progress)
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2))
  })

  it('opens the course drawer from the hamburger', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Open course menu' }))
    const drawer = screen.getByRole('dialog', { name: 'Course' })
    expect(within(drawer).getAllByTestId('module')).toHaveLength(13)
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close course menu' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open course menu' })).toHaveFocus())
  })
})
