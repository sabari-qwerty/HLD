import type { z } from 'zod'
import type { Lesson } from '@/content/schema/lesson'

const lesson = {
  slug: 'hld-framework',
  num: 1,
  title: 'Fixture lesson',
  summary: 'A fixture for content checks [f1].',
  level: 'Beginner',
  minutes: 5,
  learn: ['Gather requirements', 'Draw a boundary', 'Sketch a design'],
  steps: [
    {
      id: 'requirements',
      short: 'Requirements',
      kind: 'problem',
      title: 'Gather requirements',
      body: ['Ask what the design must do.'],
      callouts: [{ kind: 'key-idea', body: 'Start with requirements.', facts: ['f1'] }],
      metrics: [
        { id: 'example', label: 'Example count', value: '2 items', illustrative: true },
        { id: 'reference', label: 'Reference count', value: '1 standard', facts: ['f4'] },
        { id: 'unavailable', label: 'Unavailable', value: null },
        { id: 'status', label: 'Status', value: 'Ready' },
      ],
      scene: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Client', x: 0, y: 0 },
          { id: 'server', kind: 'server', label: 'Server', x: 2, y: 0 },
        ],
        edges: [{ id: 'request', from: 'client', to: 'server' }],
        packets: [{ edge: 'request' }],
      },
    },
    { id: 'sketch', short: 'Sketch', kind: 'naive', title: 'Sketch a design', body: [], scene: { nodes: [] } },
    { id: 'boundary', short: 'Boundary', kind: 'technique', title: 'Draw a boundary', body: ['Use [f2].'], scene: { nodes: [] } },
    { id: 'recap', short: 'Recap', kind: 'recap', title: 'Review the design', body: [], scene: { nodes: [] } },
  ],
  wwh: { why: ['Define success'], when: ['At the start'], how: ['Ask questions'], facts: ['f1'] },
  quiz: [
    { q: 'Where do you start?', options: ['Requirements', 'Implementation'], answer: 0, explain: 'Start with requirements.', facts: ['f1'] },
    { q: 'What helps define scope?', options: ['A budget', 'A boundary'], answer: 1, explain: 'Draw a boundary.', facts: ['f2'] },
  ],
  sources: [
    { id: 'f1', claim: 'Start with the requirements — before sketching a design', cite: 'SDI1 ch3' },
    { id: 'f2', claim: 'Define the system boundary', cite: 'Wikipedia: System context diagram' },
    { id: 'f3', claim: 'Define terms before comparing designs', cite: 'Paper: A design fixture — terminology section' },
    { id: 'f4', claim: 'Include a standard as a reference', cite: 'RFC 1034' },
    { id: 'f5', claim: 'Outline expectations', cite: 'SREW ch1' },
  ],
} satisfies z.input<typeof Lesson>

export default lesson
