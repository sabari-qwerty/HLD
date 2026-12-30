import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Lesson } from '@/content/schema/lesson'
import { LessonPlayer, useDiagramPlayback } from './index'

const lesson = Lesson.parse({
  num: 1,
  slug: 'a-sample-lesson',
  title: 'Design a service',
  summary: 'Trace a request through a small service.',
  level: 'Beginner',
  minutes: 8,
  learn: ['Identify a constraint', 'Draw the request path', 'Review the design'],
  steps: [
    {
      id: 'frame',
      short: 'Frame',
      kind: 'problem',
      title: 'Frame the problem',
      body: ['Start with the **goal**.'],
      metrics: [{ id: 'total', label: 'Total', value: null, emphasis: true }],
      scene: { nodes: [] },
    },
    {
      id: 'sketch',
      short: 'Sketch',
      kind: 'technique',
      title: 'Sketch the request path',
      body: ['Identify the `client` and the server.'],
      callouts: [{ kind: 'good-to-know', body: 'Start with *one* request.' }],
      whatChanged: ['+ Client'],
      metrics: [{ id: 'total', label: 'Total', value: '25 ms', emphasis: true }],
      scene: { nodes: [{ id: 'client', kind: 'client', label: 'Client', x: 1, y: 1 }] },
    },
    {
      id: 'check',
      short: 'Check',
      kind: 'tradeoff',
      title: 'Check the constraints',
      body: [],
      scene: { nodes: [] },
    },
    {
      id: 'review',
      short: 'Review',
      kind: 'recap',
      title: 'Review the design',
      body: [],
      scene: { nodes: [] },
    },
  ],
  wwh: { why: ['A goal'], when: ['A service'], how: ['A sketch'] },
  quiz: [
    {
      q: 'What comes first?',
      options: ['Goal', 'Trade-off'],
      answer: 0,
      explain: 'Start here.',
      facts: ['f1'],
    },
    { q: 'What comes next?', options: ['Goal', 'Sketch'], answer: 1, explain: 'Draw it.', facts: ['f1'] },
  ],
  sources: [{ id: 'f1', claim: 'A sample claim', cite: 'Test fixture' }],
})

it('moves the diagram, metrics, explanation, and checklist together as steps change', () => {
  render(
    <LessonPlayer
      lesson={lesson}
      renderDiagram={(scene, step) => (
        <div>
          {step.short}: {scene.nodes[0]?.label ?? 'Empty'}
        </div>
      )}
    />,
  )

  expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
  expect(screen.getByText('—')).toBeVisible()
  expect(screen.getByText('Frame: Empty')).toBeVisible()

  fireEvent.click(screen.getByRole('button', { name: 'Next: Sketch' }))

  expect(screen.getByRole('heading', { name: 'Sketch the request path' })).toBeVisible()
  expect(screen.getByText('Sketch: Client')).toBeVisible()
  expect(screen.getByText('25 ms')).toBeVisible()
  expect(screen.getByText('Good to know')).toBeVisible()
  expect(screen.getByText('client', { selector: 'code' })).toBeVisible()
  expect(screen.getByText('Client', { exact: true })).toBeVisible()

  const checklist = screen.getByRole('region', { name: "You'll learn" })
  expect(within(checklist).getByText('Reached:')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Step 4: Review' }))
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  expect(within(checklist).getAllByText('Reached:')).toHaveLength(3)
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByRole('heading', { name: 'Check the constraints' })).toBeVisible()
  expect(within(checklist).getAllByText('Reached:')).toHaveLength(3)
})

function press(target: HTMLElement, key: string, code = key) {
  fireEvent.keyDown(target, { key, code })
  fireEvent.keyUp(target, { key, code })
}

it('supports step and playback shortcuts without stealing input or native button keys', () => {
  function Diagram() {
    const { paused, replayKey } = useDiagramPlayback()
    return (
      <output>
        {paused ? 'Paused' : 'Playing'} · {replayKey}
      </output>
    )
  }

  render(
    <>
      <input aria-label="Search" />
      <LessonPlayer lesson={lesson} renderDiagram={() => <Diagram />} />
    </>,
  )

  press(screen.getByRole('textbox'), 'ArrowRight')
  expect(screen.getByRole('heading', { name: 'Frame the problem' })).toBeVisible()
  press(document.body, 'ArrowRight')
  expect(screen.getByRole('heading', { name: 'Sketch the request path' })).toBeVisible()
  press(document.body, 'ArrowLeft')
  expect(screen.getByRole('heading', { name: 'Frame the problem' })).toBeVisible()

  const replay = screen.getByRole('button', { name: 'Replay step' })
  expect(fireEvent.keyDown(replay, { key: ' ', code: 'Space' })).toBe(true)
  fireEvent.keyUp(replay, { key: ' ', code: 'Space' })
  expect(screen.getByRole('status')).toHaveTextContent('Playing · 0')

  press(document.body, ' ', 'Space')
  expect(screen.getByRole('status')).toHaveTextContent('Paused · 0')
  expect(screen.getByRole('button', { name: 'Resume' })).toBeVisible()
  press(document.body, 'r', 'KeyR')
  expect(screen.getByRole('status')).toHaveTextContent('Playing · 1')

  fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
  expect(screen.getByRole('status')).toHaveTextContent('Paused · 1')
  fireEvent.click(replay)
  expect(screen.getByRole('status')).toHaveTextContent('Playing · 2')
})

it('renders the controlled step and sends navigation requests to the shell', () => {
  const onStepChange = vi.fn()
  const { rerender } = render(<LessonPlayer lesson={lesson} stepIndex={2} onStepChange={onStepChange} />)

  expect(screen.getByRole('heading', { name: 'Check the constraints' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(onStepChange).toHaveBeenCalledWith(1)

  rerender(<LessonPlayer lesson={lesson} stepIndex={1} onStepChange={onStepChange} />)
  expect(screen.getByRole('heading', { name: 'Sketch the request path' })).toBeVisible()
  expect(screen.getByRole('button', { current: 'step' })).toHaveAccessibleName('Step 2: Sketch')
})

it('starts a new session when the lesson changes', () => {
  const { rerender } = render(<LessonPlayer lesson={lesson} />)
  fireEvent.click(screen.getByRole('button', { name: 'Step 4: Review' }))
  fireEvent.click(screen.getByRole('button', { name: 'Pause' }))

  rerender(<LessonPlayer lesson={{ ...lesson, slug: 'another-lesson' }} />)
  expect(screen.getByRole('heading', { name: 'Frame the problem' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Pause' })).toBeVisible()
  expect(screen.queryByText('Reached:')).toBeNull()
})
