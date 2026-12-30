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

// The sign-up flow (gateway → streaming → customer → payment) is adapted from BM's correlation-ID example (f18).
// Service names, IDs, timings and counts are illustrative.
const client = (extra: Partial<DNode> = {}) => node('client', 'client', 'Customer', 0, 1, extra)
const gw = (extra: Partial<DNode> = {}) => node('gw', 'gateway', 'Gateway', 3, 1, extra)
const stream = (extra: Partial<DNode> = {}) => node('stream', 'service', 'Streaming', 6, 1, extra)
const cust = (extra: Partial<DNode> = {}) => node('cust', 'service', 'Customer svc', 9, 0, extra)
const pay = (extra: Partial<DNode> = {}) => node('pay', 'service', 'Payment', 9, 3, extra)
const metrics = (extra: Partial<DNode> = {}) => node('metrics', 'service', 'Metrics', 2, 6, { sub: 'time series', ...extra })
const logs = (extra: Partial<DNode> = {}) => node('logs', 'storage', 'Log store', 6, 6, extra)
const traces = (extra: Partial<DNode> = {}) => node('traces', 'service', 'Trace collector', 10, 6, extra)

const callEdges = (extra: (id: string) => Partial<DEdge> = () => ({})) => [
  edge('c-gw', 'client', 'gw', { label: 'sign up', ...extra('c-gw') }),
  edge('gw-st', 'gw', 'stream', extra('gw-st')),
  edge('st-cu', 'stream', 'cust', extra('st-cu')),
  edge('st-pa', 'stream', 'pay', extra('st-pa')),
]
const requestFlow = (): Packet[] => [
  packet('c-gw'),
  packet('gw-st', { delayMs: 900 }),
  packet('st-cu', { delayMs: 1800 }),
  packet('st-pa', { delayMs: 1800 }),
]
const services = (extra: Partial<Record<'gw' | 'stream' | 'cust' | 'pay', Partial<DNode>>> = {}) =>
  [gw(extra.gw), stream(extra.stream), cust(extra.cust), pay(extra.pay)]

