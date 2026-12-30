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

// The URL-shortener servers, datacenter names and machine numbers are illustrative.
// Layout: ID source on the left, shortener servers in the middle, URL table on the right.
// The shortener (not the ID generator) converts the ID and saves the row (SDI1 p.128).
const app = (n: number, extra: Partial<DNode> = {}) =>
  node(`app${n}`, 'server', `Shortener ${n}`, 6, n === 1 ? 2 : 6, { state: 'active', ...extra })
const gen = (n: number, extra: Partial<DNode> = {}) =>
  node(`gen${n}`, 'service', `ID generator ${n}`, 1, n === 1 ? 2 : 6, { state: 'active', ...extra })
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'URL table', 11, 4, extra)
// Snowflake sections drawn as a row of notes, left to right.
const bits = (highlight: string[] = [], subs: Record<string, string> = {}) => [
  node('sign', 'note', 'sign', 0, 4, { sub: subs.sign ?? '1 bit', state: highlight.includes('sign') ? 'active' : 'idle' }),
  node('ts', 'note', 'timestamp', 2.5, 4, { sub: subs.ts ?? '41 bits', state: highlight.includes('ts') ? 'active' : 'idle' }),
  node('dc', 'note', 'datacenter', 5.5, 4, { sub: subs.dc ?? '5 bits', state: highlight.includes('dc') ? 'active' : 'idle' }),
  node('mc', 'note', 'machine', 8, 4, { sub: subs.mc ?? '5 bits', state: highlight.includes('mc') ? 'active' : 'idle' }),
  node('seq', 'note', 'sequence', 10.5, 4, { sub: subs.seq ?? '12 bits', state: highlight.includes('seq') ? 'active' : 'idle' }),
]

