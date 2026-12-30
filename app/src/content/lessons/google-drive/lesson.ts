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

// Layout follows SDI1 Figure 15-10.
const laptop = (extra: Partial<DNode> = {}) => node('laptop', 'client', 'Laptop', 0, 2, { sub: 'client 1', state: 'active', ...extra })
const phone = (extra: Partial<DNode> = {}) => node('phone', 'mobile', 'Phone', 0, 7, { sub: 'client 2', ...extra })
const block = (extra: Partial<DNode> = {}) => node('block', 'server', 'Block servers', 4, 0, { sub: 'split, compress, encrypt', ...extra })
const cloud = (extra: Partial<DNode> = {}) => node('cloud', 'storage', 'Cloud storage', 8, 0, { sub: 'blocks, 2 regions', ...extra })
const cold = (extra: Partial<DNode> = {}) => node('cold', 'storage', 'Cold storage', 12, 0, { sub: 'inactive data', ...extra })
const api = (extra: Partial<DNode> = {}) => node('api', 'server', 'API servers', 4, 4, { sub: 'auth, metadata', ...extra })
const meta = (extra: Partial<DNode> = {}) => node('meta', 'database', 'Metadata DB + cache', 8, 4, { sub: 'relational, ACID', ...extra })
const notify = (extra: Partial<DNode> = {}) => node('notify', 'service', 'Notification service', 4, 8, { sub: 'long polling', ...extra })
const offline = (extra: Partial<DNode> = {}) => node('offq', 'queue', 'Offline backup queue', 8, 8, { ...extra })

