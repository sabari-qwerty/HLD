import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const web1: DNode = { id: 'web1', kind: 'server', label: 'Web server 1', x: 1, y: 2, state: 'active' }
const web2: DNode = { id: 'web2', kind: 'server', label: 'Web server 2', x: 1, y: 6, state: 'active' }
const db1: DNode = { id: 'db1', kind: 'database', label: 'DB 1', x: 8, y: 2, state: 'idle' }
const db2: DNode = { id: 'db2', kind: 'database', label: 'DB 2', x: 8, y: 6, state: 'idle' }

function edge(from: string, to: string, label: string, options: Partial<DEdge> = {}): DEdge {
  return { id: label, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 47,
  slug: 'unique-id-generation',
  title: 'Unique ID generation (UUID, ticket server, Snowflake)',
  summary: 'Generate unique 64-bit IDs on many servers with approximate time order, and compare Snowflake with random UUIDs, a ticket server and multi-master counters.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['time-ordering', 'sharding'],
  learn: [
    'State the requirements for a distributed ID',
    'Compare UUID, ticket server and step-by-k',
    'Read a Snowflake ID bit by bit',
    'Do the math: 69 years, 4096 IDs per ms',
    'Know why time-ordered is not causal',
  ],
  steps: [
    {
      id: 'requirements', short: 'What we need', kind: 'problem', title: 'Many servers, one stream of unique IDs',
      body: [
        'Every new record needs an ID, for example each new short URL in a URL shortener. Many servers create records at the same time.',
        'The requirements in this design: IDs are **unique**, **numeric**, fit in **64 bits**, are **ordered by time** (not always +1), and the system makes **over 10,000 per second**.',
      ],
      facts: ['f2', 'f3', 'f24'],
      callouts: [{ kind: 'key-idea', body: 'Ordered by time means an ID made this evening is larger than one made this morning. It does not mean every ID is exactly one more than the last.', facts: ['f3'] }],
      whatChanged: [],
      metrics: [
        { id: 'bits', label: 'ID size', value: '64 bits', illustrative: false, facts: ['f2'] },
        { id: 'rate', label: 'Target rate', value: '> 10,000 / s', illustrative: false, facts: ['f2'] },
      ],
      scene: {
        nodes: [web1, web2, { id: 'gen', kind: 'service', label: 'ID generator', sub: '?', x: 7, y: 4, state: 'new', badge: 'unique, 64-bit, sortable' }],
        edges: [edge('web1', 'gen', 'next ID?'), edge('web2', 'gen', 'next ID? ')],
        packets: [packet('next ID?', 'request'), packet('next ID? ', 'request', { delayMs: 300 })],
        legend: ['request'],
        caption: 'Illustrative setup: two web servers ask for new IDs at the same time. The generator design is still open.',
      },
    },
    {
      id: 'auto-increment', short: 'auto_increment', kind: 'naive', title: 'First try: let the database count',
      body: [
        'A beginner reaches for the database\'s `auto_increment` primary key: 1, 2, 3… It is unique, numeric and ordered.',
        'That works on one database. But one server is not big enough at this scale, and keeping a single counter in step across many databases without delay is hard.',
      ],
      facts: ['f1', 'f25'],
      callouts: [], whatChanged: ['+ One database counter'], metrics: [],
      scene: {
        nodes: [web1, web2, { ...db1, x: 8, y: 4, label: 'Database', sub: 'auto_increment', state: 'slow' }],
        edges: [edge('web1', 'db1', 'INSERT'), edge('web2', 'db1', 'INSERT ')],
        packets: [packet('INSERT', 'request', { count: 3 }), packet('INSERT ', 'request', { count: 3, delayMs: 300 })],
        legend: ['request'],
        caption: 'Illustrative setup: both web servers send inserts to the same database, which assigns IDs with its counter.',
      },
    },
    {
      id: 'step-by-k', short: 'Step by k', kind: 'naive', title: 'Second try: each database counts by k',
      body: [
        'Use several databases, and let each one step its counter by k, the number of databases. With two: DB 1 gives 1, 3, 5…; DB 2 gives 2, 4, 6…. No clashes.',
        'This is **multi-master replication** in the book. IDs now scale with the number of databases.',
      ],
      facts: ['f5'],
      callouts: [], whatChanged: ['+ DB 2', 'Counters step by k = 2'], metrics: [],
      scene: {
        nodes: [web1, web2, { ...db1, sub: '1, 3, 5, …', state: 'active' }, { ...db2, sub: '2, 4, 6, …', state: 'active' }],
        edges: [edge('web1', 'db1', 'next odd'), edge('web2', 'db2', 'next even')],
        packets: [packet('next odd', 'request'), packet('next even', 'request', { delayMs: 300 })],
        legend: ['request'],
        caption: 'Database 1 hands out odd IDs and database 2 hands out even IDs.',
      },
    },
    {
      id: 'step-breaks', short: 'Order and growth', kind: 'break', title: 'Step-by-k loses time order and resists change',
      body: [
        'DB 2 may be busier. It reaches 900 while DB 1 is still at 301, so a newer ID can be smaller than an older one. Across servers, the IDs do not go up with time.',
        'Because k is the number of databases, the scheme does not scale well when a database is added or removed, and it is hard to stretch across data centers.',
      ],
      facts: ['f5', 'f6', 'f32'],
      callouts: [], whatChanged: ['DB 2 runs ahead of DB 1'],
      metrics: [
        { id: 'db1', label: 'DB 1 latest', value: '301', illustrative: true, facts: [] },
        { id: 'db2', label: 'DB 2 latest', value: '900', illustrative: true, facts: [] },
      ],
      scene: {
        nodes: [web1, web2, { ...db1, sub: '… 299, 301', state: 'slow', badge: 'newest: 301' }, { ...db2, sub: '… 898, 900', state: 'active', badge: 'older: 900' }, { id: 'db3', kind: 'database', label: 'DB 3?', sub: 'k = 3 now?', x: 11, y: 4, state: 'failed' }],
        edges: [edge('db2', 'db3', 'change k', { style: 'error', broken: true })],
        packets: [],
        legend: ['error'],
        caption: 'Illustrative numbers: the busier database runs ahead, so ID size no longer matches creation time, and adding a third database means changing k.',
      },
    },
    {
      id: 'uuid', short: 'UUID', kind: 'technique', title: 'Option: generate random UUIDs independently',
      body: [
        'Each web server generates its own **random UUIDs**, which are 128-bit values. ID generation needs no communication between servers and scales as web servers are added.',
        'Collisions are very unlikely. The book quotes Wikipedia: only after 1 billion UUIDs a second for about 100 years would the chance of one duplicate reach 50%.',
        'Random UUIDs exceed the 64-bit limit and do not sort by creation time. Their hexadecimal representation can contain letters.',
      ],
      facts: ['f2', 'f7', 'f8', 'f9', 'f10'],
      callouts: [{ kind: 'good-to-know', body: 'Sorting random UUIDs lexicographically gives a total order with no information about which record was created first.', facts: ['f30'] }],
      whatChanged: ['+ A generator inside each web server'],
      metrics: [{ id: 'size', label: 'UUID size', value: '128 bits', illustrative: false, facts: ['f7'] }],
      scene: {
        nodes: [
          { ...web1, badge: 'random, 128-bit' },
          { ...web2, badge: 'random, 128-bit' },
          { id: 'req', kind: 'note', label: 'Requirement', sub: '64-bit, numeric, time-sorted', x: 8, y: 4, state: 'failed' },
        ],
        edges: [edge('web1', 'req', 'too long', { style: 'error' }), edge('web2', 'req', 'no time order', { style: 'error' })],
        packets: [],
        legend: ['error'],
        caption: 'Each web server makes UUIDs alone, but they miss the 64-bit and time-ordered requirements.',
      },
    },
    {
      id: 'ticket-server', short: 'Ticket server', kind: 'technique', title: 'Option: one ticket server hands out numbers',
      body: [
        'Flickr built a **ticket server**: a single database whose only job is a central `auto_increment`. Every web server asks it for the next number.',
        'IDs are numeric and it is easy to build. It works for small to medium-scale apps.',
      ],
      facts: ['f11'],
      callouts: [], whatChanged: ['+ Ticket server'], metrics: [],
      scene: {
        nodes: [web1, web2, { id: 'ticket', kind: 'database', label: 'Ticket server', sub: 'auto_increment', x: 8, y: 4, state: 'active' }],
        edges: [edge('web1', 'ticket', 'ticket?'), edge('web2', 'ticket', 'ticket? ')],
        packets: [packet('ticket?', 'request'), packet('ticket?', 'response', { reverse: true, delayMs: 900 }), packet('ticket? ', 'request', { delayMs: 300 }), packet('ticket? ', 'response', { reverse: true, delayMs: 1200 })],
        legend: ['request', 'response'],
        caption: 'Illustrative setup: two web servers fetch IDs from one central ticket server.',
      },
    },
    {
      id: 'ticket-spof', short: 'Single failure point', kind: 'break', title: 'If the ticket server dies, nobody gets an ID',
      body: [
        'One ticket server is a **single point of failure**. When it is down, every system that needs IDs is stuck.',
        'You could run several ticket servers, but then they need to stay in sync with each other, which brings new problems.',
      ],
      facts: ['f12'],
      callouts: [], whatChanged: ['Ticket server down'], metrics: [],
      scene: {
        nodes: [{ ...web1, state: 'failed' }, { ...web2, state: 'failed' }, { id: 'ticket', kind: 'database', label: 'Ticket server', sub: 'down', x: 8, y: 4, state: 'failed' }],
        edges: [edge('web1', 'ticket', 'ticket?', { style: 'error', broken: true }), edge('web2', 'ticket', 'ticket? ', { style: 'error', broken: true })],
        packets: [packet('ticket?', 'error', { dropAt: 0.6 }), packet('ticket? ', 'error', { delayMs: 300, dropAt: 0.6 })],
        legend: ['error'],
        caption: 'In the illustrative two-server setup, both ID requests fail while the ticket server is down.',
      },
    },
    {
      id: 'snowflake-layout', short: 'Snowflake bits', kind: 'technique', title: 'Snowflake: split 64 bits into sections',
      body: [
        'Twitter\'s **Snowflake** builds the ID from parts instead of one counter:',
        '`0` sign (1 bit) · **timestamp** in ms since an epoch (41 bits) · **datacenter ID** (5 bits) · **machine ID** (5 bits) · **sequence** (12 bits).',
        'Datacenter and machine IDs are chosen at startup and normally stay fixed. The generator fills in the timestamp and sequence at run time. IDs with larger encoded timestamps sort later, so the order across machines is approximate.',
      ],
      facts: ['f13', 'f17', 'f18'],
      callouts: [{ kind: 'warning', body: 'Change a datacenter or machine ID only with care: an accidental change can produce duplicate IDs.', facts: ['f17'] }],
      whatChanged: ['+ ID generator in each machine'],
      metrics: [
        { id: 'ts', label: 'Timestamp', value: '41 bits', illustrative: false, facts: ['f13'] },
        { id: 'dc', label: 'Datacenter', value: '5 bits', illustrative: false, facts: ['f13'] },
        { id: 'm', label: 'Machine', value: '5 bits', illustrative: false, facts: ['f13'] },
        { id: 'seq', label: 'Sequence', value: '12 bits', illustrative: false, facts: ['f13'] },
      ],
      scene: {
        nodes: [
          { ...web1, label: 'DC 1 · machine 7', badge: 'gen: dc=1, m=7' },
          { ...web2, label: 'DC 1 · machine 9', badge: 'gen: dc=1, m=9' },
          { id: 'id', kind: 'note', label: '0 | timestamp | dc | machine | seq', sub: '1 + 41 + 5 + 5 + 12 = 64 bits', x: 8, y: 4, state: 'new' },
        ],
        edges: [edge('web1', 'id', 'own ID'), edge('web2', 'id', 'own ID ')],
        packets: [packet('own ID', 'request'), packet('own ID ', 'request', { delayMs: 300 })],
        legend: ['request'],
        caption: 'Each machine builds 64-bit IDs from a timestamp, its datacenter and machine numbers, and a sequence. Datacenter and machine numbers here are illustrative.',
      },
    },
    {
      id: 'snowflake-math', short: 'Do the math', kind: 'technique', title: 'How far do those bits go?',
      body: [
        '**Machines:** 5 + 5 bits give 32 datacenters × 32 machines each. Each generator needs a distinct datacenter–machine pair. With distinct pairs, IDs from different generators cannot collide.',
        '**Sequence:** 12 bits give 4096 values. It goes up by 1 for each ID in the same millisecond and resets to 0 each new millisecond. The sequence field allows at most 4096 distinct IDs per machine per millisecond. The design target is over 10,000 IDs per second.',
        '**Timestamp:** 41 bits hold 2^41 − 1 ms, about 69 years. Twitter\'s default epoch is Nov 4, 2010; a custom epoch near today pushes the overflow further out.',
      ],
      facts: ['f2', 'f14', 'f15', 'f16', 'f17', 'f19', 'f20', 'f27'],
      callouts: [], whatChanged: [],
      metrics: [
        { id: 'machines', label: 'Machines', value: '32 × 32', illustrative: false, facts: ['f14'] },
        { id: 'perms', label: 'Per machine per ms', value: '4096 IDs', illustrative: false, facts: ['f20'] },
        { id: 'life', label: 'Timestamp lasts', value: '≈ 69 years', illustrative: false, facts: ['f19'], emphasis: true },
      ],
      scene: {
        nodes: [
          { id: 'ms', kind: 'note', label: 'Same millisecond', sub: 'seq 0, 1, 2, … 4095', x: 2, y: 2, state: 'active' },
          { id: 'next', kind: 'note', label: 'Next millisecond', sub: 'seq resets to 0', x: 9, y: 2, state: 'idle' },
          { id: 'epoch', kind: 'note', label: 'Timestamp', sub: 'ms since custom epoch', x: 5.5, y: 6, state: 'idle', badge: '2^41 − 1 ms ≈ 69 y' },
        ],
        edges: [edge('ms', 'next', 'tick', { style: 'async' })],
        packets: [packet('tick', 'async', { count: 2 })],
        legend: ['async'],
        caption: 'Within one millisecond the sequence counts up to 4095, then resets to 0 when the millisecond ticks over.',
      },
    },
    {
      id: 'clock-caveat', short: 'Clocks and causality', kind: 'tradeoff', title: 'Sorted by time, but only roughly',
      body: [
        'Snowflake assumes the machines\' clocks agree. They may not, across cores or machines; NTP is the usual fix. Clock skew can give a later event a smaller timestamp.',
        'So Snowflake IDs are only **approximately** increasing across machines. They usually cannot promise that an ID made "because of" another is larger. A single leader\'s counter does give that order, but it brings back the bottleneck.',
        'Also: the generator is mission-critical, so it must be highly available. You can retune the sections, for example fewer sequence bits and more timestamp bits for a low-traffic, long-lived app.',
      ],
      facts: ['f22', 'f23', 'f25', 'f26', 'f28', 'f29', 'f33'],
      callouts: [{ kind: 'anti-pattern', body: 'Picking the highest ID as the winner discards the other concurrent writes. With wall-clock timestamps this is called "last write wins", and it can lose data.', facts: ['f31'] }],
      whatChanged: ['Machine 9 clock runs behind'], metrics: [],
      scene: {
        nodes: [
          { ...web1, label: 'Machine 7', sub: 'clock 10:00:00.120', state: 'active', badge: 'ID made 1st' },
          { ...web2, label: 'Machine 9', sub: 'clock 10:00:00.080', state: 'slow', badge: 'ID made 2nd, smaller' },
          { id: 'ntp', kind: 'service', label: 'NTP', sub: 'clock sync', x: 8, y: 4, state: 'idle' },
        ],
        edges: [edge('ntp', 'web1', 'sync', { style: 'async' }), edge('ntp', 'web2', 'sync ', { style: 'async' })],
        packets: [packet('sync', 'async'), packet('sync ', 'async', { delayMs: 300 })],
        legend: ['async'],
        caption: 'Illustrative clocks: machine 9 generates its ID later, but its clock reads 40 ms lower at that event. Its ID sorts before machine 7\'s earlier ID.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Pick the generator that fits the requirements',
      body: [
        '**Step-by-k databases:** scale with the number of databases, but no time order and hard to resize. **Random UUID:** generated independently, 128 bits, and no creation-time order. **Ticket server:** numeric and easy, but a single point of failure.',
        '**Snowflake:** 64 bits, roughly time-sorted, made locally on each machine with no central counter. That is why the chapter picks it.',
      ],
      facts: ['f4', 'f5', 'f6', 'f9', 'f10', 'f11', 'f12', 'f13', 'f17', 'f21', 'f26', 'f28'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'mm', kind: 'note', label: 'Step by k', sub: 'no time order', x: 1, y: 2, state: 'dimmed' },
          { id: 'uuid', kind: 'note', label: 'Random UUID', sub: '128-bit, no time order', x: 5, y: 2, state: 'dimmed' },
          { id: 'tk', kind: 'note', label: 'Ticket server', sub: 'single point of failure', x: 9, y: 2, state: 'dimmed' },
          { id: 'sf', kind: 'note', label: 'Snowflake', sub: '64-bit, roughly time-sorted, local', x: 5, y: 6, state: 'active' },
        ],
        edges: [], packets: [], legend: [],
        caption: 'Four ID approaches side by side; Snowflake is highlighted as the one that meets all the requirements.',
      },
    },
  ],
  wwh: {
    why: [
      'A single auto_increment database cannot keep up at scale, and keeping counters in step across databases is hard.',
      'This design calls for unique, compact, time-sortable IDs. A URL shortener also uses a unique ID as a row key and converts it to a short code.',
    ],
    when: [
      'Use Snowflake-style IDs when you need 64-bit, roughly time-ordered IDs from many machines at high rates.',
      'UUIDs fit when you only need uniqueness without coordination and 128 bits is fine.',
      'A ticket server fits small to medium-scale applications that want simple numeric IDs.',
    ],
    whenNot: [
      'Do not rely on Snowflake IDs to order causally related events across machines.',
      'Do not use a single ticket server when an outage of the ID service would stop the whole system.',
    ],
    how: [
      'Split 64 bits into sign, 41-bit timestamp, 5-bit datacenter, 5-bit machine and 12-bit sequence.',
      'Assign each generator a distinct datacenter–machine pair at startup. Fill in the timestamp and sequence at run time, and reset the sequence each millisecond.',
      'Keep clocks in sync with NTP and run the generator with high availability.',
    ],
    tradeoffs: [
      'Snowflake gives 32 × 32 machines, 4096 IDs per machine per ms, and about 69 years of timestamps; changing the split trades one for another.',
      'Generators produce IDs locally after their identifiers are assigned. The resulting IDs cannot guarantee causal order across machines.',
    ],
    facts: ['f1', 'f2', 'f7', 'f9', 'f11', 'f12', 'f13', 'f14', 'f15', 'f17', 'f19', 'f20', 'f22', 'f23', 'f24', 'f26', 'f27', 'f28'],
  },
  quiz: [
    {
      q: 'Why do the random UUIDs in this lesson fail this design\'s requirements?',
      options: ['It needs a central server', 'It is 128 bits and does not go up with time', 'It often collides'],
      answer: 1,
      explain: 'Random UUIDs are generated independently and rarely collide. They take 128 bits and do not sort by creation time.',
      facts: ['f7', 'f10'],
    },
    {
      q: 'In a Snowflake ID, what does the 12-bit sequence number do?',
      options: [
        'Counts IDs made on one machine within the same millisecond, resetting each millisecond',
        'Identifies the datacenter',
        'Stores the number of days since the epoch',
      ],
      answer: 0,
      explain: 'The sequence goes up by 1 for each ID in a millisecond on that machine and resets to 0 every millisecond: up to 4096 IDs per ms.',
      facts: ['f15', 'f20'],
    },
    {
      q: 'What is the main weakness of a single ticket server?',
      options: ['IDs are not numeric', 'It is a single point of failure', 'IDs are 128 bits long'],
      answer: 1,
      explain: 'If the one ticket server goes down, every system that depends on it has issues.',
      facts: ['f12'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A first idea is a primary key with auto_increment in a traditional database, but that does not work in a distributed environment, because one database server is not large enough and generating unique IDs across several databases with minimal delay is hard.", cite: "SDI1 p.110" },
    { id: 'f2', claim: "The chapter's requirements are: IDs are unique, numeric only, fit in 64 bits, are ordered by date, and the system can generate over 10,000 unique IDs per second.", cite: "SDI1 p.111" },
    { id: 'f3', claim: "IDs should increase with time but not necessarily by 1; IDs created in the evening are larger than those created that morning.", cite: "SDI1 p.111" },
    { id: 'f4', claim: "The options considered are multi-master replication, UUID, ticket server, and the Twitter snowflake approach.", cite: "SDI1 p.112" },
    { id: 'f5', claim: "Multi-master replication steps each database's auto_increment by k, the number of servers. In Figure 7-2 one server generates 1, 3, 5, … and the other 2, 4, 6, …. This lets ID generation scale with the number of databases.", cite: "SDI1 p.112" },
    { id: 'f6', claim: "Multi-master replication is hard to scale across data centers, its IDs do not go up with time across servers, and it does not scale well when a server is added or removed.", cite: "SDI1 p.112" },
    { id: 'f7', claim: "A UUID is a 128-bit number with a very low chance of collision, and UUIDs can be generated independently on each server without coordination.", cite: "SDI1 p.112" },
    { id: 'f8', claim: "The book quotes Wikipedia: only after generating 1 billion UUIDs per second for about 100 years would the chance of a single duplicate reach 50%.", cite: "SDI1 p.112" },
    { id: 'f9', claim: "In the UUID design each web server has its own ID generator; this is simple, needs no synchronization, and scales with the web servers.", cite: "SDI1 p.113" },
    { id: 'f10', claim: "The random UUIDs in this design are 128 bits, do not sort by creation time, and can contain letters in their hexadecimal representation.", cite: "SDI1 pp.112–113, DDIA p.356" },
    { id: 'f11', claim: "A ticket server, developed at Flickr, uses a centralized auto_increment in a single database server to hand out IDs; it gives numeric IDs and is easy to implement for small to medium-scale applications.", cite: "SDI1 p.113" },
    { id: 'f12', claim: "A single ticket server is a single point of failure; adding more ticket servers avoids that but brings new problems such as data synchronization.", cite: "SDI1 p.114" },
    { id: 'f13', claim: "The snowflake approach divides a 64-bit ID into sections: 1 sign bit (always 0), 41 bits of timestamp in milliseconds since an epoch, 5 bits of datacenter ID, 5 bits of machine ID, and 12 bits of sequence number.", cite: "SDI1 p.114" },
    { id: 'f14', claim: "5 bits allow 32 datacenters and 5 bits allow 32 machines per datacenter.", cite: "SDI1 p.114" },
    { id: 'f15', claim: "The sequence number increments by 1 for each ID made on that machine and resets to 0 every millisecond.", cite: "SDI1 p.114" },
    { id: 'f16', claim: "Twitter's default snowflake epoch is 1288834974657 ms, which is Nov 04, 2010, 01:42:54 UTC.", cite: "SDI1 p.114" },
    { id: 'f17', claim: "Datacenter and machine IDs are chosen at startup and generally fixed; changing them needs careful review because an accidental change can cause ID conflicts. Timestamp and sequence are produced while the generator runs.", cite: "SDI1 p.115" },
    { id: 'f18', claim: "The timestamp is the highest 41-bit field below the sign bit, so IDs with larger encoded timestamps sort later. Across machines, timestamp order only approximates creation order.", cite: "SDI1 pp.114–115, DDIA p.308" },
    { id: 'f19', claim: "41 bits can hold up to 2^41 − 1 = 2199023255551 ms, about 69 years; a custom epoch close to today delays overflow, and after that a new epoch or migration is needed.", cite: "SDI1 p.116" },
    { id: 'f20', claim: "The 12-bit sequence gives 4096 values, so in theory one machine can make up to 4096 new IDs per millisecond; the field is 0 unless more than one ID is made in the same millisecond on that server.", cite: "SDI1 p.116" },
    { id: 'f21', claim: "The chapter settles on snowflake because it supports all the use cases and scales in a distributed environment.", cite: "SDI1 p.117" },
    { id: 'f22', claim: "The design assumes ID servers share the same clock, which may not hold across cores or machines; Network Time Protocol is the most popular solution.", cite: "SDI1 p.117" },
    { id: 'f23', claim: "Section lengths can be tuned, for example fewer sequence bits and more timestamp bits for low-concurrency, long-lived applications; and because the ID generator is mission-critical, it must be highly available.", cite: "SDI1 p.117" },
    { id: 'f24', claim: "A URL shortener asks a unique ID generator for a new ID for each new long URL, converts it to a short URL with base 62, and stores the ID, short URL and long URL in a new row.", cite: "SDI1 p.128" },
    { id: 'f25', claim: "On a single-node database a simple counter is enough for transaction IDs, but a global monotonically increasing ID across partitions and datacenters needs coordination and becomes a bottleneck with many small, rapid transactions.", cite: "DDIA p.308" },
    { id: 'f26', claim: "Distributed generators such as Twitter's Snowflake make approximately monotonically increasing unique IDs in a scalable way, but usually cannot guarantee an ordering consistent with causality.", cite: "DDIA p.308" },
    { id: 'f27', claim: "Non-causal sequence generators include having each node generate its own numbers (for example odd on one node and even on the other, or reserving bits for a node ID), attaching a physical-clock timestamp, or pre-allocating blocks such as 1–1,000 for node A and 1,001–2,000 for node B.", cite: "DDIA p.357" },
    { id: 'f28', claim: "These generators are faster and more scalable than sending every operation through one leader's counter, but their numbers are not consistent with causality.", cite: "DDIA p.357" },
    { id: 'f29', claim: "Physical-clock timestamps are subject to clock skew, so an operation that happened later can get a lower timestamp.", cite: "DDIA p.358" },
    { id: 'f30', claim: "Comparing random UUIDs gives a valid total order, but it tells you nothing about which operation actually happened first.", cite: "DDIA p.356" },
    { id: 'f31', claim: "One way to resolve write conflicts is to give each write a unique ID (such as a timestamp, a long random number or a UUID) and keep the write with the highest ID; with timestamps this is last write wins, which is popular but dangerously prone to data loss.", cite: "DDIA p.188" },
    { id: 'f32', claim: "Nodes may process different numbers of operations per second, so one node's counter can lag behind another's, and you cannot tell from two such numbers which operation came first.", cite: "DDIA p.357" },
    { id: 'f33', claim: "With single-leader replication, the leader can increment a counter for each operation, giving sequence numbers that are consistent with causality.", cite: "DDIA pp.356–357" },
  ],
}

export default lesson
