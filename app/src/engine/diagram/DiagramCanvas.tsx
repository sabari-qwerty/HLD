import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getViewportForBounds, ReactFlow } from '@xyflow/react'
import { useReducedMotion } from 'framer-motion'
import { twMerge } from 'tailwind-merge'
import type { DiagramScene } from '../../content/schema/diagram'
import { DiagramLegend, edgeTypes, type FlowEdge } from './edges'
import { layoutScene } from './layout'
import { nodeTypes } from './nodes'
import { schedulePackets, usePacketClock } from './playback'
import '@xyflow/react/dist/base.css'
import './diagram.css'

export interface DiagramCanvasProps {
  /** Pass a stable scene reference for each lesson step. A different scene rewinds playback. */
  scene: DiagramScene
  paused?: boolean
  /** Change this value to rewind playback on the current scene. */
  replayKey?: number
  className?: string
  /** Set to false when the lesson player places the legend beside its controls. */
  showLegend?: boolean
}

const originViewport = { x: 0, y: 0, zoom: 1 }
const noPackets: ReturnType<typeof schedulePackets> = []

export function DiagramCanvas({
  scene,
  paused = false,
  replayKey = 0,
  className,
  showLegend = true,
}: DiagramCanvasProps) {
  const surface = useRef<HTMLDivElement>(null)
  const id = useId()
  const [size, setSize] = useState({ width: 0, height: 0 })
  const reducedMotion = useReducedMotion()
  const { nodes, routes, bounds } = useMemo(() => layoutScene(scene), [scene])
  const packetsByEdge = useMemo(() => {
    const packets = new Map<string, ReturnType<typeof schedulePackets>>()
    if (reducedMotion) return packets
    const visibleEdges = new Set(routes.map(({ edge }) => edge.id))
    for (const packet of scene.packets) {
      if (!visibleEdges.has(packet.edge)) continue
      const scheduled = packets.get(packet.edge) ?? []
      scheduled.push(...schedulePackets([packet]))
      packets.set(packet.edge, scheduled)
    }
    return packets
  }, [reducedMotion, routes, scene.packets])
  const packets = useMemo(() => Array.from(packetsByEdge.values()).flat(), [packetsByEdge])
  const elapsed = usePacketClock(scene, replayKey, paused, packets)
  const edges = useMemo<FlowEdge[]>(
    () =>
      routes.map(({ edge, path, label, description }) => ({
        id: edge.id,
        type: 'diagram',
        source: edge.from,
        target: edge.to,
        zIndex: 1,
        ariaLabel: description,
        data: { edge, path, label, packets: packetsByEdge.get(edge.id) ?? noPackets, elapsed },
      })),
    [routes, packetsByEdge, elapsed],
  )

  useLayoutEffect(() => {
    const element = surface.current
    if (!element) return
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const viewport = useMemo(
    () =>
      bounds && size.width && size.height
        ? getViewportForBounds(bounds, size.width, size.height, 0.01, 1.35, '20px')
        : originViewport,
    [bounds, size],
  )

  return (
    <div
      role="group"
      aria-label={scene.caption ?? 'System diagram'}
      data-paused={paused}
      className={twMerge(
        'diagram-canvas grid h-[clamp(240px,45vw,430px)] min-w-0 grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-card bg-canvas',
        className,
      )}
    >
      <div ref={surface} className="relative min-h-0">
        <ReactFlow
          id={id}
          proOptions={{ hideAttribution: true }}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          viewport={viewport}
          minZoom={0.01}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          zIndexMode="manual"
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          panActivationKeyCode={null}
          zoomActivationKeyCode={null}
          preventScrolling={false}
          disableKeyboardA11y
        />
      </div>
      {showLegend && scene.legend.length > 0 && (
        <div className="px-3 pb-2">
          <DiagramLegend styles={scene.legend} />
        </div>
      )}
    </div>
  )
}
