/**
 * LESSON CONTRACT. Every lesson file default-exports a `Lesson`.
 * Engine, player, layout and content agents ALL code against this file.
 * Do not change this file without the orchestrator's approval (it is a shared contract).
 */
import { z } from 'zod'
import { DiagramScene } from './diagram'

/** A citation id defined in the lesson's facts.md, e.g. "f3". */
export const FactRef = z.string().regex(/^f\d+$/)

export const StepKind = z.enum([
  'problem',     // scenario / pain point
  'naive',       // the beginner's first attempt
  'break',       // where the naive approach fails
  'technique',   // the concept that fixes it
  'tradeoff',
  'case',        // a worked example / variation
  'recap',
])

export const Callout = z.object({
  kind: z.enum(['key-idea', 'good-to-know', 'warning', 'anti-pattern']),
  title: z.string().optional(),
  body: z.string(),          // inline markdown (bold, `code`, *em*)
  facts: z.array(FactRef).default([]),
})

/** One metric tile shown above the diagram (e.g. "DNS lookup 24 ms"). */
export const Metric = z.object({
  id: z.string(),
  label: z.string(),
  icon: z.string().optional(),         // lucide icon name
  value: z.string().nullable(),        // null renders "—"
  emphasis: z.boolean().optional(),    // green left border like "Total"
  illustrative: z.boolean().default(true), // numbers are illustrative unless cited
  facts: z.array(FactRef).default([]),
})

export const Step = z.object({
  id: z.string(),
  short: z.string().max(22),     // label in the "In this lesson" stepper
  kind: StepKind,
  title: z.string(),             // right-panel heading
  body: z.array(z.string()),     // paragraphs, inline markdown
  callouts: z.array(Callout).default([]),
  whatChanged: z.array(z.string()).default([]), // "+ DNS resolver"
  metrics: z.array(Metric).default([]),
  scene: DiagramScene,           // full scene state for this step (declarative, not a diff)
  facts: z.array(FactRef).default([]),
})

/** Why / When / How — the three questions every lesson must answer. */
export const WhyWhenHow = z.object({
  why: z.array(z.string()).min(1),
  when: z.array(z.string()).min(1),
  whenNot: z.array(z.string()).default([]),
  how: z.array(z.string()).min(1),
  tradeoffs: z.array(z.string()).default([]),
  facts: z.array(FactRef).default([]),
})

export const QuizQuestion = z.object({
  q: z.string(),
  options: z.array(z.string()).min(2).max(5),
  answer: z.number().int().nonnegative(),
  explain: z.string(),
  facts: z.array(FactRef).min(1),
})

export const Source = z.object({
  id: FactRef,
  claim: z.string(),
  cite: z.string(),   // "DDIA p.349", "SRE 'Handling Overload' § Load Shedding", "Wikipedia: Geohash"
})

export const Lesson = z.object({
  num: z.number().int(),            // curriculum number (1..117)
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  summary: z.string(),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  minutes: z.number().int(),
  learn: z.array(z.string()).min(3).max(6),  // "You'll learn" checklist
  steps: z.array(Step).min(4),
  wwh: WhyWhenHow,
  quiz: z.array(QuizQuestion).min(2).max(5),
  sources: z.array(Source).min(1),
  prereqs: z.array(z.string()).default([]),  // slugs
})

export type Lesson = z.infer<typeof Lesson>
export type Step = z.infer<typeof Step>
export type Metric = z.infer<typeof Metric>
export type Callout = z.infer<typeof Callout>
export type QuizQuestion = z.infer<typeof QuizQuestion>
