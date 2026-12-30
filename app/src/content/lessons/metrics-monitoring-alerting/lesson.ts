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

// Layout follows the book's pipeline (SDI2 ch21, Figures 6, 15, 19, 22): sources → collectors → queue → TSDB → query → alerts/dashboards.
const sources = (extra: Partial<DNode> = {}) => node('src', 'server', 'Servers', 1, 4, { sub: 'metrics sources', state: 'active', ...extra })
const collector = (extra: Partial<DNode> = {}) => node('col', 'worker', 'Collectors', 3, 4, extra)
const tsdb = (x: number, extra: Partial<DNode> = {}) => node('tsdb', 'database', 'Time-series DB', x, 4, extra)
const query = (extra: Partial<DNode> = {}) => node('qs', 'service', 'Query service', 10, 4, extra)
const alerts = (extra: Partial<DNode> = {}) => node('alert', 'service', 'Alerting', 10, 1, extra)
const dash = (extra: Partial<DNode> = {}) => node('viz', 'client', 'Dashboards', 10, 7, extra)

const lesson: Lesson = {
  num: 108,
  slug: 'metrics-monitoring-alerting',
  title: 'Metrics monitoring & alerting',
  summary: 'Design an internal metrics pipeline: collect by pull or push, buffer in a queue, store in a time-series database with downsampling, and turn rules into deduplicated alerts.',
  level: 'Advanced',
  minutes: 15,
  prereqs: ['oltp-vs-olap', 'monitoring', 'consistent-hashing'],
  learn: [
    'Model metrics as labelled time series',
    'Why a time-series DB, not MySQL',
    'Pull vs push collection, and why you may need both',
    'Buffer with a queue so a DB outage need not lose data',
    'Downsample, then alert without spamming',
  ],
  steps: [
    step({
      id: 'scope',
      short: 'Scope the system',
      kind: 'problem',
      title: 'Watch 10 million metrics, page the right person',
      body: [
        'The book designs an internal system for a large company. It collects operational metrics such as CPU load, memory, disk, and requests per second. Logs and tracing are out of scope.',
        'Its assumptions: 1,000 server pools × 100 machines × 100 metrics per machine gives about **10 million metrics**, kept for a year. Dashboards need low query latency, and the system must be reliable enough not to miss critical alerts. Lesson 90 covers *what* to measure. This lesson builds the machine that measures it.',
      ],
      callouts: [
        callout('key-idea', 'Five parts', 'Collection, transmission, storage, alerting, and visualization. Every step below fills in one of them.', ['f5']),
      ],
      metrics: [metric('series', 'Metrics (book est.)', '~10 million', ['f2'], true), metric('ret', 'Retention (book scope)', '1 year', ['f2'])],
      facts: ['f1', 'f2', 'f4', 'f5'],
      scene: scene(
        'Fleets of servers emit metrics that must end up on dashboards and in alerts.',
        [sources({ badge: '1,000 pools × 100 hosts' }), alerts({ x: 9 }), dash({ x: 9 })],
        [edge('s-a', 'src', 'alert', { style: 'async', label: 'page on trouble' }), edge('s-v', 'src', 'viz', { style: 'async', label: 'graphs' })],
        [packet('s-a', { style: 'async' }), packet('s-v', { style: 'async', delayMs: 400 })],
        ['async'],
      ),
    }),
    step({
      id: 'time-series',
      short: 'A metric is a series',
      kind: 'problem',
      title: 'What one data point looks like',
      body: [
        'Each metric is a **time series**: a name, a set of labels, and a list of (value, timestamp) pairs. For example, `cpu.load{host:i631, env:prod}` has the value 0.29 at timestamp 1613707265. The name and labels together identify the series.',
        'The traffic is lopsided. Writes are constant and heavy, because millions of series report all the time. Reads come in spikes, when dashboards refresh or alert rules run.',
      ],
      metrics: [metric('w', 'Write load', 'constant, heavy', ['f7'], true), metric('r', 'Read load', 'spiky', ['f7'])],
      facts: ['f6', 'f7'],
      scene: scene(
        'A host writes a stream of labelled points; a dashboard reads a range now and then.',
        [sources({ sub: 'host:i631 env:prod' }), node('pt', 'note', 'cpu.load = 0.29', 6, 2, { sub: 'name + labels + (value, time)' }), tsdb(6, { label: 'Store' }), dash({ x: 10, y: 4 })],
        [edge('s-t', 'src', 'tsdb', { label: 'constant writes', active: true }), edge('v-t', 'viz', 'tsdb', { label: 'read a range' })],
        [packet('s-t', { count: 4 }), packet('v-t', { delayMs: 2000 })],
        ['request'],
      ),
    }),
    step({
      id: 'mysql',
      short: 'Just use MySQL',
      kind: 'naive',
      title: 'First try (illustrative): every server writes into MySQL',
      body: [
        'This is our own strawman, not the book’s design. Make a `metrics` table with name, labels, timestamp, and value. Every server inserts its numbers directly, and dashboards run SQL against it.',
        'It is familiar, and every engineer already knows how to query it. The next step shows why the book rejects it at this scale.',
      ],
      whatChanged: ['+ One relational metrics table', 'Servers insert directly'],
      facts: ['f8'],
      scene: scene(
        'Illustrative strawman: every server inserts rows straight into a single relational database.',
        [sources(), node('mysql', 'database', 'MySQL', 6, 4, { state: 'active', sub: 'metrics table' }), dash({ x: 10, y: 4 })],
        [edge('s-m', 'src', 'mysql', { label: 'INSERT', active: true }), edge('v-m', 'viz', 'mysql', { label: 'SQL' })],
        [packet('s-m', { count: 3 }), packet('v-m', { delayMs: 1500 })],
        ['request'],
      ),
    }),
    step({
      id: 'mysql-breaks',
      short: 'General DB buckles',
      kind: 'break',
      title: 'Constant heavy writes, awkward queries',
      body: [
        'A general-purpose relational database does not perform well under constant heavy writes. At this scale it would need expert tuning and might still struggle.',
        'Queries hurt too. A rolling-window average turns into hard-to-read SQL, and the book notes that in this setup each tag would need its own index. And with nothing in between, incoming data risks being lost whenever the database is unavailable.',
      ],
      facts: ['f8', 'f17'],
      scene: scene(
        'The single database is overloaded; writes start failing and some points are lost.',
        [sources({ badge: 'constant writes' }), node('mysql', 'database', 'MySQL', 6, 4, { state: 'failed', badge: 'write-bound' }), dash({ x: 10, y: 4, state: 'slow' })],
        [edge('s-m', 'src', 'mysql', { style: 'error', active: true }), edge('v-m', 'viz', 'mysql', { label: 'complex SQL', style: 'error' })],
        [packet('s-m', { count: 3, style: 'error', dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'tsdb',
      short: 'Time-series database',
      kind: 'technique',
      title: 'Store metrics in a time-series database',
      body: [
        'Databases built for time series handle the same volume on far fewer servers. Their query languages make windows and moving averages easy to write. InfluxDB and Prometheus are the popular examples. In the book’s InfluxDB example, the tier for over 250,000 writes per second needs 8+ cores, 32+ GB of RAM, and 1,000+ IOPS of disk.',
        'They index labels for fast lookups by tag. The rule is to keep each label **low-cardinality**, meaning it should have a small set of possible values.',
      ],
      callouts: [
        callout('anti-pattern', 'High-cardinality labels', 'A series is identified by its name and labels, so putting something like a request ID in a label creates a new series for every value. That breaks the low-cardinality guideline. Keep labels to things like region, service, or host type.', ['f6', 'f10']),
      ],
      whatChanged: ['− MySQL', '+ Time-series DB with label indexes'],
      metrics: [metric('writes', 'InfluxDB 8+ cores, 32+ GB, 1,000+ IOPS (book example)', '>250k writes/s', ['f9'], true)],
      facts: ['f6', 'f9', 'f10', 'f11'],
      scene: scene(
        'Collectors write into a time-series database; a query service serves dashboards and alerting.',
        [sources(), collector({ state: 'active' }), tsdb(6, { state: 'new', sub: 'labels indexed' }), query({ state: 'active' }), alerts(), dash()],
        [
          edge('s-c', 'src', 'col', { active: true }),
          edge('c-t', 'col', 'tsdb', { active: true }),
          edge('q-t', 'qs', 'tsdb', { bidirectional: true, active: true }),
          edge('a-q', 'alert', 'qs'),
          edge('v-q', 'viz', 'qs'),
        ],
        [packet('s-c'), packet('c-t', { delayMs: 800 }), packet('q-t', { delayMs: 1600 })],
      ),
    }),
    step({
      id: 'pull',
      short: 'Pull collection',
      kind: 'technique',
      title: 'Pull: collectors scrape a /metrics endpoint',
      body: [
        'In the **pull** model, collectors fetch metrics from each service’s HTTP endpoint (for example `/metrics`) on a schedule. A hand-maintained list of hosts falls behind as servers come and go, so collectors get their targets from **service discovery** such as etcd or ZooKeeper.',
        'At the book’s scale, one collector can’t scrape thousands of servers. With a pool, two collectors might scrape the same host and create duplicates. The fix is a **consistent hash ring**: each collector owns a range, and each server maps onto the ring by name. As long as the collectors agree on who is in the ring, each server has one owner.',
      ],
      callouts: [
        callout('good-to-know', 'Losing a point is OK', 'For counters and CPU usage, losing an occasional data point is not the end of the world, so fire-and-forget is acceptable.', ['f12']),
      ],
      whatChanged: ['+ Service discovery', '+ Collector pool on a hash ring'],
      facts: ['f12', 'f13', 'f14'],
      scene: scene(
        'Two collectors each scrape their own servers, assigned by a hash ring; service discovery tells them which servers exist. Server counts are illustrative.',
        [
          node('sd', 'service', 'Service discovery', 6, 0, { sub: 'etcd / ZooKeeper' }),
          node('c1', 'worker', 'Collector 1', 6, 3, { state: 'active', sub: 'ring range A' }),
          node('c2', 'worker', 'Collector 2', 6, 6, { state: 'active', sub: 'ring range B' }),
          node('s1', 'server', 'Server 1', 1, 2, { sub: '/metrics' }),
          node('s2', 'server', 'Server 2', 1, 5, { sub: '/metrics' }),
          node('s3', 'server', 'Server 3', 1, 8, { sub: '/metrics' }),
          tsdb(10, { y: 4 }),
        ],
        [
          edge('c1-sd', 'c1', 'sd', { label: 'targets?', style: 'async' }),
          edge('c1-s1', 'c1', 's1', { label: 'GET /metrics', active: true }),
          edge('c2-s2', 'c2', 's2', { active: true }),
          edge('c2-s3', 'c2', 's3', { active: true }),
          edge('c1-t', 'c1', 'tsdb'),
          edge('c2-t', 'c2', 'tsdb'),
        ],
        [packet('c1-s1'), packet('c1-s1', { style: 'response', reverse: true, delayMs: 900 }), packet('c2-s2', { delayMs: 300 }), packet('c2-s3', { delayMs: 600 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'push-vs-pull',
      short: 'Pull or push?',
      kind: 'tradeoff',
      title: 'Push: agents send metrics to collectors',
      body: [
        'In the **push** model, an agent on each server sends metrics to collectors that sit behind a load balancer and auto-scale. The agent can pre-aggregate simple counters to cut volume. Its local buffer can be lost if the server is an auto-scaling node that gets recycled.',
        'Neither model wins outright. Pull makes debugging and health checks easy: if a scrape fails, the host may be down. Pull also needs every endpoint to be reachable, so push suits firewalled or multi-data-center networks, and short-lived batch jobs that may exit before they are scraped. The book’s comparison table adds that push typically uses UDP and pull TCP, and that pull targets listed in config files are treated as authentic while push needs an allowlist or authentication. In practice both depend on the implementation. The book says a large organization probably needs both, especially with serverless, where you may not be able to install an agent.',
      ],
      metrics: [
        metric('pullwin', 'Pull wins', 'debugging, health', ['f16']),
        metric('pushwin', 'Push wins', 'short jobs, firewalls', ['f16'], true),
      ],
      facts: ['f15', 'f16'],
      scene: scene(
        'Agents on each server push metrics through a load balancer to an auto-scaling collector cluster.',
        [
          node('s1', 'server', 'Server + agent', 1, 2, { state: 'active', sub: 'pre-aggregates' }),
          node('s2', 'server', 'Batch job', 1, 6, { state: 'active', sub: 'short-lived' }),
          node('lb', 'loadbalancer', 'Load balancer', 5, 4),
          node('col', 'worker', 'Collectors', 8, 4, { sub: 'auto-scaling', state: 'active' }),
          tsdb(11, { y: 4 }),
        ],
        [
          edge('s1-lb', 's1', 'lb', { label: 'push', active: true }),
          edge('s2-lb', 's2', 'lb', { label: 'push before exit', active: true }),
          edge('lb-c', 'lb', 'col', { active: true }),
          edge('c-t', 'col', 'tsdb'),
        ],
        [packet('s1-lb'), packet('s2-lb', { delayMs: 400 }), packet('lb-c', { delayMs: 1000, count: 2 })],
      ),
    }),
    step({
      id: 'queue',
      short: 'Buffer with Kafka',
      kind: 'technique',
      title: 'Put a queue between collectors and storage',
      body: [
        'If the time-series database is unavailable, the incoming data could be lost. So collectors write to a queue such as **Kafka**, and consumers or stream processors (Flink, Spark, Storm) write to the database. While the database is down, Kafka keeps the data. Nothing is lost only if the collector’s write to Kafka succeeded, Kafka keeps data long enough for consumers to catch up, and consumers commit their offsets only after the database write succeeds.',
        'Partition the topic by **metric name** so a consumer can aggregate each metric. Set the partition count for throughput, partition further by labels (adding partitions alone does not split one busy metric name), and prioritize important metrics. Some large systems skip the queue, since running Kafka at scale is real work. Facebook’s Gorilla instead keeps writes highly available inside the database itself.',
      ],
      callouts: [
        callout('good-to-know', 'Where to aggregate', 'In the agent: simple counters only. In the pipeline: far fewer writes, but late events are harder and you lose raw precision. At query time: nothing is lost, but queries are slower.', ['f20']),
      ],
      whatChanged: ['+ Kafka-style queue', '+ Stream consumers'],
      facts: ['f17', 'f18', 'f19', 'f20'],
      scene: scene(
        'The database is briefly down; metrics keep landing in the queue and consumers write them once it recovers, as long as Kafka still holds them.',
        [sources(), collector({ state: 'active' }), node('kafka', 'topic', 'Kafka', 5, 4, { state: 'new', sub: 'partition by metric', badge: 'retaining' }), node('cons', 'worker', 'Consumers', 7, 4, { sub: 'Flink / Spark' }), tsdb(10, { state: 'failed', badge: 'down' })],
        [
          edge('s-c', 'src', 'col', { active: true }),
          edge('c-k', 'col', 'kafka', { active: true }),
          edge('k-x', 'kafka', 'cons', { style: 'async' }),
          edge('x-t', 'cons', 'tsdb', { broken: true, style: 'error' }),
        ],
        [packet('s-c'), packet('c-k', { delayMs: 800, count: 3 }), packet('x-t', { style: 'error', delayMs: 1600, dropAt: 0.5 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'storage',
      short: 'Downsample and encode',
      kind: 'technique',
      title: 'A year of data without a year of raw points',
      body: [
        '**Encoding:** timestamps roughly 10 seconds apart (gaps of 10, 10, 9, and 11 seconds) are stored as one base value plus small deltas (`1610087371, 10, 10, 9, 11`), which takes far fewer bits than full timestamps. Good time-series databases usually do this for you.',
        '**Downsampling:** keep raw data for 7 days, roll it up to 1-minute resolution for 30 days, then to 1-hour resolution for a year. In the book’s small example, six 10-second points (10, 16, 20, 30, 20, 30) roll up to two 30-second averages. The book prints them as 19 and 25, but the correct averages are about 15.3 and 26.7. Data that is rarely touched can move to much cheaper **cold storage**.',
      ],
      callouts: [
        callout('key-idea', 'Recent data is hot', 'A Facebook paper the book cites found that, in Facebook’s workload, at least 85% of queries were for data from the past 26 hours. That is a good reason to optimize for recent data. This design’s own retention policy keeps raw data for 7 days and rolls older data up.', ['f22', 'f3']),
      ],
      metrics: [
        metric('raw', 'Raw (book policy)', '7 days', ['f3']),
        metric('min', '1-min rollup (book)', '30 days', ['f3']),
        metric('hr', '1-hour rollup (book)', '1 year', ['f3'], true),
      ],
      facts: ['f3', 'f22', 'f23', 'f24'],
      scene: scene(
        'Raw points flow into hot storage; a rollup job writes 1-minute and 1-hour data; old data moves to cold storage.',
        [
          node('cons', 'worker', 'Consumers', 1, 4, { state: 'active' }),
          node('hot', 'database', 'Raw', 5, 1, { sub: '7 days', state: 'active' }),
          node('min', 'database', '1-minute', 5, 4, { sub: '30 days' }),
          node('hr', 'database', '1-hour', 5, 7, { sub: '1 year' }),
          node('roll', 'worker', 'Rollup job', 9, 4, { state: 'active', sub: 'avg per bucket' }),
          node('cold', 'storage', 'Cold storage', 12, 7, { sub: 'cheap, rarely read' }),
        ],
        [
          edge('c-h', 'cons', 'hot', { active: true }),
          edge('h-r', 'hot', 'roll', { style: 'async', active: true }),
          edge('r-m', 'roll', 'min', { style: 'async' }),
          edge('r-hr', 'roll', 'hr', { style: 'async' }),
          edge('hr-c', 'hr', 'cold', { style: 'async' }),
        ],
        [packet('c-h'), packet('h-r', { style: 'async', delayMs: 900 }), packet('r-m', { style: 'async', delayMs: 1800 }), packet('r-hr', { style: 'async', delayMs: 2400 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'alerting',
      short: 'Alert pipeline',
      kind: 'technique',
      title: 'Turn rules into one alert, delivered at least once',
      body: [
        'Rules live in config files, often YAML, such as “alert if `up == 0` for 5 minutes”. They are loaded into a cache. On a fixed interval, the **alert manager** runs each rule through the query service and creates an alert event when the rule’s condition is met (here, `up == 0` held for 5 minutes).',
        'The alert manager **merges and dedupes**: three `disk_usage > 90%` events on one instance become one logical alert. It also restricts who can change alerts. An alert store such as Cassandra tracks each alert’s state (inactive, pending, firing, resolved), and the alert manager checks that state and retries, so a notification goes out at least once (and may occasionally go out twice). Alerts then go through Kafka to consumers that send email, texts, PagerDuty pages, or webhooks.',
      ],
      whatChanged: ['+ Rule cache', '+ Alert manager + alert store', '+ Alert queue and senders'],
      facts: ['f25', 'f26', 'f27'],
      scene: scene(
        'Three duplicate disk events for one instance are merged into one logical alert that flows through a queue to the on-call channel.',
        [
          node('rules', 'cache', 'Rule cache', 1, 1, { sub: 'YAML rules' }),
          node('qs', 'service', 'Query service', 1, 7),
          node('am', 'service', 'Alert manager', 4, 4, { state: 'active', badge: '3 events → 1 alert' }),
          node('store', 'database', 'Alert store', 4, 7, { sub: 'firing / resolved' }),
          node('aq', 'topic', 'Alert queue', 7, 4),
          node('send', 'worker', 'Alert consumers', 10, 4, { state: 'active' }),
          node('oncall', 'user', 'On-call', 12, 1, { tag: 'one logical alert' }),
        ],
        [
          edge('am-r', 'am', 'rules', { style: 'async' }),
          edge('am-q', 'am', 'qs', { label: 'run rule', active: true, bidirectional: true }),
          edge('am-s', 'am', 'store', { label: 'state' }),
          edge('am-aq', 'am', 'aq', { active: true }),
          edge('aq-s', 'aq', 'send', { style: 'async', active: true }),
          edge('s-o', 'send', 'oncall', { active: true, label: 'PagerDuty / email' }),
        ],
        [packet('am-q'), packet('am-aq', { delayMs: 900 }), packet('aq-s', { style: 'async', delayMs: 1800 }), packet('s-o', { delayMs: 2700 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'build-vs-buy',
      short: 'Build vs buy',
      kind: 'case',
      title: 'Query service, dashboards, alerting: buy before you build',
      body: [
        'A **query service** with a cache decouples storage from its clients, so either side can change. The book notes you may not need one, because off-the-shelf tools already have plugins for popular time-series databases.',
        'The same goes for the top of the stack. Building your own alerting system is a tough call to justify, and the argument for an off-the-shelf visualization tool such as Grafana is very strong. In an interview, be ready to defend whichever you pick.',
      ],
      facts: ['f21', 'f28'],
      scene: scene(
        'The query service and cache sit between the database and off-the-shelf dashboard and alerting tools.',
        [tsdb(2, { state: 'active' }), query({ x: 6, state: 'active' }), node('cache', 'cache', 'Query cache', 6, 7), alerts({ x: 10, sub: 'off-the-shelf?' }), dash({ x: 10, sub: 'e.g. Grafana' })],
        [
          edge('q-t', 'qs', 'tsdb', { active: true, bidirectional: true }),
          edge('q-c', 'qs', 'cache', { bidirectional: true }),
          edge('a-q', 'alert', 'qs', { active: true }),
          edge('v-q', 'viz', 'qs', { active: true }),
        ],
        [packet('v-q'), packet('q-t', { delayMs: 900 }), packet('v-q', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'The whole pipeline',
      body: [
        'Sources → collectors (pull, push, or both) → **Kafka** → consumers → **time-series DB** with encoding, downsampling, and cold storage.',
        'A query service (optionally cached) feeds **dashboards** and the **alert manager**, which dedupes alerts, tracks their state, and sends notifications through a queue at least once.',
      ],
      facts: ['f11', 'f16', 'f17', 'f21', 'f23', 'f24', 'f26', 'f27'],
      scene: scene(
        'Simplified overview of the book’s final design: Kafka’s consumers, the query cache, and the alert queue are folded into the arrows here.',
        [
          sources(), collector({ state: 'active' }),
          node('kafka', 'topic', 'Kafka', 5, 4, { state: 'active' }),
          tsdb(7, { state: 'active' }),
          query({ state: 'active' }), alerts({ state: 'active' }), dash({ state: 'active' }),
        ],
        [
          edge('s-c', 'src', 'col', { active: true }),
          edge('c-k', 'col', 'kafka', { active: true }),
          edge('k-t', 'kafka', 'tsdb', { style: 'async', active: true }),
          edge('q-t', 'qs', 'tsdb', { bidirectional: true }),
          edge('a-q', 'alert', 'qs'),
          edge('v-q', 'viz', 'qs'),
        ],
        [packet('s-c'), packet('c-k', { delayMs: 700 }), packet('k-t', { style: 'async', delayMs: 1400 }), packet('a-q', { delayMs: 2100 }), packet('v-q', { delayMs: 2400 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Metrics are constant heavy writes with spiky reads; a time-series DB handles that on far fewer servers than a general database.',
      'A queue between collection and storage can hold data while the database is down, as long as retention covers the outage and consumers commit only after a successful write.',
      'Downsampling and encoding make a year of retention affordable, and in Facebook’s workload most queries hit recent data.',
    ],
    when: [
      'You need to watch a large fleet of infrastructure metrics with dashboards and reliable alerts.',
      'Pull fits long-lived services you can reach; push fits short-lived jobs and firewalled networks.',
    ],
    whenNot: [
      'Logs and distributed traces are different problems; this design leaves them out.',
      'Don’t use high-cardinality values such as request IDs as labels.',
      'Don’t build your own alerting or visualization without a strong reason; off-the-shelf tools integrate well.',
    ],
    how: [
      'Model each metric as name + labels + (value, timestamp) pairs.',
      'Collect via pull (service discovery + hash ring) or push (agents + load-balanced auto-scaling collectors).',
      'Send through Kafka partitioned by metric name, then write to a time-series DB.',
      'Downsample on a schedule and move old data to cold storage.',
      'Evaluate rules on an interval, merge and dedupe alerts, keep their state, and deliver via a queue.',
    ],
    tradeoffs: [
      'Aggregating in the pipeline cuts writes but loses raw precision and complicates late data.',
      'Kafka adds reliability but is real operational work; some systems keep writes available in the DB instead.',
      'A query service adds flexibility and caching, but may be unnecessary with a good TSDB.',
    ],
    facts: ['f1', 'f3', 'f4', 'f6', 'f7', 'f8', 'f9', 'f10', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22', 'f23', 'f24', 'f25', 'f26', 'f27', 'f28'],
  },
  quiz: [
    {
      q: 'Why does the book put Kafka between the metrics collectors and the time-series database?',
      options: [
        'Kafka stores metrics more compactly than any database',
        'It decouples collection from processing and retains data while the database is unavailable',
        'Dashboards query Kafka directly',
        'It replaces the need for a time-series database',
      ],
      answer: 1,
      explain: 'If the database goes down, metrics keep landing in Kafka and consumers write them later, provided Kafka retains them long enough and consumers only move past data they have written. Collection and processing can also scale separately.',
      facts: ['f17'],
    },
    {
      q: 'Several collectors pull metrics from the same fleet. How does the book stop two of them scraping the same server?',
      options: [
        'Each server picks a collector at random',
        'Each collector owns a range of a consistent hash ring, and servers map onto it by name',
        'Only one collector is ever allowed',
        'Servers push to every collector',
      ],
      answer: 1,
      explain: 'Mapping each server onto a hash ring where collectors own ranges gives each source one owner, as long as the collectors agree on ring membership.',
      facts: ['f14'],
    },
    {
      q: 'Three "disk_usage > 90%" events fire for the same instance within a short time. What should the alert manager do?',
      options: [
        'Page three times so nobody misses it',
        'Merge and dedupe them into one logical alert, tracking its state and retrying so it is sent at least once',
        'Drop all three',
        'Write them to MySQL',
      ],
      answer: 1,
      explain: 'The alert manager filters, merges and dedupes events into one logical alert. The alert store keeps each alert’s state, and the alert manager retries based on that state, so the notification is sent at least once.',
      facts: ['f26'],
    },
  ],
  sources: [
    { id: 'f1', claim: "The book designs an in-house system for a large company that collects operational system metrics, low-level ones such as CPU load, memory and disk usage and high-level ones such as requests per second or running server count; business metrics, logs and distributed tracing are out of scope.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f2', claim: "The book's scale assumptions are 100 million DAU, 1,000 server pools, 100 machines per pool and 100 metrics per machine, giving about 10 million metrics, with 1-year retention.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f3', claim: "The retention policy is raw data for 7 days, 1-minute resolution for 30 days, and 1-hour resolution for 1 year; alert channels are email, phone, PagerDuty and webhooks (HTTP endpoints).", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f4', claim: "Non-functional requirements are scalability for growing metric and alert volume, low query latency for dashboards and alerts, high reliability to avoid missing critical alerts, and flexibility to integrate new technologies.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f5', claim: "Such a system generally has five components: data collection, data transmission, data storage, alerting, and visualization.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f6', claim: "Metrics data is usually recorded as a time series: a metric name, an optional set of labels (key:value pairs), and an array of (value, timestamp) pairs; the series is uniquely identified by its name and labels, for example cpu.load with host:i631, env:prod has the value 0.29 at timestamp 1613707265.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f7', claim: "The write load is constant and heavy, because many metrics are collected at high frequency, while the read load from visualization and alerting is spiky and could be bursty.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f8', claim: "The book does not recommend a general-purpose database such as MySQL: it would need expert-level tuning at this scale, rolling-window queries need complicated SQL, each tag needs an index, and it does not perform well under constant heavy writes; general-purpose NoSQL such as Cassandra or Bigtable could work but would need deep knowledge to design a scalable schema.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f9', claim: "Storage systems optimized for time-series data let you use far fewer servers for the same volume and offer query interfaces much easier than SQL; InfluxDB and Prometheus are cited as the two most popular; the book's text says an InfluxDB with 8 cores and 32 GB RAM can handle over 250,000 writes per second, and its InfluxDB benchmarking figure lists 8+ cores, 32+ GB RAM and 1,000+ IOPS for the tier above 250,000 writes per second.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f10', claim: "A strong time-series database aggregates and analyzes data by labels efficiently, for example InfluxDB builds indexes on labels; the key guideline is to keep each label low-cardinality (a small set of possible values).", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f11', claim: "The high-level design is: metrics sources, a metrics collector that writes into a time-series database, a query service (a thin wrapper that could be replaced by the database's own query interface), an alerting system that sends notifications, and a visualization system.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f12', claim: "For metrics such as counters or CPU usage, occasional data loss is not the end of the world, so it is acceptable for clients to fire and forget.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f13', claim: "In the pull model, collectors periodically pull from each service over HTTP (for example a /metrics endpoint exposed by a client library); a static file of endpoints is hard to maintain when servers are added and removed frequently, so collectors get targets and settings from service discovery such as etcd or ZooKeeper and can be notified when endpoints change.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f14', claim: "At this scale a single collector cannot handle thousands of servers, so a pool is needed; to stop multiple collectors pulling the same source and producing duplicates, each collector can own a range of a consistent hash ring onto which every monitored server is mapped by name, so each server is handled by one collector only.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f15', claim: "In the push model a collection agent on each server pushes metrics periodically and may aggregate simple counters locally to reduce volume; if pushes are rejected it can buffer a little locally, but on frequently rotated auto-scaling servers that buffer can be lost, so collectors sit behind a load balancer in an auto-scaling cluster.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f16', claim: "Pull vs push has no clear winner: in the book's comparison table, pull wins on easy debugging and health checks, push wins for short-lived batch jobs and complicated network or firewall setups because pull requires every metric endpoint to be reachable; the table says push typically uses UDP and pull TCP, and that pull targets defined in config files in advance are guaranteed authentic while push needs whitelisting or authentication. A large organization probably needs to support both, especially with serverless.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f17', claim: "Because there is a risk of data loss if the time-series database is unavailable, the collector sends data to a queue such as Kafka, and consumers or stream processors (Storm, Flink, Spark) write it to the database; the book says this decouples collection from processing and can prevent data loss when the database is unavailable by retaining the data in Kafka.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f18', claim: "Kafka can be scaled by configuring partitions for the throughput needed, partitioning by metric name so consumers can aggregate per metric, further partitioning by tags, and prioritizing important metrics.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f19', claim: "Running production-scale Kafka is no small undertaking; some large monitoring ingestion systems skip the queue, and Facebook's Gorilla in-memory time-series database, designed to stay highly available for writes during partial network failure, could be argued to be as reliable as an intermediate queue.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f20', claim: "Aggregation can happen in the collection agent (simple logic such as a per-minute counter), in the ingestion pipeline (for example Flink, greatly reducing writes but making late events harder and losing raw precision), or at query time (no data loss, but slower queries over the whole dataset).", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f21', claim: "A query service of dedicated servers decouples the time-series database from visualization and alerting so either can be changed, and cache servers can store query results; the book notes there may be no pressing need for either, because off-the-shelf tools have plugins for popular time-series databases.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f22', claim: "According to a Facebook paper cited by the book, at least 85% of queries to the operational data store were for data collected in the past 26 hours.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f23', claim: "Encoding and compression, usually built into a good time-series database, shrink data a lot: in the book's example timestamps roughly 10 seconds apart (deltas of 10, 10, 9 and 11 seconds) are stored as one base value plus small deltas (1610087371, 10, 10, 9, 11) instead of full 32-bit values.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f24', claim: "Downsampling converts high-resolution data to low resolution to cut disk usage; in the book's example 10-second data (10, 16, 20, 30, 20, 30) rolls up to 30-second averages printed as 19 and 25, although those inputs actually average to about 15.3 and 26.7; rarely used inactive data can move to much cheaper cold storage.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f25', claim: "In the alert flow, rules are config files (commonly YAML, for example alert when up == 0 for 5m) loaded into a cache; the alert manager queries the query service at a predefined interval and creates an alert event when a value violates a threshold.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f26', claim: "The alert manager filters, merges and dedupes alerts (for example three disk_usage > 90% events on one instance become one alert), restricts alert operations to authorized people, and retries; a key-value alert store such as Cassandra keeps each alert's state (inactive, pending, firing, resolved) to ensure a notification is sent at least once.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f27', claim: "Eligible alerts are inserted into Kafka, and alert consumers pull them and send notifications to channels such as email, text message, PagerDuty or HTTP endpoints.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
    { id: 'f28', claim: "Many off-the-shelf alerting systems integrate tightly with popular time-series databases and notification channels, so building your own is a tough call to justify; a high-quality visualization system is hard to build, and the argument for off-the-shelf (such as Grafana) is very strong.", cite: "SDI2 p.21 (ch21 Metrics Monitoring and Alerting System)" },
  ],
}

export default lesson
