import { createContext } from 'react'
import type { Lesson } from '../../content/schema/lesson'

export type Source = Lesson['sources'][number]

/** The current lesson's sources, so any citation below can resolve its fact id. */
export const SourcesContext = createContext<readonly Source[]>([])
