export { useProgressSummary } from '../../store/progress'

export interface ProgressSummary {
  /** Slugs of completed lessons. */
  completedSlugs: ReadonlySet<string>
  done: number
  total: number
}
