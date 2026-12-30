import { Position, type Node, type Rect, type XYPosition } from '@xyflow/react'
import type { DEdge, DiagramScene, DNode } from '../../content/schema/diagram'

export type FlowNode = Node<DNode, DNode['kind']>

type Route = {
  path: string
  label: XYPosition
  extent: Rect
}

const NODE_WIDTH = 152
const NODE_HEIGHT = 164
const NODE_STEP_X = 94
const NODE_STEP_Y = 76

function enclosingRect(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((rect) => rect.x))
  const y = Math.min(...rects.map((rect) => rect.y))
  const right = Math.max(...rects.map((rect) => rect.x + rect.width))
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height))
  return { x, y, width: right - x, height: bottom - y }
}

function center(rect: Rect): XYPosition {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

function anchor(node: DNode, bounds: Rect, dx: number, dy: number, maxDistance = Infinity): XYPosition {
  const origin = center(bounds)
  // The block's connection outline follows the sloping faces of its isometric base.
  const boundary =
    node.kind === 'region' || node.kind === 'note'
      ? Math.max(Math.abs(dx) / (bounds.width / 2), Math.abs(dy) / (bounds.height / 2))
      : Math.abs(dx) / 62 + Math.abs(dy) / 36
  const distance = Math.min(1 / boundary, maxDistance / Math.hypot(dx, dy))
  return { x: origin.x + dx * distance, y: origin.y + dy * distance }
}

function pointBounds(...points: XYPosition[]): Rect {
  return enclosingRect(points.map((point) => ({ ...point, width: 0, height: 0 })))
}

function getRoute(source: FlowNode, target: FlowNode, from: Rect, to: Rect, lane: number): Route {
  const start = center(from)
  const end = center(to)
  if (start.x === end.x && start.y === end.y) {
    const left = anchor(source.data, from, -1, -0.35)
    const right = anchor(target.data, to, 1, -0.35)
    const top = Math.min(from.y, to.y) - 28 - Math.abs(lane)
    return {
      path: `M ${left.x} ${left.y} C ${left.x - 14} ${top} ${right.x + 14} ${top} ${right.x} ${right.y}`,
      label: { x: start.x, y: (top * 3 + (left.y + right.y) / 2) / 4 - 12 },
      extent: pointBounds({ x: left.x - 14, y: top }, { x: right.x + 14, y: top }, left, right),
    }
  }

  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  const normal = { x: -dy / length, y: dx / length }
  const bend = {
    x: (start.x + end.x) / 2 + normal.x * lane,
    y: (start.y + end.y) / 2 + normal.y * lane,
  }
  const a = anchor(source.data, from, bend.x - start.x, bend.y - start.y, length * 0.43)
  const b = anchor(target.data, to, bend.x - end.x, bend.y - end.y, length * 0.43)
  const labelSide = lane === 0 ? (normal.y < 0 ? -1 : 1) : Math.sign(lane)
  return {
    path:
      lane === 0 ? `M ${a.x} ${a.y} L ${b.x} ${b.y}` : `M ${a.x} ${a.y} Q ${bend.x} ${bend.y} ${b.x} ${b.y}`,
    label: {
      x: (a.x + b.x + 2 * bend.x) / 4 + normal.x * labelSide * 20,
      y: (a.y + b.y + 2 * bend.y) / 4 + normal.y * labelSide * 20,
    },
    extent: pointBounds(a, bend, b),
  }
}

export function layoutScene(scene: DiagramScene) {
  const rects = new Map<string, Rect>()
  const members = new Map<string, DNode[]>()
  const regions = new Set(scene.nodes.filter((node) => node.kind === 'region').map((node) => node.id))
  for (const node of scene.nodes) {
    if (node.parent && node.parent !== node.id && regions.has(node.parent)) {
      const children = members.get(node.parent) ?? []
      children.push(node)
      members.set(node.parent, children)
    }
  }

  const visiting = new Set<string>()
  function nodeBounds(node: DNode): Rect {
    const cached = rects.get(node.id)
    if (cached) return cached
    const width = node.kind === 'region' ? 184 : NODE_WIDTH
    const height =
      node.kind === 'note'
        ? Math.max(
            68,
            24 +
              Math.ceil(node.label.length / 16) * 16 +
              Math.ceil((node.sub?.length ?? 0) / 16) * 15 +
              (node.badge ? 20 : 0) +
              (node.tag ? 18 : 0),
          )
        : NODE_HEIGHT
    const rect = { x: node.x * NODE_STEP_X - width / 2, y: node.y * NODE_STEP_Y - height / 2, width, height }
    visiting.add(node.id)
    const children = members.get(node.id)?.filter((child) => !visiting.has(child.id))
    const bounds = children?.length ? enclosingRect([rect, ...children.map(nodeBounds)]) : rect
    visiting.delete(node.id)
    const result = children?.length
      ? { x: bounds.x - 18, y: bounds.y - 30, width: bounds.width + 36, height: bounds.height + 48 }
      : bounds
    rects.set(node.id, result)
    return result
  }

  const nodes: FlowNode[] = scene.nodes.map((data) => {
    const { x, y, width, height } = nodeBounds(data)
    return {
      id: data.id,
      type: data.kind,
      data,
      position: { x, y },
      width,
      height,
      zIndex: data.kind === 'region' ? 0 : 2,
      handles: [
        { type: 'target', position: Position.Left, x: 0, y: height / 2, width: 1, height: 1 },
        { type: 'source', position: Position.Right, x: width, y: height / 2, width: 1, height: 1 },
      ],
      ariaRole: 'group',
      ariaLabel: [data.label, data.sub, data.state === 'idle' ? undefined : data.state]
        .filter(Boolean)
        .join(', '),
    }
  })
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const lanes = new Map<string, DEdge[]>()
  const edges = scene.edges.filter((edge) => byId.has(edge.from) && byId.has(edge.to))
  function pairKey(edge: DEdge) {
    return JSON.stringify([edge.from, edge.to].sort())
  }
  for (const edge of edges) {
    const key = pairKey(edge)
    const pair = lanes.get(key) ?? []
    pair.push(edge)
    lanes.set(key, pair)
  }

  const routes = edges.map((edge) => {
    const pair = lanes.get(pairKey(edge))!
    const lane =
      edge.from === edge.to
        ? pair.indexOf(edge) * 26
        : (pair.indexOf(edge) - (pair.length - 1) / 2) * 48 * (edge.from < edge.to ? 1 : -1)
    return {
      edge,
      description: [
        `${byId.get(edge.from)!.data.label} ${edge.bidirectional ? 'and' : 'to'} ${byId.get(edge.to)!.data.label}`,
        edge.label,
        edge.style,
        edge.broken ? 'broken' : undefined,
      ]
        .filter(Boolean)
        .join(', '),
      ...getRoute(byId.get(edge.from)!, byId.get(edge.to)!, rects.get(edge.from)!, rects.get(edge.to)!, lane),
    }
  })
  const labelBounds = routes.flatMap(({ label, edge }) =>
    edge.label ? [{ x: label.x - NODE_WIDTH / 2, y: label.y - 20, width: NODE_WIDTH, height: 40 }] : [],
  )
  const bounds = nodes.length
    ? enclosingRect([...rects.values(), ...routes.map((route) => route.extent), ...labelBounds])
    : null
  return { nodes, routes, bounds }
}
