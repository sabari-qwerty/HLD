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

// Scenario: DDIA's access-log example, "find the five most popular pages" (f3). Log sizes, task counts
// and the URLs shown are illustrative; only the Google preemption numbers are cited (f24).
const input = (extra: Partial<DNode> = {}) => node('in', 'storage', 'Access logs', 0, 4, { sub: 'HDFS input dir', ...extra })
const mapper = (n: number, extra: Partial<DNode> = {}) => node(`m${n}`, 'worker', `Map ${n + 1}`, 4, 1 + n * 3, extra)
const reducer = (n: number, extra: Partial<DNode> = {}) => node(`r${n}`, 'worker', `Reduce ${n + 1}`, 8, 1 + n * 3, extra)
const output = (extra: Partial<DNode> = {}) => node('out', 'storage', 'Counts per URL', 12, 4, { sub: 'HDFS output dir', ...extra })
const ids = [0, 1, 2]
const mappers = (extra: (n: number) => Partial<DNode> = () => ({})) => ids.map((n) => mapper(n, extra(n)))
const reducers = (extra: (n: number) => Partial<DNode> = () => ({})) => ids.map((n) => reducer(n, extra(n)))
const inEdges = (extra: (n: number) => Partial<DEdge> = () => ({})) => ids.map((n) => edge(`in-m${n}`, 'in', `m${n}`, extra(n)))
const outEdges = (extra: (n: number) => Partial<DEdge> = () => ({})) => ids.map((n) => edge(`r${n}-out`, `r${n}`, 'out', extra(n)))
// Shuffle: every mapper sends one sorted partition to every reducer.
const shuffle = (extra: (m: number, r: number) => Partial<DEdge> = () => ({})) =>
  ids.flatMap((m) => ids.map((r) => edge(`m${m}-r${r}`, `m${m}`, `r${r}`, { style: 'async', ...extra(m, r) })))
const pipeline = (m: (n: number) => Partial<DNode> = () => ({}), r: (n: number) => Partial<DNode> = () => ({})) =>
  [input(), ...mappers(m), ...reducers(r), output()]

