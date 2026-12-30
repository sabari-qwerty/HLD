import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const user: DNode = { id: 'user', kind: 'client', label: 'Search box', x: 1, y: 4, state: 'active' }
const api: DNode = { id: 'api', kind: 'server', label: 'Query service', x: 4, y: 4, state: 'active' }
const db: DNode = { id: 'db', kind: 'database', label: 'Frequency table', sub: 'query, frequency', x: 9, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, label?: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

/** A small trie for the prefix "tr", adapted from Figure 13-6 and the worked "tr" example on SDI1 p.208. */
function trieNodes(withCache: boolean): DNode[] {
  return [
    { id: 't', kind: 'note', label: withCache ? 't · top: true, try' : 't', x: 5, y: 0, state: 'idle' },
    { id: 'tr', kind: 'note', label: withCache ? 'tr · top: true, try' : 'tr', x: 5, y: 3, state: 'idle' },
    { id: 'tre', kind: 'note', label: 'tree: 10', x: 1, y: 6, state: 'idle' },
    { id: 'tru', kind: 'note', label: 'true: 35', x: 5, y: 6, state: 'idle' },
    { id: 'try', kind: 'note', label: 'try: 29', x: 9, y: 6, state: 'idle' },
  ]
}

const trieEdges = (active: boolean): DEdge[] => [
  edge('t-tr', 't', 'tr', 'r', { active }),
  edge('tr-tre', 'tr', 'tre', 'ee', { active }),
  edge('tr-tru', 'tr', 'tru', 'ue', { active }),
  edge('tr-try', 'tr', 'try', 'y', { active }),
]

const lesson: Lesson = {
  num: 29,
  slug: 'tries-autocomplete',
  title: 'Tries & top-K prefix search',
  summary: 'Return the five most popular queries for each typed prefix, with a response target of 100 milliseconds.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['indexes', 'caching-patterns'],
  learn: [
    'Estimate the load autocomplete puts on a backend',
    'Store queries in a trie (prefix tree)',
    'Use a prefix-length cap and a fixed-size top-k cache for O(1) lookups',
    'Rebuild the trie offline from query logs',
    'Use historical query counts to reduce uneven load across trie shards',
  ],
  steps: [
    {
      id: 'typeahead', short: 'Suggest as you type', kind: 'problem', title: 'Suggest the top 5 queries for each prefix',
      body: [
        'As a user types into a search box, the product shows the 5 most popular queries that start with what they typed so far.',
        'In this design every keystroke sends a request. Typing "dinner" sends six: `d`, `di`, `din`, `dinn`, `dinne`, `dinner`.',
      ],
      facts: ['f1', 'f2', 'f3'],
      callouts: [{ kind: 'key-idea', body: 'Suggestions must come back within about 100 ms, or the box feels like it stutters.', facts: ['f4'] }],
      whatChanged: [],
      metrics: [
        { id: 'qps', label: 'Average QPS', value: '~24,000', illustrative: false, facts: ['f5'] },
        { id: 'budget', label: 'Latency budget', value: '100 ms', illustrative: false, facts: ['f4'] },
      ],
      scene: {
        nodes: [{ ...user, badge: 'din|' }, api, db],
        edges: [edge('q', 'user', 'api', 'q=din')],
        packets: [packet('q', 'request', { count: 3, durationMs: 600 })],
        legend: ['request'],
        caption: 'Each keystroke in the search box sends a new prefix request to the query service.',
      },
    },
    {
      id: 'sql-like', short: 'LIKE prefix%', kind: 'naive', title: 'First try: query the frequency table',
      body: [
        'Keep a table of each query and how many times it was searched. For the prefix `tw`, ask the database for rows that match `tw%`, order them by descending frequency, and keep the top 5.',
        'With a few rows this is fine: `twitter`, `twitch`, `twilight`, `twin peak`, `twitch prime`.',
      ],
      facts: ['f3', 'f6', 'f7', 'f8'],
      callouts: [], whatChanged: ['+ Frequency table', '+ SQL prefix query on each keystroke'],
      metrics: [],
      scene: {
        nodes: [user, api, { ...db, state: 'active' }],
        edges: [edge('q', 'user', 'api', 'q=tw'), edge('sql', 'api', 'db', "LIKE 'tw%' ORDER BY frequency DESC LIMIT 5")],
        packets: [packet('q', 'request'), packet('sql', 'request', { delayMs: 900 }), packet('sql', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The query service sends a LIKE prefix query to the frequency table for each keystroke.',
      },
    },
    {
      id: 'db-bottleneck', short: 'DB is the bottleneck', kind: 'break', title: 'Tens of thousands of queries a second hit one table',
      body: [
        'That SQL query is acceptable when the dataset is small. When it is large, the database becomes the bottleneck.',
        'The estimate is about 24,000 requests a second on average and about 48,000 at peak, each one a sorted prefix query against the table.',
      ],
      facts: ['f3', 'f5', 'f7', 'f8'],
      callouts: [{ kind: 'anti-pattern', body: 'Sending every keystroke to a relational table to sort by frequency does not scale.', facts: ['f8', 'f9'] }],
      whatChanged: ['The frequency table is overloaded'],
      metrics: [
        { id: 'qps', label: 'Peak QPS', value: '~48,000', illustrative: false, facts: ['f5'] },
      ],
      scene: {
        nodes: [{ ...user, state: 'slow', badge: 'stutters' }, { ...api, state: 'slow' }, { ...db, state: 'failed', badge: 'bottleneck' }],
        edges: [edge('q', 'user', 'api', 'q=twi'), edge('sql', 'api', 'db', 'sort by frequency', { style: 'error' })],
        packets: [packet('q', 'request', { count: 4, durationMs: 500 }), packet('sql', 'error', { count: 4, durationMs: 1600 })],
        legend: ['request', 'error'],
        caption: 'In this illustrative failure, sending every prefix request to the database makes it the bottleneck, and suggestions arrive late.',
      },
    },
    {
      id: 'trie', short: 'Build a trie', kind: 'technique', title: 'Store the queries in a trie (prefix tree)',
      body: [
        'A **trie** is a tree where the root is the empty string and each node adds one character. Every node is a prefix, and some nodes are whole queries.',
        'Store each query\'s frequency on its node. Here the queries `tree: 10`, `true: 35` and `try: 29` all hang below the node `tr`.',
      ],
      facts: ['f10', 'f11', 'f12', 'f13', 'f21'],
      callouts: [{ kind: 'good-to-know', body: 'The name comes from re**trie**val. It is pronounced "try".', facts: ['f10'] }],
      whatChanged: ['+ Trie with a frequency on each query node'],
      metrics: [],
      scene: {
        nodes: trieNodes(false),
        edges: trieEdges(false),
        packets: [],
        legend: ['request'],
        caption: 'The node tr has three queries below it: tree with frequency 10, true with 35 and try with 29. The diagram skips intermediate nodes on the paths to tree and true.',
      },
    },
    {
      id: 'walk', short: 'Walk then sort', kind: 'technique', title: 'Find the prefix, then search the subtree',
      body: [
        'To get the top 2 for `tr`: walk down to the node `tr` in O(p) steps, where p is the prefix length. Visit its subtree in O(v), where v is the number of nodes visited, and sort the m matching queries in O(m log m).',
        'The answer is `true: 35` and `try: 29`. It works, but it is too slow: in the worst case it has to traverse the entire trie.',
      ],
      facts: ['f13', 'f14'],
      callouts: [], whatChanged: ['Search walks the subtree below the prefix'],
      metrics: [],
      scene: {
        nodes: trieNodes(false).map((n) => (n.id === 'tr' ? { ...n, label: 'tr ← prefix' } : n)),
        edges: trieEdges(true),
        packets: [
          packet('t-tr', 'request'),
          packet('tr-tre', 'request', { delayMs: 900 }),
          packet('tr-tru', 'request', { delayMs: 900 }),
          packet('tr-try', 'request', { delayMs: 900 }),
        ],
        legend: ['request'],
        caption: 'The search walks to the prefix node tr, then visits its subtree before sorting the matching queries. The diagram skips intermediate nodes on two paths.',
      },
    },
    {
      id: 'cache-topk', short: 'Cache top k', kind: 'technique', title: 'Cache the top k queries at every node',
      body: [
        'With a fixed number of suggestions, two tweaks make the lookup O(1). First, cap the prefix length (say 50 characters). Users rarely type longer queries, so finding the prefix node takes constant time.',
        'Second, store the top k queries directly on each node. The node `be` keeps `[best: 35, bet: 29, bee: 20, be: 15, beer: 10]`, so a lookup reads one node and returns.',
      ],
      facts: ['f13', 'f15', 'f16', 'f17'],
      callouts: [{ kind: 'key-idea', title: 'Trade space for time', body: 'Copying the top k onto every node costs a lot of space, but fast responses are worth it here.', facts: ['f16'] }],
      whatChanged: ['+ Top-k list on each node'],
      metrics: [{ id: 'k', label: 'Cached per node', value: 'top 5', illustrative: false, facts: ['f16'] }],
      scene: {
        nodes: trieNodes(true),
        edges: trieEdges(false),
        packets: [],
        legend: ['request'],
        caption: 'This illustrative cache stores two results per node, using the book\'s tr frequencies. The lookup stops at the prefix node and reads its cached list.',
      },
    },
    {
      id: 'offline-build', short: 'Build offline', kind: 'technique', title: 'Rebuild the trie from logs, not on every search',
      body: [
        'Updating the trie on every query would slow down the query service. Top suggestions also change little once the trie is built.',
        'So search logs go to aggregators, and workers rebuild the trie on a schedule (weekly in the book\'s example). The trie lives in a Trie DB and a Trie Cache that keeps it in memory. A key-value store can hold it with each prefix as a key and the node\'s data as the value.',
      ],
      facts: ['f18', 'f19', 'f20'],
      callouts: [{ kind: 'good-to-know', body: 'Real-time products such as Twitter aggregate over shorter windows, because fresh suggestions matter more there.', facts: ['f19'] }],
      whatChanged: ['+ Analytics logs → aggregators → workers', '+ Trie DB and Trie Cache'],
      metrics: [],
      scene: {
        nodes: [
          { id: 'logs', kind: 'storage', label: 'Analytics logs', x: 1, y: 1, state: 'active' },
          { id: 'agg', kind: 'worker', label: 'Aggregators', x: 5, y: 1, state: 'active' },
          { id: 'workers', kind: 'worker', label: 'Workers', sub: 'rebuild weekly', x: 9, y: 1, state: 'active' },
          { id: 'triedb', kind: 'database', label: 'Trie DB', sub: 'prefix → node data', x: 9, y: 5, state: 'new' },
          { id: 'triecache', kind: 'cache', label: 'Trie Cache', x: 5, y: 5, state: 'new' },
          { ...api, x: 1, y: 5 },
        ],
        edges: [
          edge('a', 'logs', 'agg', 'raw queries', { style: 'async' }),
          edge('b', 'agg', 'workers', 'weekly counts', { style: 'async' }),
          edge('c', 'workers', 'triedb', 'new trie', { style: 'async' }),
          edge('d', 'triedb', 'triecache', 'snapshot', { style: 'async' }),
          edge('e', 'api', 'triecache', 'prefix lookup'),
        ],
        packets: [packet('a', 'async'), packet('b', 'async', { delayMs: 900 }), packet('c', 'async', { delayMs: 1800 }), packet('d', 'async', { delayMs: 2700 }), packet('e', 'request')],
        legend: ['request', 'async'],
        caption: 'Logs flow through aggregators to workers that rebuild the trie. The query service reads from the in-memory Trie Cache.',
      },
    },
    {
      id: 'shard', short: 'Shard by prefix', kind: 'technique', title: 'When one server is not enough, shard by prefix',
      body: [
        'A naive split puts `a`–`m` on one server and `n`–`z` on another. The book notes that more words start with `c` than with `x`, so a uniform alphabet split can leave some shards with more data than others.',
        'Instead, a shard map manager splits by historical data. If `s` alone has about as many queries as `u`–`z` together, give `s` its own shard and put `u`–`z` on another.',
      ],
      facts: ['f22', 'f23'],
      callouts: [], whatChanged: ['+ Shard map manager'],
      metrics: [],
      scene: {
        nodes: [
          api,
          { id: 'map', kind: 'service', label: 'Shard map', x: 4, y: 1, state: 'new' },
          { id: 's1', kind: 'shard', label: "Shard 's'", x: 9, y: 2, state: 'active' },
          { id: 's2', kind: 'shard', label: "Shard 'u'–'z'", x: 9, y: 6, state: 'active' },
        ],
        edges: [edge('m', 'api', 'map', 'where is "sy"?'), edge('r1', 'api', 's1', 'q=sy'), edge('r2', 'api', 's2', 'q=wi', { active: false })],
        packets: [packet('m', 'request'), packet('m', 'response', { reverse: true, delayMs: 900 }), packet('r1', 'request', { delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The query service asks the shard map which shard holds a prefix, then sends the lookup there.',
      },
    },
    {
      id: 'tradeoffs', short: 'What it costs', kind: 'tradeoff', title: 'Fast reads, stale and costly updates',
      body: [
        'Updating one query in place is slow: its node and every ancestor up to the root must change, because ancestors cache their children\'s top queries. So the design prefers to build a new trie and replace the old one, and updates in place only when the trie is small.',
        'So suggestions reflect the last rebuild. Unwanted suggestions are hidden by a filter layer in front of the cache, then removed from the data before the next build.',
      ],
      facts: ['f2', 'f16', 'f19', 'f24', 'f25'],
      callouts: [{ kind: 'warning', body: 'Changing `beer` from 10 to 30 touches the `beer` node and every ancestor that caches it.', facts: ['f24'] }],
      whatChanged: ['+ Filter layer in front of the Trie Cache'],
      metrics: [],
      scene: {
        nodes: [
          user,
          api,
          { id: 'filter', kind: 'gateway', label: 'Filter layer', x: 7, y: 4, state: 'new' },
          { id: 'triecache', kind: 'cache', label: 'Trie Cache', x: 10, y: 4, state: 'active' },
        ],
        edges: [edge('q', 'user', 'api', 'q=be'), edge('f', 'api', 'filter', 'top 5'), edge('c', 'filter', 'triecache', 'lookup')],
        packets: [packet('q', 'request'), packet('f', 'request', { delayMs: 900 }), packet('c', 'request', { delayMs: 1800 }), packet('f', 'response', { reverse: true, delayMs: 2700 })],
        legend: ['request', 'response'],
        caption: 'A filter layer sits in front of the Trie Cache and removes unwanted suggestions before they reach the user.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Precompute the answer for every prefix',
      body: [
        'A SQL prefix query for every typed character can make the database the bottleneck. With a prefix-length cap and a fixed number of cached suggestions per trie node, lookup takes O(1).',
        'Rebuild the trie offline from logs, keep it in memory, shard it by measured traffic, and cache suggestions in the browser.',
      ],
      facts: ['f3', 'f7', 'f8', 'f11', 'f15', 'f16', 'f17', 'f19', 'f20', 'f23', 'f26'],
      callouts: [{ kind: 'good-to-know', body: 'Google caches suggestions in the browser for 1 hour (`Cache-Control: private, max-age=3600`).', facts: ['f26'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [user, api, { id: 'triecache', kind: 'cache', label: 'Trie Cache', sub: 'top k per prefix', x: 9, y: 4, state: 'active' }],
        edges: [edge('q', 'user', 'api', 'q=tr'), edge('c', 'api', 'triecache', 'read node "tr"')],
        packets: [packet('q', 'request'), packet('c', 'request', { delayMs: 900 }), packet('c', 'response', { reverse: true, delayMs: 1800 }), packet('q', 'response', { reverse: true, delayMs: 2700 })],
        legend: ['request', 'response'],
        caption: 'On a cache hit, the query service reads the prefix entry and returns its precomputed suggestions.',
      },
    },
  ],
  wwh: {
    why: [
      'Autocomplete sends a request on every keystroke and must answer within about 100 ms. A SQL prefix query per keystroke makes the database the bottleneck.',
    ],
    when: [
      'Use it for "starts with" suggestions ranked by a precomputed score, such as query popularity.',
      'Use it when suggestions can be a little stale, so the trie can be rebuilt on a schedule.',
    ],
    whenNot: [
      'This design matches the start of a query. Mid-string matches and spelling correction need additional matching logic.',
      'Skip it when the dataset is small: a frequency table with a SQL prefix query is acceptable then.',
    ],
    how: [
      'Build a trie from aggregated query logs, with a frequency on each query node.',
      'Cap the prefix length and cache the top k queries on every node, so a lookup is one node read.',
      'Serve it from an in-memory cache, and shard by prefix using historical traffic.',
    ],
    tradeoffs: [
      'Top-k lists on every node use much more space in exchange for fast reads.',
      'Updating one query means updating every ancestor, so the design rebuilds the whole trie and accepts some staleness.',
      'Sharding by first letter can be uneven. A shard map based on historical query counts can reduce that imbalance.',
    ],
    facts: ['f2', 'f3', 'f4', 'f7', 'f8', 'f9', 'f12', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20', 'f22', 'f23', 'f24'],
  },
  quiz: [
    {
      q: 'With a fixed prefix-length cap and five cached suggestions per node, how long does a top-five lookup take?',
      options: ['O(1)', 'O(c log c), where c is the number of children', 'O(n), where n is the number of nodes'],
      answer: 0,
      explain: 'The prefix walk has a fixed bound, and returning five suggestions from the node takes constant time.',
      facts: ['f15', 'f16', 'f17'],
    },
    {
      q: 'Why does the design rebuild the trie from logs instead of updating it on every search?',
      options: ['Tries cannot be updated after they are built', 'Updating on every query slows the query service, and top suggestions change little', 'Logs are faster to read than the trie'],
      answer: 1,
      explain: 'Users may enter billions of queries a day, and once built, the top suggestions do not change much, so frequent updates are unnecessary.',
      facts: ['f18'],
    },
    {
      q: 'Which strategy uses observed traffic to reduce shard imbalance while preserving routing by prefix?',
      options: ['Use 26 shards, one per letter', 'Hash the full query string', 'A shard map built from historical query counts per prefix'],
      answer: 2,
      explain: 'Many more words start with c than x. A shard map manager uses historical data, for example one shard for s and one for u–z.',
      facts: ['f22', 'f23'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'Autocomplete (typeahead) shows matches for the search term as the user types; the design question is to return the top k most searched queries.', cite: 'SDI1 p.200' },
    { id: 'f2', claim: 'The design matches only at the start of a query, returns 5 suggestions ranked by historical query frequency, and supports no spell check.', cite: 'SDI1 p.201' },
    { id: 'f3', claim: 'The client sends a request for every character typed; typing "dinner" sends six requests, from q=d to q=dinner.', cite: 'SDI1 pp.201–202' },
    { id: 'f4', claim: 'Suggestions must return within 100 milliseconds, citing Facebook\'s autocomplete system, or the box stutters.', cite: 'SDI1 p.201' },
    { id: 'f5', claim: 'With 10 million DAU, 10 searches each per day and 20 requests per search, the estimate is about 24,000 QPS on average and about 48,000 at peak.', cite: 'SDI1 pp.201–202' },
    { id: 'f6', claim: 'The high-level design keeps a frequency table that stores each query string and the number of times it was searched.', cite: 'SDI1 p.203' },
    { id: 'f7', claim: 'For the prefix "tw", Figure 13-4 matches the prefix, orders by descending frequency and limits to 5. Figure 13-3 returns twitter, twitch, twilight, twin peak and twitch prime.', cite: 'SDI1 p.204' },
    { id: 'f8', claim: 'The SQL approach is acceptable for a small dataset, but for a large one, accessing the database becomes a bottleneck.', cite: 'SDI1 p.205' },
    { id: 'f9', claim: 'Fetching the top 5 queries from a relational database is inefficient, so a trie (prefix tree) is used instead.', cite: 'SDI1 p.206' },
    { id: 'f10', claim: 'A trie (pronounced "try") is a tree-like structure for compactly storing strings; the name comes from "retrieval".', cite: 'SDI1 p.206' },
    { id: 'f11', claim: 'In a trie the root represents the empty string, each node stores a character, and each node represents a word or a prefix.', cite: 'SDI1 p.206' },
    { id: 'f12', claim: 'To sort by popularity, the trie stores frequency information in its nodes.', cite: 'SDI1 p.207' },
    { id: 'f13', claim: 'The basic top-k algorithm finds the prefix node in O(p), visits its subtree in O(v) for v visited nodes, and sorts m matching queries in O(m log m). For "tr" and k = 2 it returns true: 35 and try: 29.', cite: 'SDI1 p.208' },
    { id: 'f14', claim: 'The basic algorithm is too slow because in the worst case it must traverse the entire trie.', cite: 'SDI1 p.209' },
    { id: 'f15', claim: 'Users rarely type long queries, so capping the prefix length (for example 50) makes finding the prefix node O(1).', cite: 'SDI1 p.209' },
    { id: 'f16', claim: 'Caching the top k queries (here 5) at every node avoids traversing the trie; it uses much more space, a trade worth making for fast responses; for example, node "be" stores [best: 35, bet: 29, bee: 20, be: 15, beer: 10].', cite: 'SDI1 p.209' },
    { id: 'f17', claim: 'With a fixed prefix-length cap and a fixed number of cached suggestions, finding the prefix node and returning its list each take O(1).', cite: 'SDI1 pp.209–210' },
    { id: 'f18', claim: 'Updating the trie on every query is impractical: billions of queries a day would slow the query service, and top suggestions change little once built.', cite: 'SDI1 p.210' },
    { id: 'f19', claim: 'Aggregators summarise raw query logs; real-time apps like Twitter aggregate over shorter intervals, while the book\'s design rebuilds the trie weekly.', cite: 'SDI1 p.211' },
    { id: 'f20', claim: 'Workers build the trie and store it in Trie DB. Trie Cache keeps a snapshot in memory for API reads. A key-value store can map each prefix to its node\'s data.', cite: 'SDI1 pp.212, 214' },
    { id: 'f21', claim: 'Tries are commonly used for autocomplete and predictive text dictionaries.', cite: 'Wikipedia: Trie' },
    { id: 'f22', claim: 'Sharding by first letter (for example a–m and n–z) is uneven, because many more words start with c than with x.', cite: 'SDI1 p.216' },
    { id: 'f23', claim: 'A shard map manager uses historical data to split shards, for example one shard for s and one for u to z if their query counts are similar.', cite: 'SDI1 p.217' },
    { id: 'f24', claim: 'Updating a single trie node is slow because its ancestors up to the root also store top queries and must be updated; the book avoids it unless the trie is small and prefers replacing the old trie with a newly built one. Figure 13-13 shows beer changing from 10 to 30, with the cached value updated on the node and its ancestors.', cite: 'SDI1 p.215' },
    { id: 'f25', claim: 'A filter layer in front of the Trie Cache removes unwanted suggestions, which are later deleted from the data so the next build excludes them.', cite: 'SDI1 p.216' },
    { id: 'f26', claim: 'Suggestions can be cached in the browser; Google caches them for 1 hour with Cache-Control private, max-age=3600.', cite: 'SDI1 pp.214–215' },
  ],
}

export default lesson
