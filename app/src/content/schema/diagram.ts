/**
 * DIAGRAM CONTRACT. A declarative scene; the engine (src/engine/diagram) renders it.
 * Rendering: React Flow (@xyflow/react) for layout/edges + custom isometric node components
 * + Framer Motion for packets/highlights. Lessons never write rendering code.
 * Shared contract. Do not change without the orchestrator's approval.
 */
import { z } from 'zod'

/** Node visual kinds. The engine provides one isometric component per kind. */
export const NodeKind = z.enum([
  'client',       // laptop
  'mobile',
  'server',       // app server box
  'dns',          // globe on block
  'loadbalancer',
  'cache',
  'database',
  'replica',
  'shard',
  'queue',
  'topic',
  'worker',
  'cdn',
  'storage',      // blob / object store
  'gateway',
  'service',
  'region',       // a group/zone container
  'user',         // person pin
  'note',         // free text bubble
])

export const NodeState = z.enum(['idle', 'active', 'new', 'failed', 'slow', 'dimmed'])

export const DNode = z.object({
  id: z.string(),
  kind: NodeKind,
  label: z.string(),
  sub: z.string().optional(),            // small second line, e.g. "resolver"
  x: z.number(),                          // grid coordinates (0..12 x 0..8), engine maps to px
  y: z.number(),
  state: NodeState.default('idle'),
  badge: z.string().optional(),          // pill above node, e.g. "→ 221.223.195.226"
  tag: z.string().optional(),            // pill below node, e.g. "you"
  parent: z.string().optional(),         // region id for grouping
})

export const EdgeStyle = z.enum(['request', 'response', 'handshake', 'replication', 'async', 'error'])

export const DEdge = z.object({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  style: EdgeStyle.default('request'),
  label: z.string().optional(),          // bubble on the edge, e.g. "where is server.com?"
  bidirectional: z.boolean().default(false),
  active: z.boolean().default(false),    // highlighted + animated
  broken: z.boolean().default(false),    // red dashed (partition / failure)
})

/** Animated dots travelling along edges. Loop until step changes (unless once). */
export const Packet = z.object({
  edge: z.string(),
  style: EdgeStyle.default('request'),
  reverse: z.boolean().default(false),
  delayMs: z.number().default(0),
  durationMs: z.number().default(900),
  count: z.number().int().default(1),
  once: z.boolean().default(false),
  dropAt: z.number().min(0).max(1).optional(), // packet "lost" at fraction of path
})

export const DiagramScene = z.object({
  nodes: z.array(DNode),
  edges: z.array(DEdge).default([]),
  packets: z.array(Packet).default([]),
  legend: z.array(EdgeStyle).default(['request', 'response']),
  caption: z.string().optional(),        // accessible description
})

export type DiagramScene = z.infer<typeof DiagramScene>
export type DNode = z.infer<typeof DNode>
export type DEdge = z.infer<typeof DEdge>
export type Packet = z.infer<typeof Packet>
