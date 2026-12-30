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

// The wallet accounts, balances and transfers follow SDI2's ch28 wallet figures (f9, f10); the layout and the bug story are illustrative.
const client = (extra: Partial<DNode> = {}) => node('client', 'client', 'Wallet app', 1, 4, { state: 'active', ...extra })
const cmdq = (extra: Partial<DNode> = {}) => node('cmdq', 'queue', 'Command queue', 4, 2, { sub: 'FIFO', ...extra })
const validator = (extra: Partial<DNode> = {}) => node('validate', 'worker', 'Validate', 7, 2, { sub: 'state machine', ...extra })
const events = (extra: Partial<DNode> = {}) => node('events', 'topic', 'Event log', 7, 6, { sub: 'append-only', ...extra })
const applier = (extra: Partial<DNode> = {}) => node('apply', 'worker', 'Apply', 10, 6, { sub: 'deterministic', ...extra })
const state = (extra: Partial<DNode> = {}) => node('state', 'database', 'Balances', 10, 2, { sub: 'write-side state', ...extra })
const esEdges = (extra: Partial<DEdge> = {}) => [
  edge('c-q', 'client', 'cmdq', { label: 'transfer $1 A→C', active: true, ...extra }),
  edge('q-v', 'cmdq', 'validate', { active: true, ...extra }),
  edge('v-s', 'validate', 'state', { label: 'read balance', style: 'response', active: true, ...extra }),
  edge('v-e', 'validate', 'events', { label: 'append A:-$1, C:+$1', active: true, ...extra }),
  edge('e-a', 'events', 'apply', { label: 'then apply', active: true, ...extra }),
  edge('a-s', 'apply', 'state', { label: 'update', active: true, ...extra }),
]
const esPackets = () => [
  packet('c-q'),
  packet('q-v', { delayMs: 900 }),
  packet('v-s', { style: 'response', delayMs: 1800 }),
  packet('v-e', { delayMs: 2700 }),
  packet('e-a', { delayMs: 3600 }),
  packet('a-s', { delayMs: 4500 }),
]

