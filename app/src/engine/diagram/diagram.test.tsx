import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagramScene, NodeKind, NodeState } from '../../content/schema/diagram'
import { DiagramCanvas, useDiagramPlayback } from './index'
import { layoutScene } from './layout'
import { packetFrame, schedulePackets } from './playback'

const scene = DiagramScene.parse({
  caption: 'A browser resolves a domain',
  nodes: [
    { id: 'dns', label: 'DNS resolver', kind: 'dns', x: 6, y: 1, parent: 'region', state: 'new' },
    { id: 'browser', label: 'Browser', tag: 'you', kind: 'client', x: 2, y: 4, state: 'active' },
    { id: 'region', label: 'Local network', kind: 'region', x: 6, y: 2 },
  ],
  edges: [
    {
      id: 'lookup',
      from: 'browser',
      to: 'dns',
      active: true,
      broken: true,
      bidirectional: true,
      label: 'Resolve domain',
    },
    { id: 'answer', from: 'dns', to: 'browser', style: 'response' },
    { id: 'missing', from: 'dns', to: 'unknown' },
  ],
  packets: [{ edge: 'lookup', durationMs: 800, delayMs: 20, count: 2, once: true }],
  legend: ['request', 'response', 'handshake'],
})

describe('scene layout', () => {
  it('includes region members without making their coordinates relative', () => {
    const { nodes } = layoutScene(scene)
    const member = nodes.find((node) => node.id === 'dns')!
    const region = nodes.find((node) => node.id === 'region')!
    expect(region.position.x).toBeLessThan(member.position.x)
    expect(region.position.y).toBeLessThan(member.position.y)
    expect(region.position.x + region.width!).toBeGreaterThan(member.position.x + member.width!)
    const standalone = layoutScene({ ...scene, nodes: [scene.nodes[0]] }).nodes[0]
    expect(member.position).toEqual(standalone.position)
  })

  it('routes both directions on separate paths and skips dangling edges', () => {
    const { routes } = layoutScene(scene)
    expect(routes.map(({ edge }) => edge.id)).toEqual(['lookup', 'answer'])
    expect(routes[0].path).toContain(' Q ')
    expect(routes[1].path).toContain(' Q ')
    expect(routes[0].label).not.toEqual(routes[1].label)
  })

  it('allows empty scenes and fits a self-loop within the scene bounds', () => {
    expect(layoutScene(DiagramScene.parse({ nodes: [] })).bounds).toBeNull()
    const loop = DiagramScene.parse({
      nodes: [scene.nodes[0]],
      edges: [{ id: 'retry', from: 'dns', to: 'dns' }],
    })
    const { routes, bounds, nodes } = layoutScene(loop)
    expect(routes[0].path).toContain(' C ')
    expect(bounds!.y).toBeLessThan(nodes[0].position.y)
  })
})

describe('packet playback', () => {
  it('staggers packet count, honors delay and finishes one-shot packets', () => {
    const [first, second] = schedulePackets(scene.packets)
    expect(packetFrame(first, 19).opacity).toBe(0)
    expect(packetFrame(first, 220)).toMatchObject({ progress: 0.25, opacity: 1 })
    expect(packetFrame(second, 419).opacity).toBe(0)
    expect(packetFrame(second, 420)).toMatchObject({ progress: 0, opacity: 1 })
    expect(packetFrame(first, 820).opacity).toBe(0)
    expect(packetFrame(first, 2000).opacity).toBe(0)
  })

  it('reverses the path, drops at the requested fraction of travel and repeats after fading', () => {
    const [packet] = schedulePackets(
      DiagramScene.parse({
        nodes: [],
        packets: [{ edge: 'lookup', reverse: true, dropAt: 0.25, durationMs: 800 }],
      }).packets,
    )
    expect(packetFrame(packet, 0)).toMatchObject({ progress: 1, opacity: 1, dropped: false })
    expect(packetFrame(packet, 200)).toEqual({ progress: 0.75, opacity: 1, dropped: true })
    expect(packetFrame(packet, 330)).toEqual({ progress: 0.75, opacity: 0.5, dropped: true })
    expect(packetFrame(packet, 460).opacity).toBe(0)
    expect(packetFrame(packet, packet.repeat!)).toMatchObject({ progress: 1, opacity: 1, dropped: false })
  })

  it('handles zero-length travel and count without producing invalid positions', () => {
    const [packet] = schedulePackets(
      DiagramScene.parse({
        nodes: [],
        packets: [
          { edge: 'lookup', count: 0 },
          { edge: 'lookup', durationMs: 0, dropAt: 0 },
        ],
      }).packets,
    )
    expect(packetFrame(packet, 0)).toEqual({ progress: 0, opacity: 1, dropped: true })
  })

  it('exposes pause, resume, toggle and replay to the player', () => {
    const { result } = renderHook(() => useDiagramPlayback())
    act(() => result.current.pause())
    expect(result.current.paused).toBe(true)
    act(() => result.current.replay())
    expect(result.current).toMatchObject({ paused: true, replayKey: 1 })
    act(() => result.current.resume())
    expect(result.current.paused).toBe(false)
    act(() => result.current.togglePause())
    expect(result.current.paused).toBe(true)
  })
})

describe('DiagramCanvas', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('renders the authored caption, states, labeled arrows and legend in React Flow', async () => {
    const { rerender } = render(<DiagramCanvas scene={scene} paused />)
    expect(screen.getByRole('group', { name: scene.caption })).toHaveAttribute('data-paused', 'true')
    expect(screen.getByRole('group', { name: 'DNS resolver, new' })).toBeInTheDocument()
    expect(screen.getByText('you')).toBeInTheDocument()
    const edge = await screen.findByRole('img', {
      name: 'Browser and DNS resolver, Resolve domain, request, broken',
    })
    const path = edge.querySelector('path[data-broken="true"]')
    expect(path).toHaveAttribute('marker-start')
    expect(path).toHaveAttribute('marker-end')
    expect(path).toHaveStyle({ strokeDasharray: '7 5' })
    expect(screen.getByText('Resolve domain')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Diagram legend' })).toHaveTextContent('requestresponsehandshake')
    rerender(<DiagramCanvas scene={scene} showLegend={false} />)
    expect(screen.queryByRole('list', { name: 'Diagram legend' })).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: scene.caption })).toHaveAttribute('data-paused', 'false')
  })

  it('renders every node kind and state', () => {
    const allNodes = DiagramScene.parse({
      nodes: NodeKind.options.map((kind, index) => ({
        id: kind,
        label: kind,
        kind,
        x: index % 5,
        y: Math.floor(index / 5),
        state: NodeState.options[index % NodeState.options.length],
      })),
    })
    const { container } = render(<DiagramCanvas scene={allNodes} />)
    for (const kind of NodeKind.options) {
      expect(container.querySelector(`.react-flow__node-${kind}`)).toHaveTextContent(kind)
    }
    for (const state of NodeState.options) {
      expect(container.querySelector(`[data-state="${state}"]`)).toBeInTheDocument()
    }
  })
})
