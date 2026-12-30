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
/** Book-scenario numbers cite a fact but stay labelled illustrative, because they are the book's assumptions. */
const metric = (id: string, label: string, value: string, facts: string[] = [], opts: { emphasis?: boolean; illustrative?: boolean } = {}): Metric =>
  ({ id, label, value, emphasis: opts.emphasis ?? false, illustrative: opts.illustrative ?? facts.length === 0, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// Prefixes, suggestion lists, shard counts and server counts in the scenes are illustrative. Components follow SDI1 Figures 13-9, 13-11, 13-14 and 13-15.
const user = (extra: Partial<DNode> = {}) => node('user', 'client', 'Search box', 0, 2, { tag: 'types “din”', ...extra })
const lb = (extra: Partial<DNode> = {}) => node('lb', 'loadbalancer', 'Load balancer', 3, 2, extra)
const api = (extra: Partial<DNode> = {}) => node('api', 'server', 'API servers', 6, 2, extra)
const trieCache = (extra: Partial<DNode> = {}) => node('tcache', 'cache', 'Trie Cache', 9, 2, { sub: 'trie in memory', ...extra })
const trieDb = (extra: Partial<DNode> = {}) => node('tdb', 'database', 'Trie DB', 12, 2, { sub: 'prefix → top 5', ...extra })
const logs = (extra: Partial<DNode> = {}) => node('logs', 'storage', 'Analytics logs', 0, 6, { sub: 'append-only', ...extra })
const agg = (extra: Partial<DNode> = {}) => node('agg', 'worker', 'Aggregators', 3, 6, extra)
const aggData = (extra: Partial<DNode> = {}) => node('aggdata', 'database', 'Aggregated data', 6, 6, { sub: 'weekly counts', ...extra })
const workers = (extra: Partial<DNode> = {}) => node('workers', 'worker', 'Workers', 9, 6, { sub: 'build trie', ...extra })

const lesson: Lesson = {
  num: 101,
  slug: 'search-autocomplete',
  title: 'Search autocomplete',
  summary: 'Design the system around a top-k trie: answer prefix lookups (about 24,000 a second in the book’s estimate) from an in-memory trie cache, rebuild the trie offline from sampled logs, and shard it with prefix ranges sized by historical query distribution.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['tries-autocomplete', 'caching-patterns', 'batch-processing', 'http-caching-reverse-proxies', 'sharding'],
  learn: [
    'Size the load: a naive client sends one request per typed character',
    'Split a fast query path from a slow build path',
    'Rebuild the trie offline from aggregated logs',
    'Cut requests with browser caching; shrink logs with sampling',
    'Size trie shards from historical query distribution',
  ],
  steps: [
    step({
      id: 'typeahead',
      short: 'Suggest as they type',
      kind: 'problem',
      title: 'Five suggestions as you type',
      body: [
        'As someone types into a search box, the box suggests the most popular queries that start with what they have typed so far.',
        'In the book’s scenario: 10 million daily users, 5 suggestions ranked by how often each query was searched, matching only at the start of the query, lowercase English only.',
        'Before any optimization, the client sends one request per typed character, about 20 per search. Typing “dinner” sends six of them, from `q=d` to `q=dinner`. An article the book cites says Facebook’s autocomplete must answer within 100 ms or the box stutters.',
      ],
      metrics: [
        metric('qps', 'Average QPS', '~24,000', ['f4', 'f5'], { illustrative: true }),
        metric('peak', 'Peak QPS', '~48,000', ['f4', 'f5'], { illustrative: true, emphasis: true }),
        metric('budget', 'Response budget (Facebook example)', '100 ms', ['f3']),
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f5'],
      scene: scene(
        'Without optimizations, each typed character sends a request and gets back up to five suggestions. The suggestions shown are illustrative.',
        [
          node('user', 'client', 'Search box', 1, 4, { state: 'active', tag: 'd → di → din…' }),
          node('svc', 'service', 'Autocomplete', 6, 4, { state: 'active' }),
          node('sugg', 'note', 'dinner, diner, dinosaur, …', 11, 4),
        ],
        [edge('u-s', 'user', 'svc', { label: 'q=din', active: true, bidirectional: true })],
        [packet('u-s', { count: 3, durationMs: 600 }), packet('u-s', { style: 'response', reverse: true, delayMs: 700, count: 3, durationMs: 600 })],
      ),
    }),
    step({
      id: 'sql-live',
      short: 'Count and query SQL',
      kind: 'naive',
      title: 'First try: count every search live, query with SQL',
      body: [
        'Keep a frequency table: one row per query string and how many times it was searched. Every search adds one to its count, in real time.',
        'For each typed character, run a SQL query: rows whose query starts with the prefix, highest frequency first, limit 5.',
        'For a small data set this is acceptable, and the book uses it as a starting point.',
      ],
      whatChanged: ['+ Frequency table (query, count)', 'Count updated on every search'],
      facts: ['f4', 'f6', 'f7'],
      scene: scene(
        'Each typed character runs a prefix query on the frequency table, and each finished search increments a count in the same table.',
        [
          user({ y: 4, state: 'active' }),
          node('api', 'server', 'Query service', 5, 2, { state: 'active' }),
          node('gather', 'service', 'Data gathering', 5, 6, { state: 'active', sub: 'real time' }),
          node('db', 'database', 'Frequency table', 10, 4, { sub: 'query, frequency' }),
        ],
        [
          edge('u-api', 'user', 'api', { label: 'q=din', active: true }),
          edge('api-db', 'api', 'db', { label: 'LIKE "din%" … LIMIT 5', active: true, bidirectional: true }),
          edge('u-g', 'user', 'gather', { style: 'async', label: 'searched “dinner”' }),
          edge('g-db', 'gather', 'db', { style: 'async', label: 'count + 1', active: true }),
        ],
        [packet('u-api'), packet('api-db', { delayMs: 900 }), packet('u-g', { style: 'async', delayMs: 300 }), packet('g-db', { style: 'async', delayMs: 1200 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'db-melts',
      short: 'The table melts',
      kind: 'break',
      title: 'Tens of thousands of lookups a second, plus a write per search',
      body: [
        'At this scale the database becomes the bottleneck. In the naive design every typed character from every user lands on it as a prefix query with ranking.',
        'Writes are a separate stream: one count update per finished search, not per character. With about 20 characters per search, that is roughly a twentieth of the lookup rate, but it still hits the same table.',
        'Live counting makes it worse. Users may enter billions of queries a day, and updating on every one slows the query path. Meanwhile the top suggestions may not change much once built, so frequent updates are unnecessary.',
      ],
      metrics: [
        metric('peak', 'Peak lookup QPS', '~48,000', ['f4', 'f5'], { illustrative: true, emphasis: true }),
        metric('writes', 'Count writes', '1 per search (~1/20 of lookups)', ['f4', 'f5'], { illustrative: true }),
      ],
      facts: ['f4', 'f5', 'f7', 'f11'],
      scene: scene(
        'Many search boxes send prefix lookups while each finished search also writes a count; the frequency table turns red.',
        [
          node('u1', 'client', 'Users', 0, 1, { state: 'slow' }),
          node('u2', 'mobile', 'Users', 0, 4, { state: 'slow' }),
          node('u3', 'client', 'Users', 0, 7, { state: 'slow' }),
          node('api', 'server', 'Query service', 5, 2, { state: 'slow' }),
          node('gather', 'service', 'Data gathering', 5, 6, { state: 'slow' }),
          node('db', 'database', 'Frequency table', 10, 4, { state: 'failed', badge: 'bottleneck' }),
        ],
        [
          edge('u1-api', 'u1', 'api', { active: true }), edge('u2-api', 'u2', 'api', { active: true }), edge('u3-g', 'u3', 'gather', { style: 'async', active: true }),
          edge('api-db', 'api', 'db', { style: 'error', active: true, label: 'prefix query + rank' }),
          edge('g-db', 'gather', 'db', { style: 'error', active: true, label: 'count + 1 per search' }),
        ],
        [packet('u1-api', { count: 3 }), packet('u2-api', { count: 3, delayMs: 200 }), packet('u3-g', { style: 'async', count: 3 }), packet('api-db', { style: 'error', delayMs: 900, count: 3 }), packet('g-db', { style: 'error', delayMs: 900, count: 3 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'trie-topk',
      short: 'Trie with cached top 5',
      kind: 'technique',
      title: 'Answer from a trie that stores each prefix’s top 5',
      body: [
        'Replace the SQL prefix query with a **trie** (a prefix tree) whose nodes also carry search counts. The tries lesson covers how it works; here is what the system needs from it.',
        'Two tweaks make lookups fast. Cap the prefix length, because users rarely type long queries. Store the top 5 queries at every node, which costs a lot of space but means a lookup is just “find the node, return its list”, with no subtree to search.',
        'For a prefix of length p and k results, that lookup costs O(p + k). Here the prefix is capped (the book suggests 50) and k is fixed at 5, so both are small constants and the book calls the lookup O(1).',
      ],
      callouts: [
        callout('key-idea', 'Precompute the answer', 'The expensive work, finding and ranking every completion, is done before anyone types. At query time the answer is already sitting on the node.', ['f10']),
      ],
      whatChanged: ['+ Trie with counts', '+ Top 5 cached at every node', '+ Prefix length cap'],
      facts: ['f8', 'f9', 'f10'],
      scene: scene(
        'The query “din” walks three nodes and returns the top-5 list already stored on the din node. The trie contents are illustrative.',
        [
          node('root', 'note', '(root)', 1, 4),
          node('d', 'note', 'd', 4, 4),
          node('di', 'note', 'di', 7, 4),
          node('din', 'cache', 'din', 10, 4, { state: 'active', badge: 'top 5 stored here' }),
          node('list', 'note', 'dinner, diner, dinosaur, …', 10, 7),
          node('do', 'note', 'do', 4, 1, { state: 'dimmed' }),
        ],
        [
          edge('r-d', 'root', 'd', { active: true }), edge('d-di', 'd', 'di', { active: true }), edge('di-din', 'di', 'din', { active: true }),
          edge('d-do', 'd', 'do'),
          edge('din-list', 'din', 'list', { style: 'response', active: true }),
        ],
        [packet('r-d', { durationMs: 500 }), packet('d-di', { delayMs: 500, durationMs: 500 }), packet('di-din', { delayMs: 1000, durationMs: 500 }), packet('din-list', { style: 'response', delayMs: 1600 })],
      ),
    }),
    step({
      id: 'offline-build',
      short: 'Rebuild it offline',
      kind: 'technique',
      title: 'Build the trie offline from logs',
      body: [
        'Stop updating on every search. Searches are written to **analytics logs**: raw, append-only, not indexed. **Aggregators** roll the huge logs up into counts per query per period. **Workers** run on a schedule to build a fresh trie from those counts and store it in **Trie DB**.',
        'How often depends on the product. Twitter-style real-time apps aggregate over short intervals; for many products weekly is enough. The book assumes a weekly rebuild that replaces the old trie (see the batch processing lesson).',
        'Trie DB can hold a serialized snapshot in a document store, or map each prefix to its node’s data in a key-value store.',
      ],
      whatChanged: ['+ Analytics logs', '+ Aggregators', '+ Workers (weekly build)', '+ Trie DB'],
      metrics: [metric('rebuild', 'Rebuild interval', 'weekly', ['f13'], { illustrative: true })],
      facts: ['f12', 'f13', 'f14', 'f15', 'f20'],
      scene: scene(
        'Searches flow into analytics logs, aggregators roll them up, and workers build a new trie into Trie DB on a schedule.',
        [logs({ y: 4, state: 'active' }), agg({ y: 4, state: 'active' }), aggData({ y: 4 }), workers({ y: 4, state: 'active' }), trieDb({ y: 4, state: 'new' })],
        [
          edge('l-a', 'logs', 'agg', { style: 'async', active: true }),
          edge('a-ad', 'agg', 'aggdata', { style: 'async', active: true, label: 'counts per week' }),
          edge('ad-w', 'aggdata', 'workers', { style: 'async', active: true }),
          edge('w-tdb', 'workers', 'tdb', { style: 'async', active: true, label: 'new trie' }),
        ],
        [packet('l-a', { style: 'async' }), packet('a-ad', { style: 'async', delayMs: 900 }), packet('ad-w', { style: 'async', delayMs: 1800 }), packet('w-tdb', { style: 'async', delayMs: 2700 })],
        ['async'],
      ),
    }),
    step({
      id: 'query-path',
      short: 'Serve from Trie Cache',
      kind: 'technique',
      title: 'The query path reads from memory',
      body: [
        'A keystroke goes through the load balancer to the API servers, which read the trie from **Trie Cache**, a distributed in-memory cache that takes a weekly snapshot of Trie DB.',
        'If the data is not in the cache, for example because a cache server ran out of memory or went offline, it is loaded from Trie DB and put back. Later requests for that prefix are then hits, as long as the entry stays cached and its cache server stays available (see the caching patterns lesson).',
      ],
      whatChanged: ['+ Trie Cache in front of Trie DB', 'Query path never touches the logs'],
      facts: ['f14', 'f16'],
      scene: scene(
        'First a hit: Trie Cache answers directly. Then a miss: the data comes back from Trie DB, is put into the cache, and the reply returns. The build path below writes new tries into Trie DB.',
        [
          user({ state: 'active' }), lb(), api({ state: 'active' }), trieCache({ state: 'active' }), trieDb(),
          logs({ state: 'dimmed' }), agg({ state: 'dimmed' }), aggData({ state: 'dimmed' }), workers({ state: 'dimmed' }),
        ],
        [
          edge('u-lb', 'user', 'lb', { active: true, label: 'q=din' }),
          edge('lb-api', 'lb', 'api', { active: true }),
          edge('api-tc', 'api', 'tcache', { active: true, bidirectional: true }),
          edge('tc-tdb', 'tcache', 'tdb', { bidirectional: true, label: 'miss: load + refill' }),
          edge('l-a', 'logs', 'agg', { style: 'async' }), edge('a-ad', 'agg', 'aggdata', { style: 'async' }), edge('ad-w', 'aggdata', 'workers', { style: 'async' }),
          edge('w-tdb', 'workers', 'tdb', { style: 'async' }),
        ],
        [
          // hit
          packet('u-lb', { durationMs: 600 }), packet('lb-api', { delayMs: 600, durationMs: 600 }), packet('api-tc', { delayMs: 1200, durationMs: 600 }),
          packet('api-tc', { style: 'response', reverse: true, delayMs: 1800, durationMs: 600 }), packet('lb-api', { style: 'response', reverse: true, delayMs: 2400, durationMs: 600 }), packet('u-lb', { style: 'response', reverse: true, delayMs: 3000, durationMs: 600 }),
          // miss: Trie DB returns the data, which refills the cache
          packet('u-lb', { delayMs: 4000, durationMs: 600 }), packet('lb-api', { delayMs: 4600, durationMs: 600 }), packet('api-tc', { delayMs: 5200, durationMs: 600 }),
          packet('tc-tdb', { delayMs: 5800, durationMs: 600 }), packet('tc-tdb', { style: 'response', reverse: true, delayMs: 6400, durationMs: 600 }),
          packet('api-tc', { style: 'response', reverse: true, delayMs: 7000, durationMs: 600 }), packet('lb-api', { style: 'response', reverse: true, delayMs: 7600, durationMs: 600 }), packet('u-lb', { style: 'response', reverse: true, delayMs: 8200, durationMs: 600 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'fewer-requests',
      short: 'Fewer requests',
      kind: 'technique',
      title: 'Lighten the load: browser cache, AJAX and log sampling',
      body: [
        'Browsers fetch suggestions with **AJAX**, so getting a response does not reload the page.',
        'For many applications, suggestions may not change much over a short time, so the **browser can cache** them. The book shows Google caching suggestions for an hour with `Cache-Control: private, max-age=3600`. “Private” means one user’s results must not sit in a shared cache (see the HTTP caching lesson).',
        'Browser caching saves requests. **Sampling** saves something else: on the gathering side, logging every query costs a lot of processing and storage, so the system could log, for instance, only 1 of every N requests. That shrinks the logs, not the lookups.',
      ],
      metrics: [metric('ttl', 'Browser cache (Google)', '3,600 s', ['f18'])],
      whatChanged: ['+ Browser cache for suggestions (fewer requests)', '+ Log sampling, e.g. 1 in N (smaller logs)'],
      facts: ['f17', 'f18', 'f19'],
      scene: scene(
        'Repeated prefixes are answered from the browser cache, so no request is sent. Separately, the API servers log only a sample of requests for the next build.',
        [
          node('user', 'client', 'Browser', 0, 4, { state: 'active' }),
          node('bcache', 'cache', 'Browser cache', 3, 1, { state: 'active', badge: 'max-age=3600' }),
          node('api', 'server', 'API servers', 7, 4),
          node('tcache', 'cache', 'Trie Cache', 11, 4),
          node('logs', 'storage', 'Analytics logs', 7, 7, { sub: 'e.g. 1 in N logged' }),
        ],
        [
          edge('u-bc', 'user', 'bcache', { bidirectional: true, active: true, label: 'hit: no request' }),
          edge('u-api', 'user', 'api', { label: 'miss only' }),
          edge('api-tc', 'api', 'tcache', { bidirectional: true }),
          edge('api-logs', 'api', 'logs', { style: 'async', label: 'sampled' }),
        ],
        [packet('u-bc', { count: 2 }), packet('u-api', { delayMs: 1400 }), packet('api-tc', { delayMs: 2200 }), packet('api-logs', { style: 'async', delayMs: 2200, dropAt: 0.5 }), packet('api-logs', { style: 'async', delayMs: 3000 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'shard-trie',
      short: 'Shard by history',
      kind: 'technique',
      title: 'When the trie outgrows one server',
      body: [
        'The naive split is by first letter: a–m on one server and n–z on another, up to 26 servers. But far more words start with “c” than with “x”, so equal letter ranges can come out uneven.',
        'The book’s fix still uses prefix ranges, but sizes them from the historical query distribution. A **shard map manager** keeps a lookup of which prefixes live on which shard. If “s” alone had about as many historical queries as “u” to “z” combined, those can be two shards (see the sharding lesson).',
      ],
      whatChanged: ['+ Shard map manager', 'Shard ranges sized by historical query distribution'],
      metrics: [metric('shards', 'Trie shards', '3')],
      facts: ['f22', 'f23'],
      scene: scene(
        'API servers ask the shard map manager where a prefix lives; the ranges are sized from historical query counts, not split into equal letter ranges. Shard 1’s range is illustrative; the s and u–z shards follow the book’s example.',
        [
          node('api', 'server', 'API servers', 1, 4, { state: 'active' }),
          node('smm', 'service', 'Shard map manager', 5, 1, { state: 'active', sub: 'prefix → shard' }),
          node('s1', 'shard', 'Shard 1', 10, 1, { sub: 'a–r, t' }),
          node('s2', 'shard', 'Shard 2', 10, 4, { sub: 's', state: 'active' }),
          node('s3', 'shard', 'Shard 3', 10, 7, { sub: 'u–z' }),
        ],
        [
          edge('api-smm', 'api', 'smm', { bidirectional: true, active: true, label: 'where is “se”?' }),
          edge('api-s1', 'api', 's1'),
          edge('api-s2', 'api', 's2', { active: true, label: 'q=se' }),
          edge('api-s3', 'api', 's3'),
        ],
        [packet('api-smm'), packet('api-s2', { delayMs: 1000 }), packet('api-s2', { style: 'response', reverse: true, delayMs: 1900 })],
      ),
    }),
    step({
      id: 'filter-trending',
      short: 'Filter and trends',
      kind: 'tradeoff',
      title: 'What the weekly design gives up',
      body: [
        'A weekly trie is fast to read but slow to change. Updating one node in place is slow: every ancestor up to the root stores top queries, so a change can affect their top lists and each must be updated too. For its workload the book prefers the weekly rebuild, though it calls in-place updates acceptable for a small trie.',
        'Some suggestions must go: hateful, violent, sexually explicit or dangerous ones. A **filter layer** in front of Trie Cache filters them out using flexible rules, and the bad data is removed from the database asynchronously so the next build uses the correct data.',
        'Trending queries are the hard case. When news breaks, the workers are not due to run, and building a trie takes too long anyway. The book’s ideas are to shard to shrink the working set, give recent queries more weight, and use stream processing, and it calls real-time autocomplete complicated.',
      ],
      callouts: [
        callout('warning', 'Space for time', 'Storing the top 5 at every node costs a lot of memory. The book judges it worth it because fast responses matter so much.', ['f10']),
      ],
      facts: ['f10', 'f20', 'f21', 'f25'],
      scene: scene(
        'A filter layer between the API servers and Trie Cache drops a blocked suggestion; a breaking-news query waits for the next weekly build.',
        [
          node('api', 'server', 'API servers', 1, 3, { state: 'active' }),
          node('filter', 'gateway', 'Filter layer', 5, 3, { state: 'active', sub: 'block rules' }),
          node('tcache', 'cache', 'Trie Cache', 9, 3),
          node('news', 'note', 'trending query', 1, 7, { state: 'slow' }),
          node('workers', 'worker', 'Workers', 5, 7, { state: 'dimmed', badge: 'next run: weekly' }),
          node('tdb', 'database', 'Trie DB', 9, 7),
        ],
        [
          edge('api-f', 'api', 'filter', { bidirectional: true, active: true }),
          edge('f-tc', 'filter', 'tcache', { bidirectional: true, active: true, label: 'top 5' }),
          edge('news-w', 'news', 'workers', { style: 'error', label: 'waits for next build' }),
          edge('w-tdb', 'workers', 'tdb', { style: 'async' }),
        ],
        [packet('api-f'), packet('f-tc', { delayMs: 900 }), packet('f-tc', { style: 'response', reverse: true, delayMs: 1800, dropAt: 0.5 }), packet('news-w', { style: 'error', delayMs: 600, durationMs: 2400 })],
        ['request', 'response', 'error', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'A fast read path over a slow build path',
      body: [
        'The query path is short: browser cache, load balancer, API servers, a filter, and an in-memory trie that already holds the top 5 for each prefix.',
        'The build path is slow on purpose: sampled logs are aggregated and turned into a new trie on a schedule. Shard ranges are sized from historical query distribution, and per-country tries or Unicode nodes extend the design.',
      ],
      callouts: [
        callout('good-to-know', 'Follow-ups', 'For other languages, store Unicode characters in trie nodes. For country-specific suggestions, build a trie per country, possibly served from CDNs.', ['f24']),
      ],
      facts: ['f10', 'f13', 'f14', 'f16', 'f18', 'f19', 'f21', 'f23', 'f24'],
      scene: scene(
        'The full design: on the query path, API servers read from Trie Cache through the filter layer; API servers log sampled requests, and the data gathering path below rebuilds the trie into Trie DB.',
        [
          user({ state: 'active' }), lb({ x: 2.4 }), api({ x: 4.8, state: 'active' }),
          node('filter', 'gateway', 'Filter layer', 7.2, 2, { sub: 'block rules' }),
          trieCache({ x: 9.6, state: 'active' }), trieDb(),
          logs({ state: 'active' }), agg(), aggData(), workers(),
        ],
        [
          edge('u-lb', 'user', 'lb', { active: true }),
          edge('lb-api', 'lb', 'api', { active: true }),
          edge('api-f', 'api', 'filter', { active: true, bidirectional: true }),
          edge('f-tc', 'filter', 'tcache', { active: true, bidirectional: true }),
          edge('tc-tdb', 'tcache', 'tdb', { style: 'async', label: 'weekly snapshot' }),
          edge('api-logs', 'api', 'logs', { style: 'async', label: 'sampled' }),
          edge('l-a', 'logs', 'agg', { style: 'async', active: true }),
          edge('a-ad', 'agg', 'aggdata', { style: 'async', active: true }),
          edge('ad-w', 'aggdata', 'workers', { style: 'async', active: true }),
          edge('w-tdb', 'workers', 'tdb', { style: 'async', active: true }),
        ],
        [
          packet('u-lb'), packet('lb-api', { delayMs: 700 }), packet('api-f', { delayMs: 1400 }), packet('f-tc', { delayMs: 2100 }),
          packet('l-a', { style: 'async', delayMs: 300 }), packet('a-ad', { style: 'async', delayMs: 1200 }), packet('ad-w', { style: 'async', delayMs: 2100 }), packet('w-tdb', { style: 'async', delayMs: 3000 }),
        ],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A naive client sends a request for every typed character, so in the book’s estimate the system must answer tens of thousands of prefix lookups a second, fast enough not to stutter.',
      'A frequency table queried with SQL becomes a bottleneck at that scale, and live counting adds writes that rarely change the answer.',
    ],
    when: [
      'When suggestions can be ranked by historical popularity and can lag behind new searches until the next build is published and cached results refresh.',
      'When the prefix-to-top-k answer can be precomputed and held in memory.',
    ],
    whenNot: [
      'When suggestions must react to trending queries right away; the weekly build cannot, and the book calls real-time autocomplete complicated.',
      'For a small data set, the SQL frequency table is acceptable.',
    ],
    how: [
      'Gather data offline: log searches (sampled), aggregate them, and let workers rebuild the trie on a schedule into Trie DB.',
      'Serve queries from Trie Cache through API servers, with the top k stored at every node and a filter layer in front.',
      'Cache suggestions in the browser, and shard the trie with prefix ranges sized from historical query distribution, tracked by a shard map manager.',
    ],
    tradeoffs: [
      'Top-k at every node trades a lot of space for lookups that cost O(p + k), which is constant once the prefix length p is capped and k is fixed.',
      'Scheduled rebuilds keep reads fast, but suggestions can lag until a new build is published and cached results (in Trie Cache and the browser) refresh.',
      'Sampling logs saves processing and storage, and the counts come from a subset of searches.',
      'Equal letter ranges are simple but can be uneven; ranges sized from historical query distribution need a shard map manager.',
    ],
    facts: ['f3', 'f4', 'f5', 'f7', 'f10', 'f11', 'f13', 'f14', 'f16', 'f18', 'f19', 'f21', 'f22', 'f23', 'f25'],
  },
  quiz: [
    {
      q: 'Why does the book stop updating the trie on every search?',
      options: [
        'Tries can never be changed after they are built',
        'Users may enter billions of queries a day, which would slow the query service, and top suggestions may change little once built',
        'The browser cache would become invalid',
        'Updating would break the shard map',
      ],
      answer: 1,
      explain: 'Updating on every query would significantly slow the query service, and the top suggestions may not change much, so workers rebuild the trie on a schedule from aggregated logs instead.',
      facts: ['f11', 'f13', 'f14'],
    },
    {
      q: 'Why can sharding the trie into equal first-letter ranges (a–m, n–z) be a problem?',
      options: [
        'It needs more than 26 servers',
        'It breaks prefix matching',
        'Far more words start with some letters (like c) than others (like x), so shards can be uneven',
        'It prevents browser caching',
      ],
      answer: 2,
      explain: 'Letters are not evenly popular, so the book sizes the prefix ranges from historical query distribution and tracks them with a shard map manager.',
      facts: ['f22', 'f23'],
    },
    {
      q: 'Just after a weekly build, a news event makes a new query popular within an hour. Why does the book’s design miss it?',
      options: [
        'The browser cache blocks it',
        'The workers are not scheduled to rebuild yet, and building the trie takes too long',
        'The filter layer removes new queries',
        'The trie cannot store new words',
      ],
      answer: 1,
      explain: 'Workers rebuild the trie from aggregated logs on a weekly schedule, so the next run is days away, and a rebuild takes too long anyway. Trending queries need other ideas such as stream processing.',
      facts: ['f13', 'f14', 'f25'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Autocomplete (also called typeahead, search-as-you-type or incremental search) shows matches for the search term as the user types; the interview question is also called \"design top k most searched queries\".", cite: "SDI1 p.200" },
    { id: 'f2', claim: "In the book's interview scenario, matching is only at the start of a query, the system returns 5 suggestions ranked by historical query frequency, there is no spell check, queries are English lowercase letters only, and there are 10 million DAU.", cite: "SDI1 p.201" },
    { id: 'f3', claim: "The requirements are fast response, relevance, results sorted by popularity or another ranking model, scalability, and high availability when part of the system is offline, slow or hit by network errors; an article cited by the book says Facebook's autocomplete must return results within 100 milliseconds or it causes stuttering.", cite: "SDI1 p.201" },
    { id: 'f4', claim: "The client sends a request for every character typed, about 20 per search on average; typing \"dinner\" sends six requests, from q=d to q=dinner.", cite: "SDI1 pp.201–202" },
    { id: 'f5', claim: "The book's estimate, built on stated assumptions (10 million DAU, 10 searches a day, 20 characters per query): about 24,000 QPS on average and about 48,000 at peak; if 20% of daily queries are new, about 0.4 GB of new data is added each day.", cite: "SDI1 pp.201–202" },
    { id: 'f6', claim: "At a high level the system has a data gathering service, which gathers user queries and in the first design aggregates them in real time, and a query service, which returns the 5 most frequently searched terms for a prefix; the book notes real-time processing is not practical for large data sets but is a good starting point.", cite: "SDI1 p.203" },
    { id: 'f7', claim: "In the high-level design a frequency table stores each query string and how many times it was searched; querying it with SQL is acceptable for a small data set, but for a large one accessing the database becomes a bottleneck.", cite: "SDI1 pp.203–205" },
    { id: 'f8', claim: "Fetching the top 5 queries from a relational database is inefficient, so the book uses a trie (prefix tree), where the root is the empty string and each node represents a word or a prefix; frequency information is added to nodes to support sorting.", cite: "SDI1 pp.206–207" },
    { id: 'f9', claim: "The basic trie lookup finds the prefix node (O(p) for a prefix of length p), traverses its subtree for valid queries and sorts them, which is too slow because in the worst case it traverses the entire trie.", cite: "SDI1 pp.208–209" },
    { id: 'f10', claim: "Two optimizations make lookup fast: limit the maximum prefix length (users rarely type long queries, for example a cap of 50), which reduces finding the prefix from O(p) to O(1), and cache the top k queries (here 5) at every node, which needs a lot of space but is worth it because fast response time is very important; together they make fetching the top k O(1).", cite: "SDI1 pp.209–210" },
    { id: 'f11', claim: "Updating the trie on every query is not practical: users may enter billions of queries a day, which would significantly slow the query service, and top suggestions may not change much once the trie is built.", cite: "SDI1 p.210" },
    { id: 'f12', claim: "Real-time applications like Twitter need up-to-date suggestions, while suggestions for many Google keywords might not change much day to day; either way, data to build the trie usually comes from analytics or logging services.", cite: "SDI1 p.210" },
    { id: 'f13', claim: "In the redesigned data gathering service, analytics logs store raw, append-only, unindexed query data; aggregators reduce the very large logs into a usable format, aggregating over shorter intervals for real-time apps like Twitter or less often, say weekly, for many use cases; the book assumes the trie is rebuilt weekly.", cite: "SDI1 p.211" },
    { id: 'f14', claim: "Workers are servers that run asynchronous jobs at regular intervals to build the trie and store it in Trie DB; Trie Cache is a distributed cache that keeps the trie in memory for fast reads and takes a weekly snapshot of the DB.", cite: "SDI1 p.212" },
    { id: 'f15', claim: "Trie DB is persistent storage with two options: a document store such as MongoDB holding a periodically serialized snapshot of the trie, or a key-value store where every prefix is a key and the data on that trie node is the value.", cite: "SDI1 p.212" },
    { id: 'f16', claim: "In the improved query service, a request goes through a load balancer to API servers, which get trie data from Trie Cache and build the suggestions; if data is missing from the cache it is replenished so later requests for the same prefix are served from cache, and a cache miss can happen when a cache server is out of memory or offline.", cite: "SDI1 p.214" },
    { id: 'f17', claim: "For web apps, browsers usually fetch suggestions with AJAX requests, whose main benefit is that sending and receiving does not refresh the whole page.", cite: "SDI1 p.214" },
    { id: 'f18', claim: "Suggestions often change little in a short time, so they can be saved in the browser cache; the book shows Google caching results for one hour with Cache-Control \"private, max-age=3600\", where private means a single user's results must not be stored in a shared cache.", cite: "SDI1 pp.214–215" },
    { id: 'f19', claim: "For a large system, logging every search query needs a lot of processing power and storage, so data sampling matters; for instance, only 1 out of every N requests is logged.", cite: "SDI1 p.215" },
    { id: 'f20', claim: "The trie is created by workers from aggregated data; it can be updated by building a new trie weekly to replace the old one, or by updating individual nodes, which the book tries to avoid because it is slow, though it calls this acceptable if the trie is small; updating a node also means updating its ancestors up to the root, because they store top queries of their children.", cite: "SDI1 p.215" },
    { id: 'f21', claim: "To remove hateful, violent, sexually explicit or dangerous suggestions, a filter layer in front of Trie Cache filters them out with flexible rules, and unwanted suggestions are removed from the database asynchronously so the next build uses the correct data.", cite: "SDI1 p.216" },
    { id: 'f22', claim: "When the trie is too large for one server, a naive approach shards by first character (for example a–m and n–z, up to 26 servers, then by second or third character), but this is uneven because many more words start with 'c' than with 'x'.", cite: "SDI1 p.216" },
    { id: 'f23', claim: "To fix the imbalance, the book analyzes historical data distribution and uses a shard map manager that keeps a lookup database of where rows are stored; for example, if 's' has about as many historical queries as 'u' to 'z' combined, there can be one shard for 's' and one for 'u' to 'z'.", cite: "SDI1 p.217" },
    { id: 'f24', claim: "To support other languages the trie can store Unicode characters; for country-specific top queries the book suggests building different tries per country, possibly stored in CDNs to improve response time.", cite: "SDI1 p.218" },
    { id: 'f25', claim: "For trending queries the weekly design fails because the offline workers are not scheduled to rebuild yet and building the trie takes too long; the book's ideas are to shard to reduce the working set, weight recent queries more in ranking, and use stream processing systems, and it calls real-time autocomplete complicated and beyond its scope.", cite: "SDI1 p.218" },
  ],
}

export default lesson
