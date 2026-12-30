import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const user: DNode = { id: 'user', kind: 'client', label: 'Car buyer', x: 1, y: 4, state: 'active' }
const api: DNode = { id: 'api', kind: 'server', label: 'Search API', x: 4, y: 4, state: 'active' }
const p0: DNode = { id: 'p0', kind: 'shard', label: 'Partition 0', sub: 'IDs 0–499', x: 8, y: 1, state: 'idle' }
const p1: DNode = { id: 'p1', kind: 'shard', label: 'Partition 1', sub: 'IDs 500–999', x: 8, y: 7, state: 'idle' }
const i0: DNode = { id: 'i0', kind: 'database', label: 'Index part 0', sub: 'colors a–r', x: 11, y: 1, state: 'new' }
const i1: DNode = { id: 'i1', kind: 'database', label: 'Index part 1', sub: 'colors s–z', x: 11, y: 7, state: 'new' }

function edge(from: string, to: string, label: string, options: Partial<DEdge> = {}): DEdge {
  return { id: label, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 45,
  slug: 'secondary-indexes-across-shards',
  title: 'Secondary indexes across shards',
  summary: 'Search a sharded used-car site by color, and choose between local indexes with scatter/gather reads and a global index split by term.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['indexes', 'sharding'],
  learn: [
    'Explain why secondary indexes do not fit shards',
    'Describe a local (document) index',
    'See why scatter/gather reads get slow',
    'Describe a global index split by term',
    'Weigh write cost and index lag',
  ],
  steps: [
    {
      id: 'search-by-color', short: 'Find the red cars', kind: 'problem', title: 'Cars are split by ID, but buyers search by color',
      body: [
        'A used-car site gives every listing a document ID. It splits the listings by that ID: IDs 0 to 499 go to partition 0, and IDs 500 to 999 go to partition 1.',
        'Finding car 768 is easy, because the ID tells you the partition. But a buyer types "red cars". That needs a **secondary index** on color, and color says nothing about which partition a car is in.',
      ],
      facts: ['f1', 'f2', 'f3', 'f19'],
      callouts: [{ kind: 'key-idea', body: 'The primary key decides where a row lives. A secondary index is a second way in, and it does not line up with the partitions.', facts: ['f1', 'f2'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [user, { ...api, badge: 'color = red?' }, { ...p0, badge: '191, 214, 306' }, { ...p1, badge: '515, 768, 893' }],
        edges: [edge('user', 'api', 'Find red cars')],
        packets: [packet('Find red cars', 'request')],
        legend: ['request'],
        caption: 'Listings are split by ID across two partitions. The buyer asks for red cars, which is not an ID.',
      },
    },
    {
      id: 'one-big-index', short: 'One index server', kind: 'naive', title: 'First try: keep the whole color index on one machine',
      body: [
        'A simple idea is to put one index for all colors on a single extra server. Writes that change the color index update it, and every color search asks it.',
        'On a plain key-value store you might be tempted to write this index yourself in application code. Race conditions and writes that only half succeed can then leave the index out of step with the cars.',
      ],
      facts: ['f2', 'f4', 'f10'],
      callouts: [], whatChanged: ['+ One index server for all colors'], metrics: [],
      scene: {
        nodes: [user, api, p0, p1, { id: 'idx', kind: 'database', label: 'Color index', sub: 'all partitions', x: 11, y: 4, state: 'active' }],
        edges: [edge('user', 'api', 'Search'), edge('api', 'idx', 'color:red'), edge('p0', 'idx', 'Index update', { style: 'async' }), edge('p1', 'idx', 'Index update ', { style: 'async' })],
        packets: [packet('Search', 'request'), packet('color:red', 'request', { delayMs: 900 }), packet('Index update', 'async'), packet('Index update ', 'async', { delayMs: 450 })],
        legend: ['request', 'async'],
        caption: 'Both partitions send color-index updates to one index server, and every color search goes to it too.',
      },
    },
    {
      id: 'bottleneck', short: 'Index is the limit', kind: 'break', title: 'The single index becomes the bottleneck',
      body: [
        'All color searches and color-index updates now funnel through one machine. It would likely become the bottleneck and undo the reason you split the data in the first place.',
        'So the index has to be partitioned too. There are two main ways to do it.',
      ],
      facts: ['f1', 'f2', 'f10'],
      callouts: [], whatChanged: ['The index server is overloaded'],
      metrics: [{ id: 'load', label: 'Traffic via index server', value: '100%', illustrative: true, facts: [] }],
      scene: {
        nodes: [user, api, p0, p1, { id: 'idx', kind: 'database', label: 'Color index', sub: 'all partitions', x: 11, y: 4, state: 'failed', badge: 'Overloaded' }],
        edges: [edge('user', 'api', 'Search'), edge('api', 'idx', 'color:red', { style: 'error' }), edge('p0', 'idx', 'Index update', { style: 'async' }), edge('p1', 'idx', 'Index update ', { style: 'async' })],
        packets: [packet('Search', 'request', { count: 3 }), packet('color:red', 'error', { delayMs: 900, count: 3, dropAt: 0.7 }), packet('Index update', 'async', { count: 2 }), packet('Index update ', 'async', { count: 2, delayMs: 450 })],
        legend: ['request', 'async', 'error'],
        caption: 'Illustrative failure: color searches and color-index updates pile onto one server, and search requests start to fail.',
      },
    },
    {
      id: 'local-index', short: 'Local index', kind: 'technique', title: 'Option 1: each partition indexes only its own cars',
      body: [
        'Give each partition its own secondary index that covers only the cars stored there. Partition 0 knows its red cars are 191 and 306. Partition 1 knows its red car is 768.',
        'A write is simple: adding or changing a car only touches the one partition that holds its ID. This is a **document-partitioned** or **local** index.',
      ],
      facts: ['f2', 'f5', 'f19'],
      callouts: [], whatChanged: ['+ A color index inside each partition'], metrics: [],
      scene: {
        nodes: [user, api, { ...p0, badge: 'red → 191, 306', state: 'active' }, { ...p1, badge: 'red → 768' }],
        edges: [edge('api', 'p0', 'Write car 214')],
        packets: [packet('Write car 214', 'request')],
        legend: ['request'],
        caption: 'Each partition holds its own color index. A write goes to only one partition.',
      },
    },
    {
      id: 'scatter-gather', short: 'Scatter/gather', kind: 'break', title: 'But a color search must ask every partition',
      body: [
        'Red cars can live in any partition. To answer "red cars", the API sends the query to all partitions and merges what comes back. This is called **scatter/gather**.',
        'Even in parallel, the search finishes only when the slowest partition replies. One slow partition slows the whole search, and with more partitions it gets more likely that one is slow. This is tail latency amplification.',
      ],
      facts: ['f2', 'f6', 'f7', 'f19', 'f21'],
      callouts: [{ kind: 'warning', body: 'More partitions means more requests per search, and more chances that one of them is slow.', facts: ['f6', 'f21'] }],
      whatChanged: ['Every color search fans out to all partitions'],
      metrics: [
        { id: 'p0', label: 'Partition 0 reply', value: '8 ms', illustrative: true, facts: [] },
        { id: 'p1', label: 'Partition 1 reply', value: '120 ms', illustrative: true, facts: [] },
        { id: 'total', label: 'Search waits', value: '120 ms', illustrative: true, emphasis: true, facts: [] },
      ],
      scene: {
        nodes: [user, api, { ...p0, badge: '191, 306', state: 'active' }, { ...p1, badge: '768', state: 'slow' }],
        edges: [edge('user', 'api', 'red cars'), edge('api', 'p0', 'scatter 0'), edge('api', 'p1', 'scatter 1')],
        packets: [
          packet('red cars', 'request'),
          packet('scatter 0', 'request', { delayMs: 900 }), packet('scatter 1', 'request', { delayMs: 900 }),
          packet('scatter 0', 'response', { reverse: true, delayMs: 1800 }), packet('scatter 1', 'response', { reverse: true, delayMs: 1800, durationMs: 2400 }),
        ],
        legend: ['request', 'response'],
        caption: 'The API asks both partitions for red cars. Partition 1 is slow, so the whole search waits for it. Times are illustrative.',
      },
    },
    {
      id: 'global-index', short: 'Global index', kind: 'technique', title: 'Option 2: one global index, split by term',
      body: [
        'Build one **global** index that covers cars from every partition, then split that index by the value searched for. Colors starting a to r go to index part 0; s to z go to index part 1.',
        'So the entry `color:red` lists 191, 306 and 768 all in one place. The term decides where the entry lives, so this is called **term-partitioned**.',
      ],
      facts: ['f2', 'f10', 'f11', 'f20'],
      callouts: [{ kind: 'good-to-know', body: 'You can split by the term itself, which keeps ranges such as price together, or by a hash of the term, which spreads load more evenly.', facts: ['f12'] }],
      whatChanged: ['+ Index part 0 (a–r)', '+ Index part 1 (s–z)'], metrics: [],
      scene: {
        nodes: [user, api, p0, p1, { ...i0, badge: 'red → 191, 306, 768' }, { ...i1, badge: 'silver → 515, 893' }],
        edges: [],
        packets: [],
        legend: [],
        caption: 'The color index is split by letter range into two index parts. All red cars are listed in index part 0.',
      },
    },
    {
      id: 'one-hop-read', short: 'Read one part', kind: 'technique', title: 'A search now asks one index part',
      body: [
        'For "red cars" the API knows `red` is in the a–r range. It asks index part 0 only, and gets all three IDs back. No scatter/gather.',
      ],
      facts: ['f2', 'f11', 'f13', 'f18', 'f20'],
      callouts: [], whatChanged: ['A color search touches one index part'],
      metrics: [{ id: 'asked', label: 'Index parts asked', value: '1 of 2', illustrative: true, facts: [] }],
      scene: {
        nodes: [user, api, p0, p1, { ...i0, state: 'active', badge: 'red → 191, 306, 768' }, { ...i1, state: 'dimmed' }],
        edges: [edge('user', 'api', 'red cars'), edge('api', 'i0', 'color:red')],
        packets: [packet('red cars', 'request'), packet('color:red', 'request', { delayMs: 900 }), packet('color:red', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The red-car search goes to index part 0 alone, which lists every red car.',
      },
    },
    {
      id: 'write-fanout', short: 'Writes fan out', kind: 'tradeoff', title: 'The cost moves to writes',
      body: [
        'Look at car 515, a silver Ford stored in partition 1. In the global index, `color:silver` sits in index part 1, but `make:Ford` sits in index part 0. Saving or changing this one car means writing to two index parts, which may be on different nodes.',
        'Keeping all of them exactly in step would need a distributed transaction across those parts. Not every database supports that.',
      ],
      facts: ['f2', 'f11', 'f14', 'f15', 'f19', 'f20'],
      callouts: [], whatChanged: ['One car write updates several index parts'], metrics: [],
      scene: {
        nodes: [api, p0, { ...p1, state: 'active', badge: 'car 515: silver Ford' }, { ...i0, sub: 'a–r colors', badge: 'make:Ford' }, { ...i1, badge: 'color:silver' }],
        edges: [edge('api', 'p1', 'Write car 515'), edge('p1', 'i0', 'make:Ford += 515', { style: 'async' }), edge('p1', 'i1', 'color:silver += 515', { style: 'async' })],
        packets: [packet('Write car 515', 'request'), packet('make:Ford += 515', 'async', { delayMs: 900 }), packet('color:silver += 515', 'async', { delayMs: 900 })],
        legend: ['request', 'async'],
        caption: 'Writing car 515 to partition 1 also sends updates to both index parts: make:Ford in part 0 and color:silver in part 1.',
      },
    },
    {
      id: 'index-lag', short: 'Index can lag', kind: 'tradeoff', title: 'Global indexes are often updated in the background',
      body: [
        'In practice, many systems update a global index asynchronously. A buyer who searches right after a new listing is saved may not see it yet.',
        'DynamoDB, for example, says its global secondary indexes usually catch up within a fraction of a second, but can lag longer when the infrastructure has faults.',
      ],
      facts: ['f2', 'f11', 'f16', 'f20'],
      callouts: [{ kind: 'warning', body: 'Plan for "I just added it, why is it missing?" reads. The data is saved; the index has not caught up.', facts: ['f16'] }],
      whatChanged: ['Index update still in flight'], metrics: [],
      scene: {
        nodes: [user, api, p0, { ...p1, badge: 'car 515 saved' }, i0, { ...i1, state: 'slow', badge: 'silver → 893 only' }],
        edges: [edge('p1', 'i1', 'pending update', { style: 'async' }), edge('user', 'api', 'silver cars'), edge('api', 'i1', 'color:silver')],
        packets: [packet('pending update', 'async', { durationMs: 2400 }), packet('silver cars', 'request'), packet('color:silver', 'request', { delayMs: 900 }), packet('color:silver', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response', 'async'],
        caption: 'Illustrative timing: the search reaches index part 1 before the update for car 515 arrives, so the new car is missing from the result.',
      },
    },
    {
      id: 'choosing', short: 'Who uses which', kind: 'case', title: 'Real systems pick different sides',
      body: [
        'Local indexes are common: MongoDB, Riak, Cassandra, Elasticsearch, SolrCloud and VoltDB all use document-partitioned secondary indexes.',
        'Riak search and Oracle\'s data warehouse use global term-partitioned indexes. Oracle lets you choose local or global indexing. DynamoDB is the example of asynchronous global secondary index updates.',
        'Vendors often advise picking a partition key so common searches hit one partition. That gets hard when one query filters on several indexes, such as color **and** make.',
      ],
      facts: ['f8', 'f9', 'f16', 'f17'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'local', kind: 'note', label: 'Local index', sub: 'MongoDB, Cassandra, Elasticsearch…', x: 3, y: 3, state: 'idle' },
          { id: 'global', kind: 'note', label: 'Global index', sub: 'DynamoDB GSI, Riak search, Oracle DW', x: 9, y: 3, state: 'idle' },
        ],
        edges: [], packets: [], legend: [],
        caption: 'Two notes list databases that use local indexes and databases that use global indexes.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Pay on reads or pay on writes',
      body: [
        '**Local (document) index:** a write touches one partition; a search must scatter/gather across all of them.',
        '**Global (term) index:** a single-term lookup asks one index part; a write may update several, often in the background.',
      ],
      facts: ['f2', 'f11', 'f16', 'f18'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [user, api, { ...p0, badge: 'local index' }, { ...p1, badge: 'local index' }, { ...i0, badge: 'global part' }, { ...i1, badge: 'global part' }],
        edges: [edge('api', 'p0', 'query partition 0'), edge('api', 'p1', 'query partition 1'), edge('api', 'i0', 'one lookup')],
        packets: [packet('query partition 0', 'request'), packet('query partition 1', 'request'), packet('query partition 0', 'response', { reverse: true, delayMs: 900 }), packet('query partition 1', 'response', { reverse: true, delayMs: 900 }), packet('one lookup', 'request', { delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The API can fan out to local indexes in every partition, or look up one part of a global index.',
      },
    },
  ],
  wwh: {
    why: [
      'Data is split by primary key, but users search by other fields. A secondary index does not map neatly to those partitions.',
      'One unsplit index on a single node would become the bottleneck, so the index must be partitioned too.',
    ],
    when: [
      'Use local indexes when writes are frequent and you can tolerate searches that fan out to every partition.',
      'Use a global index when fast single-partition searches matter more than write cost, and slightly stale results are acceptable.',
    ],
    whenNot: [
      'Avoid scatter/gather on a hot path with many partitions: the slowest partition sets the response time.',
      'Avoid a global index when you need a search to see every write immediately and the database has no distributed transactions.',
    ],
    how: [
      'Local: each partition indexes only its own documents; a search queries every partition and merges the results.',
      'Global: split the index by the term or its hash. For a single-term lookup, ask the one part that holds that term.',
    ],
    tradeoffs: [
      'Local indexes make writes cheap and reads expensive.',
      'Global indexes make reads cheap and writes slower, and are often updated asynchronously.',
    ],
    facts: ['f1', 'f2', 'f3', 'f5', 'f6', 'f7', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16', 'f18', 'f21'],
  },
  quiz: [
    {
      q: 'The site uses local (document-partitioned) indexes. A buyer searches for red cars. Which partitions get the query?',
      options: ['Only partition 0', 'Every partition', 'Only the partition holding the newest red car'],
      answer: 1,
      explain: 'Red cars can be in any partition, so the query is sent to all of them and the results are merged (scatter/gather).',
      facts: ['f6'],
    },
    {
      q: 'Why is a write slower with a global (term-partitioned) index?',
      options: [
        'The car data must be copied to every partition',
        'One document can update several index partitions on different nodes',
        'The global index is stored on a single machine',
      ],
      answer: 1,
      explain: 'Each term in the document can live on a different index partition, so one write touches several of them.',
      facts: ['f14'],
    },
    {
      q: 'A buyer saves a listing and searches for it at once, but the global index does not show it yet. What is the likely cause?',
      options: ['The write was lost', 'Global index updates are often asynchronous', 'Scatter/gather skipped a partition'],
      answer: 1,
      explain: 'Global secondary indexes are often updated in the background, so a read right after a write may not reflect it yet.',
      facts: ['f16'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'Secondary indexes do not map neatly to partitions; the two main approaches are document-based and term-based partitioning of the index.', cite: 'DDIA p.220' },
    { id: 'f2', claim: 'In the used-car example, each listing has a document ID and the database is partitioned by that ID, for example IDs 0 to 499 in partition 0 and 500 to 999 in partition 1.', cite: 'DDIA p.220' },
    { id: 'f3', claim: 'To let users filter cars by color and make, the site needs a secondary index on those fields; once the index is declared, the database keeps it updated, for example adding a new red car to the entry color:red.', cite: 'DDIA p.220' },
    { id: 'f4', claim: 'Building your own value-to-ID index in application code on a key-value store is risky, because race conditions and writes that only partly succeed can easily leave the index out of sync with the data.', cite: 'DDIA p.220' },
    { id: 'f5', claim: 'In a document-partitioned index each partition keeps its own secondary index covering only its own documents, so a write only touches the partition that holds the document ID; this is also called a local index.', cite: 'DDIA p.221' },
    { id: 'f6', claim: 'Cars of one color can live in any partition (red cars appear in both partitions in the example), so a search for red cars must be sent to all partitions and the results combined; this is called scatter/gather.', cite: 'DDIA p.221' },
    { id: 'f7', claim: 'Scatter/gather can make secondary-index reads quite expensive, and even when the partitions are queried in parallel it is prone to tail latency amplification.', cite: 'DDIA p.221' },
    { id: 'f8', claim: 'MongoDB, Riak, Cassandra, Elasticsearch, SolrCloud and VoltDB all use document-partitioned secondary indexes.', cite: 'DDIA p.221' },
    { id: 'f9', claim: 'Most database vendors recommend choosing the partitioning so that secondary-index queries are served by a single partition, but that is not always possible, especially when one query uses several secondary indexes such as color and make.', cite: 'DDIA p.221' },
    { id: 'f10', claim: 'A global index covers data from all partitions, but keeping it on one node would likely make that node a bottleneck and defeat the purpose of partitioning, so the global index must itself be partitioned, possibly differently from the primary key.', cite: 'DDIA p.222' },
    { id: 'f11', claim: 'In term-based partitioning the term being searched for, such as color:red, decides which index partition holds the entry; in the example colors starting with a to r are in index partition 0 and s to z in partition 1, and the make index is split between f and h.', cite: 'DDIA p.222' },
    { id: 'f12', claim: 'The index can be partitioned by the term itself, which helps range scans such as on asking price, or by a hash of the term, which spreads load more evenly.', cite: 'DDIA p.222' },
    { id: 'f13', claim: 'With a global (term-partitioned) index a client only needs to ask the partition that contains the term, instead of doing scatter/gather over all partitions.', cite: 'DDIA p.222' },
    { id: 'f14', claim: 'With a global index, writes are slower and more complicated, because writing one document may update several index partitions, possibly on different nodes.', cite: 'DDIA p.222' },
    { id: 'f15', claim: 'Keeping a term-partitioned index always up to date would require a distributed transaction across all partitions a write affects, which not every database supports.', cite: 'DDIA p.222' },
    { id: 'f16', claim: 'In practice, updates to global secondary indexes are often asynchronous, so a read soon after a write may not see it yet; DynamoDB states its global secondary indexes normally update within a fraction of a second but can lag longer when the infrastructure has faults.', cite: 'DDIA p.222' },
    { id: 'f17', claim: "Riak's search feature and Oracle's data warehouse, which lets you choose local or global indexing, also use global term-partitioned indexes.", cite: 'DDIA p.222' },
    { id: 'f18', claim: 'In summary, a document-partitioned index updates one partition per write but needs scatter/gather when the search does not identify a data partition. With a term-partitioned index, a write may update several index partitions, and a single-term lookup can be served from one index partition.', cite: 'DDIA pp.221–222, 231' },
    { id: 'f19', claim: 'In Figure 6-4, partition 0 holds cars 191 (red Honda), 214 (black Dodge) and 306 (red Ford), and partition 1 holds cars 515 (silver Ford), 768 (red Volvo) and 893 (silver Audi).', cite: 'DDIA p.220' },
    { id: 'f20', claim: 'In Figure 6-5, index partition 0 holds color:red with cars 191, 306 and 768 and make:Ford with cars 306 and 515, while index partition 1 holds color:silver with cars 515 and 893.', cite: 'DDIA p.221' },
    { id: 'f21', claim: 'When one user request makes several backend calls in parallel, it still waits for the slowest call, and the more calls it needs, the more likely one of them is slow.', cite: 'DDIA p.36' },
  ],
}

export default lesson