const lesson: Lesson = {
  num: 105,
  slug: 'google-drive',
  title: 'Cloud file storage and sync',
  summary: 'Design a cloud file storage and sync service: split files into blocks, have block servers send only the changed blocks to storage, keep metadata strongly consistent, and tell other devices to pull changes.',
  level: 'Advanced',
  minutes: 15,
  prereqs: ['blob-object-storage', 'replication-lag', 'real-time-updates'],
  learn: [
    'Grow a single-server file store into separate storage and metadata tiers',
    'Split files into blocks and send only the changed ones from block servers to storage',
    'Keep metadata strongly consistent across cache and database',
    'Tell other devices to pull changes with long polling',
    'Resolve sync conflicts and save storage space',
  ],
  steps: [
    step({
      id: 'files-everywhere',
      short: 'Files on every device',
      kind: 'problem',
      title: 'Store files once, see them everywhere',
      body: [
        'Users add files of any type, up to 10 GB, and expect them on every device. In the book’s scope, the service also keeps revisions, supports sharing, and sends a notification when a file is edited or deleted, or shared with the recipient. Files must be encrypted in storage.',
        'Reliability is extremely important, and losing data is unacceptable. Sync should be fast and waste no bandwidth, especially on mobile data.',
        'The estimate assumes 50 million sign-ups, 10 million daily users, 10 GB of free space each, and 2 uploads a day averaging 500 KB. That is 500 PB allocated and about 240 uploads per second, roughly 480 at peak.',
      ],
      metrics: [
        metric('space', 'Space allocated (estimate)', '500 PB', ['f5'], true),
        metric('qps', 'Upload QPS (estimate)', '~240', ['f5']),
        metric('peak', 'Peak upload QPS', '~480', ['f5']),
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f5'],
      scene: scene(
        'A file saved on a laptop should appear on the phone. The numbers are the book’s estimates.',
        [laptop(), phone({ state: 'active' }), node('svc', 'server', 'Storage service', 6, 4, { sub: '?' })],
        [edge('l-s', 'laptop', 'svc', { label: 'upload', active: true }), edge('s-p', 'svc', 'phone', { label: 'sync', style: 'response', active: true })],
        [packet('l-s'), packet('s-p', { style: 'response', delayMs: 900 })],
      ),
    }),
    step({
      id: 'single-server',
      short: 'One box, one disk',
      kind: 'naive',
      title: 'First try: one server, one database, one disk',
      body: [
        'The book starts deliberately small: one web server for upload and download, one MySQL database for metadata, and a `drive/` directory with 1 TB of storage. Each user’s files live in a folder called a **namespace**.',
        'Small files use a simple upload. Large ones use a resumable upload: get a resumable URL, upload while tracking progress, and resume if the connection drops. Every API requires authentication and HTTPS.',
      ],
      whatChanged: ['+ Web server', '+ MySQL for metadata', '+ drive/ directory (1 TB)'],
      facts: ['f6', 'f7', 'f8'],
      scene: scene(
        'One server holds the web app, the metadata database and the file directory.',
        [laptop(), node('srv', 'server', 'Single server', 6, 4, { sub: 'web + MySQL + drive/', state: 'active', badge: '1 TB' })],
        [edge('l-s', 'laptop', 'srv', { label: 'upload / download', active: true, bidirectional: true })],
        [packet('l-s'), packet('l-s', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'disk-full',
      short: 'Disk full, one copy',
      kind: 'break',
      title: 'The disk fills up, and there is only one copy',
      body: [
        'Uploads pile up until only 10 MB is left, and users can no longer upload. The quick fix is to shard files across several storage servers by `user_id`.',
        'That restores uploads, but each file still lives on just one machine. If a storage server goes down, its files may be lost, and reliability is the one requirement you can’t miss.',
      ],
      callouts: [
        callout('anti-pattern', 'Sharding is not durability', 'On its own, splitting data across servers adds capacity, not copies. A storage server outage can still mean data loss.', ['f9']),
      ],
      metrics: [metric('left', 'Space left', '10 MB', ['f9'], true)],
      facts: ['f3', 'f9'],
      scene: scene(
        'Files are sharded by user ID across storage servers; one server fails and its files are at risk.',
        [
          laptop(),
          node('web', 'server', 'Web server', 4, 4, { state: 'active' }),
          node('s1', 'shard', 'Storage 1', 9, 1, { sub: 'users A–M', state: 'active' }),
          node('s2', 'shard', 'Storage 2', 9, 6, { sub: 'users N–Z', state: 'failed', badge: 'outage: data lost?' }),
        ],
        [edge('l-w', 'laptop', 'web', { active: true }), edge('w-1', 'web', 's1', { active: true }), edge('w-2', 'web', 's2', { style: 'error', broken: true })],
        [packet('l-w'), packet('w-1', { delayMs: 900 }), packet('w-2', { style: 'error', delayMs: 900, dropAt: 0.6 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'split-tiers',
      short: 'Split the tiers',
      kind: 'technique',
      title: 'Move files to replicated object storage',
      body: [
        'Put files in a cloud object store that supports same-region and cross-region replication. Redundant copies in multiple regions guard against data loss and keep files available (see the blob storage lesson).',
        'Then pull the pieces apart. A load balancer spreads traffic across web servers you can add or remove. The metadata database moves off the box, with replication and sharding. And you configure file storage to replicate across two separate geographic regions.',
      ],
      whatChanged: ['+ Object storage (2 regions)', '+ Load balancer + web servers', 'Metadata DB: replicated + sharded'],
      facts: ['f10', 'f11'],
      scene: scene(
        'Web servers behind a load balancer write metadata to a replicated database and files to object storage replicated across two regions.',
        [
          laptop(),
          node('lb', 'loadbalancer', 'Load balancer', 3, 4, { state: 'active' }),
          node('web', 'server', 'Web servers', 6, 4, { state: 'active' }),
          node('md', 'database', 'Metadata DB', 6, 8, { sub: 'replicated, sharded' }),
          node('r1', 'storage', 'Object store, region 1', 10, 1, { state: 'active' }),
          node('r2', 'storage', 'Object store, region 2', 10, 6, { state: 'active' }),
        ],
        [
          edge('l-lb', 'laptop', 'lb', { active: true }),
          edge('lb-w', 'lb', 'web', { active: true }),
          edge('w-md', 'web', 'md'),
          edge('w-r1', 'web', 'r1', { active: true }),
          edge('r1-r2', 'r1', 'r2', { style: 'replication', label: 'cross-region', active: true }),
        ],
        [packet('l-lb'), packet('lb-w', { delayMs: 800 }), packet('w-r1', { delayMs: 1600 }), packet('r1-r2', { style: 'replication', delayMs: 2400 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'blocks',
      short: 'Files become blocks',
      kind: 'technique',
      title: 'Split files into blocks; sync only what changed',
      body: [
        '**Block servers** split each file into blocks of at most 4 MB in the book’s example. Each block is compressed, encrypted, and stored in cloud storage as its own object. Each block’s content hash is recorded in the metadata database, and a file is rebuilt by joining its blocks in order.',
        'Re-sending a large, regularly edited file wastes bandwidth. The client passes the file to the block servers, and with **delta sync** the block servers send only the modified blocks on to cloud storage. In the book’s example, only blocks 2 and 5 changed, so only those two travel from block servers to storage. Compression, such as gzip for text, shrinks each block further.',
      ],
      callouts: [
        callout('key-idea', 'Blocks pay off three times', 'Changed-only transfers to storage save bandwidth. Content hashes let identical blocks be de-duplicated. And versions can be rebuilt from the blocks they list.', ['f15', 'f20', 'f25']),
      ],
      whatChanged: ['+ Block servers', 'Files stored as hashed blocks', 'Delta sync + compression'],
      metrics: [
        metric('max', 'Max block size (book’s choice)', '4 MB', ['f13']),
        metric('sent', 'Blocks sent to cloud storage in the example', 'blocks 2 and 5', ['f16'], true),
      ],
      facts: ['f11', 'f13', 'f15', 'f16'],
      scene: scene(
        'The laptop passes the edited file to the block servers; they send only the two changed blocks on to cloud storage.',
        [
          laptop({ badge: 'edited blocks 2 and 5' }),
          block({ state: 'active', x: 5, y: 4 }),
          node('b2', 'note', 'block 2 (changed)', 9, 2),
          node('b5', 'note', 'block 5 (changed)', 9, 6),
          cloud({ x: 12, y: 4, state: 'active' }),
        ],
        [
          edge('l-b', 'laptop', 'block', { active: true, label: 'file content' }),
          edge('b-b2', 'block', 'b2', { active: true }),
          edge('b-b5', 'block', 'b5', { active: true }),
          edge('b2-c', 'b2', 'cloud', { active: true, label: 'changed blocks only' }),
          edge('b5-c', 'b5', 'cloud', { active: true }),
        ],
        [packet('l-b'), packet('b-b2', { delayMs: 900 }), packet('b-b5', { delayMs: 1100 }), packet('b2-c', { delayMs: 1800 }), packet('b5-c', { delayMs: 2000 })],
        ['request'],
      ),
    }),
    step({
      id: 'strong-metadata',
      short: 'Strong metadata',
      kind: 'technique',
      title: 'Keep metadata strongly consistent',
      body: [
        'Two devices must never show the same file differently at the same time. So the metadata cache and database need **strong consistency** by default (compare the consistency models in the replication lag lesson).',
        'Caches are eventually consistent by default. The book sets two requirements: cache replicas must agree with the master, and caches are invalidated on database writes. It picks a relational database because ACID is supported natively. These are requirements, not a full protocol: the book does not spell out how a read racing a write is ordered, so the read path still has to enforce them.',
        'The goal applies to the authoritative metadata the servers return. A device that is offline or still syncing can show an older copy until it pulls the changes.',
        'The schema has users, devices, namespaces, files (the latest version), file versions and blocks. Version rows are read-only, so history stays intact.',
      ],
      callouts: [
        callout('warning', 'Eventual is not enough here', 'A stale cache entry could show one device an old file list while another shows the new one. Invalidating on write is a requirement; the read path must also never serve an entry the write has not yet cleared.', ['f17', 'f18']),
      ],
      whatChanged: ['Metadata DB: relational (ACID)', 'Cache invalidated on write', '+ file_version table (read-only rows)'],
      facts: ['f17', 'f18', 'f19', 'f20', 'f22'],
      scene: scene(
        'A write goes to the relational metadata database and invalidates the cached copy as part of the write; a later read misses the cache and goes to the database. How racing reads are ordered is left open.',
        [api({ state: 'active' }), meta({ state: 'active', x: 9, y: 2, sub: 'relational, ACID' }), node('mc', 'cache', 'Metadata cache', 9, 6, { badge: 'invalidated', state: 'new' }), node('race', 'note', 'Open: order reads that race the write', 13, 6)],
        [
          edge('a-m', 'api', 'meta', { label: 'write', active: true }),
          edge('m-c', 'meta', 'mc', { label: 'invalidate (part of write)', active: true }),
          edge('a-c', 'api', 'mc', { label: 'read (miss → DB)', active: true }),
          edge('c-m', 'mc', 'meta', { label: 'miss → DB', active: true }),
          edge('mc-r', 'mc', 'race'),
        ],
        [packet('a-m'), packet('m-c', { delayMs: 900 }), packet('a-c', { delayMs: 1800 }), packet('c-m', { delayMs: 2500 }), packet('c-m', { style: 'response', reverse: true, delayMs: 3200 })],
        ['request', 'response'],
      ),
    }),
    step({
      id: 'upload-flow',
      short: 'Upload, step by step',
      kind: 'technique',
      title: 'Upload: metadata and blocks in parallel',
      body: [
        'Client 1 sends two requests in parallel. The first adds the file’s metadata with status **pending**, and the notification service tells client 2 a file is being uploaded.',
        'The second sends the content to block servers, which chunk, compress, encrypt and upload the blocks. Cloud storage then calls back to the API servers, which write status **uploaded** to the metadata DB, and client 2 gets a second notification that the file is fully uploaded.',
        'The book does not say what happens if the callback beats the metadata write. A safe rule: make “uploaded” an idempotent transition that applies only when the metadata is registered and storage has finished, so a repeated or early callback changes nothing.',
      ],
      whatChanged: ['+ Upload status: pending → uploaded', '+ Completion callback', 'Two notifications: uploading, then uploaded'],
      facts: ['f11', 'f21'],
      scene: scene(
        'Path 1: metadata is stored as pending and the phone hears “uploading”. Path 2: block servers upload, the callback reaches the API, which writes “uploaded” and the phone hears “uploaded”.',
        [laptop(), phone({ state: 'active' }), block({ state: 'active' }), cloud({ state: 'active' }), api({ state: 'active' }), meta({ state: 'active', badge: 'pending → uploaded' }), notify({ state: 'active' })],
        [
          edge('l-a', 'laptop', 'api', { label: '1 add metadata', active: true }),
          edge('a-m', 'api', 'meta', { label: '2 pending · 2.4 uploaded', active: true }),
          edge('l-b', 'laptop', 'block', { label: '2.1 content', active: true }),
          edge('b-c', 'block', 'cloud', { label: '2.2 blocks', active: true }),
          edge('c-a', 'cloud', 'api', { label: '2.3 callback', style: 'async', active: true }),
          edge('a-n', 'api', 'notify', { label: '3 / 2.5', style: 'async', active: true }),
          edge('n-p', 'notify', 'phone', { label: '4 uploading · 2.6 uploaded', style: 'response', active: true }),
        ],
        [
          packet('l-a'), packet('a-m', { delayMs: 800 }), packet('a-n', { style: 'async', delayMs: 1500 }), packet('n-p', { style: 'response', delayMs: 2200 }),
          packet('l-b', { delayMs: 100 }), packet('b-c', { delayMs: 900 }),
          packet('c-a', { style: 'async', delayMs: 2900 }), packet('a-m', { delayMs: 3600 }), packet('a-n', { style: 'async', delayMs: 4300 }), packet('n-p', { style: 'response', delayMs: 5000 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'long-poll-download',
      short: 'Notify, then pull',
      kind: 'technique',
      title: 'Tell other devices with long polling; they pull the blocks',
      body: [
        'Each client holds a **long poll** to the notification service. When a change is detected, the poll returns and the client fetches the new metadata through the API servers, then downloads only the new blocks from the block servers to rebuild the file.',
        'The client does not wait for that download: after any response, or when the poll times out, it immediately sends a new poll to keep the connection open.',
        'Why not WebSocket? Change notifications only flow from server to client, never the other way, and they are infrequent with no bursts. WebSocket suits real-time two-way uses such as chat (see the real-time updates lesson).',
        'An offline device can’t be told, so changes wait in the offline backup queue, and the device pulls them when it reconnects.',
      ],
      whatChanged: ['+ Notification service (long polling)', '+ Offline backup queue'],
      facts: ['f11', 'f14', 'f22', 'f23', 'f24'],
      scene: scene(
        'The phone’s long poll returns “changed” and a new poll opens right away; separately, the phone fetches metadata from the API and the new blocks from block servers.',
        [phone({ state: 'active' }), notify({ state: 'active' }), offline(), api({ state: 'active' }), meta(), block({ state: 'active' }), cloud()],
        [
          edge('p-n', 'phone', 'notify', { label: '1 long poll', active: true, bidirectional: true }),
          edge('p-a', 'phone', 'api', { label: '2 get metadata', active: true }),
          edge('a-m', 'api', 'meta', { active: true }),
          edge('p-b', 'phone', 'block', { label: '6 get new blocks', active: true }),
          edge('b-c', 'block', 'cloud', { active: true }),
          edge('n-q', 'notify', 'offq', { style: 'async', label: 'if offline' }),
        ],
        [
          packet('p-n', { style: 'response', reverse: true }), packet('p-n', { delayMs: 700 }),
          packet('p-a', { delayMs: 900 }), packet('a-m', { delayMs: 1600 }),
          packet('p-b', { delayMs: 2400 }), packet('b-c', { delayMs: 3100 }), packet('p-b', { style: 'response', reverse: true, delayMs: 3900 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'conflicts',
      short: 'Two edits collide',
      kind: 'tradeoff',
      title: 'Sync conflicts: first processed wins',
      body: [
        'When two users modify the same file at the same time, the version the system processes first wins. The later one gets a **sync conflict**.',
        'The losing user sees both copies, their local one and the latest from the server, and chooses to merge them or keep one. Real-time co-editing of one document is a harder problem and outside this design.',
      ],
      callouts: [
        callout('good-to-know', 'Simple rule, human merge', 'The server never guesses. It accepts the first write and hands the conflict back to the person who can judge it.', ['f12']),
      ],
      facts: ['f2', 'f12'],
      scene: scene(
        'Two clients save the same file; the first one processed succeeds and the second receives a conflict with both copies.',
        [
          node('u1', 'client', 'User 1', 0, 1, { state: 'active', tag: 'processed first' }),
          node('u2', 'client', 'User 2', 0, 7, { state: 'slow', tag: 'conflict' }),
          api({ x: 6, y: 4, state: 'active' }),
          meta({ x: 11, y: 4 }),
        ],
        [
          edge('u1-a', 'u1', 'api', { label: 'save v2', active: true }),
          edge('u2-a', 'u2', 'api', { label: 'save v2′', style: 'error', active: true }),
          edge('a-m', 'api', 'meta', { active: true }),
        ],
        [packet('u1-a'), packet('a-m', { delayMs: 900 }), packet('u2-a', { style: 'error', delayMs: 300 }), packet('u2-a', { style: 'response', reverse: true, delayMs: 1400 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'save-space',
      short: 'Save space, survive',
      kind: 'case',
      title: 'Save storage, and handle failures',
      body: [
        'Keeping many versions in several data centers fills storage fast. Three fixes: de-duplicate identical blocks (same content hash) within an account; back up versions intelligently; and move data untouched for months or years to much cheaper cold storage.',
        'Smart backup has two separate rules. A version cap replaces the oldest version once the limit is reached. A retention policy keeps only valuable versions of heavily edited files, giving recent versions more weight.',
        'Failures: a secondary load balancer takes over when the primary stops sending heartbeats. Other block servers pick up a failed server’s jobs. Files can be read from another region. A replica is promoted if the metadata master dies. A dead notification server forces all its long-poll clients to reconnect, which is relatively slow because each server holds so many connections.',
        'Why not upload straight from the client to cloud storage? It is faster, because the file is transferred once. The chapter instead chooses to centralize chunking, compression and encryption in block servers, rather than build the same error-prone logic for every platform. In its trust model, clients can easily be hacked or manipulated, so it calls client-side encryption not ideal.',
      ],
      metrics: [metric('conns', 'Long-poll connections per machine (cited talk)', '1M+', ['f26'])],
      facts: ['f11', 'f25', 'f26', 'f27', 'f28'],
      scene: scene(
        'Blocks with the same content hash in one account are stored once, versions are capped and recent ones weighted, and inactive data moves to cold storage.',
        [
          block({ state: 'active', x: 1, y: 4, sub: 'hash check' }),
          node('dedup', 'note', 'Same content hash (per account) → store once', 5, 1),
          cloud({ x: 8, y: 4, state: 'active' }),
          cold({ x: 12, y: 4, state: 'new' }),
          node('ver', 'note', 'Cap versions; weight recent ones', 5, 7),
        ],
        [
          edge('b-d', 'block', 'dedup', { active: true }),
          edge('d-c', 'dedup', 'cloud', { active: true }),
          edge('c-cold', 'cloud', 'cold', { label: 'inactive for months', style: 'async', active: true }),
          edge('b-v', 'block', 'ver'),
        ],
        [packet('b-d'), packet('d-c', { delayMs: 900 }), packet('c-cold', { style: 'async', delayMs: 1800 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Blocks for bandwidth, strong metadata, notify then pull',
      body: [
        'Files live as compressed, encrypted blocks in cloud storage replicated across two regions. On an edit, block servers send only the changed blocks to storage. Metadata sits in a relational database, and caches are invalidated on write so that metadata reads stay strongly consistent.',
        'Uploads send metadata and blocks in parallel, with a pending and then an uploaded notification. Other devices hear about changes through long polling, or the offline queue, and pull just the new blocks. Conflicts go to the user, and old or duplicate data is trimmed to save space.',
      ],
      facts: ['f11', 'f12', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f19', 'f21', 'f22', 'f23', 'f25'],
      scene: scene(
        'The full design: clients, block servers, cloud and cold storage, API servers, metadata DB and cache, notification service and offline queue.',
        [laptop(), phone({ state: 'active' }), block({ state: 'active' }), cloud({ state: 'active' }), cold(), api({ state: 'active' }), meta({ state: 'active' }), notify({ state: 'active' }), offline()],
        [
          edge('l-b', 'laptop', 'block', { active: true }),
          edge('b-c', 'block', 'cloud', { active: true }),
          edge('c-cold', 'cloud', 'cold', { style: 'async' }),
          edge('l-a', 'laptop', 'api', { active: true }),
          edge('a-m', 'api', 'meta', { active: true }),
          edge('a-n', 'api', 'notify', { style: 'async' }),
          edge('n-p', 'notify', 'phone', { style: 'response', active: true }),
          edge('n-q', 'notify', 'offq', { style: 'async' }),
        ],
        [packet('l-b'), packet('b-c', { delayMs: 900 }), packet('l-a', { delayMs: 200 }), packet('a-n', { style: 'async', delayMs: 1600 }), packet('n-p', { style: 'response', delayMs: 2300 })],
        ['request', 'response', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Data loss is unacceptable, so files need replicated storage instead of one disk or simple shards.',
      'Re-sending whole files on every edit wastes bandwidth; blocks plus delta sync send only changed blocks from block servers to storage.',
      'Clients must not see a file differently at the same time, so authoritative metadata reads need strong consistency.',
    ],
    when: [
      'File storage and sync across many devices, with revisions, where users edit files over time.',
      'When change notifications are infrequent and one-way, so long polling is enough.',
    ],
    whenNot: [
      'Real-time collaborative editing of one document; the book leaves it out of scope.',
      'Direct client-to-storage uploads are faster, but the chapter chooses to keep block servers: per-platform chunking and encryption logic is error-prone, and in its trust model clients can be hacked or manipulated.',
    ],
    how: [
      'Block servers split files into blocks (max 4 MB in the example), compress and encrypt them, and store them in cloud storage replicated across regions.',
      'Keep users, devices, files, versions and blocks in a relational metadata DB; invalidate the cache on write.',
      'Upload metadata and blocks in parallel; mark the file pending and notify, then on the storage callback the API writes uploaded and notifies again.',
      'Notify online clients through long polling and queue changes for offline ones; clients pull metadata, then new blocks.',
    ],
    tradeoffs: [
      'Routing uploads through block servers adds a hop but keeps chunking and encryption in one trusted place.',
      'Strong consistency requires cache replicas that agree with the master, cache invalidation on writes, and a relational store with native ACID; the read path must still enforce the ordering.',
      'Version history costs space; de-duplication, version caps and cold storage limit it.',
    ],
    facts: ['f2', 'f3', 'f9', 'f10', 'f11', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22', 'f23', 'f25', 'f27'],
  },
  quiz: [
    {
      q: 'A user edits one paragraph in a large document that is split into blocks. What do block servers send on to cloud storage with delta sync?',
      options: [
        'The whole file again, compressed',
        'Only the blocks that changed',
        'A diff of the metadata only',
        'Nothing until the user logs out',
      ],
      answer: 1,
      explain: 'Block servers transfer only the modified blocks to cloud storage. In the book’s example, blocks 2 and 5 changed, so only they are uploaded to storage.',
      facts: ['f15', 'f16'],
    },
    {
      q: 'Why does the notification service use long polling instead of WebSocket?',
      options: [
        'WebSocket cannot carry text',
        'Long polling uses fewer servers than any alternative',
        'Notifications are one-way and infrequent, while WebSocket suits real-time two-way traffic',
        'Mobile devices do not support WebSocket',
      ],
      answer: 2,
      explain: 'Change notifications only flow from server to client, never the other way, and they come infrequently with no bursts. The client still opens each poll, but the notification messages are one-way. WebSocket fits real-time two-way uses such as chat.',
      facts: ['f23'],
    },
    {
      q: 'Two users save the same file at the same moment. What does this design do?',
      options: [
        'Merges both edits automatically',
        'Rejects both saves',
        'Keeps the first version processed and gives the second user a conflict with both copies',
        'Keeps whichever file is larger',
      ],
      answer: 2,
      explain: 'The first version processed wins. The later user sees their local copy and the server’s latest version, and can merge them or override one with the other.',
      facts: ['f12'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A cloud file storage and synchronization service stores documents, photos, videos and other files in the cloud, accessible from any computer, phone or tablet, and shareable with others.", cite: "SDI1 p.244" },
    { id: 'f2', claim: "In the chapter's scope: upload and download files, sync files across devices, see file revisions, share files, and send a notification when a file is edited or deleted, or shared with the recipient; any file type, files encrypted in storage, a 10 GB file size limit, and 10M DAU. Collaborative document editing is out of scope.", cite: "SDI1 p.246" },
    { id: 'f3', claim: "Non-functional requirements: reliability is extremely important and data loss is unacceptable; sync must be fast; unnecessary bandwidth use makes users unhappy, especially on mobile data plans; and the system must scale and stay available when some servers fail.", cite: "SDI1 p.246" },
    { id: 'f4', claim: "The estimate assumes 50 million signed-up users, 10 million DAU, 10 GB of free space per user, 2 uploads per user per day, an average file size of 500 KB and a 1:1 read-to-write ratio.", cite: "SDI1 p.246" },
    { id: 'f5', claim: "From those assumptions, total allocated space is 50 million × 10 GB = 500 PB, upload API QPS is about 240, and peak QPS is about 480.", cite: "SDI1 p.247" },
    { id: 'f6', claim: "The book starts with a single server: a web server for upload and download, a MySQL database for metadata, and a drive/ directory with 1 TB of storage, where each user's files live in a namespace directory.", cite: "SDI1 p.248" },
    { id: 'f7', claim: "Uploads come in two types: simple upload for small files, and resumable upload for large files with a high chance of network interruption, done by fetching a resumable URL, uploading while monitoring state, and resuming if disturbed.", cite: "SDI1 pp.248–249" },
    { id: 'f8', claim: "The APIs require user authentication and use HTTPS.", cite: "SDI1 p.249" },
    { id: 'f9', claim: "In the story, storage fills up until only 10 MB is left and users cannot upload; the first fix is to shard data across storage servers by user_id, but data loss during a storage server outage is still a worry.", cite: "SDI1 pp.249–250" },
    { id: 'f10', claim: "The files move to a cloud object storage service, which in the book's example supports same-region and cross-region replication; redundant files in multiple regions guard against data loss and keep data available.", cite: "SDI1 p.250" },
    { id: 'f11', claim: "The improved design adds a load balancer and more web servers, moves the metadata database off the server with replication and sharding, and replicates file storage in two separate geographical regions.", cite: "SDI1 pp.250–251" },
    { id: 'f12', claim: "Sync conflicts happen when two users modify the same file or folder at the same time. The first version processed wins and the later one receives a conflict; the system then shows both the local copy and the latest server version so the user can merge or override.", cite: "SDI1 pp.251–252" },
    { id: 'f13', claim: "Block servers upload blocks to cloud storage: a file is split into blocks, each identified by a content hash stored in the metadata database, and each block is stored as an independent object; the file is rebuilt by joining blocks in order. Following a large file-sync service as a reference, the book sets the maximal block size to 4 MB.", cite: "SDI1 p.253" },
    { id: 'f14', claim: "Other high-level components: cold storage for inactive files; API servers for authentication, profiles and file metadata; a metadata database and cache, where the database holds only metadata; a notification service that tells clients when a file is added, edited or removed elsewhere; and an offline backup queue that holds changes for offline clients.", cite: "SDI1 pp.253–254" },
    { id: 'f15', claim: "Sending the whole file on each update wastes bandwidth. Delta sync transfers only the modified blocks to the storage system instead of the whole file, and compression (for example gzip or bzip2 for text) shrinks each block.", cite: "SDI1 p.255" },
    { id: 'f16', claim: "Block servers split each file into blocks, compress each block, encrypt it before sending it to cloud storage, and upload it; in the example only changed blocks 2 and 5 are uploaded to cloud storage.", cite: "SDI1 p.255" },
    { id: 'f17', claim: "The system requires strong consistency by default, because a file must not be shown differently by different clients at the same time; this applies to the metadata cache and database.", cite: "SDI1 p.256" },
    { id: 'f18', claim: "Memory caches are eventually consistent by default, so to achieve strong consistency the cache replicas and master must be consistent and caches are invalidated on database writes.", cite: "SDI1 p.256" },
    { id: 'f19', claim: "The design chooses a relational database because it natively supports ACID, while NoSQL databases do not support ACID by default and the logic must be built into synchronization code.", cite: "SDI1 p.256" },
    { id: 'f20', claim: "The metadata schema includes user, device, namespace (a user's root directory), file (the latest version), file_version (read-only rows that keep the revision history intact), and block tables; any version can be rebuilt by joining its blocks in order.", cite: "SDI1 p.257" },
    { id: 'f21', claim: "Upload flow: the client sends two parallel requests. Metadata is stored with status \"pending\" and other clients are notified; meanwhile block servers chunk, compress, encrypt and upload the blocks, cloud storage triggers a completion callback, the status changes to \"uploaded\" and clients are notified again.", cite: "SDI1 p.258" },
    { id: 'f22', claim: "An online client is told by the notification service to pull changes; for an offline client, changes are saved and pulled when it reconnects. A client then fetches metadata through the API servers and downloads the new blocks from block servers to rebuild the file.", cite: "SDI1 pp.258–259" },
    { id: 'f23', claim: "The notification service uses long polling rather than WebSocket, because the communication is not bi-directional and notifications are infrequent with no bursts; WebSocket suits real-time bi-directional uses such as chat.", cite: "SDI1 pp.259–260" },
    { id: 'f24', claim: "With long polling, each client keeps a long poll connection to the notification service; when changes are detected, the client closes it and connects to the metadata server to download the latest changes. After a response is received or the connection times out, the client immediately sends a new request to keep the connection open.", cite: "SDI1 p.260" },
    { id: 'f25', claim: "To save storage: de-duplicate identical blocks (same hash) at the account level, set a limit on the number of stored versions, replacing the oldest when it is reached; keep valuable versions only, limiting saved versions of heavily edited files and giving more weight to recent versions; and move data that has been inactive for months or years to much cheaper cold storage.", cite: "SDI1 p.260" },
    { id: 'f26', claim: "Notification servers each hold many long-poll connections (over 1 million per machine, according to a 2012 talk the book cites); if one fails, all its clients must reconnect elsewhere, and reconnecting them all is relatively slow.", cite: "SDI1 p.261" },
    { id: 'f27', claim: "Uploading directly from the client to cloud storage would be faster because the file is transferred once, but the same chunking, compression and encryption logic would have to be built for every platform, which is error-prone, whereas the book's design centralizes it in block servers; and the book considers client-side encryption not ideal because a client can easily be hacked or manipulated.", cite: "SDI1 p.262" },
    { id: 'f28', claim: "Failure handling: a secondary load balancer takes over if the primary stops sending heartbeats; other block servers pick up a failed server's jobs; files can be fetched from another region; if the metadata DB master goes down, a slave is promoted.", cite: "SDI1 pp.260–261" },
  ],
}

export default lesson
