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

// The sensor fleet, shard count and key ranges below are an illustrative scenario built on DDIA's sensor example (f11, f12).
const app = (extra: Partial<DNode> = {}) => node('app', 'server', 'Sensor API', 1, 4, { state: 'active', ...extra })
const router = (extra: Partial<DNode> = {}) => node('router', 'gateway', 'Router', 5, 4, { sub: 'knows the key map', ...extra })
const shard = (n: number, extra: Partial<DNode> = {}) =>
  node(`s${n}`, 'shard', `Shard ${n}`, 10, 1 + n * 2, extra)
const shards = (extra: (n: number) => Partial<DNode> = () => ({})) => [0, 1, 2, 3].map((n) => shard(n, extra(n)))
const toShard = (n: number, extra: Partial<DEdge> = {}) => edge(`r-s${n}`, 'router', `s${n}`, extra)
const toShards = (extra: (n: number) => Partial<DEdge> = () => ({})) => [0, 1, 2, 3].map((n) => toShard(n, extra(n)))
const appToRouter = (label: string, extra: Partial<DEdge> = {}) => edge('a-r', 'app', 'router', { label, active: true, ...extra })

const lesson: Lesson = {
  num: 42,
  slug: 'sharding',
  title: 'Sharding: range vs hash',
  summary: 'Split one overloaded database into shards, choose a shard key, and weigh key ranges against hashes, then see how a functional split (federation) differs.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['vertical-vs-horizontal-scaling', 'leader-follower-replication'],
  learn: [
    'Why copies alone stop helping and data must be split',
    'Pick a shard key that spreads data evenly',
    'Range sharding: fast scans, but hot spots',
    'Hash sharding: more even key distribution, but less efficient range queries',
    'Federation: split the database by function',
  ],
  steps: [
    step({
      id: 'one-db-full',
      short: 'One database is full',
      kind: 'problem',
      title: 'One database cannot hold it all',
      body: [
        'A fleet of sensors sends a reading every second. Every reading lands in one database server, and both the data and the queries keep growing.',
        'Replicas give you more copies of the same data. They do not make any single copy smaller. Past a certain size, the data itself has to be broken into pieces.',
      ],
      callouts: [
        callout('good-to-know', 'Why not a bigger box?', 'Scaling up one server hits hardware limits, keeps a single point of failure, and powerful servers are much more expensive.', ['f4']),
      ],
      metrics: [metric('servers', 'Database servers', '1')],
      facts: ['f1', 'f4'],
      scene: scene(
        'A sensor API writes every reading into a single overloaded database. The sensor scenario is illustrative.',
        [app(), node('db', 'database', 'Readings DB', 8, 4, { state: 'slow', badge: 'disk and CPU full' })],
        [edge('a-db', 'app', 'db', { label: 'every reading', active: true })],
        [packet('a-db', { count: 3 })],
        ['request'],
      ),
    }),
    step({
      id: 'random-placement',
      short: 'Scatter at random',
      kind: 'naive',
      title: 'First try: drop each row on a random server',
      body: [
        'Buy four servers and choose one uniformly at random for each new reading. Each server holds one **shard**, with roughly a quarter of the rows.',
        'Writes spread out nicely. Every shard gets about the same amount of data.',
      ],
      whatChanged: ['+ 4 shards (an illustrative count)', 'Rows placed at random'],
      metrics: [metric('servers', 'Database servers', '4')],
      facts: ['f2', 'f5', 'f7'],
      scene: scene(
        'The router sends each new reading to a random one of four shards. The shard count is illustrative.',
        [app(), router({ sub: 'picks at random' }), ...shards(() => ({ state: 'active' }))],
        [appToRouter('write reading'), ...toShards(() => ({ active: true }))],
        [packet('a-r'), packet('r-s0', { delayMs: 900 }), packet('r-s2', { delayMs: 1300 }), packet('r-s3', { delayMs: 1700 })],
        ['request'],
      ),
    }),
    step({
      id: 'ask-everyone',
      short: 'Ask every shard',
      kind: 'break',
      title: 'Now nobody knows where a row lives',
      body: [
        'A dashboard asks for one sensor’s latest reading. Which shard has it? Random placement left no clue, so the router has to ask all four shards in parallel and wait for the answers.',
        'Every read now costs work on every shard, even though only one of them has the answer.',
      ],
      metrics: [metric('asked', 'Shards asked per read', '4 of 4', [], true)],
      facts: ['f7'],
      scene: scene(
        'One read fans out to all four shards because the router cannot tell which shard holds the row.',
        [app({ tag: 'read one sensor' }), router({ state: 'slow', sub: 'no idea where it is' }), ...shards(() => ({ state: 'slow' }))],
        [appToRouter('latest for sensor 17?'), ...toShards(() => ({ active: true, bidirectional: true }))],
        [0, 1, 2, 3].map((n) => packet(`r-s${n}`, { delayMs: 900 })),
        ['request'],
      ),
    }),
    step({
      id: 'shard-key-ranges',
      short: 'Shard key: ranges',
      kind: 'technique',
      title: 'Choose a shard key and give each shard a range',
      body: [
        'Pick a **shard key**: the column or columns that decide where a row goes. Here it is the reading’s timestamp. Give each shard one continuous range of keys, like the volumes of a paper encyclopedia.',
        'The router knows the range boundaries, so it can send a lookup for a specific key to the shard that holds it. Rows stay sorted within each shard. Here, March fits entirely in one shard, so “all readings from March” takes one scan.',
      ],
      callouts: [
        callout('key-idea', 'Ranges follow the data', 'Boundaries do not have to be evenly spaced. They adapt to how the keys are actually spread, and an administrator or the database can pick them.', ['f10']),
      ],
      whatChanged: ['+ Shard key: timestamp', 'Each shard owns a time range (illustrative)'],
      metrics: [metric('asked', 'Shards asked per read', '1 of 4', [], true)],
      facts: ['f6', 'f9', 'f10', 'f11'],
      scene: scene(
        'The router sends the read to the Jan–Mar shard because it covers the entire requested month. The month ranges are illustrative.',
        [app(), router({ state: 'active', sub: 'range map' }), ...shards((n) => ({ sub: ['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'][n], state: n === 0 ? 'active' : 'idle' }))],
        [appToRouter('readings for March'), ...toShards((n) => ({ active: n === 0, bidirectional: n === 0 }))],
        [packet('a-r'), packet('r-s0', { delayMs: 900 }), packet('r-s0', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'todays-shard',
      short: 'Today is the hot spot',
      kind: 'break',
      title: 'Every new write lands on today’s shard',
      body: [
        'Sensors write as things happen, so every new reading has a timestamp of *now*. All of those writes fall into the newest range, and one shard takes the whole write load while the rest sit idle.',
        'Uneven load is called **skew**. A shard with far more load than the others is a **hot spot**.',
      ],
      metrics: [metric('busy', 'Shards taking writes', '1 of 4', [], true)],
      facts: ['f8', 'f12'],
      scene: scene(
        'All new writes go to the shard holding the latest time range, which turns red while the others are idle.',
        [app(), router(), ...shards((n) => (n === 3 ? { state: 'failed', badge: 'hot spot', sub: 'today' } : { state: 'dimmed', sub: 'older data' }))],
        [appToRouter('write now()'), ...toShards((n) => ({ active: n === 3, style: n === 3 ? 'error' : 'request' }))],
        [packet('a-r', { count: 3 }), packet('r-s3', { style: 'error', delayMs: 900, count: 3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'prefix-sensor',
      short: 'Prefix the key',
      kind: 'technique',
      title: 'Put the sensor name first',
      body: [
        'Change the key from `timestamp` to `sensor name + timestamp`. Now ranges are cut by sensor first and time second. With many sensors active, writes can spread more evenly. In this example, each of the four shards has active sensors.',
        'The catch: “every sensor for last hour” is now a separate range query per sensor.',
      ],
      whatChanged: ['Key: sensor + timestamp'],
      metrics: [metric('busy', 'Shards taking writes', '4 of 4', [], true)],
      facts: ['f13'],
      scene: scene(
        'With the sensor name as the first part of the key, current writes reach all four shards. Sensor ranges are illustrative.',
        [app(), router({ state: 'active' }), ...shards((n) => ({ state: 'active', sub: ['sensors A–F', 'sensors G–L', 'sensors M–R', 'sensors S–Z'][n] }))],
        [appToRouter('write (sensor, now)'), ...toShards(() => ({ active: true }))],
        [packet('a-r'), ...[0, 1, 2, 3].map((n) => packet(`r-s${n}`, { delayMs: 900 + n * 300 }))],
        ['request'],
      ),
    }),
    step({
      id: 'hash-the-key',
      short: 'Hash the key',
      kind: 'technique',
      title: 'Or hash the key and split the hash range',
      body: [
        'A different fix: run the key through a hash function, and give each shard a range of hash values instead of key values. A good hash spreads distinct keys across the hash space, even when the keys are similar.',
        'Two timestamps one second apart hash to 7,372 and 18,805 in DDIA’s example. These two neighbouring timestamps land on different shards in the illustration.',
      ],
      whatChanged: ['Shard by hash(key)', 'Each shard owns a hash range'],
      metrics: [metric('hash1', 'hash(17:08:10)', '7,372', ['f24']), metric('hash2', 'hash(17:08:11)', '18,805', ['f24'])],
      facts: ['f14', 'f24'],
      scene: scene(
        'The router hashes each key. These two timestamps land in different shards’ ranges. The four equal hash ranges are illustrative.',
        [app(), router({ state: 'active', sub: 'hash(key)' }), ...shards((n) => ({ state: 'active', sub: ['hash 0–16,383', 'hash 16,384–32,767', 'hash 32,768–49,151', 'hash 49,152–65,535'][n] }))],
        [appToRouter('17:08:10, 17:08:11'), ...toShards((n) => ({ active: n < 2 }))],
        [packet('a-r'), packet('r-s0', { delayMs: 900 }), packet('r-s1', { delayMs: 1200 })],
        ['request'],
      ),
    }),
    step({
      id: 'lost-order',
      short: 'Ranges get scattered',
      kind: 'tradeoff',
      title: 'Hashing throws away the sort order',
      body: [
        'Keys that used to sit side by side are now scattered over every shard. “All readings from March” has to go to all of them again. In MongoDB’s hash-based mode, any range query is sent to every partition.',
        'Cassandra’s middle path: hash only the first part of a compound key and sort by the rest. With `(user_id, update_timestamp)`, one user’s updates for a time window come sorted from a single shard.',
      ],
      callouts: [
        callout('key-idea', 'Range vs hash', 'Range keys keep scans cheap but invite hot spots. Hashed keys spread load but make range queries scatter.', ['f11', 'f12', 'f14', 'f15']),
      ],
      metrics: [metric('asked', 'Shards asked per range read', '4 of 4', [], true)],
      facts: ['f15', 'f16'],
      scene: scene(
        'In this example, the March query checks all four shards because the hash no longer preserves timestamp order.',
        [app({ tag: 'March, all sensors' }), router({ state: 'slow' }), ...shards(() => ({ state: 'slow' }))],
        [appToRouter('range: March'), ...toShards(() => ({ active: true, bidirectional: true }))],
        [packet('a-r'), ...[0, 1, 2, 3].map((n) => packet(`r-s${n}`, { delayMs: 900 }))],
        ['request'],
      ),
    }),
    step({
      id: 'federation',
      short: 'Split by function',
      kind: 'case',
      title: 'A different split: one database per function (federation)',
      body: [
        'Sharding splits **rows** of one table across servers that share a schema. Federation splits by **function** instead: users, readings and billing each get their own database, owned by their own service.',
        'Choose boundaries that minimize how often services need each other’s data. If a report still needs data from both databases, it can join the results in application code, and that is unlikely to be as fast.',
      ],
      callouts: [
        callout('warning', 'What you give up', 'With the tables in separate databases, local foreign keys no longer enforce their relationship, and a local transaction cannot update both atomically.', ['f22']),
      ],
      whatChanged: ['+ Users DB, Readings DB, Billing DB (illustrative domains)'],
      facts: ['f5', 'f20', 'f21', 'f22'],
      scene: scene(
        'In this illustrative split, Billing reads its own database and calls Readings to join the results in code.',
        [
          node('users', 'service', 'Users service', 2, 2, { state: 'active' }),
          node('readings', 'service', 'Readings service', 6, 2, { state: 'active' }),
          node('billing', 'service', 'Billing service', 10, 2, { state: 'active', tag: 'joins in code' }),
          node('udb', 'database', 'Users DB', 2, 6),
          node('rdb', 'database', 'Readings DB', 6, 6),
          node('bdb', 'database', 'Billing DB', 10, 6),
        ],
        [
          edge('u-db', 'users', 'udb', { active: true }),
          edge('r-db', 'readings', 'rdb', { active: true }),
          edge('b-db', 'billing', 'bdb', { active: true }),
          edge('b-r', 'billing', 'readings', { label: 'usage for account?', active: true, bidirectional: true }),
        ],
        [packet('b-r'), packet('r-db', { delayMs: 900 }), packet('b-r', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'cost-of-shards',
      short: 'The bill for shards',
      kind: 'tradeoff',
      title: 'What sharding costs you',
      body: [
        'Something has to know which shard holds which key. Usually a gateway routes requests, and the key-to-shard map lives in a coordination service such as etcd or ZooKeeper.',
        'Totals across shards mean pulling from several and adding up. Updating two shards atomically requires a transaction that spans both. Joins across shards are hard, so teams often denormalize so a query can run against one table.',
      ],
      callouts: [
        callout('anti-pattern', 'A bad shard key', 'If one shard gets far more traffic than the rest, that shard caps how far the whole system can scale.', ['f8', 'f18']),
      ],
      whatChanged: ['+ Coordination service holds the shard map'],
      facts: ['f17', 'f18', 'f19'],
      scene: scene(
        'The router reads the shard map from a coordination service, and a total must be gathered from all shards.',
        [
          app({ tag: 'total for March' }),
          router({ state: 'active' }),
          node('coord', 'service', 'Coordination', 5, 1, { sub: 'shard map (e.g. etcd)' }),
          ...shards(() => ({ state: 'active' })),
        ],
        [
          appToRouter('SUM over shards'),
          edge('r-c', 'router', 'coord', { style: 'async', label: 'map', bidirectional: true, active: true }),
          ...toShards(() => ({ active: true, bidirectional: true })),
        ],
        [packet('a-r'), ...[0, 1, 2, 3].map((n) => packet(`r-s${n}`, { style: 'response', reverse: true, delayMs: 900 }))],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Split the data on purpose',
      body: [
        'Shard when one server can no longer hold the data or the load. The shard key determines where rows are stored, lets the router direct single-key lookups, and affects how evenly load spreads.',
        'Use key ranges when you need range scans, and watch for hot spots. Use a hash when even spread matters more. In practice, hashing with a fixed number of partitions and key ranges that split dynamically are the most widely used models. Federation is a separate, coarser split by function.',
      ],
      facts: ['f1', 'f3', 'f6', 'f11', 'f12', 'f14', 'f15', 'f20', 'f23'],
      scene: scene(
        'Range shards and hash shards side by side, each reached through the router by its shard key.',
        [app(), router({ state: 'active', sub: 'by shard key' }), ...shards((n) => ({ state: 'active', sub: n < 2 ? 'range: scans' : 'hash: even spread' }))],
        [appToRouter('key → one shard'), ...toShards((n) => ({ active: n === 1 }))],
        [packet('a-r'), packet('r-s1', { delayMs: 900 })],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Replication copies data but does not shrink it; very large data or very high query rates need the data split into partitions.',
      'Shards on separate nodes spread data over many disks and queries over many processors.',
    ],
    when: [
      'When one database server can no longer hold the dataset or keep up with the queries.',
      'Range sharding when you need range scans on the key, such as readings by time.',
      'Hash sharding when an even spread of keys matters more than range scans.',
    ],
    whenNot: [
      'When your workload needs many cross-shard joins or multi-shard atomic updates; both get much harder.',
      'A functional split is less attractive when services frequently need each other’s data.',
    ],
    how: [
      'Choose a shard key that spreads data evenly and lets requests for a specific key reach the right shard.',
      'Assign each shard a range of keys, or a range of key hashes.',
      'Route through a gateway that knows the key-to-shard map, kept in a coordination service.',
    ],
    tradeoffs: [
      'Range: cheap scans, but sequential keys such as timestamps create a hot spot.',
      'Hash: a more even spread of keys, but range queries can require checking every shard.',
      'Federation: smaller databases per function, but joins may move into application code, and local foreign keys and transactions no longer cover both databases.',
    ],
    facts: ['f1', 'f3', 'f6', 'f9', 'f11', 'f12', 'f14', 'f15', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22'],
  },
  quiz: [
    {
      q: 'Rows are range-sharded by timestamp. Sensors write as readings happen. What goes wrong?',
      options: [
        'Range scans by month become impossible',
        'All current writes land on one shard while others sit idle',
        'Every read must ask all shards',
        'Rows are lost when a range is full',
      ],
      answer: 1,
      explain: 'Every new reading has a timestamp of now, so all writes fall in the latest range and that shard becomes a hot spot.',
      facts: ['f12'],
    },
    {
      q: 'You switch to sharding by hash of the key. What do you lose?',
      options: [
        'An even spread of keys',
        'The ability to find the shard for a single key',
        'Efficient range queries, because adjacent keys are scattered',
        'Replication of each shard',
      ],
      answer: 2,
      explain: 'Hashing loses the original key order. A store that supports range queries on the hashed key may need to check every shard.',
      facts: ['f15'],
    },
    {
      q: 'You move Billing and Readings into separate databases (federation). What new cost appears?',
      options: [
        'Their tables must now share one schema',
        'A join between them moves into application code and is unlikely to be as fast',
        'Each row now lives in two databases',
        'Nothing; foreign keys still work across them',
      ],
      answer: 1,
      explain: 'After the split, the join happens through service calls in code. Local foreign keys and transactions no longer enforce integrity across both databases.',
      facts: ['f21', 'f22'],
    },
  ],
  sources: [
    { id: 'f1', claim: "For very large datasets or very high query throughput, having copies of the data (replication) is not enough, and the data has to be broken up into partitions.", cite: "DDIA p.213" },
    { id: 'f2', claim: "MongoDB, Elasticsearch and SolrCloud call a partition a shard; each record normally belongs to exactly one partition, and each partition is in effect a small database of its own.", cite: "DDIA p.213" },
    { id: 'f3', claim: "The main reason to partition is scalability: partitions placed on different nodes spread a large dataset over many disks and the query load over many processors.", cite: "DDIA p.214" },
    { id: 'f4', claim: "Scaling one database server up has hardware limits, raises the risk of a single point of failure, and costs a lot because powerful servers are much more expensive.", cite: "SDI1 p.28" },
    { id: 'f5', claim: "Sharding splits a large database into smaller parts called shards; every shard has the same schema, but the data on each shard is unique to it.", cite: "SDI1 p.28" },
    { id: 'f6', claim: "The sharding (partition) key is one or more columns that decide where data is stored; it lets queries be routed to the correct database, and a key that spreads data evenly is one of the most important criteria.", cite: "SDI1 pp.29–30" },
    { id: 'f7', claim: "Assigning records to nodes at random spreads the data evenly, but then a read for one item cannot know which node holds it and has to query all nodes in parallel.", cite: "DDIA p.215" },
    { id: 'f8', claim: "Unfair partitioning is called skew; in the extreme case all load lands on one partition so nine of ten nodes sit idle, and a partition with disproportionately high load is called a hot spot.", cite: "DDIA p.215" },
    { id: 'f9', claim: "Key-range partitioning gives each partition a continuous range of keys, like the volumes of a paper encyclopedia; if you know the range boundaries you can work out which partition holds a key.", cite: "DDIA p.216" },
    { id: 'f10', claim: "Key ranges are not necessarily evenly spaced, because data is not evenly distributed; the boundaries need to adapt to the data, and they can be set by an administrator or chosen automatically by the database.", cite: "DDIA p.216" },
    { id: 'f11', claim: "Keeping keys sorted inside each range partition makes range scans easy; with a timestamp key for sensor readings you can fetch, for example, all readings from one month.", cite: "DDIA p.216" },
    { id: 'f12', claim: "If the key is a timestamp, the partitions correspond to ranges of time, so all of today's sensor writes go to the same partition, which can be overloaded with writes while the others sit idle.", cite: "DDIA pp.216–217" },
    { id: 'f13', claim: "Prefixing each timestamp with the sensor name spreads the write load when many sensors are active, but fetching several sensors over a time range then needs a separate range query for each sensor.", cite: "DDIA p.217" },
    { id: 'f14', claim: "A good hash function turns skewed data into uniformly distributed hashes, even when the input strings are very similar, and each partition can then be assigned a range of hashes.", cite: "DDIA p.217" },
    { id: 'f15', claim: "Partitioning by a hash of the key loses efficient range queries: keys that were adjacent are scattered across all partitions, and in MongoDB's hash-based sharding mode any range query is sent to all partitions.", cite: "DDIA p.218" },
    { id: 'f16', claim: "Cassandra hashes the partition-key part of a compound primary key and uses the remaining columns to sort the data, so with a key of (user_id, update_timestamp) one user's updates in a time interval can be read sorted from a single partition.", cite: "DDIA p.218" },
    { id: 'f17', claim: "A request to a partitioned system has to be routed to the node responsible for it, usually by a gateway service that knows the mapping of data to partitions and nodes, which is often kept in a coordination service such as etcd or ZooKeeper.", cite: "UDS p.173" },
    { id: 'f18', claim: "Partitioning adds complexity: rolling up data means pulling it from several partitions and aggregating it, updating data that spans partitions atomically needs transactions, and a partition accessed much more than the others limits scaling.", cite: "UDS pp.173–174" },
    { id: 'f19', claim: "Once a database is sharded across servers, joins across shards are hard; a common workaround is to denormalize so that queries can run against a single table.", cite: "SDI1 p.30" },
    { id: 'f20', claim: "A single monolithic database can be broken into separate databases, even one per domain service (FoSA says the database can then be federated), but the data in each one should not be needed by another domain service.", cite: "FoSA pp.135, 145" },
    { id: 'f21', claim: "After splitting databases, a join between tables that now live in different databases moves out of the database into application code (for example a Finance service calling a Catalog service), and it is unlikely to be as fast.", cite: "BM pp.113–115" },
    { id: 'f22', claim: "With the tables in different databases, foreign keys no longer protect integrity across them, and a local transaction in either database no longer covers changes to both.", cite: "BM p.116" },
    { id: 'f23', claim: "In practice the most widely used partitioning models are hashing with a fixed number of partitions, or dynamic key-range partitioning when range queries are required.", cite: "DDIA p.226" },
    { id: 'f24', claim: "In DDIA's hash example the hash is the first 2 bytes of an MD5 hash (0 to 65,535), and timestamps one second apart, \"2014-04-19 17:08:10\" and \"2014-04-19 17:08:11\", hash to 7,372 and 18,805.", cite: "DDIA p.217" },
  ],
}

export default lesson
