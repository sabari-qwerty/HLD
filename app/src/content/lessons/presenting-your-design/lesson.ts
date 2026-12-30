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

// The design being presented is the risk-storming example architecture from FoSA ch20 (load balancer, app servers,
// MySQL, Redis, MongoDB logging, push expansion servers that also use MySQL, Redis and MongoDB; f34). Risk numbers
// come from FoSA's worked example (f22, f23, f33, f35). EC2 instances are folded into one 'App servers' box.
const you = (extra: Partial<DNode> = {}) => node('you', 'user', 'You', 0, 7, { tag: 'presenting', ...extra })
const reviewer = (extra: Partial<DNode> = {}) => node('rev', 'user', 'Reviewer', 0, 1, { tag: 'asks why', ...extra })
const elb = (extra: Partial<DNode> = {}) => node('elb', 'loadbalancer', 'Load balancer', 3, 4, extra)
const app = (extra: Partial<DNode> = {}) => node('app', 'server', 'App servers', 6, 4, { sub: 'Nginx + services', ...extra })
const mysql = (extra: Partial<DNode> = {}) => node('mysql', 'database', 'MySQL', 9, 2, extra)
const redis = (extra: Partial<DNode> = {}) => node('redis', 'cache', 'Redis cache', 9, 6, extra)
const mongo = (extra: Partial<DNode> = {}) => node('mongo', 'database', 'MongoDB logs', 12, 4, extra)
const push = (extra: Partial<DNode> = {}) => node('push', 'worker', 'Push servers', 6, 7, { sub: 'expansion', ...extra })
const archNodes = (o: Partial<Record<string, Partial<DNode>>> = {}) => [elb(o.elb), app(o.app), mysql(o.mysql), redis(o.redis), mongo(o.mongo), push(o.push)]
const archEdges = (o: Partial<Record<string, Partial<DEdge>>> = {}) => [
  edge('e-a', 'elb', 'app', o['e-a']),
  edge('a-my', 'app', 'mysql', o['a-my']),
  edge('a-re', 'app', 'redis', o['a-re']),
  edge('a-mo', 'app', 'mongo', { style: 'async', ...o['a-mo'] }),
  edge('a-pu', 'app', 'push', o['a-pu']),
  edge('p-my', 'push', 'mysql', o['p-my']),
  edge('p-re', 'push', 'redis', o['p-re']),
  edge('p-mo', 'push', 'mongo', { style: 'async', ...o['p-mo'] }),
]

