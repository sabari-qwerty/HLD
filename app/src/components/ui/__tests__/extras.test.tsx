import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useProgressStore } from '../../../store'
import { Citation, InlineText, LessonExtras, Quiz, SourcesContext, SourcesPanel, WhyWhenHowCard } from '..'
import { lesson } from './fixture'

beforeAll(() => {
  // Radix measures the tooltip arrow; jsdom has no ResizeObserver.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

beforeEach(() => {
  useProgressStore.getState().reset()
})

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

describe('Why / When / How', () => {
  it('shows all five lists with inline formatting and citations', () => {
    render(
      <SourcesContext value={lesson.sources}>
        <WhyWhenHowCard wwh={lesson.wwh} />
      </SourcesContext>,
    )
    for (const name of ['Why', 'When', 'How', 'When NOT to', 'Trade-offs']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument()
    }
    expect(screen.getByText('sizing').tagName).toBe('STRONG')
    expect(screen.getByText('rates').tagName).toBe('CODE')
    expect(screen.getAllByRole('button', { name: 'Source f1' })).toHaveLength(2)
  })

  it('leaves out the empty optional lists', () => {
    render(<WhyWhenHowCard wwh={{ ...lesson.wwh, whenNot: [], tradeoffs: [], facts: [] }} />)
    expect(screen.queryByRole('heading', { name: 'When NOT to' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Trade-offs' })).not.toBeInTheDocument()
  })

  it('leaves a lone asterisk or multiplication alone', () => {
    const { container } = render(<InlineText>{'2 * 3 * 4 and *really*'}</InlineText>)
    expect(container).toHaveTextContent('2 * 3 * 4 and really')
    expect(container.querySelectorAll('em')).toHaveLength(1)
  })
})

describe('citations', () => {
  it('resolves a fact id to its source on click', async () => {
    render(
      <SourcesContext value={lesson.sources}>
        <Citation id="f2" />
      </SourcesContext>,
    )
    const trigger = screen.getByRole('button', { name: 'Source f2' })
    // A real tap: pointerdown, then click. The tooltip must survive both.
    fireEvent.pointerDown(trigger)
    fireEvent.click(trigger)

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Peaks exceed averages')
    expect(tooltip).toHaveTextContent('UDS p.20')
  })

  it('opens on keyboard focus', async () => {
    render(
      <SourcesContext value={lesson.sources}>
        <Citation id="f1" />
      </SourcesContext>,
    )
    fireEvent.focus(screen.getByRole('button', { name: 'Source f1' }))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('SDI1 p.10')
  })

  it('stays open when focusing the chip scrolls the page', async () => {
    render(<Citation id="f1" />)
    fireEvent.focus(screen.getByRole('button', { name: 'Source f1' }))
    fireEvent.scroll(document)
    expect(await screen.findByRole('tooltip')).toBeInTheDocument()
  })

  it('says so when a fact id has no source', async () => {
    render(<Citation id="f9" />)
    click('Source f9')
    expect(await screen.findByRole('tooltip')).toHaveTextContent('not listed')
  })

  it('numbers the sources panel by fact id', () => {
    render(<SourcesPanel sources={lesson.sources} />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[1]).toHaveTextContent('f2')
    expect(items[1]).toHaveTextContent('Peaks exceed averages (UDS p.20)')
  })
})

describe('quiz', () => {
  it('gives feedback per question, scores, and restarts', () => {
    const onComplete = vi.fn()
    render(<Quiz questions={lesson.quiz} onComplete={onComplete} />)

    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument()
    expect(screen.queryByText('Because of the first fact.')).not.toBeInTheDocument()

    click(/Right one/)
    expect(screen.getByRole('status')).toHaveTextContent('Correct')
    expect(screen.getByRole('status')).toHaveTextContent('Because of the first fact.')
    expect(within(screen.getByRole('status')).getByRole('button', { name: 'Source f1' })).toBeInTheDocument()

    click('Next question')
    expect(screen.getByText('Second question?')).toHaveFocus()

    click(/Wrong two/)
    expect(screen.getByRole('status')).toHaveTextContent('Not quite')
    expect(screen.getByRole('button', { name: /Right two.*correct answer/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Wrong two.*incorrect/ })).toBeInTheDocument()

    click('See result')
    expect(screen.getByText('You got 1 of 2 right.')).toHaveFocus()
    expect(onComplete).toHaveBeenCalledExactlyOnceWith(1, 2)

    click('Try again')
    expect(screen.getByText('First question?')).toBeInTheDocument()
  })

  it('accepts only the first answer', () => {
    render(<Quiz questions={lesson.quiz} />)
    click(/Wrong one/)
    click(/Right one/)
    expect(screen.getByRole('status')).toHaveTextContent('Not quite')
    click('Next question')
    click(/Right two/)
    click('See result')
    expect(screen.getByText('You got 1 of 2 right.')).toBeInTheDocument()
  })
})

describe('lesson extras', () => {
  it('records the quiz score and toggles completion', () => {
    render(<LessonExtras lesson={lesson} />)

    click(/Right one/)
    click('Next question')
    click(/Right two/)
    click('See result')
    expect(useProgressStore.getState().quiz.estimation).toEqual({ score: 2, total: 2 })

    click('Mark lesson complete')
    expect(useProgressStore.getState().completed).toEqual(['estimation'])
    click('Lesson completed')
    expect(useProgressStore.getState().completed).toEqual([])
  })
})
