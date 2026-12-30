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
const metric = (id: string, label: string, icon: string, value: string, facts: string[] = [], emphasis = false): Metric =>
  ({ id, label, icon, value, emphasis, illustrative: facts.length === 0, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

const lesson: Lesson = {
  num: 2,
  slug: 'the-three-goals',
  title: 'The three goals: reliability, scalability, maintainability',
  summary: 'What a good system aims for, and how to put availability into numbers: nines, series and parallel.',
  level: 'Beginner',
  minutes: 12,
  learn: [
    'Reliability, scalability and maintainability',
    'The difference between a fault and a failure',
    'What "three nines" means in downtime',
    'Why chains lower availability and copies raise it',
    'Why 100% is not the goal',
  ],
  prereqs: ['hld-framework'],
  steps: [
    step({
      id: 'what-is-good',
      short: 'What is "good"?',
      kind: 'problem',
      title: 'Your app works. Is it good?',
      body: [
        'Your photo app runs on one server. It works today.',
        'Will it still work when a disk dies? When 10 times more people arrive? When a new teammate has to change it? These are three different goals: **reliability**, **scalability** and **maintainability**.',
      ],
      facts: ['f1', 'f16'],
      scene: scene('Users reach one server that holds the whole photo app.', [
        node('users', 'client', 'Users', 1, 4),
        node('server', 'server', 'One server', 6, 4, { sub: 'app + data', state: 'active' }),
      ], [
        edge('u-s', 'users', 'server', { active: true }),
      ], [packet('u-s'), packet('u-s', { style: 'response', reverse: true, delayMs: 900 })]),
    }),
    step({
      id: 'one-big-box',
      short: 'One bigger box',
      kind: 'naive',
      title: 'The first idea: buy a bigger machine',
      body: [
        'Something slow? Buy a bigger server. This is **scaling up**.',
        'It is quick and easy, and for a while it works.',
      ],
      facts: ['f16', 'f19'],
      scene: scene('The single server is replaced by a much bigger one.', [
        node('users', 'client', 'Users', 1, 4, { badge: '10× more' }),
        node('server', 'server', 'Bigger server', 6, 4, { sub: 'scale up', state: 'new' }),
      ], [
        edge('u-s', 'users', 'server', { active: true }),
      ], [packet('u-s', { count: 4, delayMs: 100 })]),
    }),
    step({
      id: 'box-fails',
      short: 'The one box fails',
      kind: 'break',
      title: 'One machine, one point of trouble',
      body: [
        'The disk dies, or you must reboot for a security patch. Every user is cut off.',
        'A bigger machine does not help here. And at some size, hardware big enough no longer exists.',
      ],
      callouts: [
        callout('good-to-know', 'Disks do die', 'A disk lasts about 10 to 50 years on average. With 10,000 disks, expect about one death **per day**.', ['f4']),
      ],
      facts: ['f4', 'f5', 'f19'],
      scene: scene('The single server is down and every request is lost.', [
        node('users', 'client', 'Users', 1, 4),
        node('server', 'server', 'Server', 6, 4, { state: 'failed', sub: 'disk died / reboot' }),
      ], [
        edge('u-s', 'users', 'server', { style: 'error', broken: true }),
      ], [packet('u-s', { style: 'error', dropAt: 0.75, count: 3, delayMs: 250 })], ['request', 'error']),
    }),
    step({
      id: 'reliability',
      short: 'Reliability',
      kind: 'technique',
      title: 'Reliability: keep working when things go wrong',
      body: [
        'A **fault** is one part misbehaving. A **failure** is the whole system no longer serving users.',
        'We cannot stop all faults. We stop faults from becoming failures: here, a second server takes over when one dies.',
      ],
      callouts: [
        callout('good-to-know', 'People cause faults too', 'In one study of large internet services, operator configuration mistakes were the top cause of outages. Easy rollback, gradual rollout and monitoring help.', ['f6', 'f7']),
      ],
      whatChanged: ['+ Load balancer', '+ Second server'],
      facts: ['f2', 'f3', 'f5', 'f6', 'f7'],
      scene: scene('A load balancer sends requests to the healthy server while the other has failed.', [
        node('users', 'client', 'Users', 0, 4),
        node('lb', 'loadbalancer', 'Load balancer', 4, 4, { state: 'new' }),
        node('a', 'server', 'Server A', 9, 2, { state: 'failed', badge: 'fault' }),
        node('b', 'server', 'Server B', 9, 6, { state: 'new', badge: 'still serving' }),
      ], [
        edge('u-l', 'users', 'lb', { active: true }),
        edge('l-a', 'lb', 'a', { style: 'error', broken: true }),
        edge('l-b', 'lb', 'b', { active: true }),
      ], [packet('u-l'), packet('l-b', { delayMs: 900 }), packet('l-b', { style: 'response', reverse: true, delayMs: 1800 })], ['request', 'response', 'error']),
    }),
    step({
      id: 'nines',
      short: 'Counting in nines',
      kind: 'technique',
      title: 'Availability, measured in nines',
      body: [
        '**Availability** = uptime ÷ (uptime + downtime). It is usually written as a number of nines.',
        'Each extra nine leaves much less room for downtime. Three nines is about 8.77 hours a year.',
      ],
      callouts: [
        callout('good-to-know', 'What is enough?', 'Three nines are typically acceptable to users. Anything above four is considered highly available.', ['f10']),
      ],
      metrics: [
        metric('n2', '99% per year', 'Clock', '3.65 days', ['f11']),
        metric('n3', '99.9% per year', 'Clock', '8.77 hours', ['f11'], true),
        metric('n4', '99.99% per year', 'Clock', '52.60 min', ['f11']),
        metric('n5', '99.999% per year', 'Clock', '5.26 min', ['f11']),
      ],
      facts: ['f9', 'f10', 'f11'],
      scene: scene('Users measure how often the service answers them.', [
        node('users', 'client', 'Users', 1, 4),
        node('service', 'service', 'Your service', 6, 4, { state: 'active', badge: '99.9% up', sub: 'example target' }),
        node('down', 'note', 'Down ≤ 1.44 min a day', 10, 4),
      ], [
        edge('u-s', 'users', 'service', { active: true }),
      ], [packet('u-s'), packet('u-s', { style: 'response', reverse: true, delayMs: 900 })]),
    }),
    step({
      id: 'series',
      short: 'Chains multiply',
      kind: 'technique',
      title: 'In series: multiply, and it goes down',
      body: [
        'If a request needs part A **and** part B, both must be up. Multiply their availabilities.',
        '99.99% × 99% = about 98.99%. The chain is never better than its weakest part.',
      ],
      callouts: [
        callout('warning', 'Every hard dependency costs you', 'Adding a box that the request cannot live without lowers the total.', ['f12', 'f13']),
      ],
      metrics: [
        metric('a', 'Part A', 'Server', '99.99%', ['f13']),
        metric('b', 'Part B', 'Database', '99%', ['f13']),
        metric('total', 'Total', 'Sigma', '98.99%', ['f13'], true),
      ],
      whatChanged: ['+ A second part the request depends on'],
      facts: ['f12', 'f13'],
      scene: scene('A request passes through part A and then part B; both must work.', [
        node('users', 'client', 'Users', 0, 4),
        node('a', 'server', 'Part A', 5, 4, { badge: '99.99%' }),
        node('b', 'database', 'Part B', 10, 4, { badge: '99%', state: 'slow', sub: 'weakest link' }),
      ], [
        edge('u-a', 'users', 'a', { active: true }),
        edge('a-b', 'a', 'b', { active: true, label: 'must succeed' }),
      ], [packet('u-a'), packet('a-b', { delayMs: 900 })]),
    }),
    step({
      id: 'parallel',
      short: 'Copies add nines',
      kind: 'technique',
      title: 'In parallel: all copies must fail',
      body: [
        'With two copies behind a load balancer, you are down only if **both** are down.',
        'Each at 99% fails 1% of the time. Both fail together 0.01 × 0.01 = 0.01% of the time, so you get **99.99%**.',
      ],
      callouts: [
        callout('warning', 'Only on paper', 'The load balancer does not notice a dead server instantly, failures may not be independent, and the survivor may not cope with all the load.', ['f15']),
      ],
      metrics: [
        metric('one', 'One copy', 'Server', '99%', ['f14']),
        metric('two', 'Two copies', 'Copy', '99.99%', ['f14'], true),
      ],
      facts: ['f14', 'f15'],
      scene: scene('A load balancer spreads requests over two identical servers.', [
        node('users', 'client', 'Users', 0, 4),
        node('lb', 'loadbalancer', 'Load balancer', 4, 4),
        node('a', 'server', 'Copy A', 9, 2, { badge: '99%' }),
        node('b', 'server', 'Copy B', 9, 6, { badge: '99%' }),
      ], [
        edge('u-l', 'users', 'lb', { active: true }),
        edge('l-a', 'lb', 'a', { active: true }),
        edge('l-b', 'lb', 'b', { active: true }),
      ], [packet('u-l', { count: 2, delayMs: 300 }), packet('l-a', { delayMs: 900 }), packet('l-b', { delayMs: 1200 })]),
    }),
    step({
      id: 'scalability',
      short: 'Scalability',
      kind: 'technique',
      title: 'Scalability: cope with more load',
      body: [
        '"Is it scalable?" is too vague. Ask: **if load grows like this, how do we cope?**',
        'Describe load with a few numbers: requests per second, reads versus writes, users online, cache hit rate. Then you can add machines (**scaling out**).',
      ],
      callouts: [
        callout('good-to-know', 'Real load numbers', 'In 2012 Twitter took on average about 4.6k new tweets per second but 300k home timeline reads per second.', ['f18']),
        callout('good-to-know', 'Not the same as elasticity', 'Scalability handles many users. Elasticity handles sudden bursts.', ['f26']),
      ],
      whatChanged: ['+ More servers (scale out)'],
      facts: ['f16', 'f17', 'f18', 'f19', 'f26'],
      scene: scene('Load grows and more identical servers are added behind the load balancer.', [
        node('users', 'client', 'Users', 0, 4, { badge: '10k → 100k' }),
        node('lb', 'loadbalancer', 'Load balancer', 4, 4),
        node('a', 'server', 'Server A', 9, 1),
        node('b', 'server', 'Server B', 9, 4),
        node('c', 'server', 'Server C', 9, 7, { state: 'new' }),
      ], [
        edge('u-l', 'users', 'lb', { active: true }),
        edge('l-a', 'lb', 'a', { active: true }),
        edge('l-b', 'lb', 'b', { active: true }),
        edge('l-c', 'lb', 'c', { active: true }),
      ], [packet('u-l', { count: 3, delayMs: 200 }), packet('l-a', { delayMs: 900 }), packet('l-b', { delayMs: 1100 }), packet('l-c', { delayMs: 1300 })]),
    }),
    step({
      id: 'maintainability',
      short: 'Maintainability',
      kind: 'technique',
      title: 'Maintainability: people can keep working on it',
      body: [
        'Most of the cost of software comes **after** it is first built: fixing bugs, running it, adding features.',
        'Aim for three things: **operability** (easy to keep running), **simplicity** (easy to understand) and **evolvability** (easy to change).',
      ],
      facts: ['f21', 'f22'],
      scene: scene('Operators and developers work on the running system.', [
        node('ops', 'user', 'Operators', 1, 2, { badge: 'operability' }),
        node('dev', 'user', 'New developer', 1, 6, { badge: 'simplicity' }),
        node('system', 'service', 'The system', 6, 4, { state: 'active' }),
        node('next', 'service', 'New feature', 10, 4, { state: 'new', badge: 'evolvability' }),
      ], [
        edge('o-s', 'ops', 'system', { active: true, label: 'watch, patch' }),
        edge('d-s', 'dev', 'system', { active: true, label: 'read, change' }),
        edge('s-n', 'system', 'next', { style: 'async' }),
      ], [packet('o-s'), packet('d-s', { delayMs: 500 }), packet('s-n', { style: 'async', delayMs: 1000 })], ['request', 'async']),
    }),
    step({
      id: 'cost-of-nines',
      short: 'Price of one nine',
      kind: 'tradeoff',
      title: 'Why not aim for 100%?',
      body: [
        'One more step up in reliability may cost 100 times more than the step before. And a user on a 99% reliable phone cannot tell 99.99% from 99.999%.',
        'So pick a target on purpose. You may even accept less for a prototype. An early product often needs fast changes more than huge scale.',
      ],
      callouts: [
        callout('key-idea', 'Do the math', 'A service earns $1M, and every request has equal value. Going from 99.9% to 99.99% is worth about $900. Spend less than that, or do not bother.', ['f25']),
      ],
      facts: ['f8', 'f20', 'f23', 'f24', 'f25'],
      scene: scene('A very reliable service is still reached through a less reliable phone.', [
        node('phone', 'mobile', 'User\'s phone', 1, 4, { badge: '99%', state: 'slow' }),
        node('net', 'service', 'Network', 5, 4),
        node('service', 'service', 'Your service', 10, 4, { badge: '99.99% or 99.999%?', state: 'dimmed' }),
      ], [
        edge('p-n', 'phone', 'net', { active: true }),
        edge('n-s', 'net', 'service', { active: true }),
      ], [packet('p-n', { dropAt: 0.6 }), packet('n-s', { delayMs: 900 })], ['request']),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Three goals, one habit: put numbers on them',
      body: [
        '**Reliability**: faults happen, failures should not. **Scalability**: name the load, then plan for growth. **Maintainability**: make it easy to run, understand and change.',
        'For availability: multiply along a chain; with copies, multiply the failure chances and subtract from 1.',
      ],
      facts: ['f3', 'f12', 'f14', 'f17', 'f22'],
      scene: scene('A load balancer, two servers and a database, labelled with the three goals.', [
        node('users', 'client', 'Users', 0, 4),
        node('lb', 'loadbalancer', 'Load balancer', 3, 4),
        node('a', 'server', 'Server A', 7, 2, { badge: 'reliable: copies' }),
        node('b', 'server', 'Server B', 7, 6, { badge: 'scalable: add more' }),
        node('db', 'database', 'Database', 11, 4, { badge: 'simple to run' }),
      ], [
        edge('u-l', 'users', 'lb', { active: true }),
        edge('l-a', 'lb', 'a', { active: true }),
        edge('l-b', 'lb', 'b', { active: true }),
        edge('a-d', 'a', 'db'),
        edge('b-d', 'b', 'db'),
      ], [packet('u-l'), packet('l-a', { delayMs: 900 }), packet('a-d', { delayMs: 1800 })]),
    }),
  ],
  wwh: {
    why: [
      'They turn "make it good" into three things you can discuss and check.',
      'Numbers such as nines let you compare a design with a target.',
    ],
    when: [
      'When writing requirements and when judging any design.',
      'Add redundancy when one machine failing must not stop the service.',
    ],
    whenNot: [
      'Do not chase extra nines that users cannot notice or that cost more than they earn.',
      'Do not build for huge future load before the product has proven itself.',
    ],
    how: [
      'Reliability: remove single points of trouble, roll out slowly, roll back fast, monitor.',
      'Scalability: write down load parameters, then scale up or out.',
      'Maintainability: design for operability, simplicity and evolvability.',
      'Availability: series = multiply; parallel = 1 minus the product of failure chances.',
    ],
    tradeoffs: [
      'More redundancy raises availability but costs more.',
      'Scaling up is simple but has a ceiling; scaling out has no single big machine but more parts.',
      'Every hard dependency in a chain lowers total availability.',
    ],
    facts: ['f2', 'f5', 'f7', 'f12', 'f14', 'f17', 'f19', 'f20', 'f22', 'f23', 'f24', 'f25', 'f27'],
  },
  quiz: [
    {
      q: 'One server in a group crashes, but users notice nothing. What happened?',
      options: ['A failure but no fault', 'A fault that did not become a failure', 'Neither', 'A scalability problem'],
      answer: 1,
      explain: 'One component broke (fault). The system kept serving users, so there was no failure.',
      facts: ['f3'],
    },
    {
      q: 'A request needs service A (99.99%) and then service B (99%). What is the combined availability?',
      options: ['99.995%', 'About 98.99%', '99.99%', '99%'],
      answer: 1,
      explain: 'In a chain, multiply: 0.9999 × 0.99 = 0.9899.',
      facts: ['f12', 'f13'],
    },
    {
      q: 'Two independent servers, each 99% available, sit behind a load balancer. What is the theoretical availability?',
      options: ['99%', '98.01%', '99.99%', '100%'],
      answer: 2,
      explain: 'Both must be down: 1 − (0.01 × 0.01) = 0.9999.',
      facts: ['f14'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'Three concerns matter in most software systems: reliability, scalability and maintainability.', cite: 'DDIA p.26' },
    { id: 'f2', claim: 'Reliability means roughly "continuing to work correctly, even when things go wrong".', cite: 'DDIA p.26' },
    { id: 'f3', claim: 'A fault is one component deviating from its spec; a failure is the whole system no longer providing its service to the user. Fault tolerance aims to stop faults from causing failures.', cite: 'DDIA p.27' },
    { id: 'f4', claim: 'Hard disks have a mean time to failure of about 10 to 50 years, so a cluster with 10,000 disks should expect about one disk to die per day.', cite: 'DDIA p.27' },
    { id: 'f5', claim: 'A single-server system needs planned downtime to reboot for security patches, while a system that tolerates losing a machine can be patched one node at a time.', cite: 'DDIA p.28' },
    { id: 'f6', claim: 'One study of large internet services found operator configuration errors were the leading cause of outages, while hardware faults played a role in only 10 to 25 percent.', cite: 'DDIA p.29' },
    { id: 'f7', claim: 'Quick rollback of configuration changes, gradual rollout of new code and clear monitoring help protect a system from human error.', cite: 'DDIA p.30' },
    { id: 'f8', claim: 'You may knowingly give up some reliability to cut cost, for example when building a prototype for an unproven market.', cite: 'DDIA p.30' },
    { id: 'f9', claim: 'Availability is the share of time a system can serve requests: uptime divided by uptime plus downtime.', cite: 'UDS p.24' },
    { id: 'f10', claim: 'Availability is often written in nines; three nines are typically considered acceptable by users and anything above four is considered highly available.', cite: 'UDS p.24' },
    { id: 'f11', claim: 'Allowed downtime: 99% is 14.40 minutes a day or 3.65 days a year; 99.9% is 1.44 minutes a day or 8.77 hours a year; 99.99% is 8.64 seconds a day or 52.60 minutes a year; 99.999% is 864 milliseconds a day or 5.26 minutes a year.', cite: 'SDI1 p.38' },
    { id: 'f12', claim: 'When components depend on each other in a chain, the theoretical availability of the system is the product of the availabilities of the components.', cite: 'UDS p.228' },
    { id: 'f13', claim: 'A data plane at 99.99% that hard-depends on a control plane at 99% reaches only 0.9999 × 0.99 = 0.9899 combined; a system is at best as available as its least available hard dependency.', cite: 'UDS pp.228–229' },
    { id: 'f14', claim: 'With redundant servers behind a load balancer the application is unavailable only if all are down: two servers at 99% give 1 − (0.01 × 0.01) = 99.99%.', cite: 'UDS p.188' },
    { id: 'f15', claim: 'That redundancy figure is only theoretical: the load balancer does not remove a faulty server immediately, failures may not be independent, and the remaining servers may not sustain the extra load.', cite: 'UDS pp.188–189' },
    { id: 'f16', claim: 'Scalability is a system\'s ability to cope with increased load, for example growth from 10,000 to 100,000 concurrent users.', cite: 'DDIA p.30' },
    { id: 'f17', claim: 'Load is described with a few load parameters, such as requests per second, read to write ratio, concurrent users or cache hit rate.', cite: 'DDIA p.31' },
    { id: 'f18', claim: 'Twitter data from November 2012: posting tweets averaged 4.6k requests per second (over 12k at peak) while home timeline reads were 300k per second.', cite: 'DDIA p.31' },
    { id: 'f19', claim: 'Scaling up means buying more powerful hardware; it is quick and easy but eventually hits a wall; scaling out means adding more commodity machines that work together.', cite: 'UDS p.23' },
    { id: 'f20', claim: 'In an early-stage startup or unproven product it is usually more important to iterate quickly on features than to scale to a hypothetical future load.', cite: 'DDIA p.38' },
    { id: 'f21', claim: 'The majority of the cost of software is not its initial development but its ongoing maintenance.', cite: 'DDIA p.38' },
    { id: 'f22', claim: 'Maintainability has three design principles: operability (easy to keep running), simplicity (easy to understand) and evolvability (easy to change).', cite: 'DDIA p.39' },
    { id: 'f23', claim: 'Cost does not rise linearly with reliability: one more increment of reliability may cost 100 times more than the previous one.', cite: 'SRE ch "Embracing Risk" § Managing Risk' },
    { id: 'f24', claim: 'A user on a 99% reliable smartphone cannot tell the difference between 99.99% and 99.999% service reliability.', cite: 'SRE ch "Embracing Risk" § Introduction' },
    { id: 'f25', claim: 'For a service with $1M revenue where every request has equal value, going from 99.9% to 99.99% availability is worth about $900, so it pays off only if it costs less than that.', cite: 'SRE ch "Embracing Risk" § Cost' },
    { id: 'f26', claim: 'Scalability is the ability to handle a large number of concurrent users without serious performance degradation; elasticity is the ability to handle bursts of requests.', cite: 'FoSA p.59' },
    { id: 'f27', claim: 'A system on a single machine is often simpler, but high-end machines can become very expensive, so very intensive workloads often cannot avoid scaling out.', cite: 'DDIA p.37' },
  ],
}

export default lesson
