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

// The shop, the 14:00 bad deploy, the backup times and the RPO/RTO targets are an illustrative scenario. The
// mechanisms come from SRE's data-integrity chapter (f9, f16, f22), Wikipedia (f31–f33) and the PostgreSQL docs (f36).
const app = (extra: Partial<DNode> = {}) => node('app', 'server', 'Shop app', 1, 4, extra)
const primary = (extra: Partial<DNode> = {}) => node('db', 'database', 'Orders DB', 5, 2, extra)
const replica = (extra: Partial<DNode> = {}) => node('rep', 'replica', 'Replica', 5, 6, extra)
const store = (extra: Partial<DNode> = {}) => node('store', 'storage', 'Backup storage', 10, 4, extra)
const aToDb = (extra: Partial<DEdge> = {}) => edge('a-db', 'app', 'db', { active: true, ...extra })
const dbToRep = (extra: Partial<DEdge> = {}) => edge('db-rep', 'db', 'rep', { style: 'replication', active: true, ...extra })
const dbToStore = (extra: Partial<DEdge> = {}) => edge('db-st', 'db', 'store', { style: 'async', active: true, ...extra })

const lesson: Lesson = {
  num: 81,
  slug: 'backups-disaster-recovery',
  title: 'Backups & disaster recovery: RPO/RTO, point-in-time restore',
  summary: 'Replicas copy your mistakes as faithfully as your data. Learn how backups, RPO and RTO targets, point-in-time restore and tested recovery get you back to the moment before things went wrong.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['leader-follower-replication', 'redundancy-failover', 'weak-isolation'],
  learn: [
    'Why a replica is not a backup',
    'RPO: how much data you can lose',
    'RTO: how long you can be down',
    'Point-in-time restore with base backup + WAL',
    'Tiers, retention and testing restores',
  ],
  steps: [
    step({
      id: 'bad-deploy',
      short: 'A bad deploy',
      kind: 'problem',
      title: 'A bug deletes orders',
      body: [
        'An online shop keeps its orders in one database with a replica. At 14:00, a new release ships with a bug in a cleanup job. It starts deleting orders it should keep.',
        'This kind of loss is common. In a study of 19 recovery efforts at Google, the most common user-visible data loss came from software bugs that deleted data or broke references.',
      ],
      metrics: [metric('when', 'Bad deploy at', '14:00')],
      facts: ['f13', 'f14'],
      scene: scene(
        'Illustrative: the shop app, running buggy code since 14:00, sends delete statements to the orders database.',
        [app({ state: 'slow', badge: 'buggy release 14:00' }), primary({ state: 'active' }), replica()],
        [aToDb({ style: 'error', label: 'DELETE orders…' }), dbToRep()],
        [packet('a-db', { style: 'error', count: 3 }), packet('db-rep', { style: 'replication', delayMs: 900 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'we-have-replicas',
      short: '“We have a replica”',
      kind: 'naive',
      title: 'First thought: the replica has a copy',
      body: [
        'The beginner’s answer to “do you have a backup?” is “something better: replication!” Replicas really are useful. They can keep the service up when a machine fails. Placed in another site, with failover, they can also help it survive losing one site.',
        'So the plan is: if data goes missing, read it back from the replica.',
      ],
      whatChanged: ['Recovery plan: “use the replica”'],
      facts: ['f9', 'f38', 'f39'],
      scene: scene(
        'The plan is to recover lost orders by reading them back from the replica.',
        [app(), primary({ state: 'active' }), replica({ state: 'active', tag: 'our “backup”' })],
        [aToDb({ active: false }), dbToRep(), edge('rep-a', 'rep', 'app', { style: 'response', label: 'restore from here?', active: true })],
        [packet('db-rep', { style: 'replication' }), packet('rep-a', { style: 'response', delayMs: 900 })],
        ['replication', 'response'],
      ),
    }),
    step({
      id: 'replica-deletes-too',
      short: 'Replica deletes too',
      kind: 'break',
      title: 'Replication copies the mistake',
      body: [
        'The replica applied every delete, just as it was built to. A store that keeps replicas in sync pushes a bad delete or a corrupt row to every copy, likely before you can stop it.',
        'Replication helps against losing a *machine*. It does not protect against a bad *write*, such as a user error or an application bug. For that, you need a copy from before the mistake.',
      ],
      callouts: [
        callout('warning', 'Copies can rot together', 'A different problem: data can be silently corrupted on disk. If that goes unnoticed for a while, replicas and recent backups may be corrupted too. Then you may need an older, clean backup.', ['f2']),
      ],
      facts: ['f2', 'f3', 'f9', 'f39'],
      scene: scene(
        'The deletes replicate, so the orders vanish from both the primary and the replica.',
        [app({ state: 'slow' }), primary({ state: 'failed', badge: 'orders deleted' }), replica({ state: 'failed', badge: 'deleted too' })],
        [aToDb({ style: 'error' }), dbToRep({ style: 'error' })],
        [packet('a-db', { style: 'error', count: 2 }), packet('db-rep', { style: 'error', delayMs: 900, count: 2 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'nightly-backup',
      short: 'A nightly backup',
      kind: 'technique',
      title: 'Keep a separate copy from the past: a backup',
      body: [
        'A **backup** is a copy you can load back into the application. A full backup copies the entire database. On a large database that can take hours, and writes keep arriving meanwhile. Without care, part of the copy shows old data and part shows new. Restore it, and that inconsistency becomes permanent.',
        'The fix is a **consistent snapshot**: the database as of one moment. Most databases can take one, often without locking everything, because backups need it. Snapshot isolation lets a long backup read a frozen view while writes carry on.',
      ],
      callouts: [
        callout('key-idea', 'Restores, not backups', 'In SRE’s words, nobody really wants backups. What people want are restores.', ['f10']),
      ],
      whatChanged: ['+ Nightly snapshot at 02:00 (illustrative)', '+ Backup storage'],
      facts: ['f5', 'f6', 'f7', 'f10'],
      scene: scene(
        'Illustrative: every night at 02:00 a consistent snapshot of the database is copied to backup storage.',
        [app(), primary({ state: 'active' }), replica({ state: 'active' }), store({ state: 'new', badge: 'snapshot 02:00' })],
        [aToDb(), dbToRep(), dbToStore({ label: 'consistent snapshot' })],
        [packet('a-db'), packet('db-st', { style: 'async', delayMs: 600, durationMs: 1600 })],
        ['request', 'replication', 'async'],
      ),
    }),
    step({
      id: 'rpo-rto',
      short: 'RPO and RTO',
      kind: 'technique',
      title: 'Two questions: how much can you lose, how long can you wait?',
      body: [
        '**RPO** (Recovery Point Objective) is a target: the most data you can afford to lose, measured in time. If the plan is to restore to the last backup, the RPO the plan can meet is the gap between backups. With daily snapshots, that is up to about a day in the worst case.',
        'In our shop, the last snapshot is from 02:00 and the bug hits at 14:00, so 12 hours of orders are at risk. If writes kept coming and you roll the whole database back to 02:00 at 15:00, you throw away 13 hours of changes.',
        '**RTO** (Recovery Time Objective) is also a target: how fast the service must be back after a disruption. The *actual* recovery time runs from the disruption until service is back, and it can miss the target. Loading a restore may take about as long as the backup did, so a backup that took hours can mean hours just to load the data.',
      ],
      callouts: [
        callout('good-to-know', 'Set targets from the business', 'Choose RPO from the business impact, not from whatever backups you already have. If your RPO is minutes, a daily off-site backup will not be enough.', ['f32', 'f33']),
      ],
      metrics: [
        metric('risk', 'Data at risk (02:00 → 14:00)', '12 h', [], true),
        metric('rollback', 'Discarded by full rollback at 15:00', '13 h'),
        metric('rpo', 'Worst case, daily snapshots', 'up to ~24 h'),
      ],
      facts: ['f11', 'f16', 'f31', 'f32', 'f33', 'f40'],
      scene: scene(
        'Illustrative timeline: the last snapshot is from 02:00, so 12 hours of orders are at risk when the bug hits at 14:00. Actual recovery time runs from the disruption until the shop is back.',
        [
          node('t0', 'note', '02:00 snapshot', 1, 4, { state: 'active', tag: 'last backup' }),
          node('t1', 'note', '14:00 bug', 5, 4, { state: 'failed' }),
          node('t2', 'note', '15:00 detected', 8, 4, { state: 'slow' }),
          node('t3', 'note', 'Back online', 11, 4, { state: 'new', tag: 'target: within RTO' }),
        ],
        [
          edge('t0-t1', 't0', 't1', { style: 'error', label: '12 h at risk', active: true }),
          edge('t1-t2', 't1', 't2', { style: 'error', label: 'detect', active: true }),
          edge('t2-t3', 't2', 't3', { style: 'async', label: 'restore', active: true }),
        ],
        [packet('t0-t1', { style: 'error' }), packet('t2-t3', { style: 'async', delayMs: 900, durationMs: 1800 })],
        ['error', 'async'],
      ),
    }),
    step({
      id: 'pitr',
      short: 'Restore to 13:59',
      kind: 'technique',
      title: 'Point-in-time restore: base backup + the log',
      body: [
        'Many databases write each change to a **write-ahead log (WAL)** before applying it, so they can recover after a crash. PostgreSQL lets you archive those log files continuously, next to a periodic **base backup**: a physical, file-level copy, not a logical dump.',
        'To recover, restore the base backup and **replay** the log, then stop the replay early. You get the database as it was at that moment. This needs a completed base backup and an unbroken WAL archive from its start through the target. With both, you can restore to 13:59, one minute before the bad deploy. This is **point-in-time recovery**.',
        'It is still a rollback. Good orders written after 13:59 are not in the restored copy, so you must save or merge them separately.',
      ],
      callouts: [
        callout('good-to-know', 'A different idea: incremental backups', 'Incremental backups are not log replay. Each stores only what changed since a reference point. A restore loads the last full backup, then applies the incrementals.', ['f35']),
      ],
      whatChanged: ['+ Continuous WAL archive', 'Restore target: 13:59 (illustrative)'],
      metrics: [metric('target', 'Restored to', '13:59', [], true)],
      facts: ['f8', 'f15', 'f35', 'f36', 'f37', 'f41'],
      scene: scene(
        'The database ships its write-ahead log to backup storage. A restore loads the 02:00 base backup and replays the unbroken log up to 13:59.',
        [
          app(), primary({ state: 'active', sub: 'writes WAL' }), replica({ state: 'active' }),
          store({ state: 'active', badge: 'base 02:00 + WAL', sub: 'archive' }),
          node('restored', 'database', 'Restored DB', 10, 7, { state: 'new', badge: 'as of 13:59' }),
        ],
        [aToDb(), dbToRep(), dbToStore({ label: 'WAL, continuously' }), edge('st-r', 'store', 'restored', { style: 'response', label: 'replay to 13:59', active: true })],
        [packet('db-st', { style: 'async', count: 3 }), packet('st-r', { style: 'response', delayMs: 1200, durationMs: 1400 })],
        ['request', 'replication', 'async', 'response'],
      ),
    }),
    step({
      id: 'tiers-offsite',
      short: 'Tiers and distance',
      kind: 'technique',
      title: 'Keep copies at several distances',
      body: [
        'Backups that sit on the same storage as the database can be lost to the same bug or the same disaster. Protecting against a failure at one layer means keeping copies on *different* components at that layer.',
        'SRE describes example tiers. Frequent backups close to the data are kept for hours or a few days and may take minutes to restore. Fewer backups on local distributed storage are kept for days to a few weeks and may take hours. Tape or offsite copies protect against losing a whole site.',
      ],
      callouts: [
        callout('good-to-know', 'Recovery sites', 'For whole-site disasters, a standby site can be hot (already running), warm (ready to start) or cold (needs a lot of work first).', ['f34']),
      ],
      whatChanged: ['+ Local snapshots', '+ Offsite copy (other region)'],
      facts: ['f17', 'f21', 'f22', 'f34'],
      scene: scene(
        'Backups flow outward: quick local snapshots, a site-level archive, and an offsite copy in another region.',
        [
          app(), primary({ state: 'active' }),
          node('snap', 'storage', 'Local snapshots', 5, 6, { sub: 'restore may take minutes' }),
          store({ label: 'Site archive', sub: 'restore may take hours' }),
          node('off', 'region', 'Other region', 10, 7.5, { sub: 'offsite copy' }),
          node('offst', 'storage', 'Offsite copy', 10, 7.5, { parent: 'off', state: 'new' }),
        ],
        [aToDb(), edge('db-snap', 'db', 'snap', { style: 'async', active: true }), dbToStore(), edge('st-off', 'store', 'offst', { style: 'async', active: true })],
        [packet('db-snap', { style: 'async' }), packet('db-st', { style: 'async', delayMs: 600 }), packet('st-off', { style: 'async', delayMs: 1500, durationMs: 1400 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'untested-restore',
      short: 'The restore fails',
      kind: 'break',
      title: 'The backup you never restored',
      body: [
        'Disaster day arrives and the restore job fails. The backup is empty, or there are not enough machines to restore it, or it takes far longer than your RTO, or it depends on an offsite vault you cannot reach. You find out only when you need it most.',
        'Recovery tools can sit broken without anyone noticing. SRE’s rule: you only know you can recover if you actually do it.',
      ],
      callouts: [
        callout('anti-pattern', 'Write-only backups', 'A backup job that reports “success” does not prove the backup is valid or that it can be restored.', ['f25', 'f26']),
      ],
      facts: ['f12', 'f25', 'f26'],
      scene: scene(
        'Illustrative: a restore is started for the first time during an outage and fails, so the shop stays down.',
        [app({ state: 'failed', badge: 'still down' }), primary({ state: 'failed' }), store({ state: 'slow', badge: 'never tested' }), node('restored', 'database', 'Restored DB', 10, 7, { state: 'failed', badge: 'restore failed' })],
        [aToDb({ style: 'error', broken: true }), edge('st-r', 'store', 'restored', { style: 'error', active: true })],
        [packet('st-r', { style: 'error', count: 2, dropAt: 0.7 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'test-restores',
      short: 'Test restores',
      kind: 'technique',
      title: 'Restore continuously, and alert when it fails',
      body: [
        'Make restores routine. Automate an end-to-end restore test, run it often, and alert when it does not report success. Check that backups are complete, that you have the machines to restore, and that it does not depend on anything outside your control. Time the whole recovery, from start to service restored, against your RTO, not just the data load.',
        'Protect the backups as carefully as the live data. Someone who can quietly alter backups can then force a restore from a corrupted one.',
      ],
      callouts: [
        callout('good-to-know', 'Drills', 'BSRS recommends periodic restore drills. If you back up to tape or other media, keep an identical spare set of the hardware and software that made them, in case the main backup system is down.', ['f28']),
      ],
      whatChanged: ['+ Automated restore test', '+ Alert on failure'],
      facts: ['f25', 'f26', 'f27', 'f28'],
      scene: scene(
        'A test job restores the latest backup into a scratch database on a schedule and raises an alert if it fails. The data load is only one part of the full recovery time.',
        [
          app(), primary({ state: 'active' }), store({ state: 'active' }),
          node('test', 'worker', 'Restore test', 10, 1, { state: 'new', sub: 'runs automatically' }),
          node('scratch', 'database', 'Scratch DB', 10, 7, { state: 'active', badge: 'restore OK' }),
        ],
        [aToDb(), dbToStore(), edge('t-st', 'test', 'store', { active: true, label: 'restore latest' }), edge('st-sc', 'store', 'scratch', { style: 'response', active: true })],
        [packet('t-st'), packet('st-sc', { style: 'response', delayMs: 900 })],
        ['request', 'async', 'response'],
      ),
    }),
    step({
      id: 'costs',
      short: 'What it costs',
      kind: 'tradeoff',
      title: 'Freshness, speed and history all cost something',
      body: [
        'A lower RPO means more frequent or continuous backups, and full backups load the live database. A common pattern is full backups off-peak with incrementals in between. Continuous WAL archiving needs a lot of storage, and one missing log file breaks the chain.',
        'Long chains are fragile too: one full backup plus three years of daily incrementals is over 1,000 dependent pieces. And retention is a guess. Slow corruption can go unnoticed for weeks or months, so you want copies from far back. That costs more, and after code and schema changes old backups can be hard or impossible to use. In the SRE book, Google chose to keep between 30 and 90 days of backups for many services.',
      ],
      callouts: [
        callout('good-to-know', 'A layer before backups', 'SRE puts soft deletion first: deleted data is only marked as deleted and destroyed after a delay, often 15 to 60 days. A delete that went through this mechanism can be undone without a restore, as long as it is still inside that window.', ['f19']),
      ],
      metrics: [
        metric('chain', 'Backups in a 3-year daily chain', '> 1,000', ['f24']),
        metric('keep', 'Google’s chosen retention, many services', '30–90 days', ['f23']),
      ],
      facts: ['f14', 'f18', 'f19', 'f21', 'f23', 'f24', 'f37', 'f42'],
      scene: scene(
        'A long chain of incremental backups hangs off one old full backup. Every link must restore for the chain to work.',
        [
          node('full', 'storage', 'Full backup', 1, 4, { state: 'active', sub: '3 years old' }),
          node('i1', 'note', 'Incr. 1', 4, 4),
          node('i2', 'note', 'Incr. 2', 7, 4, { state: 'failed', badge: 'corrupt?' }),
          node('in', 'note', 'Incr. 1,000+', 10, 4, { state: 'dimmed' }),
        ],
        [edge('f-1', 'full', 'i1', { style: 'async', active: true }), edge('1-2', 'i1', 'i2', { style: 'async', active: true }), edge('2-n', 'i2', 'in', { style: 'error', broken: true })],
        [packet('f-1', { style: 'async' }), packet('1-2', { style: 'async', delayMs: 900 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Plan the restore, then prove it works',
      body: [
        'Replicas can keep you running when a machine fails. Backups bring back data that a bug, a person or a disaster destroyed. You need both, and neither is a perfect guarantee.',
        'Set RPO (how much data you can lose) and RTO (how long you can be down) from the business. Take consistent snapshots, archive the log with a base backup for point-in-time restore, keep copies at several distances and for long enough, and test restores continuously.',
      ],
      facts: ['f1', 'f4', 'f9', 'f20', 'f25', 'f29', 'f30', 'f31', 'f32', 'f36', 'f38'],
      scene: scene(
        'The full setup: the database replicates for availability, archives base backups and WAL for restores, copies them offsite, and a test job restores them regularly.',
        [
          app(), primary({ state: 'active' }), replica({ state: 'active', tag: 'availability' }),
          store({ state: 'active', badge: 'base + WAL', tag: 'restores' }),
          node('test', 'worker', 'Restore test', 10, 1, { state: 'active' }),
          node('offst', 'storage', 'Offsite copy', 10, 7, { state: 'active' }),
        ],
        [aToDb(), dbToRep(), dbToStore(), edge('t-st', 'test', 'store', { active: true }), edge('st-off', 'store', 'offst', { style: 'async', active: true })],
        [packet('a-db'), packet('db-rep', { style: 'replication', delayMs: 600 }), packet('db-st', { style: 'async', delayMs: 900 }), packet('st-off', { style: 'async', delayMs: 1800 })],
        ['request', 'replication', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Replication helps availability, but it pushes bad writes and deletes to every copy, so it cannot undo a bug or an operator mistake. Slow corruption can also reach replicas and recent backups.',
      'Software bugs that delete or corrupt data are a common cause of user-visible data loss, and some are noticed only weeks later.',
      'Data that exists but cannot be reached for too long is, to users, the same as data that is gone.',
    ],
    when: [
      'For any data you cannot rebuild from somewhere else.',
      'Use point-in-time recovery when you need to rewind to just before a bad deploy or a bad delete.',
      'Use offsite or other-region copies when you must survive losing an entire site.',
    ],
    whenNot: [
      'Do not treat a replica, or a backup on the same storage as the database, as your disaster recovery.',
      'Do not let your existing backup schedule set the RPO; the business impact should set it.',
    ],
    how: [
      'Set an RPO and RTO for each service.',
      'Take consistent snapshots. For point-in-time restore, take physical base backups and archive the write-ahead log without gaps, so you can replay to a moment after the base backup ended.',
      'Keep tiers of backups at different distances: quick local snapshots, site archives and offsite copies.',
      'Automate end-to-end restore tests, alert when they fail, and protect backups as strictly as live data.',
    ],
    tradeoffs: [
      'A lower RPO needs more frequent or continuous backups, which costs storage and puts load on the live database.',
      'Keeping backups closer to the data can help meet a shorter RTO, but close copies do not survive a site loss, so you still need distant tiers. Practised restores cost time too.',
      'Longer retention covers slow corruption but costs more, and code or schema changes can make older backups hard to use.',
      'Long incremental chains save backup time but every link adds restore risk.',
    ],
    facts: ['f2', 'f9', 'f11', 'f12', 'f14', 'f16', 'f17', 'f20', 'f21', 'f22', 'f24', 'f25', 'f27', 'f31', 'f32', 'f33', 'f36', 'f37', 'f38', 'f41', 'f42'],
  },
  quiz: [
    {
      q: 'A bug deletes rows from the primary database. Why can’t you just recover them from the replica?',
      options: [
        'Replicas only store indexes',
        'Replication copies the deletes to the replica too',
        'Replicas are always hours behind',
        'Replicas cannot be read',
      ],
      answer: 1,
      explain: 'A store that keeps replicas in sync pushes the bad delete to every copy, usually before you can stop it. You need a backup from before the mistake.',
      facts: ['f9'],
    },
    {
      q: 'Your plan is to restore from the last daily backup. What data-loss window can this strategy promise, in the worst case?',
      options: ['Zero', 'The time a restore takes', 'The interval between backups, about a day', 'One week'],
      answer: 2,
      explain: 'RPO is a target for the most data you can lose, measured in time. If the plan is to restore to the last available backup, the worst case is the interval between backups. The actual loss in an incident depends on when it happens.',
      facts: ['f32', 'f33'],
    },
    {
      q: 'How does point-in-time recovery let you restore the database to 13:59?',
      options: [
        'Restore the base backup, then replay archived WAL and stop at 13:59',
        'Copy the replica’s data files at 13:59',
        'Take a full backup every minute',
        'Ask the application to resend its writes',
      ],
      answer: 0,
      explain: 'Restore a completed physical base backup, then replay the archived WAL and stop early to get the database as it was at that moment. The target must be after the base backup ended, and the WAL archive must be unbroken up to it.',
      facts: ['f36', 'f37', 'f41'],
    },
  ],
  sources: [
    { id: 'f1', claim: "No single technique gives absolute guarantees against data loss; writing to disk, replicating to remote machines and keeping backups are risk-reduction techniques that can and should be used together.", cite: "DDIA p.241" },
    { id: 'f2', claim: "Data on disk can become gradually corrupted without being detected; if it has been corrupted for some time, replicas and recent backups may also be corrupted, and you would need to restore from a historical backup.", cite: "DDIA p.241" },
    { id: 'f3', claim: "A correlated fault, such as a power outage or a bug that crashes every node on a particular input, can knock out all replicas at once.", cite: "DDIA p.241" },
    { id: 'f4', claim: "Perfect durability does not exist: if all your hard disks and all your backups are destroyed at the same time, nothing your database can do will save you.", cite: "DDIA p.240" },
    { id: 'f5', claim: "A backup copies the entire database, which may take hours on a large database while writes continue; without care, parts of the backup can hold an older version of the data and other parts a newer one, and restoring such a backup makes the inconsistency permanent.", cite: "DDIA p.251" },
    { id: 'f6', claim: "Snapshot isolation lets each transaction read from a consistent snapshot of the database as of one point in time, which is a boon for long-running read-only queries such as backups, and readers do not block writers.", cite: "DDIA p.252" },
    { id: 'f7', claim: "Most databases can take a consistent snapshot of the database at a point in time, ideally without locking the whole database, because the same feature is required for backups.", cite: "DDIA p.171" },
    { id: 'f8', claim: "B-tree implementations normally include a write-ahead log (WAL), an append-only file to which every B-tree modification must be written before it is applied to the tree's pages; after a crash, the log is used to restore the B-tree to a consistent state.", cite: "DDIA p.102" },
    { id: 'f9', claim: "Replication is not a backup: datastores that automatically sync multiple replicas push a corrupt row or an errant delete to all copies, likely before you can isolate the problem.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Challenges of Maintaining Data Integrity Deep and Wide" },
    { id: 'f10', claim: "SRE says no one really wants to make backups; what people really want are restores, and a backup differs from an archive because a backup can be loaded back into the application.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Backups Versus Archives" },
    { id: 'f11', claim: "Because the most recent data is at risk until it is backed up, real backups may be scheduled daily, hourly or more often, using full and incremental or continuous (streaming) approaches; a backup strategy should consider how quickly you need to recover and how much recent data you can afford to lose.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Backups Versus Archives" },
    { id: 'f12', claim: "From the user's point of view, data that is preserved but not accessible for too long is effectively the same as having no data at all; SRE describes an email provider whose users abandoned it after a long outage even though the data was later found.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Data Integrity Is the Means; Data Availability Is the Goal" },
    { id: 'f13', claim: "Data loss can come from user action, operator error, application bugs, infrastructure defects, faulty hardware or site catastrophes; it can be widespread or narrow, and a big-bang event or a creeping one.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Types of Failures That Lead to Data Loss" },
    { id: 'f14', claim: "In a study of 19 data recovery efforts at Google, the most common user-visible data loss involved deletion or loss of referential integrity caused by software bugs, and the hardest cases were low-grade corruption or deletion discovered weeks to months after the bug was released.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Types of Failures That Lead to Data Loss" },
    { id: 'f15', claim: "Restoring an affected artifact to a particular moment in time is called point-in-time recovery outside Google (\"time-travel\" inside it); many projects instead compromise with a tiered backup strategy, and SRE advises using both where possible, but at least one.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Types of Failures That Lead to Data Loss" },
    { id: 'f16', claim: "In SRE's example, replicating a transaction at the database level may take seconds, exporting a database snapshot to the filesystem may take 40 minutes, and a full filesystem backup may take hours, so restoring the latest snapshot may lose up to 40 minutes of data, and restoring probably takes about as long as backing up.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Scaling issues: Fulls, incrementals, and the competing forces of backups and restores" },
    { id: 'f17', claim: "Diversity is key: protecting against a failure at one layer of the stack requires storing copies on different components at that layer; for example, exports written to the same filesystem as the database are vulnerable to the same low-level bug.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Scaling issues: Fulls, incrementals, and the competing forces of backups and restores" },
    { id: 'f18', claim: "A gradual loss may take days to notice, so restoring it needs snapshots taken further back in time, and merging restored data with the current state complicates the restore.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Retention" },
    { id: 'f19', claim: "Soft deletion, where deleted data is marked as such and destroyed only after a delay, is SRE's first layer of defense, with backups as the second; common soft-deletion delays are 15 to 60 days.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § First Layer: Soft Deletion" },
    { id: 'f20', claim: "SRE says that in the backup layer what matters is recovery, not backups: the scenarios you need to recover from should decide the methods, how often you take full or incremental backups, where you store them and how long you keep them.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Second Layer: Backups and Their Related Recovery Methods" },
    { id: 'f21', claim: "The less recent data you can afford to lose, the more serious you should be about incremental backups; frequent full backups put load on live datastores, so full backups can run off-peak with incrementals in between, and the faster you need to recover, the more local your backups should be.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Second Layer: Backups and Their Related Recovery Methods" },
    { id: 'f22', claim: "SRE describes a tiered strategy: frequent, quickly restored backups close to the live data (kept hours to single-digit days, which may take minutes to restore); fewer backups on site-local distributed filesystems (kept for single-digit or low double-digit days, which may take hours to restore); and nearline or offsite tiers such as tape that protect against site-level problems.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Second Layer: Backups and Their Related Recovery Methods" },
    { id: 'f23', claim: "Google chose to keep between 30 and 90 days of backups for many services, depending on each service's tolerance for data loss and its investment in early detection.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Second Layer: Backups and Their Related Recovery Methods" },
    { id: 'f24', claim: "A restore from one full backup followed by daily incrementals over three years would have to process a chain of over 1,000 interdependent backups, and each one adds risk of failure.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § 1T Versus 1E: Not \"Just\" a Bigger Backup" },
    { id: 'f25', claim: "Recovery dependencies can sit in a broken state you do not notice until you try to recover, so SRE says to test recovery continuously, with automated end-to-end tests, and alert when a recovery process fails to report success; you only know you can recover if you actually do so.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Knowing That Data Recovery Will Work" },
    { id: 'f26', claim: "SRE lists checks for a recovery plan: are backups valid and complete or empty, are there enough machine resources, does recovery finish in reasonable time, can you monitor it, and is it free of dependencies outside your control such as an offsite vault that is not available 24/7.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Knowing That Data Recovery Will Work" },
    { id: 'f27', claim: "BSRS repeats the advice that no one cares about backups, only restores, and says backups need the same integrity protection as primary storage, because a malicious insider could alter backups and then force a restore from them.", cite: "BSRS ch9 Design for Recovery § Persistent data" },
    { id: 'f28', claim: "BSRS recommends periodic restore drills to check that backup equipment, software and procedures work, and, if backups go to tape or other media, retaining an identical set of the hardware and software used to create them so the backups can be restored in a timely fashion if the primary backup system is unavailable.", cite: "BSRS ch16 Disaster Planning § Configuring Systems" },
    { id: 'f29', claim: "FoSA lists continuity (disaster recovery capability) and recoverability (for example, how quickly the system must be online again after a disaster) as operational architecture characteristics, and notes that recoverability affects the backup strategy and the need for duplicated hardware.", cite: "FoSA p.49" },
    { id: 'f30', claim: "IT disaster recovery is the process of maintaining or re-establishing vital IT infrastructure and systems after a natural or human-induced disaster.", cite: "Wikipedia: IT disaster recovery (lead)" },
    { id: 'f31', claim: "The Recovery Time Objective (RTO) is the targeted duration of time and service level within which a business process must be restored after a disruption to avoid a break in business continuity.", cite: "Wikipedia: IT disaster recovery § Recovery Time Objective" },
    { id: 'f32', claim: "The Recovery Point Objective (RPO) is the maximum acceptable interval during which transactional data is lost from an IT service; for example, if RPO is measured in minutes, a daily off-site backup will not suffice.", cite: "Wikipedia: IT disaster recovery § Recovery Point Objective" },
    { id: 'f33', claim: "RPO measures the maximum time in which recent data might be permanently lost; if the plan is to restore up to the last available backup, the RPO is the interval between backups, and RPO should be set by business impact analysis, not by the existing backup regime.", cite: "Wikipedia: IT disaster recovery § Relationship to RTO" },
    { id: 'f34', claim: "Backup sites can be hot (already operating before a disaster), warm (ready to begin operating) or cold (needing substantial work to begin operating).", cite: "Wikipedia: IT disaster recovery § Principles of backup sites" },
    { id: 'f35', claim: "An incremental backup stores only data changed since a reference point; typically a full backup is made infrequently, and a restore begins with the last full backup and then applies the incrementals.", cite: "Wikipedia: Backup § Incremental" },
    { id: 'f36', claim: "PostgreSQL's WAL records every change made to the data files; combining a file-system-level base backup with archived WAL files lets you restore the base backup and replay the log, and stopping the replay before the end gives a consistent snapshot of the database as it was at that time, which is what makes point-in-time recovery possible.", cite: "Docs: PostgreSQL § 25.3 Continuous Archiving and Point-in-Time Recovery (PITR)" },
    { id: 'f37', claim: "PostgreSQL notes that continuous archiving needs a lot of archival storage, because the base backup is bulky and a busy system generates many megabytes of WAL to archive, and that recovery needs an unbroken sequence of archived WAL files back to the start of the base backup.", cite: "Docs: PostgreSQL § 25.3 Continuous Archiving and Point-in-Time Recovery (PITR)" },
    { id: 'f38', claim: "One reason to replicate data is to let the system keep working even if some parts of it have failed, which increases availability.", cite: "DDIA p.167" },
    { id: 'f39', claim: "Replication provides benefits such as locality of data and protection from a site-specific disaster, but it cannot protect you from many sources of data loss, such as user errors and application-layer bugs.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Challenges of Maintaining Data Integrity Deep and Wide" },
    { id: 'f40', claim: "RTO and RPO are objectives; actual recovery times can be longer and miss them, and Recovery Time Actual (RTA) is determined and refined through timed rehearsals.", cite: "Wikipedia: IT disaster recovery § Recovery Time Actual" },
    { id: 'f41', claim: "In PostgreSQL, the recovery stop point must be after the ending time of the base backup; logical dumps made with pg_dump are not file-system-level backups and cannot be used for WAL replay in continuous archiving.", cite: "Docs: PostgreSQL § 25.3 Continuous Archiving and Point-in-Time Recovery (PITR)" },
    { id: 'f42', claim: "A backup strategy becomes more costly the further back it reaches, and in a high-velocity environment changes to code and schema may render older backups expensive or impossible to use.", cite: "SRE ch \"Data Integrity: What You Read Is What You Wrote\" § Second Layer: Backups and Their Related Recovery Methods" },
  ],
}

export default lesson
