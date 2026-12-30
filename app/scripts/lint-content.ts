import { readFile } from 'node:fs/promises'
import type { z } from 'zod'
import curriculum from '../src/content/curriculum.json' with { type: 'json' }
import { Lesson } from '../src/content/schema/lesson.ts'
import { lessonsRoot, listLessonFolders } from './lesson-folders.ts'

const curriculumNumbers = new Map(
  curriculum.flatMap((module) => module.lessons.map(({ slug, num }) => [slug, num] as const)),
)
const knownSource = /^(?:(?:DDIA|UDS|SDI1|SDI2|FoSA|SRE|SREW|BSRS|BM|APISEC|RFC)(?=\s|:|$)|Wikipedia:|Paper:|Docs:)/
const factEntry = /^- (f\d+):\s+(.+)$/
const factId = /\bf\d+\b/g

type Fact = { claim: string; cite: string }

function parseFacts(markdown: string, errors: string[]) {
  const facts = new Map<string, Fact>()
  for (const [index, line] of markdown.split(/\r?\n/).entries()) {
    const text = line.trim()
    if (!text || /^#{1,6}\s/.test(text)) continue

    const entry = factEntry.exec(text)
    const location = `facts.md:${index + 1}`
    const body = entry?.[2] ?? ''
    const separators = [...body.matchAll(/\s+—\s+/g)]
    const delimiter = separators.find((separator) => (
      knownSource.test(body.slice(separator.index + separator[0].length))
    )) ?? separators[0]
    const claim = delimiter && body.slice(0, delimiter.index).trim()
    const cite = delimiter && body.slice(delimiter.index + delimiter[0].length).trim()
    if (!entry || !claim || !cite) {
      errors.push(`${location}: expected "- f<N>: <claim> — <cite>"`)
      continue
    }

    const id = entry[1]
    if (!knownSource.test(cite)) errors.push(`${location}: ${id} has an unknown source in "${cite}"`)
    if (facts.has(id)) {
      errors.push(`${location}: duplicate fact ${id}`)
      continue
    }
    facts.set(id, { claim, cite })
  }
  return facts
}

function collectFactIds(value: unknown, ids: Set<string>) {
  if (typeof value === 'string') {
    for (const id of value.match(factId) ?? []) ids.add(id)
  } else if (value && typeof value === 'object') {
    for (const child of Object.values(value)) collectFactIds(child, ids)
  }
}

async function lintLesson(folder: URL, slug: string) {
  const errors: string[] = []
  const lessonFile = new URL('lesson.ts', folder)
  const num = curriculumNumbers.get(slug)
  if (num === undefined) errors.push('Folder slug is missing from curriculum.json')

  let facts: Map<string, Fact> | undefined
  try {
    facts = parseFacts(await readFile(new URL('facts.md', folder), 'utf8'), errors)
  } catch (error) {
    errors.push(`Could not read facts.md: ${(error as Error).message}`)
  }

  let source: string
  let value: unknown
  try {
    source = await readFile(lessonFile, 'utf8')
    value = (await import(lessonFile.href)).default
  } catch (error) {
    errors.push(`Could not load lesson.ts: ${(error as Error).message}`)
    return errors
  }

  const result = Lesson.safeParse(value)
  if (!result.success) {
    for (const issue of result.error.issues) {
      errors.push(`lesson.ts${issue.path.length ? ` (${issue.path.join('.')})` : ' default export'}: ${issue.message}`)
    }
    return errors
  }

  const lesson = result.data
  if (lesson.slug !== slug) errors.push(`lesson.ts: slug "${lesson.slug}" must match folder "${slug}"`)
  if (num !== undefined && lesson.num !== num) {
    errors.push(`lesson.ts: num ${lesson.num} should be ${num} per curriculum.json`)
  }

  if (facts) {
    const ids = new Set(source.match(factId) ?? [])
    collectFactIds(lesson, ids)
    for (const id of ids) {
      if (!facts.has(id)) errors.push(`lesson.ts: ${id} is not defined in facts.md`)
    }
    for (const { id, claim, cite } of lesson.sources) {
      const fact = facts.get(id)
      if (fact && (claim !== fact.claim || cite !== fact.cite)) {
        errors.push(`sources: ${id} must match the claim and citation in facts.md`)
      }
    }
  }

  const shortLabels = new Set<string>()
  // Zod defaults illustrative to true, so check the original, validated input.
  const input = value as z.input<typeof Lesson>
  for (const [index, step] of lesson.steps.entries()) {
    const location = `steps[${index}] (${step.id})`
    if (shortLabels.has(step.short)) errors.push(`${location}: duplicate short label "${step.short}"`)
    shortLabels.add(step.short)

    for (const metric of input.steps[index].metrics ?? []) {
      if (metric.value !== null && /\d/.test(metric.value) && metric.illustrative !== true && !metric.facts?.length) {
        errors.push(`${location}: metric "${metric.id}" needs illustrative: true or a fact`)
      }
    }

    const nodeIds = new Set(step.scene.nodes.map((node) => node.id))
    const edgeIds = new Set(step.scene.edges.map((edge) => edge.id))
    for (const edge of step.scene.edges) {
      for (const endpoint of ['from', 'to'] as const) {
        if (!nodeIds.has(edge[endpoint])) {
          errors.push(`${location}: edge "${edge.id}" has ${endpoint} node "${edge[endpoint]}" which does not exist`)
        }
      }
    }
    for (const [packetIndex, packet] of step.scene.packets.entries()) {
      if (!edgeIds.has(packet.edge)) {
        errors.push(`${location}: packet ${packetIndex + 1} uses edge "${packet.edge}" which does not exist`)
      }
    }
  }

  for (const [index, question] of lesson.quiz.entries()) {
    if (question.answer >= question.options.length) {
      errors.push(`quiz[${index}]: answer index ${question.answer} is out of range for ${question.options.length} options`)
    }
  }

  return errors
}

export async function lintLessons(root = lessonsRoot) {
  const folders = await listLessonFolders(root)
  return Promise.all(folders.map(async (slug) => ({
    slug,
    errors: await lintLesson(new URL(`${encodeURIComponent(slug)}/`, root), slug),
  })))
}

if (import.meta.main) {
  try {
    const reports = await lintLessons()
    const failures = reports.filter(({ errors }) => errors.length > 0).length
    for (const { slug, errors } of reports) {
      console.log(`${errors.length ? 'FAIL' : 'PASS'} ${slug}`)
      for (const error of errors) console.log(`  - ${error}`)
    }
    console.log(`Checked ${reports.length} lessons. ${failures} failed.`)
    if (failures) process.exitCode = 1
  } catch (error) {
    console.error(`Content lint failed: ${(error as Error).message}`)
    process.exitCode = 1
  }
}
