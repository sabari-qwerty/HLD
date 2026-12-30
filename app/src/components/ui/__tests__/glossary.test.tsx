import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { findBySlug } from '../../../content/curriculum'
import { Glossary, glossary } from '..'

const show = (path = '/glossary') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Glossary />
    </MemoryRouter>,
  )

describe('glossary', () => {
  it('has unique ids and links only to real lessons', () => {
    expect(new Set(glossary.map((t) => t.id)).size).toBe(glossary.length)
    for (const t of glossary) expect(findBySlug(t.lesson), t.lesson).toBeDefined()
  })

  it('filters by term or alias', () => {
    show()
    const input = screen.getByRole('searchbox', { name: 'Filter terms' })
    fireEvent.change(input, { target: { value: 'time to live' } })
    expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual(['TTL'])

    fireEvent.change(input, { target: { value: 'qqqq' } })
    expect(screen.getByText(/No terms match/)).toBeInTheDocument()
  })

  it('highlights the term from the URL', () => {
    const { container } = show('/glossary?term=quorum')
    expect(container.querySelector('[aria-current="true"]')).toHaveTextContent('Quorum')
  })
})