const lesson: Lesson = {
  num: 65,
  slug: 'batch-processing',
  title: 'Batch processing (MapReduce, dataflow engines)',
  summary: 'Find the most-requested URLs in a huge pile of logs: outgrow one machine, split the work into map, shuffle and reduce, retry failed tasks safely, then see how dataflow engines avoid the boundaries between chained MapReduce jobs.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['sharding', 'oltp-vs-olap'],
  learn: [
    'What makes a batch job different from a service',
    'Map, shuffle and reduce on a cluster',
    'Why immutable input makes retries safe',
    'Skew and stragglers that slow a whole job',
    'Dataflow engines vs chains of MapReduce jobs',
  ],
  steps: [
    step({
      id: 'top-pages',
      short: 'Top URLs from logs',
      kind: 'problem',
      title: 'Which URLs are requested most?',
      body: [
        'Your web servers append one line to an access log for every request. The product team asks a simple question: which five URLs were requested most often?',
        'Normally nobody is waiting on a page load for this answer. It is a **batch job**: take a big pile of input, crunch it, and write an output. The main measure is usually throughput, how fast you get through the pile, not the response time of one request.',
      ],
      callouts: [
        callout('key-idea', 'Three kinds of system', 'Services answer requests fast. Batch jobs process a fixed input; a job often takes minutes to days, and jobs are often scheduled to run periodically, say once a day. How fresh the output is depends on that schedule as well as the runtime. Stream processors sit between the two.', ['f1', 'f2']),
      ],
      metrics: [metric('logs', 'Log data', '10 TB')],
      facts: ['f1', 'f2', 'f3'],
      scene: scene(
        'Web servers append request lines to access logs; a report of the five most-requested URLs is wanted. Data size is illustrative.',
        [
          node('web', 'server', 'Web servers', 1, 4, { state: 'active' }),
          node('logs', 'storage', 'Access logs', 6, 4, { state: 'active', sub: 'one line per request' }),
          node('report', 'note', 'Top 5 URLs?', 10, 4),
        ],
        [edge('w-l', 'web', 'logs', { style: 'async', label: 'append line', active: true }), edge('l-r', 'logs', 'report', { label: 'batch job' })],
        [packet('w-l', { style: 'async', count: 3 })],
        ['async', 'request'],
      ),
    }),
    step({
      id: 'one-script',
      short: 'One script',
      kind: 'naive',
      title: 'First try: one script and a hash table',
      body: [
        'Write a script: read each line, extract the URL (the seventh field), and add one to `counts[url]` in an in-memory hash table. At the end, sort the table by count and print the top five.',
        'Memory only needs one entry per *distinct* URL, so a site with a modest number of pages fits easily, even on a laptop. Unix tools like `sort | uniq -c` do the same job by sorting, spilling to disk when memory runs out.',
      ],
      whatChanged: ['+ One machine, one script'],
      metrics: [metric('machines', 'Machines', '1')],
      facts: ['f3', 'f4', 'f5'],
      scene: scene(
        'A single script extracts the URL from each log line, counts it in a hash table, then sorts by count and takes five.',
        [input({ sub: 'one big file' }), node('script', 'server', 'Count script', 6, 4, { state: 'active', sub: 'extract URL → counts[url] += 1' }), output({ label: 'Top 5 URLs', sub: 'sorted by count' })],
        [edge('in-s', 'in', 'script', { label: 'read lines', active: true }), edge('s-out', 'script', 'out', { label: 'sort by count, take 5' })],
        [packet('in-s', { count: 3 }), packet('s-out', { delayMs: 2700 })],
      ),
    }),
    step({
      id: 'one-machine',
      short: 'One machine is full',
      kind: 'break',
      title: 'The logs outgrow one machine',
      body: [
        'In our scenario the logs keep growing until the nightly job on one machine misses its deadline. A single machine’s sort can spill to disk and use every core, so the bottleneck becomes how fast it can read the input from disk.',
        'Unix tools and a single script share the same ceiling: they run on one machine. When one machine cannot meet the deadline, which depends on the workload, the hardware and how soon you need the answer, you spread the data and the work across many machines.',
      ],
      metrics: [metric('runtime', 'Job runtime', '20 h', [], true)],
      facts: ['f5', 'f6'],
      scene: scene(
        'Illustrative scenario: the single script can no longer finish a much larger input before its deadline; sizes and runtime are illustrative.',
        [input({ state: 'slow', sub: 'much larger now', badge: 'growing' }), node('script', 'server', 'Count script', 6, 4, { state: 'failed', badge: 'disk-bound' }), output({ state: 'dimmed', sub: 'still waiting' })],
        [edge('in-s', 'in', 'script', { label: 'read lines…', style: 'error', active: true }), edge('s-out', 'script', 'out')],
        [packet('in-s', { style: 'error', count: 3, durationMs: 2400 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'map',
      short: 'Map: extract keys',
      kind: 'technique',
      title: 'Split the input and map each piece',
      body: [
        'Store the logs on a distributed filesystem such as HDFS. It spreads file blocks over many machines’ disks and keeps replicas in case one dies. Each block becomes its own **map task**.',
        'You write a `map` function. The framework calls it once per input record, and it emits zero or more key-value pairs: here, one pair with the URL as the key. When resources permit, the scheduler runs each map task on a machine that already holds a copy of its block, so the data does not cross the network.',
      ],
      callouts: [
        callout('key-idea', 'You write two small functions', 'Map is called once per record and emits zero or more key-value pairs. Reduce is called once per key with an iterator over that key’s values. The framework handles spreading the work over machines.', ['f9', 'f11']),
      ],
      whatChanged: ['+ HDFS holds the logs', '+ 3 map tasks (illustrative)'],
      facts: ['f7', 'f8', 'f9', 'f11', 'f12'],
      scene: scene(
        'In the layout shown, the input directory is split into blocks, and each block feeds its own map task, which emits (URL, 1) pairs.',
        pipeline((n) => ({ state: 'active', sub: n === 0 ? 'emit (url, 1)' : undefined })),
        [...inEdges(() => ({ active: true, label: 'block' })), ...shuffle(), ...outEdges()],
        ids.map((n) => packet(`in-m${n}`, { delayMs: n * 200 })),
        ['request', 'async'],
      ),
    }),
    step({
      id: 'shuffle-reduce',
      short: 'Shuffle and reduce',
      kind: 'technique',
      title: 'Shuffle by key, then reduce',
      body: [
        'Each mapper hashes every key to pick a reducer, and writes its output as sorted files, one per reducer, on local disk. Every reducer then connects to every mapper, fetches the file for its partition, and merges them in order. This is the **shuffle**.',
        'Because the merged input is sorted, every count for `/home` sits side by side. The `reduce` function is called once per URL with an iterator over its values, adds them up, and writes the result to the output directory.',
      ],
      callouts: [
        callout('good-to-know', 'The hidden sort', 'You never write the sort. Mapper output is always sorted before reducers see it, and DDIA calls this arguably the most important part of MapReduce.', ['f10']),
      ],
      whatChanged: ['+ Shuffle: hash(key) picks the reducer', '+ 3 reduce tasks (illustrative; set by you)'],
      metrics: [metric('machines', 'Machines working', '6')],
      facts: ['f9', 'f10', 'f13', 'f14'],
      scene: scene(
        'Every reducer fetches its sorted partition from every mapper, merges them and writes counts per URL to the output directory. The three hash partitions are illustrative.',
        pipeline(() => ({ state: 'active' }), (n) => ({ state: 'active', sub: `hash(url) % 3 = ${n}` })),
        [...inEdges(), ...shuffle(() => ({ active: true })), ...outEdges(() => ({ active: true }))],
        [
          ...ids.flatMap((m) => ids.map((r) => packet(`m${m}-r${r}`, { style: 'async', delayMs: (m + r) * 150 }))),
          ...ids.map((n) => packet(`r${n}-out`, { delayMs: 1500 + n * 200 })),
        ],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'workflow',
      short: 'Chain the jobs',
      kind: 'technique',
      title: 'One job counts; a second job ranks',
      body: [
        'In MapReduce, one job gives you requests per URL, but not the top five. Ranking needs a second sort, so this implementation runs a **second job** that reads the first job’s output directory as its input.',
        'Real MapReduce pipelines chain many jobs: Google’s original search index took five to ten, and workflows of 50 to 100 MapReduce jobs are common when building recommendation systems. A job starts only when the jobs feeding it have finished successfully, so schedulers such as Airflow or Oozie track the dependencies.',
      ],
      whatChanged: ['+ Job 2: rank by count', '+ Workflow scheduler'],
      metrics: [metric('jobs', 'MapReduce jobs per recommendation workflow', '50–100', ['f17'])],
      facts: ['f3', 'f15', 'f16', 'f17', 'f18'],
      scene: scene(
        'Job 1 writes counts to a directory; a scheduler starts Job 2, which reads that directory and writes the five most-requested URLs.',
        [
          input(),
          node('job1', 'worker', 'Job 1', 3, 4, { state: 'active', sub: 'count per URL' }),
          node('mid', 'storage', 'counts/', 6, 4, { sub: 'output = next input' }),
          node('job2', 'worker', 'Job 2', 9, 4, { state: 'active', sub: 'sort by count' }),
          output({ label: 'Top 5 URLs', sub: 'report' }),
          node('sched', 'service', 'Scheduler', 6, 1, { sub: 'e.g. Airflow' }),
        ],
        [
          edge('in-j1', 'in', 'job1', { active: true }),
          edge('j1-mid', 'job1', 'mid', { active: true }),
          edge('mid-j2', 'mid', 'job2', { active: true }),
          edge('j2-out', 'job2', 'out', { active: true }),
          edge('s-j2', 'sched', 'job2', { style: 'async', label: 'start when Job 1 is done' }),
        ],
        [packet('in-j1'), packet('j1-mid', { delayMs: 900 }), packet('s-j2', { style: 'async', delayMs: 1500 }), packet('mid-j2', { delayMs: 1800 }), packet('j2-out', { delayMs: 2700 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'task-retry',
      short: 'Retry a failed task',
      kind: 'technique',
      title: 'A task dies: just run it again',
      body: [
        'Halfway through, the machine running Map 2 is taken away. The framework reruns just that task on another machine, reading the same block again. The rest of the job carries on.',
        'This is safe because the input is never modified and the failed task’s partial output is thrown away by the framework. That covers output the framework manages: it holds only if map and reduce have no side effects outside their designated output, and the code is deterministic, so a rerun computes the same result. At Google, an hour-long task had about a 5% chance of being preempted, so with 100 ten-minute tasks, the chance that at least one is preempted is over 50%.',
      ],
      callouts: [
        callout('key-idea', 'Immutable in, fresh out', 'Inputs are never changed and new output replaces old output. A bug can be fixed by rolling back the code and rerunning the job, which a database updated in place cannot do.', ['f21']),
      ],
      metrics: [metric('preempt', 'Chance at least one of 100 ten-minute Google tasks is preempted', '> 50%', ['f24'], true)],
      facts: ['f22', 'f23', 'f24', 'f25', 'f32', 'f38'],
      scene: scene(
        'Map 2 fails; the framework discards its output and reruns it on another machine from the same input block.',
        [...pipeline((n) => (n === 1 ? { state: 'failed', badge: 'preempted → rerun' } : { state: 'active' }), () => ({ state: 'idle' }))],
        [...inEdges((n) => ({ active: true, label: n === 1 ? 'reread block' : undefined })), ...shuffle((m) => ({ active: m !== 1, broken: m === 1 })), ...outEdges()],
        [packet('in-m1', { delayMs: 300 }), packet('m1-r0', { style: 'error', dropAt: 0.3 }), packet('m0-r0', { style: 'async', delayMs: 600 }), packet('m2-r2', { style: 'async', delayMs: 900 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'dont-write-db',
      short: 'Where output goes',
      kind: 'tradeoff',
      title: 'Don’t write results row by row into production',
      body: [
        'Your recommendations job needs its results in a database the website reads. The tempting move is to have every reducer write straight into the production database, one row at a time.',
        'That is slow, because each row is a network call. Many tasks writing in parallel can overload the database and hurt its normal queries. And a half-finished job leaves partial results visible. Instead, build a fresh set of database files in the output directory and bulk-load them. Voldemort, for example, keeps serving the old files while copying the new ones, then switches atomically.',
      ],
      callouts: [
        callout('anti-pattern', 'Side effects break retries', 'Writing to an external system from inside a task creates side effects the framework cannot discard, so its all-or-nothing guarantee no longer covers them.', ['f19']),
      ],
      facts: ['f19', 'f20'],
      scene: scene(
        'Reducers hammer a live database with single-row writes (red), while the better path writes files and bulk-loads a read-only store.',
        [
          ...reducers((n) => ({ state: 'active', label: `Reduce ${n + 1}` })),
          node('prod', 'database', 'Live DB', 12, 1, { state: 'slow', badge: 'overloaded' }),
          node('files', 'storage', 'New DB files', 12, 7, { state: 'new', sub: 'built by the job' }),
          node('serve', 'database', 'Read-only store', 12, 4, { state: 'active', sub: 'swap old → new' }),
        ],
        [
          ...ids.map((n) => edge(`r${n}-prod`, `r${n}`, 'prod', { style: 'error', active: n !== 2, label: n === 0 ? 'row by row' : undefined })),
          edge('r2-files', 'r2', 'files', { label: 'write files', active: true }),
          edge('files-serve', 'files', 'serve', { style: 'async', label: 'bulk load', active: true }),
        ],
        [packet('r0-prod', { style: 'error', count: 3 }), packet('r1-prod', { style: 'error', count: 3, delayMs: 300 }), packet('r2-files'), packet('files-serve', { style: 'async', delayMs: 900 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'stragglers',
      short: 'Skew and stragglers',
      kind: 'break',
      title: 'One slow reducer holds up everything',
      body: [
        'A job is only done when its **last** task is done. If one key is huge, say a celebrity’s page (an illustrative hot key; DDIA’s example is a celebrity with many millions of followers), the reducer that owns that key gets far more records than the others. The others finish and wait.',
        'Chained jobs make it worse: Job 2 cannot start until every task of Job 1 has finished, and the mappers in Job 2 often just reread what Job 1’s reducers wrote. Google SRE saw the same thing with pipelines chunked by customer: the slowest chunk blocks completion, so the biggest customer sets a lower bound on when the whole run can finish.',
      ],
      callouts: [
        callout('good-to-know', 'Split the hot key', 'Group a skewed key in two stages: send its records to random reducers for partial sums, then combine those partial sums in a second step.', ['f27']),
      ],
      metrics: [metric('waiting', 'Reducers idle, waiting', '2 of 3', [], true)],
      facts: ['f26', 'f27', 'f28', 'f36'],
      scene: scene(
        'Reduce 1 owns a hot key and is still running while the other reducers are idle and the next job waits.',
        pipeline(() => ({ state: 'dimmed' }), (n) => (n === 0 ? { state: 'slow', badge: 'hot key: /celebrity' } : { state: 'dimmed', badge: 'done, waiting' })),
        [...inEdges(), ...shuffle((_m, r) => ({ active: r === 0, style: r === 0 ? 'error' : 'async' })), ...outEdges((n) => ({ active: n === 0 }))],
        ids.map((m) => packet(`m${m}-r0`, { style: 'error', count: 3, delayMs: m * 200 })),
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'dataflow',
      short: 'Dataflow engines',
      kind: 'technique',
      title: 'Dataflow engines: the whole workflow is one job',
      body: [
        'Spark, Flink and Tez treat the entire workflow as **one job** made of operators, avoiding the boundaries between separate MapReduce jobs. Operators can start executing as soon as their input is ready, sorting happens only where it is needed, and the in-between data stays in memory or on local disk instead of being written to replicated HDFS after every step. A rank operator still has to see every count before it can finalize the top five.',
        'The same programs usually run significantly faster. The price is recovery: if a machine dies and its in-memory data is gone, the engine recomputes it from earlier data. Spark tracks each dataset’s ancestry, and Flink checkpoints operator state.',
      ],
      callouts: [
        callout('warning', 'Keep operators deterministic', 'If recomputed data differs from what was already sent on, the usual fix is to kill the downstream operators too and rerun them on the new data. Random numbers, the system clock and hash-table iteration order are common culprits.', ['f32']),
      ],
      whatChanged: ['− Materialized steps between jobs', '+ Operators linked in one job'],
      facts: ['f9', 'f28', 'f29', 'f30', 'f31', 'f32'],
      scene: scene(
        'A dataflow engine chains parse, count and rank operators in one job; data moves between them without writing to HDFS in between, and rank finalizes the top five once all counts have arrived.',
        [
          input(),
          node('parse', 'worker', 'Parse', 3, 4, { state: 'active', sub: 'extract URL' }),
          node('count', 'worker', 'Count', 6, 4, { state: 'active', sub: 'group by URL' }),
          node('rank', 'worker', 'Rank', 9, 4, { state: 'active', sub: 'top 5 after all counts' }),
          output({ label: 'Top 5 URLs', sub: 'report' }),
          node('engine', 'note', 'One job (e.g. Spark)', 6, 1),
        ],
        [
          edge('in-p', 'in', 'parse', { active: true }),
          edge('p-c', 'parse', 'count', { style: 'async', label: 'in memory', active: true }),
          edge('c-r', 'count', 'rank', { style: 'async', label: 'in memory', active: true }),
          edge('r-out', 'rank', 'out', { active: true }),
        ],
        [packet('in-p', { count: 2 }), packet('p-c', { style: 'async', delayMs: 300, count: 2 }), packet('c-r', { style: 'async', delayMs: 600, count: 2 }), packet('r-out', { delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Bounded input in, derived output out',
      body: [
        'A batch job reads a **bounded** input, so it knows when it is done. It never changes that input, and writes fresh output. Map extracts keys, the shuffle sorts and groups them by key across machines, and reduce combines each group. Because input is immutable and callbacks have no outside side effects, the framework can rerun failed tasks and discard their partial output.',
        'Watch for skew and stragglers, load results in bulk rather than writing row by row, and prefer a dataflow engine to a long chain of MapReduce jobs. The cost of batch is delay: a daily job shows today’s changes only after the next run, and that delay is what pushes teams towards stream processing.',
      ],
      facts: ['f7', 'f9', 'f14', 'f19', 'f20', 'f21', 'f22', 'f26', 'f30', 'f33', 'f34', 'f38'],
      scene: scene(
        'The full MapReduce flow: input blocks, map tasks, the shuffle, reduce tasks and the output directory.',
        pipeline(() => ({ state: 'active' }), () => ({ state: 'active' })),
        [...inEdges(() => ({ active: true })), ...shuffle(() => ({ active: true })), ...outEdges(() => ({ active: true }))],
        [packet('in-m0'), packet('m0-r1', { style: 'async', delayMs: 900 }), packet('r1-out', { delayMs: 1800 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'When one machine can no longer finish the job before its deadline (which depends on the workload, the hardware and the deadline), the data and the work must be spread across many machines.',
      'With immutable input, output that replaces old output, and callbacks free of outside side effects, failed tasks can be rerun and buggy jobs fixed by rerunning, without damaging any state.',
    ],
    when: [
      'For large, bounded inputs where nobody normally waits on the answer: reports, search indexes, recommendation models, ETL into a warehouse.',
      'When you can tolerate results that are hours old because the job runs on a schedule.',
      'Use a dataflow engine (Spark, Flink, Tez) instead of long chains of MapReduce jobs.',
    ],
    whenNot: [
      'When the data fits on one machine: a script or `sort | uniq -c` is simpler.',
      'When users need results within seconds of an event; a daily batch shows changes only after its next run.',
      'For request-driven work where response time matters; that is a service.',
    ],
    how: [
      'Store input on a distributed filesystem and run a map task per file block, near its data when resources permit.',
      'Map is called once per record and emits zero or more key-value pairs; the shuffle hashes keys to reducers and sorts them; reduce is called once per key with an iterator over its values.',
      'Chain jobs through output directories with a workflow scheduler, or express the whole workflow as one dataflow job.',
      'Write output as new files and bulk-load them, rather than writing row by row into live databases.',
    ],
    tradeoffs: [
      'High throughput and easy recovery, but latency of minutes to days.',
      'Materializing every step is durable but slow; dataflow engines are usually faster but must recompute lost data, which is easiest with deterministic operators.',
      'One hot key can make a single reducer the straggler for the whole job.',
      'Periodic pipelines tuned once tend to grow fragile as data grows: missed deadlines, exhausted resources, hanging chunks.',
    ],
    facts: ['f1', 'f2', 'f4', 'f5', 'f6', 'f9', 'f12', 'f13', 'f14', 'f15', 'f16', 'f19', 'f20', 'f21', 'f22', 'f26', 'f28', 'f29', 'f30', 'f31', 'f32', 'f34', 'f35', 'f37', 'f38'],
  },
  quiz: [
    {
      q: 'In MapReduce, how do all the counts for the same URL end up at the same reducer?',
      options: [
        'Reducers ask every mapper for that URL at query time',
        'The framework hashes each key to choose its reducer, and reducers merge sorted partitions from every mapper',
        'Each mapper keeps a global hash table shared over the network',
        'The scheduler sends the whole input to every reducer',
      ],
      answer: 1,
      explain: 'Hashing the key picks the reducer. Each mapper writes sorted files per reducer, and each reducer fetches and merges its partition from every mapper: the shuffle.',
      facts: ['f13', 'f14'],
    },
    {
      q: 'A map task with no external side effects fails. Why can MapReduce safely rerun it?',
      options: [
        'Because tasks write directly to the production database',
        'Because the input is immutable and the framework discards the failed task’s output',
        'Because tasks never fail on preemptible machines',
        'Because the reducer deduplicates every record',
      ],
      answer: 1,
      explain: 'The input is never modified and the framework throws away partial output from failed tasks. That guarantee covers framework-managed output only; a task that writes to an external system creates side effects it cannot discard.',
      facts: ['f19', 'f22', 'f38'],
    },
    {
      q: 'What is the main advantage of a dataflow engine like Spark over a chain of MapReduce jobs?',
      options: [
        'It writes every intermediate result to replicated HDFS',
        'It never needs to recover lost data',
        'It runs the workflow as one job, keeps intermediate data in memory or on local disk, and lets operators start as soon as their input is ready',
        'It replaces batch jobs with request-response services',
      ],
      answer: 2,
      explain: 'Dataflow engines treat the whole workflow as one job, sort only where needed, and avoid materializing every step, so they usually run significantly faster.',
      facts: ['f29', 'f30'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A batch processing (offline) system takes a large amount of input data, runs a job over it and produces output; jobs often take a while (from a few minutes to several days), so there normally isn't a user waiting, they are often scheduled to run periodically (for example once a day), and the primary performance measure is usually throughput.", cite: "DDIA p.400" },
    { id: 'f2', claim: "Online services wait for a request and try to answer quickly, so response time is usually their main measure; stream processing sits between online and batch, working on events shortly after they happen instead of on a fixed input.", cite: "DDIA pp.399–400" },
    { id: 'f3', claim: "DDIA's running example analyses a web server access log, where each request appends one line, to find the five most popular pages on the website.", cite: "DDIA p.401" },
    { id: 'f4', claim: "A simple script can keep an in-memory hash table that maps each URL to a counter; its working set depends only on the number of distinct URLs, and if that fits in memory the approach works fine, even on a laptop.", cite: "DDIA p.403" },
    { id: 'f5', claim: "If the working set is larger than memory, sorting has the advantage: chunks are sorted in memory, written to disk as segment files, and merged, and GNU sort spills to disk and parallelizes across CPU cores automatically.", cite: "DDIA pp.403–404" },
    { id: 'f6', claim: "The biggest limitation of Unix tools is that they run only on a single machine, which is where tools like Hadoop come in.", cite: "DDIA p.407" },
    { id: 'f7', claim: "MapReduce is a bit like Unix tools distributed across potentially thousands of machines; a job normally does not modify its input and has no side effects other than producing output, which is written once, sequentially.", cite: "DDIA p.407" },
    { id: 'f8', claim: "Hadoop's MapReduce reads and writes files on HDFS, a shared-nothing distributed filesystem that combines the disks of many machines, tracks block locations in a central NameNode, and replicates blocks across machines to tolerate failures.", cite: "DDIA p.408" },
    { id: 'f9', claim: "A MapReduce job breaks the input into records, calls the map function once per input record to extract zero or more key-value pairs, sorts all pairs by key, and calls the reduce function once per key with an iterator over that key's values.", cite: "DDIA p.409" },
    { id: 'f10', claim: "The sort step is implicit in MapReduce, because mapper output is always sorted before it reaches the reducer; DDIA calls it arguably the most important aspect of MapReduce.", cite: "DDIA p.409" },
    { id: 'f11', claim: "MapReduce parallelizes a computation across many machines without the job author writing code to handle the parallelism; map and reduce work on one record at a time and need not know where data comes from or goes.", cite: "DDIA p.410" },
    { id: 'f12', claim: "Each input file or file block is typically a separate partition handled by its own map task, and the scheduler tries to run each mapper on a machine that stores a replica of its input, provided that machine has enough spare RAM and CPU (putting the computation near the data).", cite: "DDIA pp.410–411" },
    { id: 'f13', claim: "The number of reduce tasks is set by the job author; the framework hashes each key to pick its reducer so all pairs with the same key reach the same reducer.", cite: "DDIA p.411" },
    { id: 'f14', claim: "Each mapper writes its output partitioned by reducer into sorted files on local disk; reducers then fetch their partition from every mapper and merge the files, preserving sort order. Partitioning, sorting and copying is called the shuffle.", cite: "DDIA p.412" },
    { id: 'f15', claim: "A single MapReduce job can count page views per URL but not rank the most popular URLs, which needs a second sort, so jobs are chained into workflows where one job's output directory is the next job's input.", cite: "DDIA p.412" },
    { id: 'f16', claim: "A batch job's output is only valid once it completes successfully, so a job in a workflow starts only after the jobs producing its inputs have finished; schedulers such as Oozie, Azkaban, Luigi, Airflow and Pinball manage these dependencies.", cite: "DDIA p.413" },
    { id: 'f17', claim: "Workflows of 50 to 100 MapReduce jobs are common when building recommendation systems.", cite: "DDIA p.413" },
    { id: 'f18', claim: "Google originally used MapReduce to build its search index as a workflow of five to ten MapReduce jobs.", cite: "DDIA p.421" },
    { id: 'f19', claim: "Writing from a batch job straight into a production database one record at a time is a bad idea: a network request per record is far slower than batch throughput, many tasks running in parallel can overwhelm the database and hurt its queries, and partial output becomes visible to other systems.", cite: "DDIA p.422" },
    { id: 'f20', claim: "A better approach is to build a brand-new database as files in the job's output directory and bulk-load them into read-only servers; Voldemort keeps serving the old files while copying new ones, then switches atomically and can switch back if something goes wrong.", cite: "DDIA p.423" },
    { id: 'f21', claim: "Because inputs are immutable and outputs replace old output, a bug can be fixed by rolling back the code and re-running the job, or by switching back to the old output; a read/write database does not have this property (human fault tolerance).", cite: "DDIA p.423" },
    { id: 'f22', claim: "If a map or reduce task fails, the framework automatically re-runs it on the same input; this automatic retry is only safe because inputs are immutable and the output of failed tasks is discarded.", cite: "DDIA p.424" },
    { id: 'f23', claim: "Batch processes are less sensitive to faults than online systems because failures do not immediately affect users and the job can always be run again; MapReduce retries at the granularity of a single task instead of rerunning the whole job.", cite: "DDIA p.427" },
    { id: 'f24', claim: "At Google a MapReduce task running for an hour has about a 5% risk of being preempted by a higher-priority process; with 100 tasks of 10 minutes each, the risk that at least one is terminated is greater than 50%.", cite: "DDIA p.428" },
    { id: 'f25', claim: "MapReduce tolerates frequent task termination not because hardware is unreliable but because the freedom to terminate low-priority tasks lets a cluster use its resources better.", cite: "DDIA p.428" },
    { id: 'f26', claim: "Collecting all records for one very hot key, such as activity related to a celebrity with many millions of followers, in one reducer causes skew; since a job completes only when every task does, later jobs wait for the slowest reducer.", cite: "DDIA p.417" },
    { id: 'f27', claim: "To group by a skewed key you can aggregate in two stages: first send records to random reducers that each produce a compact partial value, then combine those partial values into one value per key.", cite: "DDIA p.418" },
    { id: 'f28', claim: "Materializing every intermediate result to HDFS has costs: a job waits for all tasks of the previous job, so a few straggler tasks slow the whole workflow, and mappers often just reread what a reducer wrote.", cite: "DDIA p.430" },
    { id: 'f29', claim: "Dataflow engines such as Spark, Tez and Flink handle a whole workflow as one job and pass one operator's output to the next over the network, instead of breaking it into independent sub-jobs.", cite: "DDIA p.430" },
    { id: 'f30', claim: "Dataflow engines sort only where needed, skip unnecessary map tasks, keep intermediate state in memory or on local disk instead of replicated HDFS, start operators as soon as their input is ready, and reuse processes; they usually run significantly faster than MapReduce.", cite: "DDIA pp.431–432" },
    { id: 'f31', claim: "Without materialized intermediate state, Spark, Flink and Tez recover a lost machine's data by recomputing it from earlier data, tracking its ancestry (Spark's RDDs) or checkpointing operator state (Flink).", cite: "DDIA p.432" },
    { id: 'f32', claim: "Recomputation is easiest when operators are deterministic; if recomputed data differs from data already sent downstream, the solution is normally to kill the downstream operators as well and run them again. Hash-table iteration order, random numbers and the system clock are common sources of non-determinism.", cite: "DDIA p.432" },
    { id: 'f33', claim: "Batch input is bounded: it has a known, fixed size, so a job knows when it has read all of its input and eventually completes.", cite: "DDIA p.440" },
    { id: 'f34', claim: "Daily batch processes reflect input changes in the output only a day later, which is too slow for many users; processing more often, or continuously, leads to stream processing.", cite: "DDIA pp.447–448" },
    { id: 'f35', claim: "Google SRE found periodic pipelines fragile: carefully tuned at first, organic growth later brings jobs that exceed their run deadline, resource exhaustion and hanging chunks.", cite: "SRE \"Data Processing Pipelines\" § Challenges with the Periodic Pipeline Pattern" },
    { id: 'f36', claim: "When work is chunked by an indivisible unit such as a customer, some chunks are much larger than others, so the end-to-end runtime is capped to the runtime of the largest chunk, and a hanging chunk blocks completion of the whole stage.", cite: "SRE \"Data Processing Pipelines\" § Trouble Caused By Uneven Work Distribution" },
    { id: 'f37', claim: "Hadoop has often been used to implement ETL: data from transaction-processing systems is dumped into HDFS raw, then MapReduce jobs clean it up, transform it into relational form and import it into an MPP data warehouse.", cite: "DDIA p.426" },
    { id: 'f38', claim: "The distributed batch framework guarantees the final output is the same as if no faults had occurred only because callbacks such as mappers and reducers are assumed stateless with no externally visible side effects besides their designated output.", cite: "DDIA p.440" },
  ],
}

export default lesson
