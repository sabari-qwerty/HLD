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
// A number taken from a book's worked example or interview scenario: cited, but still illustrative.
const example = (id: string, label: string, value: string, facts: string[], emphasis = false): Metric =>
  ({ ...metric(id, label, value, facts, emphasis), illustrative: true })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// The checkout service, its database and the alert counts are an illustrative scenario.
// The 99% / 30-day SLO and the burn-rate numbers are the worked example from UDS pp.325–326 (f19–f21).
const users = (extra: Partial<DNode> = {}) => node('users', 'user', 'Users', 1, 2, extra)
const api = (extra: Partial<DNode> = {}) => node('api', 'server', 'Checkout API', 5, 2, extra)
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Orders DB', 9, 2, extra)
const store = (extra: Partial<DNode> = {}) => node('store', 'service', 'Metrics store', 5, 6, { sub: 'time series', ...extra })
const alerting = (extra: Partial<DNode> = {}) => node('alerting', 'service', 'Alerting', 9, 6, extra)
const phone = (extra: Partial<DNode> = {}) => node('phone', 'mobile', 'On-call', 11, 4, extra)
const probe = (extra: Partial<DNode> = {}) => node('probe', 'client', 'Synthetic probe', 1, 6, extra)

const userToApi = (extra: Partial<DEdge> = {}) => edge('u-api', 'users', 'api', { label: 'checkout', ...extra })
const apiToDb = (extra: Partial<DEdge> = {}) => edge('api-db', 'api', 'db', extra)
const apiToStore = (extra: Partial<DEdge> = {}) => edge('api-store', 'api', 'store', { style: 'async', ...extra })
const storeToAlerting = (extra: Partial<DEdge> = {}) => edge('store-alert', 'store', 'alerting', { style: 'async', ...extra })
const alertToPhone = (extra: Partial<DEdge> = {}) => edge('alert-phone', 'alerting', 'phone', { style: 'error', ...extra })

