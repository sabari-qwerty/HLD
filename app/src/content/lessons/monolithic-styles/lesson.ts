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

// The device-recycling app follows FoSA's electronics recycling example (f27); its screens and layer contents are illustrative.
const staff = (extra: Partial<DNode> = {}) => node('staff', 'client', 'Staff app', 1, 1, extra)
type Layer = 'pres' | 'biz' | 'pers' | 'db'
const layerInfo: Record<Layer, [DNode['kind'], string, number]> = {
  pres: ['server', 'Presentation', 1],
  biz: ['server', 'Business', 3],
  pers: ['server', 'Persistence', 5],
  db: ['database', 'Database', 7],
}
const layer = (id: Layer, extra: Partial<DNode> = {}) => node(id, layerInfo[id][0], layerInfo[id][1], 6, layerInfo[id][2], { sub: id === 'db' ? undefined : 'layer', ...extra })
const layers = (extra: Partial<Record<Layer, Partial<DNode>>> = {}) => (['pres', 'biz', 'pers', 'db'] as Layer[]).map((id) => layer(id, extra[id]))
const down = (extra: Partial<Record<'s-p' | 'p-b' | 'b-r' | 'r-d', Partial<DEdge>>> = {}) => [
  edge('s-p', 'staff', 'pres', { bidirectional: true, ...extra['s-p'] }),
  edge('p-b', 'pres', 'biz', extra['p-b']),
  edge('b-r', 'biz', 'pers', extra['b-r']),
  edge('r-d', 'pers', 'db', extra['r-d']),
]
const flowDown = (delay = 0) => [
  packet('s-p', { delayMs: delay }),
  packet('p-b', { delayMs: delay + 700 }),
  packet('b-r', { delayMs: delay + 1400 }),
  packet('r-d', { delayMs: delay + 2100 }),
]

