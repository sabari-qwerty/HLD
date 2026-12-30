import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

// Scenario: a web crawler's "URL Seen?" check (SDI1 ch9), then counting in a stream.
const crawler: DNode = { id: 'crawler', kind: 'worker', label: 'Crawler', x: 1, y: 4, state: 'active' }
const seen: DNode = { id: 'seen', kind: 'database', label: 'URL store', sub: 'visited or queued URLs', x: 10, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label: id, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 27,
  slug: 'bloom-filters-sketches',
  title: 'Probabilistic structures: Bloom filter, HyperLogLog, count-min sketch',
  summary: 'Answer “have I seen this?”, “how many distinct?” and “how often?” with a tiny fraction of the memory, in exchange for a small, known error.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['storage-engines'],
  learn: [
    'Explain what a Bloom filter can and cannot promise',
    'Add and test an item in a Bloom filter',
    'Estimate distinct counts with HyperLogLog',
    'Estimate event frequencies with a count-min sketch',
    'Decide when an approximate answer is good enough',
  ],
  steps: [
    {
      id: 'url-seen', short: 'Seen this URL?', kind: 'problem', title: 'A crawler must skip pages it already has',
      body: [
        'A web crawler finds new links on every page. Before it adds a link to its to-do list, it asks: “Have I seen this URL before?”',
        'Without that check it adds the same URLs again and again. That raises server load and can trap it in infinite loops.',
      ],
      facts: ['f1'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [crawler, { id: 'frontier', kind: 'queue', label: 'To-do list', sub: 'URL frontier', x: 6, y: 1, state: 'idle' }, seen],
        edges: [edge('seen /about?', 'crawler', 'seen'), edge('add if new', 'crawler', 'frontier', { style: 'async', active: false })],
        packets: [packet('seen /about?', 'request')],
        legend: ['request', 'async'],
        caption: 'For each link, the crawler asks whether it has seen the URL before adding it to the frontier.',
      },
    },
    {
      id: 'ask-db', short: 'Ask the database', kind: 'naive', title: 'Look every URL up in the database',
      body: [
        'One possible crawler design keeps an exact record of visited and queued URLs and queries it for every new link.',
        'It gives exact answers. But a database query for every single check is expensive.',
      ],
      facts: ['f1', 'f3'],
      callouts: [], whatChanged: ['+ One database query per link'], metrics: [],
      scene: {
        nodes: [crawler, { ...seen, state: 'active' }],
        edges: [edge('SELECT url = ?', 'crawler', 'seen')],
        packets: [packet('SELECT url = ?', 'request', { count: 4, durationMs: 800 })],
        legend: ['request'],
        caption: 'The crawler sends one database query for every link it finds.',
      },
    },
    {
      id: 'too-costly', short: 'Lookups pile up', kind: 'break', title: 'Exact answers cost too much',
      body: [
        'Every link the crawler finds means another query, so the cost grows with the crawl.',
        'An exact in-memory hash table would need an entry for each URL it tracks.',
      ],
      facts: ['f2', 'f3', 'f6'],
      callouts: [], whatChanged: ['The URL store slows the whole crawl.'], metrics: [],
      scene: {
        nodes: [{ ...crawler, state: 'slow', badge: 'waiting on checks' }, { ...seen, state: 'failed', badge: 'one query per link' }],
        edges: [edge('SELECT url = ?', 'crawler', 'seen', { style: 'error' })],
        packets: [packet('SELECT url = ?', 'request', { count: 6, durationMs: 1600 })],
        legend: ['request', 'error'],
        caption: 'A query for every link loads the URL store and the crawler waits.',
      },
    },
    {
      id: 'bloom-add', short: 'Bloom filter: add', kind: 'technique', title: 'Set a few bits for each URL',
      body: [
        'A **Bloom filter** is an array of *m* bits, all 0, plus *k* hash functions.',
        'To add a URL, hash it *k* times and set those *k* bits to 1. The filter stores bits, not URLs, so it stays small.',
      ],
      facts: ['f4', 'f7'],
      callouts: [], whatChanged: ['+ Bloom filter in memory'], metrics: [],
      scene: {
        nodes: [
          { id: 'url', kind: 'note', label: '/about', x: 1, y: 4, state: 'active' },
          { id: 'h', kind: 'service', label: 'k = 3 hashes', x: 5, y: 4, state: 'active', tag: 'illustrative k' },
          { id: 'bits', kind: 'cache', label: 'Bit array', sub: '0 1 0 0 1 0 1 0', x: 10, y: 4, state: 'new', badge: 'set bits 2, 5, 7' },
        ],
        edges: [edge('hash', 'url', 'h'), edge('set 3 bits', 'h', 'bits')],
        packets: [packet('hash', 'request'), packet('set 3 bits', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'A URL is hashed three times and the three matching bits are set to 1. The bit positions are illustrative.',
      },
    },
    {
      id: 'bloom-test', short: 'Bloom filter: test', kind: 'technique', title: '“Definitely not” or “maybe”',
      body: [
        'To test a URL, check its *k* bits. If any bit is 0, the URL was **definitely never added**. If all are 1, it was **maybe** added.',
        'In this crawler design, a “definitely not” result skips the database. A “maybe” triggers an exact lookup.',
      ],
      facts: ['f2', 'f5', 'f8', 'f9'],
      callouts: [{ kind: 'key-idea', body: 'A Bloom filter can give **false positives**, never false negatives. A “no” is always true.', facts: ['f5'] }],
      whatChanged: ['Database checks only on “maybe”.'], metrics: [],
      scene: {
        nodes: [
          crawler,
          { id: 'bits', kind: 'cache', label: 'Bloom filter', sub: 'in memory', x: 5, y: 4, state: 'active' },
          { ...seen, state: 'idle' },
        ],
        edges: [edge('test /new-page', 'crawler', 'bits'), edge('only on “maybe”', 'bits', 'seen', { style: 'async' })],
        packets: [packet('test /new-page', 'request'), packet('test /new-page', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response', 'async'],
        caption: 'The crawler tests a link against the in-memory filter and gets a quick “definitely not seen” answer.',
      },
    },
    {
      id: 'bloom-cost', short: 'False positives', kind: 'tradeoff', title: 'Small memory, small error, no deletes',
      body: [
        'Fewer than 10 bits per expected item can target about a 1% false-positive rate when the filter and its hash count are sized for that population.',
        'As more distinct items fill a fixed-size filter, its false-positive rate rises. You also can’t remove an item from a simple filter. A counting variant exists for that.',
      ],
      facts: ['f9', 'f10'],
      callouts: [{ kind: 'good-to-know', title: 'Inside databases', body: 'LSM-tree stores like LevelDB keep Bloom filters, so a lookup for a missing key skips many unnecessary disk reads.', facts: ['f11', 'f12'] }],
      whatChanged: [],
      metrics: [
        { id: 'bits', label: 'Bits per item', value: '< 10', illustrative: false, facts: ['f9'] },
        { id: 'fp', label: 'Target false-positive rate', value: '1%', illustrative: false, facts: ['f9'], emphasis: true },
      ],
      scene: {
        nodes: [
          crawler,
          { id: 'bits', kind: 'cache', label: 'Bloom filter', sub: 'all tested bits set', x: 5, y: 4, state: 'slow', badge: 'maybe' },
          { ...seen, state: 'active', badge: 'not there: false positive' },
        ],
        edges: [edge('test /rare', 'crawler', 'bits'), edge('confirm', 'bits', 'seen')],
        packets: [packet('test /rare', 'request'), packet('confirm', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'A URL that was never added gets a “maybe”, so the crawler checks the store and finds it is new.',
      },
    },
    {
      id: 'hll', short: 'HyperLogLog', kind: 'technique', title: 'How many distinct visitors? HyperLogLog',
      body: [
        'A new question, from a site’s analytics: how many distinct visitors came today? An exact count needs memory for every distinct visitor.',
        '**HyperLogLog** hashes each visitor ID and tracks the longest run of leading zeros in each register. The intuition is that a run of *n* zeros suggests about 2^*n* distinct values. HyperLogLog combines the register estimates with a harmonic mean to reduce variance.',
      ],
      facts: ['f13', 'f15'],
      callouts: [{ kind: 'good-to-know', body: 'Compatible HyperLogLog sketches can be **merged** to estimate the number of distinct visitors across servers.', facts: ['f16'] }],
      whatChanged: ['+ HyperLogLog registers'],
      metrics: [
        { id: 'mem', label: 'Memory', value: '1.5 kB', illustrative: false, facts: ['f14'] },
        { id: 'err', label: 'Typical standard error', value: '2%', illustrative: false, facts: ['f14'], emphasis: true },
      ],
      scene: {
        nodes: [
          { id: 'events', kind: 'topic', label: 'Visit events', x: 1, y: 4, state: 'active' },
          { id: 'hll', kind: 'cache', label: 'HyperLogLog', sub: 'registers', x: 6, y: 4, state: 'new' },
          { id: 'count', kind: 'note', label: '≈ distinct visitors', x: 10, y: 4, state: 'active' },
        ],
        edges: [edge('hash each ID', 'events', 'hll'), edge('estimate', 'hll', 'count')],
        packets: [packet('hash each ID', 'request', { count: 3, durationMs: 700 }), packet('estimate', 'response', { delayMs: 1200 })],
        legend: ['request', 'response'],
        caption: 'Visit events are hashed into HyperLogLog registers, which give an estimate of distinct visitors.',
      },
    },
    {
      id: 'cms', short: 'Count-min sketch', kind: 'technique', title: 'How often? Count-min sketch',
      body: [
        'Next: how often each URL is requested. A **count-min sketch** is a small grid with *d* rows, each with its own hash function. Each event adds 1 to one cell in every row.',
        'To read a count, take the **smallest** of the item’s cells. Collisions can only add, so the estimate is never too low.',
      ],
      facts: ['f17', 'f18', 'f19'],
      callouts: [{ kind: 'good-to-know', body: 'Servers can count locally and merge later by adding corresponding counters, provided their sketches use the same dimensions and row hash functions.', facts: ['f20'] }],
      whatChanged: ['+ Count-min sketch'], metrics: [],
      scene: {
        nodes: [
          { id: 'events', kind: 'topic', label: 'Request events', x: 1, y: 4, state: 'active' },
          { id: 'r1', kind: 'cache', label: 'Row 1', sub: '/home: 41', x: 6, y: 1, state: 'active' },
          { id: 'r2', kind: 'cache', label: 'Row 2', sub: '/home: 38', x: 6, y: 4, state: 'active' },
          { id: 'r3', kind: 'cache', label: 'Row 3', sub: '/home: 44', x: 6, y: 7, state: 'active' },
          { id: 'min', kind: 'note', label: 'min = 38', tag: 'illustrative counts', x: 10, y: 4, state: 'new' },
        ],
        edges: [
          edge('+1', 'events', 'r1'), edge('+1 ', 'events', 'r2'), edge('+1  ', 'events', 'r3'),
          edge('read', 'r2', 'min', { style: 'response' }),
        ],
        packets: [packet('+1', 'request'), packet('+1 ', 'request'), packet('+1  ', 'request'), packet('read', 'response', { delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'Each event increments one cell per row; the estimate is the smallest of those cells.',
      },
    },
    {
      id: 'when-exact', short: 'When to be exact', kind: 'tradeoff', title: 'Approximate is a choice, not a rule',
      body: [
        'Stream analytics sometimes use probabilistic structures to reduce memory use.',
        'But streams don’t have to be approximate. Pick a sketch only when an approximate answer is good enough, like a “maybe seen” filter in front of a store. When the answer must be exact, use an exact method.',
      ],
      facts: ['f5', 'f8', 'f21', 'f22'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'sketch', kind: 'cache', label: 'Sketches', sub: 'small, approximate', x: 2, y: 4, state: 'active' },
          { id: 'exact', kind: 'database', label: 'Exact store', sub: 'large, exact', x: 9, y: 4, state: 'active' },
        ],
        edges: [],
        packets: [],
        legend: ['request'],
        caption: 'Approximate sketches sit beside an exact store; each fits different questions.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Three questions, three small structures',
      body: [
        'Bloom filter: “have I seen it?”, with false positives but no false negatives. HyperLogLog: “how many distinct?” in kilobytes. Count-min sketch: “how often?”, never undercounting. Each saves memory by allowing a particular kind of error.',
      ],
      facts: ['f5', 'f13', 'f14', 'f17', 'f19', 'f21'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'bloom', kind: 'cache', label: 'Bloom filter', sub: 'seen?', x: 1, y: 4, state: 'active' },
          { id: 'hll', kind: 'cache', label: 'HyperLogLog', sub: 'how many?', x: 6, y: 4, state: 'active' },
          { id: 'cms', kind: 'cache', label: 'Count-min', sub: 'how often?', x: 11, y: 4, state: 'active' },
        ],
        edges: [],
        packets: [],
        legend: ['request'],
        caption: 'The three probabilistic structures side by side with the question each answers.',
      },
    },
  ],
  wwh: {
    why: ['Exact membership checks can require a large in-memory table or a database lookup. Exact distinct counts and exact per-event frequencies can also require more memory than their sketches.'],
    when: [
      'Use a Bloom filter to skip expensive lookups for items that are definitely absent, such as a crawler’s seen URLs or missing keys in an LSM-tree.',
      'In stream analytics, use HyperLogLog for approximate distinct counts or count-min sketches for approximate event frequencies when the estimate is precise enough for the decision.',
    ],
    whenNot: ['Avoid them when the answer must be exact; stream processing can be exact too.', 'A simple Bloom filter cannot delete items.'],
    how: [
      'Bloom filter: hash each item k times into a bit array; any 0 bit means definitely absent.',
      'HyperLogLog: track the longest run of leading zeros in hashed values across registers and combine them.',
      'Count-min sketch: increment one counter per row and read the minimum.',
    ],
    tradeoffs: [
      'False positives rise as a Bloom filter fills.',
      'Count-min estimates can overcount but never undercount.',
    ],
    facts: ['f3', 'f5', 'f7', 'f8', 'f10', 'f12', 'f13', 'f15', 'f18', 'f19', 'f21', 'f22', 'f1', 'f2', 'f6', 'f17'],
  },
  quiz: [
    {
      q: 'A Bloom filter says a URL is not in the set. How sure can you be?',
      options: ['Certain: false negatives cannot happen', 'Fairly sure, about 99%', 'Not at all; you must check the database'],
      answer: 0,
      explain: 'A 0 bit means the item was never added. Only “maybe” answers can be wrong.',
      facts: ['f5', 'f8'],
    },
    {
      q: 'Which structure estimates the number of distinct visitors in about 1.5 kB?',
      options: ['Bloom filter', 'HyperLogLog', 'Count-min sketch'],
      answer: 1,
      explain: 'The cited HyperLogLog example estimates cardinalities above a billion with a typical standard error of 2% using 1.5 kB.',
      facts: ['f14'],
    },
    {
      q: 'A count-min sketch reports 38 requests for /home. What do you know about the true count?',
      options: ['It could be higher than 38', 'It is exactly 38', 'It is 38 or less'],
      answer: 2,
      explain: 'Collisions only add, so the true count is never higher than the estimate.',
      facts: ['f19'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A web crawler's \"URL Seen?\" component tracks URLs already visited or already in the frontier, so the same URL is not added many times, which could raise server load and cause infinite loops.", cite: "SDI1 p.138" },
    { id: 'f2', claim: "A Bloom filter or a hash table is a common way to implement the \"URL Seen?\" component.", cite: "SDI1 p.138" },
    { id: 'f3', claim: "In a URL shortener, querying the database for every request to check whether a short URL already exists is expensive, and a Bloom filter can improve performance.", cite: "SDI1 p.126" },
    { id: 'f4', claim: "A Bloom filter is a space-efficient probabilistic technique for testing whether an element is a member of a set.", cite: "SDI1 p.126" },
    { id: 'f5', claim: "A Bloom filter query returns either \"possibly in set\" or \"definitely not in set\": false positives are possible, false negatives are not.", cite: "Wikipedia: Bloom filter (lead)" },
    { id: 'f6', claim: "Bloom proposed the technique for cases where error-free hashing would need an impractically large amount of memory.", cite: "Wikipedia: Bloom filter (lead)" },
    { id: 'f7', claim: "An empty Bloom filter is an array of m bits set to 0 with k hash functions; adding an element hashes it with all k functions and sets those k bits to 1.", cite: "Wikipedia: Bloom filter § Algorithm description" },
    { id: 'f8', claim: "To test an element, check its k bit positions: if any bit is 0 the element is definitely not in the set; if all are 1 it is either in the set or a false positive.", cite: "Wikipedia: Bloom filter § Algorithm description" },
    { id: 'f9', claim: "A Bloom filter sized for its expected item count and using a suitable number of hash functions can target about a 1% false-positive rate with fewer than 10 bits per item.", cite: "Wikipedia: Bloom filter § Optimal number of hash functions" },
    { id: 'f10', claim: "Elements cannot be removed from a simple Bloom filter (a counting variant addresses this), and the more items are added, the higher the probability of false positives.", cite: "Wikipedia: Bloom filter (lead)" },
    { id: 'f11', claim: "In a key-value store's read path, when the key is not in memory, the system checks a Bloom filter to find which SSTables might contain the key.", cite: "SDI1 pp.106–107" },
    { id: 'f12', claim: "LevelDB keeps Bloom filters so that lookups of keys that do not exist skip many unnecessary disk reads.", cite: "DDIA p.99" },
    { id: 'f13', claim: "Counting distinct elements exactly needs memory proportional to the number of distinct elements, while probabilistic estimators such as HyperLogLog use far less memory but only approximate the count.", cite: "Wikipedia: HyperLogLog (lead)" },
    { id: 'f14', claim: "HyperLogLog can estimate more than 10^9 distinct elements with a typical standard error of 2% using 1.5 kB of memory.", cite: "Wikipedia: HyperLogLog (lead)" },
    { id: 'f15', claim: "HyperLogLog hashes each element and estimates the count from the maximum number of leading zeros seen (a maximum of n suggests about 2^n distinct elements); it splits elements into many subsets (registers) and combines them with a harmonic mean to reduce variance.", cite: "Wikipedia: HyperLogLog § Algorithm" },
    { id: 'f16', claim: "HyperLogLog supports add, count, and merge. Merging compatible sketches combines their corresponding registers to estimate the number of distinct items in the union.", cite: "Wikipedia: HyperLogLog § Operations" },
    { id: 'f17', claim: "A count-min sketch is a frequency table for events in a stream that uses sub-linear space, at the cost of overcounting some events because of hash collisions.", cite: "Wikipedia: Count–min sketch (lead)" },
    { id: 'f18', claim: "A count-min sketch is a two-dimensional array of d rows and w columns with one hash function per row; each new event increments one counter in every row.", cite: "Wikipedia: Count–min sketch § Data structure" },
    { id: 'f19', claim: "A count-min sketch estimates an event's count as the smallest of its counters across the rows, and that estimate is never lower than the true count.", cite: "Wikipedia: Count–min sketch § Point Query" },
    { id: 'f20', claim: "Count-min sketches with the same dimensions and corresponding row hash functions can be summed cell by cell to sketch the combined stream.", cite: "Wikipedia: Count–min sketch §§ Data structure, Merging Streams" },
    { id: 'f21', claim: "Stream analytics systems sometimes use probabilistic algorithms such as Bloom filters and HyperLogLog, which give approximate results but need significantly less memory than exact algorithms.", cite: "DDIA p.472" },
    { id: 'f22', claim: "Stream processing is not inherently approximate; using approximation algorithms is a choice.", cite: "DDIA p.473" },
  ],
}

export default lesson
