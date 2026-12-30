/** Learner progress, saved to localStorage. Step numbers are 1-based, like the `#/<slug>/<step>` URL. */
import { useMemo } from 'react'
import { z } from 'zod'
import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { allLessons } from '../content/curriculum'

export const PROGRESS_KEY = 'sbd-progress'

const Step = z.number().int().positive()

/** What is read back from storage. A field that does not parse falls back to empty. */
const Saved = z.object({
  completed: z.array(z.string()).catch([]),
  visited: z.record(z.string(), z.array(Step)).catch({}),
  currentStep: z.record(z.string(), Step).catch({}),
  quiz: z.record(z.string(), z.object({ score: z.number().int().nonnegative(), total: Step })).catch({}),
  last: z.object({ slug: z.string(), step: Step }).nullable().catch(null),
})

export type ProgressData = z.infer<typeof Saved>

export interface ProgressState extends ProgressData {
  /** Records the step being viewed. */
  visitStep: (slug: string, step: number) => void
  setCompleted: (slug: string, completed: boolean) => void
  recordQuiz: (slug: string, score: number, total: number) => void
  reset: () => void
}

const empty: ProgressData = { completed: [], visited: {}, currentStep: {}, quiz: {}, last: null }

/** Storage can be missing or blocked (private mode); progress then lasts for the visit only. */
const safeStorage: StateStorage = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value)
    } catch {
      // keep the in-memory state
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key)
    } catch {
      // nothing to remove
    }
  },
}

export const useProgressStore = create<ProgressState>()(
  persist(
    (set) => ({
      ...empty,
      visitStep: (slug, step) =>
        set((s) => {
          if (!Step.safeParse(step).success) return s
          const seen = s.visited[slug] ?? []
          if (s.currentStep[slug] === step && s.last?.slug === slug && s.last.step === step && seen.includes(step)) return s
          return {
            visited: { ...s.visited, [slug]: seen.includes(step) ? seen : [...seen, step].sort((a, b) => a - b) },
            currentStep: { ...s.currentStep, [slug]: step },
            last: { slug, step },
          }
        }),
      setCompleted: (slug, completed) =>
        set((s) => {
          if (s.completed.includes(slug) === completed) return s
          return { completed: completed ? [...s.completed, slug] : s.completed.filter((x) => x !== slug) }
        }),
      recordQuiz: (slug, score, total) => set((s) => ({ quiz: { ...s.quiz, [slug]: { score, total } } })),
      reset: () => set(empty),
    }),
    {
      name: PROGRESS_KEY,
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      merge: (saved, current) => {
        const parsed = Saved.safeParse(saved)
        return parsed.success ? { ...current, ...parsed.data } : current
      },
    },
  ),
)

const knownSlugs = new Set(allLessons.map((l) => l.slug))

/** Course-wide totals, for the sidebar's `done/total` counts. */
export function useProgressSummary() {
  const completed = useProgressStore((s) => s.completed)
  return useMemo(() => {
    const completedSlugs: ReadonlySet<string> = new Set(completed.filter((slug) => knownSlugs.has(slug)))
    return { completedSlugs, done: completedSlugs.size, total: allLessons.length }
  }, [completed])
}
