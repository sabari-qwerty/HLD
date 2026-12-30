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

// The main scenario is UDS's two-replica example (f12, f13, f14). The recovery numbers come from SRE's example (f26).
const clients = (extra: Partial<DNode> = {}) => node('clients', 'client', 'Clients', 1, 4, extra)
const lb = (extra: Partial<DNode> = {}) => node('lb', 'loadbalancer', 'Load balancer', 5, 4, extra)
const repA = (extra: Partial<DNode> = {}) => node('a', 'replica', 'Replica A', 10, 2, extra)
const repB = (extra: Partial<DNode> = {}) => node('b', 'replica', 'Replica B', 10, 6, extra)
const cToLb = (extra: Partial<DEdge> = {}) => edge('c-lb', 'clients', 'lb', { active: true, ...extra })
const lbToA = (extra: Partial<DEdge> = {}) => edge('lb-a', 'lb', 'a', { active: true, ...extra })
const lbToB = (extra: Partial<DEdge> = {}) => edge('lb-b', 'lb', 'b', { active: true, ...extra })

const lesson: Lesson = {
  num: 79,
  slug: 'cascading-failures',
  title: 'Common failure causes & cascading failures',
  summary: 'See what usually breaks distributed systems, and how one small fault can push load onto the survivors until the whole service falls over and stays down.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['why-distributed-is-hard', 'load-balancing', 'leader-follower-replication'],
  learn: [
    'Name the common causes of failures',
    'Why slow calls are silent killers',
    'How overload spreads from node to node',
    'Why the loop can outlive its trigger',
    'Prevent with headroom, recover by shedding',
  ],
  steps: [
    step({
      id: 'two-replicas',
      short: 'Two replicas',
      kind: 'problem',
      title: 'Two replicas share the load',
      body: [
        'Clients query a database through a load balancer. Behind it sit two replicas, A and B. Each one handles about 50 transactions per second.',
        'A **fault** is when a component or a dependency breaks or misbehaves, for example by getting very slow. A **failure** is when users stop getting the service they expect. Some faults never become failures. This lesson is about the ones that do, and how they spread.',
      ],
      metrics: [metric('a-load', 'Replica A load', '~50 TPS', ['f12']), metric('b-load', 'Replica B load', '~50 TPS', ['f12'])],
      facts: ['f1', 'f12', 'f33'],
      scene: scene(
        'Clients reach two replicas through a load balancer, and each replica serves about half the traffic.',
        [clients(), lb({ state: 'active' }), repA({ state: 'active', badge: '~50 TPS' }), repB({ state: 'active', badge: '~50 TPS' })],
        [cToLb(), lbToA(), lbToB()],
        [packet('c-lb', { count: 2 }), packet('lb-a', { delayMs: 900 }), packet('lb-b', { delayMs: 1300 })],
        ['request'],
      ),
    }),
    step({
      id: 'spare-copy',
      short: 'One spare is enough',
      kind: 'naive',
      title: 'First thought: if one dies, the other takes over',
      body: [
        'The beginner’s plan: two replicas means a spare. If B goes away, the load balancer notices, removes B from the pool, and A carries on.',
        'That part works. B suffers a network fault, and the load balancer takes it out. But A must now serve **twice** the requests it served before.',
      ],
      whatChanged: ['− Replica B (network fault)', 'All traffic → Replica A'],
      metrics: [metric('a-load', 'Load offered to replica A', '2× (~100 TPS)', ['f12'], true)],
      facts: ['f12'],
      scene: scene(
        'Replica B drops out after a network fault, so the load balancer sends every request to replica A.',
        [clients(), lb({ state: 'active' }), repA({ state: 'active', badge: '2× load' }), repB({ state: 'failed', badge: 'network fault' })],
        [cToLb(), lbToA(), lbToB({ active: false, broken: true, style: 'error' })],
        [packet('c-lb', { count: 3 }), packet('lb-a', { delayMs: 900, count: 3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'retries-pile-up',
      short: 'Retries pile on',
      kind: 'break',
      title: 'A slows down, and clients make it worse',
      body: [
        'If A cannot keep up, clients see more and more timeouts, and they **retry**, adding even more load. SRE describes what can happen when a server runs short of CPU: requests slow down, more of them are in flight at once, and queues can fill if the load stays above capacity.',
        'Eventually most of A’s requests time out, and the load balancer removes A too. The network fault on B has **cascaded** into a fault on A.',
      ],
      callouts: [
        callout('key-idea', 'Positive feedback', 'A cascading failure grows through positive feedback: one replica failing raises the load and failure risk on the rest, like dominoes.', ['f21']),
      ],
      whatChanged: ['+ Client retries', '− Replica A (timeouts)'],
      facts: ['f11', 'f13', 'f21', 'f22', 'f23', 'f24'],
      scene: scene(
        'Replica A is overloaded: requests time out, clients retry, and the extra load pushes A out of the pool.',
        [clients({ tag: 'retrying' }), lb({ state: 'slow' }), repA({ state: 'failed', badge: 'timeouts' }), repB({ state: 'failed' })],
        [cToLb({ style: 'error', label: 'retry, retry' }), lbToA({ style: 'error' }), lbToB({ active: false, broken: true, style: 'error' })],
        [packet('c-lb', { count: 4 }), packet('lb-a', { style: 'error', delayMs: 600, count: 4, dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'metastable',
      short: 'It will not settle',
      kind: 'break',
      title: 'The fault is gone, but the outage is not',
      body: [
        'B’s network recovers and the load balancer adds it back. Now B is the only replica in the pool, so it is flooded and removed again. The load keeps jumping between replicas even though the original fault is gone.',
        'A failure stuck in a loop like this is called **metastable**. Breaking the loop usually takes a big corrective action, such as briefly blocking traffic to the replicas.',
      ],
      callouts: [
        callout('warning', 'Errors can shrink capacity', 'A load-balancing policy that avoids servers which returned errors takes them out of service, which pushes even more load onto the rest.', ['f27']),
      ],
      facts: ['f13', 'f14', 'f25', 'f27'],
      scene: scene(
        'Replica B rejoins as the only healthy replica, is immediately flooded, and fails again while A is still down.',
        [clients({ tag: 'still retrying' }), lb({ state: 'slow' }), repA({ state: 'failed', badge: 'out of pool' }), repB({ state: 'failed', badge: 'flooded on return' })],
        [cToLb({ style: 'error' }), lbToA({ active: false, broken: true, style: 'error' }), lbToB({ style: 'error' })],
        [packet('c-lb', { count: 4 }), packet('lb-b', { style: 'error', delayMs: 600, count: 4, dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'usual-suspects',
      short: 'The usual suspects',
      kind: 'technique',
      title: 'Know the common causes of failures',
      body: [
        'Hardware fails: disks, memory, power supplies, even whole data centers. Redundancy covers many of these. But systems often fail for more mundane reasons.',
        'In a 2014 study of five data stores, most catastrophic failures came from **bad handling of non-fatal errors**. **Configuration changes** are another leading cause, and their effects can appear hours or days later. Then there are **single points of failure**, like DNS or an expiring TLS certificate.',
      ],
      callouts: [
        callout('good-to-know', 'Bugs that hit every node', 'A bug that crashes every server on the same bad input is correlated across nodes, so it tends to cause many more failures than random hardware faults.', ['f18']),
      ],
      whatChanged: ['+ Checklist: hardware, errors, config, SPOFs'],
      facts: ['f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f17', 'f18', 'f19'],
      scene: scene(
        'Four common starting points for a failure feed into the service: hardware, error handling, configuration and single points of failure.',
        [
          node('hw', 'server', 'Hardware', 1, 1, { sub: 'disks, power, DC' }),
          node('err', 'note', 'Error handling', 1, 7, { sub: 'non-fatal errors' }),
          node('cfg', 'note', 'Config change', 11, 1, { state: 'slow', sub: 'delayed effect' }),
          node('spof', 'dns', 'SPOF', 11, 7, { sub: 'DNS, TLS cert' }),
          node('svc', 'service', 'Your service', 6, 4, { state: 'active' }),
        ],
        ['hw', 'err', 'cfg', 'spof'].map((id) => edge(`${id}-s`, id, 'svc', { style: 'error', active: true })),
        ['hw', 'err', 'cfg', 'spof'].map((id, i) => packet(`${id}-s`, { style: 'error', delayMs: i * 300 })),
        ['error'],
      ),
    }),
    step({
      id: 'slow-not-dead',
      short: 'Slow calls kill',
      kind: 'technique',
      title: 'A slow dependency is a silent killer',
      body: [
        'From the outside, a very slow process is not much different from one that is not running: neither does useful work. But the caller cannot tell whether a reply will ever arrive, so it waits. UDS calls slow network calls the silent killers of distributed systems. Failures this subtle are called **gray failures**.',
        'Waiting also **leaks resources**. A thread blocked on a call with no timeout is never returned to its pool. One stuck call costs one thread, but if calls keep hanging, the bounded pool runs dry. A **timeout** caps how long the caller waits and frees the thread, which helps stop the fault from spreading to the caller. It does not fix the slow dependency.',
      ],
      whatChanged: ['+ Timeout on every network call'],
      facts: ['f8', 'f9', 'f16', 'f33'],
      scene: scene(
        'Repeated hangs on a slow dependency drain the caller’s thread pool. A timeout bounds each wait and frees the thread.',
        [
          node('caller', 'server', 'Caller', 2, 4, { state: 'slow', sub: 'thread pool draining' }),
          node('dep', 'service', 'Slow dependency', 9, 4, { state: 'slow', badge: 'no reply yet' }),
          node('to', 'note', 'Timeout', 5.5, 1, { state: 'new', sub: 'bound the wait, free the thread' }),
        ],
        [edge('c-d', 'caller', 'dep', { active: true, label: 'waiting…' }), edge('to-c', 'to', 'caller', { style: 'async', active: true })],
        [packet('c-d', { count: 3, durationMs: 2400, dropAt: 0.9 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'headroom',
      short: 'Keep headroom',
      kind: 'technique',
      title: 'Prevent it: test limits, keep headroom, reject early',
      body: [
        'SRE’s list, in rough priority order: **load test** each server to find its limit and how it fails, **serve degraded results** when busy, have servers **reject requests** early and cheaply when overloaded, add **rate limits** higher up, and **plan capacity**.',
        'In the two-replica story, with load split evenly and steady incoming traffic, surviving means each replica can absorb its partner’s share, here at least twice its normal load. Capacity planning lowers the odds of a cascade, but it cannot rule one out: losing a big piece of infrastructure or a surprise traffic spike can still overwhelm it.',
      ],
      callouts: [
        callout('good-to-know', 'Small triggers', 'Common triggers include a query of death, updates that affect many tasks at once, new rollouts, growth without new capacity, and planned drains. A tiny event can tip a service that is already on the brink.', ['f30']),
      ],
      whatChanged: ['+ Headroom for a lost replica (illustrative)', '+ Reject when overloaded'],
      metrics: [metric('a-cap', 'Replica A capacity', '≥ 2× normal load')],
      facts: ['f10', 'f12', 'f28', 'f29', 'f30'],
      scene: scene(
        'Illustrative: replica A has enough headroom to take B’s share and rejects the excess cheaply instead of falling over.',
        [clients(), lb({ state: 'active' }), repA({ state: 'active', badge: 'headroom', sub: 'rejects overflow' }), repB({ state: 'failed' })],
        [cToLb(), lbToA(), lbToB({ active: false, broken: true, style: 'error' })],
        [packet('c-lb', { count: 3 }), packet('lb-a', { delayMs: 900, count: 2 }), packet('lb-a', { style: 'response', reverse: true, delayMs: 1800 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'drop-and-ramp',
      short: 'Drop, then ramp',
      kind: 'technique',
      title: 'Recover it: cut load far below normal, then ramp',
      body: [
        'A crash loop may not stop when load returns to “normal”. In a separate SRE example, a service healthy at 10,000 QPS starts crash-looping at 11,000 QPS. Dropping to 9,000 will almost certainly not help. If only 10% of servers are healthy, load must fall to about 1,000 QPS.',
        'So fix the trigger first, for example by adding capacity. Then cut load until crashing stops, perhaps to 1% if everything is down. Let servers become healthy, and ramp traffic back up slowly.',
      ],
      callouts: [
        callout('good-to-know', 'Other levers', 'You can also add resources, stop health checks from killing struggling tasks, switch to degraded modes, pause batch jobs, and block queries of death.', ['f32']),
      ],
      metrics: [
        metric('healthy', 'SRE example: healthy at', '10,000 QPS', ['f26']),
        metric('loop', 'SRE example: crash loop at', '11,000 QPS', ['f26']),
        metric('needed', 'SRE example: load to recover (10% healthy)', '~1,000 QPS', ['f26'], true),
      ],
      facts: ['f26', 'f31', 'f32'],
      scene: scene(
        'The load balancer lets only a trickle of traffic through so the replicas can recover, and then ramps traffic up.',
        [clients({ tag: 'most requests held back' }), lb({ state: 'active', sub: 'admits a trickle' }), repA({ state: 'new', badge: 'recovering' }), repB({ state: 'new', badge: 'recovering' })],
        [cToLb({ label: 'shed most traffic' }), lbToA(), lbToB()],
        [packet('c-lb', { count: 4, dropAt: 0.6 }), packet('lb-a', { delayMs: 900, durationMs: 1400 }), packet('lb-b', { delayMs: 1500, durationMs: 1400 })],
        ['request'],
      ),
    }),
    step({
      id: 'pick-battles',
      short: 'Pick your battles',
      kind: 'tradeoff',
      title: 'Every defense costs something',
      body: [
        'You cannot fix every fault, so rank them. Multiply probability by impact to get a risk score, and handle the likely, high-impact faults first.',
        'Defenses have their own trade-offs. Dropping traffic causes a lot of user-visible harm, so drop the least important traffic first. Simple rate limits can leave capacity unused. Even failure detection is a trade-off: declaring a node dead too soon moves its work onto others, and under heavy load that can itself start a cascade.',
      ],
      callouts: [
        callout('anti-pattern', 'Retry storms', 'Clients that retry after timeouts add load right when the server is already struggling.', ['f13', 'f24']),
      ],
      facts: ['f15', 'f20', 'f24', 'f29', 'f34', 'f35'],
      scene: scene(
        'A risk score of likelihood times impact decides which faults get attention first. The ranking shown is illustrative.',
        [
          node('hi', 'note', 'Likely + big impact', 3, 2, { state: 'failed', tag: 'fix now' }),
          node('mid', 'note', 'Rare + big impact', 9, 2, { state: 'slow', tag: 'plan for it' }),
          node('lo', 'note', 'Rare + small impact', 9, 6, { state: 'dimmed', tag: 'can wait' }),
          node('team', 'user', 'Team', 3, 6),
        ],
        [edge('t-hi', 'team', 'hi', { active: true }), edge('t-mid', 'team', 'mid'), edge('t-lo', 'team', 'lo')],
        [packet('t-hi')],
        ['request'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Stop the first domino from tipping the rest',
      body: [
        'Failures often start small and mundane: a bad error handler, a config change, a single point of failure, or a slow call with no timeout. They cascade when the load a broken part sheds lands on survivors without headroom, and when retries add more.',
        'Prevent cascades with timeouts, headroom, early rejection and degraded modes. If one starts, fix the trigger, shed load far below normal, and ramp back slowly. The best defense is to stop faults from spreading between components in the first place.',
      ],
      facts: ['f4', 'f5', 'f6', 'f13', 'f14', 'f16', 'f28', 'f31'],
      scene: scene(
        'Both replicas are healthy again, with headroom and timeouts in place.',
        [clients(), lb({ state: 'active', sub: 'sheds when needed' }), repA({ state: 'active', badge: 'headroom' }), repB({ state: 'active', badge: 'headroom' })],
        [cToLb(), lbToA({ label: 'with timeout' }), lbToB({ label: 'with timeout' })],
        [packet('c-lb', { count: 2 }), packet('lb-a', { delayMs: 900 }), packet('lb-b', { delayMs: 1300 })],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Components depend on each other, so a failure in one raises the chance of failure in others, and the fault can spread until the whole system goes down.',
      'Overload is the most common cause of cascading failures, and once a service is crash-looping it may not recover even when load drops below what it used to handle.',
    ],
    when: [
      'At design time: ask what happens if each component fails, and look for single points of failure.',
      'Any time load moves after a failure, update, drain or rollout, because these can trigger cascades.',
      'During an outage: check recent changes, shed load and ramp back gradually.',
    ],
    whenNot: [
      'Not every fault deserves effort; a low-probability, low-impact fault can wait.',
      'Do not count on capacity planning alone; it lowers the odds of a cascade but cannot rule one out.',
    ],
    how: [
      'Put a timeout on every network call so a hung call cannot hold a thread or connection forever.',
      'Load test to find each server’s limit, keep headroom for a lost peer, and reject excess requests early and cheaply.',
      'Treat configuration like code: version it, test it and roll it out carefully.',
      'To recover, fix the trigger, cut load until crashing stops, let servers become healthy, then ramp up.',
    ],
    tradeoffs: [
      'Dropping traffic protects the system but causes a lot of user-visible harm.',
      'Rate limiting may not stop a failure that has already begun, and simple implementations can leave capacity unused.',
      'Short failure-detection timeouts react faster but can wrongly declare busy nodes dead and add load to the rest.',
    ],
    facts: ['f4', 'f5', 'f7', 'f10', 'f11', 'f15', 'f16', 'f20', 'f22', 'f26', 'f28', 'f29', 'f30', 'f31', 'f34', 'f35'],
  },
  quiz: [
    {
      q: 'Two replicas each serve about 50 TPS. Replica B fails. What happens to replica A’s load?',
      options: ['It stays about the same', 'It roughly doubles', 'It halves', 'It drops to zero'],
      answer: 1,
      explain: 'The load balancer removes B, so A is now sent twice the requests per unit time it served before. Whether A can actually serve them all is another question.',
      facts: ['f12'],
    },
    {
      q: 'In SRE’s example, a service healthy at 10,000 QPS started crash-looping at 11,000 QPS. Only 10% of servers are healthy. Roughly what load lets it stabilize?',
      options: ['9,000 QPS', '5,000 QPS', 'About 1,000 QPS', '11,000 QPS'],
      answer: 2,
      explain: 'With only a small fraction of servers healthy, load must drop far below normal. At 10% healthy, it needs to fall to about 1,000 QPS.',
      facts: ['f26'],
    },
    {
      q: 'A thread calls a dependency with no timeout, and the call never returns. What is the danger?',
      options: [
        'The thread is never returned to its pool, which eventually runs out',
        'The dependency gets faster',
        'The request is retried forever by the database',
        'Nothing, the thread will be freed at shutdown',
      ],
      answer: 0,
      explain: 'A call that never returns keeps its thread, and a bounded pool that keeps losing threads eventually runs out. A timeout bounds the wait and frees the thread, which helps stop the fault from cascading.',
      facts: ['f9', 'f16'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A system has a failure when it no longer provides a service to its users that meets its specification; a failure is caused by a fault, a failure of an internal component or an external dependency, and some faults can be tolerated with no user-visible impact.", cite: "UDS p.251" },
    { id: 'f2', claim: "Any physical part of a machine can fail (disks, memory, power supplies, NICs, CPUs), hardware faults can sometimes corrupt data, and entire data centers can go down because of power cuts or natural disasters.", cite: "UDS p.251" },
    { id: 'f3', claim: "Many infrastructure faults can be addressed with redundancy, yet in reality distributed applications often fail for very mundane reasons.", cite: "UDS p.252" },
    { id: 'f4', claim: "A 2014 study of user-reported failures in five popular distributed data stores found that the majority of catastrophic failures came from incorrect handling of non-fatal errors, and in most cases the bugs could have been caught with simple tests.", cite: "UDS p.252" },
    { id: 'f5', claim: "Configuration changes are one of the leading root causes of catastrophic failures, and their effects can be delayed: an invalid value read only when needed may take effect hours or days later, so configuration should be version-controlled, tested and released like code.", cite: "UDS pp.252–253" },
    { id: 'f6', claim: "A single point of failure (SPOF) is a component whose failure brings the entire system down; humans running manual steps, DNS and an expiring TLS certificate are common examples.", cite: "UDS p.253" },
    { id: 'f7', claim: "SPOFs are ideally found at design time by asking what would happen if each component failed; some can be removed with redundancy, and for the rest the only option is to reduce their blast radius.", cite: "UDS p.254" },
    { id: 'f8', claim: "Slow network calls are the silent killers of distributed systems: a client that does not know whether a response will arrive can wait a long time, and such hard-to-detect gray failures can bring a whole system down.", cite: "UDS p.254" },
    { id: 'f9', claim: "Resource leaks are one of the most common causes of slow processes; for example, a thread that makes a blocking HTTP call without a timeout that never returns is never given back to its pool, and since the pool has a limited maximum size, it eventually runs out of threads if it keeps losing them.", cite: "UDS p.255" },
    { id: 'f10', claim: "Every system has a capacity limit; an organic increase in load gives it time to scale out, but a sudden flood is different, and some surges require rejecting requests to avoid overload.", cite: "UDS p.256" },
    { id: 'f11', claim: "Faults can spread from one process to another until the whole system crumbles, because components depend on each other and a failure in one increases the probability of failure in others.", cite: "UDS pp.256–257" },
    { id: 'f12', claim: "In UDS's example, two database replicas behind a load balancer each handle about 50 transactions per second; when replica B becomes unavailable, the load balancer removes it and replica A must serve twice the requests it served before.", cite: "UDS p.257" },
    { id: 'f13', claim: "If replica A struggles, clients see more timeouts and retry, adding load, until A is also removed from the pool; when B returns it is flooded as the only replica and is removed again, so the load keeps jumping between replicas even after the original fault is gone.", cite: "UDS pp.257–258" },
    { id: 'f14', claim: "Failures caught in such a feedback loop are called metastable; a big corrective action, such as temporarily blocking traffic to the replicas, is usually needed to break the loop, and the best prevention is to stop faults from spreading between components in the first place.", cite: "UDS p.258" },
    { id: 'f15', claim: "Not every fault needs action: multiplying a fault's probability by its impact gives a risk score that helps prioritise which faults to address first.", cite: "UDS pp.258–259" },
    { id: 'f16', claim: "Timeouts on network calls detect connectivity faults and stop them cascading from one component to another; a call without a timeout may never return, leaking resources.", cite: "UDS p.271" },
    { id: 'f17', claim: "DDIA lists cascading failures, where a small fault in one component triggers a fault in another, which triggers further faults, as a kind of systematic software error.", cite: "DDIA p.29" },
    { id: 'f18', claim: "Systematic faults such as a bug that crashes every application server on one bad input are correlated across nodes, so they tend to cause many more system failures than uncorrelated hardware faults.", cite: "DDIA p.28" },
    { id: 'f19', claim: "One study of large internet services found that configuration errors by operators were the leading cause of outages, while hardware faults played a role in only 10–25% of outages.", cite: "DDIA p.29" },
    { id: 'f20', claim: "Declaring a node dead too early moves its work onto other nodes; if the system is already under high load this can make things worse and even cause a cascading failure, in the extreme case with all nodes declaring each other dead.", cite: "DDIA p.295" },
    { id: 'f21', claim: "SRE defines a cascading failure as one that grows over time through positive feedback: for example, one replica fails from overload, which raises the load on the remaining replicas and their chance of failing, in a domino effect that can take down all replicas.", cite: "SRE ch \"Addressing Cascading Failures\" (intro)" },
    { id: 'f22', claim: "Overload is the most common cause of cascading failures. In SRE's example, if cluster B fails, cluster A's frontends go from 1,000 to 1,200 QPS, which they cannot handle, so the rate of successfully handled requests in A drops well below 1,000 QPS.", cite: "SRE ch \"Addressing Cascading Failures\" § Server Overload" },
    { id: 'f23', claim: "Local overload can spread: crashing servers make the load balancer send requests to other clusters, overloading them in turn, and this can happen within a couple of minutes because load balancers and schedulers react quickly.", cite: "SRE ch \"Addressing Cascading Failures\" § Server Overload" },
    { id: 'f24', claim: "When CPU runs short, typically all requests become slower; possible secondary effects include more requests in flight at once, saturated queues if there is not enough capacity to handle the requests at steady state, and responses that miss client deadlines, after which clients may retry, leading to even more overload.", cite: "SRE ch \"Addressing Cascading Failures\" § CPU" },
    { id: 'f25', claim: "Resource exhaustion can lead to servers crashing; once a couple of servers crash on overload, the load on the rest can increase and crash them too, and the problem tends to snowball into crash-looping; it is often hard to escape because servers coming back online are bombarded with a very high request rate and fail almost immediately.", cite: "SRE ch \"Addressing Cascading Failures\" § Service Unavailability" },
    { id: 'f26', claim: "In SRE's example, a service healthy at 10,000 QPS that starts crash-looping at 11,000 QPS will almost certainly not recover if load drops to 9,000 QPS; if only 10% of servers are healthy, load would need to drop to about 1,000 QPS to stabilize.", cite: "SRE ch \"Addressing Cascading Failures\" § Service Unavailability" },
    { id: 'f27', claim: "Load balancing policies that avoid servers which served errors can make things worse, because those servers stop contributing capacity and the remaining servers get more load.", cite: "SRE ch \"Addressing Cascading Failures\" § Service Unavailability" },
    { id: 'f28', claim: "SRE's strategies for avoiding overload, in rough priority order, include load testing the server's limits, serving degraded results, rejecting requests when overloaded, rate limiting in higher-level systems, and capacity planning.", cite: "SRE ch \"Addressing Cascading Failures\" § Preventing Server Overload" },
    { id: 'f29', claim: "Capacity planning reduces the probability of a cascading failure but is not enough to prevent one, for example when major infrastructure is lost or traffic rises unexpectedly.", cite: "SRE ch \"Addressing Cascading Failures\" § Preventing Server Overload" },
    { id: 'f30', claim: "Triggers of cascading failures include process death (for example a query of death), process updates that affect many tasks at once, new rollouts, organic growth without added capacity, and planned drains or turndowns; a very small event can break a service that is on the brink, and during a cascading failure it is usually wise to check for recent changes and consider reverting them.", cite: "SRE ch \"Addressing Cascading Failures\" § Triggering Conditions for Cascading Failures" },
    { id: 'f31', claim: "To recover by dropping traffic, SRE suggests fixing the trigger (for example adding capacity), cutting load enough that crashing stops (if the whole service is crash-looping, perhaps letting only 1% through), letting most servers become healthy, and then ramping load back up gradually.", cite: "SRE ch \"Addressing Cascading Failures\" § Drop Traffic" },
    { id: 'f32', claim: "Other immediate steps during a cascading failure include adding resources, stopping health-check-driven restarts, entering degraded modes, turning off batch load, and blocking bad traffic such as queries of death.", cite: "SRE ch \"Addressing Cascading Failures\" § Immediate Steps to Address Cascading Failures" },
    { id: 'f33', claim: "From an observer's point of view, a very slow process is not very different from one that is not running at all, since neither can do useful work.", cite: "UDS p.255" },
    { id: 'f34', claim: "Dropping traffic to recover from a cascading failure causes a lot of user-visible harm, so a mechanism that drops less important traffic first should be used before dropping indiscriminately.", cite: "SRE ch \"Addressing Cascading Failures\" § Drop Traffic" },
    { id: 'f35', claim: "Rate limiting often does not take overall service health into account, so it may not stop a failure that has already begun, and simple rate-limiting implementations are likely to leave capacity unused.", cite: "SRE ch \"Addressing Cascading Failures\" § Preventing Server Overload" },
  ],
}

export default lesson
