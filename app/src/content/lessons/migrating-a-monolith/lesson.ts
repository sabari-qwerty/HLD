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

// The shop and its Wishlist feature follow BM's MusicCorp wishlist example (f16); the rest of the scenario is illustrative.
const users = (extra: Partial<DNode> = {}) => node('users', 'user', 'Shoppers', 1, 4, { state: 'active', ...extra })
const mono = (extra: Partial<DNode> = {}) => node('mono', 'server', 'Shop monolith', 6, 4, { sub: 'catalog · orders · wishlist', ...extra })
const monoDb = (extra: Partial<DNode> = {}) => node('mdb', 'database', 'Monolith DB', 11, 4, extra)
const proxy = (extra: Partial<DNode> = {}) => node('proxy', 'gateway', 'Routing proxy', 4, 4, { state: 'active', sub: 'intercepts calls', ...extra })
const monoRight = (extra: Partial<DNode> = {}) => node('mono', 'server', 'Shop monolith', 8, 6, { sub: 'everything else', ...extra })
const wish = (extra: Partial<DNode> = {}) => node('wish', 'service', 'Wishlist service', 8, 1, { ...extra })

const lesson: Lesson = {
  num: 76,
  slug: 'migrating-a-monolith',
  title: 'Migrating a monolith: the strangler fig',
  summary: 'Skip the big-bang rewrite: put a proxy in front of the monolith, move one slice of functionality at a time, check it with toggles and parallel runs, and know when to stop.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['service-based-microservices', 'api-gateway-service-mesh'],
  learn: [
    'Why to start from a goal, not “microservices”',
    'Why big-bang rewrites so often fail',
    'The strangler fig: intercept, redirect, repeat',
    'Feature toggles and parallel runs for safe cutovers',
    'Code first or data first, and when to stop',
  ],
  steps: [
    step({
      id: 'goal-first',
      short: 'Start from a goal',
      kind: 'problem',
      title: 'The monolith hurts. What do you actually want?',
      body: [
        'Your shop is one big application with one database. Teams want to ship faster, and the busy season strains it.',
        'Newman’s first rule: microservices are not the goal. If the goal is handling more load, running a few more copies of the monolith behind a load balancer may work much better than a long decomposition. Migrate only if easier options won’t get you there.',
      ],
      callouts: [
        callout('key-idea', 'Goal decides the first slice', 'To scale, look at the code that limits load. To ship faster, look at the code that changes most often.', ['f12']),
      ],
      facts: ['f1', 'f2', 'f12'],
      scene: scene(
        'Shoppers use a single shop monolith backed by one database. The shop is illustrative.',
        [users(), mono({ state: 'slow' }), monoDb()],
        [edge('u-m', 'users', 'mono', { active: true }), edge('m-db', 'mono', 'mdb', { active: true })],
        [packet('u-m'), packet('m-db', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'big-bang',
      short: 'Big-bang rewrite',
      kind: 'naive',
      title: 'First try: rewrite it all, then switch over',
      body: [
        'The tempting plan: we know what the old system does, so build a new one that does exactly the same in better technology. On launch day, flip all traffic across.',
        'Until then, the old system keeps serving users and the new one serves no one.',
      ],
      whatChanged: ['+ New system, built on the side'],
      metrics: [metric('value', 'Users on new system', '0%')],
      facts: ['f5'],
      scene: scene(
        'All traffic still goes to the monolith while a separate new system is built with no users.',
        [users(), mono({ state: 'active' }), monoDb(), node('new', 'server', 'New system', 6, 1, { state: 'new', badge: 'not live yet' })],
        [edge('u-m', 'users', 'mono', { active: true }), edge('m-db', 'mono', 'mdb', { active: true }), edge('u-n', 'users', 'new', { broken: true, label: 'launch day?' })],
        [packet('u-m'), packet('m-db', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'rewrite-fails',
      short: 'Never catches up',
      kind: 'break',
      title: 'The rewrite keeps slipping',
      body: [
        'Replacing a serious system takes a long time, and users can’t wait for new features, so the old system keeps changing. Its exact behavior is hard to pin down, and much of it isn’t really wanted, so copying it wastes effort.',
        'Fowler says this simple-sounding plan has gone down in flames most of the time in his colleagues’ experience. As he put it: “If you do a big-bang rewrite, the only thing you’re guaranteed of is a big bang.”',
      ],
      facts: ['f3', 'f5'],
      scene: scene(
        'All traffic still goes to the changing monolith, and the planned cutover to the new system keeps slipping.',
        [users(), mono({ state: 'active', badge: 'still changing' }), monoDb(), node('new', 'server', 'New system', 6, 1, { state: 'slow', badge: 'behind again' })],
        [edge('u-m', 'users', 'mono', { active: true }), edge('m-db', 'mono', 'mdb', { active: true }), edge('u-n', 'users', 'new', { broken: true, label: 'cutover postponed' })],
        [packet('u-m'), packet('m-db', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'strangler',
      short: 'Wrap and redirect',
      kind: 'technique',
      title: 'The strangler fig: wrap the old system',
      body: [
        'Fowler named it after a vine that grows on a host tree until it can stand on its own. Put a **proxy** in front of the monolith and intercept the incoming calls at the interface you are migrating.',
        'If a feature now lives in a new service, the proxy sends the call there. Otherwise, the call goes on to the monolith as before. This can often be done without changing the monolith at all; it doesn’t know it has been wrapped.',
      ],
      whatChanged: ['+ Routing proxy', '+ Wishlist service', '/wishlist → new service'],
      metrics: [metric('moved', 'Features moved', '1 of 3')],
      facts: ['f6', 'f7', 'f8', 'f9'],
      scene: scene(
        'The proxy sends wishlist calls to the new service and everything else to the untouched monolith.',
        [users(), proxy(), wish({ state: 'new' }), monoRight({ state: 'active' }), monoDb({ x: 11, y: 6 })],
        [
          edge('u-p', 'users', 'proxy', { active: true }),
          edge('p-w', 'proxy', 'wish', { active: true, label: '/wishlist' }),
          edge('p-m', 'proxy', 'mono', { active: true, label: 'everything else' }),
          edge('m-db', 'mono', 'mdb', { active: true }),
        ],
        [packet('u-p'), packet('p-w', { delayMs: 900 }), packet('u-p', { delayMs: 1400 }), packet('p-m', { delayMs: 2300 })],
        ['request'],
      ),
    }),
    step({
      id: 'first-slice',
      short: 'Pick a seam',
      kind: 'technique',
      title: 'Move one small slice at a time',
      body: [
        'Identify a **seam**, or introduce one where none exists, so one piece can be cut away from the rest. Small pieces mean less risk each time, and the business can get value from each one early.',
        'Weigh benefit against ease. Newman advises that the first couple of services lean toward the easy end, for quick wins and momentum. Each step is small, so a step back is small too.',
      ],
      callouts: [
        callout('warning', 'Not too early', 'In Newman’s Snap CI example, a team split too soon, got the boundaries wrong, merged back into a monolith, and split again a year later with more stable boundaries.', ['f26']),
      ],
      facts: ['f4', 'f10', 'f12', 'f26'],
      scene: scene(
        'The proxy now routes two features to new services, while the monolith keeps the rest. The order of features is illustrative.',
        [
          users(),
          proxy(),
          wish({ state: 'active' }),
          node('cat', 'service', 'Catalog service', 11, 1, { state: 'new' }),
          monoRight({ state: 'active', sub: 'orders' }),
        ],
        [
          edge('u-p', 'users', 'proxy', { active: true }),
          edge('p-w', 'proxy', 'wish', { active: true }),
          edge('p-c', 'proxy', 'cat', { active: true, label: '/catalog' }),
          edge('p-m', 'proxy', 'mono', { active: true }),
        ],
        [packet('u-p'), packet('p-c', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'toggle-parallel',
      short: 'Toggle and compare',
      kind: 'technique',
      title: 'Switch safely: feature toggles and parallel runs',
      body: [
        'Keep the old code in the monolith during the move. A **feature toggle** in the proxy switches a feature between the monolith’s implementation and the new service’s.',
        'For critical features, try a **parallel run**: send the same request to both and compare the results. One side, typically the existing one, stays the source of truth. A read like `GET /wishlist` is easy to mirror; for writes, suppress or isolate the candidate’s side effects so you don’t send a customer two order updates or pay an invoice twice.',
      ],
      whatChanged: ['+ Toggle in proxy', '+ Parallel run: compare results'],
      facts: ['f14', 'f15'],
      scene: scene(
        'The proxy sends the same GET /wishlist read to both the monolith and the new service and compares the answers; the monolith’s answer is returned.',
        [
          users(),
          proxy({ sub: 'toggle · compare' }),
          wish({ state: 'active', tag: 'candidate' }),
          monoRight({ state: 'active', tag: 'source of truth' }),
        ],
        [
          edge('u-p', 'users', 'proxy', { active: true, bidirectional: true, label: 'GET /wishlist' }),
          edge('p-w', 'proxy', 'wish', { active: true, bidirectional: true }),
          edge('p-m', 'proxy', 'mono', { active: true, bidirectional: true }),
        ],
        [
          packet('u-p'),
          packet('p-w', { delayMs: 900 }),
          packet('p-m', { delayMs: 900 }),
          packet('p-w', { style: 'response', reverse: true, delayMs: 1800 }),
          packet('p-m', { style: 'response', reverse: true, delayMs: 1800 }),
          packet('u-p', { style: 'response', reverse: true, delayMs: 2700 }),
        ],
      ),
    }),
    step({
      id: 'data-left-behind',
      short: 'The data stays behind',
      kind: 'tradeoff',
      title: 'The code moved. The data did not.',
      body: [
        'Moving the code first and leaving its tables in the monolith’s database tends to be the most common first step. Code tends to be easier to extract than data, and it tends to pay off sooner. But you are not done until the data moves too, so sketch how before you start.',
        'Moving the data first is rarer. It is useful when you are unsure the data can be separated cleanly: it tests that early, and forces you to face the possible loss of database-enforced integrity and of transactions across the split stores up front. Once databases are split, joins often move into service code and are unlikely to be as fast.',
      ],
      callouts: [
        callout('good-to-know', 'Moving data live', 'UDS sketches a no-downtime move: write to both stores while still reading from the old one, backfill the new one with data created before the dual writes began, then switch reads and writes over. A model checker can still find flaws, such as a crash between the two writes leaving the stores inconsistent.', ['f24']),
      ],
      facts: ['f16', 'f17', 'f18', 'f24'],
      scene: scene(
        'The new wishlist service still reads its tables from the monolith’s database.',
        [
          users(),
          proxy(),
          wish({ state: 'active' }),
          monoRight({ state: 'active' }),
          monoDb({ x: 11, y: 4, badge: 'wishlist tables still here', state: 'slow' }),
        ],
        [
          edge('u-p', 'users', 'proxy', { active: true }),
          edge('p-w', 'proxy', 'wish', { active: true }),
          edge('p-m', 'proxy', 'mono'),
          edge('w-db', 'wish', 'mdb', { active: true, label: 'shared DB' }),
          edge('m-db', 'mono', 'mdb', { active: true }),
        ],
        [packet('u-p'), packet('p-w', { delayMs: 900 }), packet('w-db', { delayMs: 1800 }), packet('m-db', { delayMs: 1800 })],
        ['request'],
      ),
    }),
    step({
      id: 'advertcorp',
      short: 'The proxy is critical',
      kind: 'case',
      title: 'Case: AdvertCorp’s proxy sat on every ad call',
      body: [
        'Newman’s team moved ad types into a new system with a strangler fig. The new system intercepted every ad call and diverted ad types not yet migrated to the old services, which made the transition transparent to end customers.',
        'Then one slow legacy ad service caused a cascading failure that took the whole site down. The fixes were correct timeouts, bulkheads with separate connection pools, and a circuit breaker. In another incident, a proxy bug let a legacy “Expires: Never” header through, and those pages got stuck in browser caches until the URLs were changed.',
      ],
      callouts: [
        callout('warning', 'Wrapping makes you responsible', 'Once every ad call passes through your proxy, a failing legacy system behind it can take you down. Treat it as a critical, protected dependency.', ['f20']),
      ],
      facts: ['f19', 'f20', 'f21'],
      scene: scene(
        'A slow legacy service behind the new system backs up the proxy, and the whole site fails.',
        [
          users({ state: 'failed' }),
          node('proxy', 'gateway', 'New ad system', 4, 4, { state: 'failed', sub: 'proxies old ad types', badge: 'threads exhausted' }),
          node('newads', 'service', 'Migrated ads', 8, 1, { state: 'active' }),
          node('old', 'server', 'Legacy ad service', 8, 7, { state: 'slow', badge: 'very slow' }),
        ],
        [
          edge('u-p', 'users', 'proxy', { style: 'error', active: true }),
          edge('p-n', 'proxy', 'newads'),
          edge('p-o', 'proxy', 'old', { style: 'error', active: true, label: 'waiting…' }),
        ],
        [packet('p-o', { style: 'error', count: 3, durationMs: 1600 }), packet('u-p', { style: 'error', delayMs: 600, dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'when-to-stop',
      short: 'Knowing when to stop',
      kind: 'tradeoff',
      title: 'Pay for the scaffolding, and know when to stop',
      body: [
        'Letting old and new run together needs **transitional architecture**: the proxy, toggles and comparison code that goes away once the modernization is complete. Fowler says the lower risk and earlier value outweigh that cost.',
        'You may not need to finish. Newman says it is common for the monolith to remain, often diminished. A load goal might be met by moving out the 10% of functionality that is the bottleneck. If you stop with both sides still live, keep the shared routing for as long as both implementations need it. DDIA makes a related point about read views derived from an event log: building a new view and running it alongside the old is often easier than a complicated schema migration, and you can shut the old one down once it is no longer needed.',
      ],
      metrics: [metric('left', 'Left in monolith (example)', '90%', ['f13'])],
      facts: ['f11', 'f13', 'f23'],
      scene: scene(
        'The proxy sends the bottleneck feature to a new service, while the rest stays in a smaller monolith.',
        [
          users(),
          proxy({ tag: 'needed while both run' }),
          node('hot', 'service', 'Search service', 8, 1, { state: 'active', tag: 'was the bottleneck' }),
          monoRight({ state: 'active', sub: 'the other 90% of features' }),
        ],
        [
          edge('u-p', 'users', 'proxy', { active: true }),
          edge('p-h', 'proxy', 'hot', { active: true }),
          edge('p-m', 'proxy', 'mono', { active: true }),
        ],
        [packet('u-p'), packet('p-h', { delayMs: 900 }), packet('p-m', { delayMs: 1200 })],
        ['request'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Grow the new system around the old one',
      body: [
        'Start from a goal and try simpler options first. Skip the big-bang rewrite. Put a proxy in front, move one seam at a time, and redirect calls as each piece lands.',
        'Use toggles and parallel runs to switch safely. Plan for the data, protect the proxy, and stop when the goal is met. The monolith does not have to disappear.',
      ],
      facts: ['f1', 'f4', 'f7', 'f8', 'f13', 'f14', 'f15', 'f16', 'f20'],
      scene: scene(
        'Several features now run in new services behind the proxy, and a smaller monolith remains.',
        [
          users(),
          proxy(),
          wish({ state: 'active' }),
          node('cat', 'service', 'Catalog service', 11, 1, { state: 'active' }),
          monoRight({ state: 'dimmed', sub: 'what is left' }),
        ],
        [
          edge('u-p', 'users', 'proxy', { active: true }),
          edge('p-w', 'proxy', 'wish', { active: true }),
          edge('p-c', 'proxy', 'cat', { active: true }),
          edge('p-m', 'proxy', 'mono'),
        ],
        [packet('u-p'), packet('p-w', { delayMs: 900 }), packet('p-c', { delayMs: 1100 })],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Big-bang rewrites take a long time, struggle to copy existing behavior, and in Fowler’s colleagues’ experience have usually failed.',
      'Moving one piece at a time limits the damage of each mistake and delivers value early.',
    ],
    when: [
      'When you have a clear goal (scale, delivery speed) that easier options, like more copies of the monolith, cannot reach.',
      'When the domain is understood well enough to see stable boundaries.',
    ],
    whenNot: [
      'When “having microservices” is the only goal.',
      'When you are new to the domain; premature decomposition can be costly.',
    ],
    how: [
      'Put a proxy in front of the monolith; redirect calls for migrated features, pass the rest through.',
      'Pick the first slices for benefit and ease, identifying or introducing seams to cut along.',
      'Use a feature toggle in the proxy and, for critical paths, a parallel run against the existing code.',
      'Plan the data split too: code first is most common, data first derisks.',
    ],
    tradeoffs: [
      'You build transitional architecture that will be thrown away.',
      'The proxy sits on every intercepted call, so a slow legacy system behind it can cascade.',
      'Split databases can lose database-enforced integrity and transactions across the split stores, and joins often move into slower service code.',
    ],
    facts: ['f1', 'f2', 'f4', 'f5', 'f8', 'f11', 'f12', 'f14', 'f15', 'f16', 'f17', 'f18', 'f20', 'f26'],
  },
  quiz: [
    {
      q: 'In the strangler fig pattern, what happens to a call for a feature that has not been migrated yet?',
      options: [
        'It is rejected until the migration is done',
        'The proxy lets it continue to the monolith',
        'It is sent to both systems and the faster answer wins',
        'The new service rewrites the request',
      ],
      answer: 1,
      explain: 'The proxy redirects incoming calls only for migrated features. Everything else goes to the monolith as before, often with no changes to the monolith.',
      facts: ['f8', 'f9'],
    },
    {
      q: 'During a parallel run, which result do you usually return to the user?',
      options: [
        'The new service’s, because it is newer',
        'Both results merged',
        'The trusted one, typically the existing implementation',
        'Whichever arrives first',
      ],
      answer: 2,
      explain: 'One implementation is the source of truth, typically the existing one. The other is only compared, and you must not apply side effects like payments twice.',
      facts: ['f15'],
    },
    {
      q: 'Your goal is handling more load. What does Newman suggest checking before splitting the monolith?',
      options: [
        'Whether a few more copies of the monolith behind a load balancer would be enough',
        'Whether the team knows Kubernetes',
        'Whether the database supports sharding',
        'Nothing; split the largest module first',
      ],
      answer: 0,
      explain: 'Microservices are not the goal. Running more copies of the existing system may scale it more effectively than a long decomposition.',
      facts: ['f1', 'f2'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Newman says microservices are not the goal; you should consider migrating only if you can't find an easier way to reach your end goal with the current architecture.", cite: "BM p.101" },
    { id: 'f2', claim: "Microservices can help you scale, but alternatives should often be looked at first; running a few more copies of the existing monolith behind a load balancer may scale it much more effectively than a complex, lengthy decomposition.", cite: "BM p.101" },
    { id: 'f3', claim: "Newman quotes Martin Fowler: \"If you do a big-bang rewrite, the only thing you're guaranteed of is a big bang.\"", cite: "BM p.102" },
    { id: 'f4', claim: "Newman strongly advises chipping away at the monolith a bit at a time; an incremental approach helps you learn as you go, limits the impact of getting something wrong, and unlocks value one service at a time instead of waiting for a big-bang deployment; if a small step turns out to be a step backward, it was only a small one.", cite: "BM p.102" },
    { id: 'f5', claim: "Fowler says that building a replacement that does exactly what the old system does has, in his colleagues' experience, gone down in flames most of the time: replacements take a long time, users can't wait for new features, existing behavior is hard to pin down, and much of it isn't really wanted.", cite: "Paper: Martin Fowler, \"Strangler Fig\" bliki article (martinfowler.com/bliki/StranglerFigApplication.html, 22 Aug 2024)" },
    { id: 'f6', claim: "Fowler named the pattern after strangler figs, vines that grow on a host tree until they root and reach the canopy, after which the host may die and leave the fig in its shape; he uses it for a gradual approach to legacy modernization.", cite: "Paper: Martin Fowler, \"Strangler Fig\" bliki article (martinfowler.com/bliki/StranglerFigApplication.html, 22 Aug 2024)" },
    { id: 'f7', claim: "The strangler fig pattern, a term coined by Martin Fowler, wraps the old system with the new one over time, so the new system takes over more and more features incrementally.", cite: "BM p.111" },
    { id: 'f8', claim: "You intercept calls to the existing monolith: if the functionality is implemented in the new microservice, the call is redirected there; otherwise it continues to the monolith.", cite: "BM p.111" },
    { id: 'f9', claim: "This can often be done without changing the monolith at all; the monolith is unaware that it has been wrapped.", cite: "BM pp.111–112" },
    { id: 'f10', claim: "Legacy systems rarely consist of independently replaceable components, so splitting one involves identifying seams that can be inserted into it; because the pieces are small there is less risk in replacing them, and the business gets value from each one earlier.", cite: "Paper: Martin Fowler, \"Strangler Fig\" bliki article (martinfowler.com/bliki/StranglerFigApplication.html, 22 Aug 2024)" },
    { id: 'f11', claim: "Letting old and new coexist needs transitional architecture, code that goes away once modernization is complete; Fowler says the reduced risk and earlier value outweigh its cost.", cite: "Paper: Martin Fowler, \"Strangler Fig\" bliki article (martinfowler.com/bliki/StranglerFigApplication.html, 22 Aug 2024)" },
    { id: 'f12', claim: "To choose what to split first, weigh benefit against ease: to scale, look at functionality that constrains load; to improve time to market, look at code that changes most often; Newman advises that the first couple of microservices lean toward the easy end for quick wins.", cite: "BM pp.105–106" },
    { id: 'f13', claim: "Newman says it is common for the monolith to remain after a shift to microservices, often diminished; for example, a load goal might be met by removing the 10% of functionality that is bottlenecked and leaving 90% in the monolith.", cite: "BM p.103" },
    { id: 'f14', claim: "With a feature toggle in the strangler fig's HTTP proxy layer, you can switch between the monolith's implementation and the new microservice's.", cite: "BM p.112" },
    { id: 'f15', claim: "In a parallel run, both implementations serve the same requests side by side and the results are compared; one, typically the existing implementation, is the source of truth, and you must take care not to, for example, send an order update or pay an invoice twice.", cite: "BM p.345" },
    { id: 'f16', claim: "Extracting the application code first and leaving the data in the monolith's database tends to be the most common first step, because it tends to deliver more short-term benefit and extracting code tends to be easier than extracting data; Newman says to sketch out how the data will be extracted before you start.", cite: "BM pp.108–109" },
    { id: 'f17', claim: "Extracting the data first is less common but useful when you are unsure whether the data can be separated cleanly; it derisks the extraction, forcing you to deal early with issues like loss of enforced data integrity and of transactions across both sets of data.", cite: "BM pp.109–110" },
    { id: 'f18', claim: "When databases are split apart, join operations often have to move from the data tier up into the microservices, and that is unlikely to be as fast.", cite: "BM p.113" },
    { id: 'f19', claim: "At AdvertCorp, Newman's team used a strangler fig: the new system intercepted all ad calls and diverted not-yet-migrated ad types to older services, which made the transition transparent to end customers.", cite: "BM pp.490–491" },
    { id: 'f20', claim: "In that system, one slow downstream legacy ad service caused a cascading failure that took the whole site down; the fixes were correct timeouts, bulkheads with separate connection pools, and a circuit breaker.", cite: "BM pp.491–493" },
    { id: 'f21', claim: "In the same migration, a bug meant the proxy stopped overriding a legacy app's \"Expires: Never\" header, and those pages got stuck in users' browser caches; the only fix was to change the pages' URLs.", cite: "BM pp.555–556" },
    { id: 'f22', claim: "FoSA notes that teams often migrate from one architecture to another, for example from a monolith that was easy to bootstrap, and that Agile practices support this with techniques like the Strangler Pattern and feature toggles.", cite: "FoSA p.17" },
    { id: 'f23', claim: "DDIA notes that with an event log you can build a new read-optimized view and run it alongside existing systems; running old and new systems side by side is often easier than a complicated schema migration, and once the old system is no longer needed you can shut it down.", cite: "DDIA p.468" },
    { id: 'f24', claim: "UDS sketches moving a service from data store X to Y without downtime: dual-write to both while reading from X, backfill Y with data created before the dual writes began, then switch reads and writes to Y; a model checker can find flaws, such as a crash between the two writes leaving the stores inconsistent.", cite: "UDS p.304" },
    { id: 'f25', claim: "The strangler fig pattern is also called the Ship of Theseus pattern; it can be used at the method or class level, and to add logging to old code to see how often it is used.", cite: "Wikipedia: Strangler fig pattern" },
    { id: 'f26', claim: "In Newman's Snap CI example, a team that split into microservices too early found the boundaries wrong, merged back into a monolith, and split it again a year later with more stable boundaries; prematurely decomposing can be costly if you are new to the domain.", cite: "BM p.104" },
  ],
}

export default lesson