const lesson: Lesson = {
  num: 72,
  slug: 'monolithic-styles',
  title: 'Monolithic styles: layered, pipeline, microkernel',
  summary: 'Give a one-unit app real structure: layers for separation of concerns, pipes and filters for one-way processing, and a core with plug-ins for custom rules, and see what all monoliths share.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['architecture-characteristics', 'modularity-coupling'],
  learn: [
    'Layered style: closed layers and layers of isolation',
    'The architecture sinkhole and the 80-20 check',
    'Pipeline style: producer, tester, transformer, consumer',
    'Microkernel style: a core system, plug-ins and a registry',
    'Why all three are one quantum, with the same limits',
  ],
  steps: [
    step({
      id: 'one-unit',
      short: 'One app, one deploy',
      kind: 'problem',
      title: 'A recycling shop needs an app',
      body: [
        'In this fictional adaptation of FoSA’s electronics recycling example, a company buys back old phones and tablets. Staff log each device, assess it, and decide whether to resell or recycle it. One small team will build the app and ship it as a single unit.',
        'One deployment unit for all the code is a **monolith**. That is a fine starting point. The real question is how to organize the code inside it.',
      ],
      facts: ['f1', 'f27'],
      scene: scene(
        'A staff app talks to one recycling application and its database. The recycling shop is a fictional adaptation of FoSA’s example; the boxes are illustrative.',
        [staff({ state: 'active' }), node('app', 'server', 'Recycling app', 6, 4, { sub: 'one deployment unit' }), node('db', 'database', 'Database', 11, 4)],
        [edge('s-a', 'staff', 'app', { active: true }), edge('a-d', 'app', 'db', { active: true })],
        [packet('s-a'), packet('a-d', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'handlers-to-db',
      short: 'Handlers to the DB',
      kind: 'naive',
      title: 'First try: wire every button straight to SQL',
      body: [
        'The team’s illustrative first attempt: each screen’s event handler runs its own database query. The intake form writes the device row; the assessment screen reads it, checks rules and updates it.',
        'Many trivial apps start exactly like this, and on day one it works.',
      ],
      whatChanged: ['+ Handlers call the database directly'],
      facts: ['f2'],
      scene: scene(
        'Three screens in the staff app each send their own SQL straight to the database. The screens are illustrative.',
        [
          node('intake', 'client', 'Intake screen', 1, 1, { state: 'active' }),
          node('assess', 'client', 'Assess screen', 1, 4, { state: 'active' }),
          node('report', 'client', 'Report screen', 1, 7, { state: 'active' }),
          node('db', 'database', 'Database', 9, 4),
        ],
        [
          edge('i-d', 'intake', 'db', { active: true, label: 'INSERT …' }),
          edge('a-d', 'assess', 'db', { active: true, label: 'SELECT … UPDATE …' }),
          edge('r-d', 'report', 'db', { active: true, label: 'SELECT …' }),
        ],
        [packet('i-d'), packet('a-d', { delayMs: 400 }), packet('r-d', { delayMs: 800 })],
        ['request'],
      ),
    }),
    step({
      id: 'mud',
      short: 'Mud by default',
      kind: 'break',
      title: 'With no structure, every change gets harder',
      body: [
        'In this illustrative scenario, a year later there are dozens of screens. The rules for an iPhone live in three handlers, slightly differently in each. A schema change means hunting through every screen.',
        'This is how a **Big Ball of Mud** grows: no visible structure, so each change is harder than the last. It also hurts deployment, testing, scalability and performance.',
      ],
      callouts: [
        callout('anti-pattern', 'Big Ball of Mud', 'Event handlers wired directly to database calls is FoSA’s modern example. Many trivial apps start this way and become unwieldy as they grow.', ['f2']),
      ],
      facts: ['f2', 'f3'],
      scene: scene(
        'A schema change in the database breaks all three screens at once. The failure is illustrative.',
        [
          node('intake', 'client', 'Intake screen', 1, 1, { state: 'failed' }),
          node('assess', 'client', 'Assess screen', 1, 4, { state: 'failed' }),
          node('report', 'client', 'Report screen', 1, 7, { state: 'failed' }),
          node('db', 'database', 'Database', 9, 4, { state: 'slow', badge: 'column renamed' }),
        ],
        [
          edge('i-d', 'intake', 'db', { style: 'error', active: true }),
          edge('a-d', 'assess', 'db', { style: 'error', active: true }),
          edge('r-d', 'report', 'db', { style: 'error', active: true }),
        ],
        [packet('i-d', { style: 'error', reverse: true }), packet('a-d', { style: 'error', reverse: true, delayMs: 300 }), packet('r-d', { style: 'error', reverse: true, delayMs: 600 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'layered',
      short: 'Layered style',
      kind: 'technique',
      title: 'Style 1: stack the code in layers',
      body: [
        'One of the most common answers is the **layered** style. Most layered apps have four standard layers: presentation, business, persistence and database. Each layer has one job. The screen only displays devices; the business layer applies the rules; persistence handles the SQL.',
        'Make the layers in the main request flow **closed**: a request cannot skip one, so it goes down through business and persistence before it reaches the database.',
      ],
      callouts: [
        callout('good-to-know', 'Why it is everywhere', 'It is simple, familiar and cheap, and it matches how many companies split UI developers, backend developers and DBAs. Teams that "just start coding" usually end up here.', ['f4', 'f5']),
      ],
      whatChanged: ['+ Presentation, business, persistence, database layers', 'All layers closed'],
      metrics: [metric('layers', 'Layers', '4', ['f6'], true)],
      facts: ['f4', 'f5', 'f6', 'f7', 'f9'],
      scene: scene(
        'A request from the staff app passes down through presentation, business and persistence to the database, one layer at a time.',
        [staff({ state: 'active' }), ...layers({ pres: { state: 'active' }, biz: { state: 'active' }, pers: { state: 'active' } })],
        down({ 's-p': { active: true }, 'p-b': { active: true }, 'b-r': { active: true }, 'r-d': { active: true } }),
        flowDown(),
        ['request'],
      ),
    }),
    step({
      id: 'isolation',
      short: 'Layers of isolation',
      kind: 'technique',
      title: 'Closed layers keep a change in one place',
      body: [
        '**Layers of isolation**: a change in one layer generally does not affect the others, as long as the contracts between them stay the same. You can rewrite the persistence code, or even replace the whole presentation layer, assuming well-defined contracts and a business delegate (FoSA’s example swaps JSF for React.js).',
        'If the screen were allowed to call persistence directly, it would depend on persistence too, so a persistence change that alters that contract risks hitting both business and presentation. You can deliberately open a layer, but write down which layers are open and why.',
      ],
      callouts: [
        callout('warning', 'Document open layers', 'Not documenting which layers are open or closed usually leads to tightly coupled, brittle architectures.', ['f12']),
      ],
      whatChanged: ['Presentation swapped; other layers untouched'],
      facts: ['f10', 'f11', 'f12'],
      scene: scene(
        'The presentation layer is replaced with a new one while business, persistence and the database stay unchanged.',
        [staff(), ...layers({ pres: { state: 'new', label: 'New UI layer', badge: 'replaced' } })],
        down({ 's-p': { active: true }, 'p-b': { active: true } }),
        [packet('s-p'), packet('p-b', { delayMs: 700 })],
        ['request'],
      ),
    }),
    step({
      id: 'sinkhole',
      short: 'The sinkhole',
      kind: 'break',
      title: 'Where layers hurt: pass-through and big deploys',
      body: [
        'Some requests just fetch a row and show it. Each layer only passes the call along and adds no logic. That is the **architecture sinkhole**: extra objects and processing for nothing. A rough check: about 20% sinkhole requests is fine; about 80% suggests layered is the wrong style.',
        'Layers are split by *technical* role, so one domain, such as "device", is spread through every layer. A three-line change means redeploying the whole unit, usually bundled with dozens of other changes.',
      ],
      callouts: [
        callout('key-idea', 'Technically partitioned', 'Grouping code by technical role spreads each domain across all layers, which makes domain changes harder.', ['f8']),
      ],
      metrics: [metric('sink', 'Sinkhole share that is OK', '≈ 20%', ['f14'], true)],
      facts: ['f8', 'f13', 'f14', 'f16'],
      scene: scene(
        'A simple lookup travels through every layer and back without any layer adding work; the middle layers are marked pass-through.',
        [staff({ state: 'active', tag: 'show device #42' }), ...layers({ biz: { state: 'slow', badge: 'pass-through' }, pers: { state: 'slow', badge: 'pass-through' } })],
        down({ 's-p': { active: true }, 'p-b': { active: true }, 'b-r': { active: true }, 'r-d': { active: true } }),
        flowDown(),
        ['request'],
      ),
    }),
    step({
      id: 'pipeline',
      short: 'Pipeline style',
      kind: 'technique',
      title: 'Style 2: pipes and filters for one-way flows',
      body: [
        'The shop also streams service telemetry into Kafka. That is one-way processing, a good fit for the **pipeline** style, the same idea as a Unix shell pipe. Pipes usually carry data one way, point to point; each filter does one job and is generally stateless.',
        'A **producer** reads the stream, a **tester** checks whether the data is a duration metric (if not, it routes it on to an uptime tester), a **transformer** calculates it, and a database-output **consumer** writes the result to MongoDB. Need a new metric? Extend the routing with another tester; existing filter implementations can stay unchanged as long as their contracts hold.',
      ],
      callouts: [
        callout('good-to-know', 'Seen it already', 'ETL tools, EDI tools and orchestrators such as Apache Camel use the same pattern.', ['f22']),
      ],
      whatChanged: ['+ Producer → tester → transformer → consumer → MongoDB'],
      facts: ['f18', 'f19', 'f20', 'f21', 'f22', 'f23'],
      scene: scene(
        'The duration branch of FoSA’s example: telemetry flows from Kafka through a capture producer, a duration tester and a duration calculator to a database-output consumer, which writes to MongoDB. Non-duration data goes on to the uptime tester (its branch is not shown).',
        [
          node('kafka', 'topic', 'Kafka', 0, 4),
          node('cap', 'worker', 'Capture', 3, 4, { sub: 'producer', state: 'active' }),
          node('test', 'worker', 'Duration?', 6, 4, { sub: 'tester', state: 'active' }),
          node('uptime', 'worker', 'Uptime?', 6, 7, { sub: 'tester', state: 'dimmed' }),
          node('calc', 'worker', 'Calculator', 9, 4, { sub: 'transformer', state: 'active' }),
          node('out', 'worker', 'Database output', 12, 4, { sub: 'consumer', state: 'active' }),
          node('mongo', 'database', 'MongoDB', 12, 7),
        ],
        [
          edge('k-c', 'kafka', 'cap', { style: 'async', active: true }),
          edge('c-t', 'cap', 'test', { active: true }),
          edge('t-u', 'test', 'uptime', { label: 'not duration' }),
          edge('t-x', 'test', 'calc', { active: true }),
          edge('x-o', 'calc', 'out', { active: true }),
          edge('o-m', 'out', 'mongo', { active: true }),
        ],
        [packet('k-c', { style: 'async' }), packet('c-t', { delayMs: 700 }), packet('t-x', { delayMs: 1400 }), packet('x-o', { delayMs: 2100 }), packet('o-m', { delayMs: 2800 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'microkernel',
      short: 'Microkernel style',
      kind: 'technique',
      title: 'Style 3: a small core and a plug-in per device',
      body: [
        'Back to assessment. Every device model has its own rules, and the code is a growing `if iPhone… else if iPad… else if Galaxy…` chain. The **microkernel** (plug-in) style moves each device’s rules into its own **plug-in**.',
        'The **core system** keeps only the minimal happy path: receive, look up the right plug-in in a **registry**, run it, record the result. A new device means one new plug-in and one registry entry.',
      ],
      callouts: [
        callout('key-idea', 'Keep plug-ins independent', 'Ideally plug-ins have no dependencies on each other, and the core passes in the data they need instead of letting them touch the shared database.', ['f28', 'f30']),
      ],
      whatChanged: ['+ Core system', '+ Plug-in per device', '+ Registry'],
      facts: ['f26', 'f27', 'f28', 'f29', 'f30'],
      scene: scene(
        'The core system looks up “iPhone” in its registry and calls the iPhone plug-in; the iPad and Galaxy plug-ins stay idle.',
        [
          staff({ state: 'active' }),
          node('core', 'server', 'Core system', 5, 4, { state: 'active', sub: 'happy path' }),
          node('reg', 'note', 'Registry', 5, 1, { sub: 'device → plug-in' }),
          node('p1', 'service', 'iPhone plug-in', 10, 1, { state: 'active' }),
          node('p2', 'service', 'iPad plug-in', 10, 4),
          node('p3', 'service', 'Galaxy plug-in', 10, 7, { state: 'new', badge: 'just added' }),
          node('db', 'database', 'Database', 5, 7),
        ],
        [
          edge('s-c', 'staff', 'core', { active: true, label: 'assess iPhone' }),
          edge('c-p1', 'core', 'p1', { active: true, bidirectional: true }),
          edge('c-p2', 'core', 'p2'),
          edge('c-p3', 'core', 'p3'),
          edge('c-db', 'core', 'db', { active: true }),
        ],
        [packet('s-c'), packet('c-p1', { delayMs: 900 }), packet('c-p1', { style: 'response', reverse: true, delayMs: 1800 }), packet('c-db', { delayMs: 2700 })],
      ),
    }),
    step({
      id: 'same-limits',
      short: 'Same limits',
      kind: 'tradeoff',
      title: 'Different shapes, one deployment unit',
      body: [
        'Deployed as the monoliths shown here, each of the three styles is a **single quantum**. They share the strengths: simple, cheap, and calls between parts stay inside one process. They share weaknesses too. Scalability rates low for all three, and fault tolerance is weak: in FoSA’s layered and pipeline ratings, one small part running out of memory crashes the whole application unit.',
        'Recovery can be slow, too. FoSA gives example startup times from 2 minutes for smaller apps to 15 minutes or more for most large ones. Calling plug-ins over REST adds decoupling but makes the system distributed; in FoSA’s topology it is still one quantum because every request goes through the monolithic core.',
      ],
      metrics: [metric('startup', 'Example startup time', '2 → 15+ min', ['f17'], true), metric('quanta', 'Architecture quanta', '1', ['f17', 'f23', 'f33'], true)],
      facts: ['f17', 'f23', 'f24', 'f31', 'f33'],
      scene: scene(
        'An out-of-memory error in one plug-in takes down this application instance, core and other plug-ins included.',
        [
          staff({ state: 'failed', tag: 'request fails' }),
          node('core', 'server', 'Core system', 5, 4, { state: 'failed', badge: 'restarting…' }),
          node('p1', 'service', 'iPhone plug-in', 10, 1, { state: 'failed', badge: 'out of memory' }),
          node('p2', 'service', 'iPad plug-in', 10, 4, { state: 'failed' }),
          node('p3', 'service', 'Galaxy plug-in', 10, 7, { state: 'failed' }),
        ],
        [
          edge('s-c', 'staff', 'core', { broken: true, style: 'error' }),
          edge('c-p1', 'core', 'p1', { style: 'error', active: true }),
          edge('c-p2', 'core', 'p2', { broken: true }),
          edge('c-p3', 'core', 'p3', { broken: true }),
        ],
        [packet('s-c', { style: 'error', dropAt: 0.5 }), packet('c-p1', { style: 'error', reverse: true, delayMs: 600 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'claims',
      short: 'Claims rules plug-in',
      kind: 'case',
      title: 'Case: insurance rules per jurisdiction',
      body: [
        'Insurance claims rules differ by jurisdiction: some states allow free windshield replacement, others do not. Big rules engines can grow into a ball of mud where one change breaks other rules.',
        'With a microkernel, the standard claims process is the core, and each jurisdiction’s rules live in their own plug-in. Rules and whole jurisdictions can be added, removed or changed without changing any other jurisdiction’s rule code. A new plug-in still needs its registry entry, and a compile-based plug-in still means redeploying the monolith. Tax software can work the same way, with the summary form as the core.',
      ],
      facts: ['f28', 'f29', 'f32', 'f34'],
      scene: scene(
        'A claims core sends each claim to the plug-in for its jurisdiction; a new jurisdiction plug-in is added and registered without changing the other jurisdictions’ rules. The jurisdictions shown are illustrative.',
        [
          node('agent', 'user', 'Claims agent', 1, 4),
          node('core', 'server', 'Claims core', 5, 4, { state: 'active', sub: 'standard process' }),
          node('j1', 'service', 'State A rules', 10, 1, { state: 'active' }),
          node('j2', 'service', 'State B rules', 10, 4),
          node('j3', 'service', 'State C rules', 10, 7, { state: 'new', badge: 'new' }),
        ],
        [edge('a-c', 'agent', 'core', { active: true }), edge('c-j1', 'core', 'j1', { active: true }), edge('c-j2', 'core', 'j2'), edge('c-j3', 'core', 'j3')],
        [packet('a-c'), packet('c-j1', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: pick the shape that fits the work',
      body: [
        'Layered: technical layers, closed for isolation; great for small, simple, low-budget apps, but watch for sinkholes and slow, risky deploys as it grows. Pipeline: one-way flows through single-purpose filters. Microkernel: a minimal core plus independent plug-ins for custom rules.',
        'Deployed as monoliths, all three are a single quantum: cheap and simple, but limited in scalability and fault tolerance.',
      ],
      facts: ['f8', 'f9', 'f10', 'f13', 'f14', 'f15', 'f16', 'f17', 'f19', 'f20', 'f23', 'f24', 'f26', 'f33'],
      scene: scene(
        'The three monolithic shapes side by side: a layer stack, a short pipeline and a core with plug-ins, each inside one deployment. The layout is illustrative.',
        [
          node('l', 'server', 'Layered', 1, 4, { sub: 'pres → biz → pers', state: 'active' }),
          node('p1', 'worker', 'Producer', 4, 1),
          node('p2', 'worker', 'Filter', 7, 1),
          node('p3', 'worker', 'Consumer', 10, 1),
          node('core', 'server', 'Core', 6, 6, { state: 'active' }),
          node('pl', 'service', 'Plug-in', 10, 6),
        ],
        [edge('a', 'p1', 'p2', { active: true }), edge('b', 'p2', 'p3', { active: true }), edge('c', 'core', 'pl', { active: true })],
        [packet('a'), packet('b', { delayMs: 700 }), packet('c', { delayMs: 300 })],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A monolith with no internal structure drifts into a Big Ball of Mud, where every change gets harder.',
      'Each monolithic style gives the code a shape that matches a kind of work: technical layers, one-way flows, or a core with custom rules.',
    ],
    when: [
      'Layered: small, simple apps, tight budgets and timelines, or while you are still unsure which style fits.',
      'Pipeline: simple one-way processing such as ETL, EDI or telemetry streams.',
      'Microkernel: products and apps with many customer-, location- or device-specific rules.',
    ],
    whenNot: [
      'Layered, when most requests are pass-through sinkholes or the app is large and changes often.',
      'Any monolith, when parts need very different scalability, elasticity or fault tolerance.',
    ],
    how: [
      'Layered: keep layers closed by default, and document any layer you open and why.',
      'Pipeline: one task per filter, one-way pipes, small payloads.',
      'Microkernel: keep the core minimal, keep plug-ins independent, look them up through a registry, and pass them data instead of sharing the database.',
    ],
    tradeoffs: [
      'Deployed as monoliths, all three are cheap and simple but form a single quantum: scalability rates low, and one small fault can crash the whole application unit.',
      'Layers isolate change by technical role but spread each domain across all layers.',
      'Remote plug-ins decouple better but turn the system distributed; with every request still going through the monolithic core, it stays one quantum.',
    ],
    facts: ['f1', 'f3', 'f8', 'f9', 'f12', 'f14', 'f15', 'f17', 'f19', 'f22', 'f23', 'f25', 'f28', 'f29', 'f30', 'f31', 'f32', 'f33'],
  },
  quiz: [
    {
      q: 'In a layered app, 80% of requests pass through each layer without any layer doing real work. What does FoSA suggest this means?',
      options: [
        'Normal; every layered app looks like this',
        'Layered is likely not the right style for this problem',
        'Add more layers to spread the work',
        'Close every layer',
      ],
      answer: 1,
      explain: 'Some sinkhole requests are expected; about 20% is acceptable. If about 80% are sinkholes, it is a good sign the layered style does not fit the problem.',
      facts: ['f13', 'f14'],
    },
    {
      q: 'Which filter in a pipeline checks criteria and only optionally passes the data on?',
      options: ['Producer', 'Transformer', 'Tester', 'Consumer'],
      answer: 2,
      explain: 'A tester accepts input, tests one or more criteria, and optionally produces output. The producer starts the flow, the transformer changes data, and the consumer ends it.',
      facts: ['f20'],
    },
    {
      q: 'A microkernel app calls its plug-ins over REST as separate services, but every request still goes through its monolithic core first. How many architecture quanta does this topology have?',
      options: [
        'One per plug-in',
        'Still one, because of the shared monolithic core',
        'Zero, because REST makes it stateless',
        'Two: the core and all plug-ins',
      ],
      answer: 1,
      explain: 'In this topology, remote plug-ins improve decoupling, but the monolithic core sits on every request path, so FoSA counts it as a single quantum. REST alone does not decide the count.',
      facts: ['f31'],
    },
  ],
  sources: [
    { id: 'f1', claim: "FoSA classifies architecture styles as monolithic (a single deployment unit of all code) or distributed (multiple deployment units connected through remote access protocols); its monolithic styles are layered, pipeline, and microkernel.", cite: "FoSA p.101" },
    { id: 'f2', claim: "A Big Ball of Mud is the absence of any discernible architecture structure; in modern terms it might be a simple scripting application with event handlers wired directly to database calls, and many trivial applications start like this and become unwieldy as they grow.", cite: "FoSA p.98" },
    { id: 'f3', claim: "The lack of structure in a Big Ball of Mud makes change increasingly difficult, and this kind of architecture also suffers in deployment, testability, scalability, and performance.", cite: "FoSA p.98" },
    { id: 'f4', claim: "The layered (n-tiered) style is one of the most common styles and the de facto standard for most applications, mainly because of its simplicity, familiarity, and low cost; it also fits Conway's law, since many organizations have separate UI developers, backend developers, and DBAs.", cite: "FoSA p.108" },
    { id: 'f5', claim: "If a team is unsure which style it is using, or just starts coding, chances are good it is building a layered architecture.", cite: "FoSA p.108" },
    { id: 'f6', claim: "There are no fixed rules on the number of layers, but most layered architectures have four standard layers: presentation, business, persistence, and database; smaller applications may have three and larger ones five or more.", cite: "FoSA p.108" },
    { id: 'f7', claim: "Each layer forms an abstraction around its work: the presentation layer only needs to display customer data, not know how to get it, and the business layer gets data from the persistence layer, applies business logic, and passes it up.", cite: "FoSA p.109" },
    { id: 'f8', claim: "The layered architecture is technically partitioned: a domain such as customer is spread through all the layers, which makes changes to that domain difficult, and domain-driven design does not work as well with it.", cite: "FoSA pp.109–110" },
    { id: 'f9', claim: "A closed layer means a request cannot skip it and must go through the layer immediately below; in a closed-layered architecture a presentation request goes through business and persistence before reaching the database.", cite: "FoSA p.110" },
    { id: 'f10', claim: "Layers of isolation means changes in one layer generally don't affect other layers as long as the contracts between them stay the same; if the presentation layer could reach the persistence layer directly, a persistence change would affect both business and presentation, making the application brittle and expensive to change.", cite: "FoSA pp.110–111" },
    { id: 'f11', claim: "Layers of isolation also allow a layer to be replaced without affecting others, assuming well-defined contracts and the use of the business delegate pattern; FoSA's example replaces a JSF presentation layer with React.js.", cite: "FoSA p.111" },
    { id: 'f12', claim: "An open layer can be bypassed; FoSA's example adds a services layer for shared business objects and marks it open so the business layer can either use it or skip straight to persistence. Failing to document which layers are open or closed usually leads to tightly coupled, brittle architectures.", cite: "FoSA pp.111–112" },
    { id: 'f13', claim: "The architecture sinkhole anti-pattern is when requests pass from layer to layer with no business logic in each layer, causing unnecessary object instantiation and processing that costs memory and performance.", cite: "FoSA pp.112–113" },
    { id: 'f14', claim: "Every layered architecture has some sinkhole requests; FoSA suggests the 80-20 rule: it is acceptable if about 20 percent of requests are sinkholes, but if 80 percent are, the layered style is likely the wrong one for the problem; making all layers open is another remedy, at the cost of harder change management.", cite: "FoSA p.113" },
    { id: 'f15', claim: "The layered style is a good choice for small, simple applications or websites, for very tight budgets and timelines, and when the architect is still unsure which style is best; as applications grow, maintainability, agility, testability, and deployability suffer.", cite: "FoSA p.113" },
    { id: 'f16', claim: "In FoSA's ratings, cost and simplicity are the layered style's main strengths; deployability and testability rate very low because even a three-line change requires redeploying the whole unit, usually bundled with dozens of other changes.", cite: "FoSA pp.114–115" },
    { id: 'f17', claim: "Layered architectures rate one star for elasticity and scalability and do not support fault tolerance: they are always a single quantum, and if one small part causes an out-of-memory condition the whole application unit crashes; startup times range from 2 minutes for smaller applications up to 15 minutes or more for most large ones.", cite: "FoSA p.115" },
    { id: 'f18', claim: "The pipeline (pipes and filters) style is the principle behind Unix shell languages such as Bash and Zsh, and many MapReduce tools follow the same basic topology.", cite: "FoSA p.116" },
    { id: 'f19', claim: "Pipes are typically unidirectional and point-to-point, accepting input from one source and directing output to another; pipe payloads may be any format, but architects favor smaller amounts of data for high performance; filters are self-contained, independent, generally stateless, and should do one task only.", cite: "FoSA p.116" },
    { id: 'f20', claim: "There are four filter types: producer (the source, outbound only), transformer (optionally transforms data and forwards it), tester (tests criteria and optionally produces output), and consumer (the end point, which may persist or display the result).", cite: "FoSA pp.116–117" },
    { id: 'f21', claim: "FoSA's pipeline example processes service telemetry streamed to Apache Kafka: a capture producer, duration and uptime tester filters, duration and uptime calculator transformers, and a database-output consumer that writes to MongoDB; a new tester filter could easily be added after the uptime filter.", cite: "FoSA pp.117–118" },
    { id: 'f22', claim: "EDI tools, ETL tools, and orchestrators such as Apache Camel use the pipeline pattern, which suits simple, one-way processing.", cite: "FoSA p.117" },
    { id: 'f23', claim: "The pipeline style is technically partitioned, is usually deployed as a monolith so its quantum is always one, and gets its modularity from separating filter types: any filter can be modified or replaced without affecting the others.", cite: "FoSA pp.118–119" },
    { id: 'f24', claim: "Pipeline deployability and testability rate around average, slightly higher than layered, but it is still a monolith, so elasticity and scalability rate one star and a small out-of-memory fault crashes the whole unit.", cite: "FoSA p.120" },
    { id: 'f25', claim: "The microkernel (plug-in) style is a natural fit for product-based applications delivered as a single monolithic deployment, and is also used for custom business applications.", cite: "FoSA p.121" },
    { id: 'f26', claim: "A microkernel has two components: a core system, defined as the minimal functionality needed to run the system (or the happy path with little custom processing), and plug-in components; Eclipse's core is a basic text editor that becomes useful through plug-ins.", cite: "FoSA p.121" },
    { id: 'f27', claim: "In FoSA's electronics recycling example, a long if/else chain of device-specific assessment rules in the core is replaced by one plug-in per device; adding a new device means adding a plug-in and updating the registry.", cite: "FoSA pp.121–122" },
    { id: 'f28', claim: "Plug-ins should ideally be independent of each other with no dependencies between them; runtime plug-ins can be added or removed without redeploying the core, while compile-based plug-ins are simpler but require redeploying the whole monolith when changed.", cite: "FoSA p.125" },
    { id: 'f29', claim: "The core system needs a registry of available plug-ins with details such as name, data contract, and access protocol; it can be as simple as an internal map in the core or as complex as an external discovery tool such as ZooKeeper or Consul.", cite: "FoSA p.128" },
    { id: 'f30', claim: "Plug-ins usually do not connect directly to the shared database; the core passes in the data each plug-in needs so that a database change affects only the core, though a plug-in can own its own separate data store.", cite: "FoSA p.127" },
    { id: 'f31', claim: "Plug-ins can be called remotely through REST or messaging as standalone services, which gives better decoupling and scalability, but that topology is still a single quantum because of the monolithic core system, which every request must go through first, and it becomes a distributed system with more complexity and cost.", cite: "FoSA pp.126–127" },
    { id: 'f32', claim: "In FoSA's insurance claims example, large rules engines can grow into a big ball of mud where changing one rule affects others; a microkernel puts each jurisdiction's claim rules in its own plug-in, so rules and jurisdictions can be added, removed, or changed without affecting the rest of the system; tax software can treat the 1040 summary form as the core and each supporting form as a plug-in.", cite: "FoSA pp.129–130" },
    { id: 'f33', claim: "Microkernel ratings: simplicity and cost are its main strengths and scalability and fault tolerance its weaknesses, because of typical monolithic deployment; the quantum is always one, and it is the only style that can be both domain partitioned and technically partitioned.", cite: "FoSA p.131" },
    { id: 'f34', claim: "Microkernel testability, deployability, reliability, modularity, and extensibility rate a little above average (three stars) because functionality is isolated in independent plug-ins.", cite: "FoSA p.132" },
  ],
}

export default lesson