const lesson: Lesson = {
  num: 91,
  slug: 'observability',
  title: 'Observability: logs, traces',
  summary: 'Monitoring says something is wrong. Structured logs with a request ID and distributed traces let you ask why, for one request, across many services.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['monitoring', 'request-lifecycle'],
  learn: [
    'Why metrics show symptoms but rarely the cause',
    'Structured logs: one rich event per work unit, in each service',
    'Correlation IDs to join logs across services',
    'Traces and spans: one request’s full path',
    'Keep the cost down: levels, sampling, rate limits',
  ],
  steps: [
    step({
      id: 'symptom-no-cause',
      short: 'Symptom, no cause',
      kind: 'problem',
      title: 'The dashboard says “slow”. It doesn’t say why.',
      body: [
        'A sign-up request passes through a gateway, a streaming service, a customer service and a payment service. The error-rate chart jumps, and a few users report failed sign-ups.',
        'Metrics are good at showing the **symptom**. They are weaker at explaining the **root cause**. Which request failed, in which service, and what did it have in common with the others?',
      ],
      callouts: [
        callout('good-to-know', 'Metrics alone won’t confirm it', 'In UDS’s example, response-time variance creeps up for weeks along with traffic. The operator suspects a resource limit, but charts alone cannot validate that hypothesis.', ['f2']),
        callout('key-idea', 'Partial failures are normal', 'In a distributed system, something is usually failing somewhere, so partial failures are expected. Retries and circuit breakers tolerate many of them, but they also add complexity and behaviors that are hard to predict up front.', ['f1']),
      ],
      metrics: [metric('err', 'Sign-up errors', '2.1%', [], true)],
      facts: ['f1', 'f2', 'f5'],
      scene: scene(
        'A sign-up request fans out across four services. The metrics store shows the error rate rising but not where it comes from. Names and numbers are illustrative.',
        [client(), ...services({ pay: { state: 'failed' } }), metrics({ state: 'slow', badge: 'errors ↑' })],
        [...callEdges((id) => ({ active: true, broken: id === 'st-pa' })), edge('st-m', 'stream', 'metrics', { style: 'async', label: 'counts' })],
        [...requestFlow().slice(0, 3), packet('st-pa', { delayMs: 1800, dropAt: 0.7 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'grep-servers',
      short: 'SSH and grep',
      kind: 'naive',
      title: 'First try: log in to each server and grep its text logs',
      body: [
        'Each service writes free-form lines like `payment failed` to a local file. When something breaks, an engineer logs in to each machine and searches.',
        'Here there are four services, each with several instances. Newman’s verdict for setups like this: logging into machines one by one doesn’t cut it.',
      ],
      whatChanged: ['+ Free-text log files on each server'],
      metrics: [metric('boxes', 'Machines to search', '12')],
      facts: ['f8', 'f17'],
      scene: scene(
        'An engineer connects to each service one by one to read its local log file. The instance count is illustrative.',
        [client(), ...services({ gw: { tag: 'app.log' }, stream: { tag: 'app.log' }, cust: { tag: 'app.log' }, pay: { tag: 'app.log' } }), node('eng', 'user', 'Engineer', 2, 6, { state: 'active' })],
        [...callEdges(), edge('e-gw', 'eng', 'gw', { style: 'handshake', active: true, label: 'ssh + grep' }), edge('e-pa', 'eng', 'pay', { style: 'handshake', active: true })],
        [packet('e-gw', { style: 'handshake' }), packet('e-pa', { style: 'handshake', delayMs: 900 })],
        ['request', 'handshake'],
      ),
    }),
    step({
      id: 'lines-dont-join',
      short: 'Lines don’t connect',
      kind: 'break',
      title: 'Thousands of lines, and none of them link up',
      body: [
        'The payment log shows an error, but which sign-up was it? Each service logged its own piece of the story, in its own words, at slightly different times. Nothing ties the gateway’s line to the payment line.',
        'Logs are fine-grained and service-specific, so their signal-to-noise ratio is low. Without a shared key, rebuilding one request’s path is guesswork.',
      ],
      callouts: [
        callout('warning', 'Logs can hurt the service', 'A logging library that blocks on disk writes adds latency. If logs fill the disk, at best you lose logs and at worst the instance stops working correctly.', ['f11']),
      ],
      metrics: [metric('join', 'Lines linked to the request', '0', [], true)],
      facts: ['f11', 'f12', 'f14'],
      scene: scene(
        'Each service holds unconnected log lines, so the failing payment cannot be traced back to the sign-up that caused it.',
        [client(), ...services({ gw: { badge: '“signup ok”' }, stream: { badge: '“added pkg”' }, cust: { badge: '“updated”' }, pay: { state: 'failed', badge: '“payment failed”' } })],
        callEdges((id) => ({ broken: id === 'st-pa' })),
        [],
        ['request'],
      ),
    }),
    step({
      id: 'structured-event',
      short: 'Event per work unit',
      kind: 'technique',
      title: 'Log one structured event per unit of work',
      body: [
        'Make each log entry **structured**: key-value pairs, for example JSON, instead of a sentence. UDS goes further: each service puts everything about one of its **work units** (a request it handles, or a message it pulls from a queue) into a single event.',
        'That event records who sent it, what it was for, whether it worked, how long the steps took, and the status code and time of every network call it made. Strip personal data before it is logged.',
      ],
      callouts: [
        callout('good-to-know', 'Logs answer the one-off question', 'Averages and percentiles hide individual requests. A log event can explain why one specific user’s request failed.', ['f10']),
      ],
      whatChanged: ['Free text → key-value events', 'One event per work unit, in each service'],
      facts: ['f8', 'f10', 'f13'],
      scene: scene(
        'The payment service writes one structured event for its part of the request, with fields for the user, result, timing and downstream calls. Field values are illustrative.',
        [client(), ...services({ pay: { state: 'active', badge: '{ok:false, ms:700, bank:503}' } })],
        callEdges((id) => ({ active: true, broken: false, label: id === 'c-gw' ? 'sign up' : undefined })),
        requestFlow(),
        ['request'],
      ),
    }),
    step({
      id: 'correlation-id',
      short: 'Correlation ID',
      kind: 'technique',
      title: 'Stamp every event with the same request ID, and ship it centrally',
      body: [
        'The gateway generates a unique **correlation ID** on the first call and passes it along to every later call. Every service puts that ID in each log event. Now one query on that ID groups every entry the services emitted and kept for one sign-up.',
        'A common setup: processes still write to local files, and a local agent forwards them asynchronously to a central **log store** that you can search, so nobody logs in to machines anymore.',
      ],
      callouts: [
        callout('key-idea', 'Add it early', 'Correlation IDs are easy to add at the start and painful to retrofit later.', ['f18']),
      ],
      whatChanged: ['+ Correlation ID from the gateway', '+ Central log store'],
      metrics: [metric('join', 'Lines linked to the request', '4 of 4')],
      facts: ['f9', 'f14', 'f17', 'f18'],
      scene: scene(
        'The gateway tags the request with an ID that every service passes on and logs, and all events flow to a central log store.',
        [client(), ...services({ gw: { state: 'active', badge: 'id=abc-123' }, stream: { tag: 'abc-123' }, cust: { tag: 'abc-123' }, pay: { tag: 'abc-123' } }), logs({ state: 'new', sub: 'query: abc-123' })],
        [...callEdges((id) => ({ active: true, label: id === 'gw-st' ? 'id=abc-123' : id === 'c-gw' ? 'sign up' : undefined })), edge('gw-l', 'gw', 'logs', { style: 'async' }), edge('st-l', 'stream', 'logs', { style: 'async' }), edge('cu-l', 'cust', 'logs', { style: 'async' }), edge('pa-l', 'pay', 'logs', { style: 'async', active: true })],
        [...requestFlow(), packet('gw-l', { style: 'async', delayMs: 2700 }), packet('st-l', { style: 'async', delayMs: 2700 }), packet('cu-l', { style: 'async', delayMs: 2700 }), packet('pa-l', { style: 'async', delayMs: 2700 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'traces',
      short: 'Traces and spans',
      kind: 'technique',
      title: 'Trace the request: spans stitched by a trace ID',
      body: [
        'A **trace** follows one request across every service. When the request starts it gets a **trace ID**, which travels with each call, for example in an HTTP header. Each stage records a **span**: one timed operation with key-value details.',
        'When a span ends, it goes to a **collector** that stitches all spans with the same trace ID into one picture. Spans nest and can overlap, so their durations don’t add up. In this illustrative trace, the Gateway span covers the whole 840 ms request; inside it, Streaming takes 810 ms and calls Customer (40 ms) and Payment (700 ms) in parallel. Payment is the longest span on the path, so it is the bottleneck.',
      ],
      callouts: [
        callout('good-to-know', 'What traces help with', 'Debugging one customer’s failed request, rare issues, issues shared by requests with something in common, and finding the bottleneck in the end-to-end path.', ['f21']),
      ],
      whatChanged: ['+ Trace ID in request headers', '+ Trace collector'],
      metrics: [metric('total', 'End-to-end (Gateway span)', '840 ms'), metric('slowest', 'Slowest downstream span', 'Payment 700 ms', [], true)],
      facts: ['f19', 'f20', 'f21'],
      scene: scene(
        'Every service sends its span to the trace collector when the span ends. Spans nest: the Gateway span (840 ms) is the whole request, Streaming (810 ms) runs inside it, and Customer (40 ms) and Payment (700 ms) run in parallel inside Streaming. Timings are illustrative.',
        [client(), ...services({ gw: { sub: 'span 840 ms' }, stream: { sub: 'span 810 ms' }, cust: { sub: 'span 40 ms' }, pay: { state: 'slow', sub: 'span 700 ms' } }), traces({ state: 'new', badge: 'trace abc-123' })],
        [...callEdges(() => ({ active: true })), edge('gw-t', 'gw', 'traces', { style: 'async' }), edge('st-t', 'stream', 'traces', { style: 'async' }), edge('cu-t', 'cust', 'traces', { style: 'async' }), edge('pa-t', 'pay', 'traces', { style: 'async', active: true, label: 'span' })],
        [...requestFlow(), packet('cu-t', { style: 'async', delayMs: 2700 }), packet('pa-t', { style: 'async', delayMs: 2900 }), packet('st-t', { style: 'async', delayMs: 3100 }), packet('gw-t', { style: 'async', delayMs: 3300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'bill-explodes',
      short: 'The bill explodes',
      kind: 'break',
      title: 'Log and trace everything, and the bill explodes',
      body: [
        'Now every request writes rich events on every hop, and every hop emits a span. As you add nodes, the volume grows with them. One bad commit that logs inside a loop can flood the collector.',
        'Storing that much data is expensive, and its high dimensionality makes it costly even in compact binary formats. Collecting trace data can even slow down the system you are watching.',
      ],
      metrics: [metric('vol', 'Log volume per day', '4 TB', [], true)],
      facts: ['f12', 'f16', 'f23'],
      scene: scene(
        'All four services flood the log store and trace collector, which turn red under the load. The volume is illustrative.',
        [client(), ...services(), logs({ state: 'failed', badge: 'ingest overloaded' }), traces({ state: 'slow' })],
        [...callEdges(() => ({ active: true })), edge('gw-l', 'gw', 'logs', { style: 'async', active: true }), edge('st-l', 'stream', 'logs', { style: 'async', active: true }), edge('pa-l', 'pay', 'logs', { style: 'async', active: true }), edge('pa-t', 'pay', 'traces', { style: 'async', active: true })],
        [packet('gw-l', { style: 'async', count: 3 }), packet('st-l', { style: 'async', count: 3 }), packet('pa-l', { style: 'async', count: 3 }), packet('pa-t', { style: 'async', count: 3 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'control-cost',
      short: 'Levels and sampling',
      kind: 'technique',
      title: 'Control the volume: levels, sampling and rate limits',
      body: [
        'Use **log levels** (debug, info, warning, error) behind a knob you can turn at run time: raise verbosity while investigating, lower it afterwards. **Sample**: for example, log only every nth event, and sample failed requests more often than successful ones.',
        'Tracing usually needs sampling too. Newman reports that Jaeger’s default setting captures 1 call in 1,000, and gives an example of dynamic sampling: keep every error, but only 1 in 100 successful operations if they are all similar. Finally, the log collector should be able to **rate-limit** incoming data, which helps protect it and your bill when one buggy service floods it.',
      ],
      callouts: [
        callout('good-to-know', 'Aggregates are cheaper', 'You can turn events into in-memory counters and emit only metrics, but then you lose the ability to drill into individual requests.', ['f16']),
      ],
      whatChanged: ['+ Dynamic log level', '+ Sampling: errors more often than successes', '+ Collector rate limit'],
      metrics: [metric('jaeger', 'Jaeger default sample (per Newman)', '1 in 1,000', ['f23'])],
      facts: ['f15', 'f16', 'f23'],
      scene: scene(
        'In this illustrative policy, services keep every error event but only 1% of successes, and the collector rate-limits what it accepts.',
        [client(), ...services({ pay: { badge: 'keep all errors' }, gw: { badge: 'sample 1%' } }), logs({ state: 'active', sub: 'rate-limited' }), traces({ state: 'active', sub: 'sampled' })],
        [...callEdges(() => ({ active: true })), edge('gw-l', 'gw', 'logs', { style: 'async', active: true }), edge('pa-l', 'pay', 'logs', { style: 'async', active: true }), edge('pa-t', 'pay', 'traces', { style: 'async' })],
        [...requestFlow(), packet('pa-l', { style: 'async', delayMs: 2700 }), packet('gw-l', { style: 'async', delayMs: 2700, dropAt: 0.5 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'Three kinds of data',
      kind: 'tradeoff',
      title: 'Metrics, logs and traces each pay a different price',
      body: [
        '**Metrics** usually sit in time-series stores: high throughput, but poor at many dimensions. In Prometheus, every unique combination of label values becomes its own time series, so avoid labels like user IDs that have many distinct values. **Logs and traces** usually sit in stores that handle many dimensions but struggle with high throughput, which is one reason volume control matters.',
        '**Tracing** is hard to retrofit, because every component on the path, including third-party libraries and services, has to pass the trace context along. Libraries that support standards such as OpenTelemetry may do this out of the box, and a service mesh can help, but you will usually still instrument your own code.',
      ],
      callouts: [
        callout('good-to-know', 'Not three separate things', 'Metrics and traces can be derived from events: a metric can aggregate counters or observations across many events, and a trace can order the events of one request. Newman calls the “three pillars” label overly reductive for this reason.', ['f7', 'f24']),
      ],
      facts: ['f4', 'f7', 'f22', 'f24', 'f25', 'f26'],
      scene: scene(
        'A common setup with three stores side by side: metrics for high-throughput health signals, logs and traces for detailed, sampled debugging data.',
        [client(), ...services({ gw: { state: 'active' }, pay: { state: 'active' } }), metrics({ state: 'active', sub: 'throughput ↑ dims ↓' }), logs({ state: 'active', sub: 'dims ↑ throughput ↓' }), traces({ state: 'active', sub: 'per-request path' })],
        [...callEdges(() => ({ active: true })), edge('gw-m', 'gw', 'metrics', { style: 'async', active: true }), edge('st-l', 'stream', 'logs', { style: 'async', active: true }), edge('pa-t', 'pay', 'traces', { style: 'async', active: true })],
        [packet('gw-m', { style: 'async' }), packet('st-l', { style: 'async', delayMs: 300 }), packet('pa-t', { style: 'async', delayMs: 600 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: from “something is wrong” to “here is why”',
      body: [
        'Monitoring detects the symptom; observability lets you test a hypothesis about the cause quickly. Newman frames it as a property of the system: how well you can understand its inner state from what it outputs. In each service, log one structured event per work unit (a request or a queue message), stamped with a request ID, and ship it centrally.',
        'Add traces to see a request’s full path and find the slow hop. Keep costs in check with log levels, sampling and collector rate limits.',
      ],
      facts: ['f3', 'f5', 'f6', 'f9', 'f13', 'f14', 'f15', 'f16', 'f20', 'f21'],
      scene: scene(
        'The complete picture: services emit metrics, structured logs with a shared request ID, and spans to a trace collector.',
        [client(), ...services({ gw: { state: 'active', badge: 'id=abc-123' } }), metrics({ state: 'active' }), logs({ state: 'active' }), traces({ state: 'active' })],
        [...callEdges(() => ({ active: true })), edge('gw-m', 'gw', 'metrics', { style: 'async', active: true }), edge('st-l', 'stream', 'logs', { style: 'async', active: true }), edge('pa-t', 'pay', 'traces', { style: 'async', active: true })],
        [...requestFlow(), packet('gw-m', { style: 'async', delayMs: 2700 }), packet('st-l', { style: 'async', delayMs: 2700 }), packet('pa-t', { style: 'async', delayMs: 2700 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Distributed systems behave in ways you cannot predict up front; you need detailed data to test hypotheses about failures.',
      'Monitoring detects symptoms well but is weaker at explaining root causes; logs and traces fill that gap.',
    ],
    when: [
      'Correlation IDs as soon as a request crosses more than one service, so its story is split across machines; a dedicated tracing tool once the system is complex enough to warrant it.',
      'When you need to explain one specific request, such as a customer’s support ticket, or find the bottleneck on the path.',
    ],
    whenNot: [
      'Do not keep every event from every request at scale; sample, or the cost and load explode.',
      'Do not put unbounded values like user IDs into metric labels; keep them in logs and traces.',
    ],
    how: [
      'In each service, emit one structured event per work unit, with outcome, timings and every downstream call.',
      'Generate a correlation or trace ID at the edge and pass it on every call.',
      'Ship logs through a local agent to a central store; send spans to a trace collector.',
      'Use dynamic log levels, sampling (failed requests more often than successes), and rate limits at the collector.',
    ],
    tradeoffs: [
      'Rich events make debugging fast but cost money to ingest and store.',
      'Sampling cuts cost but can drop the one request you needed.',
      'Tracing needs every component on the path, including third-party ones, to propagate context; built-in library support or a service mesh can help.',
      'Aggregating events into metrics is cheaper but loses drill-down.',
    ],
    facts: ['f1', 'f3', 'f5', 'f9', 'f12', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f20', 'f21', 'f22', 'f23', 'f25', 'f26'],
  },
  quiz: [
    {
      q: 'A request passes through five services and fails in the last one. What lets you pull every log line for that one request?',
      options: [
        'A higher log level',
        'A correlation ID created at the first call and passed to every later call',
        'A per-minute error-rate metric',
        'Logging to the local disk only',
      ],
      answer: 1,
      explain: 'If every service logs the same ID, one query on that ID groups all the log lines for that request that were emitted and kept.',
      facts: ['f14', 'f18'],
    },
    {
      q: 'How does a trace collector know which spans belong to the same request?',
      options: [
        'Spans arrive in order',
        'Each span carries the trace ID assigned when the request began',
        'It matches spans by timestamp',
        'Each service sends the whole trace',
      ],
      answer: 1,
      explain: 'The trace ID is propagated with every call, each span contains it, and the collector stitches spans with the same ID together.',
      facts: ['f20'],
    },
    {
      q: 'Your log bill is climbing. Which approach does UDS suggest for cutting volume while keeping the most useful events?',
      options: [
        'Sample, logging failed requests more often than successful ones',
        'Turn all logging off',
        'Log only successful requests',
        'Store everything as free text',
      ],
      answer: 0,
      explain: 'Sampling reduces verbosity, and prioritizing failed requests keeps the events with the highest signal.',
      facts: ['f15'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A distributed system is never 100% healthy, since something is always failing; resiliency mechanisms like retries and circuit breakers let it tolerate many failures but add complexity, making emergent behaviors harder to reason about and impossible to predict up front.", cite: "UDS p.333" },
    { id: 'f2', claim: "When debugging, an operator makes a hypothesis and tries to validate it; in UDS's example, response-time variance grows slowly over weeks along with traffic, the operator suspects a resource limit, and metrics and charts alone will not validate that hypothesis.", cite: "UDS p.333" },
    { id: 'f3', claim: "Observability is a set of tools giving granular insight into a system in production so you can understand its emergent behaviors; a good platform tries to minimize the time it takes to validate hypotheses, which needs granular events with rich context because you cannot know up front what will be useful.", cite: "UDS pp.333–334" },
    { id: 'f4', claim: "Metrics live in time-series stores that handle high throughput but struggle with high dimensionality, while event logs and traces go to stores that handle high-dimensional data but struggle with high throughput; metrics are mainly for monitoring, logs and traces mainly for debugging.", cite: "UDS p.334" },
    { id: 'f5', claim: "Observability is a superset of monitoring: monitoring focuses on tracking a system's health and is good at detecting failure symptoms, but less so at explaining their root cause.", cite: "UDS p.334" },
    { id: 'f6', claim: "Sam Newman describes monitoring as an activity you do and observability as a property of the system: the extent to which you can understand its internal state from its external outputs, so you can ask questions you would never have thought to ask before.", cite: "BM p.390" },
    { id: 'f7', claim: "Newman considers the \"three pillars\" model of metrics, logging and distributed tracing overly reductive, because the concepts overlap (a trace can be built from log lines) and any of these outputs can be seen as an event from which traces, indexes or aggregates are projected.", cite: "BM pp.390–392" },
    { id: 'f8', claim: "A log is an immutable list of time-stamped events; an event can be free-form text or structured, for example JSON, and a structured event is typically a bag of key-value pairs.", cite: "UDS p.334" },
    { id: 'f9', claim: "Logs are typically written to disk files and shipped asynchronously by an agent to an external log collector such as an ELK stack or AWS CloudWatch Logs.", cite: "UDS p.335" },
    { id: 'f10', claim: "Logs help trace back from a symptom, like a crash, to its root cause, and help investigate long-tail behavior that metrics summarized as averages and percentiles cannot explain, such as why one specific user request fails.", cite: "UDS p.335" },
    { id: 'f11', claim: "Logging libraries can add overhead if misused, especially when they block on disk writes; a disk filled by excessive logging can, at best, lose logs and, at worst, stop the service instance from working correctly.", cite: "UDS pp.335–336" },
    { id: 'f12', claim: "Ingesting, processing and storing large volumes of logs is not cheap; structured binary logs are more efficient than text but still expensive due to high dimensionality, and logs have a low signal-to-noise ratio because they are fine-grained and service-specific.", cite: "UDS p.336" },
    { id: 'f13', claim: "UDS recommends storing all data about one work unit (typically a request or a message from a queue) in a single event, including who created it, what it was for, whether it succeeded, timings, and the response time and status code of every network call; sensitive data such as users' personal data should be stripped.", cite: "UDS p.336" },
    { id: 'f14', claim: "Even with one event per work unit, correlating a caller's event with a downstream callee's event still needs a join, so every event should include the identifier of the request or message.", cite: "UDS p.336" },
    { id: 'f15', claim: "Logging costs can be controlled with log levels behind a dynamic knob, and with sampling, for example logging only every nth event, with failed requests sampled more often than successful ones.", cite: "UDS p.337" },
    { id: 'f16', claim: "As nodes are added, logging volume increases, and a bug can cause excessive logging, so log collectors need to be able to rate-limit requests; emitting in-memory aggregates instead of raw logs is cheaper but gives up the ability to drill down.", cite: "UDS p.337" },
    { id: 'f17', claim: "Newman says that with many servers, logging into machines to read logs does not cut it; log aggregation tools generally have processes log to the local filesystem while a local daemon forwards the logs to a central queryable store.", cite: "BM pp.393–394" },
    { id: 'f18', claim: "A correlation ID is generated on the first call, for example at the gateway, and passed along to every later call so that all log lines for the request share it and can be extracted together; Newman notes they are easy to add early and hard to retrofit.", cite: "BM pp.397–399" },
    { id: 'f19', claim: "Tracing captures the whole lifespan of a request as it moves through services; a trace is a list of causally related spans, each span an interval of time for a logical operation or work unit, with key-value pairs.", cite: "UDS p.337" },
    { id: 'f20', claim: "When a request begins it is assigned a unique trace ID, propagated across threads and from caller to callee in network calls (for example through HTTP headers); each stage emits a span containing the trace ID to a collector, which stitches spans into a trace. Popular collectors include Open Zipkin and AWS X-Ray.", cite: "UDS pp.337–338" },
    { id: 'f21', claim: "Traces help debug issues for very specific requests (such as those in support tickets), rare issues, and issues shared by many requests with something in common, like slow responses from a subset of instances; they also help identify bottlenecks in the end-to-end path and attribute resource use to users.", cite: "UDS pp.338–339" },
    { id: 'f22', claim: "Tracing is challenging to retrofit, because every component in the request path, including third-party frameworks, libraries and services, must support propagating the trace context; UDS notes that the service mesh pattern can help retrofit tracing.", cite: "UDS p.339" },
    { id: 'f23', claim: "Collecting trace data can affect the system itself, so tracing usually samples; Google's Dapper sampled aggressively at random, Jaeger by default captures only 1 in 1,000 calls, and dynamic sampling can, for example, keep every error but only 1 in 100 similar successful operations.", cite: "BM pp.408–409" },
    { id: 'f24', claim: "Metrics and traces can be seen as derived views built from event logs: a metric is a time series of summary statistics derived by aggregating counters or observations over multiple events, and a trace can be derived by aggregating all events belonging to one request's lifecycle into an ordered list.", cite: "UDS p.339" },
    { id: 'f25', claim: "Newman warns that systems built for low-cardinality data, such as Prometheus, struggle with high-cardinality data; Prometheus' own guidance quoted in BM says every unique combination of key-value label pairs is a new time series, so labels should not store dimensions with many different values such as user IDs or email addresses.", cite: "BM pp.404–405" },
    { id: 'f26', claim: "Newman says a simple correlation ID in log files can let you defer a dedicated tracing tool until the system is complex enough to warrant it; with standard APIs such as OpenTelemetry, some third-party libraries and frameworks come with tracing support built in, though you will likely still instrument your own code.", cite: "BM pp.399, 409" },
  ],
}

export default lesson
