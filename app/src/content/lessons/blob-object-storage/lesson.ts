import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

// Running example: the file-sharing service from SDI1 ch15, with the upload flow from SDI1 ch14.
const user: DNode = { id: 'user', kind: 'client', label: 'User app', x: 1, y: 4, state: 'active' }
const api: DNode = { id: 'api', kind: 'server', label: 'API server', x: 5, y: 4, state: 'active' }
const meta: DNode = { id: 'meta', kind: 'database', label: 'Metadata DB', sub: 'names, sizes, owners', x: 5, y: 8, state: 'idle' }
const store: DNode = { id: 'store', kind: 'storage', label: 'Object store', sub: 'bucket: user-files', x: 10, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, label: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 32,
  slug: 'blob-object-storage',
  title: 'Blob / object storage',
  summary: 'Move big files off your servers into a managed object store, keep metadata in your own database, and let clients upload straight to the store with a pre-signed URL.',
  level: 'Intermediate',
  minutes: 11,
  prereqs: ['cdns', 'data-models'],
  learn: [
    'Explain why local disks stop scaling for files',
    'Describe buckets, objects, keys and metadata',
    'Split file metadata from file bytes',
    'Hand out a pre-signed URL for uploads',
    'Weigh immutability, speed and cost',
  ],
  steps: [
    {
      id: 'one-server', short: 'Files on one server', kind: 'problem',
      title: 'Every upload lands on one server’s disk',
      body: [
        'You start a file-sharing app the simple way. One web server takes uploads and downloads. A MySQL database tracks metadata such as user and file info. The files sit in a folder on that server, with 1 TB allocated for file storage.',
        'It works, until the uploads pile up. One day the alert says only 10 MB is left, and nobody can upload anything.',
      ],
      facts: ['f1', 'f2'],
      callouts: [], whatChanged: [],
      metrics: [
        { id: 'disk', label: 'Allocated file storage', value: '1 TB', illustrative: false, facts: ['f1'] },
        { id: 'free', label: 'Space left', value: '10 MB', illustrative: false, facts: ['f2'], emphasis: true },
      ],
      scene: {
        nodes: [
          user,
          { ...api, label: 'Web server', sub: 'files in drive/', state: 'failed', badge: 'Disk full' },
          { ...meta, sub: 'MySQL' },
        ],
        edges: [
          edge('upload', 'user', 'api', 'Upload photo.jpg', { style: 'error' }),
          edge('meta-write', 'api', 'meta', 'File info', { active: false }),
        ],
        packets: [packet('upload', 'request', { dropAt: 0.8 })],
        legend: ['request', 'error'],
        caption: 'The upload reaches a web server whose local disk is full, so it fails.',
      },
    },
    {
      id: 'shard', short: 'Add more disks', kind: 'naive',
      title: 'First idea: spread files over more storage servers',
      body: [
        'The obvious fix is to shard: put each user’s files on one of several storage servers, chosen by user ID.',
        'Now there is room again.',
      ],
      facts: ['f2'],
      callouts: [], whatChanged: ['+ Storage server 1', '+ Storage server 2', 'Files are split by user ID.'], metrics: [],
      scene: {
        nodes: [
          user,
          { ...api, label: 'Web server' },
          { id: 's1', kind: 'server', label: 'Storage server 1', sub: 'some user_ids', x: 10, y: 2, state: 'new' },
          { id: 's2', kind: 'server', label: 'Storage server 2', sub: 'other user_ids', x: 10, y: 6, state: 'new' },
        ],
        edges: [
          edge('upload', 'user', 'api', 'Upload photo.jpg'),
          edge('to-s1', 'api', 's1', 'user_id → server 1'),
          edge('to-s2', 'api', 's2', 'user_id → server 2', { active: false }),
        ],
        packets: [packet('upload', 'request'), packet('to-s1', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'In this illustrative two-server setup, the web server routes each file by user ID.',
      },
    },
    {
      id: 'server-dies', short: 'A disk dies', kind: 'break',
      title: 'One storage server fails, and its files may go with it',
      body: [
        'Sharding fixed space, not safety. If a storage server goes down, the files that live only there could be lost.',
        'You could try to build durable, scalable storage yourself. But that is extremely complex and costly. Even Netflix relies on Amazon’s cloud services instead of building everything itself.',
      ],
      facts: ['f3', 'f4'],
      callouts: [], whatChanged: ['Storage server 1 is down.'], metrics: [],
      scene: {
        nodes: [
          user,
          { ...api, label: 'Web server' },
          { id: 's1', kind: 'server', label: 'Storage server 1', sub: 'only copy', x: 10, y: 2, state: 'failed', badge: 'Down' },
          { id: 's2', kind: 'server', label: 'Storage server 2', sub: 'other user_ids', x: 10, y: 6, state: 'idle' },
        ],
        edges: [
          edge('download', 'user', 'api', 'Download photo.jpg'),
          edge('to-s1', 'api', 's1', 'Fetch file', { style: 'error', broken: true }),
          edge('to-s2', 'api', 's2', 'user_id → server 2', { active: false }),
        ],
        packets: [packet('download', 'request'), packet('to-s1', 'error', { delayMs: 900, dropAt: 0.6 })],
        legend: ['request', 'error'],
        caption: 'In this illustrative setup, the download fails when the server holding the only copy goes down.',
      },
    },
    {
      id: 'object-store', short: 'Use an object store', kind: 'technique',
      title: 'Hand the bytes to a managed object store',
      body: [
        'Instead of local disks, put large files in a managed store such as **Amazon S3** or **Azure Blob Storage**. These are scalable, highly available, and built for strong durability.',
        'The model is simple. In the book’s S3-like design, a **bucket** is a container with a globally unique name. Each **object** is the file’s bytes plus a little metadata as name-value pairs.',
        'There are no real folders: objects sit in a flat namespace. You reach one with a REST call to its URI. The URI is the key and the bytes are the value.',
      ],
      facts: ['f5', 'f6', 'f7', 'f8', 'f9'],
      callouts: [{
        kind: 'key-idea', body: 'Think of an object store as a giant key-value store for files: `PUT` bytes under a key, `GET` them back by that key.',
        facts: ['f9'],
      }],
      whatChanged: ['− Storage servers', '+ Object store (bucket)'], metrics: [],
      scene: {
        nodes: [user, api, { ...store, state: 'new' }],
        edges: [
          edge('upload', 'user', 'api', 'Upload photo.jpg'),
          edge('put', 'api', 'store', 'PUT /user-files/u42/photo.jpg'),
        ],
        packets: [packet('upload', 'request'), packet('put', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The server stores the file as an object in a bucket, addressed by a URI-style key. The key shown is an illustrative example.',
      },
    },
    {
      id: 'split-metadata', short: 'Split metadata', kind: 'technique',
      title: 'Keep metadata in your database, bytes in the store',
      body: [
        'Your app still needs to know about each file. That information (name, size, owner, the object’s URL) goes in your own **metadata database**.',
        'The book’s S3-like design also separates metadata from bytes. Its metadata store maps names to object IDs, and its data store holds the bytes. Azure Storage, for instance, keeps an index of every file with a pointer to its data. Keeping the two apart lets each be built and tuned on its own.',
        'In the book’s video design, uploading the file and updating its metadata even run in parallel.',
      ],
      facts: ['f14', 'f15', 'f24'],
      callouts: [], whatChanged: ['The metadata DB stores a pointer to each object.'], metrics: [],
      scene: {
        nodes: [user, api, { ...meta, state: 'active', badge: 'photo.jpg → object URL' }, { ...store, state: 'active' }],
        edges: [
          edge('upload', 'user', 'api', 'Upload photo.jpg'),
          edge('put', 'api', 'store', 'Bytes'),
          edge('meta-write', 'api', 'meta', 'Name, size, owner, URL'),
        ],
        packets: [packet('upload', 'request'), packet('put', 'request', { delayMs: 900 }), packet('meta-write', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The server writes the bytes to the object store and the file’s metadata to its own database.',
      },
    },
    {
      id: 'durability', short: 'Copies everywhere', kind: 'technique',
      title: 'Durability comes from copies you don’t manage',
      body: [
        'Inside the store, data is copied for you. In Azure Storage’s stream layer, writes to extents are replicated synchronously along a chain of storage servers. S3 can also replicate to other regions, keeping redundant copies that guard against data loss.',
        'A storage class such as S3 Standard-Infrequent Access is designed for eleven nines of object durability.',
      ],
      facts: ['f16', 'f17', 'f23'],
      callouts: [], whatChanged: ['+ Copies in a second region'],
      metrics: [
        { id: 'durability', label: 'Designed durability', value: '99.999999999%', illustrative: false, facts: ['f23'] },
        { id: 'availability', label: 'Designed availability', value: '99.9%', illustrative: false, facts: ['f23'] },
      ],
      scene: {
        nodes: [
          api,
          { ...store, label: 'Object store', sub: 'region A', x: 10, y: 2, state: 'active' },
          { id: 'replica', kind: 'storage', label: 'Object store', sub: 'region B', x: 10, y: 7, state: 'new' },
        ],
        edges: [
          edge('put', 'api', 'store', 'Upload photo.jpg'),
          edge('replicate', 'store', 'replica', 'Cross-region copy', { style: 'replication' }),
        ],
        packets: [packet('put', 'request'), packet('replicate', 'replication', { delayMs: 900 })],
        legend: ['request', 'replication'],
        caption: 'The object store keeps a copy of the file in a second region.',
      },
    },
    {
      id: 'presigned', short: 'Pre-signed URL', kind: 'technique',
      title: 'Let the client upload directly with a pre-signed URL',
      body: [
        'You don’t want just anyone writing into your bucket. Only authorized users should upload, and only to the right location.',
        'So the client first asks the API server for a **pre-signed URL**. That URL grants access to exactly the object named in it. The client then uploads the file **straight to the object store** with it.',
        'A handy picture is a **valet key** (our analogy, not the book’s): the URL grants access to the object named in it. S3 calls it a pre-signed URL; Azure calls the same feature a **Shared Access Signature**.',
      ],
      facts: ['f18', 'f19', 'f20'],
      callouts: [{
        kind: 'good-to-know', title: 'Check your sources',
        body: 'The book covers pre-signed URLs for uploads. Details such as how long a URL stays valid are not covered here, so check your provider’s docs.',
        facts: ['f19'],
      }],
      whatChanged: ['The API server hands out permission; the file goes directly to the store.'], metrics: [],
      scene: {
        nodes: [user, api, meta, { ...store, state: 'active' }],
        edges: [
          edge('ask-url', 'user', 'api', '1. May I upload photo.jpg?'),
          edge('give-url', 'api', 'user', '2. Pre-signed URL', { style: 'response' }),
          edge('direct-put', 'user', 'store', '3. Upload with signed URL'),
        ],
        packets: [
          packet('ask-url', 'request'),
          packet('give-url', 'response', { delayMs: 900 }),
          packet('direct-put', 'request', { delayMs: 1800, durationMs: 1400 }),
        ],
        legend: ['request', 'response'],
        caption: 'The client gets a pre-signed URL from the API server, then uploads the file directly to the object store.',
      },
    },
    {
      id: 'serve', short: 'Serve via CDN', kind: 'technique',
      title: 'Reads go through a CDN pointed at the store',
      body: [
        'Object data is usually written once and read many times. One study at LinkedIn found 95% of requests were reads.',
        'A file in the store can be made readable to anyone with its URL. So you can point a CDN straight at it and stop serving static files from your own servers at all.',
      ],
      facts: ['f11', 'f21'],
      callouts: [{
        kind: 'warning', body: 'A public-by-URL object is readable by anyone who learns the URL. Use it for content meant to be public.',
        facts: ['f21'],
      }],
      whatChanged: ['+ CDN in front of the object store'],
      metrics: [{ id: 'reads', label: 'Read share (LinkedIn)', value: '95%', illustrative: false, facts: ['f11'] }],
      scene: {
        nodes: [
          { id: 'viewer', kind: 'client', label: 'Viewer', x: 1, y: 2, state: 'active' },
          { id: 'cdn', kind: 'cdn', label: 'CDN', x: 5, y: 2, state: 'new' },
          { ...store, x: 10, y: 2, state: 'active' },
          { ...api, x: 5, y: 6, state: 'dimmed', sub: 'not in the read path' },
        ],
        edges: [
          edge('get', 'viewer', 'cdn', 'GET photo.jpg'),
          edge('origin', 'cdn', 'store', 'Fetch from object store'),
        ],
        packets: [
          packet('get', 'request'),
          packet('origin', 'request', { delayMs: 900 }),
          packet('origin', 'response', { reverse: true, delayMs: 1800 }),
          packet('get', 'response', { reverse: true, delayMs: 2700 }),
        ],
        legend: ['request', 'response'],
        caption: 'A viewer downloads the file from the CDN, which fetches it from the object store. The API server is not involved.',
      },
    },
    {
      id: 'tradeoffs', short: 'What you give up', kind: 'tradeoff',
      title: 'Cheap, durable, huge, but not a disk',
      body: [
        'Objects are **immutable**. You can replace or delete one, but you can’t edit a few bytes in the middle.',
        'Object storage trades speed for durability, scale and low cost. It is slower than block or file storage. A database or VM wants block storage; binary and unstructured data, and archives and backups, fit objects.',
        'Files nobody has touched for months can move to cold storage such as S3 Glacier, which is much cheaper still.',
      ],
      facts: ['f10', 'f12', 'f13', 'f22'],
      callouts: [{
        kind: 'anti-pattern', title: 'Object store as a database',
        body: 'Objects can only be replaced whole, so small, frequent in-place edits fight the model. Keep records you keep changing in a database.',
        facts: ['f10', 'f13'],
      }],
      whatChanged: ['+ Cold storage tier'], metrics: [],
      scene: {
        nodes: [
          { id: 'db-disk', kind: 'database', label: 'Database', sub: 'block storage', x: 1, y: 2, state: 'idle' },
          { ...store, x: 6, y: 2, sub: 'hot files', state: 'active' },
          { id: 'cold', kind: 'storage', label: 'Cold storage', sub: 'e.g. S3 Glacier', x: 11, y: 2, state: 'new' },
          { id: 'edit', kind: 'note', label: 'Edit bytes in place ✕', sub: 'replace the whole object instead', x: 6, y: 6, state: 'failed' },
        ],
        edges: [edge('archive', 'store', 'cold', 'Untouched for months', { style: 'async' })],
        packets: [packet('archive', 'async', { durationMs: 1400 })],
        legend: ['async'],
        caption: 'Databases stay on block storage. Files that have gone unused for months can move to cheaper cold storage. Objects cannot be edited in place.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap',
      title: 'Metadata in your DB, bytes in the bucket',
      body: [
        'Local disks fill up and fail. A managed object store holds the bytes durably as immutable objects under keys.',
        'Your database keeps the metadata. Clients upload directly with a pre-signed URL, and a CDN serves the reads.',
      ],
      facts: ['f3', 'f5', 'f6', 'f8', 'f9', 'f10', 'f14', 'f19', 'f21', 'f24'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { ...user, y: 2 },
          { ...api, y: 2 },
          { ...meta, y: 6, state: 'active' },
          { ...store, y: 2, state: 'active' },
          { id: 'cdn', kind: 'cdn', label: 'CDN', x: 10, y: 6, state: 'active' },
        ],
        edges: [
          edge('ask-url', 'user', 'api', 'Get pre-signed URL'),
          edge('meta-write', 'api', 'meta', 'Metadata'),
          edge('direct-put', 'user', 'store', 'Upload bytes'),
          edge('origin', 'cdn', 'store', 'Fetch from object store', { style: 'response' }),
        ],
        packets: [
          packet('ask-url', 'request'),
          packet('ask-url', 'response', { reverse: true, delayMs: 900 }),
          packet('meta-write', 'request', { delayMs: 1800 }),
          packet('direct-put', 'request', { delayMs: 1800, durationMs: 1400 }),
        ],
        legend: ['request', 'response'],
        caption: 'The client gets a pre-signed URL, uploads straight to the object store, the API server records metadata, and the CDN serves the file.',
      },
    },
  ],
  wwh: {
    why: [
      'A server’s local disks run out of space and can lose files when a machine fails.',
      'Building scalable, durable storage yourself is extremely complex and costly.',
    ],
    when: [
      'Storing large static or unstructured files such as images, videos and backups.',
      'Data written once and read many times, which you can serve through a CDN.',
    ],
    whenNot: [
      'Data you update in place in small pieces; objects can only be replaced whole.',
      'Workloads that need block-level speed, such as databases or virtual machines.',
    ],
    how: [
      'Put file bytes in a bucket as objects addressed by key; keep metadata in your own database.',
      'Let clients upload directly with a pre-signed URL issued by your API.',
      'Make public files readable by URL and put a CDN in front of the store.',
    ],
    tradeoffs: [
      'Durability, scale and low cost in exchange for lower performance than block or file storage.',
      'Immutable objects: changes mean writing a new version.',
      'Cold tiers cost less for data nobody reads.',
    ],
    facts: ['f2', 'f3', 'f4', 'f5', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f19', 'f21', 'f22', 'f24'],
  },
  quiz: [
    {
      q: 'In the pre-signed upload flow, where do the file’s bytes go?',
      options: [
        'Through the API server, which forwards them to the store',
        'Straight from the client to the object store, using the signed URL',
        'Into the metadata database first',
      ],
      answer: 1,
      explain: 'The client fetches a pre-signed URL from the API servers, then uploads the file itself using that URL.',
      facts: ['f19'],
    },
    {
      q: 'You need to change 10 bytes in the middle of a stored object. What does object storage allow?',
      options: [
        'Edit the bytes in place',
        'Append a diff to the object',
        'Replace the whole object with a new version',
      ],
      answer: 2,
      explain: 'Objects are immutable. You can delete or fully replace them, but not make incremental changes.',
      facts: ['f10'],
    },
    {
      q: 'Which workload fits block storage better than object storage?',
      options: ['A database engine', 'User-uploaded videos', 'Nightly backups'],
      answer: 0,
      explain: 'Block storage suits databases and VMs; object storage suits binary and unstructured data.',
      facts: ['f12', 'f13'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In the book's single-server file service, one web server handles uploads and downloads, a MySQL database tracks metadata, and uploaded files are stored in a directory called drive/ on the server with 1 TB of space.", cite: "SDI1 p.248" },
    { id: 'f2', claim: "As more files are uploaded, the single server runs low (only 10 MB left), users can no longer upload, and the first fix that comes to mind is sharding the files across several storage servers by user_id. After sharding, uploads can resume.", cite: "SDI1 pp.249–250" },
    { id: 'f3', claim: "Even after sharding, the team still worries about losing data if a storage server goes down, which leads them to look at Amazon S3.", cite: "SDI1 p.250" },
    { id: 'f4', claim: "Building scalable blob storage is extremely complex and costly; even large companies such as Netflix lean on cloud services instead of building everything themselves.", cite: "SDI1 p.223" },
    { id: 'f5', claim: "A server's local disks can hold only so many images and videos; a managed file store such as AWS S3 or Azure Blob Storage can store large static files instead.", cite: "UDS p.181" },
    { id: 'f6', claim: "Managed file stores are scalable, highly available, and offer strong durability guarantees.", cite: "UDS p.181" },
    { id: 'f7', claim: "Object storage stores data as objects in a flat structure with no directory hierarchy, usually accessed through a RESTful API.", cite: "SDI2 p.25 (ch25 S3-like Object Storage)" },
    { id: 'f8', claim: "In the book's S3-like design, a bucket is a logical container for objects with a globally unique name; an object holds its data (payload) plus metadata, a set of name-value pairs describing it.", cite: "SDI2 p.25 (ch25 S3-like Object Storage)" },
    { id: 'f9', claim: "Each bucket and object is identified by a URI. In the book's S3-like API, HTTP PUT uploads object data and HTTP GET retrieves it using the object URI. The URI is the key and the object data is the value.", cite: "SDI2 p.25 (ch25 S3-like Object Storage)" },
    { id: 'f10', claim: "Objects are immutable: you can delete one or replace it entirely with a new version, but you cannot make incremental changes to it.", cite: "SDI2 p.25 (ch25 S3-like Object Storage)" },
    { id: 'f11', claim: "Object data is typically written once and read many times; research at LinkedIn found 95% of requests were reads.", cite: "SDI2 p.25 (ch25 S3-like Object Storage)" },
    { id: 'f12', claim: "Object storage deliberately gives up performance for high durability, vast scale and low cost; it targets relatively cold data, is mainly used for archival and backup, and is relatively slow compared with block and file storage.", cite: "SDI2 p.25 (ch25 S3-like Object Storage)" },
    { id: 'f13', claim: "Block storage suits virtual machines and high-performance applications such as databases; object storage suits binary and unstructured data.", cite: "SDI2 p.25 (ch25 S3-like Object Storage)" },
    { id: 'f14', claim: "The design separates a metadata store (mutable data, mapping object names to IDs) from a data store (immutable object data), so the two can be built and optimized independently.", cite: "SDI2 p.25 (ch25 S3-like Object Storage)" },
    { id: 'f15', claim: "In Azure Storage, the partition layer keeps an index of all files with their metadata and a pointer to where the data lives in the stream layer.", cite: "UDS p.184" },
    { id: 'f16', claim: "In Azure Storage's stream layer, writes to extents are replicated synchronously across storage servers using chain replication.", cite: "UDS p.183" },
    { id: 'f17', claim: "Amazon S3 supports same-region and cross-region replication; storing redundant copies in several regions guards against data loss and keeps files available.", cite: "SDI1 p.250" },
    { id: 'f18', claim: "Pre-signed URLs help make sure only authorized users upload, and only to the right location.", cite: "SDI1 p.238" },
    { id: 'f19', claim: "In the pre-signed upload flow, the client asks the API servers for a pre-signed URL that grants access to the object named in the URL, then uploads the file directly with that URL.", cite: "SDI1 p.239" },
    { id: 'f20', claim: "\"Pre-signed URL\" is the Amazon S3 term; Azure Blob Storage offers the same feature under the name \"Shared Access Signature\".", cite: "SDI1 p.239" },
    { id: 'f21', claim: "A file in a managed store can be made readable by anyone who knows its URL, so a CDN can point straight at it, offloading both storing and serving static files.", cite: "UDS p.181" },
    { id: 'f22', claim: "Cold storage such as Amazon S3 Glacier is much cheaper than S3 and suits data that has not been touched for months or years.", cite: "SDI1 p.260" },
    { id: 'f23', claim: "The S3 Standard-Infrequent Access storage class is designed for 99.999999999% durability of objects and 99.9% availability.", cite: "SDI2 p.25 (ch25 S3-like Object Storage)" },
    { id: 'f24', claim: "In the video upload design, uploading the actual file and updating its metadata (URL, size, format, user info) run as two processes in parallel, with metadata kept in a separate metadata database.", cite: "SDI1 pp.224–225" },
  ],
}

export default lesson
