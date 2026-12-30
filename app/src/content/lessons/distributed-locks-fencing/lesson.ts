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

// Two workers editing one shared file, after DDIA Figures 8-4/8-5 and UDS §9.2. Worker names are illustrative.
const w1 = (extra: Partial<DNode> = {}) => node('w1', 'worker', 'Client 1', 1, 1, extra)
const w2 = (extra: Partial<DNode> = {}) => node('w2', 'worker', 'Client 2', 1, 7, extra)
const lock = (extra: Partial<DNode> = {}) => node('lock', 'service', 'Lock service', 6, 4, extra)
const store = (extra: Partial<DNode> = {}) => node('store', 'storage', 'File storage', 11, 4, { sub: 'report.csv', ...extra })
const l1 = (extra: Partial<DEdge> = {}) => edge('l1', 'w1', 'lock', extra)
const l2 = (extra: Partial<DEdge> = {}) => edge('l2', 'w2', 'lock', extra)
const s1 = (extra: Partial<DEdge> = {}) => edge('s1', 'w1', 'store', extra)
const s2 = (extra: Partial<DEdge> = {}) => edge('s2', 'w2', 'store', extra)

const lesson: Lesson = {
  num: 55,
  slug: 'distributed-locks-fencing',
  title: 'Distributed locks, leases & fencing tokens (GC pauses, stale leaders)',
  summary: 'A lock with a timeout looks safe until its holder pauses. See how GC pauses create a stale lock holder, how fencing tokens make the resource reject it, and how version checks stop lost updates.',
  level: 'Advanced',
  minutes: 12,
  prereqs: ['consensus-leader-election', 'time-ordering'],
  learn: [
    'Why distributed locks are usually leases that expire',
    'How a process pause lets two clients write at once',
    'Why checking the clock before writing is not enough',
    'Fencing tokens: the storage rejects stale writers',
    'Version checks against lost updates (and their limits)',
  ],
  steps: [
    step({
      id: 'one-writer',
      short: 'Only one writer',
      kind: 'problem',
      title: 'Two workers must not edit the same file at once',
      body: [
        'Two workers update one file in shared storage. Each reads the file, changes it in memory and writes it back. If both do it at the same time, one overwrites the other and the file is corrupted.',
        'On one machine you would grab a mutex. Across machines there is no shared memory, only messages over a network that can be slow or lose them.',
      ],
      facts: ['f1', 'f2', 'f3'],
      scene: scene(
        'Client 1 and Client 2 both write to the same file with nothing coordinating them. The file and clients are illustrative.',
        [w1({ state: 'active' }), w2({ state: 'active' }), store({ state: 'slow', badge: 'two writers' })],
        [s1({ label: 'write', active: true }), s2({ label: 'write', active: true })],
        [packet('s1'), packet('s2', { delayMs: 200 })],
        ['request'],
      ),
    }),
    step({
      id: 'plain-lock',
      short: 'A plain lock',
      kind: 'naive',
      title: 'First try: a lock service that hands out one lock',
      body: [
        'Run a lock service. A worker asks for the lock, writes, then releases it. The service only gives the lock to one worker at a time, and in this first try only the holder can release it.',
        'What if Client 1 crashes while holding it? Nobody else may release the lock, so Client 2 waits forever. The usual way out, and the one we use here, is to make the lock a **lease**: a lock with an expiry time, so it is eventually released if the holder fails.',
      ],
      whatChanged: ['+ Lock service (only the holder releases)'],
      facts: ['f4', 'f5'],
      scene: scene(
        'Client 1 holds the lock and crashes. Client 2 asks for the lock and waits, because nothing will ever release it.',
        [w1({ state: 'failed', badge: 'crashed holding lock' }), w2({ state: 'slow', tag: 'waiting…' }), lock({ state: 'active', badge: 'held by Client 1' }), store()],
        [l1({ broken: true }), l2({ label: 'lock please', active: true })],
        [packet('l2', { dropAt: 0.95 })],
        ['request'],
      ),
    }),
    step({
      id: 'lease',
      short: 'Lease with expiry',
      kind: 'technique',
      title: 'Make it a lease: the lock expires unless renewed',
      body: [
        'A lease is a lock with a timeout. The holder must renew it before it runs out. If the holder dies, renewals stop, the lease expires, and another worker can take it.',
        'You can build this on a store that offers an atomic compare-and-swap with a time-to-live: “create key `lock/report` with a TTL, only if it does not exist.” We will use DDIA’s sample expiry of 30 seconds. The store itself must be replicated, or its own failure stops everyone.',
      ],
      whatChanged: ['Lock → lease with TTL'],
      metrics: [metric('ttl', 'Lease expiry (DDIA example)', '30 s', ['f8'])],
      facts: ['f5', 'f6', 'f7', 'f8'],
      scene: scene(
        'Client 1 holds a lease with DDIA’s sample 30-second expiry and keeps renewing it, then writes the file while it holds the lease.',
        [w1({ state: 'active', tag: 'holds lease' }), w2({ tag: 'waits for expiry' }), lock({ state: 'active', badge: 'lease: Client 1, 30 s' }), store()],
        [l1({ label: 'renew', active: true, bidirectional: true }), l2({ label: 'lease?' }), s1({ label: 'write', active: true })],
        [packet('l1'), packet('l1', { style: 'response', reverse: true, delayMs: 900 }), packet('s1', { delayMs: 1600 })],
      ),
    }),
    step({
      id: 'gc-pause',
      short: 'Holder pauses',
      kind: 'break',
      title: 'The holder freezes, and the lease runs out underneath it',
      body: [
        'Client 1 checks its lease, sees time left, and is about to write. Then its runtime stops every thread for a garbage-collection pause. Stop-the-world GC pauses have sometimes lasted minutes.',
        'While Client 1 is frozen, the lease’s remaining time runs out (here, a 45-second pause is longer than the 30-second sample expiry). The lease expires. Client 2 gets a fresh lease and starts writing. Client 1 has no idea any time has passed.',
      ],
      callouts: [
        callout('warning', 'Pauses are everywhere', 'VM suspension and live migration, a closed laptop lid, context switches, slow disk I/O, swapping and SIGSTOP can all freeze a process at any line of code.', ['f11']),
      ],
      metrics: [metric('pause', 'GC pause', '45 s')],
      facts: ['f8', 'f9', 'f10', 'f12'],
      scene: scene(
        'Client 1 is frozen in a GC pause while its lease expires; the lock service grants a new lease to Client 2. The 45-second pause is illustrative.',
        [w1({ state: 'slow', badge: 'stop-the-world GC', tag: 'thinks: I hold the lease' }), w2({ state: 'active', tag: 'holds lease' }), lock({ state: 'active', badge: 'lease: Client 2' }), store()],
        [l1({ broken: true, label: 'lease expired' }), l2({ label: 'lease', active: true, bidirectional: true }), s2({ label: 'write', active: true })],
        [packet('l2'), packet('l2', { style: 'response', reverse: true, delayMs: 900 }), packet('s2', { delayMs: 1600 })],
      ),
    }),
    step({
      id: 'corruption',
      short: 'Both write',
      kind: 'break',
      title: 'The pause ends and both clients write',
      body: [
        'The GC pause ends. Client 1 continues from the exact line it stopped on and writes its stale copy of the file. Client 2 is also writing. The writes clash and the file is corrupted.',
        'This is not a thought experiment. HBase used to have exactly this bug.',
      ],
      callouts: [
        callout('anti-pattern', '“I am the chosen one”', 'A node that believes it holds the lock may already have been replaced. Its own belief proves nothing.', ['f26']),
      ],
      metrics: [metric('writers', 'Writers at once', '2', [], true)],
      facts: ['f13', 'f14'],
      scene: scene(
        'Client 1 wakes from its pause and writes the file while Client 2, the real lease holder, is also writing. The file is corrupted.',
        [w1({ state: 'failed', badge: 'woke up, writes', tag: 'stale holder' }), w2({ state: 'active', tag: 'real holder' }), lock({ badge: 'lease: Client 2' }), store({ state: 'failed', badge: 'corrupted' })],
        [s1({ label: 'write (stale)', active: true, style: 'error' }), s2({ label: 'write', active: true }), l2()],
        [packet('s1', { style: 'error' }), packet('s2', { delayMs: 300 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'check-clock',
      short: 'Check the clock?',
      kind: 'break',
      title: 'Why “check the expiry before writing” does not save you',
      body: [
        'Could Client 1 just compare the lease expiry with its clock right before writing? Three separate problems. Clocks on different machines drift. The *process* can pause after the check and before the write. And even without a pause, a *network* delay can let the lease expire while the write is still travelling to storage.',
        'DDIA’s loop renews whenever less than 10 seconds remain, and its example pause is 15 seconds. Leaving a margin like that makes the problem rarer, not impossible. A lease alone cannot guarantee that only one client acts at a time.',
      ],
      callouts: [
        callout('key-idea', 'The client cannot police itself', 'The check has to happen at the resource, at the moment the write arrives.', ['f19']),
      ],
      metrics: [metric('buffer', 'Renew threshold (DDIA)', '10 s', ['f8']), metric('stall', 'Example pause (DDIA)', '15 s', ['f9'], true)],
      facts: ['f8', 'f9', 'f15'],
      scene: scene(
        'Client 1 checks its lease with 10 seconds left, then stalls for 15 seconds before its write reaches storage, so the write arrives after the lease has expired. This timeline combines DDIA’s 10-second threshold and 15-second pause and is illustrative.',
        [w1({ state: 'slow', badge: 'checked: 10 s left ✓', tag: 'then paused 15 s' }), w2({ state: 'active', tag: 'holds lease' }), lock({ badge: 'lease: Client 2' }), store({ state: 'slow' })],
        [s1({ label: 'write in flight', active: true, style: 'error' }), l1({ broken: true }), l2()],
        [packet('s1', { style: 'error', durationMs: 2400 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'fencing-token',
      short: 'Fencing tokens',
      kind: 'technique',
      title: 'Fencing: every lease comes with a rising number',
      body: [
        'Each time the lock service grants a lease, it also returns a **fencing token**: a number that increases with every grant (it only has to go up, not by exactly one). Client 1 got token 33. After its lease expired, Client 2 got token 34.',
        'Every write to storage must carry the token. For this file, the storage remembers the highest token it has accepted. Client 2 writes with 34, which is accepted. When Client 1 wakes up and writes with 33, storage has already processed a write with 34, so it rejects the write.',
      ],
      callouts: [
        callout('good-to-know', 'Free tokens from ZooKeeper', 'ZooKeeper’s transaction ID (zxid) or node version (cversion) only ever increase, so either can serve as the fencing token.', ['f18']),
      ],
      whatChanged: ['+ Fencing token on every lease', 'Storage keeps the highest token'],
      metrics: [metric('t1', 'Client 1 token', '33', ['f17']), metric('t2', 'Client 2 token', '34', ['f17']), metric('max', 'Highest seen', '34', ['f17'], true)],
      facts: ['f16', 'f17', 'f18'],
      scene: scene(
        'Client 2 writes with token 34 and is accepted. Client 1’s late write with token 33 is rejected as an old token, following DDIA Figure 8-5.',
        [w1({ state: 'failed', badge: 'token 33', tag: 'rejected' }), w2({ state: 'active', badge: 'token 34' }), lock({ state: 'active', badge: 'next token: higher' }), store({ state: 'active', badge: 'highest accepted: 34' })],
        [s2({ label: 'write, token 34', active: true, bidirectional: true }), s1({ label: 'write, token 33', active: true, style: 'error' }), l2({ style: 'response' })],
        [packet('s2'), packet('s2', { style: 'response', reverse: true, delayMs: 900 }), packet('s1', { style: 'error', delayMs: 1400, dropAt: 0.9 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'resource-checks',
      short: 'Storage must check',
      kind: 'tradeoff',
      title: 'The resource has to do the checking',
      body: [
        'Fencing only works if the resource itself checks the token as it handles each write, and rejects any write whose token has gone backwards. A check done separately, before the write, could go stale just like the client’s own check. If your storage has no support for tokens, DDIA suggests you *might* work around it, for example by including the token in the file name; either way, some check is needed so requests outside the lock’s protection are not processed.',
        'That extra check is a good habit anyway. A service should protect itself from clients that misbehave by accident.',
        'Limits: fencing stops honest clients that are out of date. A client that lies on purpose could send a fake token. That is a Byzantine fault, which this design does not handle.',
      ],
      callouts: [
        callout('anti-pattern', 'Client-side lock checks', 'Checking “do I still hold the lock?” in the client is not enough; the client can be stale the instant after it checks.', ['f19']),
      ],
      facts: ['f19', 'f20', 'f21'],
      scene: scene(
        'As each write arrives, the storage service compares its token with the highest one it has accepted for this file (34) and refuses anything lower.',
        [w1({ state: 'dimmed', badge: 'token 33' }), w2({ state: 'active', badge: 'token 34' }), lock({ state: 'dimmed' }), store({ state: 'active', badge: 'on write: token < 34 → reject' })],
        [s2({ label: 'write, token 34', active: true }), s1({ label: 'token 33', style: 'error' })],
        [packet('s2'), packet('s1', { style: 'error', delayMs: 600, dropAt: 0.9 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'compare-and-swap',
      short: 'Version + CAS',
      kind: 'case',
      title: 'Variation: write only if the version has not changed',
      body: [
        'A related tool: give the file a version number that goes up on every update. The lease holder reads the file at version 42, does its work, and writes back with “only if the version is still 42”. The store applies that atomically and bumps the version to 43. Many stores support this compare-and-swap.',
        'This stops **lost updates**: a holder whose read is out of date fails, because someone else already moved the version on. It is not the same as fencing, though. A stale lease holder can still win the compare-and-swap if nobody else has changed the version since its read.',
        'No conditional writes at all? Then design for an occasional race. That can be fine when, for example, two momentary holders both perform the *same* idempotent update.',
      ],
      callouts: [
        callout('good-to-know', 'Rule of thumb', 'If you must have a single leader, keep its work small and be ready for there to sometimes be two.', ['f24']),
      ],
      whatChanged: ['+ Version check on write (compare-and-swap)'],
      metrics: [metric('read', 'Version read', '42', ['f25']), metric('after', 'Version after write', '43', ['f25'], true)],
      facts: ['f22', 'f23', 'f24', 'f25'],
      scene: scene(
        'Client 2 writes “if version = 42” and wins, moving the file to version 43; Client 1’s later write “if version = 42” fails because its read is out of date.',
        [w1({ state: 'failed', tag: 'if v = 42 → fails' }), w2({ state: 'active', tag: 'if v = 42 → ok' }), lock({ state: 'dimmed' }), store({ state: 'active', badge: 'version 43' })],
        [s2({ label: 'write if v = 42', active: true, bidirectional: true }), s1({ label: 'write if v = 42', active: true, style: 'error' })],
        [packet('s2'), packet('s2', { style: 'response', reverse: true, delayMs: 900 }), packet('s1', { style: 'error', delayMs: 1400, dropAt: 0.9 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'A lease decides who may try; the resource decides who succeeds',
      body: [
        'Distributed locks are usually leases, so a failed holder’s lock eventually expires. But any process can pause for a long time, so a lease holder can be stale without knowing it. Checking the clock in the client does not fix that.',
        'Make the resource reject stale writers: send a strictly increasing fencing token with every write, and have the resource check it as it handles the write. Version checks with compare-and-swap add protection against lost updates. The lock service must be fault-tolerant itself.',
      ],
      facts: ['f4', 'f5', 'f7', 'f12', 'f15', 'f16', 'f19', 'f22'],
      scene: scene(
        'Lease plus fencing: the lock service hands out increasing tokens, and storage rejects any token lower than the highest it has accepted.',
        [w1({ state: 'dimmed', badge: 'token 33' }), w2({ state: 'active', badge: 'token 34' }), lock({ state: 'active', badge: 'lease + token' }), store({ state: 'active', badge: 'highest accepted: 34' })],
        [l2({ label: 'lease → 34', active: true, bidirectional: true }), s2({ label: 'write, token 34', active: true }), s1({ style: 'error' })],
        [packet('l2'), packet('s2', { delayMs: 900 })],
      ),
    }),
  ],
  wwh: {
    why: [
      'Some resources must have one writer at a time, or concurrent writes corrupt them.',
      'If only the holder can release a lock, a crashed holder blocks everyone forever; an expiring lease is the usual fix.',
      'A process can be paused at any moment for seconds or minutes, so a lease holder can wake up stale and write anyway.',
    ],
    when: [
      'A lease when exactly one node should do a job or own a resource, such as a leader for a partition or one writer for a file.',
      'A fencing token whenever a stale holder writing would corrupt data.',
      'A version check (compare-and-swap) when read-modify-write updates must not overwrite each other.',
    ],
    whenNot: [
      'Do not rely on a lease alone for correctness; it cannot guarantee mutual exclusion by itself.',
      'Fencing does not protect against clients that lie on purpose (Byzantine faults).',
      'Do not treat a version check as fencing: a stale holder can still succeed if nobody changed the version.',
      'If two momentary holders would perform the same idempotent update, an occasional double holder may be acceptable without fencing.',
    ],
    how: [
      'Acquire a lease with a TTL through compare-and-swap in a replicated store, and renew it before it expires.',
      'Have the lock service return a fencing token that strictly increases with every grant.',
      'Send the token with every write; the resource checks it while handling the write and rejects any token lower than the highest it has accepted.',
      'To avoid lost updates, store a version number and write only if it is unchanged since your read.',
    ],
    tradeoffs: [
      'The resource must take part: it has to check tokens or support conditional writes.',
      'The lock service must itself be replicated and fault-tolerant.',
      'Without conditional writes you must design for occasional races.',
    ],
    facts: ['f1', 'f4', 'f5', 'f6', 'f7', 'f12', 'f13', 'f15', 'f16', 'f17', 'f19', 'f21', 'f22', 'f23', 'f25'],
  },
  quiz: [
    {
      q: 'Client 1 holds a lease with token 33, then pauses. Client 2 gets token 34 and writes. Client 1 wakes and writes with token 33. What should storage do?',
      options: [
        'Accept it, because Client 1 had a valid lease when it started',
        'Reject it, because it has already processed a write with token 34',
        'Merge both writes',
        'Ask the lock service whether Client 1 is alive',
      ],
      answer: 1,
      explain: 'For this resource, storage remembers the highest token it has accepted (34) and rejects a write whose token is lower.',
      facts: ['f17'],
    },
    {
      q: 'Why does checking “my lease still has 10 seconds left” right before writing not guarantee safety?',
      options: [
        'Because leases cannot be renewed',
        'Because the process can pause after the check, clocks drift, and the lease can expire while the write is in flight',
        'Because 10 seconds is always too short',
        'Because the lock service ignores clock checks',
      ],
      answer: 1,
      explain: 'Clock sync is imperfect, the process can pause after the check, and a network delay can let the lease expire while the write is in flight. A lease alone cannot ensure mutual exclusion.',
      facts: ['f8', 'f9', 'f15'],
    },
    {
      q: 'Who has to enforce fencing tokens for them to work?',
      options: [
        'Each client, by checking its lock status',
        'The lock service, by revoking leases faster',
        'The resource being protected, by rejecting writes with older tokens',
        'Nobody; the token alone prevents conflicts',
      ],
      answer: 2,
      explain: 'Fencing requires the resource itself to check tokens; relying on clients to check themselves is not sufficient.',
      facts: ['f19'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Systems often need exactly one of something: one leader per database partition to avoid split brain, one client holding the lock on a resource so concurrent writes do not corrupt it, or one user per username.", cite: "DDIA p.315" },
    { id: 'f2', claim: "In UDS's example several processes update a file on a shared file store, and a lease is used to lock the critical section: the process that acquires it reads the file, updates it in memory and writes it back.", cite: "UDS p.93" },
    { id: 'f3', claim: "On a single machine, mutexes, semaphores, atomic counters and similar tools make multi-threaded code safe, but they do not carry over to distributed systems, which have no shared memory, only messages over an unreliable network.", cite: "DDIA p.311" },
    { id: 'f4', claim: "A distributed lock is usually implemented as a lease, which has an expiry time so that it is eventually released if the client fails.", cite: "DDIA p.382" },
    { id: 'f5', claim: "A lease is like a lock with a timeout: only one node holds it at a time, the holder must renew it periodically before it expires, and if the holder fails it stops renewing so another node can take over when the lease expires.", cite: "DDIA p.309" },
    { id: 'f6', claim: "A lease can be built on a fault-tolerant key-value store with a linearizable compare-and-swap and a TTL: each process tries to create the key, and the first to succeed holds the lease until it stops renewing it.", cite: "UDS pp.91–92" },
    { id: 'f7', claim: "The store that holds leases must itself be fault-tolerant, which means replicating its state over several nodes; if it ran on a single node that failed, nobody could acquire a lease.", cite: "UDS p.94" },
    { id: 'f8', claim: "DDIA's lease loop renews the lease when less than 10 seconds remain and then processes the request if the lease is valid; the expiry is set by another machine (for example now plus 30 seconds) but compared with the local clock, so clocks out of sync by more than a few seconds cause strange behaviour.", cite: "DDIA p.309" },
    { id: 'f9', claim: "Even with a local monotonic clock, the loop assumes little time passes between checking the lease and processing the request; if the thread stops for 15 seconds around the validity check, the lease has likely expired and another node is already leader, and nothing tells the thread.", cite: "DDIA pp.309–310" },
    { id: 'f10', claim: "Stop-the-world garbage-collection pauses have sometimes lasted several minutes, and even \"concurrent\" collectors such as the HotSpot JVM's CMS must stop the world from time to time.", cite: "DDIA p.310" },
    { id: 'f11', claim: "Other causes of long pauses include suspending and resuming a virtual machine (for example for live migration), a laptop lid being closed, context switches and hypervisor steal time, slow synchronous disk I/O, swapping to disk, and a SIGSTOP signal.", cite: "DDIA pp.310–311" },
    { id: 'f12', claim: "A node must assume its execution can pause for a significant time at any point, even mid-function; meanwhile the rest of the system may declare it dead, and the node only notices later when it checks its clock.", cite: "DDIA p.311" },
    { id: 'f13', claim: "If the client holding a lease is paused too long, the lease expires and another client acquires it and writes; when the paused client resumes it wrongly believes it still holds a valid lease and also writes, so the writes clash and corrupt the file.", cite: "DDIA pp.315–316" },
    { id: 'f14', claim: "This lock bug is not theoretical: HBase used to have this problem.", cite: "DDIA p.315" },
    { id: 'f15', claim: "A process could compare the lease expiry with its local clock before writing, but clock sync is imperfect and the lease can expire while the write request is in flight; checking that the expiry is far enough in the future is not foolproof, so a lease cannot guarantee mutual exclusion by itself.", cite: "UDS p.93" },
    { id: 'f16', claim: "Fencing: every time the lock service grants a lock or lease it also returns a fencing token, a number that increases with every grant, and every write to the storage service must include the client's current token.", cite: "DDIA p.316" },
    { id: 'f17', claim: "In DDIA's example client 1 gets the lease with token 33 and then pauses; client 2 gets token 34 and writes; when client 1 later writes with token 33, the storage service rejects it because it has already processed a write with the higher token 34.", cite: "DDIA pp.316–317" },
    { id: 'f18', claim: "With ZooKeeper as the lock service, the transaction ID zxid or the node version cversion can be used as the fencing token, because both increase monotonically.", cite: "DDIA pp.317, 383" },
    { id: 'f19', claim: "Fencing needs the resource itself to check tokens and reject writes whose token has gone backwards; relying on clients to check their own lock status is not enough, and a resource without native support might, for example, include the token in the file name.", cite: "DDIA p.317" },
    { id: 'f20', claim: "Checking tokens on the server side is a good thing, because a service should not assume its clients are always well-behaved and should protect itself from accidentally abusive clients.", cite: "DDIA p.317" },
    { id: 'f21', claim: "Fencing tokens catch a node that is wrong by accident, such as one that has not noticed its lease expired; a node that deliberately wants to subvert the system could send a fake token, and such lying (Byzantine) faults are outside this model.", cite: "DDIA p.317" },
    { id: 'f22', claim: "Another fix is to give the file a version number that increases on every update; the lease holder reads the file and its version, computes, and writes back only if the version is unchanged, using an atomic compare-and-swap that many stores support.", cite: "UDS pp.93–94" },
    { id: 'f23', claim: "If the store does not support conditional writes, you must design for occasional races; that can be acceptable, for example when two momentary leaders both perform the same idempotent update.", cite: "UDS p.94" },
    { id: 'f24', claim: "As a rule of thumb, if you must have a leader, minimize the work it does and be prepared to occasionally have more than one.", cite: "UDS p.94" },
    { id: 'f25', claim: "Object-level optimistic concurrency: if a transaction reads version 42 of an object, it can update it only if the version is still 42, atomically bumping it to 43; otherwise the transaction aborts and restarts.", cite: "UDS p.137" },
    { id: 'f26', claim: "A node that believes it is \"the chosen one\" (leader or lock holder) may already have been declared dead and replaced, for example after a network interruption or GC pause, and if others believe its messages the system can do something incorrect.", cite: "DDIA p.315" },
  ],
}

export default lesson
