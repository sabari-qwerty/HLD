import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const client: DNode = { id: 'client', kind: 'client', label: 'Client', sub: 'PUT / GET', x: 0, y: 4, state: 'active' }
const lb: DNode = { id: 'lb', kind: 'loadbalancer', label: 'Load balancer', x: 2, y: 4, state: 'idle' }
const api: DNode = { id: 'api', kind: 'server', label: 'API service', sub: 'stateless', x: 5, y: 4, state: 'active' }
const iam: DNode = { id: 'iam', kind: 'gateway', label: 'IAM', sub: 'authn + authz', x: 5, y: 1, state: 'idle' }
const meta: DNode = { id: 'meta', kind: 'database', label: 'Metadata store', sub: 'name → object ID', x: 5, y: 7, state: 'idle' }
const data: DNode = { id: 'data', kind: 'storage', label: 'Data store', sub: 'object ID → bytes', x: 9, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, label?: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 112,
  slug: 's3-like-object-storage',
  title: 'S3-like object storage',
  summary: 'Open up the boxes of an object store: route and place bytes on data nodes, pack small objects into big files, choose between replicas and erasure codes, and shard the metadata.',
  level: 'Advanced',
  minutes: 15,
  prereqs: ['blob-object-storage', 'dynamo-repair', 'consistent-hashing'],
  learn: [
    'Split an object store into API, IAM, metadata and data services',
    'Place and replicate bytes with a placement service, heartbeats and data nodes',
    'Pack small objects into large append-only files with a per-node lookup table',
    'Compare 3-copy replication with erasure coding on durability, cost and speed',
    'Shard object metadata by name and handle listing, versioning and cleanup',
  ],
  steps: [
    {
      id: 'scale', short: 'Store 100 PB', kind: 'problem', title: 'Build the object store itself, not just use one',
      body: [
        'The *Blob / object storage* lesson treated the object store as a managed black box. This case study builds that box. It must create buckets, upload and download objects, keep object versions, and list the objects in a bucket.',
        'The book\'s scenario stores about 100 PB in a year. Objects range from a few GB or more down to huge numbers of objects of tens of KB. It assumes 6 nines of durability, 4 nines of availability, and wants storage to be efficient. Clients address each object by bucket and name, as in `GET /bucket1/object1.txt`.',
      ],
      facts: ['f1', 'f2', 'f3', 'f40'],
      callouts: [{ kind: 'good-to-know', body: 'The object count is a capacity scenario, not 100 PB of objects. The book assumes only 40% of the 100 PB is filled (about 40 PB), with 20% small, 60% medium and 20% large objects at their median sizes. It notes it may not use these numbers. They just give a feel for the scale.', facts: ['f3'] }],
      whatChanged: [],
      metrics: [
        { id: 'objects', label: 'Objects if 40% of 100 PB is filled (book\'s estimate)', value: '~0.68 billion', illustrative: false, facts: ['f3'] },
        { id: 'durability', label: 'Assumed durability target', value: '6 nines', illustrative: false, facts: ['f2'] },
      ],
      scene: {
        nodes: [
          client,
          { ...data, label: 'Object store', sub: '100 PB / year (assumed)', x: 8, state: 'active' },
          { id: 'big', kind: 'note', label: 'Big: a few GB or more', x: 8, y: 1, state: 'idle' },
          { id: 'small', kind: 'note', label: 'Small: tens of KB', x: 8, y: 7, state: 'idle' },
        ],
        edges: [edge('put', 'client', 'data', 'PUT /bucket/object')],
        packets: [packet('put', 'request', { count: 3, durationMs: 1200 })],
        legend: ['request'],
        caption: 'Clients upload very large and very small objects into one store, addressed as /bucket/object. The 100 PB figure is the book\'s assumed yearly volume.',
      },
    },
    {
      id: 'one-file', short: 'One file per object', kind: 'naive', title: 'First try: each object is a file on a server',
      body: [
        'The simplest design gives every object its own file on a storage server\'s local file system, named by its ID. Uploads write a file and downloads read it back.',
        'This works. The trouble starts when the server holds millions of small files, and when that one server is the only place a file lives.',
      ],
      facts: ['f15'],
      callouts: [{ kind: 'good-to-know', body: 'This baseline is a teaching sketch: naming files by ID and keeping just one copy are illustrative choices here. The book only describes storing each object as a standalone file.', facts: ['f15'] }],
      whatChanged: ['+ One file per object on one data node'],
      metrics: [],
      scene: {
        nodes: [
          client,
          { ...api, x: 4 },
          { id: 'node', kind: 'server', label: 'Data node', x: 8, y: 4, state: 'active' },
          { id: 'disk', kind: 'storage', label: 'Local disk', sub: 'one file per object', x: 11, y: 4, state: 'active' },
        ],
        edges: [edge('put', 'client', 'api', 'PUT object'), edge('fwd', 'api', 'node', 'store bytes'), edge('write', 'node', 'disk', 'new file')],
        packets: [packet('put', 'request'), packet('fwd', 'request', { delayMs: 900 }), packet('write', 'request', { delayMs: 1800 })],
        legend: ['request'],
        caption: 'Illustrative baseline: every upload becomes a separate file on a single data node\'s disk, with no second copy.',
      },
    },
    {
      id: 'inodes', short: 'Inodes run out', kind: 'break', title: 'Small files waste blocks, and one copy is not durable',
      body: [
        'File systems store files in fixed-size blocks, typically around 4 KB. A tiny object still takes a whole block, so millions of them leave blocks mostly empty. Most file systems also fix the number of inodes when the disk is set up, and millions of small files can use them all up.',
        'Durability is the other gap. Drives fail no matter which media you buy, and a single drive cannot meet the durability goal. With one copy, a dead disk takes its objects with it.',
      ],
      facts: ['f15', 'f20'],
      callouts: [{ kind: 'anti-pattern', body: 'The book concludes that storing small objects as individual files does not work well in practice.', facts: ['f15'] }],
      whatChanged: ['Blocks lightly filled', 'Inodes can run out', 'No second copy'],
      metrics: [],
      scene: {
        nodes: [
          { ...client, state: 'slow' },
          { ...api, x: 4, state: 'slow' },
          { id: 'node', kind: 'server', label: 'Data node', x: 8, y: 4, state: 'failed', badge: 'disk failed' },
          { id: 'disk', kind: 'storage', label: 'Local disk', sub: 'one file per object', x: 11, y: 4, state: 'failed', badge: 'inodes running out' },
          { id: 'block', kind: 'note', label: 'Typical block ~4 KB', x: 11, y: 1, state: 'idle' },
          { id: 'only', kind: 'note', label: 'Only copy lost', x: 8, y: 7, state: 'idle' },
        ],
        edges: [
          edge('put', 'client', 'api', 'PUT object'),
          edge('fwd', 'api', 'node', 'store bytes', { style: 'error', broken: true }),
          edge('write', 'node', 'disk', 'new file', { style: 'error', broken: true }),
        ],
        packets: [packet('put', 'request'), packet('fwd', 'error', { delayMs: 900, dropAt: 0.6 }), packet('write', 'error', { delayMs: 1800, dropAt: 0.5 })],
        legend: ['request', 'error'],
        caption: 'Illustrative failure: writes fail once the disk runs out of inodes, and when the node dies its only copy of each object is gone.',
      },
    },
    {
      id: 'services', short: 'Split the services', kind: 'technique', title: 'API, IAM, metadata and data as separate services',
      body: [
        'The book borrows an idea from UNIX file systems. There, a file\'s metadata lives in an *inode*, which points to the data blocks on disk. Here, the **metadata store** holds the metadata, including which object ID each name maps to. The **data store** only knows IDs (UUIDs) and bytes. Getting from one to the other is a network call. A load balancer spreads requests over a stateless **API service**, which scales out and calls **IAM** for authentication and authorization.',
        'Upload: IAM confirms WRITE on the bucket, the data store saves the payload and returns a UUID, then the metadata store records `object_id`, `bucket_id` and `object_name`. Download runs the other way: check READ, look up the UUID by name, fetch the bytes by UUID.',
      ],
      facts: ['f4', 'f5', 'f6', 'f7', 'f40'],
      callouts: [{ kind: 'key-idea', body: 'Metadata changes; object bytes never do. Keeping them apart lets each side be built and tuned on its own (the *Blob / object storage* lesson covers why). The rest of this lesson opens the data store first, then the metadata store.', facts: ['f4', 'f7'] }],
      whatChanged: ['+ Load balancer', '+ API service', '+ IAM', '+ Metadata store', '+ Data store'],
      metrics: [],
      scene: {
        nodes: [client, lb, api, iam, meta, { ...data, state: 'active' }],
        edges: [
          edge('in', 'client', 'lb', 'PUT /bucket-to-share/script.txt'),
          edge('route', 'lb', 'api'),
          edge('auth', 'api', 'iam', 'WRITE allowed?'),
          edge('bytes', 'api', 'data', 'payload → UUID'),
          edge('name', 'api', 'meta', 'name → UUID'),
        ],
        packets: [
          packet('in', 'request'),
          packet('route', 'request', { delayMs: 600 }),
          packet('auth', 'request', { delayMs: 1200 }),
          packet('bytes', 'request', { delayMs: 1800 }),
          packet('bytes', 'response', { reverse: true, delayMs: 2700 }),
          packet('name', 'request', { delayMs: 3600 }),
        ],
        legend: ['request', 'response'],
        caption: 'An upload passes IAM, stores the bytes to get a UUID, then records the name-to-UUID mapping in the metadata store.',
      },
    },
    {
      id: 'placement', short: 'Placement service', kind: 'technique', title: 'Inside the data store: routing, placement, data nodes',
      body: [
        'A stateless **data routing service** takes reads and writes. It asks the **placement service** which data nodes should hold an object. The placement service keeps a *virtual cluster map* of data centers, hosts and partitions, so it can keep replicas physically apart.',
        'Every data node runs a daemon that sends heartbeats with its drive count and how full each drive is. On the first heartbeat the node gets an ID, a copy of the map and where to replicate. If heartbeats stop for a configurable 15-second grace period, the map marks the node down.',
      ],
      facts: ['f8', 'f9', 'f11', 'f13'],
      callouts: [
        { kind: 'good-to-know', body: 'The placement service is critical, so the book suggests 5 or 7 nodes running Paxos or Raft. It works while more than half are healthy: 7 nodes can tolerate 3 failures.', facts: ['f10'] },
        { kind: 'key-idea', body: 'The lookup from object UUID to replication group must be deterministic and survive groups being added or removed. Consistent hashing is a common way to build it (see the *Consistent hashing* lesson).', facts: ['f13'] },
      ],
      whatChanged: ['+ Data routing service', '+ Placement service (consensus cluster)', '+ Heartbeats from data nodes'],
      metrics: [
        { id: 'grace', label: 'Heartbeat grace period (configurable)', value: '15 s', illustrative: false, facts: ['f9'] },
      ],
      scene: {
        nodes: [
          { ...api, x: 0, y: 4 },
          { id: 'router', kind: 'service', label: 'Data routing', sub: 'stateless', x: 3, y: 4, state: 'active' },
          { id: 'placement', kind: 'service', label: 'Placement service', sub: 'cluster map', x: 6, y: 1, state: 'active' },
          { id: 'dn1', kind: 'storage', label: 'Data node A', x: 10, y: 1, state: 'idle' },
          { id: 'dn2', kind: 'storage', label: 'Data node B', x: 10, y: 4, state: 'idle' },
          { id: 'dn3', kind: 'storage', label: 'Data node C', x: 10, y: 7, state: 'failed', badge: 'no heartbeat: down' },
        ],
        edges: [
          edge('call', 'api', 'router', 'store object'),
          edge('ask', 'router', 'placement', 'which nodes?'),
          edge('hb1', 'dn1', 'placement', 'heartbeat', { style: 'async' }),
          edge('hb2', 'dn2', 'placement', 'heartbeat', { style: 'async' }),
          edge('hb3', 'dn3', 'placement', 'heartbeat', { style: 'error', broken: true }),
        ],
        packets: [
          packet('call', 'request'),
          packet('ask', 'request', { delayMs: 900 }),
          packet('hb1', 'async', { durationMs: 1200 }),
          packet('hb2', 'async', { delayMs: 400, durationMs: 1200 }),
          packet('hb3', 'error', { delayMs: 800, durationMs: 1200, dropAt: 0.4 }),
        ],
        legend: ['request', 'async', 'error'],
        caption: 'Data nodes heartbeat to the placement service. Node C stopped sending heartbeats, so the cluster map marks it down and placement avoids it.',
      },
    },
    {
      id: 'replicate', short: 'Replicate the write', kind: 'technique', title: 'Write to a primary, which copies to two secondaries',
      body: [
        'The routing service generates a UUID, asks placement for the primary data node, and sends it the bytes. The primary saves them locally and replicates them to two secondaries. It replies only after all secondaries succeed, and the UUID returns to the API service.',
        'How durable is that? The book gives a toy estimate. Assume a 0.81% yearly drive failure rate, three total copies, and drives that fail independently. Then losing all three has odds of 0.0081³, so reliability is about 1 − 0.0081³ ≈ 0.999999. The book calls this very rough.',
        'Real failures are not always independent. Drives in one rack share switches and power, so one event can take out several copies at once. Spreading copies across Availability Zones does not change the toy formula, but it lowers that risk of losing copies together in large events such as power outages, cooling failures or natural disasters.',
      ],
      facts: ['f12', 'f20', 'f21'],
      callouts: [{ kind: 'good-to-know', title: 'When to acknowledge', body: 'In the book\'s write path (routing service → primary → two secondaries), the ack can wait for three, two or one stored copies. Three copies: best consistency, highest latency. Two (primary + one secondary): medium on both. One (primary only): lowest latency, worst consistency. The last two are eventual consistency: the other copies match only once background replication to them succeeds (the *Dynamo repair* lesson covers what happens when it does not).', facts: ['f14'] }],
      whatChanged: ['+ Primary data node', '+ Two secondary replicas in other zones'],
      metrics: [
        { id: 'rough', label: 'Toy estimate: 3 independent copies', value: '~0.999999', illustrative: false, facts: ['f20'] },
      ],
      scene: {
        nodes: [
          { ...api, x: 0, y: 4 },
          { id: 'router', kind: 'service', label: 'Data routing', sub: 'makes UUID', x: 3, y: 4, state: 'active' },
          { id: 'placement', kind: 'service', label: 'Placement service', x: 3, y: 1, state: 'idle' },
          { id: 'primary', kind: 'storage', label: 'Primary node', x: 7, y: 4, state: 'active', tag: 'AZ 1' },
          { id: 'sec1', kind: 'replica', label: 'Secondary 1', x: 11, y: 1, state: 'new', tag: 'AZ 2' },
          { id: 'sec2', kind: 'replica', label: 'Secondary 2', x: 11, y: 7, state: 'new', tag: 'AZ 3' },
        ],
        edges: [
          edge('call', 'api', 'router', 'object data'),
          edge('ask', 'router', 'placement', 'UUID → group'),
          edge('send', 'router', 'primary', 'bytes + UUID'),
          edge('rep1', 'primary', 'sec1', 'replicate', { style: 'replication' }),
          edge('rep2', 'primary', 'sec2', 'replicate', { style: 'replication' }),
        ],
        packets: [
          packet('call', 'request'),
          packet('ask', 'request', { delayMs: 900 }),
          packet('send', 'request', { delayMs: 1800 }),
          packet('rep1', 'replication', { delayMs: 2700 }),
          packet('rep2', 'replication', { delayMs: 2700 }),
          packet('send', 'response', { reverse: true, delayMs: 3600 }),
          packet('call', 'response', { reverse: true, delayMs: 4500 }),
        ],
        legend: ['request', 'response', 'replication'],
        caption: 'The primary stores the bytes, copies them to two secondaries, and acknowledges once both succeed. The zone tags illustrate copies in separate Availability Zones.',
      },
    },
    {
      id: 'pack', short: 'Pack small objects', kind: 'technique', title: 'Append many objects into one large file',
      body: [
        'This step zooms into one data node, after routing and placement have chosen it. Instead of one file per object, the node appends each new object to the end of a **read-write file**, much like a write-ahead log. When that file reaches a threshold, usually a few GB, it becomes **read-only** and a fresh read-write file takes new objects.',
        'Now one file holds many objects, so the node needs an `object_mapping` table: `object_id`, `file_name`, `start_offset`, `object_size`. Each node keeps its own mapping, so the book suggests a small relational database such as SQLite on every node. It favours fast reads because objects are written once and read many times.',
      ],
      facts: ['f16', 'f18', 'f19', 'f41'],
      callouts: [{ kind: 'warning', body: 'Appends to one read-write file must be serialized, which badly limits a many-core server. The book\'s fix: one read-write file per core handling requests.', facts: ['f17'] }],
      whatChanged: ['+ Read-write file (append only)', '+ Read-only files', '+ object_mapping table in SQLite'],
      metrics: [],
      scene: {
        nodes: [
          { ...api, x: 0, y: 4 },
          { id: 'dns', kind: 'server', label: 'Data node service', x: 3, y: 4, state: 'active' },
          { id: 'ro1', kind: 'storage', label: 'Read-only /data/a', x: 7, y: 1, state: 'dimmed' },
          { id: 'ro2', kind: 'storage', label: 'Read-only /data/b', x: 11, y: 1, state: 'dimmed' },
          { id: 'rw', kind: 'storage', label: 'Read-write /data/c', sub: 'append object 4', x: 7, y: 4, state: 'new' },
          { id: 'map', kind: 'database', label: 'object_mapping', sub: 'SQLite on this node', x: 7, y: 7, state: 'new' },
        ],
        edges: [
          edge('save', 'api', 'dns', 'save object 4'),
          edge('append', 'dns', 'rw', 'append at end'),
          edge('row', 'dns', 'map', 'file, offset, size'),
        ],
        packets: [
          packet('save', 'request'),
          packet('append', 'request', { delayMs: 900 }),
          packet('row', 'request', { delayMs: 1800 }),
          packet('save', 'response', { reverse: true, delayMs: 2700 }),
        ],
        legend: ['request', 'response'],
        caption: 'Zoom into one data node (the routing and placement services sit in front of it). Object 4 is appended to the end of /data/c, its location is recorded in object_mapping, and the UUID is returned. The names follow the book\'s Figure 13.',
      },
    },
    {
      id: 'checksum', short: 'Verify checksums', kind: 'technique', title: 'Catch silent corruption with checksums',
      body: [
        'A dead disk is easy to notice. Corrupted bytes are not, and the book notes that in-memory corruption is a regular occurrence at large scale. The defence is to compare checksums across process boundaries. If they differ, the data is corrupt. If they match, it is very probably fine.',
        'The design appends a checksum after every object and a checksum of the whole file before it turns read-only. The book picks a simple algorithm such as MD5, to detect accidental corruption. On an (8+4) erasure-coded read, each fetched piece is checked. A mismatch means that piece is corrupt, so the data is read from other failure domains until 8 good pieces are back. Then the object is rebuilt and sent to the client. The book does not say which component runs the check.',
      ],
      facts: ['f24', 'f27', 'f28'],
      callouts: [{ kind: 'good-to-know', body: 'Data that fails its checksum becomes garbage that the garbage collector reclaims later.', facts: ['f37'] }],
      whatChanged: ['+ Checksum after each object', '+ Checksum per read-only file'],
      metrics: [],
      scene: {
        nodes: [
          { ...api, x: 0, y: 4 },
          { id: 'router', kind: 'service', label: 'Data routing', sub: 'collects 8 good pieces', x: 4, y: 4, state: 'active' },
          { id: 'fdA', kind: 'storage', label: 'Failure domain A', sub: 'piece + checksum', x: 9, y: 1, state: 'failed', badge: 'checksum mismatch' },
          { id: 'fdB', kind: 'storage', label: 'Other failure domains', sub: 'pieces + checksums', x: 9, y: 7, state: 'active' },
        ],
        edges: [
          edge('get', 'api', 'router', 'read UUID'),
          edge('readA', 'router', 'fdA', 'read piece', { style: 'error' }),
          edge('readB', 'router', 'fdB', 'read until 8 valid'),
        ],
        packets: [
          packet('get', 'request'),
          packet('readA', 'error', { reverse: true, delayMs: 900 }),
          packet('readB', 'request', { delayMs: 1800 }),
          packet('readB', 'response', { reverse: true, delayMs: 2700, count: 3 }),
          packet('get', 'response', { reverse: true, delayMs: 3800 }),
        ],
        legend: ['request', 'response', 'error'],
        caption: 'An (8+4) erasure-coded read. The piece from failure domain A fails its checksum, so pieces are read from other failure domains until 8 valid ones are back; the object is rebuilt and returned. Which box runs the check is illustrative.',
      },
    },
    {
      id: 'shard-meta', short: 'Shard the metadata', kind: 'technique', title: 'Shard the object table by hashed name',
      body: [
        'Metadata needs two tables: `bucket` and `object`. The bucket table is small. The book assumes 1 million customers with 10 buckets each at 1 KB per row, about 10 GB, so one server holds it. If that server runs short of CPU or bandwidth for reads, read replicas can share the load.',
        'The object table likely will not fit on one server, so it is sharded. Sharding by `bucket_id` creates hot shards, since a bucket might hold billions of objects. Sharding by `object_id` spreads load evenly but cannot serve name lookups efficiently. So the book shards by **hash(bucket_name, object_name)**, which matches how most metadata calls address an object: by its URI. Hashing the pair spreads distinct objects across shards. One very popular object still lands on a single shard, so it can still be hot.',
      ],
      facts: ['f29', 'f30', 'f31', 'f40'],
      callouts: [{ kind: 'warning', title: 'Listing gets harder', body: 'A prefix like `abc/` is part of a name, not a directory. With hashed shards, listing must query every shard and merge, and paging must track a different offset per shard. Since listing speed is rarely a priority, one option the book offers is a separate listing table sharded by bucket ID. A listing then hits one database, but each bucket\'s whole listing sits on that one shard, even a bucket with billions of objects.', facts: ['f32', 'f33'] }],
      whatChanged: ['+ Object table sharded by hash(bucket, name)', '+ Bucket table (read replicas if needed)', '+ Option: listing table sharded by bucket ID'],
      metrics: [
        { id: 'bucket-size', label: 'Bucket table (book\'s estimate)', value: '~10 GB', illustrative: false, facts: ['f30'] },
      ],
      scene: {
        nodes: [
          { ...api, x: 0, y: 4 },
          { id: 'msvc', kind: 'service', label: 'Metadata service', x: 3, y: 4, state: 'active' },
          { id: 's1', kind: 'shard', label: 'Object shard 1', x: 7, y: 1, state: 'idle' },
          { id: 's2', kind: 'shard', label: 'Object shard 2', sub: 'hash(bucket, name)', x: 7, y: 4, state: 'active' },
          { id: 's3', kind: 'shard', label: 'Object shard 3', x: 7, y: 7, state: 'idle' },
          { id: 'buckets', kind: 'database', label: 'Bucket table', sub: 'small; replicas if needed', x: 11, y: 1, state: 'idle' },
          { id: 'listing', kind: 'database', label: 'Listing table (option)', sub: 'sharded by bucket ID', x: 11, y: 7, state: 'new' },
        ],
        edges: [
          edge('call', 'api', 'msvc', 'GET /bucket-to-share/script.txt'),
          edge('hash', 'msvc', 's2', 'one shard by hash'),
          edge('list', 'msvc', 'listing', 'list prefix abc/', { style: 'async' }),
        ],
        packets: [
          packet('call', 'request'),
          packet('hash', 'request', { delayMs: 900 }),
          packet('hash', 'response', { reverse: true, delayMs: 1800 }),
          packet('list', 'async', { delayMs: 2700 }),
        ],
        legend: ['request', 'response', 'async'],
        caption: 'A name lookup hashes (bucket, name) to exactly one object shard. In the book\'s listing option, listing goes to a separate table sharded by bucket ID.',
      },
    },
    {
      id: 'ec', short: 'Replicas vs erasure', kind: 'tradeoff', title: 'Three full copies or data chunks plus parity',
      body: [
        '**Erasure coding** splits data into chunks on different servers and adds parity chunks. With (8+4), data becomes 8 equal chunks plus 4 parities across 12 failure domains, and it survives up to 4 nodes down. Lost chunks are rebuilt from the survivors.',
        'In the book\'s comparison, replication costs 200% extra space for about 6 nines. Erasure coding needs one parity chunk per two data chunks, so both (4+2) and (8+4) cost 50% extra. Per a cited Backblaze calculation, (8+4) reaches 11 nines. The price: parity math and slower writes. A full-object read in the (8+4) layout needs at least 8 healthy nodes instead of one, and reads after a failure are slower while data is rebuilt.',
      ],
      facts: ['f22', 'f23', 'f24', 'f25'],
      callouts: [{ kind: 'key-idea', body: 'Replication is widely used where latency matters; erasure coding is often used to cut storage cost, but it greatly complicates the data node. The book\'s design mainly uses replication.', facts: ['f26'] }],
      whatChanged: [],
      metrics: [
        { id: 'rep-over', label: '3-copy storage overhead', value: '200%', illustrative: false, facts: ['f25'] },
        { id: 'ec-over', label: '(4+2) or (8+4) erasure coding overhead', value: '50%', illustrative: false, facts: ['f25'] },
      ],
      scene: {
        nodes: [
          { id: 'router', kind: 'service', label: 'Data routing', x: 1, y: 4, state: 'active' },
          { id: 'rep', kind: 'replica', label: 'One full replica', sub: '1 healthy node', x: 6, y: 1, state: 'active' },
          { id: 'chunks', kind: 'storage', label: '(8+4) chunks', sub: 'full read: ≥ 8 nodes', x: 6, y: 7, state: 'active' },
          { id: 'repnote', kind: 'note', label: 'Replication: +200%', x: 10, y: 1, state: 'idle' },
          { id: 'ecnote', kind: 'note', label: '(8+4) erasure code: +50%', x: 10, y: 7, state: 'idle' },
        ],
        edges: [
          edge('r', 'router', 'rep', 'read 1 copy'),
          edge('e', 'router', 'chunks', 'read 8 chunks'),
        ],
        packets: [
          packet('r', 'response', { reverse: true }),
          packet('e', 'response', { reverse: true, count: 4, durationMs: 1400 }),
        ],
        legend: ['request', 'response'],
        caption: 'A replicated read needs one healthy node. A full-object read in the (8+4) layout gathers at least 8 chunks, in exchange for much less extra storage.',
      },
    },
    {
      id: 'versions', short: 'Versions and cleanup', kind: 'case', title: 'Deletes add versions; space comes back later',
      body: [
        'With versioning on, an upload of an existing name inserts a new row in the object table with the same `bucket_name` and `object_name`, a new `object_id` and an `object_version`. That version is a TIMEUUID, a time-based ID generated when the row is inserted. The current version is the one with the largest TIMEUUID, so the newest by timestamp. A delete inserts a **delete marker** as the new current version. A GET of the current object then returns 404 Object Not Found, but all older versions stay in the bucket.',
        'Without versioning, the replaced version is marked deleted and reclaimed later. A **garbage collector** handles lazily deleted objects, orphans such as abandoned multipart uploads, and corrupt data. It periodically copies the live objects from read-only files into a new file, and updates `file_name` and `start_offset`, ideally in one database transaction.',
      ],
      facts: ['f34', 'f35', 'f37', 'f38'],
      callouts: [{ kind: 'good-to-know', title: 'Multipart upload', body: 'Big objects upload in parts: get an uploadID, then send parts that each return an ETag. Treat the ETag as an opaque value you hand back; in the book it is essentially the part\'s MD5 checksum. Complete with the uploadID, part numbers and ETags. The book\'s example splits 1.6 GB into 8 parts of 200 MB. Leftover parts become garbage.', facts: ['f36', 'f37'] }],
      whatChanged: ['+ object_version and delete markers', '+ Garbage collector with compaction'],
      metrics: [],
      scene: {
        nodes: [
          client,
          { ...api, x: 3, y: 4 },
          { id: 'otable', kind: 'database', label: 'Object table', sub: 'marker + 3 older versions kept', x: 7, y: 1, state: 'active', badge: 'current: delete marker' },
          { id: 'store', kind: 'storage', label: 'Data node files', sub: '/data/b → /data/d', x: 7, y: 7, state: 'active' },
          { id: 'gc', kind: 'worker', label: 'Garbage collector', sub: 'periodic compaction', x: 11, y: 7, state: 'new' },
          { id: 'nf', kind: 'note', label: 'GET current → 404 Not Found', x: 11, y: 1, state: 'idle' },
        ],
        edges: [
          edge('del', 'client', 'api', 'DELETE script.txt'),
          edge('marker', 'api', 'otable', 'insert delete marker'),
          edge('compact', 'gc', 'store', 'copy live objects', { style: 'async' }),
        ],
        packets: [
          packet('del', 'request'),
          packet('marker', 'request', { delayMs: 900 }),
          packet('compact', 'async', { delayMs: 1800, durationMs: 1400 }),
        ],
        legend: ['request', 'async'],
        caption: 'A versioned delete only adds a delete marker; the older versions of script.txt stay (as in the book\'s Figure 24). Separately, the garbage collector compacts read-only files to reclaim space from deleted objects.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Names in sharded metadata, bytes in packed files',
      body: [
        'The API service checks IAM, maps names to UUIDs in a metadata store sharded by hash(bucket, name), and moves bytes through a data store. There, a placement service tracks data nodes by heartbeat, and a primary replicates each write to secondaries.',
        'Data nodes append objects into large files indexed by a local `object_mapping` table and protected by checksums. Erasure coding trades speed and simplicity for less storage and more durability. Versioning adds rows, and a garbage collector compacts away the rest.',
      ],
      facts: ['f5', 'f7', 'f9', 'f12', 'f16', 'f18', 'f25', 'f28', 'f31', 'f34', 'f38'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          client, lb, api,
          { ...iam, state: 'active' },
          { ...meta, sub: 'sharded by hash(bucket, name)', state: 'active' },
          { ...data, sub: 'routing, placement, nodes', state: 'active' },
          { id: 'reps', kind: 'replica', label: 'Replicas', sub: 'packed files', x: 12, y: 4, state: 'active' },
        ],
        edges: [
          edge('in', 'client', 'lb', 'GET script.txt'),
          edge('route', 'lb', 'api'),
          edge('auth', 'api', 'iam', 'READ allowed?'),
          edge('name', 'api', 'meta', 'name → UUID'),
          edge('bytes', 'api', 'data', 'UUID → bytes'),
          edge('rep', 'data', 'reps', undefined, { style: 'replication', active: false }),
        ],
        packets: [
          packet('in', 'request'),
          packet('route', 'request', { delayMs: 600 }),
          packet('auth', 'request', { delayMs: 1200 }),
          packet('name', 'request', { delayMs: 1800 }),
          packet('name', 'response', { reverse: true, delayMs: 2700 }),
          packet('bytes', 'request', { delayMs: 3600 }),
          packet('bytes', 'response', { reverse: true, delayMs: 4500 }),
        ],
        legend: ['request', 'response', 'replication'],
        caption: 'A download checks READ access, finds the UUID in the sharded metadata store, and fetches the bytes from the replicated data store.',
      },
    },
  ],
  wwh: {
    why: [
      'Storing each object as its own file wastes disk blocks and can exhaust inodes when there are millions of small objects.',
      'A single drive cannot meet a 6-nines durability goal, so bytes must be copied or erasure coded across failure domains.',
      'Separating mutable metadata from immutable bytes lets each side be built and tuned on its own, much as a file system keeps inode metadata apart from data blocks.',
    ],
    when: [
      'Use this design when you must store huge volumes of write-once, read-many objects, from tens of KB to many GB.',
      'Choose erasure coding when storage cost dominates, and replication when read and write latency matter more.',
    ],
    whenNot: [
      'Skip it when you need in-place updates: objects are immutable and can only be deleted or replaced whole by a new version.',
      'Do not expect fast listing: the book treats object listing performance as rarely a priority, and its separate listing table still puts each whole bucket on one shard.',
    ],
    how: [
      'Front a stateless API service with a load balancer, check every request with IAM, and map names to UUIDs in a metadata store.',
      'In the data store, let a placement service (a consensus cluster fed by heartbeats) pick a replication group, and have the primary replicate to the secondaries.',
      'On each data node, append objects to a read-write file, roll it to read-only at a few GB, track offsets in a local object_mapping table, and add checksums.',
      'Shard the object table by hash(bucket_name, object_name), optionally add a listing table sharded by bucket ID, and run a garbage collector that compacts files.',
    ],
    tradeoffs: [
      'In the book\'s write path, acking after all three copies gives the strongest consistency but the highest write latency; acking after one or two copies is faster but only eventually consistent, once background replication succeeds.',
      'In the book\'s comparison, (4+2) or (8+4) erasure coding cuts storage overhead from 200% to 50% and raises durability, but costs compute, write latency and multi-node reads (at least 8 nodes for a full (8+4) read).',
      'Hashing (bucket_name, object_name) spreads distinct objects across shards, though one popular object can still be hot, and it makes listing and paging across shards complicated. A listing table by bucket ID fixes the fan-out but concentrates each bucket on one shard.',
    ],
    facts: ['f2', 'f4', 'f5', 'f9', 'f39', 'f10', 'f12', 'f14', 'f15', 'f16', 'f18', 'f20', 'f24', 'f25', 'f26', 'f27', 'f30', 'f31', 'f32', 'f33', 'f37', 'f38'],
  },
  quiz: [
    {
      q: 'Why does the book pack many small objects into one large file instead of storing one file per object?',
      options: [
        'Large files compress better',
        'Each small file still uses a whole disk block and millions of them can exhaust the file system\'s inodes',
        'The data store cannot generate enough UUIDs',
      ],
      answer: 1,
      explain: 'With blocks of typically around 4 KB, tiny files waste most of each block, and most file systems fix the number of inodes at setup, so millions of small files can use them all.',
      facts: ['f15', 'f16'],
    },
    {
      q: 'Which sharding key does the book choose for the object metadata table?',
      options: [
        'bucket_id, so a bucket lives on one shard',
        'object_id, for perfectly even load',
        'A hash of (bucket_name, object_name)',
      ],
      answer: 2,
      explain: 'bucket_id makes hot shards because a bucket might hold billions of objects, and object_id cannot serve name-based lookups efficiently. Most metadata calls address an object by URI, so the book hashes bucket and object name.',
      facts: ['f31'],
    },
    {
      q: 'Compared with 3-copy replication, what does (8+4) erasure coding give up in the book\'s comparison?',
      options: [
        'Durability: it survives fewer failures',
        'Speed and simplicity: a full (8+4) read needs at least 8 healthy nodes, and parity math adds compute and write latency',
        'Storage efficiency: it needs more extra space',
      ],
      answer: 1,
      explain: 'Erasure coding wins on storage overhead (50% vs 200%, from one parity chunk per two data chunks) and durability, but loses on compute, write latency and read performance: a full read in the (8+4) layout gathers at least 8 chunks.',
      facts: ['f24', 'f25'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'In the book\'s interview, the S3-like object store must support bucket creation, object upload and download, object versioning, and listing the objects in a bucket.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f2', claim: 'The book\'s scenario must efficiently store both massive objects (a few GBs or more) and a large number of small objects (tens of KBs), about 100 PB of data in one year, with an assumed 6 nines of durability, 4 nines of service availability, and storage efficiency as a goal.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f3', claim: 'For its estimate the book assumes 20% small objects (under 1 MB), 60% medium (1 MB to 64 MB) and 20% large (over 64 MB); using median sizes and a 40% storage usage ratio of the 100 PB (so about 40 PB actually filled), it estimates about 0.68 billion objects, and about 0.68 TB of metadata if each object\'s metadata is about 1 KB.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f4', claim: 'The book compares the design to a UNIX file system: file metadata lives in the inode, which holds block pointers to the file data on disk; likewise the metadata store holds the object metadata (Fig. 2 draws entries of object name → object ID) and uses the object ID to find the object data in the data store via a network request; separating immutable object data from mutable metadata lets the two components be implemented and optimized independently.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 2' },
    { id: 'f5', claim: 'In the high-level design, a load balancer spreads RESTful API requests across API servers; the API service is stateless, so it can be scaled horizontally, and orchestrates calls to identity and access management (IAM), the metadata service and the data store; IAM handles authentication, authorization and access control; all data store operations are based on the object ID (UUID).', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 4' },
    { id: 'f6', claim: 'To upload, the API service checks with IAM that the user has WRITE permission on the bucket, sends the payload to the data store, which persists it and returns the object\'s UUID, and then creates a metadata entry holding the object_id, bucket_id and object_name.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 5' },
    { id: 'f7', claim: 'The data store does not store object names and only supports operations by object_id; to download, the API service checks READ access with IAM, fetches the object\'s UUID from the metadata store, then fetches the data from the data store by that UUID.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 6' },
    { id: 'f8', claim: 'The data store has three main components: a data routing service, a placement service and data nodes; the data routing service is stateless, offers RESTful or gRPC APIs, asks the placement service for the best data node, and reads and writes data on data nodes.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 8' },
    { id: 'f9', claim: 'The placement service chooses the data nodes (primary and replicas) for an object using a virtual cluster map of the physical topology, so replicas are physically separated; it monitors data nodes by heartbeat and marks a node down if no heartbeat arrives within a configurable 15-second grace period.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 9' },
    { id: 'f10', claim: 'The book suggests a cluster of 5 or 7 placement service nodes using Paxos or Raft; the service keeps working while more than half the nodes are healthy, so a 7-node cluster can tolerate a 3-node failure.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f11', claim: 'Each data node runs a data service daemon that sends heartbeats reporting how many drives it manages and how much data each holds; on the first heartbeat the placement service assigns the node an ID, adds it to the virtual cluster map, and returns the ID, the map and where to replicate data.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f12', claim: 'In the book\'s persistence flow, the data routing service generates a UUID, asks the placement service for the primary data node, and sends the data there; the primary saves it locally, replicates it to two secondary nodes, and replies once all secondaries succeed, and the UUID goes back to the API service.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 10' },
    { id: 'f13', claim: 'The placement lookup from object UUID to replication group must be deterministic and survive the addition or removal of replication groups; consistent hashing is a common implementation.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f14', claim: 'Acknowledging a write after all three nodes store it gives the best consistency and highest latency; after the primary and one secondary gives medium consistency and latency; after the primary alone gives the worst consistency and lowest latency; the last two are forms of eventual consistency.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 11' },
    { id: 'f15', claim: 'Storing each object as a standalone file works, but performance suffers with many small files: with a typical block size of around 4 KB, a smaller file still uses a whole block, and since most file systems fix the number of inodes at initialization, millions of small files risk consuming all inodes, so the book says this does not work well in practice.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f16', claim: 'The fix merges many small objects into a larger file, conceptually like a write-ahead log: objects are appended to a read-write file, and when it reaches a capacity threshold, usually a few GBs, it is marked read-only and a new read-write file is created; read-only files only serve reads.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 12' },
    { id: 'f17', claim: 'Writes to a read-write file must be serialized, which seriously restricts write throughput on a server with many cores; the book\'s fix is a dedicated read-write file for each core processing incoming requests.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f18', claim: 'To find an object by UUID inside these files, the data node keeps an object_mapping table with object_id, file_name, start_offset and object_size.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Tables 3–4' },
    { id: 'f19', claim: 'The book prefers a relational database (B+ tree, fast reads) over RocksDB (SSTable, fast writes but slower reads) for the mapping because data is written once and read many times, and since the mapping is isolated to each data node it suggests a simple relational database such as SQLite on each node.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f20', claim: 'Hard drive failures are inevitable and a single drive cannot meet the durability objective; replicating data to multiple drives is a proven way to increase durability, and the book\'s design replicates data three times; assuming a 0.81% annual drive failure rate (a number that highly depends on the drive model and make), it gives 1 - (0.0081)^3, about 0.999999, as a very rough reliability estimate and points to more sophisticated calculations elsewhere.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f21', claim: 'A failure domain is a section of the environment that is negatively affected when a critical service experiences problems, such as a rack sharing switches and power; data centers typically divide shared-nothing infrastructure into Availability Zones, and the book replicates data across them to minimize the failure impact; the choice of failure-domain level does not directly increase durability but gives better reliability in extreme cases such as large power outages, cooling failures or natural disasters.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 14' },
    { id: 'f22', claim: 'Erasure coding splits data into chunks placed on different servers and computes parities; in the book\'s (4+2) example, lost chunks d3 and d4 are reconstructed from d1, d2, p1 and p2.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 15' },
    { id: 'f23', claim: 'An (8+4) erasure coding setup splits data into 8 equal chunks plus 4 parities spread across 12 failure domains, and the original data can be reconstructed when at most 4 nodes are down.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 16' },
    { id: 'f24', claim: 'Compared with replication, where the data router only needs to read an object from one healthy node, in the book\'s (8+4) erasure coding the data router has to read data from at least 8 healthy nodes; the book calls this a trade of a more complex, slower solution for higher durability and lower storage cost.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 16' },
    { id: 'f25', claim: 'In the book\'s comparison, 3-copy replication has 200% storage overhead and 6 nines of durability, while erasure coding has 50% overhead because it needs one parity chunk for every two data chunks (the (4+2) example in Fig. 17; (8+4) has the same ratio) and, citing a Backblaze calculation, 11 nines for (8+4); erasure coding costs more computation, increases write latency, and in normal operation every read comes from multiple nodes, with reads under failure slower because missing data must be reconstructed.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 17 and Table 5' },
    { id: 'f26', claim: 'The book says replication is widely adopted in latency-sensitive applications while erasure coding is often used to minimize storage cost but greatly complicates the data node design, so its design mainly focuses on replication.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f27', claim: 'In-memory data corruption is a regular occurrence in large-scale systems; verifying checksums between process boundaries addresses it: a checksum is a small block of data used to detect data errors, different checksums mean corruption, and matching ones mean the data is very probably intact; for this chapter the book chooses a simple algorithm such as MD5.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Figs. 18–19' },
    { id: 'f28', claim: 'The book appends a checksum to each object and adds a checksum of the whole file before marking it read-only; on a read with (8+4) erasure coding, each fetched piece\'s checksum is recomputed, a mismatch means the data is corrupted and recovery reads the data from other failure domains, repeating until all 8 pieces are returned, and the data is then reconstructed and sent to the client.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 20' },
    { id: 'f29', claim: 'The metadata schema must support finding an object ID by name, inserting and deleting by name, and listing objects in a bucket that share a prefix, using two tables: bucket (bucket_name, bucket_id, owner_id, enable_versioning) and object (bucket_name, object_name, object_version, object_id).', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 21' },
    { id: 'f30', claim: 'The bucket table is small: the book assumes 1 million customers with 10 buckets each at 1 KB per record, about 10 GB, which fits on one modern database server, with read replicas if one server lacks CPU or bandwidth.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f31', claim: 'The object table is sharded: sharding by bucket_id causes hotspot shards because a bucket might contain billions of objects, sharding by object_id spreads load but makes the URI-based lookups inefficient, so the book uses the hash of (bucket_name, object_name) as the sharding key.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f32', claim: 'A prefix is a string at the start of an object name and is not a directory; with sharded metadata, listing queries every shard and aggregates the results, and pagination is complicated because each shard likely has a different offset, which the server must track and associate with the cursor, so hundreds of shards mean hundreds of offsets.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f33', claim: 'Because listing performance is rarely a priority for object storage, the book suggests denormalizing listing data into a separate table sharded by bucket ID and used only for listing, which isolates a listing query to a single database.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f34', claim: 'With versioning enabled on the bucket, an upload inserts a new metadata record with the same bucket_id and object_name (the versioning text\'s wording; Fig. 21\'s object table uses bucket_name) but a new object_id and an object_version TIMEUUID generated when the row is inserted, instead of overwriting; the current version has the largest TIMEUUID of the entries with the same object_name; without versioning the old version is marked deleted and its space reclaimed by the garbage collector.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Figs. 22–23' },
    { id: 'f35', claim: 'Deleting a versioned object keeps all versions in the bucket and inserts a delete marker, which becomes the current version; a GET when the current version is a delete marker returns 404 Object Not Found.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 24' },
    { id: 'f36', claim: 'Uploading a large object directly can take a long time and a failed connection means starting over, so multipart upload slices it into parts uploaded independently: the client gets an uploadID, each part returns an ETag (in the book, essentially its MD5 checksum) used to verify multipart uploads, and a completion request lists the uploadID, part numbers and ETags; in the book\'s example a 1.6 GB file is split into 8 parts of 200 MB, and reassembly may take a few minutes.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 25' },
    { id: 'f37', claim: 'Garbage comes from lazy object deletion, orphan data such as half-uploaded data or abandoned multipart uploads, and corrupted data that failed checksum verification; the garbage collector does not remove objects right away but periodically compacts, and must reclaim space on all replicas, or all 12 nodes with (8+4) erasure coding.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f38', claim: 'In the book\'s compaction example, the garbage collector copies live objects from /data/b into a new file /data/d, skipping objects whose delete flag is set, then updates file_name and start_offset in object_mapping, ideally in a database transaction; it usually waits for many read-only files and compacts them into a few large new files.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 26' },
    { id: 'f39', claim: 'Objects in object storage are immutable: they can be deleted or replaced entirely with a new version, but not changed incrementally; object data is written once and read many times, and research at LinkedIn found 95% of requests were reads.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage)' },
    { id: 'f40', claim: 'The book treats the object URI as the key and object data as the value; its example requests address an object by bucket and object name in the path, such as GET /bucket1/object1.txt, PUT /bucket-to-share/script.txt and GET /bucket-to-share/script.txt.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Listings 1–3' },
    { id: 'f41', claim: 'In the book\'s updated data persistence flow inside a data node, the API service asks to save object 4, the data node service appends it at the end of the read-write file /data/c (next to read-only files /data/a and /data/b), inserts a record for object 4 into the object_mapping table, and returns the UUID to the API service.', cite: 'SDI2 p.25 (ch25 S3-like Object Storage), Fig. 13' },
  ],
}

export default lesson