const lesson: Lesson = {
  num: 68,
  slug: 'event-sourcing-replay',
  title: 'Event sourcing & replay',
  summary: 'Store every change as an immutable event, derive the current state by applying events in order, and replay the log to answer audit questions, rebuild views after a projection bug and build new views.',
  level: 'Advanced',
  minutes: 13,
  prereqs: ['cdc-materialized-views-cqrs', 'pub-sub-log-based-streaming'],
  learn: [
    'Why overwriting state loses the story',
    'Commands vs events',
    'A deterministic state machine applies events',
    'Replay to audit, check new code and rebuild views',
    'Snapshots, lag and the right to be forgotten',
  ],
  steps: [
    step({
      id: 'auditors',
      short: 'Auditor questions',
      kind: 'problem',
      title: 'An auditor asks: why is this balance what it is?',
      body: [
        'You run a digital wallet. An auditor asks three questions. What was this account’s balance at any given time? How do you know the past and current balances are correct? After you change the code, how do you prove it is still right?',
        'Your wallet stores one row per account with the current balance. That table tells you today’s balances and nothing more. It does not say why a balance changed or what it was before, so on its own it cannot answer the auditor’s questions about the past.',
      ],
      metrics: [metric('balanceA', 'Account A balance', '$5', ['f10'])],
      facts: ['f1', 'f2', 'f10'],
      scene: scene(
        'The wallet app updates a balances table. An auditor asks for history the table does not keep.',
        [client(), state({ x: 6, y: 4, state: 'active', badge: 'A:$5 B:$4 C:$3 D:$2' }), node('auditor', 'user', 'Auditor', 11, 4, { tag: 'why $5?' })],
        [edge('c-s', 'client', 'state', { label: 'UPDATE balance', active: true }), edge('au-s', 'auditor', 'state', { label: 'history?', style: 'error', active: true })],
        [packet('c-s'), packet('au-s', { style: 'error', delayMs: 900, dropAt: 0.7 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'overwrite',
      short: 'Overwrite in place',
      kind: 'naive',
      title: 'First try: update the balance in place',
      body: [
        'The obvious design: on each transfer, subtract from one row and add to another inside a transaction. The table always shows the latest balances.',
        'Each update replaces the old value. The old balance, and the reason it changed, are gone.',
      ],
      whatChanged: ['Balances updated in place'],
      metrics: [metric('balanceA', 'Account A balance', '$5 → $4', ['f10'])],
      facts: ['f2', 'f9', 'f10'],
      scene: scene(
        'A transfer of $1 from A to C overwrites both rows. The previous balances disappear.',
        [client(), state({ x: 6, y: 4, state: 'active', badge: 'A:$4 C:$4' })],
        [edge('c-s', 'client', 'state', { label: 'A -= 1, C += 1', active: true })],
        [packet('c-s', { count: 2 })],
        ['request'],
      ),
    }),
    step({
      id: 'bug-overwrites',
      short: 'A bug destroys data',
      kind: 'break',
      title: 'A bad deploy corrupts balances, and rollback does not help',
      body: [
        'A new release has a bug that credits the wrong amount. You roll the code back. But the bad balances are already written over the good ones, and rolling back code does nothing to fix data already in the database.',
        'With only current state stored, you cannot see why each balance changed, and the history you would need to repair it was overwritten.',
      ],
      callouts: [
        callout('anti-pattern', 'Destructive writes', 'When code can overwrite data in place, recovering from a buggy deploy is much harder.', ['f3']),
      ],
      metrics: [metric('history', 'Old balances kept', 'None', [], true)],
      facts: ['f2', 'f3'],
      scene: scene(
        'Buggy code overwrites balances. The table is now wrong and nothing records what it held before. The bug is illustrative.',
        [client({ state: 'failed', badge: 'buggy v2' }), state({ x: 6, y: 4, state: 'failed', badge: 'wrong balances' }), node('auditor', 'user', 'Auditor', 11, 4)],
        [edge('c-s', 'client', 'state', { label: 'bad credits', style: 'error', active: true }), edge('au-s', 'auditor', 'state', { label: 'what was it before?', style: 'error', active: true, broken: true })],
        [packet('c-s', { style: 'error', count: 3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'ledger',
      short: 'Keep a ledger',
      kind: 'technique',
      title: 'Event sourcing: store what happened, not just the result',
      body: [
        'Accountants solved this centuries ago. They write each transaction into an **append-only ledger** and add the entries up to get the accounts. A mistake is never erased. It is fixed by adding a **compensating** entry, such as a refund.',
        '**Event sourcing** applies the same idea to software. Every change becomes an immutable event in an append-only log. Updates and deletes are discouraged or forbidden. Each event describes something that happened in the business. In SDI2’s wallet, a $1 transfer from A to C is recorded as two entries, `A:-$1` and `C:+$1`, kept in FIFO order.',
      ],
      callouts: [
        callout('key-idea', 'Not the same as CDC', 'CDC pulls low-level row changes out of a mutable database. Event sourcing makes the application itself write meaningful events.', ['f5']),
      ],
      whatChanged: ['+ Append-only event log', 'Balances become derived'],
      facts: ['f4', 'f5', 'f6', 'f9', 'f27'],
      scene: scene(
        'The wallet appends events to an append-only log. Balances are computed from the log, not stored as the source of truth.',
        [client(), events({ x: 5, y: 4, state: 'active', badge: 'A:-$1, C:+$1' }), state({ x: 10, y: 4, sub: 'derived', state: 'active' })],
        [edge('c-e', 'client', 'events', { label: 'append event', active: true }), edge('e-s', 'events', 'state', { style: 'async', label: 'add up', active: true })],
        [packet('c-e'), packet('e-s', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'command-event',
      short: 'Command becomes event',
      kind: 'technique',
      title: 'Commands can fail; events are facts',
      body: [
        'A request first arrives as a **command**: “transfer $1 from A to C.” Commands wait in a FIFO queue. The command might be invalid, for example if A’s balance is too low. So the state machine **validates it first**, against the write-side balances.',
        'The state machine takes commands **one at a time**: validate, generate the events, apply them, then take the next command. So each check sees the balances left by the previous command. A valid command produces **events**, named in the past tense. In this wallet that is `A:-$1` and `C:+$1`. Once recorded, an event is durable and immutable, and consumers cannot retroactively reject it.',
      ],
      callouts: [
        callout('warning', 'Validate before the fact', 'By the time a consumer sees an event, other consumers may already have acted on it. So validate before recording the confirmed event, or record a tentative event and a separate confirmation once validation succeeds.', ['f8']),
        callout('good-to-know', 'Keep the pair together', 'The two entries describe one transfer and must not be split. DDIA’s alternative is one self-contained event per user action, so the action is a single append, which is easy to make atomic.', ['f21']),
      ],
      whatChanged: ['+ Command queue (FIFO)', '+ Validation step'],
      metrics: [metric('events', 'Events in this example transfer', '2', ['f9'])],
      facts: ['f7', 'f8', 'f9', 'f21', 'f27', 'f28'],
      scene: scene(
        'A transfer command enters a FIFO queue. The state machine checks A’s write-side balance, appends two events to the log and applies them before taking the next command.',
        [client(), cmdq({ state: 'active', badge: 'A→C $1' }), validator({ state: 'active' }), events({ state: 'active' }), applier({ state: 'active' }), state({ state: 'active', badge: 'A:$4 C:$4' })],
        esEdges(),
        esPackets(),
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'deterministic',
      short: 'Deterministic apply',
      kind: 'technique',
      title: 'State is just the events, applied in order',
      body: [
        'Users want to see their balance, not a list of events. So an **apply** step reads events in order and updates the current state.',
        'Generating events may involve randomness or outside I/O, but **applying** a recorded event must be **deterministic**: no random numbers, no reading from the outside world. Applying the same event to the same state must always give the same result. That is what makes the next step possible.',
      ],
      metrics: [metric('balances', 'After 3 transfers', 'A $2 · B $5 · C $4 · D $3')],
      facts: ['f9', 'f10', 'f11', 'f12'],
      scene: scene(
        'The apply step reads the six events of SDI2’s three $1 transfers one by one and updates balances. Starting balances follow SDI2’s figures; the totals after the three transfers are worked out from them.',
        [client({ state: 'idle' }), cmdq(), validator(), events({ state: 'active', badge: '6 events' }), applier({ state: 'active' }), state({ state: 'active', badge: 'A:$2 B:$5 C:$4 D:$3' })],
        esEdges({ active: false }).map((e) => (e.id === 'e-a' || e.id === 'a-s' ? { ...e, active: true } : e)),
        [packet('e-a', { count: 3 }), packet('a-s', { delayMs: 900, count: 3 })],
        ['request'],
      ),
    }),
    step({
      id: 'replay',
      short: 'Replay the log',
      kind: 'technique',
      title: 'Replay: answer the auditor, check the code',
      body: [
        'The event list is immutable and the apply step is deterministic. Start from the same initial state and apply the same events in the same order, and you rebuild exactly the same history. Replay up to last Tuesday and you have last Tuesday’s balance.',
        'To check that a refactor did not change behaviour, run the old and new versions over the same events and compare results at the same log position. A deliberate fix *should* change the output, so compare it against the intended result instead. If the bug was in how state was derived, fix the code and rebuild the balances from the events. If wrong events were already recorded, append compensating events, as an accountant would.',
      ],
      callouts: [
        callout('key-idea', 'Replay leaves the log unchanged', 'In a log-based broker, reading does not change the log. Start a second consumer at an old offset, send its output somewhere new, and repeat as often as you like.', ['f17']),
      ],
      whatChanged: ['+ Replay job from the earliest retained event'],
      facts: ['f3', 'f6', 'f13', 'f14', 'f17'],
      scene: scene(
        'A replay job reads the event log from the earliest retained event and rebuilds a separate copy of the balances to compare with the live one at the same log position.',
        [
          events({ x: 3, y: 4, state: 'active', badge: 'earliest event →' }),
          applier({ x: 7, y: 2, label: 'Live apply', state: 'active', sub: 'v1' }),
          state({ x: 11, y: 2, state: 'active' }),
          node('replay', 'worker', 'Replay apply', 7, 6, { state: 'new', sub: 'v2 (fixed)' }),
          node('rebuilt', 'database', 'Rebuilt balances', 11, 6, { state: 'new', tag: 'compare' }),
        ],
        [
          edge('e-a', 'events', 'apply', { style: 'async', active: true }),
          edge('a-s', 'apply', 'state', { active: true }),
          edge('e-r', 'events', 'replay', { style: 'async', label: 'replay from start', active: true }),
          edge('r-b', 'replay', 'rebuilt', { active: true }),
        ],
        [packet('e-a', { style: 'async' }), packet('e-r', { style: 'async', count: 4 }), packet('r-b', { delayMs: 900, count: 2 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'many-views',
      short: 'Many views, one log',
      kind: 'case',
      title: 'CQRS: publish events, let readers build their own state',
      body: [
        'In SDI2’s design, the wallet publishes its events instead of sharing its write-side balances. A read-only state machine rebuilds a balance view that a query service serves to clients. Another builds state for a time period to investigate possible double charges. Each view is derived from the same log.',
        'The log also keeps facts that a balances table would throw away. In a shop, adding an item and then removing it cancels out for shipping, but analytics can still learn from it.',
      ],
      callouts: [
        callout('good-to-know', 'Eventually consistent', 'SDI2 says its read-only state machines lag behind somewhat but always catch up. That assumes they keep running and keep up with the event rate.', ['f23']),
      ],
      whatChanged: ['+ Balance view behind a query service', '+ Audit view'],
      facts: ['f15', 'f16', 'f23'],
      scene: scene(
        'The write side keeps its own balances and appends to the event log. Read-only consumers build a balance view, served to clients by a query service, and an audit view.',
        [
          node('writer', 'worker', 'Write side', 1, 2, { state: 'active', sub: 'validate + append' }),
          node('wstate', 'database', 'Write state', 1, 6, { sub: 'write-side balances' }),
          events({ x: 5, y: 2, state: 'active' }),
          node('v1', 'database', 'Balance view', 9, 1, { state: 'active', sub: 'read projection' }),
          node('qs', 'service', 'Query service', 12, 3, { state: 'active', tag: 'client queries' }),
          node('v2', 'database', 'Audit view', 9, 6, { state: 'active', tag: 'double charges?' }),
        ],
        [
          edge('w-ws', 'writer', 'wstate', { label: 'read / update', bidirectional: true, active: true }),
          edge('w-e', 'writer', 'events', { label: 'append', active: true }),
          edge('e-v1', 'events', 'v1', { style: 'async', label: 'rebuild', active: true }),
          edge('e-v2', 'events', 'v2', { style: 'async', active: true }),
          edge('qs-v1', 'qs', 'v1', { label: 'read', active: true }),
        ],
        [packet('w-e'), packet('e-v1', { style: 'async', delayMs: 900 }), packet('e-v2', { style: 'async', delayMs: 900 }), packet('qs-v1', { delayMs: 300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'snapshots',
      short: 'Snapshots speed it up',
      kind: 'tradeoff',
      title: 'The log only grows: snapshots and no compaction',
      body: [
        'Events typically record intent, and later events typically do not replace earlier ones. A CDC update usually carries the whole new row, so only the latest one per key matters. A wallet event like `A:-$1` is a **delta**. Keep only the latest event for account A and you lose the earlier debits and credits, so the replayed balance is wrong. You need the **whole history**.',
        'To avoid replaying everything on each restart, save a **snapshot** of the derived state together with the log position it covers, for example at 00:00 every day. On restart, load it, check where it left off, and resume from there. A snapshot is only a speed-up. The plan is still to keep every raw event and be able to reprocess the full log.',
      ],
      callouts: [
        callout('good-to-know', 'Storage is usually cheap enough', 'DDIA judges keeping all events forever viable for all but the very largest systems. Event volume and deletion requirements, such as privacy rules, can change that.', ['f26']),
      ],
      whatChanged: ['+ Daily snapshot'],
      facts: ['f18', 'f19', 'f20', 'f26'],
      scene: scene(
        'The apply step loads the midnight snapshot and its log position, then applies only the events after that position.',
        [
          events({ x: 3, y: 4, state: 'active', sub: 'full history kept' }),
          node('snap', 'storage', 'Snapshot', 7, 1, { state: 'new', sub: '00:00 + log position' }),
          applier({ x: 7, y: 6, state: 'active', sub: 'resume from snapshot' }),
          state({ x: 11, y: 4, state: 'active' }),
        ],
        [
          edge('s-a', 'snap', 'apply', { label: 'load', style: 'response', active: true }),
          edge('e-a', 'events', 'apply', { style: 'async', label: 'events after that position', active: true }),
          edge('a-s', 'apply', 'state', { active: true }),
        ],
        [packet('s-a', { style: 'response' }), packet('e-a', { style: 'async', delayMs: 900, count: 2 }), packet('a-s', { delayMs: 1800 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'costs',
      short: 'Lag and deletion',
      kind: 'tradeoff',
      title: 'What event sourcing costs you',
      body: [
        '**Stale reads.** Views are usually updated asynchronously, so a user can make a transfer and then read a balance view that does not show it yet. Updating a view synchronously needs a transaction spanning the log and the view.',
        '**Real deletion is hard.** A privacy rule may require truly erasing someone’s data. Appending a “deleted” event does not erase anything. Copies also survive in storage engines, filesystems, SSDs and deliberately immutable backups.',
        '**A shift in thinking.** Newman says event sourcing fits some cases really well but brings many headaches, and it asks developers to think differently.',
      ],
      callouts: [
        callout('warning', 'Know when to stop', 'Newman warns about the headaches. As a design judgment: use event sourcing where history and audit matter; for a simple CRUD screen, the extra machinery may not pay off.', ['f25']),
      ],
      facts: ['f22', 'f24', 'f25'],
      scene: scene(
        'A user’s transfer is in the log, but their balance view has not caught up. A deletion request cannot be met by appending another event.',
        [
          client({ tag: 'just paid' }),
          events({ x: 5, y: 2, state: 'active' }),
          node('v1', 'database', 'Balance view', 10, 2, { state: 'slow', badge: 'not yet updated' }),
          node('gdpr', 'note', 'Erase my data', 5, 7, { state: 'failed' }),
        ],
        [
          edge('c-e', 'client', 'events', { label: 'transfer', active: true }),
          edge('e-v1', 'events', 'v1', { style: 'async', active: true }),
          edge('c-v1', 'client', 'v1', { label: 'read balance', style: 'error', active: true }),
        ],
        [packet('c-e'), packet('e-v1', { style: 'async', delayMs: 900, durationMs: 2400 }), packet('c-v1', { style: 'error', delayMs: 1200 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'The log is the truth; state is a view of it',
      body: [
        'Overwriting state throws away history and makes bugs hard to repair. Event sourcing validates commands in FIFO order, appends immutable events, and derives state with a deterministic apply step.',
        'Replay rebuilds past state, checks new code against the same history and feeds new views. Snapshots, tied to a log position, speed up restarts. You pay with stale reads in asynchronous views, hard deletes and a new way of thinking.',
      ],
      facts: ['f3', 'f4', 'f7', 'f12', 'f13', 'f14', 'f16', 'f19', 'f20', 'f22', 'f24', 'f25', 'f27'],
      scene: scene(
        'The full event-sourced wallet: commands are validated one at a time, events are appended, and the apply step derives balances.',
        [client(), cmdq({ state: 'active' }), validator({ state: 'active' }), events({ state: 'active' }), applier({ state: 'active' }), state({ state: 'active' })],
        esEdges(),
        esPackets(),
        ['request', 'response', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Storing only the current state loses why it changed and what it was before.',
      'Rolling back buggy code does not repair data it already overwrote.',
      'An immutable, ordered event log lets you rebuild past state and check new code against recorded history.',
    ],
    when: [
      'Audited or financial domains: SDI2 says event sourcing is often chosen as the de facto solution for a wallet because of its audit capability.',
      'When several read views, or future ones, need the same history.',
      'When recovering from bad derivation logic by reprocessing matters.',
    ],
    whenNot: [
      'When users must always see their write in every view immediately and you cannot update those views synchronously.',
      'When data must be truly erased on request and you cannot design for it.',
      'Simple CRUD where, in our judgment, the team would only pay the extra complexity.',
    ],
    how: [
      'Put commands in a FIFO queue and validate them one at a time against the write-side state.',
      'Turn valid commands into immutable, past-tense events appended to the log; keep one action’s events together, or use one self-contained event.',
      'Apply events with a deterministic state machine to build state; build other views as separate consumers.',
      'Take periodic snapshots tied to a log position and keep raw events so the full log can be replayed.',
    ],
    tradeoffs: [
      'Full history and replay versus a log of deltas that cannot be compacted by key.',
      'A self-contained event is a single, easily atomic append, but views are usually asynchronous and eventually consistent.',
      'Auditability versus hard deletion and a steeper learning curve.',
    ],
    facts: ['f1', 'f2', 'f3', 'f7', 'f8', 'f12', 'f13', 'f14', 'f16', 'f18', 'f19', 'f20', 'f21', 'f22', 'f24', 'f25', 'f27', 'f28', 'f29'],
  },
  quiz: [
    {
      q: 'In this wallet, a transfer request fails validation because the balance is too low. What is it?',
      options: [
        'An event that consumers must reject',
        'A command that failed validation, so no completed-transfer event is written',
        'An event followed by a compensating event',
        'A snapshot',
      ],
      answer: 1,
      explain: 'Requests arrive as commands and this wallet validates them first; only an accepted command produces the transfer events. (Another design records a tentative event and validates it later, but consumers still cannot reject a recorded event.)',
      facts: ['f7', 'f8'],
    },
    {
      q: 'Starting from the same initial balances, why does replaying the event log reproduce the same balances?',
      options: [
        'Because the log is compacted by key',
        'Because the events are immutable, applied in the same order, and the apply step is deterministic',
        'Because snapshots are taken every night',
        'Because consumers can reject bad events',
      ],
      answer: 1,
      explain: 'Same starting state, same events, same order and the same deterministic apply logic give the same state every time.',
      facts: ['f12', 'f13'],
    },
    {
      q: 'A CDC update event carries the full new row. Why can’t this wallet’s event log be compacted by key the same way?',
      options: [
        'Events are too large',
        'Its events are deltas that do not replace earlier ones, so the full history is needed',
        'Kafka does not support compaction',
        'Events have no keys',
      ],
      answer: 1,
      explain: 'With full-row CDC updates only the latest per key matters. Wallet events like A:-$1 build on each other, so dropping earlier ones gives a wrong balance.',
      facts: ['f18'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A digital wallet provider may be audited, and the auditors can ask whether the balance is known at any given time, how historical and current balances are known to be correct, and how the logic is proven correct after a code change.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f2', claim: "When a wallet service saves only the updated account balance, it is hard to know why the balance changed, and historical balance information is lost during the update.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f3', claim: "If buggy code writes bad data to a database with read/write transactions, rolling back the code does nothing to fix the data already in the database.", cite: "DDIA p.423" },
    { id: 'f4', claim: "Event sourcing, a technique developed in the Domain-Driven Design community, stores all changes to application state as a log of change events; the event store is append-only, and updates or deletes are discouraged or prohibited.", cite: "DDIA p.464" },
    { id: 'f5', claim: "In event sourcing the events are designed to mirror things that happened at the application level, whereas change data capture extracts low-level changes from a mutable database without the application needing to know.", cite: "DDIA p.464" },
    { id: 'f6', claim: "Accountants have used immutability for centuries: they record each transaction in an append-only ledger and derive the accounts by adding the transactions up; a mistake is not erased but corrected with a compensating transaction, such as refunding an incorrect charge.", cite: "DDIA p.467" },
    { id: 'f7', claim: "A user request first arrives as a command, which may still fail validation; only when it is validated and accepted does it become an event, which is durable and immutable.", cite: "DDIA p.465" },
    { id: 'f8', claim: "A consumer of the event stream is not allowed to reject an event, because by then it is an immutable part of the log, so validation of a command must happen synchronously before it becomes an event; alternatively, a request can be split into a tentative event and a later confirmation event, which lets validation happen asynchronously.", cite: "DDIA p.466" },
    { id: 'f9', claim: "In SDI2's wallet, a command to transfer $1 from A to C is checked for sufficient balance and, if valid, generates two events, \"A:-$1\" and \"C:+$1\"; events are usually named in the past tense (\"transferred\").", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f10', claim: "In SDI2's wallet figures the starting balances are A:$5, B:$4, C:$3 and D:$2, and three commands each move $1 from A, to C, B and D in turn.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f11', claim: "Users expect to see the current state, such as the current contents of a shopping cart, so an event-sourced application transforms the event log into application state; the transformation should be deterministic so it can be run again to derive the same state.", cite: "DDIA pp.464–465" },
    { id: 'f12', claim: "Commands, and event generation, may involve randomness or external I/O, but events must be deterministic and the state machine that applies them must not read random values from outside or use random numbers, so applying an event to a state always gives the same result.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f13', claim: "Because the event list is immutable and the state machine is deterministic, replaying events from the very beginning always reproduces the same historical states, and replaying up to a point in time gives the balance at that time.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f14', claim: "To prove the logic is correct after a code change, you can run different versions of the code against the same events and check that their results are identical.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f15', claim: "Immutable events capture more than the current state: adding an item to a cart and then removing it cancels out for order fulfilment, but the history is useful for analytics and would be lost in a database that deletes the item.", cite: "DDIA p.468" },
    { id: 'f16', claim: "Several different read-oriented views can be derived from the same event log, just like having several consumers of one stream.", cite: "DDIA p.468" },
    { id: 'f17', claim: "Consuming a log-based broker is read-only and the offset is under the consumer's control, so you can start a copy of a consumer from yesterday's offsets, write to a different location, and re-process a day's messages as many times as you like.", cite: "DDIA p.458" },
    { id: 'f18', claim: "Event-sourced events typically express the intent of a user action and later events typically do not override earlier ones, so the full history is needed to rebuild state and log compaction is not possible in the same way; a CDC update event typically contains the entire new version of the record, so only the latest event per primary key matters and compaction can discard earlier ones.", cite: "DDIA p.465" },
    { id: 'f19', claim: "Event-sourced applications usually store snapshots of derived state so they need not reprocess the full log, but this is only a performance optimization; the intention is to keep all raw events forever and reprocess the full log whenever required.", cite: "DDIA p.465" },
    { id: 'f20', claim: "A snapshot is an immutable view of a historical state: the state machine can load it, verify where it left off, and resume processing from there, and a wallet's finance team often wants one taken at 00:00 to verify each day's transactions.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f21', claim: "An event can be designed as a self-contained description of a user action, so the action needs only a single write, appending the event to the log, which is easy to make atomic.", cite: "DDIA p.469" },
    { id: 'f22', claim: "The biggest downside of event sourcing and change data capture is that log consumers are usually asynchronous, so a user may write to the log and then read a log-derived view that does not yet show the write.", cite: "DDIA p.469" },
    { id: 'f23', claim: "In SDI2's CQRS design, event sourcing publishes all events rather than state; one state machine handles the write side while many read-only state machines build views, for example one serving balance queries and another building state for a time period to investigate possible double charges; the views lag behind somewhat but always catch up, so the design is eventually consistent.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f24', claim: "Privacy regulations or an accidental leak may require truly deleting data, which appending a \"deleted\" event does not do, and real deletion is surprisingly hard because copies live in storage engines, filesystems, SSDs and deliberately immutable backups.", cite: "DDIA pp.469–470" },
    { id: 'f25', claim: "Newman says event sourcing fits some situations really well but comes with a host of headaches, and both it and CQRS require quite a shift in thinking for developers.", cite: "BM p.539" },
    { id: 'f26', claim: "DDIA judges that storage is now cheap enough for keeping all events forever to be viable for all but the very largest systems, while noting that some circumstances, such as privacy regulations, still require data to be deleted.", cite: "DDIA pp.469–470" },
    { id: 'f27', claim: "In event sourcing order matters: commands are usually put into a FIFO queue (Kafka is a popular choice), and events are stored in a FIFO queue in the same order as the commands.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f28', claim: "SDI2's dynamic view of event sourcing shows the system receiving commands and processing them one by one: validate a command, generate its events, apply them to the state, then take the next command.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f29', claim: "Because of the audit capability, event sourcing is often chosen as the de facto solution for the wallet service.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
  ],
}

export default lesson
