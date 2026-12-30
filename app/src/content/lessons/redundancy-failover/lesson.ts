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

// The photo-sharing app and server counts are an illustrative scenario built on SDI1's single server → load balancer
// story (f1, f3) and UDS's redundancy chapter (f4–f13).
const users = (extra: Partial<DNode> = {}) => node('users', 'user', 'Users', 1, 4, extra)
const lb = (extra: Partial<DNode> = {}) => node('lb', 'loadbalancer', 'Load balancer', 4, 4, { sub: 'health checks', ...extra })
const web = (n: 1 | 2, extra: Partial<DNode> = {}) => node(`w${n}`, 'server', `Web ${n}`, 7, n === 1 ? 2 : 6, extra)
const leader = (extra: Partial<DNode> = {}) => node('leader', 'database', 'Leader DB', 11, 2, extra)
const follower = (extra: Partial<DNode> = {}) => node('follower', 'replica', 'Follower DB', 11, 6, extra)
const uToLb = (extra: Partial<DEdge> = {}) => edge('u-lb', 'users', 'lb', { active: true, ...extra })
const lbToW = (n: 1 | 2, extra: Partial<DEdge> = {}) => edge(`lb-w${n}`, 'lb', `w${n}`, { active: true, ...extra })
const wToLeader = (n: 1 | 2, extra: Partial<DEdge> = {}) => edge(`w${n}-l`, `w${n}`, 'leader', { active: true, ...extra })
const wToFollower = (n: 1 | 2, extra: Partial<DEdge> = {}) => edge(`w${n}-f`, `w${n}`, 'follower', { active: true, ...extra })
const repl = (extra: Partial<DEdge> = {}) => edge('l-f', 'leader', 'follower', { style: 'replication', active: true, ...extra })

