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

// The order service and its three dependencies follow UDS's testing example (f16): a data store,
// an internal service owned by another team, and a third-party billing API. Counts and timings are illustrative.
const tests = (extra: Partial<DNode> = {}) => node('tests', 'note', 'Test suite', 1, 4, extra)
const orders = (extra: Partial<DNode> = {}) => node('orders', 'service', 'Order service', 5, 4, { state: 'active', ...extra })
const store = (extra: Partial<DNode> = {}) => node('store', 'database', 'Data store', 10, 1, extra)
const internal = (extra: Partial<DNode> = {}) => node('inv', 'service', 'Inventory', 10, 4, { sub: 'another team', ...extra })
const billing = (extra: Partial<DNode> = {}) => node('bill', 'server', 'Billing API', 10, 7, { sub: 'third party', ...extra })

const deps = (extra: Partial<DEdge> = {}) => [
  edge('o-st', 'orders', 'store', { active: true, ...extra }),
  edge('o-inv', 'orders', 'inv', { active: true, ...extra }),
  edge('o-bill', 'orders', 'bill', { active: true, ...extra }),
]

const lesson: Lesson = {
  num: 88,
  slug: 'testing-chaos',
  title: 'Testing strategies + chaos engineering',
  summary: 'Build a test pyramid that is fast and trustworthy, choose the right test double, then break things on purpose under load and in production to find what tests cannot imagine.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['cascading-failures', 'timeouts-retries'],
  learn: [
    'Unit, integration and end-to-end scope',
    'Why the test pyramid beats all-E2E suites',
    'Fakes, stubs, mocks and contract tests',
    'Load-test until it breaks, then recover',
    'Chaos engineering and Game Days',
  ],
  steps: [
    step({
      id: 'checkout-bug',
      short: 'Bugs reach users',
      kind: 'problem',
      title: 'Bugs keep reaching customers',
      body: [
        'An order service talks to a data store, an inventory service owned by another team, and a third-party billing API. Changes ship often, and now and then one of them breaks checkout.',
        'The longer a bug goes unnoticed, the more expensive it is to fix. Tests catch bugs early, but their bigger payoff comes later: they let people change the code without breaking what already works.',
      ],
      facts: ['f1', 'f16'],
      scene: scene(
        'An order service with three dependencies: a data store, an internal inventory service and a third-party billing API. A broken change reaches users.',
        [node('users', 'client', 'Customers', 1, 4, { state: 'active' }), orders({ state: 'failed', badge: 'new bug' }), store(), internal(), billing()],
        [edge('u-o', 'users', 'orders', { style: 'error', label: 'checkout fails', active: true }), ...deps()],
        [packet('u-o', { style: 'error' }), packet('o-st', { delayMs: 900 }), packet('o-bill', { delayMs: 1100 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'all-e2e',
      short: 'Test everything E2E',
      kind: 'naive',
      title: 'First try: test every feature end to end',
      body: [
        'The obvious fix: for every feature, write a test that drives the whole system the way a user would, through the real order service and all its real dependencies in a shared staging environment.',
        'An **end-to-end test** like this checks behavior that spans several services. It can catch things smaller tests cannot, such as unexpected side effects and emergent behavior. So why not test everything this way?',
      ],
      whatChanged: ['+ Hundreds of end-to-end tests in staging'],
      metrics: [metric('e2e', 'End-to-end tests', '300')],
      facts: ['f6', 'f7'],
      scene: scene(
        'The test suite drives the real order service and all three real dependencies in staging. The test count is illustrative.',
        [tests({ badge: '300 E2E tests (illustrative)' }), orders(), store({ state: 'active' }), internal({ state: 'active' }), billing({ state: 'active' })],
        [edge('t-o', 'tests', 'orders', { label: 'full user flow', active: true }), ...deps()],
        [packet('t-o'), packet('o-st', { delayMs: 900 }), packet('o-inv', { delayMs: 1100 }), packet('o-bill', { delayMs: 1300 })],
      ),
    }),
    step({
      id: 'slow-flaky',
      short: 'Slow, flaky, ignored',
      kind: 'break',
      title: 'The suite gets slow, flaky, and then ignored',
      body: [
        'End-to-end tests are slow and more prone to intermittent failures, for example (in this scenario) when a shared staging dependency is slow or mid-deploy. When one fails, it is often not obvious which service caused it.',
        'Intermittently failing tests are nearly as bad as no tests at all. Developers stop trusting them and eventually ignore their failures, so a real bug can slip through.',
      ],
      callouts: [
        callout('warning', 'Bigger tests, more flakes', 'Tests that need many nodes bring more non-determinism and longer delays, so they take longer and flake more.', ['f11', 'f12']),
      ],
      metrics: [metric('runtime', 'Suite runtime', '2 h'), metric('flaky', 'Random failures', '1 in 20', [], true)],
      facts: ['f6', 'f7', 'f9', 'f11'],
      scene: scene(
        'The billing call times out during an end-to-end run, the test fails for an unrelated reason, and developers ignore the red result. Runtime and failure rate are illustrative.',
        [tests({ state: 'failed', badge: 'red again… rerun' }), orders({ state: 'slow' }), store({ state: 'active' }), internal({ state: 'slow', badge: 'their deploy' }), billing({ state: 'failed', badge: 'timeout' })],
        [
          edge('t-o', 'tests', 'orders', { active: true }),
          edge('o-st', 'orders', 'store', { active: true }),
          edge('o-inv', 'orders', 'inv', { active: true }),
          edge('o-bill', 'orders', 'bill', { style: 'error', broken: true }),
        ],
        [packet('t-o'), packet('o-st', { delayMs: 900 }), packet('o-inv', { delayMs: 1100, durationMs: 1800 }), packet('o-bill', { style: 'error', delayMs: 1300, dropAt: 0.6 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'pyramid',
      short: 'The test pyramid',
      kind: 'technique',
      title: 'Push most checks into small, fast tests',
      body: [
        'Sort tests by **scope**, the code a test actually checks. A **unit test** checks a small piece, like one class, through its public interface. A **narrow integration test** checks only the code that talks to one external dependency. An **end-to-end test** checks behavior that spans several services, such as a user-facing scenario.',
        'The wider the scope, the more brittle, slow and costly the test. So aim for a pyramid: many unit tests, a smaller fraction of integration tests, and even fewer end-to-end tests. Frame those few as **user journeys**, for example create, change and cancel an order in one test, which usually runs faster than three separate ones.',
      ],
      callouts: [
        callout('key-idea', 'Size is not scope', 'Size is how many resources a test needs, which is a separate idea from scope. A small test runs in one process with no blocking calls or I/O, so it is fast and deterministic. Write the smallest test that covers the behavior, using a test double where that helps.', ['f11', 'f12']),
        callout('good-to-know', 'Cost of size', 'Unit tests usually finish in milliseconds on a laptop. Bringing up a full server with its dependencies for a test can take from several minutes to multiple hours.', ['f35']),
      ],
      whatChanged: ['+ Many unit tests', '+ Some integration tests', '− Most end-to-end tests'],
      metrics: [metric('unit', 'Unit tests', '800'), metric('int', 'Integration tests', '80'), metric('e2e', 'User-journey E2E', '8', [], true)],
      facts: ['f3', 'f4', 'f5', 'f6', 'f8', 'f10'],
      scene: scene(
        'Three layers of tests point at the order service: many unit tests at the bottom, fewer integration tests, and a few user-journey tests at the top. The counts are illustrative.',
        [
          node('unit', 'note', 'Unit tests', 1, 7, { state: 'active', badge: 'many, ms each' }),
          node('int', 'note', 'Integration', 1, 4, { state: 'active', badge: 'fewer' }),
          node('e2e', 'note', 'User journeys', 1, 1, { state: 'active', badge: 'a few' }),
          orders(),
          store(),
          internal(),
          billing(),
        ],
        [
          edge('u-o', 'unit', 'orders', { label: 'one class', active: true }),
          edge('i-o', 'int', 'orders', { label: 'one dependency', active: true }),
          edge('e-o', 'e2e', 'orders', { label: 'whole flow' }),
          edge('o-st', 'orders', 'store', { active: true }),
          edge('o-inv', 'orders', 'inv'),
          edge('o-bill', 'orders', 'bill'),
        ],
        [packet('u-o', { count: 3, durationMs: 500 }), packet('i-o', { delayMs: 600 }), packet('o-st', { delayMs: 1500 }), packet('e-o', { delayMs: 2000 })],
      ),
    }),
    step({
      id: 'doubles',
      short: 'Doubles + contracts',
      kind: 'technique',
      title: 'Replace slow dependencies, but carefully',
      body: [
        'To keep a test small, swap a real dependency for a **test double**. A **fake** is a lightweight working version, such as an in-memory database. A **stub** always returns the same answer. A **mock** checks that it was called in the expected way.',
        'Doubles never behave exactly like the real thing. Use the real implementation when it is fast, deterministic and has few dependencies, then a fake maintained by the dependency’s owners, and stubs or mocks only as a last resort. In UDS’s example the endpoint under test does not call the internal service at all, so a plain mock is safe there. In a variation where it does call inventory, pair the mock with a **contract test**: your test mocks inventory with a request and its expected response, and the inventory team’s own test suite separately replays the same contract to check the response stays valid.',
      ],
      callouts: [
        callout('good-to-know', 'Third-party APIs', 'In UDS’s example, if no billing fake is available, the provider might still offer a testing endpoint that issues fake transactions, so tests do not issue real ones.', ['f16']),
      ],
      whatChanged: ['+ In-memory fake data store', '+ Inventory mock (+ shared contract in the variation)', '+ Billing test endpoint'],
      facts: ['f13', 'f14', 'f15', 'f16'],
      scene: scene(
        'A variation on UDS’s example in which the endpoint does call inventory: the order service under test uses an in-memory fake data store, an inventory mock built from a shared contract, and the billing provider’s test endpoint. Separately, the inventory team’s own suite replays the same contract.',
        [
          tests({ state: 'active' }),
          orders(),
          store({ label: 'In-memory fake', state: 'new', sub: 'fake' }),
          internal({ label: 'Inventory mock', state: 'new', sub: 'variation' }),
          billing({ label: 'Billing test API', state: 'new', sub: 'fake transactions' }),
          node('contract', 'note', 'Shared contract', 7, 1, { state: 'new', sub: 'request + response' }),
          node('provider', 'note', 'Inventory team suite', 3, 1, { state: 'active', sub: 'replays contract' }),
        ],
        [
          edge('t-o', 'tests', 'orders', { active: true }),
          ...deps(),
          edge('c-inv', 'contract', 'inv', { style: 'async', label: 'mock from it', active: true }),
          edge('c-p', 'contract', 'provider', { style: 'async', label: 'same contract', active: true }),
        ],
        [packet('t-o'), packet('o-st', { delayMs: 600 }), packet('o-inv', { delayMs: 800 }), packet('o-bill', { delayMs: 1000 }), packet('c-inv', { style: 'async', delayMs: 1400 }), packet('c-p', { style: 'async', delayMs: 1600 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'unimagined',
      short: 'Untested failures',
      kind: 'break',
      title: 'Green tests, and production still falls over',
      body: [
        'The pyramid is fast and trusted. Then a sale doubles traffic, the inventory service slows down, and the order service crashes instead of degrading.',
        'No test caught it, because tests only cover failures someone imagined. A complex distributed system can reach states nobody predicted, and some behavior only shows up in production.',
      ],
      metrics: [metric('tests', 'Tests passing', '100%'), metric('traffic', 'Traffic vs normal', '2×', [], true)],
      facts: ['f2'],
      scene: scene(
        'All tests are green, yet under doubled traffic the slow inventory service drags the order service down. The test results and the traffic figure are simulated.',
        [node('users', 'client', 'Customers', 1, 4, { state: 'active', badge: 'sale: 2× traffic' }), orders({ state: 'failed', badge: 'crashed' }), store(), internal({ state: 'slow' }), billing()],
        [
          edge('u-o', 'users', 'orders', { style: 'error', active: true }),
          edge('o-st', 'orders', 'store'),
          edge('o-inv', 'orders', 'inv', { active: true }),
          edge('o-bill', 'orders', 'bill'),
        ],
        [packet('u-o', { count: 4, durationMs: 600 }), packet('o-inv', { delayMs: 600, durationMs: 2000 }), packet('u-o', { style: 'error', delayMs: 1500, dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'break-it-on-purpose',
      short: 'Test until it breaks',
      kind: 'technique',
      title: 'Load-test each component until it breaks',
      body: [
        'Push each component past its limit on purpose. Ideally it starts serving errors or degraded results for the excess load, shedding it while aiming to preserve most of its successful throughput. One highly prone to a cascading failure crashes or serves a very high rate of errors, while a better designed one rejects a few requests and survives.',
        'Also test the way back: when load drops again, does it leave its degraded mode by itself, without a human? A **stress test** answers questions like how many queries per second the order service can take before it is overloaded.',
      ],
      callouts: [
        callout('key-idea', 'Know the breaking point', 'Different components break at different points, so load-test each one separately, and try both gradual ramps and sudden spikes.', ['f37']),
      ],
      whatChanged: ['+ Load generator', '+ Stress test per component'],
      facts: ['f19', 'f20', 'f22', 'f37'],
      scene: scene(
        'A load generator pushes the order service past its limit; it rejects a few requests but keeps serving the rest.',
        [
          node('load', 'worker', 'Load generator', 1, 4, { state: 'active', badge: 'ramp + spike' }),
          orders({ state: 'slow', badge: 'sheds some, keeps serving' }),
          store({ state: 'active' }),
          internal({ state: 'active' }),
          billing(),
        ],
        [
          edge('l-o', 'load', 'orders', { label: 'past the limit', active: true }),
          ...deps(),
        ],
        [packet('l-o', { count: 4, durationMs: 600 }), packet('l-o', { style: 'error', delayMs: 800, dropAt: 0.9 }), packet('o-st', { delayMs: 900 }), packet('o-inv', { delayMs: 1100 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'chaos',
      short: 'Chaos in production',
      kind: 'technique',
      title: 'Chaos engineering: inject failure where it really runs',
      body: [
        'Chaos engineering is experimenting on a system to build confidence that it can withstand turbulent conditions *in production*. You inject faults such as latency or a dead service, on purpose, and watch whether the system copes.',
        'Netflix’s **Chaos Monkey** turns off random machines in production during certain hours of the day, so engineers have to be ready for it. Chaos Gorilla takes out a whole availability zone, and Latency Monkey simulates a slow network. Injecting controlled failures also helps validate that resiliency mechanisms work as expected.',
      ],
      callouts: [
        callout('warning', 'Start small, keep spare capacity', 'If you test on real traffic, use a small slice of production and keep extra capacity in case the automatic protections fail. Real traffic tests risk user-visible pain.', ['f21', 'f36']),
      ],
      whatChanged: ['+ Fault injector in production'],
      facts: ['f23', 'f26', 'f29', 'f32', 'f33'],
      scene: scene(
        'A fault injector kills one inventory instance and adds latency; the order service times out and falls back for that dependency, while customers keep checking out.',
        [
          node('users', 'client', 'Customers', 1, 4, { state: 'active' }),
          orders({ badge: 'timeout + fallback' }),
          store({ state: 'active' }),
          internal({ state: 'failed', badge: 'killed on purpose' }),
          billing({ state: 'active' }),
          node('chaos', 'worker', 'Fault injector', 7, 7, { state: 'active', sub: 'kill + add latency' }),
        ],
        [
          edge('u-o', 'users', 'orders', { active: true }),
          edge('o-st', 'orders', 'store', { active: true }),
          edge('o-inv', 'orders', 'inv', { style: 'error', broken: true }),
          edge('o-bill', 'orders', 'bill', { active: true }),
          edge('ch-inv', 'chaos', 'inv', { style: 'error', label: 'terminate', active: true }),
        ],
        [packet('ch-inv', { style: 'error' }), packet('u-o', { delayMs: 600 }), packet('o-inv', { style: 'error', delayMs: 1300, dropAt: 0.5 }), packet('o-st', { delayMs: 1500 }), packet('o-bill', { delayMs: 1700 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'game-day',
      short: 'Game Day + fitness',
      kind: 'case',
      title: 'Test the people too, and keep checking automatically',
      body: [
        'The “system” includes people and processes, not just machines. A **Game Day** is planned in advance but ideally launched as a surprise for the participants, and tests how the team responds to a realistic but fictional outage. Google’s DiRT exercises have even simulated earthquakes.',
        'Then make the important checks permanent. An **architecture fitness function** is any mechanism that objectively checks an architecture characteristic: a metric, a monitor, a unit test, or a chaos experiment. For example, a test in continuous integration can measure each page’s load time, so every build reports whether pages got slower.',
      ],
      callouts: [
        callout('good-to-know', 'Make chaos runs replayable', 'Random fault injection is not necessarily repeatable. Recording the randomly chosen actions, or just the seed, helps recreate a failing run as a release test. Replay it several times: it can still fail only intermittently, and that tells you how hard it will be to prove the fix.', ['f34']),
      ],
      whatChanged: ['+ Game Day for the on-call team', '+ Fitness function in CI'],
      facts: ['f24', 'f25', 'f30', 'f31'],
      scene: scene(
        'During a Game Day the on-call team responds to a simulated outage, while a fitness function in CI checks page load time on every build.',
        [
          node('team', 'user', 'On-call team', 1, 2, { state: 'active', badge: 'surprise drill' }),
          node('ci', 'worker', 'CI pipeline', 1, 6, { state: 'active', badge: 'page load ≤ budget?' }),
          orders({ state: 'slow', badge: 'simulated outage' }),
          store(),
          internal(),
          billing(),
        ],
        [
          edge('t-o', 'team', 'orders', { label: 'diagnose + recover', active: true }),
          edge('ci-o', 'ci', 'orders', { style: 'async', label: 'fitness function', active: true }),
          ...deps({ active: false }),
        ],
        [packet('t-o'), packet('ci-o', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'costs',
      short: 'What it costs',
      kind: 'tradeoff',
      title: 'Every testing choice trades confidence for speed or risk',
      body: [
        'Small tests are fast and stable, but when they rely on doubles, those never match the real thing exactly. Wide-scope end-to-end tests are realistic but slow, flaky and hard to debug. With protections in place, failure tests on real production traffic can be more realistic than synthetic load tests, at the risk of user-visible pain.',
        'Some behavior is worth the cost. When the product must honor a request to erase a user’s data across every service (GDPR mandates this in Europe), a silent break is high-risk. For that, UDS recommends an end-to-end test that runs periodically in production against live services instead of doubles; here it purges a test user.',
      ],
      callouts: [
        callout('warning', 'Tools are not resilience', 'Running a chaos engineering tool does not make you resilient by itself. What matters is what you learn and fix.', ['f27']),
        callout('good-to-know', 'Before any code', 'A formal specification, for example in TLA+, can be model-checked to find design bugs before code exists. Amazon and Microsoft use TLA+ for systems like S3 and Cosmos DB.', ['f18']),
      ],
      facts: ['f6', 'f7', 'f12', 'f14', 'f17', 'f21', 'f36'],
      scene: scene(
        'A periodic end-to-end test runs in production to confirm that deleting a user removes their data from every service.',
        [
          node('probe', 'worker', 'Periodic E2E test', 1, 4, { state: 'active', badge: 'runs in production' }),
          orders({ badge: 'delete user 42' }),
          store({ state: 'active', badge: 'gone ✓' }),
          internal({ state: 'active', badge: 'gone ✓' }),
          billing({ state: 'active', badge: 'gone ✓' }),
        ],
        [edge('p-o', 'probe', 'orders', { label: 'purge test user', active: true }), ...deps()],
        [packet('p-o'), packet('o-st', { delayMs: 900 }), packet('o-inv', { delayMs: 1100 }), packet('o-bill', { delayMs: 1300 })],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Test small and often, then break it on purpose',
      body: [
        'Keep a pyramid: many small unit tests, fewer integration tests, and a few user-journey end-to-end tests. Prefer real implementations or fakes, and use contract tests where you must mock another team’s service.',
        'Tests only cover failures you can imagine. Load-test each component until it breaks; once overload protections and spare capacity are in place, inject faults in a small slice of production; rehearse with Game Days; and turn key checks into fitness functions.',
      ],
      facts: ['f2', 'f10', 'f14', 'f15', 'f19', 'f21', 'f23', 'f25', 'f30'],
      scene: scene(
        'Recap: a test pyramid guards each change, and a fault injector checks that the system copes with failure in production.',
        [
          node('unit', 'note', 'Test pyramid', 1, 4, { state: 'active' }),
          orders(),
          store(),
          internal(),
          billing(),
          node('chaos', 'worker', 'Fault injector', 7, 7, { sub: 'small slice of prod' }),
        ],
        [edge('u-o', 'unit', 'orders', { active: true }), ...deps({ active: false }), edge('ch-inv', 'chaos', 'inv', { style: 'error' })],
        [packet('u-o', { count: 2 })],
        ['request', 'error'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Bugs get more expensive the later they are found, and tests let you change code without breaking what works.',
      'Tests only cover the failures people can imagine, so you also need to test the running system under stress and real failure.',
    ],
    when: [
      'A relative mix rather than a coverage quota: many unit tests, a smaller fraction of narrow integration tests for external dependencies, and even fewer end-to-end user journeys.',
      'Load and stress tests before you rely on a component under peak traffic.',
      'Chaos experiments once the system has overload protections in place and spare capacity to fall back on.',
    ],
    whenNot: [
      'Do not cover every feature with end-to-end tests; the suite becomes slow, flaky and ignored.',
      'Do not inject failures in production without protections and extra capacity in case they do not work and you need to fail over manually.',
    ],
    how: [
      'Write the smallest test that proves a behavior: use the real dependency when it is fast, deterministic and has few dependencies, otherwise a fake, and mocks last.',
      'Use contract tests so mocks of another team’s service stay true to it.',
      'Load-test each component until it breaks, and check that it recovers on its own.',
      'Inject faults such as killed instances and added latency, and rehearse incidents with Game Days.',
    ],
    tradeoffs: [
      'Smaller tests are faster and stabler, but the doubles they often use are less realistic; larger tests are more realistic but slow and flaky.',
      'Production experiments can be more realistic than synthetic load tests, at the risk of user-visible pain.',
      'Random chaos runs are not necessarily repeatable; recording their actions or seed helps recreate a run, and repeated replays show how reproducible it is.',
    ],
    facts: ['f1', 'f2', 'f5', 'f6', 'f8', 'f9', 'f10', 'f12', 'f14', 'f15', 'f19', 'f20', 'f21', 'f25', 'f26', 'f34', 'f36'],
  },
  quiz: [
    {
      q: 'Your end-to-end suite fails randomly about once a day. What is the main danger?',
      options: [
        'It uses too much CPU',
        'Developers stop trusting it and start ignoring its failures',
        'It finds too many real bugs',
        'There is no danger if it passes on rerun',
      ],
      answer: 1,
      explain: 'Intermittently failing tests are nearly as bad as no tests, because people stop trusting them and eventually ignore their failures.',
      facts: ['f9'],
    },
    {
      q: 'You need to test code that talks to another team’s service. Which approach does UDS suggest for integration tests?',
      options: [
        'Always call their production service',
        'Skip the dependency entirely',
        'Mock it, and back the mock with a contract test that their suite also runs',
        'Use a stub that returns a fixed value for every call',
      ],
      answer: 2,
      explain: 'A contract defines a request and expected response. Your test uses it to mock the dependency, and the dependency’s own suite replays it to make sure the response stays valid.',
      facts: ['f15'],
    },
    {
      q: 'What does Netflix’s Chaos Monkey do?',
      options: [
        'Generates random unit tests',
        'Turns off random machines in production during certain hours',
        'Fuzzes API inputs in staging',
        'Simulates an earthquake for the on-call team',
      ],
      answer: 1,
      explain: 'Chaos Monkey turns off random machines in production during certain hours of the day, so engineers must build systems that survive it.',
      facts: ['f26'],
    },
  ],
  sources: [
    // SOURCES-START
    { id: 'f1', claim: "The longer it takes to detect a bug, the more expensive it becomes to fix; tests catch bugs early, but their real benefit shows up later, when developers change the code without breaking expected behaviors.", cite: "UDS p.297" },
    { id: 'f2', claim: "Testing cannot predict every state a complex distributed application can get into; however exhaustive the coverage, tests only cover failures developers can imagine, not complex emergent behavior that appears in production.", cite: "UDS p.297" },
    { id: 'f3', claim: "The scope of a test (the code paths it actually tests, the system under test) decides whether it is a unit, integration or end-to-end test.", cite: "UDS p.298" },
    { id: 'f4', claim: "A unit test validates the behavior of a small part of the codebase, such as one class, and a good one uses only public interfaces and tests state changes and behaviors, so refactoring should not break it.", cite: "UDS p.298" },
    { id: 'f5', claim: "An integration test verifies that a service can interact with an external dependency as expected; a narrow integration test exercises only the code paths that talk to one dependency.", cite: "UDS p.298" },
    { id: 'f6', claim: "An end-to-end test validates behavior that spans multiple services, such as a user-facing scenario; such tests usually run in shared environments like staging or production and are slow and more prone to intermittent failures.", cite: "UDS p.299" },
    { id: 'f7', claim: "When an end-to-end test fails it is often not obvious which service caused it, but these tests can uncover issues that smaller tests cannot, like unanticipated side effects and emergent behaviors.", cite: "UDS p.299" },
    { id: 'f8', claim: "A user journey test simulates a multi-step interaction (for example create, modify and cancel an order) and usually takes less time than splitting the journey into separate end-to-end tests.", cite: "UDS p.299" },
    { id: 'f9', claim: "Intermittently failing tests are nearly as bad as no tests, because developers stop trusting them and eventually ignore their failures.", cite: "UDS p.299" },
    { id: 'f10', claim: "A good trade-off is a large number of unit tests, a smaller fraction of integration tests and even fewer end-to-end tests: the test pyramid.", cite: "UDS pp.299–300" },
    { id: 'f11', claim: "A small test runs in one process without blocking calls or I/O; an intermediate test runs on one node with local I/O; a large test needs multiple nodes, so it is slower and flakier.", cite: "UDS p.300" },
    { id: 'f12', claim: "The larger a test, the longer it takes and the flakier it becomes, so you should write the smallest possible test for a given behavior, for example by using a test double.", cite: "UDS p.300" },
    { id: 'f13', claim: "A fake is a lightweight implementation that behaves like the real one (such as an in-memory database), a stub always returns the same value, and a mock has expectations about how it is called.", cite: "UDS pp.300–301" },
    { id: 'f14', claim: "Test doubles do not behave like the real implementation in every nuance; prefer the real implementation when it is fast, deterministic and has few dependencies, then a fake from the dependency's owners, and use stubs or mocks only as a last resort.", cite: "UDS p.301" },
    { id: 'f15', claim: "A contract test defines a request to an external dependency and its expected response; the client's test mocks the dependency with that contract, and the dependency's own test suite replays the same contract to make sure the response stays valid.", cite: "UDS p.301" },
    { id: 'f16', claim: "In UDS's example the service under test talks to a data store, an internal service owned by another team and a third-party billing API; if the endpoint under test does not call the internal service it can safely be mocked, if the data store has an in-memory fake that can be used, and if no billing fake is available the provider might offer a testing endpoint that issues fake transactions.", cite: "UDS pp.301–302" },
    { id: 'f17', claim: "When the product must honor a request to purge a user's data across the entire application stack (in Europe GDPR mandates this), the risk of it silently breaking is high, so UDS recommends an end-to-end test that runs periodically in production and uses live services rather than test doubles.", cite: "UDS pp.302–303" },
    { id: 'f18', claim: "A formal specification, such as one written in TLA+, can be model-checked to find subtle bugs and design flaws before any code is written; Amazon and Microsoft use TLA+ for systems like S3 and Cosmos DB.", cite: "UDS p.303" },
    { id: 'f19', claim: "Load test components until they break: under overload a component should ideally start serving errors or degraded results without significantly reducing its rate of successful requests; one highly susceptible to cascading failure crashes or serves a very high error rate, while a better designed one rejects a few requests and survives.", cite: "SRE ch \"Addressing Cascading Failures\" § Test Until Failure and Beyond" },
    { id: 'f20', claim: "Also test how a component returns to normal load after being pushed far beyond it, for example whether it leaves a degraded mode without human intervention.", cite: "SRE ch \"Addressing Cascading Failures\" § Test Until Failure and Beyond" },
    { id: 'f21', claim: "If protections are in place, failure tests in a small slice of production can be more realistic than synthetic load tests, such as quickly reducing task counts, losing a cluster's worth of capacity, or blackholing backends; keep extra capacity in case automatic protections fail and you need to manually fail over.", cite: "SRE ch \"Addressing Cascading Failures\" § Test Until Failure and Beyond" },
    { id: 'f22', claim: "Stress tests find the limits of a web service, answering questions such as how full a database can get before writes fail or how many queries per second an application server can take before it is overloaded.", cite: "SRE ch \"Testing for Reliability\" § Stress test" },
    { id: 'f23', claim: "Chaos Engineering is the discipline of experimenting on a system in order to build confidence in its capability to withstand turbulent conditions in production (Principles of Chaos Engineering).", cite: "BM p.513" },
    { id: 'f24', claim: "In resilience engineering the \"system\" includes people, processes and culture as well as software and infrastructure, so chaos engineering is broader than turning off some machines.", cite: "BM pp.513–514" },
    { id: 'f25', claim: "Game Day exercises, planned in advance but ideally launched as a surprise for participants, test how people and processes respond to a realistic but fictional situation; Google's DiRT exercises have simulated large disasters such as earthquakes.", cite: "BM p.514" },
    { id: 'f26', claim: "Netflix's Chaos Monkey turns off random machines in production during certain hours of the day, Chaos Gorilla takes out an entire availability zone, and Latency Monkey simulates slow network connectivity.", cite: "BM pp.514–515" },
    { id: 'f27', claim: "Running a chaos engineering tool does not make you resilient by itself.", cite: "BM p.515" },
    { id: 'f28', claim: "Netflix created the Chaos Monkey when it moved to Amazon's cloud and no longer controlled operations; Chaos Kong simulates the failure of an entire Amazon data center.", cite: "FoSA p.73" },
    { id: 'f29', claim: "Chaos engineering assumes it is not a question of if something will break, but when; anticipating those breakages makes systems much more robust.", cite: "FoSA p.74" },
    { id: 'f30', claim: "An architecture fitness function is any mechanism that gives an objective integrity assessment of an architecture characteristic; fitness functions overlap with metrics, monitors, unit tests and chaos engineering.", cite: "FoSA p.68" },
    { id: 'f31', claim: "FoSA's example: if page load time is important, a fitness function can be a test that measures each page's load time and runs in continuous integration.", cite: "FoSA p.16" },
    { id: 'f32', claim: "Periodically injecting controlled failures in production (chaos testing) makes sure dependencies can cope with the targeted service level instead of relying on better-than-promised behavior, and helps validate that resiliency mechanisms work.", cite: "UDS p.324" },
    { id: 'f33', claim: "Chaos engineering practices inject different kinds of faults, such as latency and service failure, to find weaknesses automatically.", cite: "BSRS ch13 § Fuzz Testing" },
    { id: 'f34', claim: "Statistical techniques such as Chaos Monkey and Jepsen are not necessarily repeatable, so simply rerunning them after a fix does not definitively prove the fault is fixed; a log of the randomly selected actions (sometimes just the random seed) helps recreate a run as a release test, and replaying it a few times shows how hard it will be to later assert that the fault is fixed.", cite: "SRE ch \"Testing for Reliability\" § Testing Disaster" },
    { id: 'f35', claim: "Tests cost time and compute: unit tests usually finish in milliseconds on a laptop, while bringing up a complete server with its dependencies for a test can take from several minutes to multiple hours.", cite: "SRE ch \"Testing for Reliability\" § System tests" },
    { id: 'f36', claim: "When testing on real production traffic you risk user-visible pain.", cite: "SRE ch \"Addressing Cascading Failures\" § Test Until Failure and Beyond" },
    { id: 'f37', claim: "Because of caching effects, a gradual ramp can give different results than a sudden jump to the expected load, so test both; individual components can have different breaking points, so load test each one separately.", cite: "SRE ch \"Addressing Cascading Failures\" § Test Until Failure and Beyond" },
    // SOURCES-END
  ],
}

export default lesson