const lesson: Lesson = {
  num: 90,
  slug: 'monitoring',
  title: 'Monitoring: metrics, SLIs/SLOs, error budgets, alerting, on-call',
  summary: 'Turn raw measurements into a few user-focused signals, set an objective and an error budget, and page on urgent, actionable problems such as a budget that is burning fast.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['latency-throughput', 'the-three-goals'],
  learn: [
    'Which metrics a service should emit, and what labels cost',
    'Black-box probes vs white-box instrumentation',
    'SLIs as good events over total events',
    'SLOs, error budgets and burn-rate alerts',
    'What on-call does first: mitigate, then find the cause',
  ],
  steps: [
    step({
      id: 'is-it-working',
      short: 'Is it working?',
      kind: 'problem',
      title: 'Your service is live. Is it working right now?',
      body: [
        'A checkout API runs in production. Some requests fail tonight, and nobody on the team knows until users complain.',
        '**Monitoring** exists for exactly this. Its main jobs are to detect failures that hurt users, notify the people responsible, and give a high-level view of health on dashboards.',
      ],
      callouts: [
        callout('key-idea', 'Two jobs', 'Detect user-facing failures and alert a human. Show overall health at a glance.', ['f1']),
      ],
      metrics: [metric('found-by', 'Failures found by', 'support tickets', [], true)],
      facts: ['f1'],
      scene: scene(
        'Users send checkout requests to an API backed by a database. Nothing watches it, and some requests fail. The service is illustrative.',
        [users(), api({ state: 'slow', badge: 'some requests fail' }), db()],
        [userToApi({ active: true }), apiToDb({ active: true })],
        [packet('u-api', { count: 2 }), packet('u-api', { delayMs: 700, dropAt: 0.8 }), packet('api-db', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'alert-on-everything',
      short: 'Alert on every metric',
      kind: 'naive',
      title: 'First try: graph everything, alert on everything',
      body: [
        'The team ships an agent that reports CPU, memory, disk and queue length, and adds an alert for each one: CPU too high, memory too high, and so on.',
        'More alerts feel safer. If anything moves, someone hears about it.',
      ],
      whatChanged: ['+ Metrics store', '+ Alerting', '+ One alert per metric'],
      metrics: [metric('rules', 'Alert rules', '40')],
      facts: ['f8'],
      scene: scene(
        'The API reports every resource metric to a metrics store, and an alert rule watches each one. The rule count is illustrative.',
        [users(), api(), db(), store({ state: 'new' }), alerting({ state: 'new', sub: 'one rule per metric' }), phone()],
        [userToApi(), apiToDb(), apiToStore({ active: true, label: 'CPU, memory, disk…' }), storeToAlerting({ active: true }), alertToPhone()],
        [packet('api-store', { style: 'async', count: 3 }), packet('store-alert', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'pager-noise',
      short: 'Noise and blind spots',
      kind: 'break',
      title: 'The pager rings all night, and still misses the outage',
      body: [
        'At 3 a.m. memory spikes for a few minutes. The pager goes off, the engineer checks dashboards, and users were never affected. A CPU alert has the same problem: it does not say whether anyone is hurt.',
        'Then the service’s DNS goes down. Users fail to resolve the name and never arrive, but from the inside everything looks fine. The API just sees fewer requests than usual.',
      ],
      callouts: [
        callout('anti-pattern', 'Pages people learn to ignore', 'Every page should be actionable. An engineer can only react with urgency a few times a day before fatigue sets in.', ['f25']),
      ],
      metrics: [metric('pages', 'Pages last night', '14', [], true), metric('real', 'Real user impact', '0 of 14')],
      facts: ['f3', 'f8', 'f17', 'f25'],
      scene: scene(
        'Resource alerts page the on-call engineer repeatedly, while a DNS failure stops users before they reach the API and no alert fires. Counts are illustrative.',
        [users({ state: 'failed' }), node('dns', 'dns', 'DNS', 3, 0, { state: 'failed', badge: 'down' }), api({ sub: 'sees fewer requests' }), db(), store(), alerting({ state: 'slow', sub: 'memory spike!' }), phone({ state: 'failed', badge: '3 a.m.' })],
        [edge('u-dns', 'users', 'dns', { broken: true, label: 'where is checkout?' }), userToApi({ broken: true }), apiToDb(), apiToStore({ active: true }), storeToAlerting({ active: true }), alertToPhone({ active: true })],
        [packet('u-dns', { dropAt: 0.6 }), packet('alert-phone', { style: 'error', count: 3 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'emit-metrics',
      short: 'Emit useful metrics',
      kind: 'technique',
      title: 'Emit load, state and dependency metrics, pre-aggregated',
      body: [
        'A **metric** is a time series: numbers with timestamps, often tagged with labels such as region or node. At minimum, a service should report its **load** (requests per second), its **internal state** (say, cache size) and how its **dependencies** perform (database response time).',
        'Sending one event per failure and counting at query time gets expensive fast. Instead, samples can be **pre-aggregated** into a sum, average or percentile per minute or per hour before they are stored.',
      ],
      callouts: [
        callout('warning', 'Labels multiply', 'Every distinct combination of label values is a separate metric, so rich tagging can create more series than the store can handle.', ['f4']),
        callout('good-to-know', 'Four golden signals', 'Google SRE suggests latency, traffic, errors and saturation as the four to focus on if you can only measure four.', ['f24']),
      ],
      whatChanged: ['+ Load, state and dependency metrics', 'Samples pre-aggregated per minute'],
      facts: ['f4', 'f5', 'f6', 'f7', 'f24'],
      scene: scene(
        'The API reports request rate, cache size and database latency to the metrics store, which keeps per-minute summaries.',
        [users(), api({ state: 'active', sub: 'instrumented' }), db({ tag: 'latency measured' }), store({ state: 'active', sub: 'per-minute sums' }), alerting(), phone()],
        [userToApi({ active: true }), apiToDb({ active: true, label: 'how long?' }), apiToStore({ active: true, label: 'load · state · deps' }), storeToAlerting(), alertToPhone()],
        [packet('u-api'), packet('api-db', { delayMs: 500 }), packet('api-store', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'outside-in',
      short: 'Probe from outside',
      kind: 'technique',
      title: 'Add black-box probes next to white-box metrics',
      body: [
        'The metrics above come from inside the code: **white-box monitoring**. They help find the root cause. **Black-box monitoring** looks from outside, the way a user would, and is good at spotting the symptom.',
        'A common black-box tool is a **synthetic** probe: a script in the users’ regions that calls your public endpoints on a schedule and records how long they took and whether they worked. If DNS breaks, the probe cannot resolve the name and you find out.',
      ],
      whatChanged: ['+ Synthetic probe in the users’ region'],
      facts: ['f2', 'f3'],
      scene: scene(
        'A synthetic probe calls the public endpoint like a user would, while the API keeps reporting internal metrics.',
        [users(), api({ state: 'active' }), db(), store({ state: 'active' }), alerting(), phone(), probe({ state: 'new', sub: 'runs periodically' })],
        [userToApi({ active: true }), apiToDb(), apiToStore({ active: true, label: 'white-box' }), edge('probe-api', 'probe', 'api', { active: true, label: 'black-box test' }), edge('probe-store', 'probe', 'store', { style: 'async', label: 'ok? how slow?' }), storeToAlerting(), alertToPhone()],
        [packet('probe-api'), packet('probe-api', { style: 'response', reverse: true, delayMs: 900 }), packet('probe-store', { style: 'async', delayMs: 1800 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'sli',
      short: 'SLI: good / total',
      kind: 'technique',
      title: 'Pick a few SLIs: good events over total events',
      body: [
        'Most metrics should not wake anyone. A **service-level indicator (SLI)** measures one thing users feel, such as response time or errors, typically over a rolling window.',
        'SLIs work best as a ratio of **good events to total events**: 0 means completely broken, and 1 means whatever you chose to measure is working as expected. Availability is successful requests over all requests. A response-time SLI is the fraction of requests faster than a threshold. Measure as close to the user as you can afford, ideally at the client.',
      ],
      callouts: [
        callout('key-idea', 'Prefer percentiles to averages', 'In UDS’s example, 99 requests take 1 second and one takes 10 minutes. The average is nearly 7 seconds, which describes nobody.', ['f11']),
      ],
      metrics: [metric('sli', 'Availability SLI', '9,950 / 10,000')],
      facts: ['f8', 'f9', 'f10', 'f11'],
      scene: scene(
        'The metrics store turns request counts into one ratio: successful requests over all requests. The counts are illustrative.',
        [users(), api({ state: 'active' }), db(), store({ state: 'active', badge: 'good ÷ total', sub: 'SLI' }), alerting(), phone(), probe()],
        [userToApi({ active: true }), apiToDb(), apiToStore({ active: true, label: 'ok / failed counts' }), edge('probe-store', 'probe', 'store', { style: 'async' }), storeToAlerting(), alertToPhone()],
        [packet('u-api', { count: 3 }), packet('api-store', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'slo-budget',
      short: 'SLO and error budget',
      kind: 'technique',
      title: 'Set an SLO, and treat the gap as an error budget',
      body: [
        'A **service-level objective (SLO)** is the range an SLI should stay in. UDS gives an example: 99% of calls to an endpoint finish below 200 ms, measured over a rolling week. The SLI here is the fraction of calls under 200 ms. An **SLA** is a contract built on an SLO, usually with money at stake if it is missed.',
        'Up to 1% of requests may be slower than 200 ms: that is the **error budget**. A team can agree that once the budget is gone, repair work beats new features until the SLO is met again. Incidents can be ranked by how much budget they burned.',
      ],
      callouts: [
        callout('good-to-know', 'Don’t aim for 100%', 'It is impossible, and the user’s own connection is outside your control. Start with comfortable targets and tighten them. In general, UDS says, anything above three nines is very costly and gives diminishing returns.', ['f15']),
        callout('good-to-know', 'Budget gates releases', 'In Google SRE’s practice, releases can go out while error budget remains.', ['f16']),
      ],
      metrics: [example('slo', 'SLO (UDS example)', '99% < 200 ms', ['f13']), example('budget', 'Error budget', '1% of requests', ['f13'], true)],
      facts: ['f12', 'f13', 'f14', 'f15', 'f16'],
      scene: scene(
        'The alerting service now compares the SLI against an objective and tracks how much error budget is left.',
        [users(), api({ state: 'active' }), db(), store({ state: 'active', sub: 'SLI' }), alerting({ state: 'active', sub: 'SLO + budget', badge: 'budget left' }), phone(), probe()],
        [userToApi({ active: true }), apiToDb(), apiToStore({ active: true }), edge('probe-store', 'probe', 'store', { style: 'async' }), storeToAlerting({ active: true, label: 'SLI vs SLO' }), alertToPhone()],
        [packet('store-alert', { style: 'async' })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'hourly-dip',
      short: 'Alert on any dip',
      kind: 'break',
      title: 'Alerting on any short dip still cries wolf',
      body: [
        'Take UDS’s example: availability SLO of 99% over 30 days. A simple rule pages when availability drops below 99% in any one hour.',
        'UDS works out the budget spent when it fires as 1 hour out of 30 days: about **0.14%**. (That holds if the error rate sits right at the 1% threshold and the hour carries a typical share of traffic.) Something is always failing a little, so this rule has high recall but low precision: it fires for many non-events. Requiring the condition to stay true for longer makes it more precise, but slower to fire in a real outage.',
      ],
      callouts: [
        callout('key-idea', 'Precision vs recall', 'Precision: how many alerts were real issues. Recall: how many real issues raised an alert. Raising one typically lowers the other.', ['f18']),
      ],
      metrics: [example('spent', 'Budget spent at alert (1% errors)', '≈0.14%', ['f19'], true)],
      facts: ['f18', 'f19'],
      scene: scene(
        'A one-hour dip below 99% pages the on-call engineer. With errors right at 1% and typical traffic, that hour spent only about 0.14% of the 30-day error budget.',
        [users(), api({ state: 'active' }), db(), store({ state: 'active' }), alerting({ state: 'slow', sub: '< 99% this hour', badge: '≈0.14% of budget at 1% errors' }), phone({ state: 'failed' }), probe()],
        [userToApi({ active: true }), apiToDb(), apiToStore({ active: true }), storeToAlerting({ active: true }), alertToPhone({ active: true })],
        [packet('alert-phone', { style: 'error', count: 2 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'burn-rate',
      short: 'Burn-rate alerts',
      kind: 'technique',
      title: 'Alert on how fast the budget is burning',
      body: [
        'The **burn rate** is the share of budget used divided by the share of the window that has passed. With a 30-day window and a full budget to start, a burn rate of 1 uses the budget up in exactly 30 days, 2 in 15 days, and 3 in 10 days.',
        'Use more than one threshold: UDS suggests several alerts, from a low-severity one handled in working hours to a fast burn that calls an engineer. The SRE Workbook gives starting points to tune: page when 2% of the budget goes in one hour or 5% in six hours, and open a ticket when 10% goes in three days.',
      ],
      callouts: [
        callout('good-to-know', 'Known failure modes', 'Some alerts can target a known problem not yet fixed. For a memory leak, an alert might trigger an automatic restart when an instance is running out of memory, instead of paging a person.', ['f23']),
      ],
      whatChanged: ['− Per-metric pages', '+ Fast-burn page', '+ Slow-burn ticket'],
      metrics: [example('page', 'Page when budget spent', '2% in 1 h or 5% in 6 h', ['f22'], true), example('ticket', 'Ticket when budget spent', '10% in 3 days', ['f22'])],
      facts: ['f17', 'f20', 'f21', 'f22', 'f23'],
      scene: scene(
        'Alerting splits into fast-burn rules that page and a slow-burn rule that files a ticket. Thresholds and windows are the SRE Workbook starting points.',
        [users(), api({ state: 'active' }), db(), store({ state: 'active' }), alerting({ state: 'active', sub: 'burn-rate rules' }), phone({ badge: 'fast burn only' }), node('ticket', 'note', 'Ticket queue', 11, 8, { sub: 'slow burn' }), probe()],
        [userToApi({ active: true }), apiToDb(), apiToStore({ active: true }), storeToAlerting({ active: true }), alertToPhone({ label: '2% in 1 h · 5% in 6 h' }), edge('alert-ticket', 'alerting', 'ticket', { style: 'async', active: true, label: '10% in 3 days' })],
        [packet('alert-ticket', { style: 'async' })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'on-call',
      short: 'On-call: mitigate',
      kind: 'case',
      title: 'The page fires: mitigate first, investigate second',
      body: [
        'A bad release starts failing checkouts and the fast-burn alert pages the on-call engineer. The alert links to a dashboard and a runbook. The first goal is to **stop the bleeding**: roll the release back. If the service simply cannot keep up, scale it out.',
        'Only after users are safe does the team dig into the root cause. An incident that burned a large share of the error budget gets a formal **postmortem** with repair items.',
      ],
      callouts: [
        callout('good-to-know', 'Who carries the pager', 'Developers who operate what they build have an incentive to keep the operational load low. On-call should be paid, with no expectation of feature work during the shift.', ['f26']),
      ],
      whatChanged: ['Release rolled back', '+ Postmortem'],
      facts: ['f26', 'f27', 'f28'],
      scene: scene(
        'The pager reaches the on-call engineer, who rolls back the bad release, and errors stop. The release scenario is illustrative.',
        [users(), api({ state: 'active', badge: 'rolled back', sub: 'previous version' }), db(), store({ state: 'active' }), alerting({ state: 'active' }), phone({ state: 'active', sub: 'runbook + dashboard' }), probe()],
        [userToApi({ active: true }), apiToDb({ active: true }), apiToStore(), storeToAlerting(), alertToPhone({ active: true, label: 'page' }), edge('phone-api', 'phone', 'api', { style: 'handshake', active: true, label: 'roll back' })],
        [packet('alert-phone', { style: 'error', once: true }), packet('phone-api', { style: 'handshake', delayMs: 900 }), packet('u-api', { delayMs: 1800, count: 2 })],
        ['request', 'async', 'error', 'handshake'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'What it costs',
      kind: 'tradeoff',
      title: 'What these choices cost',
      body: [
        '**Pre-aggregation** saves bandwidth and storage, but an hourly sum cannot later be split into 5-minute pieces. **Labels** make slicing easy, but each combination is a new series to store.',
        '**SLO strictness**: too loose and user pain goes unnoticed; too tight and engineers chase tiny gains. **Alert thresholds** trade precision against recall, so UDS suggests several alerts with different burn-rate thresholds instead of one rule.',
      ],
      callouts: [
        callout('key-idea', 'Dashboards need an audience too', 'An SLO summary for stakeholders, a public API view for operators, and a detailed service view for the owning team.', ['f29']),
      ],
      facts: ['f4', 'f7', 'f15', 'f18', 'f21', 'f29'],
      scene: scene(
        'The full monitoring setup: instrumented API, synthetic probe, metrics store, burn-rate alerting and an on-call engineer.',
        [users(), api({ state: 'active' }), db(), store({ state: 'active', sub: 'aggregated' }), alerting({ state: 'active', sub: 'precision vs recall' }), phone(), probe({ state: 'active' })],
        [userToApi({ active: true }), apiToDb(), apiToStore({ active: true }), edge('probe-api', 'probe', 'api', { active: true }), storeToAlerting({ active: true }), alertToPhone()],
        [packet('u-api'), packet('probe-api', { delayMs: 400 }), packet('api-store', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: measure what users feel, page on budget burn',
      body: [
        'Emit load, state and dependency metrics, and add black-box probes for what the inside cannot see. Boil them down to a few SLIs, set SLOs, and spend the error budget on purpose.',
        'Page a human for urgent, actionable problems, such as an error budget burning fast; slower burns can wait for a ticket. When paged, mitigate first, then find the root cause, with a formal postmortem when an incident burned a significant share of the budget.',
      ],
      facts: ['f2', 'f5', 'f9', 'f13', 'f20', 'f21', 'f22', 'f23', 'f25', 'f27', 'f28'],
      scene: scene(
        'Users, API, probe, metrics store, alerting and on-call working together.',
        [users(), api({ state: 'active' }), db(), store({ state: 'active', sub: 'SLIs' }), alerting({ state: 'active', sub: 'SLO burn rate' }), phone({ state: 'active' }), probe({ state: 'active' })],
        [userToApi({ active: true }), apiToDb({ active: true }), apiToStore({ active: true }), edge('probe-api', 'probe', 'api', { active: true }), storeToAlerting({ active: true }), alertToPhone()],
        [packet('u-api'), packet('api-store', { style: 'async', delayMs: 900 }), packet('store-alert', { style: 'async', delayMs: 1800 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'To detect failures that hurt users and notify the people who can fix them, and to show health on dashboards.',
      'SLOs and error budgets give engineers and product a shared number for trading reliability against new features.',
    ],
    when: [
      'Any service running in production that users depend on.',
      'Black-box probes when you depend on things outside your code, such as DNS or third-party APIs, or on endpoints users rarely hit.',
      'Burn-rate alerts once you have an SLO to measure against.',
    ],
    whenNot: [
      'Do not page on raw resource metrics like CPU spikes whose user impact is unclear.',
      'Do not chase 100%: it is impossible, and in general anything above three nines is very costly for diminishing returns.',
    ],
    how: [
      'Emit metrics for load, internal state and dependencies, and pre-aggregate them.',
      'Define SLIs as good events over total events, measured as close to the user as practical.',
      'Set an SLO, track the error budget, and alert on burn rate with fast thresholds that page (for example 2% of budget in 1 hour or 5% in 6 hours) and a slow one that files a ticket (10% in 3 days).',
      'Give every alert a dashboard and a runbook; mitigate first, then run a postmortem for big incidents.',
    ],
    tradeoffs: [
      'Pre-aggregation is cheap to store but cannot be re-sliced later.',
      'More labels give more detail but multiply the number of series.',
      'Alert precision and recall pull against each other.',
      'Lenient SLOs miss problems; strict ones waste engineering time.',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f7', 'f9', 'f10', 'f13', 'f14', 'f15', 'f17', 'f18', 'f20', 'f21', 'f22', 'f27', 'f28', 'f30'],
  },
  quiz: [
    {
      q: 'In UDS’s example, the SLO is 99% availability over 30 days. An alert fires when availability drops below 99% within one hour. If errors sit right at 1% and that hour carries a typical share of traffic, how much error budget has been spent when it fires?',
      options: ['About 0.14%', 'About 1%', 'About 3.3%', 'All of it'],
      answer: 0,
      explain: 'At exactly the 1% error rate with typical traffic, one hour out of 30 days spends about 0.14% of the budget. Something is always failing a little, so this alert has high recall but low precision.',
      facts: ['f19'],
    },
    {
      q: 'With a 30-day SLO window, you start with a full error budget and it burns at a rate of 3. If nothing changes, when is it used up?',
      options: ['In 3 days', 'In 10 days', 'In 30 days', 'In 90 days'],
      answer: 1,
      explain: 'Starting from a full budget, a burn rate of 1 uses it up in exactly 30 days; a rate of 3 uses it three times as fast, in 10 days.',
      facts: ['f20'],
    },
    {
      q: 'A new release is failing checkouts and you are paged. According to UDS, what should you do first?',
      options: [
        'Find the root cause in the code',
        'Write the postmortem',
        'Roll the release back to stop the impact',
        'Raise the alert threshold',
      ],
      answer: 2,
      explain: 'The first step is to mitigate, for example by rolling back the bad release. Root cause and postmortem come after.',
      facts: ['f27', 'f28'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Monitoring is mainly used to detect failures that affect users in production and to notify the human operators responsible for the system; another important use is giving a high-level view of system health through dashboards.", cite: "UDS p.315" },
    { id: 'f2', claim: "Black-box monitoring reports from the outside whether a service is up, while white-box monitoring comes from the application instrumenting itself; black-box monitoring is useful for detecting the symptoms of a failure, and white-box monitoring can help identify the root cause.", cite: "UDS p.315" },
    { id: 'f3', claim: "Synthetics are scripts that periodically send test requests to external API endpoints from the regions where users are; they can catch problems that are invisible from inside the application: if the service's DNS server were down, synthetics would fail to resolve its address, while the service itself would only see fewer requests than usual.", cite: "UDS pp.315–316" },
    { id: 'f4', claim: "A metric is a time series of samples, each a floating-point number with a timestamp, and it can be tagged with key-value labels such as region or node; every distinct combination of labels is a different metric, so tagging can generate a large number of metrics that are hard to store and process.", cite: "UDS p.316" },
    { id: 'f5', claim: "At the very least, a service should emit metrics about its load (such as request throughput), its internal state (such as in-memory cache size), and the availability and performance of its dependencies (such as data store response time).", cite: "UDS p.316" },
    { id: 'f6', claim: "Reporting one event per failure to a telemetry service is expensive: the load on the telemetry service grows with the number of events, and answering a question like \"failures in one region over the past month\" may require fetching, filtering and aggregating potentially trillions of events.", cite: "UDS p.318" },
    { id: 'f7', claim: "Metric samples can be pre-aggregated over fixed periods (for example 1 minute, 5 minutes or 1 hour) into summary statistics such as sum, average or percentiles; combining client- and server-side pre-aggregation can drastically cut bandwidth, compute and storage, but a metric aggregated per hour can no longer be re-aggregated per 5 minutes without the original events.", cite: "UDS pp.318–319" },
    { id: 'f8', claim: "It is useless to alert on every possible metric, such as a memory spike in the middle of the night; a service-level indicator (SLI) measures one aspect of the service level users get, like response time, error rate or throughput, and is typically aggregated over a rolling time window as an average or percentile.", cite: "UDS p.319" },
    { id: 'f9', claim: "SLIs are best defined as the ratio of good events to total events, so 0 means the service is completely broken and 1 means that whatever is being measured is working as expected; common SLIs are response time (the fraction of requests faster than a threshold) and availability (successful requests over total requests).", cite: "UDS pp.319–320" },
    { id: 'f10', claim: "Ideally an SLI is measured where it best represents the users' experience; the client-side response time is the most meaningful because it includes delays along the whole request path, and if that is too costly to collect, the next best candidate is picked.", cite: "UDS p.320" },
    { id: 'f11', claim: "An average can be skewed by one outlier: in UDS's example of 100 response times, 99 of 1 second and one of 10 minutes, the average is nearly 7 seconds; percentiles represent the distribution better.", cite: "UDS p.321" },
    { id: 'f12', claim: "A service-level objective (SLO) defines a range of acceptable values for an SLI within which the service is considered healthy; a service-level agreement (SLA) is a contract that dictates what happens when an SLO is not met, generally with financial consequences.", cite: "UDS p.322" },
    { id: 'f13', claim: "As an example, an SLO could say that 99% of API calls to an endpoint should complete below 200 ms over a rolling week; put another way, up to 1% of requests in that week may have a latency higher than 200 ms, and that 1% is called the error budget, the number of failures that can be tolerated.", cite: "UDS p.322" },
    { id: 'f14', claim: "A team could agree that when the error budget is exhausted, repair items take precedence over new features until the SLO is repaired; an incident's importance can be measured by how much of the budget it burned, so one that burned 20% matters more than one that burned 1%.", cite: "UDS p.322" },
    { id: 'f15', claim: "An SLO that is too lenient misses user-facing issues and one that is too strict wastes engineering time; 100% reliability is impossible and the user's last-mile connection is outside your control, so it is reasonable to start with comfortable targets and tighten them, and in general anything above 3 nines of availability is very costly and gives diminishing returns.", cite: "UDS p.323" },
    { id: 'f16', claim: "In Google SRE's practice, as long as measured uptime is above the SLO (error budget remains), new releases can be pushed; for example, an SLO of 99.999% of queries per quarter gives an error budget of 0.001%, and a problem that fails 0.0002% of queries spends 20% of that quarter's budget.", cite: "SRE \"Embracing Risk\" § Forming Your Error Budget" },
    { id: 'f17', claim: "To be useful an alert has to be actionable without the operator exploring dashboards; an alert on a CPU usage spike is not useful because its impact is unclear, while an SLO is a good candidate because it quantifies the impact on users.", cite: "UDS pp.324–325" },
    { id: 'f18', claim: "Precision is the fraction of alerts that are real issues and recall is the fraction of real issues that triggered an alert; low precision means noisy alerts, low recall means alerts that miss outages, and improving one typically lowers the other.", cite: "UDS p.325" },
    { id: 'f19', claim: "For an availability SLO of 99% over 30 days, a naive alert triggers whenever availability goes below 99% within a short window such as one hour; because the alert window is one hour and the budget is defined over 30 days, UDS computes the budget spent when it triggers as 1 hour / 30 days = 0.14%, which is not useful to be notified about since something is always failing, so the alert has high recall but low precision; requiring the condition to be true for longer improves precision, but the alert then takes longer to trigger even during an actual outage.", cite: "UDS p.325" },
    { id: 'f20', claim: "The burn rate is the percentage of the error budget consumed over the percentage of the SLO window elapsed; with a 30-day window, a burn rate of 1 exhausts the budget in exactly 30 days, 2 in 15 days and 3 in 10 days.", cite: "UDS p.325" },
    { id: 'f21', claim: "Multiple alerts with different thresholds improve recall: for example, a burn rate below 2 could be a low-severity alert investigated during working hours, while a burn rate over 10 could trigger an automated call to an engineer.", cite: "UDS p.326" },
    { id: 'f22', claim: "The SRE Workbook recommends 2% of the budget consumed in one hour (burn rate 14.4) and 5% in six hours (burn rate 6) as reasonable starting numbers for paging, and 10% in three days as a good baseline for ticket alerts, noting that the right numbers depend on the service.", cite: "SREW \"Alerting on SLOs\" § Ways to Alert on Significant Events" },
    { id: 'f23', claim: "While most alerts should be based on SLOs, some can target known failure modes not yet designed away; for a known memory leak, a temporary mitigation could be an alert that triggers an automated restart when a service instance is running out of memory.", cite: "UDS p.326" },
    { id: 'f24', claim: "The four golden signals of monitoring are latency, traffic, errors and saturation; if you can only measure four metrics of a user-facing system, Google SRE says to focus on these.", cite: "SRE \"Monitoring Distributed Systems\" § The Four Golden Signals" },
    { id: 'f25', claim: "Google SRE's paging philosophy: every page should be actionable, and an engineer can only react with urgency a few times a day before becoming fatigued.", cite: "SRE \"Monitoring Distributed Systems\" § Tying These Principles Together" },
    { id: 'f26', claim: "Making developers responsible for operating what they build gives them an incentive to reduce the operational toll, and they know the system best; on-call should be compensated, with no expectation of feature work during the shift.", cite: "UDS p.330" },
    { id: 'f27', claim: "When an alert triggers it should at least link to relevant dashboards and a runbook; the first step is to mitigate, not fix the root cause: roll back a bad release, or scale out a service that cannot cope with the load.", cite: "UDS p.330" },
    { id: 'f28', claim: "Once an incident is mitigated, the next step is to understand the root cause and prevent a repeat; incidents that burned a significant fraction of an SLO's error budget require a formal postmortem.", cite: "UDS pp.330–331" },
    { id: 'f29', claim: "Dashboards should be built for an audience: an SLO summary dashboard for stakeholders across the organization, a public API dashboard for operators to find problematic endpoints, and a service dashboard with implementation details for the owning team.", cite: "UDS pp.326–328" },
    { id: 'f30', claim: "In Google SRE's practice, product development and SRE jointly define a quarterly error budget based on the service's SLO; it gives both sides an objective metric for deciding how much risk to allow, removing the politics from that negotiation.", cite: "SRE \"Embracing Risk\" § Forming Your Error Budget" },
  ],
}

export default lesson
