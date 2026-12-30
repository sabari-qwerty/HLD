import Fuse from 'fuse.js'
import { allLessons } from '../../content/curriculum'
import { availableSlugs, loadLesson } from '../../content/registry'
import type { Lesson } from '../../content/schema/lesson'
import { glossary } from '../ui/glossary/terms'

export interface SearchItem {
  id: string
  kind: 'lesson' | 'step' | 'term'
  title: string
  /** Second line: module or lesson name, or the definition. */
  context: string
  keywords: string[]
  to: string
  /** The lesson has not been written yet. */
  soon: boolean
}

const available = new Set(availableSlugs)

export const lessonItems: SearchItem[] = allLessons.map((l) => ({
  id: `lesson:${l.slug}`,
  kind: 'lesson',
  title: l.title,
  context: l.moduleTitle,
  keywords: [l.slug.replaceAll('-', ' ')],
  to: `/${l.slug}/1`,
  soon: !available.has(l.slug),
}))

export const termItems: SearchItem[] = glossary.map((t) => ({
  id: `term:${t.id}`,
  kind: 'term',
  title: t.term,
  context: t.definition,
  keywords: t.aliases ?? [],
  to: `/glossary?term=${t.id}`,
  soon: false,
}))

export const stepItems = (lesson: Lesson): SearchItem[] =>
  lesson.steps.map((step, i) => ({
    id: `step:${lesson.slug}:${step.id}`,
    kind: 'step',
    title: step.title,
    context: lesson.title,
    keywords: [step.short],
    to: `/${lesson.slug}/${i + 1}`,
    soon: false,
  }))

/** Step titles live inside the lesson files. A lesson that fails to load is left out. */
export async function loadStepItems(): Promise<SearchItem[]> {
  const loaded = await Promise.allSettled(availableSlugs.map(loadLesson))
  return loaded.flatMap((r) => (r.status === 'fulfilled' && r.value ? stepItems(r.value) : []))
}

/** 0: title starts with the query, 1: a word in the title does, 2: fuzzy match only. */
function rank(title: string, query: string) {
  const text = title.toLowerCase()
  if (text.startsWith(query)) return 0
  return text.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(query)) ? 1 : 2
}

export function createSearch(items: SearchItem[]) {
  const fuse = new Fuse(items, {
    keys: [
      { name: 'title', weight: 3 },
      { name: 'keywords', weight: 2 },
      { name: 'context', weight: 1 },
    ],
    threshold: 0.3,
    ignoreLocation: true,
    ignoreDiacritics: true,
  })

  /** Best matches first; a plain word hit ("dns") beats a match inside a word ("CDNs"). */
  return (query: string, limit: number): SearchItem[] => {
    const q = query.trim().toLowerCase()
    return fuse
      .search(q)
      .map((r) => r.item)
      .sort((a, b) => rank(a.title, q) - rank(b.title, q))
      .slice(0, limit)
  }
}
