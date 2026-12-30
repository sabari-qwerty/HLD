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

// The fleet of four servers, version numbers, batch sizes and traffic shares are illustrative.
// The pipeline stages and rollout rules come from UDS ch30 (f6–f23).
const lb = (extra: Partial<DNode> = {}) => node('lb', 'loadbalancer', 'Load balancer', 3, 4, { state: 'active', ...extra })
const users = (extra: Partial<DNode> = {}) => node('users', 'client', 'Users', 0, 4, { state: 'active', ...extra })
const srv = (n: number, extra: Partial<DNode> = {}) => node(`s${n}`, 'server', `Server ${n + 1}`, 8, 1 + n * 2, { sub: 'v1', ...extra })
const fleet = (f: (n: number) => Partial<DNode> = () => ({})) => [0, 1, 2, 3].map((n) => srv(n, f(n)))
const toSrv = (f: (n: number) => Partial<DEdge> = () => ({})) => [0, 1, 2, 3].map((n) => edge(`lb-s${n}`, 'lb', `s${n}`, f(n)))
const usersToLb = (extra: Partial<DEdge> = {}) => edge('u-lb', 'users', 'lb', { active: true, ...extra })
const pipeline = (extra: Partial<DNode> = {}) => node('cd', 'worker', 'CD pipeline', 3, 0, { state: 'active', ...extra })

