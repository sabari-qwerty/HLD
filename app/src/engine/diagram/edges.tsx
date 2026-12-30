import { useId, useLayoutEffect, useRef, useState } from 'react'
import { EdgeLabelRenderer, type Edge, type EdgeProps, type EdgeTypes, type XYPosition } from '@xyflow/react'
import { motion, useTransform, type MotionValue } from 'framer-motion'
import type { DEdge } from '../../content/schema/diagram'
import { packetFrame, type ScheduledPacket } from './playback'

const edgeStyles: Record<DEdge['style'], { label: string; fill: string; background: string; dash?: string }> =
  {
    request: { label: 'request', fill: 'fill-req', background: 'bg-req' },
    response: { label: 'response', fill: 'fill-res', background: 'bg-res' },
    handshake: { label: 'handshake', fill: 'fill-hs', background: 'bg-hs', dash: '3 5' },
    replication: { label: 'replication', fill: 'fill-repl', background: 'bg-repl', dash: '9 4' },
    async: { label: 'async', fill: 'fill-async', background: 'bg-async', dash: '2 5' },
    error: { label: 'error', fill: 'fill-bad', background: 'bg-bad', dash: '7 5' },
  }

type EdgeData = {
  edge: DEdge
  path: string
  label: XYPosition
  packets: ScheduledPacket[]
  elapsed: MotionValue<number>
}

export type FlowEdge = Edge<EdgeData, 'diagram'>
type SamplePath = (progress: number) => XYPosition

function MovingPacket({
  packet,
  elapsed,
  sample,
}: {
  packet: ScheduledPacket
  elapsed: MotionValue<number>
  sample: SamplePath
}) {
  const state = useTransform(elapsed, (time) => packetFrame(packet, time))
  const transform = useTransform(state, ({ progress }) => {
    const { x, y } = sample(progress)
    return `translate(${x}px, ${y}px)`
  })
  const opacity = useTransform(state, (value) => value.opacity)
  const dot = useTransform(state, (value) => (value.dropped ? 0 : 1))
  const cross = useTransform(state, (value) => (value.dropped ? 1 : 0))

  return (
    <motion.g style={{ transform, opacity }} aria-hidden="true">
      <motion.circle
        r={4.8}
        strokeWidth={1.4}
        style={{ opacity: dot }}
        className={`stroke-line ${edgeStyles[packet.style].fill}`}
      />
      <motion.path
        d="M -3.5 -3.5 L 3.5 3.5 M -3.5 3.5 L 3.5 -3.5"
        fill="none"
        strokeWidth={2.4}
        strokeLinecap="round"
        style={{ opacity: cross }}
        className="stroke-bad drop-shadow-[0_0_1px_var(--color-line)]"
      />
    </motion.g>
  )
}

function DiagramEdge({ data }: EdgeProps<FlowEdge>) {
  const marker = useId()
  const path = useRef<SVGPathElement>(null)
  const [sample, setSample] = useState<SamplePath>()
  const geometry = data?.path
  const animated = Boolean(data?.packets.length)
  useLayoutEffect(() => {
    const element = path.current
    if (!animated || !element?.getTotalLength) return
    const length = element.getTotalLength()
    setSample(() => (progress: number) => element.getPointAtLength(length * progress))
  }, [animated, geometry])
  if (!data) return null

  const { edge, label, packets, elapsed } = data
  const broken = edge.broken || edge.style === 'error'
  const stroke = broken ? 'var(--color-bad)' : 'var(--color-line)'
  const dash = edge.broken ? '7 5' : edgeStyles[edge.style].dash

  return (
    <>
      <defs>
        <marker
          id={marker}
          markerWidth="9"
          markerHeight="8"
          refX="9"
          refY="4"
          orient="auto-start-reverse"
          markerUnits="userSpaceOnUse"
        >
          <path d="M 0 0 L 9 4 L 0 8 Z" fill={stroke} />
        </marker>
      </defs>
      <path
        ref={path}
        d={data.path}
        fill="none"
        data-style={edge.style}
        data-broken={broken}
        className={edge.active ? (dash ? 'diagram-edge-dash' : 'diagram-edge-pulse') : undefined}
        style={{ stroke, strokeWidth: edge.active ? 2.9 : 1.7, strokeDasharray: dash }}
        markerStart={edge.bidirectional ? `url(#${marker})` : undefined}
        markerEnd={`url(#${marker})`}
      />
      {sample &&
        packets.map((packet, index) => (
          <MovingPacket key={index} packet={packet} elapsed={elapsed} sample={sample} />
        ))}
      {edge.label && (
        <EdgeLabelRenderer>
          <span
            className="pointer-events-none absolute max-w-[152px] -translate-x-1/2 -translate-y-1/2 rounded-pill border-[1.5px] border-line bg-panel-2 px-2 py-0.5 text-center font-mono text-[10px] leading-tight wrap-break-word text-ink shadow-hard"
            style={{ top: label.y, left: label.x }}
          >
            {edge.label}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

export const edgeTypes = { diagram: DiagramEdge } satisfies EdgeTypes

export function DiagramLegend({ styles }: { styles: readonly DEdge['style'][] }) {
  if (!styles.length) return null
  return (
    <ul
      aria-label="Diagram legend"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-ink-2"
    >
      {styles.map((style, index) => (
        <li key={`${style}-${index}`} className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full border ${style === 'handshake' ? 'border-accent-strong' : 'border-line'} ${edgeStyles[style].background}`}
          />
          {edgeStyles[style].label}
        </li>
      ))}
    </ul>
  )
}