const lesson: Lesson = {
  num: 95,
  slug: 'unique-id-generator',
  title: 'Unique ID generator',
  summary: 'Run the book’s Snowflake-style ID generator as a real service: hand out machine IDs, decode an ID, survive bursts within a millisecond, and plan for clocks and overflow.',
  level: 'Beginner',
  minutes: 12,
  prereqs: ['unique-id-generation', 'time-ordering'],
  learn: [
    'Turn requirements into a pass/fail test',
    'Lay out a 64-bit ID in five sections',
    'Assign datacenter and machine IDs safely',
    'Decode an ID back into a time',
    'Plan for bursts, clock jumps and overflow',
  ],
  steps: [
    step({
      id: 'need-ids',
      short: 'New URLs need IDs',
      kind: 'problem',
      title: 'Every new short URL needs a fresh ID',
      body: [
        'A URL shortener (lesson 93) first checks whether a long URL is already stored. Only for a **new** long URL does it ask an **ID generator** for a number; the shortener then turns that ID into base 62 and saves the row. In the book’s example the ID 2009215674938 becomes `zn9edcu`.',
        'Many shortener servers do this at once. The requirements in this design: IDs are **unique**, **numeric**, fit in **64 bits**, are **ordered by date**, and the system can generate **over 10,000 per second**.',
      ],
      callouts: [
        callout('key-idea', 'Ordered, not +1', 'The requirement: an ID created this evening must be larger than one created this morning. It does not have to be exactly one more than the last ID.', ['f3']),
      ],
      metrics: [
        metric('bits', 'ID size', '64 bits', ['f2']),
        metric('rate', 'Target rate', '> 10,000 / s', ['f2'], true),
      ],
      facts: ['f2', 'f3', 'f4'],
      scene: scene(
        'Two shortener servers ask an ID generator for IDs for new long URLs; each shortener converts its ID to base 62 and saves the row in the URL table. The two servers are illustrative.',
        [app(1), app(2), node('gen', 'service', 'ID generator', 1, 4, { state: 'new', sub: 'design?', badge: 'unique, 64-bit, sortable' }), db()],
        [
          edge('a1-g', 'app1', 'gen', { active: true, label: 'new URL: ID?' }),
          edge('a2-g', 'app2', 'gen', { active: true }),
          edge('a1-db', 'app1', 'db', { active: true, style: 'async', label: 'ID → zn9edcu, save row' }),
        ],
        [packet('a1-g'), packet('a2-g', { delayMs: 300 }), packet('a1-db', { style: 'async', delayMs: 1000 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'one-counter',
      short: 'One shared counter',
      kind: 'naive',
      title: 'Sketch it first: one database counts for everyone',
      body: [
        'A first idea: one database with an `auto_increment` column. Every shortener asks it for the next number (illustrative values: 1, 2, 3…).',
        'The numbers are unique, numeric and go up over time. Flickr ran this idea as a **ticket server**, and it is easy to build for small to medium-scale applications.',
      ],
      whatChanged: ['+ One counter database for all servers'],
      metrics: [metric('next', 'Next ID', '1, 2, 3 …')],
      facts: ['f1', 'f7'],
      scene: scene(
        'Both shortener servers take numbers from one central counter database, then save their own rows in the URL table.',
        [app(1), app(2), node('tk', 'database', 'Counter DB', 1, 4, { state: 'active', sub: 'auto_increment' }), db()],
        [
          edge('a1-t', 'app1', 'tk', { active: true, bidirectional: true }),
          edge('a2-t', 'app2', 'tk', { active: true, bidirectional: true }),
          edge('a1-db', 'app1', 'db', { style: 'async' }),
        ],
        [packet('a1-t'), packet('a2-t', { delayMs: 400 }), packet('a1-t', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'counter-down',
      short: 'The counter goes down',
      kind: 'break',
      title: 'When the one counter stops, nobody gets an ID',
      body: [
        'A single counter is a **single point of failure**. If it goes down, every system that depends on it faces issues. Here, that means no new short URLs.',
        'It can also become a bottleneck: the book notes that a single database server is not large enough in a distributed environment, and generating unique IDs across several databases with minimal delay is challenging. Adding more ticket servers brings data-synchronization problems.',
      ],
      callouts: [
        callout('warning', 'Mission-critical', 'Every new short URL waits on an ID, so the ID generator must be highly available.', ['f4', 'f22']),
      ],
      metrics: [metric('ok', 'Servers getting IDs', '0 of 2', [], true)],
      facts: ['f1', 'f4', 'f8', 'f22'],
      scene: scene(
        'The counter database has failed, and both shortener servers’ requests for an ID fail.',
        [app(1, { state: 'slow' }), app(2, { state: 'slow' }), node('tk', 'database', 'Counter DB', 1, 4, { state: 'failed', badge: 'down' }), db({ state: 'dimmed' })],
        [
          edge('a1-t', 'app1', 'tk', { active: true, broken: true, style: 'error' }),
          edge('a2-t', 'app2', 'tk', { active: true, broken: true, style: 'error' }),
        ],
        [packet('a1-t', { style: 'error', dropAt: 0.7 }), packet('a2-t', { style: 'error', delayMs: 400, dropAt: 0.7 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'score-options',
      short: 'Score the options',
      kind: 'technique',
      title: 'Score each option against the requirements',
      body: [
        'Lesson 47 walked through the candidates. Here, use the five requirements as a checklist, plus one **operational** criterion the book raises separately: availability. Step-by-k counters do not go up with time across servers and are awkward when servers change. The chapter’s UUID candidate needs no coordination, but it is a 128-bit value, its IDs do not go up with time, and its text form (the book’s example is hexadecimal) can contain letters.',
        'The book says none of them meets its specific requirements. So it borrows Twitter’s **snowflake** idea: instead of producing an ID in one go, split the 64 bits into sections that each machine can fill in on its own.',
      ],
      whatChanged: ['Step-by-k: fails time order', 'UUID (as in the chapter): fails 64-bit, numeric, time order', 'Ticket server: single point of failure (operational criterion: availability)'],
      facts: ['f5', 'f6', 'f8', 'f9', 'f22'],
      scene: scene(
        'Three candidate designs, each marked with the requirement or operational risk that rules it out. Snowflake is the one left standing.',
        [
          node('k', 'note', 'Step-by-k', 1, 2, { state: 'failed', sub: 'not time-ordered' }),
          node('uuid', 'note', 'UUID', 5, 2, { state: 'failed', sub: '128 bits, not time-ordered' }),
          node('tk', 'note', 'Ticket server', 9, 2, { state: 'failed', sub: 'availability: single point of failure' }),
          node('sf', 'service', 'Snowflake', 5, 6, { state: 'new', badge: 'meets the five requirements' }),
        ],
        [
          edge('k-sf', 'k', 'sf', { style: 'async' }),
          edge('u-sf', 'uuid', 'sf', { style: 'async' }),
          edge('t-sf', 'tk', 'sf', { style: 'async' }),
        ],
        [],
        ['async'],
      ),
    }),
    step({
      id: 'layout',
      short: 'Five sections',
      kind: 'technique',
      title: 'Split the 64 bits into five sections',
      body: [
        'From left to right: **1 sign bit** (always 0, kept for future use), **41 bits of timestamp** in milliseconds since an epoch, **5 bits of datacenter ID**, **5 bits of machine ID** and **12 bits of sequence number**.',
        'This design uses Twitter’s default epoch, Nov 04, 2010 01:42:54 UTC. Five bits allow 32 datacenters and 32 machines in each.',
      ],
      whatChanged: ['+ 64-bit layout: 1 + 41 + 5 + 5 + 12'],
      metrics: [
        metric('dcs', 'Datacenters', '32', ['f11']),
        metric('machines', 'Machines per DC', '32', ['f11']),
      ],
      facts: ['f10', 'f11', 'f13'],
      scene: scene(
        'The 64-bit ID as five boxes: sign, timestamp, datacenter, machine and sequence.',
        bits(['ts', 'dc', 'mc', 'seq']),
        [],
        [],
        [],
      ),
    }),
    step({
      id: 'machine-ids',
      short: 'Hand out machine IDs',
      kind: 'break',
      title: 'Two generators with the same machine ID collide',
      body: [
        'Each generator gets its datacenter ID and machine ID at **startup**, and they generally stay fixed while it runs. Only the timestamp and sequence change as IDs are made.',
        'An ID is unique because its four parts together are unique: **timestamp + datacenter ID + machine ID + sequence**. The sequence resets to 0 every millisecond, so two generators making their first ID in the same millisecond both use sequence 0. If a config mistake gives them the same datacenter and machine ID, all four parts match and they produce **the same ID**. The book warns that any change to these IDs needs careful review.',
      ],
      callouts: [
        callout('anti-pattern', 'Editing IDs casually', 'An accidental change to a datacenter or machine ID can lead to ID conflicts.', ['f14']),
      ],
      whatChanged: ['Datacenter + machine ID set once at startup'],
      facts: ['f10', 'f12', 'f14'],
      scene: scene(
        'Two generators were both configured as datacenter 1, machine 2. In the same millisecond both use sequence 0, so they hand out the same ID and the shortener servers try to save it twice. The configuration mistake and the time T are illustrative.',
        [
          app(1),
          app(2),
          gen(1, { badge: 'ms T · dc 1 · machine 2 · seq 0', state: 'failed' }),
          gen(2, { badge: 'ms T · dc 1 · machine 2 · seq 0', state: 'failed' }),
          db({ state: 'failed', badge: 'duplicate key' }),
        ],
        [
          edge('a1-g1', 'app1', 'gen1', { active: true }),
          edge('a2-g2', 'app2', 'gen2', { active: true }),
          edge('a1-db', 'app1', 'db', { active: true, style: 'error', label: 'same ID' }),
          edge('a2-db', 'app2', 'db', { active: true, style: 'error', label: 'same ID' }),
        ],
        [packet('a1-g1'), packet('a2-g2'), packet('a1-db', { style: 'error', delayMs: 900 }), packet('a2-db', { style: 'error', delayMs: 900 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'decode',
      short: 'Decode an ID',
      kind: 'case',
      title: 'Read an ID back into a date',
      body: [
        'The timestamp sits in the most significant bits, so IDs sort by their **encoded timestamp**. Across generators that is only approximately creation-time order: clocks can skew, and IDs with the same millisecond sort by datacenter, machine and sequence instead. You can also run the process backwards.',
        'The book’s Figure 7-7 takes one ID apart. Its 41 timestamp bits convert to the decimal offset 297616116568 ms. Add the epoch, 1288834974657, to get 1586451091225 ms: **Apr 09 2020, 16:51:31 UTC**. The datacenter bits read `01010`, the machine bits `01100`, and the sequence is 0.',
      ],
      metrics: [
        metric('raw', 'Timestamp offset (ms)', '297616116568', ['f16']),
        metric('epoch', '+ epoch', '1288834974657', ['f13', 'f16']),
        metric('utc', 'Made at', 'Apr 09 2020 16:51:31 UTC', ['f16'], true),
      ],
      facts: ['f10', 'f15', 'f16', 'f24'],
      scene: scene(
        'The five sections filled in with the values from the book’s Figure 7-7.',
        bits(['ts', 'dc', 'mc'], { sign: '0', ts: 'offset 297616116568 ms', dc: '01010', mc: '01100', seq: '0' }),
        [],
        [],
        [],
      ),
    }),
    step({
      id: 'burst',
      short: 'Many IDs per ms',
      kind: 'technique',
      title: 'Two IDs in the same millisecond',
      body: [
        'A busy shortener can ask one generator for several IDs in the same millisecond. The timestamp, datacenter and machine bits are identical, so the **sequence** keeps them apart: it goes up by 1 for each ID and resets to 0 every millisecond.',
        'Twelve bits give 4096 sequence values, so in theory one generator can make up to 4096 IDs per millisecond. That is a ceiling set by the bit layout, not a measured throughput. The system target is the ability to generate over 10,000 IDs per second.',
        'If one millisecond’s sequence values run out, the generator must not wrap around and reissue an ID: it has to wait for the next millisecond or refuse the request. The book does not specify this guard.',
      ],
      callouts: [
        callout('good-to-know', 'Usually zero', 'The sequence stays 0 unless the same server makes more than one ID in a millisecond.', ['f18']),
      ],
      metrics: [
        metric('perms', 'Sequence capacity per generator (theoretical)', '4096 / ms', ['f18'], true),
        metric('target', 'System target', '> 10,000 / s', ['f2']),
      ],
      facts: ['f2', 'f12', 'f18'],
      scene: scene(
        'One generator answers two requests in the same millisecond with sequence 0 and sequence 1; the shortener saves both rows.',
        [
          app(1, { y: 4 }),
          gen(1, { y: 4, badge: 'same ms: seq 0, seq 1' }),
          db(),
        ],
        [
          edge('a1-g1', 'app1', 'gen1', { active: true, label: '2 requests, same ms' }),
          edge('a1-db', 'app1', 'db', { active: true, style: 'async', label: '…seq 0, …seq 1' }),
        ],
        [packet('a1-g1', { count: 2, durationMs: 600 }), packet('a1-db', { style: 'async', count: 2, delayMs: 800, durationMs: 600 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'overflow',
      short: '69 years of bits',
      kind: 'tradeoff',
      title: 'The timestamp runs out after about 69 years',
      body: [
        'The largest 41-bit number is 2^41 − 1 = 2199023255551 ms, about 69 years after the epoch. Choosing a **custom epoch** close to today delays the overflow. After that you need a new epoch or a way to migrate IDs. Whatever you choose, an epoch reset must not let the generator reissue IDs that already exist; the book leaves the details open.',
        'The split itself is a dial. A long-lived application with little concurrency could take bits from the sequence and give them to the timestamp.',
      ],
      metrics: [
        metric('max', 'Max timestamp', '2199023255551 ms', ['f17']),
        metric('years', 'Lifetime', '≈ 69 years', ['f17'], true),
      ],
      facts: ['f17', 'f21'],
      scene: scene(
        'The timestamp section is highlighted; it holds about 69 years of milliseconds. Moving bits from the sequence to the timestamp is shown as an option.',
        bits(['ts', 'seq'], { ts: '≈ 69 years', seq: 'fewer bits?' }),
        [edge('seq-ts', 'seq', 'ts', { style: 'async', active: true, label: 'shift bits' })],
        [packet('seq-ts', { style: 'async' })],
        ['async'],
      ),
    }),
    step({
      id: 'clocks',
      short: 'Clocks can jump',
      kind: 'tradeoff',
      title: 'Sorted by time, if the clocks agree',
      body: [
        'The design assumes every generator has the same clock. That might not hold across cores or machines. The book calls Network Time Protocol (NTP) the most popular fix and leaves the details out of scope.',
        'DDIA adds the risk: if a clock differs too much from the NTP server, it may be forcibly reset and appear to jump backwards. Then a later ID can get a smaller timestamp. NTP alone does not prevent this: clocks drift, a node can be cut off from NTP without anyone noticing, and some NTP servers are wrong. Generators like Snowflake give IDs that are only **approximately** in time order, and typically cannot promise an order that matches cause and effect (lesson 36).',
        'So a generator whose clock moves backwards must not reissue IDs it already made: it has to wait until its clock passes the last timestamp it used, or refuse. Neither book specifies this guard for the ID generator.',
      ],
      callouts: [
        callout('warning', 'Do not sort for causality', 'Clock skew can make physical timestamps inconsistent with causality: an event that happened later can get a lower timestamp.', ['f25']),
      ],
      facts: ['f20', 'f23', 'f24', 'f25', 'f26'],
      scene: scene(
        'Two generators sync their clocks with an NTP server. Generator 2’s clock has been reset backwards, so its newer ID sorts lower. The reset is illustrative.',
        [
          gen(1, { x: 2, badge: 'clock ok' }),
          gen(2, { x: 2, state: 'slow', badge: 'clock jumped back' }),
          node('ntp', 'service', 'NTP server', 9, 4, { sub: 'time source' }),
        ],
        [
          edge('g1-ntp', 'gen1', 'ntp', { style: 'handshake', active: true, bidirectional: true }),
          edge('g2-ntp', 'gen2', 'ntp', { style: 'error', active: true, bidirectional: true, label: 'forced reset' }),
        ],
        [packet('g1-ntp', { style: 'handshake' }), packet('g2-ntp', { style: 'error', reverse: true, delayMs: 500 })],
        ['handshake', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Snowflake meets the five requirements',
      body: [
        'The book settles on snowflake because it supports all the use cases and scales in a distributed setting. Once each generator has a distinct datacenter and machine ID, it needs no coordination per ID: no shared counter to wait on.',
        'Running it well means guarding the datacenter and machine IDs, keeping clocks synced, choosing an epoch with room to grow, and keeping the generator highly available.',
      ],
      callouts: [
        callout('key-idea', 'Checklist', 'Unique: timestamp + datacenter + machine + sequence, given distinct datacenter and machine IDs. Numeric and 64-bit: by layout. Ordered by date: IDs sort by the encoded timestamp in the leading bits, only approximately across generators. Rate: a theoretical sequence capacity of 4096 IDs per millisecond per generator.', ['f10', 'f12', 'f14', 'f15', 'f18', 'f19', 'f24']),
      ],
      facts: ['f14', 'f17', 'f19', 'f20', 'f22'],
      scene: scene(
        'Each shortener server uses its own generator with a distinct machine ID, and each shortener saves its rows in the URL table. The datacenter and machine assignments are illustrative.',
        [
          app(1),
          app(2),
          gen(1, { badge: 'dc 1, machine 1' }),
          gen(2, { badge: 'dc 1, machine 2' }),
          db({ state: 'active' }),
        ],
        [
          edge('a1-g1', 'app1', 'gen1', { active: true }),
          edge('a2-g2', 'app2', 'gen2', { active: true }),
          edge('a1-db', 'app1', 'db', { active: true, style: 'async' }),
          edge('a2-db', 'app2', 'db', { active: true, style: 'async' }),
        ],
        [packet('a1-g1'), packet('a2-g2', { delayMs: 300 }), packet('a1-db', { style: 'async', delayMs: 900 }), packet('a2-db', { style: 'async', delayMs: 1200 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A single database counter can become a bottleneck: one database server is not large enough in a distributed environment, and generating unique IDs across many databases with minimal delay is challenging.',
      'A central ticket server is a single point of failure for every service that needs IDs.',
    ],
    when: [
      'When many servers create records that need unique, numeric, 64-bit IDs that sort by their encoded timestamp, such as new short URLs.',
      'When the ID rate is high (this chapter targets over 10,000 per second) and no single counter should sit in front of every new record.',
    ],
    whenNot: [
      'For small to medium-scale applications, a ticket server can be easier to implement.',
      'When you need an order that matches causality: Snowflake-style IDs typically cannot guarantee one.',
    ],
    how: [
      'Lay out 64 bits as sign, 41-bit timestamp, 5-bit datacenter, 5-bit machine and 12-bit sequence.',
      'Fix datacenter and machine IDs at startup and review any change to them.',
      'Reset the sequence every millisecond; it separates IDs made in the same millisecond.',
      'Pick a custom epoch near today and keep clocks synced with NTP.',
    ],
    tradeoffs: [
      'No coordination per ID once each generator has distinct datacenter and machine IDs, but uniqueness (timestamp + datacenter + machine + sequence) relies on those assignments.',
      'Time-sortable IDs, but only approximately across generators: clocks can be reset backwards, and NTP alone does not prevent it.',
      'About 69 years of timestamps; more timestamp bits means fewer sequence bits.',
    ],
    facts: ['f1', 'f2', 'f4', 'f7', 'f8', 'f10', 'f12', 'f14', 'f17', 'f20', 'f21', 'f23', 'f24', 'f26'],
  },
  quiz: [
    {
      q: 'Which two Snowflake sections are set when the generator starts and generally stay fixed?',
      options: [
        'Timestamp and sequence',
        'Datacenter ID and machine ID',
        'Sign bit and timestamp',
        'Sequence and machine ID',
      ],
      answer: 1,
      explain: 'Datacenter and machine IDs are chosen at startup. Timestamp and sequence are generated while the generator runs.',
      facts: ['f14'],
    },
    {
      q: 'One generator gets two requests in the same millisecond. What keeps the two IDs different?',
      options: [
        'The sign bit flips',
        'The datacenter ID changes',
        'The 12-bit sequence number increments',
        'The generator waits for the next second',
      ],
      answer: 2,
      explain: 'The sequence goes up by 1 for each ID on that machine and resets to 0 every millisecond, giving up to 4096 IDs per millisecond in theory.',
      facts: ['f12', 'f18'],
    },
    {
      q: 'Roughly how long does a 41-bit millisecond timestamp last, and how can you delay its overflow?',
      options: [
        'About 69 years; use a custom epoch close to today',
        'About 136 years; nothing is needed',
        'About 1 year; restart the generator yearly',
        'About 69 days; add more machine bits',
      ],
      answer: 0,
      explain: '2^41 − 1 ms is about 69 years. Starting the epoch close to today pushes the overflow further away.',
      facts: ['f17'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A first thought might be a primary key with auto_increment in a traditional database, but auto_increment does not work in a distributed environment, because a single database server is not large enough and generating unique IDs across multiple databases with minimal delay is challenging.", cite: "SDI1 p.110" },
    { id: 'f2', claim: "The chapter's requirements are: IDs are unique, numeric only, fit in 64 bits, are ordered by date, and the system can generate over 10,000 unique IDs per second.", cite: "SDI1 p.111" },
    { id: 'f3', claim: "IDs increase with time but not necessarily by 1; IDs created in the evening are larger than those created in the morning of the same day.", cite: "SDI1 p.111" },
    { id: 'f4', claim: "In the URL shortener's flow the system first checks whether the long URL is already in the database; only if the long URL is new does the unique ID generator produce a new ID, which the shortener converts to a short URL with base 62 and saves, with the ID and long URL, in a new database row; in the book's example the generator returns 2009215674938, which becomes \"zn9edcu\".", cite: "SDI1 p.128" },
    { id: 'f5', claim: "Multi-master replication (each database's auto_increment steps by k, the number of servers) is hard to scale across data centers, its IDs do not go up with time across servers, and it does not scale well when a server is added or removed.", cite: "SDI1 p.112" },
    { id: 'f6', claim: "A UUID is a 128-bit number; the chapter's example, 09c93e62-50b4-468d-bf8a-c07e1040bfb2, contains letters as well as digits. UUIDs need no coordination between servers and scale easily with the web servers, but the chapter lists as cons that they are 128 bits long instead of 64, do not go up with time, and could be non-numeric.", cite: "SDI1 pp.112–113" },
    { id: 'f7', claim: "A ticket server, developed at Flickr, uses a centralized auto_increment in a single database server; it gives numeric IDs and is easy to implement for small to medium-scale applications.", cite: "SDI1 p.113" },
    { id: 'f8', claim: "A single ticket server is a single point of failure: if it goes down, all systems that depend on it face issues; multiple ticket servers avoid that but introduce new challenges such as data synchronization.", cite: "SDI1 p.114" },
    { id: 'f9', claim: "None of the other approaches meets the chapter's specific requirements, so it uses an approach inspired by Twitter's snowflake: instead of generating an ID directly, divide the ID into sections.", cite: "SDI1 p.114" },
    { id: 'f10', claim: "The 64-bit snowflake layout is 1 sign bit (always 0, reserved for future use), 41 bits of timestamp in milliseconds since an epoch, 5 bits of datacenter ID, 5 bits of machine ID, and 12 bits of sequence number.", cite: "SDI1 p.114" },
    { id: 'f11', claim: "5 bits give 2^5 = 32 datacenters and 5 bits give 32 machines per datacenter.", cite: "SDI1 p.114" },
    { id: 'f12', claim: "The sequence number increments by 1 for every ID generated on that machine or process and is reset to 0 every millisecond.", cite: "SDI1 p.114" },
    { id: 'f13', claim: "The design uses Twitter snowflake's default epoch, 1288834974657 ms, which is Nov 04, 2010, 01:42:54 UTC.", cite: "SDI1 p.114" },
    { id: 'f14', claim: "Datacenter IDs and machine IDs are chosen at startup and generally fixed once the system is running; any change needs careful review, because an accidental change can lead to ID conflicts. Timestamp and sequence numbers are generated while the generator runs.", cite: "SDI1 p.115" },
    { id: 'f15', claim: "The 41 timestamp bits are the most important section; because timestamps grow with time, IDs are sortable by time.", cite: "SDI1 p.115" },
    { id: 'f16', claim: "Figure 7-7 decodes an example ID: the timestamp bits convert to 297616116568, adding the Twitter epoch gives 1586451091225 ms, which is Apr 09 2020 16:51:31 UTC; the datacenter bits read 01010, the machine bits 01100 and the sequence bits are all 0.", cite: "SDI1 p.115" },
    { id: 'f17', claim: "The maximum 41-bit timestamp is 2^41 − 1 = 2199023255551 ms, about 69 years; a custom epoch close to today delays the overflow, and after that a new epoch or a migration technique is needed.", cite: "SDI1 p.116" },
    { id: 'f18', claim: "The 12-bit sequence gives 2^12 = 4096 combinations; the field is 0 unless more than one ID is generated in the same millisecond on the same server, and in theory one machine can support up to 4096 new IDs per millisecond.", cite: "SDI1 p.116" },
    { id: 'f19', claim: "The chapter settles on snowflake because it supports all the use cases and is scalable in a distributed environment.", cite: "SDI1 p.117" },
    { id: 'f20', claim: "The design assumes the ID servers have the same clock, which might not be true when a server runs on multiple cores or across multiple machines; Network Time Protocol is the most popular solution.", cite: "SDI1 p.117" },
    { id: 'f21', claim: "Section lengths can be tuned: for example, fewer sequence bits and more timestamp bits suit low-concurrency, long-term applications.", cite: "SDI1 p.117" },
    { id: 'f22', claim: "Since an ID generator is a mission-critical system, it must be highly available.", cite: "SDI1 p.117" },
    { id: 'f23', claim: "If a computer's clock differs too much from an NTP server, the local clock may be forcibly reset, and applications observing the time before and after the reset may see time go backwards or suddenly jump forwards.", cite: "DDIA p.303" },
    { id: 'f24', claim: "Distributed sequence generators such as Twitter's Snowflake generate approximately monotonically increasing unique IDs in a scalable way, but they typically cannot guarantee an ordering consistent with causality.", cite: "DDIA p.308" },
    { id: 'f25', claim: "Timestamps from physical clocks are subject to clock skew, which can make them inconsistent with causality: an operation that happened causally later can be assigned a lower timestamp.", cite: "DDIA p.358" },
    { id: 'f26', claim: "Time-of-day clocks must be set from NTP or another reliable time source to be useful, but this is not as reliable as one might hope: quartz clocks drift, a node can be accidentally firewalled off from the NTP server without anyone noticing, and some NTP servers are wrong or misconfigured.", cite: "DDIA p.303" },
  ],
}

export default lesson
