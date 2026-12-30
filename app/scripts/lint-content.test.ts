// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { lintLessons } from './lint-content.ts'

describe('content lint', () => {
  const fixtures = new URL('./__fixtures__/', import.meta.url)

  it('accepts a schema-valid lesson with matching citations, metrics, and diagrams', async () => {
    const reports = await lintLessons(fixtures)
    expect(reports).toContainEqual({ slug: 'hld-framework', errors: [] })
  })

  it('reports malformed and inconsistent lesson content', async () => {
    const reports = await lintLessons(fixtures)
    const errors = reports.find(({ slug }) => slug === 'estimation')?.errors.join('\n')

    expect(errors).toContain('num 900 should be 3')
    expect(errors).toContain('slug "bad-slug" must match folder "estimation"')
    expect(errors).toContain('f6 has an unknown source in "DDIAExtra p.1"')
    expect(errors).toContain('expected "- f<N>: <claim> — <cite>"')
    expect(errors).toContain('duplicate fact f1')
    expect(errors).toContain('f99 is not defined in facts.md')
    expect(errors).toContain('f100 is not defined in facts.md')
    expect(errors).toContain('f101 is not defined in facts.md')
    expect(errors).toContain('sources: f1 must match the claim and citation in facts.md')
    expect(errors).toContain('sources: f4 must match the claim and citation in facts.md')
    expect(errors).toContain('metric "omitted-flag" needs illustrative: true or a fact')
    expect(errors).toContain('metric "false-flag" needs illustrative: true or a fact')
    expect(errors).toContain('answer index 2 is out of range')
    expect(errors).toContain('has from node "left" which does not exist')
    expect(errors).toContain('has to node "right" which does not exist')
    expect(errors).toContain('uses edge "missing-edge" which does not exist')
    expect(errors).toContain('duplicate short label "Requirements"')
  })

  it('requires a curriculum entry, facts file, and schema-valid default export', async () => {
    const reports = await lintLessons(fixtures)
    const errors = reports.find(({ slug }) => slug === 'unknown-lesson')?.errors.join('\n')

    expect(errors).toContain('Folder slug is missing from curriculum.json')
    expect(errors).toContain('Could not read facts.md')
    expect(errors).toContain('lesson.ts default export:')
  })
})