const lesson: Lesson = {
  num: 89,
  slug: 'ci-cd-rollouts',
  title: 'CI/CD, safe rollouts & rollbacks',
  summary: 'Replace big manual releases with an automated pipeline: fast checks and a teammate’s review on every change, then a build, a pre-production test, a production canary and health checks that stop the rollout and either roll back automatically or page the on-call engineer.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['testing-chaos', 'encoding-schema-evolution'],
  learn: [
    'Why big manual releases fail more often',
    'The four stages: review, build, pre-prod, prod',
    'Canaries, rolling waves and bake time',
    'Stopping on bad health signals: automatic rollback or paging on-call',
    'Rollback-safe changes and feature toggles',
  ],
  steps: [
    step({
      id: 'release-day',
      short: 'Release day',
      kind: 'problem',
      title: 'Shipping is slow, scary and manual',
      body: [
        'A team ships its web service by hand. Someone copies the new build to each server, restarts it, and then watches dashboards and alerts in case it needs undoing.',
        'Because a release is painful, it does not happen often. Weeks of changes pile up and go out together. When that big release breaks, it is hard to tell which of the many changes did it.',
      ],
      metrics: [metric('changes', 'Changes per release', '60'), metric('cadence', 'Releases', 'monthly')],
      facts: ['f1', 'f2'],
      scene: scene(
        'An engineer manually pushes a large batch of changes to every server at once while users keep sending traffic. The numbers are illustrative.',
        [users(), lb(), ...fleet(() => ({ state: 'active' })), node('eng', 'user', 'Engineer', 3, 0, { badge: '60 changes (illustrative)' })],
        [usersToLb(), ...toSrv(() => ({ active: true })), edge('e-lb', 'eng', 'lb', { style: 'async', label: 'copy + restart by hand', active: true })],
        [packet('u-lb', { count: 2 }), ...[0, 1, 2, 3].map((n) => packet(`lb-s${n}`, { delayMs: 900 + n * 200 }))],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'script-it',
      short: 'Script: all at once',
      kind: 'naive',
      title: 'First try: a script that deploys everywhere at once',
      body: [
        'To save time, the team writes a script. After a merge it builds the code and pushes the new version to every server at the same moment. No more copying by hand.',
        'It is faster, but it is still “blind”: the script does not watch how the new version behaves, and it changes the whole fleet in one go.',
      ],
      whatChanged: ['+ Deploy script (all servers at once)'],
      facts: ['f3', 'f36'],
      scene: scene(
        'A deploy script pushes v2 to all four servers at the same time.',
        [users(), lb(), ...fleet(() => ({ state: 'new', sub: 'v2' })), pipeline({ label: 'Deploy script', sub: 'push to all' })],
        [usersToLb(), ...toSrv(() => ({ active: true })), ...[0, 1, 2, 3].map((n) => edge(`cd-s${n}`, 'cd', `s${n}`, { style: 'async', active: true }))],
        [0, 1, 2, 3].map((n) => packet(`cd-s${n}`, { style: 'async', delayMs: n * 100 })),
        ['request', 'async'],
      ),
    }),
    step({
      id: 'everyone-down',
      short: 'Everything breaks',
      kind: 'break',
      title: 'One bad build takes down every server',
      body: [
        'Version 2 is missing a configuration setting and crashes on startup. Because the script deployed it everywhere at once, every server is now down, and every user sees errors.',
        'Releasing changes is one of the main sources of production failures. A blind release that throws an exception at startup can cause a catastrophic outage.',
      ],
      metrics: [metric('down', 'Servers down', '4 of 4', [], true)],
      facts: ['f4', 'f36'],
      scene: scene(
        'All four servers crash on startup with v2, and every user request fails.',
        [users({ state: 'failed' }), lb({ state: 'failed', badge: 'no healthy servers' }), ...fleet(() => ({ state: 'failed', sub: 'v2: crash on start' }))],
        [usersToLb({ style: 'error' }), ...toSrv(() => ({ style: 'error', broken: true }))],
        [packet('u-lb', { style: 'error', count: 2 }), ...[0, 1, 2, 3].map((n) => packet(`lb-s${n}`, { style: 'error', delayMs: 900, dropAt: 0.6 }))],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'pipeline-stages',
      short: 'Review, build, test',
      kind: 'technique',
      title: 'A pipeline with stages: review, build, pre-production',
      body: [
        'One useful model splits the path to production into four stages: **review**, **build**, **pre-production**, **production**. On a pull request, the code is compiled, statically analyzed and run through small, fast tests, and these checks should finish within a few minutes. Passing checks does not approve the change: a teammate reviews and approves it, asking for example whether it has tests and metrics and whether it can be rolled back safely.',
        'After merging, the build packages a deployable **artifact**. That artifact first goes to a **pre-production** environment. It is not as realistic as production, but it catches hard failures such as a crash at startup from a missing setting, and runs end-to-end tests, much faster than a production release would.',
      ],
      callouts: [
        callout('warning', 'Config is code too', 'Configuration changes applied globally without review or testing are one of the most common causes of production failures. Put config, and infrastructure as code, through the same pipeline.', ['f9', 'f10']),
      ],
      whatChanged: ['+ Review with checklist', '+ Build artifact', '+ Pre-production environment'],
      facts: ['f6', 'f7', 'f8', 'f11', 'f12', 'f13'],
      scene: scene(
        'A change flows from review to build to pre-production, where the startup crash is caught before production is touched.',
        [
          node('pr', 'note', 'Pull request', 0, 2, { state: 'active', sub: 'tests + review' }),
          node('build', 'worker', 'Build', 3, 2, { state: 'active', sub: 'artifact v2' }),
          node('pre', 'server', 'Pre-production', 6, 2, { state: 'failed', badge: 'crash at startup caught' }),
          node('prod', 'region', 'Production', 10, 2, { sub: 'still v1', state: 'active' }),
          users({ x: 10, y: 6 }),
        ],
        [
          edge('pr-b', 'pr', 'build', { active: true }),
          edge('b-pre', 'build', 'pre', { active: true }),
          edge('pre-prod', 'pre', 'prod', { style: 'error', label: 'blocked', broken: true }),
          edge('u-prod', 'users', 'prod', { active: true }),
        ],
        [packet('pr-b'), packet('b-pre', { delayMs: 900 }), packet('pre-prod', { style: 'error', delayMs: 1800, dropAt: 0.4 }), packet('u-prod', { delayMs: 300 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'canary',
      short: 'Canary first',
      kind: 'technique',
      title: 'In production, start with a canary',
      body: [
        'Pre-production is never identical to production, and tests never cover every case, so some bugs will reach production. Limit the damage: release the artifact to a **small number of servers first**, a **canary**, and compare them with the rest.',
        'Watch metrics users actually feel. For a web frontend, HTTP error codes and response latency are usually better signals than CPU usage. If the canary looks healthy, carry on. If not, only a small share of traffic was routed to the candidate. That limits direct exposure, not all impact: the canary and the rest of the fleet often share backends and data stores, so a bad canary can still hurt other users.',
      ],
      callouts: [
        callout('key-idea', 'Compare, don’t just time-travel', 'Comparing “before” and “after” a full switch is risky, because metrics change over time on their own. Compare the canary with a **control**, servers still on the old version, over the same period.', ['f34', 'f39']),
        callout('warning', 'Shared dependencies leak', 'If the canary and the control share a database or a backend, a bad canary can degrade the control too, and both metrics move together. Also check absolute measures such as your SLOs.', ['f38']),
      ],
      whatChanged: ['+ Canary: 1 server on v2', '+ Health check on errors and latency'],
      metrics: [metric('canary', 'Traffic on v2', '25%')],
      facts: ['f14', 'f30', 'f32', 'f33', 'f34', 'f38', 'f39'],
      scene: scene(
        'One server runs v2 as a canary and takes part of the traffic; the pipeline compares its errors and latency with the three v1 servers. The traffic share is illustrative.',
        [users(), lb(), ...fleet((n) => (n === 0 ? { state: 'new', sub: 'v2 canary', badge: 'errors, latency within threshold' } : { state: 'active' })), pipeline({ sub: 'compare canary vs v1' })],
        [usersToLb(), ...toSrv(() => ({ active: true })), edge('cd-s0', 'cd', 's0', { style: 'response', label: 'watch', active: true })],
        [packet('u-lb', { count: 2 }), packet('lb-s0', { delayMs: 900 }), packet('lb-s1', { delayMs: 1000 }), packet('lb-s2', { delayMs: 1100 }), packet('lb-s3', { delayMs: 1200 }), packet('cd-s0', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'waves-bake',
      short: 'Waves and bake time',
      kind: 'technique',
      title: 'Roll out in waves, and let each wave bake',
      body: [
        'If the canary is healthy, release to the rest of the fleet **incrementally**. While a server is being updated it cannot serve, so the others pick up the slack. That only avoids a slowdown if enough spare capacity is left during the deployment; with it, a rolling update lets you deploy new versions without downtime.',
        'Wait between waves. Some problems only appear later, such as a slowdown that shows only at peak time, so give each step **bake time**. Across regions, start with a low-traffic region and speed up as confidence grows: one region, then a bigger one, then several at once.',
      ],
      callouts: [
        callout('good-to-know', 'Look around, not just at yourself', 'Also watch the upstream and downstream services. A rollout can hurt a neighbour without changing your own metrics.', ['f18']),
      ],
      whatChanged: ['+ Rolling waves', '+ Bake time between waves'],
      metrics: [metric('done', 'Servers on v2', '2 of 4'), metric('bake', 'Bake time', '30 min', [], true)],
      facts: ['f14', 'f15', 'f16', 'f19', 'f24'],
      scene: scene(
        'Two servers run v2 and the pipeline waits out the bake time before the next wave. Counts and times are illustrative.',
        [
          users(),
          lb(),
          ...fleet((n) => (n < 2 ? { state: 'active', sub: 'v2' } : n === 2 ? { state: 'dimmed', sub: 'next wave' } : { state: 'active' })),
          pipeline({ badge: 'baking 30 min (illustrative)' }),
        ],
        [usersToLb(), ...toSrv((n) => ({ active: n !== 2 }))],
        [packet('u-lb', { count: 2 }), packet('lb-s0', { delayMs: 900 }), packet('lb-s1', { delayMs: 1100 }), packet('lb-s3', { delayMs: 1300 })],
      ),
    }),
    step({
      id: 'auto-rollback',
      short: 'Automatic rollback',
      kind: 'technique',
      title: 'When a health signal turns red, stop and roll back',
      body: [
        'After every step the pipeline checks the artifact’s health: end-to-end test results, latency and error metrics, and alerts. When something degrades, it **stops**. Then it either rolls back automatically or pages the on-call engineer, who decides whether to retry that stage or roll back the release.',
        'In this example the canary catches the failure, so the bad version reached only that one server, and the rollback puts it back on the known-good version. A regression that shows up later, after bake time, may already be running on earlier waves, and all of them need rolling back.',
      ],
      callouts: [
        callout('key-idea', 'The pipeline is a control loop', 'It monitors the service, compares it with what healthy looks like, and acts: it stops on clear evidence of a problem, and may roll back on its own. That removes the human staring at dashboards, but not the on-call engineer who answers its alerts.', ['f20', 'f36']),
      ],
      whatChanged: ['+ Stop on bad health', '+ Roll back to v1 (or page on-call)'],
      metrics: [metric('hit', 'Servers that got the bad build (caught in canary)', '1 of 4', [], true)],
      facts: ['f17', 'f19', 'f20', 'f36'],
      scene: scene(
        'The canary’s error rate jumps, the pipeline halts the rollout and rolls that server back to v1, and the other servers never receive the bad build.',
        [users(), lb(), ...fleet((n) => (n === 0 ? { state: 'failed', sub: 'v2 → v1', badge: 'errors ↑' } : { state: 'active', sub: 'v1' })), pipeline({ state: 'failed', badge: 'halt + roll back' })],
        [usersToLb(), ...toSrv((n) => ({ active: n !== 0 })), edge('cd-s0', 'cd', 's0', { style: 'error', label: 'roll back', active: true })],
        [packet('cd-s0', { style: 'error' }), packet('u-lb', { delayMs: 300 }), packet('lb-s1', { delayMs: 1200 }), packet('lb-s2', { delayMs: 1400 }), packet('lb-s3', { delayMs: 1600 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'cant-roll-back',
      short: 'When rollback fails',
      kind: 'break',
      title: 'Some changes cannot be rolled back',
      body: [
        'In this scenario, one release switches both a producer and its consumer to a new message format. Something else in it goes wrong, and the pipeline rolls both back to v1. The producer goes back to writing the old format, but messages it already wrote in the new format are still in the queue, and the rolled-back consumer cannot read them. The rollback did not fix things.',
        'Rolling forward with a hotfix is much riskier than rolling back. A very common cause of this trap is changing the serialization format used for storage or for calls between services.',
      ],
      facts: ['f21', 'f25'],
      scene: scene(
        'Both services are rolled back to v1. The producer writes the old format again, but new-format messages written before the rollback are still queued, and the v1 consumer cannot parse them.',
        [
          node('prod', 'service', 'Producer', 1, 4, { state: 'active', sub: 'rolled back to v1: old format' }),
          node('q', 'queue', 'Messages', 5, 4, { state: 'slow', badge: 'new-format msgs still queued' }),
          node('cons', 'service', 'Consumer', 10, 4, { state: 'failed', sub: 'rolled back to v1', badge: 'cannot parse' }),
        ],
        [
          edge('p-q', 'prod', 'q', { active: true, label: 'old format' }),
          edge('q-c', 'q', 'cons', { style: 'error', active: true, label: 'new-format msg' }),
        ],
        [packet('p-q'), packet('q-c', { style: 'error', delayMs: 900, dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'expand-contract',
      short: 'Prepare, activate',
      kind: 'technique',
      title: 'Split risky changes into steps you can each undo',
      body: [
        'Rule of thumb: every change should be backward compatible. Split an incompatible change into three releases that are each safe to roll back. **Prepare**: the consumer learns to read both the old and new formats, and this release finishes rolling out to every consumer before anything writes the new format. **Activate**: the producer starts writing the new format. If activate goes wrong, roll back only the producer: the consumer keeps reading both formats, so the new-format messages already queued are still processed.',
        '**Cleanup**: the consumer drops the old format. Release it only once you are confident activate will not be rolled back, and once no old-format data is left to read: queued, retained or replayable messages have drained or been migrated. Data outlives code.',
        'During a rolling update, old and new code run side by side, so you need both backward compatibility (new code reads old data) and forward compatibility (old code reads new data). An automated upgrade-downgrade test in pre-production can check that a change really is safe to roll back.',
      ],
      whatChanged: ['+ Prepare → activate → cleanup', '+ Roll back activate by reverting only the producer', '+ Upgrade-downgrade test'],
      facts: ['f21', 'f22', 'f23', 'f24', 'f25', 'f37'],
      scene: scene(
        'Step 1: every consumer is updated to read both formats. Step 2: only then does the producer switch to the new format; rolling it back reverts just the producer while consumers keep reading both. Step 3: the old format is dropped only after old messages have drained or been migrated and the rollback window has passed.',
        [
          node('prod', 'service', 'Producer', 1, 4, { state: 'active', sub: '2. activate: writes new format' }),
          node('q', 'queue', 'Messages', 5, 4, { state: 'active', badge: 'old + new' }),
          node('cons', 'service', 'Consumer', 10, 4, { state: 'active', sub: '1. prepare: reads both (all servers)' }),
          node('rb', 'note', 'If activate fails', 1, 7, { sub: 'producer → v1, consumer still reads both' }),
          node('later', 'note', '3. cleanup later', 10, 7, { sub: 'drop old format after old msgs drained + rollback window over' }),
        ],
        [edge('p-q', 'prod', 'q', { active: true }), edge('q-c', 'q', 'cons', { active: true }), edge('p-rb', 'prod', 'rb', { style: 'async' }), edge('c-l', 'cons', 'later', { style: 'async' })],
        [packet('p-q'), packet('q-c', { delayMs: 900 }), packet('q-c', { style: 'response', delayMs: 1300 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'deploy-vs-release',
      short: 'Deploy ≠ release',
      kind: 'case',
      title: 'Deploy the code, release the feature later',
      body: [
        '**Deployment** installs a version in an environment. **Release** makes a feature available to users. Separating them lets you check that a new version works in production before you route user traffic to it.',
        'In a **blue-green** deployment, the new version (green) runs next to the live one (blue), and user traffic is switched to green only after green checks out. With **feature toggles**, new code is deployed switched off; later, once it is serving users, the feature is turned on for a small group first, which can help implement a canary release, and switched off again if it causes trouble.',
      ],
      callouts: [
        callout('good-to-know', 'Faster and safer together', 'In Accelerate’s research, high-performing companies deployed more often than low performers and had much lower change failure rates.', ['f35']),
      ],
      whatChanged: ['+ Blue and green environments', '+ Feature toggle for new checkout'],
      facts: ['f26', 'f27', 'f28', 'f29', 'f30', 'f31', 'f35'],
      scene: scene(
        'Phase 1: blue serves all users while green, with the new checkout toggled off, gets only smoke checks. Phase 2, after the switch to green: the feature toggle turns the new checkout on for a beta group.',
        [
          users(),
          lb({ badge: 'phase 1: switch when green is OK' }),
          node('blue', 'region', 'Blue (live)', 8, 2, { state: 'active', sub: 'v1' }),
          node('green', 'region', 'Green (new)', 8, 6, { state: 'new', sub: 'v2, checkout toggle off' }),
          node('flag', 'note', 'Feature toggle', 3, 7, { sub: 'phase 2, after switch: on for beta group' }),
        ],
        [usersToLb(), edge('lb-b', 'lb', 'blue', { active: true }), edge('lb-g', 'lb', 'green', { label: 'smoke check only' }), edge('f-g', 'flag', 'green', { style: 'async' })],
        [packet('u-lb', { count: 2 }), packet('lb-b', { delayMs: 900 }), packet('lb-g', { delayMs: 1600 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'costs',
      short: 'Safety vs speed',
      kind: 'tradeoff',
      title: 'Each safety step makes releases slower',
      body: [
        'Every extra stage, wave and bake period makes a release take longer to reach users. It buys confidence only when it exercises relevant traffic and watches meaningful health signals; a long wait on an endpoint nobody calls proves little. A good pipeline balances safety and speed, for example by gating bake time on requests seen, and by shortening bake time and widening waves once early stages pass.',
        'Safe CD also needs real investment: safeguards, monitoring, pre-production health signals as good as production’s, spare capacity during rollouts, and discipline to keep every change backward compatible.',
      ],
      facts: ['f4', 'f5', 'f6', 'f13', 'f14', 'f15', 'f16', 'f17', 'f19', 'f21'],
      scene: scene(
        'The full pipeline: review, build, pre-production, a canary, then rolling waves across the fleet with health checks between them.',
        [
          node('pr', 'note', 'Review', 0, 1, { state: 'active' }),
          node('build', 'worker', 'Build', 3, 1, { state: 'active' }),
          node('pre', 'server', 'Pre-prod', 6, 1, { state: 'active' }),
          node('can', 'server', 'Canary', 9, 1, { state: 'active', sub: 'bake' }),
          node('fleet', 'region', 'Fleet waves', 9, 5, { state: 'active', sub: 'region by region' }),
          users({ x: 3, y: 5, state: 'idle', label: 'Users wait for features' }),
        ],
        [
          edge('pr-b', 'pr', 'build', { active: true }),
          edge('b-pre', 'build', 'pre', { active: true }),
          edge('pre-can', 'pre', 'can', { active: true }),
          edge('can-f', 'can', 'fleet', { active: true, label: 'after bake time' }),
          edge('f-u', 'fleet', 'users', { style: 'response' }),
        ],
        [packet('pr-b'), packet('b-pre', { delayMs: 800 }), packet('pre-can', { delayMs: 1600 }), packet('can-f', { delayMs: 2600, durationMs: 1400 }), packet('f-u', { style: 'response', delayMs: 4200 })],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Small changes, shipped gradually, undone automatically',
      body: [
        'Automate the whole release: fast automated checks plus a teammate’s review on every change, a build artifact, a pre-production check, then a canary and rolling waves in production with bake time in between.',
        'Watch health signals at every step. When they turn bad, stop, and either roll back automatically or page the on-call engineer. Keep every change backward compatible so a rollback actually works: readers handle both formats before any writer switches, and old formats are retired only after old data is gone and rollback is unlikely. Separate deploying code from releasing features.',
      ],
      facts: ['f3', 'f6', 'f7', 'f8', 'f14', 'f17', 'f19', 'f20', 'f21', 'f22', 'f25', 'f26', 'f37'],
      scene: scene(
        'Recap: the pipeline releases v2 to a canary, watches its health, then continues wave by wave across the fleet.',
        [users(), lb(), ...fleet((n) => (n === 0 ? { state: 'active', sub: 'v2 canary' } : { state: 'active' })), pipeline({ sub: 'watch, then continue' })],
        [usersToLb(), ...toSrv(() => ({ active: true })), edge('cd-s0', 'cd', 's0', { style: 'response', label: 'healthy?' })],
        [packet('u-lb', { count: 2 }), ...[0, 1, 2, 3].map((n) => packet(`lb-s${n}`, { delayMs: 900 + n * 200 }))],
      ),
    }),
  ],
  wwh: {
    why: [
      'Manual releases happen rarely, so changes are batched, releases fail more often, and the breaking change is harder to find.',
      'Releasing changes is one of the main sources of production failures, so each release needs safeguards rather than a human watching dashboards.',
    ],
    when: [
      'Whenever a team ships changes regularly to a service with real users, especially across many servers or regions.',
      'Canaries and rolling waves whenever you can route part of the traffic to a new version and compare it.',
    ],
    whenNot: [
      'Do not deploy everywhere at once, even with automation, if nothing watches the new version’s health.',
      'Do not rely on rollback for a change that is not backward compatible; split it into rollback-safe steps first.',
    ],
    how: [
      'Run every change through review, build, pre-production and production stages.',
      'In production, release to a canary first, then to the fleet in waves, with bake time between them.',
      'Gate each step on health signals such as errors, latency, alerts and end-to-end tests; on a bad signal, stop and either roll back automatically or page the on-call engineer.',
      'Make changes backward compatible (prepare, activate, cleanup), and separate deployment from release with blue-green or feature toggles.',
    ],
    tradeoffs: [
      'More stages and longer bake times always make releases slower, and add confidence only when they exercise relevant traffic and watch meaningful signals.',
      'Incremental rollouts need enough spare capacity while some servers are being updated, or the rest slow down.',
      'Safe CD requires significant investment in safeguards, monitoring and automation.',
    ],
    facts: ['f1', 'f4', 'f5', 'f6', 'f14', 'f15', 'f17', 'f19', 'f20', 'f22', 'f26', 'f27', 'f29', 'f36'],
  },
  quiz: [
    {
      q: 'Why do rare, manual releases tend to fail more often?',
      options: [
        'Manual steps are always typed wrong',
        'Many changes get batched together, so failures are more likely and the breaking change is harder to find',
        'Servers dislike being restarted by hand',
        'They do not; rare releases are safer',
      ],
      answer: 1,
      explain: 'When releasing is manual it happens rarely, so days or weeks of changes ship together, increasing the chance of failure and making the culprit harder to pinpoint.',
      facts: ['f1'],
    },
    {
      q: 'A canary server looks healthy right after the deploy. Why wait before the next wave?',
      options: [
        'To let the build cache warm up',
        'Some problems only appear later, such as a slowdown at peak time',
        'Load balancers need time to learn the new version',
        'Waiting is only needed for database changes',
      ],
      answer: 1,
      explain: 'Bake time gives problems that take a while to show, like peak-time slowdowns, a chance to appear before more of the fleet is changed.',
      facts: ['f19'],
    },
    {
      q: 'You must change a message format between a producer and a consumer. What is the rollback-safe order?',
      options: [
        'Change the producer first, then the consumer',
        'Change both in the same release',
        'Make the consumer read both formats, then switch the producer, then drop the old format',
        'Drop the old format first so nobody uses it',
      ],
      answer: 2,
      explain: 'Prepare (every consumer reads both formats), then activate (producer writes new; if that fails, roll back only the producer while consumers keep reading both), then cleanup (consumer drops old) once old messages have drained or been migrated and rollback is unlikely. While versions overlap you need both directions: new code reading old data and old code reading new data.',
      facts: ['f22', 'f25', 'f37'],
    },
  ],
  sources: [
    // SOURCES-START
    { id: 'f1', claim: "When releasing requires a manual process it won't happen often, so changes from days or weeks are batched together, which makes the release more likely to fail and the breaking change harder to pinpoint.", cite: "UDS p.307" },
    { id: 'f2', claim: "With manual releases the developer also has to watch dashboards and alerts to make sure the release works, or roll it back; UDS calls manual deployments a terrible use of engineering time.", cite: "UDS p.307" },
    { id: 'f3', claim: "Once a change is merged it should be rolled out to production automatically and safely, and the whole release process, including rollbacks, can be automated with a continuous delivery and deployment (CD) pipeline.", cite: "UDS pp.307–308" },
    { id: 'f4', claim: "Releasing changes is one of the main sources of failures, so CD needs significant investment in safeguards, monitoring and automation; if a regression is detected, the artifact is rolled back to the previous version or forward to a next one containing a hotfix.", cite: "UDS p.308" },
    { id: 'f5', claim: "A good CD pipeline strikes a balance between the safety of a rollout and the time it takes to release a change to production.", cite: "UDS p.308" },
    { id: 'f6', claim: "In UDS's model, a code change goes through four stages to reach production: review, build, pre-production rollout and production rollout.", cite: "UDS p.308" },
    { id: 'f7', claim: "When a pull request is submitted, it is compiled, statically analyzed and validated with tests, and none of this should take longer than a few minutes; tests at this stage should be small enough to run on one process or node, with larger tests later in the pipeline.", cite: "UDS pp.308–309" },
    { id: 'f8', claim: "A team member reviews the pull request, checking for example whether it includes tests, metrics, logs and traces, whether it could break production with a backward-incompatible change, and whether it can be rolled back safely.", cite: "UDS p.309" },
    { id: 'f9', claim: "Static assets, end-to-end tests and configuration files should also be version-controlled and go through review and a CD pipeline, because configuration changes applied globally without review or testing are one of the most common causes of production failures.", cite: "UDS p.309" },
    { id: 'f10', claim: "Cloud applications should declare their infrastructure (virtual machines, data stores, load balancers) as code, for example with Terraform, so infrastructure changes are treated like any other software change.", cite: "UDS pp.309–310" },
    { id: 'f11', claim: "In the build stage, the merged repository content is built and packaged into a deployable release artifact.", cite: "UDS p.310" },
    { id: 'f12', claim: "A pre-production environment lacks the realism of production but is useful for catching hard failures, such as a crash at startup from a missing configuration setting, and for running end-to-end tests; releasing to it takes much less time than releasing to production.", cite: "UDS p.310" },
    { id: 'f13', claim: "Pre-production should be assessed with the same health signals as production, so its metrics, alerts and tests do not become second-class.", cite: "UDS p.310" },
    { id: 'f14', claim: "In production, the pipeline should first release the artifact to a small number of instances (also called canary testing) to surface undetected problems before they cause widespread damage, and then release it incrementally to the rest of the fleet if health checks pass.", cite: "UDS p.311" },
    { id: 'f15', claim: "During an incremental release some instances cannot serve traffic while they are being deployed, so there must be enough spare capacity for the rest to pick up the slack.", cite: "UDS p.311" },
    { id: 'f16', claim: "For a multi-region service, the pipeline should start with a low-traffic region and release the remaining regions in sequential stages; it can speed up once early stages succeed, for example one region, then a larger region, then N regions at once.", cite: "UDS p.311" },
    { id: 'f17', claim: "After each step the pipeline checks whether the artifact is healthy, using signals such as end-to-end test results, latency and error metrics, and alerts, and stops and rolls back if it is not.", cite: "UDS p.311" },
    { id: 'f18', claim: "The pipeline should also monitor the health of upstream and downstream services to detect indirect impact of the rollout.", cite: "UDS p.312" },
    { id: 'f19', claim: "The pipeline should wait long enough between steps (bake time) because some issues only appear later, such as a slowdown visible only at peak time; bake time can shrink as confidence builds, and can be gated on the number of requests seen for specific endpoints.", cite: "UDS p.312" },
    { id: 'f20', claim: "When a health signal degrades, the pipeline stops and either rolls back automatically or alerts the on-call engineer, who decides whether to retry the failed stage or roll back.", cite: "UDS p.312" },
    { id: 'f21', claim: "Rolling forward is much riskier than rolling back, so as a rule of thumb every change should be backward compatible; a common cause of incompatibility is changing the serialization format used for persistence or IPC.", cite: "UDS p.312" },
    { id: 'f22', claim: "A backward-incompatible change can be split into backward-compatible steps that can each be rolled back: prepare (the consumer supports old and new formats), activate (the producer writes the new format), and cleanup (the consumer drops the old format once rollback is unlikely).", cite: "UDS pp.312–313" },
    { id: 'f23', claim: "An automated upgrade-downgrade test in pre-production can check whether a change is actually safe to roll back.", cite: "UDS p.313" },
    { id: 'f24', claim: "A rolling upgrade (staged rollout) deploys a new version to a few nodes at a time, checks that it runs smoothly, and works gradually through all nodes, so new versions can be deployed without downtime.", cite: "DDIA p.130" },
    { id: 'f25', claim: "During a rolling upgrade old and new code and old and new data formats can coexist, so both backward compatibility (new code reads old data) and forward compatibility (old code reads new data) are needed.", cite: "DDIA p.130" },
    { id: 'f26', claim: "Deployment is installing a version of the software into an environment, while release is making a system or feature available to users; separating the two lets you check the software works in production before users see failures.", cite: "BM p.342" },
    { id: 'f27', claim: "In a blue-green deployment the new version (green) is deployed alongside the live one (blue); once it is checked, customers are redirected to it, and a problem found before the switch affects no customer.", cite: "BM p.342" },
    { id: 'f28', claim: "Progressive delivery has been described as continuous delivery with fine-grained control over the blast radius; it covers techniques such as feature toggles, canary releases and parallel runs.", cite: "BM pp.342–343" },
    { id: 'f29', claim: "Feature toggles (feature flags) hide deployed functionality behind a switch; they can turn a feature off when it causes problems, and can be set per group of users, which helps implement a canary rollout.", cite: "BM p.343" },
    { id: 'f30', claim: "In a canary release a limited subset of customers sees the new functionality; if there is a problem only that portion is affected, and if it works the rollout is extended until everyone sees it.", cite: "BM p.344" },
    { id: 'f31', claim: "Canary rollouts are now often automated; tools such as Spinnaker can increase the share of calls sent to a new version automatically if error rates stay acceptable.", cite: "BM pp.344–345" },
    { id: 'f32', claim: "Test environments aren't 100% identical to production and tests probably don't cover every scenario, so some defects will reach production; a canary initially exposes just some of the production traffic to the release, so the pipeline can detect defects as quickly as possible with as little impact as possible.", cite: "SREW ch \"Canarying Releases\" § What Is Canarying?" },
    { id: 'f33', claim: "Good canary metrics indicate user-perceivable problems: SLIs are a good starting point, and for a frontend HTTP return codes and response latency are usually better signals than CPU usage.", cite: "SREW ch \"Canarying Releases\" § Selecting and Evaluating Metrics" },
    { id: 'f34', claim: "A before/after evaluation, which replaces the old system fully and compares behavior over time, is risky because it segments by time instead of by population (machines, cookies or other means), and time is one of the biggest sources of change in observed metrics.", cite: "SREW ch \"Canarying Releases\" § Before/After Evaluation Is Risky" },
    { id: 'f35', claim: "Accelerate's research found that high-performing companies deploy more often than low performers and at the same time have much lower change failure rates.", cite: "BM p.341" },
    { id: 'f36', claim: "A CI/CD pipeline that releases a build blindly can cause a catastrophic failure if the build crashes at startup; instead it should release incrementally while monitoring, stop on clear evidence of a problem, and possibly roll back automatically.", cite: "UDS pp.232–233" },
    { id: 'f37', claim: "Data outlives code: a new application version can replace the old one within minutes, but data already stored stays in its original encoding unless it is explicitly rewritten (migrated).", cite: "DDIA p.148" },
    { id: 'f38', claim: "The canary and control may share backends, data stores, networks and other infrastructure, so a bad canary can negatively impact the control and both can change in tandem; absolute measures such as SLOs should also be used.", cite: "SREW ch \"Canarying Releases\" § Dependencies and Isolation" },
    { id: 'f39', claim: "In the chapter's worked example, a small portion of traffic is sent to a canary segment running the release candidate and compared against the control segment; if the canary's error rate is too far from the control's, the deployment is paused and rolled back or a human is contacted.", cite: "SREW ch \"Canarying Releases\" § A Roll Forward Deployment Versus a Simple Canary Deployment" },
    // SOURCES-END
  ],
}

export default lesson
