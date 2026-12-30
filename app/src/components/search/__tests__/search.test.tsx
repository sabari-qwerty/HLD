import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { useSearchStore } from '../../../store'
import { lesson } from '../../ui/__tests__/fixture'
import { openSearch, SearchPalette } from '..'
import { createSearch, lessonItems, stepItems, termItems } from '../searchIndex'

beforeAll(() => {
  // cmdk needs both; jsdom has neither.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.scrollIntoView ??= () => {}
})

afterEach(() => {
  useSearchStore.setState({ open: false })
})

function Where() {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname + search}</output>
}

function show() {
  render(
    <MemoryRouter>
      <SearchPalette />
      <Where />
    </MemoryRouter>,
  )
}

const press = (modifier: 'ctrlKey' | 'metaKey', target: Element = document.body) => {
  fireEvent.keyDown(target, { key: 'k', code: 'KeyK', [modifier]: true })
  fireEvent.keyUp(target, { key: 'k', code: 'KeyK', [modifier]: true })
}

const type = (value: string) => fireEvent.change(screen.getByRole('combobox'), { target: { value } })

describe('search index', () => {
  const search = createSearch(lessonItems)

  it('covers every lesson in the curriculum', () => {
    expect(lessonItems).toHaveLength(117)
  })

  it('ranks a whole-word hit above a hit inside a word', () => {
    expect(search('dns', 3)[0].title).toMatch(/^DNS deep dive/)
  })

  it('tolerates a typo and returns nothing for nonsense', () => {
    expect(search('idempotncy', 3)[0].to).toBe('/idempotency-keys-safe-retries/1')
    expect(search('zzzzqqq', 3)).toEqual([])
  })

  it('finds glossary terms by alias', () => {
    expect(createSearch(termItems)('https', 3)[0].title).toBe('TLS')
  })

  it('turns lesson steps into 1-based links', () => {
    const [item] = createSearch(stepItems(lesson))('zebra', 3)
    expect(item).toMatchObject({ to: '/estimation/1', context: 'Estimation' })
  })
})

describe('search palette', () => {
  it.each(['ctrlKey', 'metaKey'] as const)('toggles with %s + K, also from its own input', async (modifier) => {
    show()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    press(modifier)
    const input = await screen.findByRole('combobox')
    expect(screen.getByRole('dialog', { name: /search/i })).toBeInTheDocument()
    expect(input).toHaveFocus()

    press(modifier, input)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens from openSearch, lists the course, and goes to the chosen lesson', async () => {
    show()
    openSearch()
    expect(await screen.findAllByRole('option')).toHaveLength(117)

    type('consistent hashing')
    await waitFor(() => expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true'))
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })

    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/consistent-hashing/1'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('starts empty on every opening and reports no matches', async () => {
    show()
    openSearch()
    await screen.findByRole('combobox')
    type('zzzzqqq')
    expect(screen.getByText(/Nothing matches/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Close search' }))
    openSearch()
    expect(await screen.findByRole('combobox')).toHaveValue('')
  })

  it('links a glossary hit to the glossary', async () => {
    show()
    openSearch()
    await screen.findByRole('combobox')
    type('bloom filter')
    fireEvent.click(screen.getByRole('option', { name: /wrongly say an item is present/ }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/glossary?term=bloom-filter'))
  })
})