const lesson: Lesson = {
  num: 80,
  slug: 'redundancy-failover',
  title: 'Redundancy & failover',
  summary: 'Add spare copies of servers and data so one server failing does not take the service down, then learn why copies only help against failures they do not share and why promoting a database replica is the risky part.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['single-server-to-tiers', 'load-balancing', 'leader-follower-replication', 'cascading-failures'],
  learn: [
    'Why one server means one failure takes all',
    'Health checks and degraded mode',
    'Correlated failures and Availability Zones',
    'Leader failover, step by step',
    'Lost writes, split brain and timeouts',
  ],
  steps: [
    step({
      id: 'one-box',
      short: 'One box',
      kind: 'problem',
      title: 'Everything runs on one server',
      body: [
        'A small photo-sharing app runs on a single web server with one database. Users connect straight to the server.',
        'If that server goes offline, nobody can reach the site. Making the box bigger does not help: scaling up a lone server adds power, not a spare.',
      ],
      callouts: [
        callout('good-to-know', 'Spare parts inside one box', 'RAID disks and dual power supplies make a total machine failure rarer. But as systems grow, more of them are built to survive losing whole machines.', ['f26']),
      ],
      metrics: [metric('copies', 'Copies of each part', '1')],
      facts: ['f1', 'f2', 'f26'],
      scene: scene(
        'Users connect directly to one web server backed by one database. The app is illustrative.',
        [users(), web(1, { state: 'active' }), leader({ label: 'Database' })],
        [edge('u-w1', 'users', 'w1', { active: true }), wToLeader(1)],
        [packet('u-w1'), packet('w1-l', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'server-dies',
      short: 'The server dies',
      kind: 'break',
      title: 'One failure, total outage',
      body: [
        'A power supply fails, and the server goes down. Every request now fails. There is nothing else to take over.',
        'Any physical part of a machine can fail. A component whose failure brings the whole system down is a **single point of failure**.',
      ],
      metrics: [metric('copies', 'Copies of each part', '1', [], true)],
      facts: ['f1', 'f29', 'f30'],
      scene: scene(
        'The only web server has failed, so every user request is dropped.',
        [users(), web(1, { state: 'failed', badge: 'down' }), leader({ label: 'Database', state: 'dimmed' })],
        [edge('u-w1', 'users', 'w1', { style: 'error', active: true, broken: true }), wToLeader(1, { active: false })],
        [packet('u-w1', { style: 'error', count: 3, dropAt: 0.7 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'add-a-spare',
      short: 'Add a spare',
      kind: 'technique',
      title: 'Put two web servers behind a load balancer',
      body: [
        'Add a second web server and a **load balancer** in front. If server 1 goes offline, the load balancer sends all traffic to server 2, and the site stays up. That only works if the load balancer notices the failure, is itself reachable, and server 2 and the database can carry the load. Then you add a new healthy server to replace the lost one.',
        'This is **redundancy**: replicating functionality or state so others can take over when one node fails. UDS calls it arguably the first line of defense.',
      ],
      callouts: [
        callout('good-to-know', 'Is the load balancer a new risk?', 'Yes. It adds complexity and its own ways to fail. But UDS says its scalability and availability benefits almost always outweigh those risks. SDI1’s Google Drive design keeps a secondary load balancer that becomes active when the primary stops sending heartbeats.', ['f6', 'f28']),
      ],
      whatChanged: ['+ Load balancer', '+ Web 2'],
      facts: ['f3', 'f4', 'f6', 'f7', 'f8', 'f28'],
      scene: scene(
        'A load balancer spreads users across two web servers. Web 1 has failed and been detected, so all traffic goes to Web 2, which must have the capacity for it.',
        [users(), lb({ state: 'new' }), web(1, { state: 'failed' }), web(2, { state: 'new' }), leader({ label: 'Database' })],
        [uToLb(), lbToW(1, { active: false, broken: true, style: 'error' }), lbToW(2), wToLeader(2)],
        [packet('u-lb', { count: 2 }), packet('lb-w2', { delayMs: 900, count: 2 }), packet('w2-l', { delayMs: 1800 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'four-rules',
      short: 'Four prerequisites',
      kind: 'technique',
      title: 'Redundancy only helps if four things hold',
      body: [
        'UDS quotes Marc Brooker’s four prerequisites. The extra complexity must not cost more availability than it adds. The system must reliably **detect** which copies are healthy. It must run in **degraded mode**. And it must **return** to full redundancy.',
        'Detection is where health checks come in. Take a separate example: a pool of ten servers sharing the load. If one stops responding, the requests sent to it, about 10%, fail until the load balancer notices and removes it. The slower the detection, the longer users see errors.',
      ],
      callouts: [
        callout('warning', 'Degraded mode needs headroom', 'The servers left behind must have enough spare capacity, and replacements must be added. Otherwise there will eventually not be enough servers for the load.', ['f8']),
      ],
      metrics: [metric('fail', 'Requests failing (separate example: 1 of 10 dead)', '10%', ['f7'], true)],
      facts: ['f5', 'f7', 'f8'],
      scene: scene(
        'The load balancer health-checks both servers, marks the unresponsive one unhealthy, and sends traffic to the healthy one, which must absorb the extra load. The 10% figure comes from a separate ten-server example.',
        [users(), lb({ state: 'active' }), web(1, { state: 'slow', badge: 'no health-check reply' }), web(2, { state: 'active', badge: 'degraded mode' }), leader({ label: 'Database' })],
        [uToLb(), lbToW(1, { style: 'handshake', label: 'health?' }), lbToW(2), wToLeader(2)],
        [packet('lb-w1', { style: 'handshake', dropAt: 0.8 }), packet('lb-w2', { delayMs: 600 }), packet('w2-l', { delayMs: 1500 })],
        ['request', 'handshake'],
      ),
    }),
    step({
      id: 'same-building',
      short: 'Same building',
      kind: 'break',
      title: 'Both copies die at once',
      body: [
        'Both servers, the load balancer and the database sit in one data center. A fiber cut or an electrical storm takes the whole data center offline, and every copy goes down together.',
        'Two servers in one building still cover one server failing, say from a bad memory module. They do not cover the building failing. Redundancy only helps against failures the copies do not share. Failures that share a cause are **correlated**, and they cap your availability no matter how many servers you add.',
      ],
      facts: ['f10'],
      scene: scene(
        'An outage takes down the whole data center, so every redundant copy inside it fails at the same moment.',
        [
          node('dc', 'region', 'One data center', 7, 4, { state: 'failed', badge: 'power cut' }),
          users(),
          lb({ state: 'failed', parent: 'dc' }), web(1, { state: 'failed', parent: 'dc' }), web(2, { state: 'failed', parent: 'dc' }),
          leader({ label: 'Database', state: 'failed', parent: 'dc' }),
        ],
        [uToLb({ style: 'error', broken: true })],
        [packet('u-lb', { style: 'error', count: 3, dropAt: 0.6 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'zones',
      short: 'Spread across AZs',
      kind: 'technique',
      title: 'Spread the copies across Availability Zones',
      body: [
        'Cloud regions contain several data centers called **Availability Zones (AZs)**. They are far enough apart to make shared failures like power cuts unlikely, but close enough for low latency.',
        'Run a stateless web server in each AZ behind a shared load balancer. Losing one AZ does not take the service down, as long as the other AZ has enough capacity. The database is harder: stateful services need a replication protocol to keep state in sync across AZs.',
      ],
      callouts: [
        callout('good-to-know', 'Why not regions?', 'To survive a catastrophe that destroys a whole region, you can copy the stack to another region. Regions are far apart, so that design replicates state asynchronously: writes stay fast, but recent writes can be lost if a region goes. The chance of a whole region being destroyed is extremely low, so have a very good reason first. Legal compliance is a more likely one.', ['f13', 'f32']),
      ],
      whatChanged: ['+ AZ 1 and AZ 2', '+ Follower DB in the other AZ'],
      facts: ['f8', 'f9', 'f11', 'f12', 'f13', 'f32'],
      scene: scene(
        'Web 1 and the leader database sit in AZ 1, Web 2 and a follower in AZ 2, and the leader replicates to the follower. If one AZ fails, the other must carry all the traffic.',
        [
          users(), lb({ state: 'active' }),
          node('az1', 'region', 'AZ 1', 9, 2),
          node('az2', 'region', 'AZ 2', 9, 6),
          web(1, { state: 'active', parent: 'az1' }), web(2, { state: 'active', parent: 'az2' }),
          leader({ state: 'active', parent: 'az1' }), follower({ state: 'new', parent: 'az2' }),
        ],
        [uToLb(), lbToW(1), lbToW(2), wToLeader(1), wToLeader(2), repl()],
        [packet('u-lb', { count: 2 }), packet('lb-w1', { delayMs: 900 }), packet('lb-w2', { delayMs: 1200 }), packet('l-f', { style: 'replication', delayMs: 1800 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'failover',
      short: 'Fail over the leader',
      kind: 'technique',
      title: 'When the leader dies: failover',
      body: [
        'Stateless web servers are the easy part. Masking a failure is much harder when state is involved, and the leader database holds the writes. When it fails, a follower must be **promoted** to leader, clients must send writes to it, and the other followers must follow it. That is **failover**.',
        'Automatic failover usually goes like this. (1) Decide the leader has failed, most often with a timeout, for example no reply for 30 seconds. (2) Choose a new leader, ideally the most up-to-date replica, by election or by a controller node. (3) Reconfigure everything to use it. Make sure the old leader cannot keep accepting writes, and that it rejoins as a follower.',
      ],
      whatChanged: ['Follower DB → new leader'],
      metrics: [metric('timeout', 'Example detection timeout', '30 s', ['f17'])],
      facts: ['f9', 'f14', 'f16', 'f17', 'f20', 'f33'],
      scene: scene(
        'AZ 1’s leader has failed. The follower in AZ 2 is promoted, and both web servers now send writes to it.',
        [
          users(), lb({ state: 'active' }),
          node('az1', 'region', 'AZ 1', 9, 2),
          node('az2', 'region', 'AZ 2', 9, 6),
          web(1, { state: 'active', parent: 'az1' }), web(2, { state: 'active', parent: 'az2' }),
          leader({ label: 'Old leader', state: 'failed', parent: 'az1', badge: 'no reply 30 s' }),
          follower({ label: 'New leader', state: 'new', parent: 'az2', badge: 'promoted' }),
        ],
        [uToLb(), lbToW(1), lbToW(2), wToLeader(1, { active: false, broken: true, style: 'error' }), wToFollower(1), wToFollower(2), repl({ active: false, broken: true })],
        [packet('w1-f', { delayMs: 300 }), packet('w2-f', { delayMs: 600 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'failover-hazards',
      short: 'Failover can go wrong',
      kind: 'break',
      title: 'Lost writes, split brain, and bad timing',
      body: [
        '**Lost writes.** With asynchronous replication, the new leader may be missing the old leader’s last writes. The common fix is to discard them, which may break promises made to clients. At GitHub, a stale follower was promoted, reused primary keys also stored in Redis, and some private data was shown to the wrong users. Recovery scripts can only bring missing writes back if a copy survives somewhere. If the old leader is gone for good, its unreplicated writes are lost.',
        '**Split brain.** A timed-out leader may not be dead. If it comes back, or never stopped, still thinking it leads, two nodes may accept writes. With no process to resolve the conflicts, data is likely to be lost or corrupted. **Timing.** A long timeout means slower recovery, but a short one can trigger needless failovers during a load spike.',
      ],
      callouts: [
        callout('good-to-know', 'Fencing', 'As a safety catch, some systems shut one node down when two leaders are detected. This is called fencing, or STONITH. It is one way to stop the old leader from accepting writes.', ['f20']),
      ],
      facts: ['f15', 'f18', 'f19', 'f20', 'f21', 'f32', 'f33'],
      scene: scene(
        'The old leader returns and also accepts writes, so two leaders diverge. Writes it never replicated are at risk.',
        [
          users(), lb({ state: 'active' }),
          node('az1', 'region', 'AZ 1', 9, 2),
          node('az2', 'region', 'AZ 2', 9, 6),
          web(1, { state: 'active', parent: 'az1' }), web(2, { state: 'active', parent: 'az2' }),
          leader({ label: 'Old leader', state: 'slow', parent: 'az1', badge: 'thinks it leads' }),
          follower({ label: 'New leader', state: 'active', parent: 'az2', badge: 'missing last writes' }),
        ],
        [uToLb(), lbToW(1), lbToW(2), wToLeader(1, { style: 'error', label: 'write' }), wToFollower(2, { label: 'write' }), repl({ style: 'error', broken: true, label: 'diverged' })],
        [packet('w1-l', { style: 'error' }), packet('w2-f', { delayMs: 300 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'sync-follower',
      short: 'A synchronous spare',
      kind: 'tradeoff',
      title: 'Trade some speed for keeping acknowledged writes',
      body: [
        'Databases often let you mix modes. In PostgreSQL, you can make one follower **synchronous**: the leader waits for it to confirm each write before telling the client it succeeded. If the leader fails, every acknowledged write is already on that follower, so failing over to it loses none of them. Managed databases like AWS RDS and Azure SQL Database also offer automated failover.',
        'The catch: if the synchronous follower stops responding, the leader must block writes until it comes back, or until another follower is made synchronous.',
        'With fully synchronous replication it gets worse: one slow replica slows every write, and one unreachable replica makes the store unavailable. Failover itself is a trade-off too. A short timeout only detects failure sooner; the promotion and reconfiguration still take time. Because of these risks, some teams prefer to fail over by hand, even though humans are slower than software.',
      ],
      callouts: [
        callout('anti-pattern', 'Homemade automatic failover', 'Automatic failover without a proven consensus algorithm is likely to behave badly in adverse network conditions.', ['f23']),
      ],
      whatChanged: ['Leader → follower: synchronous'],
      facts: ['f21', 'f22', 'f23', 'f24', 'f25', 'f31'],
      scene: scene(
        'The leader waits for the synchronous follower to confirm each write before answering, so every acknowledged write is already on the follower.',
        [
          users(), lb({ state: 'active' }),
          node('az1', 'region', 'AZ 1', 9, 2),
          node('az2', 'region', 'AZ 2', 9, 6),
          web(1, { state: 'active', parent: 'az1' }), web(2, { state: 'active', parent: 'az2' }),
          leader({ state: 'active', parent: 'az1' }), follower({ label: 'Sync follower', state: 'active', parent: 'az2', badge: 'has every acked write' }),
        ],
        [uToLb(), lbToW(1), lbToW(2), wToLeader(1), wToLeader(2), repl({ label: 'wait for ack', bidirectional: true })],
        [packet('w1-l'), packet('l-f', { style: 'replication', delayMs: 900 }), packet('l-f', { style: 'response', reverse: true, delayMs: 1800 })],
        ['request', 'response', 'replication'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Spares that fail independently, and a careful promotion',
      body: [
        'Redundancy removes a single point of failure for the faults the copies do not share, but only if you can detect failures, run in degraded mode, and get back to full strength. Copies must not share a cause of failure, so spread them across AZs and keep headroom.',
        'Stateless servers fail over easily behind a load balancer. A database leader needs a real failover: detect, choose, reconfigure. Watch for lost writes, split brain and badly tuned timeouts. A synchronous follower keeps acknowledged writes safe on failover, at the cost of write latency, and writes block while it is down.',
        'With only two database nodes, choosing a new leader safely is still a consensus problem. Use a proven tool such as ZooKeeper to decide, or fail over by hand.',
      ],
      facts: ['f4', 'f5', 'f10', 'f12', 'f17', 'f18', 'f20', 'f21', 'f22', 'f24', 'f31', 'f33', 'f34'],
      scene: scene(
        'The final design: a load balancer, a web server in each AZ, and a leader with a synchronous follower in the other AZ. Promoting the follower safely still needs a consensus service or a human to decide.',
        [
          users(), lb({ state: 'active' }),
          node('az1', 'region', 'AZ 1', 9, 2),
          node('az2', 'region', 'AZ 2', 9, 6),
          web(1, { state: 'active', parent: 'az1' }), web(2, { state: 'active', parent: 'az2' }),
          leader({ state: 'active', parent: 'az1' }), follower({ label: 'Sync follower', state: 'active', parent: 'az2' }),
        ],
        [uToLb(), lbToW(1), lbToW(2), wToLeader(1), wToLeader(2), repl({ label: 'sync' })],
        [packet('u-lb'), packet('lb-w2', { delayMs: 900 }), packet('w2-l', { delayMs: 1800 }), packet('l-f', { style: 'replication', delayMs: 2700 })],
        ['request', 'replication'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A single point of failure takes the whole service down when it fails; redundancy lets other nodes take over.',
      'Redundancy is the main reason distributed applications can be more available than single-node ones, and it lets you patch one node at a time without downtime.',
    ],
    when: [
      'For any component whose failure would bring the system down.',
      'Spread copies across Availability Zones to survive a data-center outage.',
      'Use a synchronous follower when losing acknowledged writes on failover is unacceptable.',
    ],
    whenNot: [
      'When the added complexity would cost more availability than it adds.',
      'Multi-region redundancy, unless you have very good reasons such as legal compliance; a whole region being destroyed is extremely unlikely.',
      'Homemade automatic failover without a proven consensus algorithm.',
    ],
    how: [
      'Put stateless servers behind a load balancer with health checks, and keep enough headroom for degraded mode.',
      'Replace failed nodes so the system returns to full redundancy.',
      'Replicate state to a follower in another AZ.',
      'On leader failure: detect it (usually by timeout), choose the most up-to-date replica, reconfigure clients, and fence the old leader (for example with STONITH) so it cannot accept writes. Recover missing writes only if a copy of them survives.',
    ],
    tradeoffs: [
      'Asynchronous followers keep writes fast but can lose the last writes on failover, even acknowledged ones.',
      'A synchronous follower keeps acknowledged writes, but a slow or unreachable follower slows or blocks writes until it returns or another follower is made synchronous.',
      'Short failure-detection timeouts detect failure sooner, which shortens recovery, but risk needless failovers; long ones recover slower.',
      'Manual failover avoids some automation mistakes but is slower than software.',
    ],
    facts: ['f2', 'f4', 'f5', 'f8', 'f10', 'f11', 'f13', 'f15', 'f17', 'f18', 'f20', 'f21', 'f22', 'f23', 'f24', 'f25', 'f27', 'f30', 'f31', 'f32'],
  },
  quiz: [
    {
      q: 'You run two web servers in the same data center. Why might that not protect you?',
      options: [
        'Load balancers cannot route to two servers',
        'A data-center outage takes both down at once, because their failures are correlated',
        'Two servers always double the latency',
        'Web servers cannot be redundant',
      ],
      answer: 1,
      explain: 'Two servers still cover one server failing. But redundancy only helps against failures the copies do not share. A fiber cut or power loss in one data center takes everything in it down.',
      facts: ['f10'],
    },
    {
      q: 'After a failover with asynchronous replication, the old leader rejoins with writes the new leader never received. What is the most common outcome?',
      options: [
        'The writes are merged automatically with no loss',
        'The old leader stays leader',
        'Those unreplicated writes are discarded, which may break clients’ durability expectations',
        'The cluster refuses all writes forever',
      ],
      answer: 2,
      explain: 'The usual fix is to discard the old leader’s unreplicated writes. That can violate what clients were promised about durability.',
      facts: ['f18'],
    },
    {
      q: 'Why can a very short failure-detection timeout be dangerous?',
      options: [
        'It makes recovery slower',
        'It can trigger unnecessary failovers, for example during a temporary load spike',
        'It disables health checks',
        'It forces synchronous replication',
      ],
      answer: 1,
      explain: 'A short timeout detects real failures faster, but a load spike can push response times past it and cause a needless failover, which can make a struggling system worse.',
      facts: ['f21'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In a design where users connect to one web server directly, users cannot reach the site if that server goes offline.", cite: "SDI1 p.9" },
    { id: 'f2', claim: "Vertical scaling has no failover or redundancy: if the one server goes down, the website or app goes down with it completely.", cite: "SDI1 p.9" },
    { id: 'f3', claim: "With a load balancer and a second web server, if server 1 goes offline all traffic is routed to server 2, which keeps the site online, and a new healthy server is added to the pool.", cite: "SDI1 p.10" },
    { id: 'f4', claim: "Redundancy, the replication of functionality or state, is arguably the first line of defense against failures: when a node fails, the others can take over, and redundancy is the main reason distributed applications can achieve better availability than single-node ones.", cite: "UDS p.261" },
    { id: 'f5', claim: "Marc Brooker's four prerequisites for redundancy to actually improve availability: the added complexity must not cost more availability than it adds; the system must reliably detect which components are healthy; it must be able to run in degraded mode; and it must be able to return to fully redundant mode.", cite: "UDS p.261" },
    { id: 'f6', claim: "A load balancer adds complexity and new ways to fail, but its scalability and availability benefits almost always outweigh the risks, such as the load balancer itself failing.", cite: "UDS p.262" },
    { id: 'f7', claim: "Health checks are critical: if one of ten servers in the pool is unresponsive, 10% of requests fail, and the longer the load balancer takes to detect it, the longer clients see the failures.", cite: "UDS p.262" },
    { id: 'f8', claim: "Removing unhealthy servers assumes the others have enough capacity left (degraded mode), but replacements must also be added to the pool, or eventually there will not be enough servers for the load.", cite: "UDS p.262" },
    { id: 'f9', claim: "Masking a node failure in a stateful service is much more complex than in a stateless one, because it involves replicating state.", cite: "UDS p.262" },
    { id: 'f10', claim: "Redundancy only helps when redundant nodes cannot fail for the same reason at the same time; a faulty memory module crashing one server is unlikely to crash the others, but servers in one data center are all lost together if a fiber cut or electrical storm takes the data center down, so those failures are correlated.", cite: "UDS pp.262–263" },
    { id: 'f11', claim: "Cloud regions contain multiple data centers called Availability Zones (AZs), far enough apart to minimize correlated failures such as power cuts but close enough that latency is low enough to support synchronous replication without a significant penalty.", cite: "UDS p.263" },
    { id: 'f12', claim: "A stateless service can run in several AZs behind a shared load balancer so losing one AZ does not affect availability, while stateful services need a replication protocol to keep state in sync across AZs.", cite: "UDS p.263" },
    { id: 'f13', claim: "To tolerate a catastrophic event that destroys an entire region with all its AZs, the stack can be duplicated in multiple regions with global DNS load balancing, with state replicated asynchronously because of high latency between regions; the chance of an entire region being destroyed is extremely low, so you should have very good reasons first, and legal compliance is a more likely reason to be in multiple regions.", cite: "UDS pp.263–264" },
    { id: 'f14', claim: "In a database tier with one master, one database offers no failover; if a slave goes offline reads go to other slaves (or temporarily the master), and if the master goes offline a slave is promoted to master and a new slave replaces it.", cite: "SDI1 pp.11, 13" },
    { id: 'f15', claim: "In production, promoting a new master is more complicated because the slave's data might not be up to date, and the missing data needs to be recovered with data recovery scripts.", cite: "SDI1 p.13" },
    { id: 'f16', claim: "Failover means promoting a follower to be the new leader, reconfiguring clients to send writes to it, and having the other followers consume changes from it; it can be done manually or automatically.", cite: "DDIA p.172" },
    { id: 'f17', claim: "Automatic failover usually (1) decides the leader has failed, most often by timeout because there is no foolproof detection (for example, no response for 30 seconds), (2) chooses a new leader, ideally the replica with the most up-to-date data, and (3) reconfigures the system to use it and makes sure a returning old leader becomes a follower.", cite: "DDIA pp.172–173" },
    { id: 'f18', claim: "With asynchronous replication the new leader may not have all of the old leader's writes, and the most common solution is to discard the old leader's unreplicated writes, which may violate clients' durability expectations.", cite: "DDIA p.173" },
    { id: 'f19', claim: "In an incident at GitHub, an out-of-date MySQL follower was promoted to leader and reused auto-increment primary keys that were also used in Redis, causing inconsistency that disclosed some private data to the wrong users.", cite: "DDIA p.173" },
    { id: 'f20', claim: "Split brain is when two nodes both believe they are leader; if both accept writes without conflict resolution, data is likely to be lost or corrupted, and some systems shut one node down as a safety catch (fencing, or STONITH).", cite: "DDIA p.173" },
    { id: 'f21', claim: "A longer failure-detection timeout means a longer recovery time, but a timeout that is too short can cause unnecessary failovers, for example during a temporary load spike, which can make a struggling system worse.", cite: "DDIA pp.173–174" },
    { id: 'f22', claim: "Because of these problems, some operations teams prefer to perform failover manually even when the software supports automatic failover.", cite: "DDIA p.174" },
    { id: 'f23', claim: "Manual failover by human operators is generally slower than computers, and any system that performs automatic failover without a proven consensus algorithm is likely to behave badly in adverse network conditions.", cite: "DDIA p.387" },
    { id: 'f24', claim: "With synchronous replication the leader waits for followers to acknowledge a write before responding; relational databases often support a mix of synchronous and asynchronous replication, so PostgreSQL can run one synchronous follower as an up-to-date backup of the leader and fail over to it without losing data; managed databases such as AWS RDS and Azure SQL Database support automated failover.", cite: "UDS p.201" },
    { id: 'f25', claim: "Fully synchronous replication has a cost: one slow replica slows every request, and if any replica is unreachable the data store becomes unavailable.", cite: "UDS p.201" },
    { id: 'f26', claim: "Hardware redundancy (RAID disks, dual power supplies, backup generators) makes total failure of one machine fairly rare, but as data volumes and machine counts grow, systems are moving toward software fault tolerance that survives the loss of entire machines.", cite: "DDIA pp.27–28" },
    { id: 'f27', claim: "A system that tolerates machine failure can be patched one node at a time without downtime, whereas a single-server system needs planned downtime to reboot.", cite: "DDIA p.28" },
    { id: 'f28', claim: "In SDI1's Google Drive design, a failed load balancer is replaced by the secondary, which becomes active and picks up traffic; load balancers usually monitor each other with a heartbeat and one is considered failed if it has not sent a heartbeat for some time.", cite: "SDI1 p.260" },
    { id: 'f29', claim: "Any physical part of a machine can fail, including disks, memory modules, power supplies, motherboards and NICs.", cite: "UDS p.251" },
    { id: 'f30', claim: "A single point of failure (SPOF) is a component whose failure brings the entire system down with it.", cite: "UDS p.253" },
    { id: 'f31', claim: "With a synchronous follower, the follower is guaranteed to have an up-to-date copy, so if the leader suddenly fails the data is still on the follower; but if the synchronous follower does not respond, the leader must block all writes until it is available again, so usually one follower is synchronous and, if it becomes unavailable or slow, an asynchronous follower is made synchronous (semi-synchronous).", cite: "DDIA p.170" },
    { id: 'f32', claim: "With fully asynchronous replication, if the leader fails and is not recoverable, any writes not yet replicated to followers are lost, even if they were confirmed to the client; in exchange the leader can keep processing writes even if all followers have fallen behind.", cite: "DDIA p.171" },
    { id: 'f33', claim: "The new leader can be chosen by an election (a majority of the remaining replicas) or appointed by a previously elected controller node; getting all nodes to agree on a new leader is a consensus problem, and a returning old leader might still believe it is leader.", cite: "DDIA pp.172–173" },
    { id: 'f34', claim: "Tools like ZooKeeper provide an outsourced consensus, failure detection and membership service; for fault-tolerant problems reducible to consensus, using something like ZooKeeper is advisable over developing your own algorithms.", cite: "DDIA p.387" },
  ],
}

export default lesson
