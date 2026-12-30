import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

// Scenario: a video site stores a play counter per video (the DDIA p.93 example).
const app: DNode = { id: 'app', kind: 'server', label: 'Video app', x: 1, y: 4, state: 'active' }
const log: DNode = { id: 'log', kind: 'storage', label: 'Data file', sub: 'append-only log', x: 7, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label: id, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 25,
  slug: 'storage-engines',
  title: 'Storage engines: WAL, hash index, LSM-tree/SSTable + compaction, B-tree',
  summary: 'Build a key-value store from an append-only log, then see how hash indexes, LSM-trees and B-trees make lookups fast.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['data-models'],
  learn: [
    'Explain why appending to a log is fast',
    'Index a log with an in-memory hash map',
    'Follow an LSM-tree write and read',
    'Describe how a B-tree finds and splits pages',
    'Choose between LSM-trees and B-trees',
  ],
  steps: [
    {
      id: 'play-counts', short: 'Count every play', kind: 'problem', title: 'Store a counter for every video',
      body: [
        'A video site keeps a play counter for each video. Every press of play writes a new value for that video’s key.',
        'That is a lot of writes per key. We need a store that writes fast and can still find the latest value quickly.',
      ],
      facts: ['f6'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [app, { ...log, state: 'dimmed', sub: 'storage engine?' }],
        edges: [edge('set cat-video', 'app', 'log')],
        packets: [packet('set cat-video', 'request', { count: 3 })],
        legend: ['request'],
        caption: 'The video app sends a stream of counter updates toward a storage engine that is not chosen yet.',
      },
    },
    {
      id: 'append-only', short: 'Just append', kind: 'naive', title: 'Append every write to the end of a file',
      body: [
        'The simplest store appends `key,value` to the end of one file. An update just appends a newer line, and a read takes the last line for the key.',
        'Appending to a file is generally efficient, and many databases use an append-only log internally.',
      ],
      facts: ['f1'],
      callouts: [], whatChanged: ['+ Append-only data file'], metrics: [],
      scene: {
        nodes: [app, { ...log, state: 'active', badge: 'cat: 1081 → 1082', tag: 'illustrative values' }],
        edges: [edge('append', 'app', 'log')],
        packets: [packet('append', 'request', { count: 3, durationMs: 700 })],
        legend: ['request'],
        caption: 'Each write lands at the end of the data file.',
      },
    },
    {
      id: 'full-scan', short: 'Reads scan it all', kind: 'break', title: 'Every read scans the whole file',
      body: [
        'To read a key, the store must scan the file from start to end. The lookup cost is O(n): twice the records means twice the time.',
        'The file also grows forever, because old values are never removed.',
      ],
      facts: ['f2', 'f7'],
      callouts: [], whatChanged: ['Reads slow down as the file grows.'],
      metrics: [{ id: 'cost', label: 'Lookup cost', value: 'O(n)', illustrative: false, facts: ['f2'] }],
      scene: {
        nodes: [app, { ...log, state: 'slow', badge: 'scan every line' }],
        edges: [edge('get cat-video', 'app', 'log', { style: 'error' })],
        packets: [packet('get cat-video', 'request', { durationMs: 2600 })],
        legend: ['request', 'error'],
        caption: 'A single read crawls across the whole data file before it can answer.',
      },
    },
    {
      id: 'hash-index', short: 'Hash index', kind: 'technique', title: 'Keep a hash map of byte offsets in memory',
      body: [
        'Keep a map in memory from every key to the byte offset of its latest value. Each append also updates the map. A read looks up the offset, seeks there, and reads one value.',
        'Bitcask, Riak’s default engine, works like this. The catch: every key must fit in RAM.',
      ],
      facts: ['f3', 'f4', 'f5'],
      callouts: [{ kind: 'key-idea', body: 'An **index** is extra data derived from the primary data. It speeds up reads, but every write now also updates the index.', facts: ['f3'] }],
      whatChanged: ['+ In-memory hash map (key → offset)'], metrics: [],
      scene: {
        nodes: [
          app,
          { id: 'hash', kind: 'cache', label: 'Hash map', sub: 'in memory', x: 5, y: 1, state: 'new', badge: 'cat → offset 64' },
          { ...log, x: 9 },
        ],
        edges: [edge('find offset', 'app', 'hash'), edge('seek 64', 'app', 'log')],
        packets: [packet('find offset', 'request'), packet('seek 64', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The app finds the byte offset in the in-memory map and reads one value from the file. The offset shown for the cat video is illustrative.',
      },
    },
    {
      id: 'compaction', short: 'Compact segments', kind: 'technique', title: 'Split the log into segments and compact them',
      body: [
        'Break the log into segments. In the background, compaction keeps only the latest value for each key and writes the result to a new file. Reads use the old segments until the new one is ready.',
        'To delete a key, append a **tombstone**. Merging then drops the older values for that key.',
      ],
      facts: ['f7', 'f8', 'f9'],
      callouts: [{ kind: 'good-to-know', body: 'Appends and merges are sequential writes, which are generally faster than random writes on both hard drives and SSDs. Files that never change also make crash recovery simpler.', facts: ['f10'] }],
      whatChanged: ['+ Background compaction', '+ Tombstones for deletes'], metrics: [],
      scene: {
        nodes: [
          { id: 'seg1', kind: 'storage', label: 'Segment 1', sub: 'many cat updates', x: 1, y: 2, state: 'dimmed' },
          { id: 'seg2', kind: 'storage', label: 'Segment 2', sub: 'more cat updates', x: 1, y: 6, state: 'dimmed' },
          { id: 'merger', kind: 'worker', label: 'Compaction', sub: 'background', x: 5, y: 4, state: 'active' },
          { id: 'merged', kind: 'storage', label: 'Merged segment', sub: 'latest value per key', x: 10, y: 4, state: 'new' },
        ],
        edges: [edge('read 1', 'seg1', 'merger'), edge('read 2', 'seg2', 'merger'), edge('write new file', 'merger', 'merged')],
        packets: [packet('read 1', 'request'), packet('read 2', 'request'), packet('write new file', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'A background worker merges two old segments into one new segment that keeps only the latest values.',
      },
    },
    {
      id: 'hash-limits', short: 'Hash map limits', kind: 'break', title: 'Too many keys, and no range queries',
      body: [
        'Now the site adds far more videos. The hash map must fit in memory, and a hash map kept on disk is hard to make fast.',
        'Asking for every key between `kitty00000` and `kitty99999` is no better: a hash map has no order, so each key needs its own lookup.',
      ],
      facts: ['f11'],
      callouts: [], whatChanged: ['The in-memory map runs out of room.'], metrics: [],
      scene: {
        nodes: [
          app,
          { id: 'hash', kind: 'cache', label: 'Hash map', sub: 'in memory', x: 5, y: 1, state: 'failed', badge: 'RAM full' },
          { ...log, x: 9 },
        ],
        edges: [
          edge('range kitty00000–kitty99999', 'app', 'hash', { style: 'error', broken: true }),
        ],
        packets: [packet('range kitty00000–kitty99999', 'request', { dropAt: 0.6 })],
        legend: ['request', 'error'],
        caption: 'The in-memory hash map is full. Even when it fits, serving a range this way requires a separate lookup for each key.',
      },
    },
    {
      id: 'lsm', short: 'Sort it: LSM-tree', kind: 'technique', title: 'Sort keys in memory, flush sorted files',
      body: [
        'Writes go into a sorted in-memory tree, the **memtable**. When it passes a few megabytes, it is written out as a sorted file, an **SSTable**.',
        'A read checks the memtable, then the newest SSTable, then older ones. Sorted files merge like mergesort, and their index can be **sparse**: one key every few kilobytes is enough.',
      ],
      facts: ['f12', 'f13', 'f14', 'f15', 'f17'],
      callouts: [{ kind: 'warning', title: 'Crash safety', body: 'Writes still in the memtable vanish in a crash. So each write is also appended to a log on disk, used only to rebuild the memtable.', facts: ['f16'] }],
      whatChanged: ['+ Memtable', '+ Sorted SSTables', '+ Recovery log'], metrics: [],
      scene: {
        nodes: [
          { ...app, y: 2 },
          { id: 'wal', kind: 'storage', label: 'Recovery log', sub: 'append-only', x: 1, y: 7, state: 'new' },
          { id: 'mem', kind: 'cache', label: 'Memtable', sub: 'sorted, in memory', x: 5, y: 2, state: 'new' },
          { id: 'sst-new', kind: 'storage', label: 'SSTable 2', sub: 'newest', x: 9, y: 1, state: 'active' },
          { id: 'sst-old', kind: 'storage', label: 'SSTable 1', sub: 'older', x: 9, y: 5, state: 'idle' },
        ],
        edges: [
          edge('write', 'app', 'mem'),
          edge('log write', 'app', 'wal'),
          edge('flush', 'mem', 'sst-new'),
          edge('then older', 'sst-new', 'sst-old', { style: 'async', active: false }),
        ],
        packets: [packet('write', 'request'), packet('log write', 'request'), packet('flush', 'request', { delayMs: 900 })],
        legend: ['request', 'async'],
        caption: 'Writes enter the memtable and the recovery log; the memtable flushes to a new SSTable on disk.',
      },
    },
    {
      id: 'btree', short: 'B-tree pages', kind: 'technique', title: 'B-trees: a tree of fixed-size pages',
      body: [
        'Most relational databases use a **B-tree** instead. It keeps keys sorted in fixed-size pages, traditionally 4 kB. The root page’s keys split the key space into ranges, and each range points to a child page.',
        'A lookup follows one reference per level down to a leaf. An update overwrites the page in place. A full page splits in two, which keeps the tree balanced.',
      ],
      facts: ['f20', 'f21', 'f22', 'f23'],
      callouts: [{ kind: 'good-to-know', body: 'An internal page can have hundreds of children, so a lookup can reach a leaf in only a few levels even in a large tree.', facts: ['f22', 'f23'] }],
      whatChanged: ['+ Root, inner and leaf pages'],
      metrics: [{ id: 'page', label: 'Traditional page size', value: '4 kB', illustrative: false, facts: ['f20'] }],
      scene: {
        nodes: [
          { id: 'root', kind: 'database', label: 'Root page', sub: '100 | 200 | 300', x: 6, y: 1, state: 'active', badge: 'find 251' },
          { id: 'inner', kind: 'database', label: 'Page 200–300', sub: '210 | 250 | 270', x: 3, y: 4, state: 'active' },
          { id: 'other', kind: 'database', label: 'Page 300–400', x: 9, y: 4, state: 'dimmed' },
          { id: 'leaf', kind: 'database', label: 'Leaf 250–270', sub: '251 = value', x: 3, y: 7, state: 'new' },
        ],
        edges: [edge('200 ≤ key < 300', 'root', 'inner'), edge('not this range', 'root', 'other', { active: false, style: 'async' }), edge('250 ≤ key < 270', 'inner', 'leaf')],
        packets: [packet('200 ≤ key < 300', 'request'), packet('250 ≤ key < 270', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'This simplified example from DDIA PDF p.100, Figure 3-6, follows key 251 through the 200–300 and 250–270 ranges to a leaf page.',
      },
    },
    {
      id: 'wal', short: 'Write-ahead log', kind: 'technique', title: 'Log the change before touching pages',
      body: [
        'A page split overwrites several pages. If the database crashes halfway, the tree can be left corrupt, with a page no parent points to.',
        'A B-tree that uses a **write-ahead log (WAL)** appends each change to the log before applying it to a page. After a crash, the WAL restores the tree to a consistent state.',
      ],
      facts: ['f24', 'f25'],
      callouts: [{ kind: 'key-idea', body: 'In this design, each piece of changed data is written at least twice, once to the WAL and once to the page. One write causing several disk writes is called **write amplification**.', facts: ['f25'] }],
      whatChanged: ['+ WAL in front of the B-tree'], metrics: [],
      scene: {
        nodes: [
          app,
          { id: 'wal', kind: 'storage', label: 'WAL', sub: 'append first', x: 5, y: 1, state: 'new' },
          { id: 'tree', kind: 'database', label: 'B-tree pages', sub: 'overwrite in place', x: 9, y: 5, state: 'active' },
        ],
        edges: [edge('1. append change', 'app', 'wal'), edge('2. update page', 'app', 'tree')],
        packets: [packet('1. append change', 'request'), packet('2. update page', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The app appends the change to the WAL first, then overwrites the B-tree page.',
      },
    },
    {
      id: 'compare', short: 'LSM vs B-tree', kind: 'tradeoff', title: 'Fast writes or predictable reads',
      body: [
        'As a rule of thumb, LSM-trees are faster for writes because they turn random writes into sequential ones. B-trees are thought to be faster for reads.',
        'Compaction can make a request wait for the disk, so LSM response times at high percentiles can spike. B-trees store each key in one place, which suits transactions that lock key ranges.',
      ],
      facts: ['f19', 'f26', 'f27', 'f28'],
      callouts: [{ kind: 'warning', body: 'Benchmarks are often inconclusive and depend on the workload. Test with your own data before you choose.', facts: ['f26', 'f29'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'lsm', kind: 'storage', label: 'LSM-tree', sub: 'sequential writes', x: 2, y: 3, state: 'active', tag: 'often faster writes' },
          { id: 'compactor', kind: 'worker', label: 'Compaction', sub: 'can delay reads', x: 2, y: 7, state: 'slow' },
          { id: 'btree', kind: 'database', label: 'B-tree', sub: 'key in one place', x: 9, y: 3, state: 'active', tag: 'often faster reads' },
        ],
        edges: [edge('competes for disk', 'compactor', 'lsm', { style: 'error' })],
        packets: [packet('competes for disk', 'error')],
        legend: ['error'],
        caption: 'An LSM-tree favors writes but compaction competes for the disk; a B-tree keeps each key in one place.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Logs, sorted files, and pages',
      body: [
        'An unindexed append-only log writes efficiently but scans for reads. An in-memory hash index can find a value with one disk seek. An LSM-tree flushes sorted SSTables and compacts them in the background. A B-tree can update fixed-size pages in place and use a WAL for recovery.',
      ],
      facts: ['f1', 'f2', 'f4', 'f5', 'f14', 'f15', 'f20', 'f23', 'f24'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'r-log', kind: 'storage', label: 'Append-only log', x: 1, y: 2, state: 'idle' },
          { id: 'r-hash', kind: 'cache', label: 'Hash index', x: 5, y: 2, state: 'idle' },
          { id: 'r-lsm', kind: 'storage', label: 'LSM-tree', x: 9, y: 2, state: 'active' },
          { id: 'r-btree', kind: 'database', label: 'B-tree + WAL', x: 9, y: 6, state: 'active' },
        ],
        edges: [edge('index it', 'r-log', 'r-hash'), edge('sort it', 'r-hash', 'r-lsm'), edge('or use pages', 'r-hash', 'r-btree', { style: 'async' })],
        packets: [packet('index it', 'request'), packet('sort it', 'request', { delayMs: 900 })],
        legend: ['request', 'async'],
        caption: 'The lesson moves from a plain log to a hash index, then to LSM-trees or B-trees.',
      },
    },
  ],
  wwh: {
    why: [
      'A plain log is fast to write but every read scans it, so lookup cost grows with the data.',
      'Indexes make reads fast, but each one must be updated on every write.',
    ],
    when: [
      'A hash index fits many writes per key with few enough keys to hold in memory.',
      'An LSM-tree fits write-heavy workloads and range scans over data much larger than memory.',
      'A B-tree fits read-heavy workloads and transactions that lock ranges of keys.',
    ],
    whenNot: [
      'Avoid a hash index when keys do not fit in RAM or you need range queries.',
      'Be careful with an LSM-tree when high-percentile response times must stay predictable during compaction.',
    ],
    how: [
      'Hash index: map each key to its byte offset; compact segments in the background.',
      'LSM-tree: buffer writes in a sorted memtable with a recovery log, flush to SSTables, merge them later.',
      'B-tree: follow key ranges from the root to a leaf page, split full pages, and log every change to a WAL first.',
    ],
    tradeoffs: [
      'Both designs rewrite data more than once: the B-tree through its WAL, the LSM-tree through compaction.',
      'Benchmarks depend on the workload, so measure with your own data.',
    ],
    facts: ['f2', 'f3', 'f6', 'f11', 'f19', 'f25', 'f26', 'f27', 'f28', 'f29', 'f4', 'f7', 'f14', 'f16', 'f21', 'f23', 'f24', 'f1', 'f8', 'f15'],
  },
  quiz: [
    {
      q: 'Why does an LSM-tree keep a separate log on disk next to the memtable?',
      options: ['To make range queries faster', 'To rebuild the memtable after a crash', 'To store the Bloom filter'],
      answer: 1,
      explain: 'Writes still in the memtable would be lost in a crash, so each write is also appended to a log that exists only to restore it.',
      facts: ['f16'],
    },
    {
      q: 'A B-tree page is full and a new key arrives. What happens?',
      options: ['The page splits into two half-full pages and the parent is updated', 'The key is appended to the end of the data file', 'The whole tree is rebuilt'],
      answer: 0,
      explain: 'Splitting the page and updating its parent keeps the tree balanced.',
      facts: ['f23'],
    },
    {
      q: 'Which limit applies to the simple in-memory hash index (Bitcask style)?',
      options: ['It cannot update existing keys', 'Every key must fit in RAM, and range queries are inefficient', 'Values must be smaller than one page'],
      answer: 1,
      explain: 'The hash map lives in memory and keeps no key order, so ranges need one lookup per key.',
      facts: ['f5', 'f11'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Appending to a file is generally efficient, and many databases use append-only logs. In the example, a newer entry for a key takes precedence over its older entries.", cite: "DDIA pp.91, 96" },
    { id: 'f2', claim: "Without an index, looking up a key means scanning the whole data file, so the cost of a lookup is O(n): doubling the records doubles the lookup time.", cite: "DDIA p.91" },
    { id: 'f3', claim: "An index is additional metadata derived from the primary data that helps locate data; it speeds up reads but usually slows down writes, because it must be updated on every write.", cite: "DDIA p.91" },
    { id: 'f4', claim: "The simplest hash index keeps an in-memory hash map from every key to the byte offset of its value in the data file, updated on every append.", cite: "DDIA p.92" },
    { id: 'f5', claim: "Bitcask, the default storage engine in Riak, works this way; all keys must fit in RAM, while a value can be loaded from disk with one seek.", cite: "DDIA p.92" },
    { id: 'f6', claim: "This design suits workloads with many writes per key and not too many distinct keys, such as a play counter for each cat video.", cite: "DDIA p.93" },
    { id: 'f7', claim: "To avoid running out of disk space, the log is broken into segments, and compaction throws away duplicate keys and keeps only the most recent update for each key.", cite: "DDIA p.93" },
    { id: 'f8', claim: "A background thread writes merged segments to a new file while the engine keeps serving requests. Reads use the old segments until the new one is ready, then switch over so the old files can be deleted.", cite: "DDIA p.93" },
    { id: 'f9', claim: "To delete a key, the engine appends a special deletion record (a tombstone) that tells the merging process to discard earlier values for that key.", cite: "DDIA p.94" },
    { id: 'f10', claim: "Sequential appends and merges are generally much faster than random writes on both hard drives and SSDs, and immutable segment files make crash recovery much simpler.", cite: "DDIA p.95" },
    { id: 'f11', claim: "A hash index has limits: the hash table must fit in memory (an on-disk hash map is difficult to make perform well), and range queries are not efficient because each key has to be looked up individually.", cite: "DDIA p.95" },
    { id: 'f12', claim: "A Sorted String Table (SSTable) is a segment whose key-value pairs are sorted by key, with each key appearing only once per merged segment; segments merge like mergesort, even when files are bigger than memory.", cite: "DDIA p.96" },
    { id: 'f13', claim: "Because an SSTable is sorted, its in-memory index can be sparse, for example one key for every few kilobytes, since a reader can jump to a nearby key and scan forward.", cite: "DDIA p.96" },
    { id: 'f14', claim: "Writes are added to an in-memory balanced tree called a memtable; when it grows beyond a threshold, typically a few megabytes, it is written to disk as a new SSTable.", cite: "DDIA p.98" },
    { id: 'f15', claim: "A read checks the memtable first, then the most recent on-disk segment, then older segments, while a background process merges segments and discards overwritten or deleted values.", cite: "DDIA p.98" },
    { id: 'f16', claim: "If the database crashes, writes still in the memtable are lost, so every write is also appended immediately to a separate log on disk that exists only to restore the memtable and is discarded once the memtable is written out.", cite: "DDIA pp.98–99" },
    { id: 'f17', claim: "This indexing structure is the Log-Structured Merge-Tree (LSM-tree), used in LevelDB and RocksDB, with similar engines in Cassandra and HBase.", cite: "DDIA p.99" },
    { id: 'f18', claim: "An LSM-tree can be slow to look up a key that does not exist, because it checks the memtable and then every segment; LevelDB keeps Bloom filters to avoid many of those disk reads.", cite: "DDIA p.99" },
    { id: 'f19', claim: "Sorted data lets an LSM-tree serve range queries efficiently, and sequential disk writes let it support remarkably high write throughput, and it keeps working well even when the dataset is much bigger than memory; LSM-trees turn random writes into sequential writes on the device.", cite: "DDIA pp.99, 104" },
    { id: 'f20', claim: "B-trees are the standard index in almost all relational databases; like SSTables they keep keys sorted, but they split the database into fixed-size pages, traditionally 4 kB, and read or write one page at a time.", cite: "DDIA p.100" },
    { id: 'f21', claim: "A B-tree lookup starts at the root page, whose keys mark the boundaries between the key ranges of its child pages, and follows references down until it reaches a leaf page.", cite: "DDIA pp.100–101" },
    { id: 'f22', claim: "An internal B-tree page can hold k separator keys and k + 1 child references. DDIA says k is typically in the hundreds.", cite: "DDIA p.100" },
    { id: 'f23', claim: "A B-tree updates a value by overwriting its page in place; when a page has no room for a new key, it splits into two half-full pages and the parent is updated, which keeps the tree balanced at O(log n) depth.", cite: "DDIA p.101" },
    { id: 'f24', claim: "A crash during a multi-page update can corrupt a B-tree. B-tree implementations commonly use an append-only write-ahead log (WAL), recording each change before applying it to a page so recovery can restore a consistent state.", cite: "DDIA p.102" },
    { id: 'f25', claim: "A B-tree writes every piece of data at least twice (once to the WAL and once to the page), while LSM-trees rewrite data during background merging; one database write causing several disk writes is called write amplification.", cite: "DDIA p.102" },
    { id: 'f26', claim: "As a rule of thumb, LSM-trees are typically faster for writes and B-trees are thought to be faster for reads, but benchmarks are often inconclusive and sensitive to the workload.", cite: "DDIA p.104" },
    { id: 'f27', claim: "Compaction can make a request wait for the disk, so response times at high percentiles in log-structured engines can be quite high, while B-trees can be more predictable.", cite: "DDIA p.104" },
    { id: 'f28', claim: "In a B-tree each key exists in exactly one place, which makes it attractive for strong transactional semantics because range locks can be attached directly to the tree.", cite: "DDIA p.104" },
    { id: 'f29', claim: "There is no quick rule for choosing between B-trees and LSM-trees, so it is worth testing with your own workload.", cite: "DDIA p.104" },
  ],
}

export default lesson
