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

// The ad-click counting scenario follows SDI2 ch22 (f1, f19); job names, layout and timings are illustrative.
const src = (extra: Partial<DNode> = {}) => node('src', 'client', 'Ad clicks', 0, 4, { state: 'active', ...extra })
const log = (extra: Partial<DNode> = {}) => node('log', 'topic', 'Click log', 3, 4, { sub: 'immutable, retained', ...extra })
const raw = (extra: Partial<DNode> = {}) => node('raw', 'storage', 'Raw data', 3, 7, { sub: 'master copy', ...extra })
const out1 = (extra: Partial<DNode> = {}) => node('out1', 'database', 'Results v1', 9, 2, { state: 'active', ...extra })
const out2 = (extra: Partial<DNode> = {}) => node('out2', 'database', 'Results v2', 9, 6, { state: 'new', ...extra })
const batch = (extra: Partial<DNode> = {}) => node('batch', 'worker', 'Batch job', 6, 1, { sub: 'all data, slow', ...extra })
const speed = (extra: Partial<DNode> = {}) => node('speed', 'worker', 'Stream job', 6, 7, { sub: 'recent data, fast', ...extra })
const serving = (extra: Partial<DNode> = {}) => node('serving', 'service', 'Serving layer', 9, 4, { sub: 'merges views', ...extra })
const dash = (extra: Partial<DNode> = {}) => node('dash', 'user', 'Dashboard', 12, 4, extra)
const lambdaEdges = (extra: Partial<DEdge> = {}) => [
  edge('s-l', 'src', 'log', { active: true, ...extra }),
  edge('l-raw', 'log', 'raw', { style: 'async', active: true, ...extra }),
  edge('raw-b', 'raw', 'batch', { style: 'async', label: 'nightly (illustrative)', active: true, ...extra }),
  edge('l-sp', 'log', 'speed', { style: 'async', active: true, ...extra }),
  edge('b-sv', 'batch', 'serving', { label: 'up to last batch run', active: true, ...extra }),
  edge('sp-sv', 'speed', 'serving', { label: 'since last batch run', active: true, ...extra }),
  edge('d-sv', 'dash', 'serving', { label: 'query', active: true, ...extra }),
]

