import type { Lesson } from '../../../content/schema/lesson'

export const lesson: Lesson = {
  num: 3,
  slug: 'estimation',
  title: 'Estimation',
  summary: 'A test lesson.',
  level: 'Beginner',
  minutes: 5,
  learn: ['one', 'two', 'three'],
  steps: [
    { id: 'a', short: 'Start', kind: 'problem', title: 'Zebra traffic spike', body: [], callouts: [], whatChanged: [], metrics: [], scene: { nodes: [], edges: [], packets: [], legend: [] }, facts: [] },
  ],
  wwh: { why: ['Because **sizing** matters [f1]'], when: ['Early on'], whenNot: ['Never skip it'], how: ['Multiply `rates`'], tradeoffs: ['Speed over precision'], facts: ['f1'] },
  quiz: [
    { q: 'First question?', options: ['Right one', 'Wrong one'], answer: 0, explain: 'Because of the first fact.', facts: ['f1'] },
    { q: 'Second question?', options: ['Wrong two', 'Right two'], answer: 1, explain: 'Because of the second fact.', facts: ['f2'] },
  ],
  sources: [
    { id: 'f1', claim: 'Sizing comes first', cite: 'SDI1 p.10' },
    { id: 'f2', claim: 'Peaks exceed averages', cite: 'UDS p.20' },
  ],
  prereqs: [],
}