const lesson: Lesson = {
  num: 117,
  slug: 'presenting-your-design',
  title: 'Presenting & defending your design',
  summary: 'The finale: turn a design into a clear story. Draw boxes that earn their place, explain why rather than just how, rate risks with a simple matrix, run a risk storm, and defend trade-offs with numbers.',
  level: 'Advanced',
  minutes: 14,
  prereqs: ['hld-framework', 'estimation', 'the-three-goals'],
  learn: [
    'Present a design as a process: clarify, sketch, deep dive, wrap up',
    'Explain why, not just how, and name the trade-off every time',
    'Rate risks with impact × likelihood',
    'Run a risk storm: identify alone, agree together, mitigate',
    'Defend a design with concrete numbers and an honest list of weaknesses',
  ],
  steps: [
    step({
      id: 'the-review',
      short: 'The design review',
      kind: 'problem',
      title: 'You have a design. Now you have to defend it',
      body: [
        'You have built up a full design across this course. Now you are in front of an interviewer, or a review board, with a whiteboard.',
        'SDI1 describes the interview as two co-workers working on an open-ended problem with no perfect answer. The final picture matters less than how you got there: showing design skill, defending your choices, and taking feedback well.',
      ],
      callouts: [
        callout('warning', 'Red flags', 'Interviewers watch for over-engineering (loving design purity and ignoring trade-offs), narrow-mindedness and stubbornness.', ['f2']),
      ],
      facts: ['f1', 'f2', 'f34'],
      scene: scene(
        'You present an architecture to a reviewer: a simplified version of FoSA’s risk-storming example, with the app servers and push servers both using MySQL, Redis and MongoDB.',
        [reviewer({ state: 'active' }), you({ state: 'active' }), ...archNodes()],
        [...archEdges(), edge('y-e', 'you', 'elb', { label: 'here is my design', active: true }), edge('r-e', 'rev', 'elb', { label: 'why?', style: 'response' })],
        [packet('y-e'), packet('r-e', { style: 'response', delayMs: 900 })],
      ),
    }),
    step({
      id: 'draw-everything',
      short: 'Draw it all at once',
      kind: 'naive',
      title: 'First try: draw every box you know, then talk',
      body: [
        'A beginner jumps straight to the final picture: load balancer, caches, queues, shards, all of it, drawn in silence. Then they explain how each box works in detail, starting with whichever one they find most interesting.',
        'The diagram is impressive. Nothing on it says what problem it solves.',
      ],
      whatChanged: ['+ Every component at once', 'No requirements stated'],
      metrics: [metric('boxes', 'Boxes on the board', '8')],
      facts: [],
      scene: scene(
        'An illustrative crowded whiteboard: many components, no requirements or reasons.',
        [you({ state: 'active', tag: 'talking about Redis internals' }), ...archNodes({ app: { state: 'active' }, redis: { state: 'active', badge: 'deep detail' } }), node('extra1', 'queue', 'Queue?', 3, 1), node('extra2', 'cdn', 'CDN?', 12, 7)],
        [...archEdges({ 'a-re': { active: true } }), edge('y-re', 'you', 'redis', { active: true })],
        [packet('y-re'), packet('a-re', { delayMs: 600 })],
        ['request'],
      ),
    }),
    step({
      id: 'why-question',
      short: '“But why?”',
      kind: 'break',
      title: 'The reviewer asks “why?” and the design has no answer',
      body: [
        '“Why a cache? Why this database? What happens if the load balancer dies?” The diagram shows **how** the system is built, but not **why**. FoSA’s Second Law is that why matters more than how. When the authors kept only students’ topology diagrams from workshops, they could see how teams solved a problem, but not why they made their choices.',
        'SDI1 calls answering before you understand the requirements a huge red flag. Separately, it advises against going into too much detail on one component at the start. Give the high-level design first, then drill down.',
      ],
      callouts: [
        callout('anti-pattern', 'Thinking in silence', 'SDI1’s don’ts include going into too much detail on one component at the start and thinking in silence. Say what you are thinking.', ['f8']),
      ],
      metrics: [metric('answered', '“Why?” questions answered', '0', [], true)],
      facts: ['f3', 'f8', 'f11'],
      scene: scene(
        'The reviewer’s “why?” questions bounce off a diagram that only shows structure.',
        [reviewer({ state: 'active', badge: 'why a cache?' }), you({ state: 'failed', badge: 'no answer' }), ...archNodes({ redis: { state: 'slow' }, elb: { state: 'slow', badge: 'what if it dies?' } })],
        [...archEdges(), edge('r-y', 'rev', 'you', { label: 'why?', active: true, style: 'error' })],
        [packet('r-y', { style: 'error', count: 3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'present-as-process',
      short: 'Present as a process',
      kind: 'technique',
      title: 'Walk them through the four steps, out loud',
      body: [
        '**1. Clarify.** Ask questions to pin down requirements, and write down any assumptions you have to make. **2. Sketch.** Draw box diagrams of the key components, check the blueprint against the scale with a quick estimate, and walk through a concrete use case or two. Ask for feedback as you go and treat the reviewer as a teammate.',
        '**3. Deep dive.** Pick the most critical components together and dig in, without getting lost in tiny details. **4. Wrap up.** Recap the design and point out the bottlenecks yourself. SDI1’s very rough split for 45 minutes: 3–10, 10–15, 10–25 and 3–5 minutes. Lesson 1 introduced this framework.',
      ],
      callouts: [
        callout('key-idea', 'Boxes earn their place', 'SDI1 asks for the key components, checked against the scale with a quick estimate. A rule of thumb from this lesson, not from SDI1: each box should trace back to a requirement or a number. Concrete use cases help you frame the high-level design and find edge cases you missed.', ['f4', 'f5']),
      ],
      whatChanged: ['+ Requirements first', '+ Estimate checks the sketch', '+ Prioritized deep dive'],
      metrics: [
        metric('s1', 'Clarify (min)', '3–10', ['f9']),
        metric('s2', 'Sketch (min)', '10–15', ['f9']),
        metric('s3', 'Deep dive (min)', '10–25', ['f9']),
        metric('s4', 'Wrap up (min)', '3–5', ['f9']),
      ],
      facts: ['f3', 'f4', 'f5', 'f6', 'f7', 'f9', 'f34'],
      scene: scene(
        'You build a simplified version of FoSA’s example in front of the reviewer: requirements first, then the main path, then the components that matter most. The step labels are illustrative.',
        [reviewer({ state: 'active', tag: 'teammate' }), you({ state: 'active' }), ...archNodes({ elb: { state: 'new', badge: '1. entry point' }, app: { state: 'new', badge: '2. main path' }, mysql: { state: 'new', badge: '3. deep dive' } })],
        [...archEdges({ 'e-a': { active: true }, 'a-my': { active: true } }), edge('y-r', 'you', 'rev', { label: 'feedback?', style: 'handshake', bidirectional: true, active: true })],
        [packet('e-a'), packet('a-my', { delayMs: 900 }), packet('y-r', { style: 'handshake', delayMs: 1800 })],
        ['request', 'handshake'],
      ),
    }),
    step({
      id: 'why-and-tradeoffs',
      short: 'Why + the trade-off',
      kind: 'technique',
      title: 'For every choice, say why and what it costs',
      body: [
        'FoSA’s First Law: **everything in software architecture is a trade-off.** If you think you’ve found something that isn’t, you probably just haven’t spotted the trade-off yet. So every choice needs a reason and a cost: “a cache, because reads dominate, at the price of stale data.”',
        'Offer more than one option where you can, and design the most critical components first. In its parting advice FoSA says there are no right or wrong answers in architecture, only trade-offs. That is what a reviewer wants to hear you weigh.',
      ],
      callouts: [
        callout('good-to-know', 'A sentence template', '“I chose X because of requirement R. It costs us Y. If R changes, I would switch to Z.” The why and the trade-off travel together.', ['f10', 'f11']),
      ],
      whatChanged: ['Every box: reason + cost'],
      facts: ['f8', 'f10', 'f11', 'f28'],
      scene: scene(
        'Each component now carries a reason and a cost. The labels are illustrative.',
        [reviewer({ state: 'active' }), you({ state: 'active' }), ...archNodes({ redis: { state: 'active', badge: 'fast reads, may be stale' }, mysql: { badge: 'ACID, harder to scale' }, mongo: { badge: 'logs off the hot path' } })],
        [...archEdges({ 'a-re': { active: true } }), edge('y-r', 'you', 'rev', { label: 'because… costs…', active: true })],
        [packet('y-r'), packet('a-re', { delayMs: 900 })],
      ),
    }),
    step({
      id: 'risk-matrix',
      short: 'Rate risk: the matrix',
      kind: 'technique',
      title: 'Rate each risk: impact × likelihood',
      body: [
        'Every architecture carries risk, around availability, scalability or data integrity. To keep the rating from becoming gut feeling, FoSA scores two things from 1 (low) to 3 (high): the **impact** if it happens and the **likelihood** that it does. Multiply them. 1–2 is low, 3–4 is medium, 6–9 is high.',
        'FoSA’s example: if the central database goes down, the impact is high (3). But it runs on clustered, highly available servers, so the likelihood is low (1). 3 × 1 = **3, medium**. Think about impact first and likelihood second.',
      ],
      callouts: [
        callout('key-idea', 'Show only what matters', 'Filter the full assessment to fit the purpose of the meeting. If the meeting is about high-risk areas, show only those. It raises the signal-to-noise ratio. To show which way a risk is moving, FoSA puts + (improving) or − (getting worse) next to the rating, or an arrow with the number it is heading toward. Plain up or down arrows are ambiguous.', ['f16', 'f17']),
      ],
      whatChanged: ['+ Risk rating on each component'],
      metrics: [
        metric('impact', 'Impact (DB down)', '3', ['f14']),
        metric('likely', 'Likelihood (clustered)', '1', ['f14']),
        metric('score', 'Risk score', '3 · medium', ['f13', 'f14'], true),
      ],
      facts: ['f12', 'f13', 'f14', 'f15', 'f16', 'f17'],
      scene: scene(
        'FoSA’s database example: high impact times low likelihood gives a medium risk of 3.',
        [you({ state: 'active' }), ...archNodes({ mysql: { state: 'slow', badge: 'impact 3 × likely 1 = 3' } })],
        [...archEdges({ 'a-my': { active: true } }), edge('y-my', 'you', 'mysql', { label: 'rate it', active: true })],
        [packet('y-my'), packet('a-my', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'lone-blind-spot',
      short: 'Lone blind spot',
      kind: 'break',
      title: 'Rating risk alone misses what you don’t know',
      body: [
        'You rate every box yourself and present a clean risk report. But FoSA says no architect can work out a system’s overall risk alone. One person can overlook a risk area, and very few people know every part of a system.',
        'In FoSA’s example, one participant knew from experience that the push servers kept going down under high load. Nobody else had flagged them at all. Without that person in the room, the risk would have stayed hidden, probably until production.',
      ],
      metrics: [metric('seen', 'Risks you spotted alone', '2 of 5')],
      facts: ['f18', 'f33'],
      scene: scene(
        'Rated alone, the push servers look fine, but they actually fail under high load. The counts are illustrative.',
        [you({ state: 'active', badge: 'all good?' }), ...archNodes({ push: { state: 'failed', badge: 'falls over under load' } })],
        [...archEdges({ 'a-pu': { broken: true, style: 'error' } })],
        [packet('a-pu', { style: 'error', dropAt: 0.6, count: 2 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'risk-storming',
      short: 'Risk storming',
      kind: 'technique',
      title: 'Risk storming: identify alone, agree together, then mitigate',
      body: [
        '**Identify.** Each participant gets the diagram and one risk dimension (say, availability) in advance and rates risks **alone**, so nobody sways anyone else. **Agree.** Everyone puts their notes on the diagram and discusses where they differ. In FoSA’s example, one person rated the load balancer high (6) because if it fails the whole system is unreachable. The others pointed out that failure is unlikely, and the group settled on medium (3).',
        'Another participant rated Redis a 9 only because they did not know what Redis was. FoSA’s rule: give unproven or unknown technology the top rating, 9. That is also why it pays to include developers. **Mitigate** comes last.',
      ],
      callouts: [
        callout('good-to-know', 'One dimension at a time', 'Whenever possible, restrict each risk storm to a single dimension, so people stay focused and don’t mix up different risks on the same box.', ['f21']),
      ],
      whatChanged: ['+ Independent ratings', '+ Group consensus'],
      metrics: [
        metric('elb', 'Load balancer (agreed)', '3', ['f22']),
        metric('unknown', 'Unknown tech rating', '9', ['f23'], true),
      ],
      facts: ['f19', 'f20', 'f21', 'f22', 'f23', 'f33', 'f34'],
      scene: scene(
        'FoSA’s consensus example on a simplified diagram: ratings from several people land on the diagram and the group agrees on each one.',
        [
          node('p1', 'user', 'Participant A', 0, 1, { tag: 'ELB: 3' }),
          node('p2', 'user', 'Participant B', 0, 4, { tag: 'ELB: 6' }),
          node('p3', 'user', 'Developer', 0, 7, { tag: 'Redis: 9 (unknown)' }),
          ...archNodes({ elb: { state: 'active', badge: 'agreed: 3' }, redis: { state: 'slow', badge: '9 → explain Redis' }, push: { badge: '9: fails under load' } }),
        ],
        [...archEdges(), edge('p1-e', 'p1', 'elb', { active: true }), edge('p2-e', 'p2', 'elb', { active: true }), edge('p3-r', 'p3', 'redis', { active: true })],
        [packet('p1-e'), packet('p2-e', { delayMs: 300 }), packet('p3-r', { delayMs: 600 })],
        ['request'],
      ),
    }),
    step({
      id: 'mitigate-with-numbers',
      short: 'Mitigate, with numbers',
      kind: 'technique',
      title: 'Mitigation costs money, so negotiate with numbers',
      body: [
        'Fixing a risk usually changes the architecture and usually costs extra, so key stakeholders typically decide whether the cost is worth it. In FoSA’s example, clustering the database and splitting it apart would cost **$20,000**. The business owner said no. The architect offered to just split the database in two, for **$8,000**, which still mitigated most of the risk. The owner agreed.',
        'Concrete numbers make that conversation possible. Google’s SRE Workbook calls this skill turning a whiteboard design into concrete resource estimates, and says that without it, designs easily fail to translate into the real world. Sound reasoning and assumptions matter more than exact final values.',
      ],
      callouts: [
        callout('key-idea', 'Four questions for any design', 'From the SRE Workbook (NALSD): Is it possible without magic? Can we do better or simpler? Is it feasible within budget and time? Is it resilient to inevitable disruptions?', ['f31']),
      ],
      whatChanged: ['+ Priced mitigation options'],
      metrics: [
        metric('full', 'Cluster + split', '$20,000', ['f25']),
        metric('cheap', 'Split only', '$8,000', ['f25'], true),
      ],
      facts: ['f24', 'f25', 'f29', 'f30', 'f31'],
      scene: scene(
        'FoSA’s mitigation example: splitting the database in two mitigates most of the risk at a lower price.',
        [
          node('owner', 'user', 'Business owner', 0, 1, { tag: '$20k? too much' }),
          you({ state: 'active', tag: 'offers $8k option' }),
          elb(), app({ state: 'active' }),
          node('db1', 'database', 'DB part 1', 9, 2, { state: 'new' }),
          node('db2', 'database', 'DB part 2', 9, 6, { state: 'new' }),
        ],
        [
          edge('e-a', 'elb', 'app'),
          edge('a-d1', 'app', 'db1', { active: true }),
          edge('a-d2', 'app', 'db2', { active: true }),
          edge('y-o', 'you', 'owner', { label: '$8,000, most risk gone', style: 'handshake', bidirectional: true, active: true }),
        ],
        [packet('y-o', { style: 'handshake' }), packet('a-d1', { delayMs: 900 }), packet('a-d2', { delayMs: 900 })],
        ['request', 'handshake'],
      ),
    }),
    step({
      id: 'nurse-case',
      short: 'Case: a risk storm',
      kind: 'case',
      title: 'Case: an elasticity risk storm changes the design',
      body: [
        'FoSA describes a call center where nurses and self-service patients use a third-party diagnostics engine. That engine handles only about **500 requests per second**. In an elasticity risk storm, everyone rated its interface high (9): outbreaks and flu season would swamp it.',
        'The fix: add queues in front of the diagnostics interface as a back-pressure point, with a separate, higher-priority channel for nurses. Then add a new outbreak cache service that answers outbreak and flu questions. Requests it can answer bypass the diagnostics interface entirely. FoSA also says risk storming isn’t one-off. Teams typically repeat it after a major feature or at the end of each iteration.',
      ],
      whatChanged: ['+ Priority queues', '+ Outbreak cache'],
      metrics: [metric('engine', 'Diagnostics engine limit', '~500 req/s', ['f26'], true)],
      facts: ['f26', 'f27'],
      scene: scene(
        'FoSA’s nurse diagnostics example: queues with a nurse priority channel feed the diagnostics interface, and the outbreak cache service answers outbreak questions so they bypass it.',
        [
          node('nurse', 'user', 'Nurses', 0, 2, { tag: 'priority' }),
          node('self', 'user', 'Self-service', 0, 6),
          node('gw', 'gateway', 'API gateway', 3, 4),
          node('qn', 'queue', 'Nurse queue', 6, 2, { state: 'new' }),
          node('qs', 'queue', 'Self-service queue', 6, 6, { state: 'new' }),
          node('cache', 'cache', 'Outbreak cache service', 9, 7, { state: 'new', sub: 'outbreak + flu questions' }),
          node('iface', 'gateway', 'Diagnostics interface', 9, 3, { state: 'slow', badge: '~500 req/s' }),
          node('diag', 'service', 'Diagnostics engine', 12, 3, { sub: 'third party' }),
        ],
        [
          edge('n-g', 'nurse', 'gw', { active: true }),
          edge('s-g', 'self', 'gw', { active: true }),
          edge('g-qn', 'gw', 'qn', { active: true }),
          edge('g-qs', 'gw', 'qs', { active: true }),
          edge('qn-i', 'qn', 'iface', { active: true }),
          edge('qs-i', 'qs', 'iface'),
          edge('i-d', 'iface', 'diag', { active: true }),
          edge('g-c', 'gw', 'cache', { label: 'outbreak questions', active: true }),
        ],
        [packet('n-g'), packet('s-g', { delayMs: 200 }), packet('g-qn', { delayMs: 900 }), packet('g-c', { delayMs: 900 }), packet('qn-i', { delayMs: 1800 }), packet('i-d', { delayMs: 2700 })],
        ['request'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'Trade-offs',
      kind: 'tradeoff',
      title: 'The trade-offs of presenting well',
      body: [
        '**Breadth vs depth.** Covering every step shows judgment, but you then have less time to go deep. SDI1 says to give the high-level design first, then drill down into the most critical parts, and to keep an eye on the clock.',
        '**Honesty vs polish.** Never say your design is perfect. Naming the bottlenecks, error cases, operational issues and the next scale step can feel like admitting weakness, but SDI1 calls it a chance to show critical thinking. Mitigations usually cost money, which is why stakeholders weigh the cost against the risk. And expect to iterate: in the SRE Workbook’s approach, each design round is examined for strengths and weaknesses, and that either feeds the next round or shows the design is good enough.',
      ],
      facts: ['f6', 'f7', 'f8', 'f24', 'f32'],
      scene: scene(
        'The final design with its known risks labelled openly. The labels are illustrative.',
        [reviewer({ state: 'active', tag: 'convinced' }), you({ state: 'active' }), ...archNodes({ elb: { badge: 'risk 3' }, mysql: { badge: 'risk 3, split later' }, push: { badge: 'bottleneck: next fix' } })],
        [...archEdges(), edge('y-r', 'you', 'rev', { label: 'known limits', active: true })],
        [packet('y-r')],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: tell the story, own the risks',
      body: [
        'Present a design as a process: clarify the requirements, sketch the key components and check them against the scale (this lesson’s rule of thumb: each box should trace back to a need), dive into the critical parts, and wrap up by naming the bottlenecks yourself. Always say why, and always say what it costs.',
        'Rate risks with impact × likelihood, find them together in a risk storm, and price the mitigations so stakeholders can decide. That brings this course to a close. Start with one request to one server, design all the way to a stock exchange, and keep asking “why?” at every step.',
      ],
      whatChanged: ['Four-step story', 'Why + trade-off', 'Risk matrix + risk storm'],
      facts: ['f3', 'f4', 'f6', 'f7', 'f10', 'f11', 'f13', 'f20', 'f24', 'f34', 'f35'],
      scene: scene(
        'You and a reviewer agree on the design and its rated risks: the agreed ratings from FoSA’s example (load balancer 3, MySQL 3, MongoDB logging 2) on a simplified diagram.',
        [reviewer({ state: 'active', tag: 'agrees' }), you({ state: 'active' }), ...archNodes({ elb: { state: 'active', badge: '3' }, app: { state: 'active' }, mysql: { state: 'active', badge: '3' }, mongo: { badge: '2' } })],
        [...archEdges({ 'e-a': { active: true }, 'a-my': { active: true } }), edge('y-r', 'you', 'rev', { style: 'handshake', bidirectional: true, active: true })],
        [packet('e-a'), packet('a-my', { delayMs: 900 }), packet('y-r', { style: 'handshake', delayMs: 1800 })],
        ['request', 'handshake'],
      ),
    }),
  ],
  wwh: {
    why: [
      'SDI1 says the design process (your reasoning, how you defend choices and take feedback) matters more than the final design.',
      'Every choice is a trade-off, and a diagram alone shows how a system works but not why it was built that way.',
    ],
    when: [
      'Whenever you present a design: interviews, design reviews, architecture proposals to stakeholders.',
      'Risk storming: continually, typically after a major feature is added or at the end of each iteration.',
    ],
    whenNot: [
      'Do not dive into one component’s details at the start; give the high-level design first.',
      'Do not mix several risk dimensions in one risk storm when you can avoid it; it causes confusion.',
    ],
    how: [
      'Clarify requirements and write down assumptions, sketch key components, check them with estimates and use cases, then deep dive on the critical parts.',
      'State the reason and the cost of every choice, and offer alternatives where possible.',
      'Rate risks as impact × likelihood (1–9), filter the assessment to the meeting’s purpose (for example, only the high risks), and show their direction clearly.',
      'Run risk storms (individual identification, group consensus, mitigation) and price mitigation options for stakeholders.',
    ],
    tradeoffs: [
      'Breadth across all steps vs depth on one component: manage the clock and go deep where it matters most.',
      'Naming weaknesses openly vs appearing polished: SDI1 says pointing out improvements shows critical thinking.',
      'Mitigation reduces risk but usually adds cost, so stakeholders weigh one against the other.',
    ],
    facts: ['f1', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f10', 'f11', 'f13', 'f16', 'f17', 'f20', 'f21', 'f24', 'f27'],
  },
  quiz: [
    {
      q: 'Using FoSA’s risk matrix, a component has high impact (3) if it fails but low likelihood (1) of failing. What is its rating?',
      options: ['1, low', '3, medium', '6, high', '9, high'],
      answer: 1,
      explain: 'Multiply impact by likelihood: 3 × 1 = 3, which falls in the 3–4 medium band.',
      facts: ['f13', 'f14'],
    },
    {
      q: 'During a risk storm, one participant rates the Redis cache 9 because they do not know what Redis is. What does FoSA recommend?',
      options: [
        'Ignore it, since only one person flagged it',
        'Average it with the others’ ratings',
        'Always give unproven or unknown technologies the highest rating, 9',
        'Remove that participant from the session',
      ],
      answer: 2,
      explain: 'For unproven or unknown technology, the risk matrix cannot be applied in that dimension, so FoSA assigns the highest rating, 9. It also shows why including developers is valuable.',
      facts: ['f23'],
    },
    {
      q: 'Why is the identification part of risk storming done individually?',
      options: [
        'It is faster than meeting',
        'So participants do not influence each other or draw attention away from areas of the architecture',
        'Because consensus is not needed',
        'So the architect can overrule everyone',
      ],
      answer: 1,
      explain: 'Identification is always noncollaborative so participants don’t influence each other; consensus and mitigation then happen together.',
      facts: ['f20'],
    },
  ],
  sources: [
    { id: 'f1', claim: "SDI1 says a system design interview simulates two co-workers collaborating on an ambiguous, open-ended problem with no perfect answer; the final design matters less than the design process, which lets you show design skill, defend your choices and respond to feedback constructively.", cite: "SDI1 p.42" },
    { id: 'f2', claim: "SDI1 says interviewers also look for red flags: over-engineering (delighting in design purity and ignoring trade-offs), narrow-mindedness and stubbornness.", cite: "SDI1 p.42" },
    { id: 'f3', claim: "SDI1 warns against answering quickly without thinking: answering without a thorough understanding of the requirements is a huge red flag, so slow down, ask questions to clarify requirements and assumptions, and write down any assumptions you are asked to make.", cite: "SDI1 p.43" },
    { id: 'f4', claim: "In step 2, SDI1 advises proposing an initial blueprint and asking for feedback, treating the interviewer as a teammate, drawing box diagrams with key components (clients, APIs, web servers, data stores, cache, CDN, message queue, etc.), and checking the blueprint against the scale with back-of-the-envelope calculations.", cite: "SDI1 p.44" },
    { id: 'f5', claim: "SDI1 suggests walking through a few concrete use cases if possible, which helps frame the high-level design and can uncover edge cases not yet considered.", cite: "SDI1 p.44" },
    { id: 'f6', claim: "In the deep dive, SDI1 says to work with the interviewer to identify and prioritize components, and warns that time management is essential because it is easy to get carried away with minute details that do not demonstrate your abilities.", cite: "SDI1 pp.46–47" },
    { id: 'f7', claim: "For the wrap-up, SDI1 suggests identifying bottlenecks and potential improvements (never say your design is perfect; SDI1 calls this a great opportunity to show critical thinking), giving a recap, discussing error cases, operational issues such as monitoring and rollout, the next scale curve (for example from 1 million to 10 million users), and other refinements.", cite: "SDI1 p.49" },
    { id: 'f8', claim: "SDI1's dos include always asking for clarification, suggesting multiple approaches if possible, designing the most critical components first, and communicating what you are thinking; its don'ts include going into too much detail on one component at the beginning (give the high-level design first, then drill down) and thinking in silence.", cite: "SDI1 p.50" },
    { id: 'f9', claim: "SDI1 gives a very rough time guide for a 45-minute session: step 1 about 3–10 minutes, step 2 about 10–15, step 3 about 10–25, and the wrap-up about 3–5, while noting the actual split depends on the problem's scope.", cite: "SDI1 p.50" },
    { id: 'f10', claim: "FoSA's First Law of Software Architecture is that everything in software architecture is a trade-off; if an architect thinks they have found something that is not a trade-off, more likely they just have not identified the trade-off yet.", cite: "FoSA pp.17–18" },
    { id: 'f11', claim: "FoSA's Second Law is that why is more important than how: from the topology diagrams kept from workshop exercises, the authors could see how a team solved a problem but not why they made particular choices.", cite: "FoSA p.18" },
    { id: 'f12', claim: "FoSA says every architecture has risk (for example availability, scalability or data integrity), and that analyzing architecture risk continually lets the architect find deficiencies and take corrective action.", cite: "FoSA p.236" },
    { id: 'f13', claim: "FoSA's risk matrix rates the overall impact of a risk and its likelihood each as low (1), medium (2) or high (3) and multiplies them; 1–2 is low risk, 3–4 is medium and 6–9 is high.", cite: "FoSA p.236" },
    { id: 'f14', claim: "In FoSA's example, a central database outage has high impact, but it runs on highly available clustered servers so its likelihood is low, giving an overall rating of 3 (medium); FoSA's tip is to consider impact first and likelihood second.", cite: "FoSA p.237" },
    { id: 'f15', claim: "A risk assessment is a summarized report of the overall risk of an architecture against meaningful criteria, typically rating each criterion (such as availability or data integrity) for each service or domain area, with totals that can be tracked over time.", cite: "FoSA p.237" },
    { id: 'f16', claim: "FoSA says the full risk assessment is rarely presented as is; filtering shows a particular message within a given context. For example, in a meeting held to present the high-risk areas, filtering to show only those areas improves the signal-to-noise ratio and gives a clear picture of the system's state.", cite: "FoSA p.238" },
    { id: 'f17', claim: "FoSA says a risk assessment is only a snapshot, and up or down arrows for direction are ambiguous (in the authors' experience almost half of people read an up arrow as worse and almost half as better), so they use a plus or minus sign next to the rating (in their example, minus means getting worse, plus means improving, and no sign means stable), or an arrow with the number the risk is trending toward.", cite: "FoSA pp.238–239" },
    { id: 'f18', claim: "FoSA says no architect can single-handedly determine a system's overall risk, because one architect might miss a risk area and very few know every part of the system; risk storming is a collaborative exercise to find architectural risk within a specific dimension.", cite: "FoSA p.240" },
    { id: 'f19', claim: "FoSA lists common risk dimensions such as unproven technology, performance, scalability, availability (including transitive dependencies), data loss, single points of failure and security, and recommends including senior developers and tech leads as well as architects.", cite: "FoSA p.240" },
    { id: 'f20', claim: "Risk storming has three activities: identification is always individual and noncollaborative, so participants don't influence each other, while consensus and mitigation are collaborative; an up-to-date architecture diagram is used throughout.", cite: "FoSA pp.240–241" },
    { id: 'f21', claim: "In identification, participants receive the architecture diagram and the dimension in advance, rate risks with the risk matrix, and write the numbers on colored notes; FoSA's tip is to restrict each risk storming effort to a single dimension whenever possible.", cite: "FoSA pp.241–242" },
    { id: 'f22', claim: "In FoSA's consensus example, two participants rated an Elastic Load Balancer as medium (3) and one as high (6) because its failure would make the whole system unreachable; after discussion about the low likelihood, the group agreed on medium (3).", cite: "FoSA pp.243–244" },
    { id: 'f23', claim: "In the same example one participant rated a Redis cache high (9) only because they did not know what Redis was; FoSA's tip is to always give unproven or unknown technologies the highest rating (9) because the risk matrix cannot be used for this dimension, and says this shows why bringing developers in is valuable.", cite: "FoSA p.244" },
    { id: 'f24', claim: "Mitigation usually changes or enhances the architecture and usually incurs additional cost, so key stakeholders typically decide whether the cost outweighs the risk.", cite: "FoSA p.245" },
    { id: 'f25', claim: "In FoSA's mitigation example, clustering a database and splitting it into separate databases would cost $20,000; the business owner found that too high, and the architect proposed only splitting the database into two, for $8,000, while still mitigating most of the risk, which the stakeholder accepted.", cite: "FoSA pp.245–246" },
    { id: 'f26', claim: "In FoSA's nurse diagnostics example, an elasticity risk storm rated the third-party diagnostics engine interface high (9) because it handles only about 500 requests per second; the team added queues between the API gateway and the diagnostics engine interface (two channels, with higher priority for nurses) and a new Diagnostics Outbreak Cache Server that handles outbreak and flu-related questions, so those calls never have to reach the diagnostics engine interface.", cite: "FoSA pp.246, 249–250" },
    { id: 'f27', claim: "FoSA says risk storming is not a one-time process but continuous through the life of a system, typically repeated on some dimension after a major feature is added or at the end of every iteration.", cite: "FoSA p.251" },
    { id: 'f28', claim: "FoSA's parting advice says there are no right or wrong answers in architecture, only trade-offs, and that keeping only how a team solved a problem is half the story because the why contains the trade-offs they considered.", cite: "FoSA p.258" },
    { id: 'f29', claim: "SREW says people designing distributed systems need to practice turning a whiteboard design into concrete estimates of resources at multiple steps, because without that rigor it is too tempting to create systems that don't translate into the real world.", cite: "SREW ch \"Introducing Non-Abstract Large System Design\" § Why \"Non-Abstract\"?" },
    { id: 'f30', claim: "SREW says that in NALSD exercises, sound reasoning and assumption making matter more than any final values, and that perfect assumptions are not required.", cite: "SREW ch \"Introducing Non-Abstract Large System Design\" § Why \"Non-Abstract\"?" },
    { id: 'f31', claim: "SREW's NALSD design process asks four key questions of each iteration: is it possible (can we build it without \"magic\"), can we do better (is it as simple as we can reasonably make it), is it feasible (does it fit practical constraints such as budget and time), and is it resilient (will it survive occasional but inevitable disruptions).", cite: "SREW ch \"Introducing Non-Abstract Large System Design\" § Conclusion" },
    { id: 'f32', claim: "SREW describes NALSD as iterative: each iteration defines a potential design and examines its strengths and weaknesses, and that analysis either feeds the next iteration or shows the design is good enough to recommend.", cite: "SREW ch \"Introducing Non-Abstract Large System Design\" § Design Process" },
    { id: 'f33', claim: "In FoSA's consensus example, one participant rated the Push Expansion Servers high (9) while nobody else saw any risk there, because they had bad experiences with those servers continually going down under high load; FoSA says without that participant no one would have seen the risk until well into production.", cite: "FoSA p.244" },
    { id: 'f34', claim: "FoSA's risk storming example architecture has an Elastic Load Balancer in front of EC2 instances running web servers (Nginx) and application services; the services call a MySQL database, a Redis cache, a MongoDB logging database and the Push Expansion Servers, which in turn also interface with MySQL, Redis and MongoDB.", cite: "FoSA p.240" },
    { id: 'f35', claim: "In FoSA's risk storming example, initial identification gave the Elastic Load Balancer 3, 3 and 6, the Push Expansion Servers 9 (one participant), MySQL 3 (all three participants), Redis 9 (one participant) and MongoDB logging 2 (all three); the MySQL and MongoDB ratings needed no further discussion because everyone agreed.", cite: "FoSA pp.243–244" },
  ],
}

export default lesson
