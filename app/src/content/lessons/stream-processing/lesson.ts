import type { DEdge, DiagramScene, DNode, Packet } from '@/content/schema/diagram'
import type { Callout, Lesson, Metric, Step } from '@/content/schema/lesson'

const node = (id: string, kind: DNode['kind'], label: string, x: number, y: number, extra: Partial<DNode> = {}): DNode =>
  ({ id, kind, label, x, y, state: 'idle', ...extra })
const edge = (id: string, from: string, to: string, extra: Partial<DEdge> = {}): DEdge =>
  ({ id, from, to, style: 'request', bidirectional: false, active: false, broken: false, ...extra })
const packet = (on: string, extra: Partial<Packet> = {}): Packet =>
  ({ edge: on, style: 'request', reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...extra })
const scene = (caption: string, nodes: DNode[], edges: DEdge[] = [], packets: Packet[] = [], legend: DiagramScene['legend'] = ['request', 'response']): DiagramScene =>
  ({ nodes, edges, packets, legend, caption })
const callout = (kind: Callout['kind'], title: string, body: string, facts: string[]): Callout =>
  ({ kind, title, body, facts })
const metric = (id: string, label: string, value: string, facts: string[] = [], emphasis = false): Metric =>
  ({ id, label, value, emphasis, illustrative: facts.length === 0, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// Scenario: counting ad clicks per minute, after SDI2 ch22 (f25–f30) and DDIA's requests-per-minute
// example (f9, f11). Click counts, times and minute labels are illustrative unless a fact is attached.
const phones = (extra: Partial<DNode> = {}) => node('phones', 'mobile', 'Phones', 0, 4, { sub: 'ad clicks', ...extra })
const topic = (extra: Partial<DNode> = {}) => node('topic', 'topic', 'Click events', 3, 4, { sub: 'message log', ...extra })
const proc = (extra: Partial<DNode> = {}) => node('proc', 'worker', 'Stream processor', 6, 4, { state: 'active', ...extra })
const dash = (extra: Partial<DNode> = {}) => node('dash', 'database', 'Clicks per minute', 10, 4, { sub: 'dashboard', ...extra })
const win = (id: string, label: string, y: number, extra: Partial<DNode> = {}) => node(id, 'note', label, 8, y, extra)

const toTopic = (extra: Partial<DEdge> = {}) => edge('p-t', 'phones', 'topic', { style: 'async', label: 'click', active: true, ...extra })
const toProc = (extra: Partial<DEdge> = {}) => edge('t-s', 'topic', 'proc', { style: 'async', active: true, ...extra })
const toDash = (extra: Partial<DEdge> = {}) => edge('s-d', 'proc', 'dash', { active: true, ...extra })
const flow = (extra: { p?: Partial<DEdge>; t?: Partial<DEdge>; d?: Partial<DEdge> } = {}) => [toTopic(extra.p), toProc(extra.t), toDash(extra.d)]
const flowPackets = (style: Packet['style'] = 'async') => [
  packet('p-t', { style, count: 2 }),
  packet('t-s', { style, delayMs: 600, count: 2 }),
  packet('s-d', { delayMs: 1500 }),
]

const lesson: Lesson = {
  num: 66,
  slug: 'stream-processing',
  title: 'Stream processing: event time, windows, watermarks, late data',
  summary: 'Count ad clicks per minute as they happen: see why the processing clock misleads, assign events to windows by event time, use a watermark and a grace period to decide when a window is done, and handle data that arrives too late.',
  level: 'Advanced',
  minutes: 14,
  prereqs: ['batch-processing', 'pub-sub-log-based-streaming', 'time-ordering'],
  learn: [
    'Why a nightly batch is too slow for live counts',
    'Event time vs processing time',
    'Tumbling, hopping, sliding and session windows',
    'Watermarks and grace periods',
    'What to do with events that arrive late',
  ],
  steps: [
    step({
      id: 'live-counts',
      short: 'Counts that can’t wait',
      kind: 'problem',
      title: 'The dashboard wants clicks per minute, now',
      body: [
        'Phones report every ad click. Advertisers want a dashboard of clicks per minute that is current, within a few minutes in this example’s design, not yesterday’s.',
        'A nightly batch job could count them, but the input never ends: clicks keep arriving. Batch has to cut the stream into chunks like “one day”, so a change may not show up until the next run. **Stream processing** handles each event shortly after it happens instead.',
      ],
      callouts: [
        callout('key-idea', 'A window', 'Counting “per minute” means grouping events into a fixed time interval. That interval is called a **window**.', ['f3']),
      ],
      metrics: [metric('delay', 'Nightly batch delay', 'up to 24 h')],
      facts: ['f1', 'f2', 'f3', 'f31'],
      scene: scene(
        'Phones send click events into a message log; a stream processor counts them per minute for a dashboard.',
        [phones(), topic(), proc(), dash()],
        flow(),
        flowPackets(),
        ['async', 'request'],
      ),
    }),
    step({
      id: 'processing-clock',
      short: 'Use the server clock',
      kind: 'naive',
      title: 'First try: bucket by the processor’s clock',
      body: [
        'The simple approach: when a click reaches the processor, look at the processor’s own clock and add one to that minute’s counter. This is **processing time**.',
        'Many stream frameworks do exactly this. It is simple, and it works as long as the delay between a click happening and being processed is tiny.',
      ],
      whatChanged: ['Window = minute on the processor’s clock'],
      metrics: [metric('rate', 'Real clicks per minute', '100'), metric('shown', 'Dashboard shows', '100')],
      facts: ['f6'],
      scene: scene(
        'The processor stamps each click with its own clock and adds it to the current minute’s counter. Counts are illustrative.',
        [phones(), topic(), proc({ sub: 'now() → minute' }), dash(), win('w1', '10:03 → 100', 1)],
        [...flow(), edge('s-w', 'proc', 'w1', { style: 'async', label: 'count', active: true })],
        [...flowPackets(), packet('s-w', { style: 'async', delayMs: 1200 })],
        ['async', 'request'],
      ),
    }),
    step({
      id: 'restart-spike',
      short: 'A fake spike',
      kind: 'break',
      title: 'A restart creates a spike that never happened',
      body: [
        'Say clicks arrive at a steady rate. You redeploy the processor and it is down for the whole 10:03 minute. Clicks keep landing in the log. When it comes back at 10:04, it drains the backlog within that minute, so by its own clock two minutes of clicks land in the 10:04 bucket.',
        'The dashboard shows nothing counted for 10:03 (drawn as zero here), then a spike at 10:04, although the real click rate was steady the whole time. Delays also reorder events: a later click can reach the log before an earlier one.',
      ],
      callouts: [
        callout('warning', 'Delays are normal', 'Network faults, a busy broker, a consumer restart or replaying old events after a bug fix can all delay processing.', ['f7']),
      ],
      metrics: [metric('rate', 'Real clicks per minute', '100'), metric('shown', 'Dashboard shows', '0, then 200', [], true)],
      facts: ['f7', 'f8', 'f9'],
      scene: scene(
        'The processor is down for the full 10:03 bucket and drains the backlog in the 10:04 bucket, so processing-time windows show an empty minute and a false spike. Counts are illustrative.',
        [phones(), topic({ badge: 'backlog', state: 'slow' }), proc({ state: 'failed', badge: 'restarting' }), dash({ state: 'slow' }), win('w1', '10:03 → 0', 1, { state: 'dimmed' }), win('w2', '10:04 → 200 ?!', 7, { state: 'failed' })],
        [...flow({ t: { style: 'error' } }), edge('s-w1', 'proc', 'w1', { style: 'async' }), edge('s-w2', 'proc', 'w2', { style: 'error', label: 'all at once', active: true })],
        [packet('p-t', { style: 'async', count: 3 }), packet('t-s', { style: 'error', count: 3, delayMs: 1200, durationMs: 500 }), packet('s-w2', { style: 'error', delayMs: 1800 })],
        ['async', 'request', 'error'],
      ),
    }),
    step({
      id: 'event-time',
      short: 'Event time',
      kind: 'technique',
      title: 'Bucket by when the click happened',
      body: [
        'Put a timestamp on each event when the click happens, and assign each click to the minute of that **event time**. A click from 10:03 belongs to the 10:03 window, however late it is processed; whether it still gets counted depends on your late-data policy, coming up below. A restart no longer moves clicks into the wrong minute. Rerunning on the same input gives the same answer if the processing is deterministic and the output is safe against duplicates.',
        'The catch is whose clock you trust. Keep three times apart: when the click **occurred** (device clock), when the server **received** it, and when the processor **processes** it. A phone’s clock can be wrong or even faked. The server’s receive time is more reliable but says when the event arrived, not when it happened. SDI2 still recommends event time when accuracy matters.',
      ],
      callouts: [
        callout('good-to-know', 'Three timestamps', 'Log when the event happened and when it was sent (device clock), plus when it arrived (server clock). That lets you estimate the device clock’s offset, if network delay is negligible next to the accuracy you need and the device’s offset did not change between the click and the send.', ['f15']),
      ],
      whatChanged: ['Window = minute of the event’s own timestamp'],
      metrics: [metric('shown', 'Dashboard shows', '100, 100')],
      facts: ['f5', 'f14', 'f15', 'f24', 'f25', 'f26'],
      scene: scene(
        'Each click carries its event time; the processor assigns it to that minute even if it arrives late. Counts are illustrative.',
        [phones({ sub: 'stamp event time' }), topic(), proc({ sub: 'by event time' }), dash(), win('w1', '10:03 → 100', 1, { state: 'active' }), win('w2', '10:04 → 100', 7, { state: 'active' })],
        [...flow({ p: { label: 'click @10:03:41' } }), edge('s-w1', 'proc', 'w1', { style: 'async', active: true }), edge('s-w2', 'proc', 'w2', { style: 'async', active: true })],
        [...flowPackets(), packet('s-w1', { style: 'async', delayMs: 1200 }), packet('s-w2', { style: 'async', delayMs: 1400 })],
        ['async', 'request'],
      ),
    }),
    step({
      id: 'window-types',
      short: 'Pick a window',
      kind: 'technique',
      title: 'Four ways to slice time',
      body: [
        '**Tumbling**: fixed length, no overlap, so each event is in exactly one window (10:03:00–10:03:59, then 10:04:00–10:04:59). Good for clicks per minute. **Hopping**: fixed length, but windows are allowed to overlap for smoothing: a 5-minute window with a 1-minute hop covers 10:03:00–10:07:59, then 10:04:00–10:08:59.',
        '**Sliding**: all events within some interval of each other. Clicks at 10:03:39 and 10:08:12 are less than 5 minutes apart, so one 5-minute sliding window covers both, though no minute-aligned 5-minute window above contains both. **Session**: no fixed length; it groups one user’s activity and closes after a quiet gap, such as 30 minutes.',
      ],
      callouts: [
        callout('good-to-know', 'Names vary', 'SDI2 calls its “top N ads in the last M minutes” window, which moves forward every minute, a sliding window. In DDIA’s terms that rolling, fixed-step range is closer to a hopping window.', ['f17', 'f18', 'f30']),
        callout('good-to-know', 'Windows hold state', 'Window aggregates are state, and so is a stream-stream join: matching searches with clicks within an hour means keeping the last hour of events indexed by session ID. That state must survive a crash: replicate it, or rebuild a short window by replaying its input.', ['f20', 'f32']),
      ],
      facts: ['f16', 'f17', 'f18', 'f19', 'f20', 'f30', 'f32'],
      scene: scene(
        'The processor feeds four kinds of window: tumbling, hopping, sliding and session.',
        [
          topic({ label: 'Click events' }),
          proc(),
          node('tumble', 'note', 'Tumbling: 1 min, no overlap', 10, 1),
          node('hop', 'note', 'Hopping: 5 min, 1-min hop, overlaps', 10, 3),
          node('slide', 'note', 'Sliding: 10:03:39 + 10:08:12', 10, 5),
          node('session', 'note', 'Session: ends after 30 min idle', 10, 7),
        ],
        [
          toProc(),
          edge('s-tu', 'proc', 'tumble', { style: 'async', active: true }),
          edge('s-ho', 'proc', 'hop', { style: 'async', active: true }),
          edge('s-sl', 'proc', 'slide', { style: 'async', active: true }),
          edge('s-se', 'proc', 'session', { style: 'async', active: true }),
        ],
        [packet('t-s', { style: 'async' }), ...['s-tu', 's-ho', 's-sl', 's-se'].map((e, i) => packet(e, { style: 'async', delayMs: 900 + i * 200 }))],
        ['async'],
      ),
    }),
    step({
      id: 'when-done',
      short: 'When is 10:03 done?',
      kind: 'break',
      title: 'When is a minute finished?',
      body: [
        'With event time, a new question appears. Most clicks arriving now are from 10:04 and 10:05. Is 10:03 finished? Can you publish its count?',
        'You can never be completely sure. A click from 10:03 might be stuck on a phone with no signal, or behind a network hiccup, and turn up later. If you publish too early, late clicks miss their window. If you wait forever, the dashboard never updates.',
      ],
      callouts: [
        callout('warning', 'Offline phones', 'An app used offline buffers events and sends them hours or days later. To the stream they look like extremely late stragglers.', ['f14']),
      ],
      metrics: [metric('published', '10:03 count published', '97'), metric('late', 'Clicks still on the way', '3', [], true)],
      facts: ['f10', 'f11', 'f14'],
      scene: scene(
        'Most events now belong to later minutes, but a 10:03 click is still delayed on a phone. Counts are illustrative.',
        [
          phones({ badge: '1 click @10:03 offline', state: 'slow' }),
          topic(),
          proc({ sub: 'close 10:03?' }),
          dash(),
          win('w1', '10:03 → 97?', 1, { state: 'slow' }),
          win('w2', '10:05 → open', 7, { state: 'active' }),
        ],
        [...flow({ p: { label: '10:04, 10:05…' } }), edge('s-w1', 'proc', 'w1', { style: 'async', label: 'done yet?' }), edge('s-w2', 'proc', 'w2', { style: 'async', active: true })],
        [packet('p-t', { style: 'async', count: 3 }), packet('t-s', { style: 'async', delayMs: 600, count: 3 }), packet('s-w2', { style: 'async', delayMs: 1500 })],
        ['async', 'request'],
      ),
    }),
    step({
      id: 'watermark',
      short: 'Watermark + grace',
      kind: 'technique',
      title: 'Track progress with a watermark, wait with a grace period',
      body: [
        'Two separate ideas help here. A **watermark** tracks how far event time has progressed. A low watermark says, in effect, “from now on, no more events with a timestamp earlier than *t* are expected”. Consumers can wait for it before declaring a window ready.',
        'A **grace period** is an extra wait you choose. In SDI2’s ad-click design (SDI2 calls this extension a “watermark”), each 1-minute window is extended by an adjustable 15 seconds. The 10:03 window covers 10:03:00–10:03:59 and ends at 10:04:00, so it stays open until 10:04:15. A click from 10:03:58 that arrives at 10:04:10 still lands in the right minute.',
      ],
      callouts: [
        callout('key-idea', 'Accuracy vs latency', 'A longer grace period catches later events but delays every result. A shorter one is faster but less accurate, and neither catches events with long delays. Pick it from the business need.', ['f28']),
      ],
      whatChanged: ['+ Watermark: event-time progress', '+ Grace period: 15 s after each window ends'],
      metrics: [metric('wait', 'Grace period per window', '15 s', ['f27'], true)],
      facts: ['f13', 'f27', 'f28'],
      scene: scene(
        'The 10:03 window ends at 10:04:00 but stays open until its 10:04:15 grace deadline, so a click from 10:03:58 arriving at 10:04:10 is still counted. Counts are illustrative.',
        [phones(), topic(), proc({ sub: 'watermark ≈ 10:04:10' }), dash(), win('w1', '10:03 → 98 ✓', 1, { state: 'new', badge: 'open until 10:04:15' }), win('w2', '10:04 → open', 7, { state: 'active' })],
        [...flow({ p: { label: 'click @10:03:58, arrives 10:04:10' } }), edge('s-w1', 'proc', 'w1', { style: 'async', label: 'still in grace', active: true }), edge('s-w2', 'proc', 'w2', { style: 'async' })],
        [packet('p-t', { style: 'async' }), packet('t-s', { style: 'async', delayMs: 600 }), packet('s-w1', { style: 'async', delayMs: 1300 }), packet('s-d', { delayMs: 2200 })],
        ['async', 'request'],
      ),
    }),
    step({
      id: 'late-data',
      short: 'Too late anyway',
      kind: 'technique',
      title: 'Some events still arrive too late',
      body: [
        'If clients stamp the timestamps, neither a watermark nor a grace period can rule out every straggler: a phone that was offline for an hour will still show up late. You have two options. **Drop** it, but count how many you drop and alert if that number grows. Or **correct**: recompute the window and publish an updated value, retracting the old one if needed.',
        'SDI2 adds a safety net: at the end of the day, a batch job sorts the raw click events available by then by event time and reconciles them with the live totals. Even this might not match exactly, because some events arrive after that cutoff.',
      ],
      callouts: [
        callout('good-to-know', 'Batch and stream together', 'The fast stream gives answers within minutes; the slower batch pass checks them later. That combination returns in the Lambda vs Kappa lesson.', ['f29']),
      ],
      whatChanged: ['+ Late-event counter + alert', '+ Nightly reconciliation job'],
      facts: ['f12', 'f13', 'f28', 'f29'],
      scene: scene(
        'A very late click misses its window and is counted as dropped or sent as a correction; a nightly batch job reconciles the totals against the raw events available at the cutoff. Counts are illustrative.',
        [
          phones({ badge: 'back online: click @10:03' }),
          topic(),
          proc({ sub: 'window 10:03 closed' }),
          dash({ sub: 'correction: 10:03 → 99' }),
          node('late', 'note', 'Dropped-late counter', 6, 7, { state: 'slow', badge: 'alert if rising' }),
          node('batch', 'worker', 'Nightly reconcile', 10, 1, { sub: 'raw events at cutoff' }),
        ],
        [
          ...flow({ p: { label: 'very late click' }, d: { label: 'corrected count', style: 'response' } }),
          edge('s-late', 'proc', 'late', { style: 'error', label: 'or drop + count', active: true }),
          edge('b-d', 'batch', 'dash', { style: 'async', label: 'reconcile', active: true }),
          edge('t-b', 'topic', 'batch', { style: 'async' }),
        ],
        [packet('p-t', { style: 'async' }), packet('t-s', { style: 'async', delayMs: 600 }), packet('s-late', { style: 'error', delayMs: 1300 }), packet('s-d', { style: 'response', delayMs: 1500 }), packet('b-d', { style: 'async', delayMs: 2200 })],
        ['async', 'request', 'response', 'error'],
      ),
    }),
    step({
      id: 'never-finished',
      short: 'Crash mid-stream',
      kind: 'tradeoff',
      title: 'A stream never finishes, so recovery is harder',
      body: [
        'A batch job hides failures by throwing away a failed task’s output and running it again. A stream has no end, so you cannot wait until it is “done” to make results visible.',
        'Two workarounds give exactly-once results inside the framework. **Microbatching** (Spark Streaming) cuts the stream into roughly 1-second mini batches. **Checkpointing** (Flink) regularly saves operator state to durable storage; after a crash it restarts from the last checkpoint and discards the output it controls that was produced since then. Once results leave the processor, for example as database writes, the framework cannot discard them, and a restart can apply them again. The sink then needs one of two things: an atomic commit of outputs, state and input offsets together, or idempotent writes.',
      ],
      callouts: [
        callout('anti-pattern', 'Double-counted clicks', 'Incrementing a counter in an external database is not idempotent: a replay can add the same clicks twice. To make it idempotent, store the triggering message’s identity, its partition and offset (offsets are only unique within a partition), atomically with the increment, and skip any event already applied. This relies on replays arriving in the same order and on no other node updating the same counter.', ['f24', 'f33']),
      ],
      metrics: [metric('batch', 'Microbatch size (typical)', '≈ 1 s', ['f22'])],
      facts: ['f21', 'f22', 'f23', 'f24', 'f32', 'f33'],
      scene: scene(
        'The processor checkpoints its window state to durable storage; after a crash it resumes from the last checkpoint and replays from the log.',
        [
          phones(),
          topic({ sub: 'replay from offset' }),
          proc({ state: 'failed', badge: 'crashed → restore' }),
          dash({ sub: 'skips applied (partition, offset)' }),
          node('ckpt', 'storage', 'Checkpoints', 6, 7, { state: 'new', sub: 'window state' }),
        ],
        [
          ...flow({ t: { label: 'replay since checkpoint' } }),
          edge('s-c', 'proc', 'ckpt', { style: 'async', label: 'save / restore', bidirectional: true, active: true }),
        ],
        [packet('s-c', { style: 'async', reverse: true }), packet('t-s', { style: 'async', delayMs: 900, count: 2 }), packet('s-d', { delayMs: 1800 })],
        ['async', 'request'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Count by event time, close windows with care',
      body: [
        'Stream processing turns an endless flow of events into results shortly after they happen; this example targets a few minutes. Assign events to windows by **event time**, not the processor’s clock, or restarts and backlogs will invent spikes. Pick the window that fits the question: tumbling, hopping, sliding or session.',
        'You can never be sure a window has every event. A **watermark** tracks event-time progress, and a **grace period** trades a little latency for accuracy. For stragglers beyond it, drop and count them or publish corrections, and reconcile with a batch job if the numbers matter. Recovery uses microbatches or checkpoints, plus a sink that atomically commits or skips events it has already applied.',
      ],
      facts: ['f2', 'f5', 'f9', 'f10', 'f12', 'f13', 'f16', 'f17', 'f18', 'f19', 'f22', 'f23', 'f24', 'f27', 'f28', 'f29', 'f31'],
      scene: scene(
        'The final pipeline: event-time windows with a watermark and grace period, a dropped-late counter, and checkpoints.',
        [
          phones({ sub: 'event time on each click' }),
          topic(),
          proc({ sub: 'event time · watermark · grace' }),
          dash(),
          node('ckpt', 'storage', 'Checkpoints', 6, 7),
          win('w1', '10:03 → 98 ✓', 1, { state: 'active' }),
        ],
        [...flow(), edge('s-c', 'proc', 'ckpt', { style: 'async' }), edge('s-w1', 'proc', 'w1', { style: 'async', active: true })],
        [...flowPackets(), packet('s-w1', { style: 'async', delayMs: 1200 })],
        ['async', 'request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Data like clicks never stops arriving; a daily batch may not show a change until its next run.',
      'Processing time misleads when processing is delayed or events are reordered: restarts, backlogs and replays produce spikes and dips that never happened.',
    ],
    when: [
      'When results must be fresh within seconds or minutes: live dashboards, rates, alerts on unusual traffic.',
      'Event-time windows whenever accuracy matters and events can be delayed or reordered.',
      'A grace period when slightly late events are common and a short extra wait is acceptable.',
    ],
    whenNot: [
      'When an answer from the last scheduled run is fresh enough, a batch job may be all you need.',
      'Processing-time windows only when the delay between an event and its processing is negligible.',
      'A long grace period when results must be low-latency: every result waits for it.',
    ],
    how: [
      'Stamp each event with its event time, and keep it apart from receive and processing times (logging send time too lets you estimate device clock offset, under the right conditions).',
      'Assign events to tumbling, hopping, sliding or session windows by event time.',
      'Use the watermark to track event-time progress, close each window after its grace period, and drop-and-count stragglers or publish corrections.',
      'Recover with microbatching or checkpoints and replicated or replayable window state; make the sink commit atomically or skip already-applied events; reconcile with a batch job if needed.',
    ],
    tradeoffs: [
      'Event time is accurate but depends on client clocks; processing time is reliable but wrong when events arrive late.',
      'Grace-period length trades latency for accuracy, and still misses very late events.',
      'Windows and joins hold state that must be recoverable after a crash, by checkpointing and replicating it or by replaying the input.',
      'Microbatch size trades scheduling overhead against how soon results appear.',
    ],
    facts: ['f1', 'f2', 'f3', 'f6', 'f7', 'f8', 'f9', 'f12', 'f13', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20', 'f22', 'f23', 'f24', 'f25', 'f26', 'f28', 'f29', 'f32'],
  },
  quiz: [
    {
      q: 'Requests arrive at a steady rate. Your processor counts them per minute by its own clock. It is down for one whole minute, then drains the whole backlog during the next minute. What does the chart show?',
      options: [
        'A steady rate, exactly matching reality',
        'A false dip and spike, even though the real rate was steady',
        'Nothing; events during the restart are lost forever',
        'Duplicate windows for the same minute',
      ],
      answer: 1,
      explain: 'Processing-time windows count nothing in the minute the processor was down and put the whole backlog into the minute it was processed, so the chart shows a dip and a spike that never happened.',
      facts: ['f9'],
    },
    {
      q: 'In SDI2’s ad-click design, each 1-minute window is held open for an adjustable extra period before it is finalized. What does making that period longer trade?',
      options: [
        'Memory for disk space',
        'Latency for accuracy: waiting longer catches more late events but delays every result',
        'Event time for processing time',
        'Exactly-once for at-most-once delivery',
      ],
      answer: 1,
      explain: 'A longer extension includes more late events but adds latency; a shorter one is faster but less accurate, and events with long delays can still miss it.',
      facts: ['f27', 'f28'],
    },
    {
      q: 'An event arrives after its window was already published. Which is a valid way to handle it?',
      options: [
        'Silently add it to whichever window is open now',
        'Crash the processor so it can reprocess',
        'Drop it while tracking dropped events as a metric, or recompute the window and publish a correction',
        'Change its timestamp to the current time',
      ],
      answer: 2,
      explain: 'The two options are to ignore stragglers but measure and alert on how many you drop, or recompute and publish a corrected value.',
      facts: ['f12'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Batch processing assumes bounded input, but much real data is unbounded because it keeps arriving over time, so batch jobs must artificially cut it into fixed chunks, such as a day's worth of data processed at the end of each day.", cite: "DDIA p.447" },
    { id: 'f2', claim: "Daily batch output reflects input changes only a day later, which is too slow for many users; to reduce the delay you can process more often, or continuously, processing every event as it happens, which is the idea behind stream processing.", cite: "DDIA pp.447–448" },
    { id: 'f3', claim: "Stream analytics computes aggregates and statistics over many events, such as the rate of an event per time interval or a rolling average, usually over fixed time intervals; that interval is called a window.", cite: "DDIA p.472" },
    { id: 'f4', claim: "Stream analytics sometimes uses probabilistic algorithms that give approximate answers with less memory, but there is nothing inherently approximate about stream processing.", cite: "DDIA pp.472–473" },
    { id: 'f5', claim: "A batch process that breaks data down by time must use the timestamp embedded in each event, because the clock of the machine running the job has nothing to do with when the events occurred; using the event timestamps lets the processing be deterministic, so rerunning it on the same input gives the same result.", cite: "DDIA pp.474–475" },
    { id: 'f6', claim: "Many stream processing frameworks window by the local system clock (processing time); this is simple and reasonable when the delay between an event and its processing is negligible, but breaks down when processing lags noticeably.", cite: "DDIA p.475" },
    { id: 'f7', claim: "Processing can be delayed by network faults, contention in the broker or processor, a consumer restart, or reprocessing past events after a fault or bug fix.", cite: "DDIA p.475" },
    { id: 'f8', claim: "Message delays also reorder events: if request A is handled by server A and a later request by server B, B's event can reach the broker first, so the processor sees them in the opposite order.", cite: "DDIA p.475" },
    { id: 'f9', claim: "Confusing event time and processing time gives bad data: if a request-rate processor is down for a minute during a redeploy and then works through the backlog, processing-time windows show a false spike while the real rate was steady.", cite: "DDIA pp.475–476" },
    { id: 'f10', claim: "With event-time windows you can never be sure you have received every event for a window; a timeout after no new events can still be wrong, because events may be buffered on another machine behind a network interruption.", cite: "DDIA p.476" },
    { id: 'f11', claim: "DDIA's example: counting requests per minute, after most incoming events belong to minutes 38 and 39, when do you declare minute 37 finished and output its count?", cite: "DDIA p.476" },
    { id: 'f12', claim: "For straggler events that arrive after a window was declared complete there are two broad options: ignore them, tracking the number dropped as a metric and alerting if it grows, or recompute the window and publish a correction, possibly retracting the earlier output.", cite: "DDIA pp.476–477" },
    { id: 'f13', claim: "A low watermark can signal that no more messages with a timestamp earlier than t will arrive, and consumers can wait for it to declare a window ready; but with client-generated timestamps stragglers older than the watermark are still possible.", cite: "DDIA p.477" },
    { id: 'f14', claim: "A mobile app used offline buffers events and sends them hours or days later, so they look like extremely delayed stragglers; the device clock may be wrong, while the server's receive time is more accurate but less meaningful.", cite: "DDIA p.477" },
    { id: 'f15', claim: "To correct device clocks you can log three timestamps: when the event occurred and when it was sent, both by the device clock, and when the server received it, by the server clock; this lets you estimate the device clock offset, assuming network delay is negligible compared with the timestamp accuracy you need and that the device clock offset does not change between the event occurring and it being sent.", cite: "DDIA p.477" },
    { id: 'f16', claim: "A tumbling window has a fixed length and every event belongs to exactly one window; for a 1-minute window, events from 10:03:00 to 10:03:59 form one window and 10:04:00 to 10:04:59 the next.", cite: "DDIA p.478" },
    { id: 'f17', claim: "A hopping window has a fixed length but allows windows to overlap to provide some smoothing; a 5-minute window with a 1-minute hop covers 10:03:00–10:07:59, then 10:04:00–10:08:59, and can be built from 1-minute tumbling windows aggregated over adjacent windows.", cite: "DDIA p.478" },
    { id: 'f18', claim: "A sliding window contains all events that occur within some interval of each other; a 5-minute sliding window would cover events at 10:03:39 and 10:08:12, because they are less than 5 minutes apart, while tumbling and hopping 5-minute windows with fixed boundaries would not put them in the same window.", cite: "DDIA p.478" },
    { id: 'f19', claim: "A session window has no fixed duration: it groups a user's events that occur close together and ends after a period of inactivity, for example 30 minutes.", cite: "DDIA p.478" },
    { id: 'f20', claim: "A stream-stream (window) join needs the processor to keep state; for example, joining searches and clicks by session ID within at most one hour means keeping all events from the last hour indexed by session ID.", cite: "DDIA p.479" },
    { id: 'f21', claim: "Batch frameworks get exactly-once results by discarding a failed task's output and rerunning it, but a stream never finishes, so waiting until a task is done before making its output visible is not an option.", cite: "DDIA p.482" },
    { id: 'f22', claim: "Microbatching (used in Spark Streaming) cuts the stream into blocks of typically around 1 second; smaller batches cost more scheduling overhead and larger ones delay results, and the batch size implies a processing-time tumbling window.", cite: "DDIA p.482" },
    { id: 'f23', claim: "Apache Flink periodically writes rolling checkpoints of operator state to durable storage, triggered by barriers in the stream; after a crash an operator restarts from the latest checkpoint and discards output produced since then.", cite: "DDIA p.482" },
    { id: 'f24', claim: "Once output leaves the stream processor, such as a database write or an email, the framework can no longer discard a failed batch's output, so restarting a failed task can make that external side effect happen twice; one option is to commit all outputs, state changes and input offsets atomically, another is idempotence. Incrementing a counter is not idempotent, but a write can be made idempotent by storing with it the offset of the message that triggered it, so an update already applied is skipped. This assumes replay delivers the same messages in the same order, deterministic processing, and no other node concurrently updating the same value.", cite: "DDIA pp.482–484" },
    { id: 'f25', claim: "SDI2's ad click aggregation design names two timestamps: event time, when the ad click happens, and processing time, the system time of the aggregation server that processes the click; network delays and message queues can make the gap large, up to 5 hours in its example.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f26', claim: "SDI2 compares them: event time gives more accurate results but depends on client timestamps that can be wrong or malicious; processing time is more reliable but inaccurate when events arrive late. Because accuracy matters, it recommends event time.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f27', claim: "In SDI2's example, clicks are counted in 1-minute tumbling windows by event time; slightly late events miss their window, and what SDI2 calls a watermark, an extra 15-second (adjustable) extension of each aggregation window, lets those late events be included.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f28', claim: "SDI2's extension length is a business choice: a long one catches events that arrive very late but adds latency, a short one adds less latency but is less accurate, and it does not handle events with long delays.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f29', claim: "SDI2 corrects the small inaccuracy from very late events with end-of-day reconciliation: a batch job sorts the click events by event time in every partition at the end of the day and compares the result with the real-time aggregation, which may still not match exactly because some events arrive late.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f30', claim: "In SDI2, a tumbling window fits counting ad clicks every minute, and a sliding window fits finding the top N most clicked ads in the last M minutes.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f31', claim: "SDI2's ad click aggregation requirements list correctness, handling delayed events, robustness and a latency of a few minutes.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f32', claim: "Any stateful stream process, such as windowed aggregations or join tables, must be able to recover that state after a failure: keep it local and replicate it periodically (Flink snapshots operator state to durable storage such as HDFS), or, for aggregations over a fairly short window, rebuild it by replaying the input events.", cite: "DDIA p.484" },
    { id: 'f33', claim: "Within each partition of a log-based broker, every message gets a monotonically increasing offset, and messages in a partition are totally ordered, but there is no ordering guarantee across partitions.", cite: "DDIA p.455" },
  ],
}

export default lesson
