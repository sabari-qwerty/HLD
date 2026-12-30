import valid from '../hld-framework/lesson.ts'

const [first, second, ...remaining] = valid.steps

export default {
  ...valid,
  slug: 'bad-slug',
  num: 900,
  summary: 'Broken inline reference [f99].',
  steps: [
    {
      ...first,
      metrics: [
        { id: 'omitted-flag', label: 'Count', value: '1' },
        { id: 'false-flag', label: 'Count', value: '2', illustrative: false },
        { id: 'missing-fact', label: 'Count', value: '3', facts: [`f${100}`] },
      ],
      scene: {
        nodes: [],
        edges: [{ id: 'missing-nodes', from: 'left', to: 'right' }],
        packets: [{ edge: 'missing-edge' }],
      },
    },
    { ...second, short: first.short },
    ...remaining,
  ],
  quiz: [{ ...valid.quiz[0], answer: 2 }, valid.quiz[1]],
  sources: [
    { ...valid.sources[0], claim: 'Different claim' },
    { ...valid.sources[3], cite: 'RFC 1035' },
    { id: 'f101', claim: 'Missing fact', cite: 'SDI1 ch3' },
  ],
}
