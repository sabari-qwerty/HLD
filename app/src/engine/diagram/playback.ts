import { useCallback, useLayoutEffect, useState } from 'react'
import { cancelFrame, frame, useMotionValue } from 'framer-motion'
import type { Packet } from '../../content/schema/diagram'

const DROP_FADE_MS = 260
const LOOP_GAP_MS = 400

export function schedulePackets(packets: Packet[]) {
  return packets.flatMap((packet) => {
    const duration = Math.max(1, packet.durationMs)
    const travel = duration * (packet.dropAt ?? 1)
    const fade = packet.dropAt === undefined ? 0 : DROP_FADE_MS
    const spacing = duration / Math.max(1, packet.count)
    return Array.from({ length: Math.max(0, packet.count) }, (_, index) => ({
      style: packet.style,
      reverse: packet.reverse,
      start: Math.max(0, packet.delayMs) + index * spacing,
      duration,
      travel,
      fade,
      length: travel + fade,
      repeat: packet.once ? null : Math.max(duration, travel + fade) + LOOP_GAP_MS,
    }))
  })
}

export type ScheduledPacket = ReturnType<typeof schedulePackets>[number]

export function packetFrame(packet: ScheduledPacket, elapsed: number) {
  const sinceStart = elapsed - packet.start
  const time = sinceStart < 0 || packet.repeat === null ? sinceStart : sinceStart % packet.repeat
  const dropped = packet.fade > 0 && time >= packet.travel
  const fraction = Math.max(0, Math.min(time, packet.travel)) / packet.duration
  const opacity =
    time < 0 || time >= packet.length ? 0 : dropped ? 1 - (time - packet.travel) / packet.fade : 1
  return { progress: packet.reverse ? 1 - fraction : fraction, opacity, dropped }
}

export function usePacketClock(run: object, replayKey: number, paused: boolean, packets: ScheduledPacket[]) {
  const elapsed = useMotionValue(0)
  useLayoutEffect(() => {
    elapsed.jump(0)
  }, [elapsed, run, replayKey])

  useLayoutEffect(() => {
    const end = packets.reduce(
      (latest, packet) =>
        packet.repeat === null ? Math.max(latest, packet.start + packet.length) : Infinity,
      0,
    )
    if (paused || elapsed.get() >= end) return

    const tick = ({ delta }: { delta: number }) => {
      const next = Math.min(end, elapsed.get() + delta)
      elapsed.set(next)
      if (next >= end) cancelFrame(tick)
    }
    frame.update(tick, true)
    return () => cancelFrame(tick)
  }, [elapsed, paused, run, replayKey, packets])

  return elapsed
}

/** Pass `paused` and `replayKey` to the canvas. Replay rewinds and preserves the pause state. */
export function useDiagramPlayback(initiallyPaused = false) {
  const [paused, setPaused] = useState(initiallyPaused)
  const [replayKey, setReplayKey] = useState(0)
  const replay = useCallback(() => setReplayKey((key) => key + 1), [])
  const pause = useCallback(() => setPaused(true), [])
  const resume = useCallback(() => setPaused(false), [])
  const togglePause = useCallback(() => setPaused((value) => !value), [])
  return { paused, replayKey, replay, pause, resume, togglePause }
}