const lesson: Lesson = {
  num: 69,
  slug: 'lambda-vs-kappa',
  title: 'Lambda vs Kappa, unbundling the database',
  summary: 'Compare running batch and streaming side by side (Lambda) with one stream framework that reprocesses on demand by replaying a retained log (Kappa), and see how logs feed derived data.',
  level: 'Advanced',
  minutes: 12,
  prereqs: ['batch-processing', 'stream-processing', 'event-sourcing-replay'],
  learn: [
    'Why derived output must be rebuildable',
    'Lambda: batch layer + speed layer + serving',
    'The cost of writing the logic twice',
    'Kappa: replay the log with one stream job',
    'Logs as the backbone of derived data',
  ],
  steps: [
    step({
      id: 'code-changes',
      short: 'Code always changes',
      kind: 'problem',
      title: 'Fresh numbers now, correct numbers always',
      body: [
        'You count ad clicks per minute for a dashboard used for billing and reporting. In SDI2’s design a few minutes of end-to-end latency is acceptable, unlike real-time bidding, which runs in under a second. The counts must also be right.',
        'Then you find a bug in the counting code, or you need a new derived field. When a change affects results you have already produced, the historical output must be **recomputed** from the input. Systems with no easy way to reprocess cannot evolve quickly.',
      ],
      callouts: [
        callout('key-idea', 'Keep the raw data', 'SDI2 stores both raw clicks and aggregated counts. Raw data lets you recalculate after a bug is fixed. Aggregates are tuned for fast queries.', ['f1']),
      ],
      facts: ['f1', 'f2', 'f27'],
      scene: scene(
        'Clicks flow into a log and a stream job that feeds a live dashboard. A bug has made the current counts wrong. The bug is illustrative.',
        [src(), log({ state: 'active' }), speed({ x: 6, y: 4, state: 'failed', badge: 'bug in v1', sub: 'counts per minute' }), dash({ x: 10, y: 4, tag: 'wrong counts' })],
        [edge('s-l', 'src', 'log', { active: true }), edge('l-sp', 'log', 'speed', { style: 'async', active: true }), edge('sp-d', 'speed', 'dash', { style: 'error', active: true })],
        [packet('s-l'), packet('l-sp', { style: 'async', delayMs: 900 }), packet('sp-d', { style: 'error', delayMs: 1800 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'lambda',
      short: 'Run both: Lambda',
      kind: 'naive',
      title: 'The popular answer: run batch and streaming side by side',
      body: [
        'The **Lambda architecture** keeps an immutable master copy of all the data and feeds it to two layers. The **batch layer** periodically recomputes accurate views from *all* the data. The **speed layer** processes new data as it arrives, for low latency.',
        'A **serving layer** answers queries by combining the two: batch results for the interval the last batch run covered, plus speed-layer results for the newer tail. Once a batch view covers the same data, it can replace the speed-layer results.',
      ],
      callouts: [
        callout('good-to-know', 'What Lambda got right', 'It keeps input data unchanged and treats processing as a series of materialized stages. Kreps also credits it for highlighting reprocessing, an often-ignored problem.', ['f2', 'f3']),
      ],
      whatChanged: ['+ Batch layer', '+ Speed layer', '+ Serving layer merges both'],
      facts: ['f2', 'f3', 'f4', 'f5', 'f6', 'f7'],
      scene: scene(
        'Clicks go to an immutable log and raw store. A batch job recomputes from all raw data on an illustrative nightly schedule, a stream job covers clicks since the last batch run, and the serving layer combines both for the dashboard.',
        [src(), log({ state: 'active' }), raw({ state: 'active' }), batch({ state: 'active' }), speed({ state: 'active' }), serving({ state: 'active' }), dash()],
        lambdaEdges(),
        [packet('s-l'), packet('l-sp', { style: 'async', delayMs: 900 }), packet('sp-sv', { delayMs: 1800 }), packet('l-raw', { style: 'async', delayMs: 900 }), packet('raw-b', { style: 'async', delayMs: 1800, durationMs: 1800 }), packet('b-sv', { delayMs: 3600 }), packet('d-sv', { delayMs: 300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'twice',
      short: 'Same logic, twice',
      kind: 'break',
      title: 'Two systems that must agree, forever',
      body: [
        'In the classic Lambda setup, the counting logic is implemented **twice**, once for the batch framework and once for the stream framework, and the results are stitched together at query time. Two processing paths that must produce the same result means two codebases to keep consistent.',
        'Jay Kreps says keeping code that must produce the same result in two complex distributed systems is exactly as painful as it sounds. Code ends up tailored to each framework, and he says the operational complexity seems to be universally agreed on by everyone doing it.',
      ],
      callouts: [
        callout('anti-pattern', 'The one-framework fix', 'Tools that compile one program to both batch and streaming can avoid coding the logic twice, but they still leave two systems to run and debug, and only the features both support.', ['f11']),
      ],
      metrics: [metric('codebases', 'Implementations in this setup', '2', ['f8', 'f9'], true)],
      facts: ['f8', 'f9', 'f10', 'f11'],
      scene: scene(
        'The same counting logic lives in the batch job and the stream job. A fix applied to one but not the other makes their views disagree.',
        [
          src(), log({ state: 'active' }), raw({ state: 'active' }),
          batch({ state: 'active', badge: 'logic v2 (fixed)' }),
          speed({ state: 'failed', badge: 'logic v1 (old)' }),
          serving({ state: 'slow', badge: 'views disagree' }), dash(),
        ],
        lambdaEdges().map((e) => (e.id === 'sp-sv' ? { ...e, style: 'error' as const } : e)),
        [packet('b-sv'), packet('sp-sv', { style: 'error', delayMs: 400 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'why-not-stream',
      short: 'Why not just stream?',
      kind: 'technique',
      title: 'Ask the obvious question: why can’t the stream job reprocess?',
      body: [
        'Stream processors already run in parallel. Why not handle reprocessing by raising the parallelism and replaying history very fast? The feeling that streaming is wrong for historical data comes from older systems that scaled poorly or threw their input away.',
        'Nothing about streaming is inherently approximate or lossy. Being able to read the history again makes reprocessing possible. Correct results still depend on the aggregation itself, for example how it handles events that arrive late.',
      ],
      facts: ['f21', 'f26', 'f28'],
      scene: scene(
        'The batch path fades out. The question is whether one stream job, reading a retained log, can do both jobs.',
        [src(), log({ state: 'active' }), raw({ state: 'dimmed' }), batch({ state: 'dimmed', tag: 'needed?' }), speed({ state: 'active', sub: 'can it replay?' }), serving({ state: 'active' }), dash()],
        lambdaEdges().map((e) => (['l-raw', 'raw-b', 'b-sv'].includes(e.id) ? { ...e, active: false } : e)),
        [packet('s-l'), packet('l-sp', { style: 'async', delayMs: 900 }), packet('sp-sv', { delayMs: 1800 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'kappa',
      short: 'One path: Kappa',
      kind: 'technique',
      title: 'Kappa: one stream framework, one codebase',
      body: [
        'The **Kappa architecture** drops the batch layer. A single stream processing engine handles real-time processing, and also reprocessing when it is needed. Normally one job runs, and a second copy runs only while you reprocess.',
        'The trick is the input. Keep the full log in a system such as Kafka that retains it and allows many readers. To be able to reprocess 30 days, keep 30 days. A reader just keeps an offset in each partition, so going back in time means restarting from an earlier offset, such as the earliest retained one.',
      ],
      callouts: [
        callout('key-idea', 'Not tied to Kafka', 'Any store that keeps ordered data for a long time works. Kreps notes the idea resembles event sourcing, CQRS and materialized view maintenance.', ['f25']),
      ],
      whatChanged: ['− Batch layer', 'Log retained (e.g. 30 days)'],
      metrics: [metric('retention', 'Log retention (example)', '30 days', ['f13'])],
      facts: ['f12', 'f13', 'f14', 'f18', 'f25', 'f30'],
      scene: scene(
        'Clicks go into a retained log. One stream job reads it and writes the results the dashboard queries. There is no batch path.',
        [src(), log({ state: 'active', sub: 'retained 30 days', x: 3 }), speed({ x: 6, y: 4, state: 'active', label: 'Stream job v1' }), node('out1', 'database', 'Results v1', 9, 4, { state: 'active' }), dash()],
        [edge('s-l', 'src', 'log', { active: true }), edge('l-sp', 'log', 'speed', { style: 'async', active: true }), edge('sp-o1', 'speed', 'out1', { active: true }), edge('d-o1', 'dash', 'out1', { label: 'query', active: true })],
        [packet('s-l'), packet('l-sp', { style: 'async', delayMs: 900 }), packet('sp-o1', { delayMs: 1800 }), packet('d-o1', { delayMs: 300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'reprocess',
      short: 'Replay to a new table',
      kind: 'technique',
      title: 'Reprocessing in Kappa: run v2 next to v1',
      body: [
        'You fixed the bug, and the historical counts need rebuilding. Start a **second copy** of the job, running the new code, that reads the log from the **earliest retained offset in each partition** and writes to a **new output table**. Give it extra parallelism so it catches up quickly.',
        'When v2 has caught up, switch the dashboard to the new table. Then stop v1 and delete its table. In Kreps’s version you reprocess only when the processing code changes and you actually need to recompute results, using the same framework and the same input.',
      ],
      whatChanged: ['+ Job v2 from the earliest retained offset', '+ Results v2 table'],
      facts: ['f13', 'f14', 'f18'],
      scene: scene(
        'Stream job v1 keeps serving. Job v2 replays the log from the earliest retained offsets into a new results table that will replace v1’s.',
        [
          src(), log({ state: 'active', x: 3 }),
          speed({ x: 6, y: 2, state: 'active', label: 'Stream job v1', sub: 'live' }),
          node('v2', 'worker', 'Stream job v2', 6, 6, { state: 'new', sub: 'replay retained log', badge: 'more parallelism' }),
          out1(),
          out2({ tag: 'catching up' }),
          dash({ y: 2 }),
        ],
        [
          edge('s-l', 'src', 'log', { active: true }),
          edge('l-sp', 'log', 'speed', { style: 'async', active: true }),
          edge('sp-o1', 'speed', 'out1', { active: true }),
          edge('l-v2', 'log', 'v2', { style: 'async', label: 'earliest retained', active: true }),
          edge('v2-o2', 'v2', 'out2', { active: true }),
          edge('d-o1', 'dash', 'out1', { label: 'query', active: true }),
        ],
        [packet('l-sp', { style: 'async' }), packet('l-v2', { style: 'async', count: 4, durationMs: 600 }), packet('v2-o2', { delayMs: 600, count: 3 }), packet('d-o1', { delayMs: 300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'cutover',
      short: 'Switch and roll back',
      kind: 'technique',
      title: 'Cut over, and keep a rollback button',
      body: [
        'Point the dashboard at Results v2. For a short time, keep **both jobs running and both tables** up to date. If v2 looks wrong, one switch sends reads back to v1 instantly. If you had already stopped v1, switching back would show results that stop at the moment it stopped.',
        'For important outputs, an automatic A/B test or bandit algorithm can control the cut-over, so you can check that the fix did not make things worse. Kreps notes the two tables could often be combined, but separate ones make rollback simple.',
      ],
      whatChanged: ['Dashboard → Results v2', 'v1 kept running briefly for rollback'],
      facts: ['f13', 'f15'],
      scene: scene(
        'The dashboard now queries Results v2. Job v1 keeps updating its own table for a short rollback window, after which it is stopped and its table deleted.',
        [
          src(), log({ state: 'active', x: 3 }),
          speed({ x: 6, y: 2, state: 'active', label: 'Stream job v1', sub: 'still running' }),
          node('v2', 'worker', 'Stream job v2', 6, 6, { state: 'active', sub: 'live' }),
          out1({ tag: 'rollback target' }),
          out2({ state: 'active' }),
          dash({ y: 6 }),
        ],
        [
          edge('s-l', 'src', 'log', { active: true }),
          edge('l-sp', 'log', 'speed', { style: 'async', active: true }),
          edge('sp-o1', 'speed', 'out1', { active: true }),
          edge('l-v2', 'log', 'v2', { style: 'async', active: true }),
          edge('v2-o2', 'v2', 'out2', { active: true }),
          edge('d-o2', 'dash', 'out2', { label: 'query', active: true }),
        ],
        [packet('s-l'), packet('l-sp', { style: 'async', delayMs: 900 }), packet('sp-o1', { delayMs: 1800 }), packet('l-v2', { style: 'async', delayMs: 900 }), packet('v2-o2', { delayMs: 1800 }), packet('d-o2', { delayMs: 300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'sdi2-case',
      short: 'Ad click recalculation',
      kind: 'case',
      title: 'Case: SDI2’s variant, recalculating in place',
      body: [
        'SDI2’s ad click design uses Kappa in a different way. When a major bug is found, the counts are recalculated from raw data **starting where the bug was introduced**. A recalculation service reads that raw data in a batched job and sends it to a **dedicated instance** of the same aggregation service, so live processing is not slowed by the replay.',
        'Unlike Kreps’s two tables, both the live and the recalculated results go through the **same** second message queue and database writer, updating the existing aggregation database. The replay reuses the aggregation code. Only the data source differs: raw data instead of the live stream.',
      ],
      facts: ['f19', 'f20'],
      scene: scene(
        'The live path counts clicks from the queue. A recalculation service reads raw data from the point the bug started and sends it to a dedicated instance of the same aggregation service. Both instances feed the shared result queue and database writer, which update the aggregation database.',
        [
          src({ label: 'Click queue' }),
          node('agg', 'worker', 'Aggregation', 4, 2, { state: 'active', sub: 'live' }),
          raw({ x: 1, y: 7, state: 'active' }),
          node('recalc', 'service', 'Recalculation', 4, 7, { state: 'new', sub: 'batched read' }),
          node('agg2', 'worker', 'Aggregation', 7, 7, { state: 'new', sub: 'dedicated: recalc only' }),
          node('mq', 'queue', 'Result queue', 8, 3, { state: 'active', sub: 'shared' }),
          node('writer', 'worker', 'DB writer', 10, 5, { state: 'active', sub: 'shared' }),
          node('aggdb', 'database', 'Aggregation DB', 12, 2, { state: 'active', tag: 'updated in place' }),
        ],
        [
          edge('s-agg', 'src', 'agg', { active: true }),
          edge('agg-mq', 'agg', 'mq', { active: true }),
          edge('raw-rc', 'raw', 'recalc', { style: 'async', label: 'from bug start', active: true }),
          edge('rc-agg2', 'recalc', 'agg2', { style: 'async', active: true }),
          edge('agg2-mq', 'agg2', 'mq', { active: true }),
          edge('mq-w', 'mq', 'writer', { active: true }),
          edge('w-db', 'writer', 'aggdb', { active: true }),
        ],
        [packet('s-agg'), packet('agg-mq', { delayMs: 900 }), packet('raw-rc', { style: 'async', delayMs: 300 }), packet('rc-agg2', { style: 'async', delayMs: 1200 }), packet('agg2-mq', { delayMs: 2100 }), packet('mq-w', { delayMs: 3000 }), packet('w-db', { delayMs: 3900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'Lambda or Kappa?',
      kind: 'tradeoff',
      title: 'Choosing between them',
      body: [
        'Kreps calls the resource trade-off somewhat of a wash, and the real cost depends on your workload. Lambda runs reprocessing and live processing all the time. His Kappa rollout runs a second job only while reprocessing. With two equally sized result tables side by side, it temporarily needs **2x the output storage** and a database that handles a high-volume reload.',
        'Kappa’s real win is simplicity: you develop, test, debug and operate a single framework. Kreps’s rule of thumb: if you are not latency sensitive, use batch. If you are, use streaming. Avoid running both unless you absolutely must.',
      ],
      metrics: [metric('storage', 'Output storage, two equal tables', '2x', ['f16'], true)],
      facts: ['f16', 'f17'],
      scene: scene(
        'Lambda keeps two always-on paths. Kappa runs one path and adds a temporary replay job and a second results table when historical output needs rebuilding.',
        [
          node('lam', 'region', 'Lambda', 3, 2, { sub: 'batch + stream, always on' }),
          node('lb', 'worker', 'Batch', 1, 5, { state: 'active', parent: 'lam' }),
          node('ls', 'worker', 'Stream', 5, 5, { state: 'active', parent: 'lam' }),
          node('kap', 'region', 'Kappa', 9, 2, { sub: 'one stream job' }),
          node('ks', 'worker', 'Stream v1', 8, 5, { state: 'active', parent: 'kap' }),
          node('kr', 'worker', 'Replay v2', 11, 5, { state: 'new', tag: 'only when rebuilding', parent: 'kap' }),
        ],
        [],
        [],
        ['request'],
      ),
    }),
    step({
      id: 'log-is-truth',
      short: 'Log as the backbone',
      kind: 'case',
      title: 'Towards unbundling: logs as the backbone',
      body: [
        'No single system does everything, so apps combine a database, a cache, a search index and a warehouse, each with its own copy. Logs connect them, in three roles. An **authoritative event log** (lesson 68): *if* you treat it as the system of record, state is derived from it, or as Pat Helland puts it, the truth is the log. An **immutable analytics input**, like Kappa’s click log. A **CDC feed** (lesson 67), where the source database stays the system of record and the feed carries its changes.',
        'A derived store can be rebuilt by replaying from wherever the retained history starts, provided that covers everything it needs. If the full history is gone, start from a consistent snapshot plus the changes after it.',
      ],
      callouts: [
        callout('good-to-know', 'Source gap', 'DDIA chapter 12 covers “unbundling the database” in depth, but the local copy of DDIA stops at chapter 11, so this step cites only chapter 11.', []),
      ],
      whatChanged: ['Event log, analytics input or CDC feed', 'Stores = derived consumers'],
      facts: ['f22', 'f23', 'f24', 'f29'],
      scene: scene(
        'A retained log sits at the center. A cache, search index and view each consume it. A new analytics store replays from the start of the retained history; without full history it would need a snapshot first.',
        [
          node('w', 'server', 'Writers', 1, 4, { state: 'active' }),
          node('log', 'topic', 'Log', 5, 4, { state: 'active', sub: 'retained history' }),
          node('d1', 'database', 'Read view', 9, 1, { state: 'active', tag: 'derived' }),
          node('d2', 'cache', 'Cache', 11, 3, { state: 'active', tag: 'derived' }),
          node('d3', 'service', 'Search', 11, 6, { state: 'active', tag: 'derived' }),
          node('d4', 'storage', 'Analytics', 8, 7, { state: 'new', tag: 'replay retained log' }),
        ],
        [
          edge('w-log', 'w', 'log', { active: true }),
          edge('log-d1', 'log', 'd1', { style: 'async', active: true }),
          edge('log-d2', 'log', 'd2', { style: 'async', active: true }),
          edge('log-d3', 'log', 'd3', { style: 'async', active: true }),
          edge('log-d4', 'log', 'd4', { style: 'async', active: true, label: 'replay' }),
        ],
        [packet('w-log'), packet('log-d1', { style: 'async', delayMs: 900 }), packet('log-d2', { style: 'async', delayMs: 900 }), packet('log-d3', { style: 'async', delayMs: 900 }), packet('log-d4', { style: 'async', delayMs: 900, count: 3, durationMs: 600 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Reprocess by replaying, not by duplicating',
      body: [
        'Code changes, and when a change affects past results, that derived output must be recomputable. Lambda gets there with a batch layer and a speed layer, at the cost of keeping two processing paths consistent.',
        'Kappa keeps a retained log and one stream framework. To reprocess, it replays the retained log into a new table, switches over, and keeps a quick rollback. Underneath both is the same idea: keep the input, and treat the outputs as derived from it.',
      ],
      facts: ['f2', 'f5', 'f9', 'f10', 'f12', 'f13', 'f15', 'f16'],
      scene: scene(
        'Kappa end to end: a retained log and a live stream job writing its results table. A replay job, idle until historical output needs rebuilding, would write to its own new table.',
        [src(), log({ state: 'active', x: 3 }), speed({ x: 6, y: 2, state: 'active', label: 'Stream job' }), node('v2', 'worker', 'Replay job', 6, 6, { state: 'idle', sub: 'when rebuilding' }), out1({ label: 'Results' }), out2({ label: 'New results', state: 'dimmed', tag: 'during replay' }), dash({ y: 2 })],
        [
          edge('s-l', 'src', 'log', { active: true }),
          edge('l-sp', 'log', 'speed', { style: 'async', active: true }),
          edge('l-v2', 'log', 'v2', { style: 'async' }),
          edge('sp-o1', 'speed', 'out1', { active: true }),
          edge('v2-o2', 'v2', 'out2'),
          edge('d-o1', 'dash', 'out1', { label: 'query', active: true }),
        ],
        [packet('s-l'), packet('l-sp', { style: 'async', delayMs: 900 }), packet('sp-o1', { delayMs: 1800 }), packet('d-o1', { delayMs: 300 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Processing code changes, for new fields or bug fixes, and when that affects past results the derived output must be recomputable from the input.',
      'Lambda pairs an accurate batch layer with a low-latency speed layer, but keeps two processing paths that must agree.',
      'Kappa gets freshness and on-demand reprocessing from one stream framework by replaying a retained log.',
    ],
    when: [
      'Lambda when you must combine a batch-only tool or ecosystem with a separate low-latency path.',
      'Kappa when one stream framework can handle your logic and you can retain enough log history to replay.',
      'Neither, if you are not latency sensitive: plain batch is simpler.',
    ],
    whenNot: [
      'Kappa when the output database cannot take the write load of a replay or double storage for a while.',
      'Lambda when the team cannot afford to keep two processing paths producing identical results.',
    ],
    how: [
      'Keep the raw input immutable and retained, for example in Kafka with retention matching how far back you may reprocess.',
      'Lambda: a batch job recomputes from all data, a stream job covers recent data, and a serving layer merges the views.',
      'Kappa: to reprocess, start a second job from the earliest retained offset in each partition, writing to a new table; switch reads when it catches up, keep the old job briefly for rollback, then retire it.',
    ],
    tradeoffs: [
      'Lambda: always-on double processing and two paths to keep consistent, even if a shared abstraction avoids writing the code twice.',
      'Kappa (two-table rollout): one framework, but replays need extra parallelism, temporarily double the output storage for two equal tables, and a database that handles a heavy reload; overall cost depends on the workload.',
      'Keeping both outputs briefly gives instant rollback at the cost of extra storage.',
    ],
    facts: ['f2', 'f5', 'f6', 'f7', 'f9', 'f10', 'f11', 'f13', 'f14', 'f15', 'f16', 'f17', 'f30'],
  },
  quiz: [
    {
      q: 'What is the main criticism of the Lambda architecture?',
      options: [
        'Stream results are always approximate',
        'Two processing paths must be kept producing the same result, and two systems must be run and debugged',
        'It cannot store raw data',
        'It has no serving layer',
      ],
      answer: 1,
      explain: 'Keeping two processing paths consistent is painful, and even a shared abstraction still leaves two systems to operate.',
      facts: ['f9', 'f10', 'f11'],
    },
    {
      q: 'In Kappa, you fix a bug in the stream job. How do you recompute past output?',
      options: [
        'Run a nightly Hadoop job over the raw data',
        'Start a second copy of the job from the start of the retained log, writing to a new table, then switch reads to it',
        'Edit the old output table by hand',
        'Delete the log and start fresh',
      ],
      answer: 1,
      explain: 'Kappa reprocesses with the same stream framework by replaying the retained log into a new output table and cutting over.',
      facts: ['f13'],
    },
    {
      q: 'In Kreps’s two-table Kappa rollout, what does reprocessing temporarily need?',
      options: [
        'A second codebase',
        'Room for two equally sized result tables and a database that can handle a heavy reload',
        'A batch layer',
        'Clients that can merge two views',
      ],
      answer: 1,
      explain: 'Old and new output tables coexist during the replay (about 2x for equal tables), and the reload writes a lot of data.',
      facts: ['f16'],
    },
  ],
  sources: [
    { id: 'f1', claim: "SDI2's ad click design stores both raw click data and aggregated data: raw data allows debugging and recalculating the aggregates after a bug is fixed, while aggregated data is tuned for query performance.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f2', claim: "Reprocessing, meaning processing input data again to re-derive output, is a key and often-ignored challenge in stream processing: code changes, for new output fields or bug fixes, and whenever the code changes you need to recompute your output to see the effect; systems built without a convenient way to reprocess cannot evolve quickly.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § What’s good about this?" },
    { id: 'f3', claim: "Kreps credits the Lambda Architecture for emphasizing that input data is kept unchanged and that transformation is modeled as a series of materialized stages from an original input.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § What’s good about this?" },
    { id: 'f4', claim: "Lambda architecture handles massive data by combining batch and stream processing: batch processing gives comprehensive, accurate views of batch data, stream processing gives views of online data, and the two outputs may be joined before presentation.", cite: "Wikipedia: Lambda architecture (lead)" },
    { id: 'f5', claim: "A lambda architecture has three layers, batch processing, speed (real-time) processing and a serving layer that answers queries, and the processing layers ingest from an immutable master copy of the entire dataset.", cite: "Wikipedia: Lambda architecture § Overview" },
    { id: 'f6', claim: "The batch layer aims for perfect accuracy by processing all available data, so it can fix errors by recomputing from the complete dataset and replacing the existing views.", cite: "Wikipedia: Lambda architecture § Batch layer" },
    { id: 'f7', claim: "The speed layer minimizes latency with real-time views of the most recent data, filling the gap left by the batch layer's lag; its views may be less accurate or complete, and can be replaced when the batch layer's views for the same data become available.", cite: "Wikipedia: Lambda architecture § Speed layer" },
    { id: 'f8', claim: "In Kreps's description of Lambda, an immutable sequence of records feeds a batch system and a stream processor in parallel, the transformation logic is implemented twice, and the two results are stitched together at query time.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § What is a Lambda Architecture and how do I become one?" },
    { id: 'f9', claim: "SDI2 calls a system that contains two processing paths, batch and streaming, at the same time a lambda architecture, and says its disadvantage is that two processing paths mean two codebases to maintain (in SDI2's own design, batch processing is used for historical data backup).", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f10', claim: "Kreps argues that maintaining code that must produce the same result in two complex distributed systems is exactly as painful as it seems and does not think this is fixable; code ends up engineered toward each framework, and the resulting operational complexity seems to be universally agreed on by everyone doing it.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § And the bad…" },
    { id: 'f11', claim: "Frameworks that compile one program down to both batch and streaming, such as Summingbird, help but do not solve the problem: even if you avoid coding the application twice, two systems must still be run and debugged, features are limited to what both support, and the Hadoop tool ecosystem is walled off.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § And the bad…" },
    { id: 'f12', claim: "Kappa architecture combines batch and streaming in one processing path, handling both real-time processing and continuous data reprocessing with a single stream processing engine.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f13', claim: "Kreps's alternative: keep the full log in a system such as Kafka that allows multiple subscribers (for example 30 days of retention to reprocess up to 30 days); to reprocess, start a second instance of the job from the beginning of the retained data writing to a new output table, switch the application to the new table once it catches up, then stop the old job and delete the old table.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § An alternative" },
    { id: 'f14', claim: "In Kreps's alternative you only reprocess when the processing code changes and you actually need to recompute results, using an improved version of the same code on the same framework with the same input, with the reprocessing job's parallelism raised so it finishes quickly; he suggested calling this the Kappa Architecture.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § An alternative" },
    { id: 'f15', claim: "Kreps notes the two output tables could often be combined, but keeping both for a short time lets you revert instantly to the old logic by redirecting the application to the old table, and for important cut-overs an automatic A/B test or bandit algorithm can control the switch.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § An alternative" },
    { id: 'f16', claim: "Lambda runs reprocessing and live processing all the time, while Kreps's proposal runs the second job only when reprocessing is needed but temporarily needs 2x the storage space in the output database and a database that supports high-volume writes for the reload; he expects the extra load to average out, and sees the real advantage as developing, testing, debugging and operating on one framework.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § Comparison" },
    { id: 'f17', claim: "Kreps's advice is to use a batch framework if you are not latency sensitive and a stream framework if you are, but not to do both at the same time unless you absolutely must.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § We have done this experiment" },
    { id: 'f18', claim: "A stream processor reading a Kafka topic keeps an offset per partition, so reprocessing means restarting the job with a different offset, and a second consumer is just another reader at a different position in the log.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § Some background" },
    { id: 'f19', claim: "SDI2's ad click design uses kappa: after a major bug, aggregated data is recalculated from raw data starting at the point where the bug was introduced; a recalculation service reads raw data in a batched job and sends it to a dedicated aggregation service so real-time processing is not affected, and the results go to the second message queue and are then updated in the aggregation database by the database writer, the same path the live aggregation results take.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f20', claim: "The recalculation flow reuses the data aggregation service but takes its input from a different data source, the raw data.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f21', claim: "Some people believe stream processing is always lossy and inexact, but there is nothing inherently approximate about it.", cite: "DDIA pp.472–473" },
    { id: 'f22', claim: "No single system satisfies all data storage, query and processing needs, so applications combine, for example, an OLTP database, a cache, a full-text index and a data warehouse, each with its own copy of the data.", cite: "DDIA p.459" },
    { id: 'f23', claim: "Representing databases as streams lets you keep derived systems such as search indexes, caches and analytics systems up to date by consuming the change log, and build fresh views by consuming the log from the beginning to the present.", cite: "DDIA p.485" },
    { id: 'f24', claim: "If the log of events is treated as the system of record and mutable state as derived from it, data flow is easier to reason about; DDIA quotes Pat Helland that the truth is the log and the database is a cache of a subset of the log.", cite: "DDIA p.467" },
    { id: 'f25', claim: "Kreps notes the idea is not tied to Kafka, since any system with long retention of ordered data works, and that it resembles Event Sourcing, CQRS and materialized view maintenance.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § Some background" },
    { id: 'f26', claim: "Kreps asks why a stream processor cannot handle reprocessing itself by increasing parallelism and replaying history very fast, and argues that the feeling that streaming is wrong for historical data comes from systems that scale poorly or cannot keep data.", cite: "Paper: Kreps, 'Questioning the Lambda Architecture' (O’Reilly Radar, 2014) § An alternative" },
    { id: 'f27', claim: "SDI2's ad click aggregation accepts a few minutes of end-to-end latency because it is mainly used for billing and reporting, whereas real-time bidding usually completes in under a second.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f28', claim: "Because of network delays and message queues, the gap between event time and processing time can be large (an event in SDI2's figure arrives 5 hours late), so aggregating by event time means dealing with delayed events.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f29', claim: "With CDC, the database is the system of record and derived systems such as the search index and data warehouse are another view onto its data; if the entire log history is not available, a new derived system must start from a consistent snapshot.", cite: "DDIA pp.461–462" },
    { id: 'f30', claim: "A log-based broker partitions a topic, and a consumer tracks its position as an offset within each partition.", cite: "DDIA pp.455, 457" },
  ],
}

export default lesson
