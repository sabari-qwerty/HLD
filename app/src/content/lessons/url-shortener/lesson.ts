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
// Every number in this case study comes from SDI1's interview scenario (100M URLs/day, 10:1 reads, 10 years),
// so metrics cite the scenario but stay labelled illustrative.
const example = (id: string, label: string, value: string, facts: string[], emphasis = false): Metric =>
  ({ id, label, value, emphasis, illustrative: true, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

const LONG = 'systeminterview.com/q=chatsystem&c=…'
const user = (extra: Partial<DNode> = {}) => node('user', 'client', 'Browser', 0, 3, extra)
const lb = (extra: Partial<DNode> = {}) => node('lb', 'loadbalancer', 'Load balancer', 3, 3, extra)
const web = (extra: Partial<DNode> = {}) => node('web', 'server', 'Web servers', 6, 3, { sub: 'stateless', ...extra })
const cache = (extra: Partial<DNode> = {}) => node('cache', 'cache', 'Cache', 9, 1, { sub: 'short → long', ...extra })
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'URL table', 9, 5, { sub: 'id · shortURL · longURL', ...extra })
const idgen = (extra: Partial<DNode> = {}) => node('idgen', 'service', 'ID generator', 6, 7, { sub: 'unique IDs', ...extra })
const target = (extra: Partial<DNode> = {}) => node('target', 'server', 'Long-URL site', 3, 0, extra)

const lesson: Lesson = {
  num: 93,
  slug: 'url-shortener',
  title: 'URL shortener',
  summary: 'Design a TinyURL-style service: size it, pick a 7-character key, choose between hashing and base 62 on a unique ID, and serve redirects from a cache.',
  level: 'Beginner',
  minutes: 14,
  prereqs: ['estimation', 'caching-patterns', 'bloom-filters-sketches', 'unique-id-generation'],
  learn: [
    'Size the system from 100 million new URLs a day',
    'Why 7 characters of [0-9a-zA-Z] are enough',
    'Hash + collision check vs base 62 of a unique ID',
    'Serve redirects from a cache in front of the table',
    '301 vs 302: lower load or better analytics',
  ],
  steps: [
    step({
      id: 'the-ask',
      short: 'The ask',
      kind: 'problem',
      title: 'Turn a long link into a short one that redirects',
      body: [
        'Users paste a long URL and get back a short alias, like `tinyurl.com/y7keocwj`. Clicking the alias takes them to the original page.',
        'SDI1’s interviewer sets the scope: 100 million new URLs a day, aliases as short as possible, only digits and letters (0–9, a–z, A–Z), and, for simplicity, no deleting or editing. The service must shorten, redirect, and stay available and scalable.',
      ],
      callouts: [
        callout('good-to-know', 'Case study', 'This lesson reuses ideas from earlier lessons: estimation (3), caching (19), Bloom filters (27) and unique ID generation (47). It links back to them instead of re-teaching them.', []),
      ],
      metrics: [example('writes', 'New URLs per day', '100 million', ['f2'], true)],
      facts: ['f1', 'f2', 'f3'],
      scene: scene(
        'A browser asks the shortener for a short alias of a long URL, then later follows the alias back to the long URL.',
        [user(), web({ state: 'active', label: 'Shortener', sub: undefined }), target({ sub: LONG })],
        [edge('u-web', 'user', 'web', { active: true, label: 'shorten / follow' }), edge('web-t', 'web', 'target', { style: 'response', label: 'redirect' })],
        [packet('u-web'), packet('u-web', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'size-it',
      short: 'Size it first',
      kind: 'problem',
      title: 'Back-of-the-envelope: how big does this get?',
      body: [
        'Use the estimation method from lesson 3. 100 million URLs a day ÷ 86,400 seconds is about **1,160 writes per second**. SDI1 assumes 10 reads for every write, so about **11,600 redirects per second**.',
        'Over 10 years that is 100 million × 365 × 10 = **365 billion** short URLs. At an assumed 100 bytes per URL, the long URLs alone come to about **36.5 TB**.',
      ],
      callouts: [
        callout('warning', 'Check the arithmetic', 'SDI1 writes the storage line as 365 billion × 100 bytes × 10 years = 365 TB. That counts the 10 years twice: the 365 billion already covers them, so 365 billion × 100 bytes is about 36.5 TB. That is only the long-URL bytes. Short keys, IDs, row and index overhead, and every replica add more on top.', ['f4', 'f5', 'f25']),
      ],
      metrics: [
        example('wqps', 'Writes / sec', '~1,160', ['f4']),
        example('rqps', 'Reads / sec (10:1)', '~11,600', ['f4'], true),
        example('records', 'Records in 10 years', '365 billion', ['f4']),
      ],
      facts: ['f4', 'f5', 'f25'],
      scene: scene(
        'Ten reads arrive for every write at the shortener. Rates follow SDI1’s interview assumptions.',
        [user({ tag: '11,600 reads/s' }), web({ state: 'active', label: 'Shortener', sub: '1,160 writes/s' }), target({ sub: LONG })],
        [edge('u-web', 'user', 'web', { active: true, label: 'mostly redirects' }), edge('web-t', 'web', 'target', { style: 'response' })],
        [packet('u-web', { count: 4 }), packet('u-web', { style: 'response', reverse: true, delayMs: 900, count: 4 })],
      ),
    }),
    step({
      id: 'hash-table',
      short: 'A hash table',
      kind: 'naive',
      title: 'First try: one server with an in-memory hash table',
      body: [
        'The simplest design keeps `<shortURL, longURL>` pairs in a hash table in memory. A redirect is one lookup: `longURL = hashTable.get(shortURL)`, then send the browser there.',
        'It is the most intuitive design.',
      ],
      whatChanged: ['+ In-memory map on one server'],
      facts: ['f10'],
      scene: scene(
        'One server answers each short URL from a hash table in its own memory.',
        [user(), web({ state: 'active', label: 'One server', sub: 'in-memory hash table', badge: 'y7keocwj → …' }), target({ sub: LONG })],
        [edge('u-web', 'user', 'web', { active: true, label: 'GET /y7keocwj' }), edge('web-t', 'web', 'target', { style: 'response', active: true, label: 'redirect' })],
        [packet('u-web'), packet('u-web', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'memory-wall',
      short: 'Memory runs out',
      kind: 'break',
      title: 'One server’s memory can’t hold it all',
      body: [
        'Memory is limited and expensive, and this design has exactly one server’s worth of it. A map growing toward 365 billion entries, tens of terabytes before any overhead, would cost far more memory than a single machine can sensibly hold.',
        'SDI1 calls the hash table a good starting point but not feasible for a real system.',
      ],
      metrics: [example('records', 'Entries to hold', '365 billion', ['f4'], true)],
      facts: ['f4', 'f12', 'f25'],
      scene: scene(
        'The single server runs out of memory as the map grows, and requests start failing.',
        [user(), web({ state: 'failed', label: 'One server', sub: 'memory full', badge: 'out of RAM' }), target({ sub: LONG })],
        [edge('u-web', 'user', 'web', { active: true, broken: true }), edge('web-t', 'web', 'target', { style: 'response' })],
        [packet('u-web', { dropAt: 0.8, count: 2 })],
      ),
    }),
    step({
      id: 'table-and-key',
      short: 'Table + 7-char key',
      kind: 'technique',
      title: 'Store pairs in a table and size the key: 7 characters',
      body: [
        'Move the mapping into a relational table with three columns: `id`, `shortURL`, `longURL`. Expose two endpoints: `POST api/v1/data/shorten` takes a long URL and returns a short one; `GET api/v1/shortUrl` answers with an HTTP redirect (301 or 302) whose `Location` header holds the long URL, and the browser follows it.',
        'How long must the short part be? There are 62 allowed characters. Find the smallest n where 62ⁿ ≥ 365 billion. 62⁶ is about 57 billion, too few. 62⁷ is about **3.5 trillion**, more than enough. So the key is **7 characters**, as long as every character can really be any of the 62 symbols.',
      ],
      whatChanged: ['+ URL table (id, shortURL, longURL)', '+ POST shorten / GET redirect', 'Key length: 7'],
      metrics: [example('space', '62⁷ keys', '~3.5 trillion', ['f13'], true)],
      facts: ['f6', 'f12', 'f13', 'f23', 'f29'],
      scene: scene(
        'Web servers behind a load balancer read and write short-to-long pairs in a database table.',
        [user(), lb({ state: 'new' }), web({ state: 'active' }), db({ state: 'new' })],
        [edge('u-lb', 'user', 'lb', { active: true, label: 'POST /shorten' }), edge('lb-web', 'lb', 'web', { active: true }), edge('web-db', 'web', 'db', { active: true, label: 'insert row' })],
        [packet('u-lb'), packet('lb-web', { delayMs: 900 }), packet('web-db', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'hash-truncate',
      short: 'Option A: hash it',
      kind: 'technique',
      title: 'Option A: hash the long URL and keep 7 characters',
      body: [
        'Run the long URL through a well-known hash like CRC32, MD5 or SHA-1. Even the shortest, CRC32, gives more than 7 characters (`5cb54054` in SDI1’s example). The hash only proposes a key: the table stores the pair, and a redirect looks the key up there, because a hash cannot be reversed into the URL.',
        'Careful: those hashes are written in hex, only 16 symbols per character. Keeping the first 7 hex characters gives just 16⁷ ≈ 268 million keys, far short of 365 billion, so that version fails. Write the hash bits in base 62 first, then keep 7 characters.',
        'Cutting a hash short means two different URLs can end up with the same 7 characters: a **collision**. One fix is to append a predefined string and hash again, repeating until there is no collision.',
      ],
      whatChanged: ['+ hash(longURL) → base 62 → first 7 chars'],
      facts: ['f10', 'f11', 'f13', 'f14', 'f15', 'f26'],
      scene: scene(
        'A web server hashes the long URL, keeps 7 base 62 characters, and checks the table to see if they are already taken.',
        [user(), lb(), web({ state: 'active', badge: 'hash → first 7' }), db({ state: 'active' })],
        [edge('u-lb', 'user', 'lb', { active: true, label: 'POST /shorten' }), edge('lb-web', 'lb', 'web', { active: true }), edge('web-db', 'web', 'db', { active: true, bidirectional: true, label: 'taken?' })],
        [packet('u-lb'), packet('lb-web', { delayMs: 900 }), packet('web-db', { delayMs: 1800 }), packet('web-db', { style: 'response', reverse: true, delayMs: 2700 })],
      ),
    }),
    step({
      id: 'collision-cost',
      short: 'Collision checks',
      kind: 'break',
      title: 'Every new URL now costs a database lookup, maybe several',
      body: [
        'In SDI1’s flow, the server asks the database whether a short URL exists before it inserts. When there is a collision, it appends, hashes and asks again. That gets expensive at about 1,160 writes per second.',
        'The check alone does not reserve the key: two servers can both see it as free and both insert it. So make `shortURL` a **unique** column and let the insert itself decide. The database rejects the second insert, and that server retries with the next candidate.',
        'A **Bloom filter** (lesson 27) can cut the lookups: it answers “definitely not in the set” or “maybe in the set”. Only a “maybe” needs the database.',
      ],
      callouts: [
        callout('good-to-know', 'What a Bloom filter buys', 'It is space-efficient and tests whether an element is a member of a set. It never misses a key that is there, but it can say “maybe” for a key that is not, so it skips most database checks without ever replacing the unique constraint.', ['f16', 'f28']),
      ],
      whatChanged: ['+ Bloom filter in front of the table', '+ Unique constraint on shortURL'],
      facts: ['f4', 'f15', 'f16', 'f27', 'f28'],
      scene: scene(
        'The web server checks a Bloom filter, then inserts into a table with a unique shortURL. A collision forces a second hash and a second try.',
        [user(), lb(), web({ state: 'slow', badge: 'collision → retry' }), node('bloom', 'cache', 'Bloom filter', 9, 1, { state: 'new', sub: 'maybe / definitely not' }), db({ state: 'slow' })],
        [edge('u-lb', 'user', 'lb', { active: true }), edge('lb-web', 'lb', 'web', { active: true }), edge('web-bloom', 'web', 'bloom', { active: true, label: 'seen?' }), edge('web-db', 'web', 'db', { active: true, label: 'insert (unique)' })],
        [packet('web-bloom'), packet('web-db', { delayMs: 900 }), packet('web-bloom', { delayMs: 1800 }), packet('web-db', { delayMs: 2700 })],
      ),
    }),
    step({
      id: 'base62',
      short: 'Option B: base 62',
      kind: 'technique',
      title: 'Option B: get a unique ID, write it in base 62',
      body: [
        'Ask a **unique ID generator** (lesson 47) for a new number, then write that number in **base 62**: digits 0–9, then a–z for 10–35, then A–Z for 36–61. For example, 11157 = 2 × 62² + 55 × 62 + 59 → `2TX`.',
        'The full flow: if the long URL is already in the table, return its short URL. Otherwise get an ID, convert it, and insert one row. In SDI1’s example, ID 2009215674938 becomes `zn9edcu`. Distinct IDs give distinct keys as long as every key uses the same case-sensitive base 62 alphabet, so keys cannot collide.',
        'One catch: two requests for the same new long URL can both miss the “already in the table?” check at once. If you promise one short URL per long URL, enforce it with a unique constraint on `longURL` too.',
      ],
      callouts: [
        callout('warning', 'The hard part moved', 'Generating globally unique IDs in a distributed system is challenging. That is the whole topic of lesson 47.', ['f22']),
      ],
      whatChanged: ['+ ID generator', 'Short URL = base62(ID)', '− Collision checks'],
      metrics: [example('example', 'ID → short URL', '2009215674938 → zn9edcu', ['f21'], true)],
      facts: ['f17', 'f19', 'f20', 'f21', 'f22', 'f27'],
      scene: scene(
        'The web server gets a new ID from the ID generator, converts it to base 62, and inserts the row.',
        [user(), lb(), web({ state: 'active', badge: 'base62(id)' }), db({ state: 'active' }), idgen({ state: 'new' })],
        [edge('u-lb', 'user', 'lb', { active: true, label: 'POST /shorten' }), edge('lb-web', 'lb', 'web', { active: true }), edge('web-id', 'web', 'idgen', { active: true, bidirectional: true, label: 'next ID' }), edge('web-db', 'web', 'db', { active: true, label: 'insert zn9edcu' })],
        [packet('u-lb'), packet('lb-web', { delayMs: 900 }), packet('web-id', { delayMs: 1800 }), packet('web-id', { style: 'response', reverse: true, delayMs: 2700 }), packet('web-db', { delayMs: 3600 })],
      ),
    }),
    step({
      id: 'redirect-cache',
      short: 'Cache the redirects',
      kind: 'technique',
      title: 'Serve redirects from a cache in front of the table',
      body: [
        'Reads outnumber writes, so put the `<shortURL, longURL>` mapping in a **cache** (lesson 19). A click goes to the load balancer, then a web server. On a cache hit, the server answers right away with a redirect whose `Location` header holds the long URL. On a miss, it reads the table first.',
        'If the short URL is not in the table either, the user most likely entered an invalid short URL.',
      ],
      whatChanged: ['+ Cache for short → long'],
      facts: ['f23', 'f29'],
      scene: scene(
        'A click goes through the load balancer to a web server, which finds the long URL in the cache and redirects the browser.',
        [user(), lb({ state: 'active' }), web({ state: 'active' }), cache({ state: 'new', badge: 'hit' }), db(), idgen(), target({ sub: LONG })],
        [edge('u-lb', 'user', 'lb', { active: true, label: 'GET /zn9edcu' }), edge('lb-web', 'lb', 'web', { active: true }), edge('web-cache', 'web', 'cache', { active: true, bidirectional: true }), edge('web-db', 'web', 'db', { label: 'on miss' }), edge('web-id', 'web', 'idgen'), edge('u-target', 'user', 'target', { style: 'response', active: true, label: 'redirected' })],
        [packet('u-lb'), packet('lb-web', { delayMs: 900 }), packet('web-cache', { delayMs: 1800 }), packet('web-cache', { style: 'response', reverse: true, delayMs: 2700 }), packet('u-target', { style: 'response', delayMs: 3600 })],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: '301 vs 302, A vs B',
      kind: 'tradeoff',
      title: 'Two choices to defend: redirect code and key scheme',
      body: [
        '**301 (permanent)**: cacheable by default, so a browser that cached it sends repeat clicks straight to the long URL, skipping your servers. Good for cutting load. **302 (temporary)**: repeat requests come back to you first. Better for analytics such as click rate and click source. Send cache controls such as `Cache-Control: no-store` with it so nothing caches the redirect.',
        '**Hash + collision check**: fixed 7-character length, no ID generator, but collisions to resolve, and the keys follow no sequential ID pattern. **Base 62 of an ID**: no collisions, but it needs an ID generator, the length grows with the ID, and sequential IDs make the next short URL easy to guess.',
      ],
      callouts: [
        callout('warning', 'Guessable links', 'If IDs go up by 1, anyone can find the next short URL, which can be a security concern.', ['f19']),
      ],
      facts: ['f7', 'f8', 'f9', 'f18', 'f19', 'f29', 'f30'],
      scene: scene(
        'With a cached 301 the browser goes straight to the long-URL site on repeat clicks. With an uncached 302, repeat clicks pass through the shortener.',
        [user({ badge: 'cached 301' }), lb(), web({ state: 'active', sub: '302: sees repeat clicks' }), cache(), db(), idgen(), target({ state: 'active', sub: LONG })],
        [edge('u-lb', 'user', 'lb', { label: '302 path' }), edge('lb-web', 'lb', 'web'), edge('web-cache', 'web', 'cache', { bidirectional: true }), edge('web-db', 'web', 'db'), edge('web-id', 'web', 'idgen'), edge('u-target', 'user', 'target', { active: true, label: '301: direct' })],
        [packet('u-target', { count: 2 }), packet('u-lb', { delayMs: 600 })],
      ),
    }),
    step({
      id: 'scale-out',
      short: 'Scale and protect',
      kind: 'case',
      title: 'Wrap-up: scale it out and protect it',
      body: [
        'The web tier holds no state, so add or remove servers as traffic changes. Scale the database with **replication** and **sharding**. Put a **rate limiter** in front: it caps requests under its configured rules, such as per IP address, which reduces the impact of a flood of shortening requests.',
        'If the business wants to know how many people click a link and when, add an analytics pipeline, which pairs naturally with 302 redirects.',
      ],
      whatChanged: ['+ Rate limiter', '+ More web servers', '+ DB replicas / shards'],
      facts: ['f9', 'f24'],
      scene: scene(
        'A rate limiter drops requests over its limit, more stateless web servers share the load, and the table has a replica.',
        [user(), node('rl', 'gateway', 'Rate limiter', 3, 5, { state: 'new', sub: 'per IP' }), lb({ state: 'active' }), web({ state: 'active', sub: 'stateless · ×N' }), cache({ state: 'active' }), db({ state: 'active' }), node('replica', 'replica', 'Replica', 11, 7, { state: 'new' }), idgen()],
        [edge('u-rl', 'user', 'rl', { active: true }), edge('rl-lb', 'rl', 'lb', { active: true }), edge('lb-web', 'lb', 'web', { active: true }), edge('web-cache', 'web', 'cache', { bidirectional: true }), edge('web-db', 'web', 'db'), edge('db-rep', 'db', 'replica', { style: 'replication', active: true }), edge('web-id', 'web', 'idgen')],
        [packet('u-rl', { count: 3 }), packet('u-rl', { delayMs: 300, dropAt: 0.9, count: 2 }), packet('rl-lb', { delayMs: 900 }), packet('db-rep', { style: 'replication', delayMs: 1200 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: estimate, key, generate, cache',
      body: [
        'Size it: about 1,160 writes and 11,600 reads per second, and 365 billion URLs over 10 years in SDI1’s scenario. That makes a 7-character key from 62 symbols enough.',
        'Generate keys either by hashing with collision checks (a Bloom filter helps, a unique constraint decides) or by writing a unique ID in base 62. Store pairs in a table, serve redirects from a cache, and choose 301 for lower load or 302 for analytics.',
      ],
      facts: ['f4', 'f9', 'f13', 'f16', 'f20', 'f23', 'f27'],
      scene: scene(
        'The final design: load balancer, stateless web servers, cache, URL table and ID generator.',
        [user(), lb({ state: 'active' }), web({ state: 'active' }), cache({ state: 'active' }), db({ state: 'active' }), idgen({ state: 'active' }), target({ sub: LONG })],
        [edge('u-lb', 'user', 'lb', { active: true }), edge('lb-web', 'lb', 'web', { active: true }), edge('web-cache', 'web', 'cache', { active: true, bidirectional: true }), edge('web-db', 'web', 'db', { active: true }), edge('web-id', 'web', 'idgen', { active: true }), edge('u-target', 'user', 'target', { style: 'response' })],
        [packet('u-lb'), packet('lb-web', { delayMs: 900 }), packet('web-cache', { delayMs: 1800 })],
      ),
    }),
  ],
  wwh: {
    why: [
      'Users want a much shorter alias that redirects to the original long URL.',
      'At SDI1’s scale (about 11,600 redirects per second), the design has to make reads cheap and keys short.',
    ],
    when: [
      'Hash + collision resolution when you want fixed-length keys, no ID generator, and keys with no sequential ID pattern.',
      'Base 62 of a unique ID when you want no collisions and have a reliable ID generator.',
      '301 when cutting server load matters most; 302 when you need click analytics.',
    ],
    whenNot: [
      'Do not keep the whole mapping in one server’s memory; it is limited and expensive.',
      'Do not use sequential IDs with base 62 if guessable short URLs are a security concern.',
    ],
    how: [
      'Estimate writes, reads and total records; choose the smallest key length n with 62ⁿ ≥ the total, and make every key character use all 62 symbols.',
      'Store <id, shortURL, longURL> in a table behind a POST shorten endpoint and a GET endpoint that redirects with a Location header.',
      'Generate the key by hash + collision check (with a Bloom filter) or by base 62 of a unique ID; the key only proposes a slot, and the table maps it back to the long URL. Put a unique constraint on shortURL.',
      'Cache short → long for redirects, rate-limit shortening, and scale the stateless web tier.',
    ],
    tradeoffs: [
      'Hash: fixed length and no sequential pattern, but collisions cost database checks.',
      'Base 62: no collisions, but needs an ID generator and can be guessable.',
      '301 lowers load but hides repeat clicks once cached; a 302 sent with no-store keeps repeat clicks coming back but costs more traffic.',
    ],
    facts: ['f4', 'f6', 'f9', 'f10', 'f12', 'f13', 'f16', 'f18', 'f19', 'f20', 'f23', 'f24', 'f27', 'f29', 'f30'],
  },
  quiz: [
    {
      q: 'Short URLs use 62 characters and must cover 365 billion URLs. What is the shortest key length that works?',
      options: ['5', '6', '7', '8'],
      answer: 2,
      explain: '62⁶ is about 57 billion, too few; 62⁷ is about 3.5 trillion, which covers 365 billion. That holds only if each character can be any of the 62 symbols; 7 hex characters would give just 268 million.',
      facts: ['f13', 'f26'],
    },
    {
      q: 'The product team wants the shortener to record repeat requests for each short link. Which redirect should you use?',
      options: [
        '301, because browsers cache it',
        '302 with no-store, so repeat requests come back to the shortener',
        'Either one; they behave the same',
        'Neither; serve the page directly',
      ],
      answer: 1,
      explain: 'With a 302 that nothing caches, repeat requests still go to the shortening service first, so it can track click rate and source. A 301 is cacheable by default, so repeat requests can skip the shortener.',
      facts: ['f8', 'f9', 'f29', 'f30'],
    },
    {
      q: 'Which statement about base 62 conversion of a unique ID is true?',
      options: [
        'It needs a collision check on every insert',
        'It always gives exactly 7 characters',
        'It cannot collide, but sequential IDs make the next short URL easy to guess',
        'It needs no other component',
      ],
      answer: 2,
      explain: 'Distinct IDs written with the same case-sensitive base 62 alphabet give distinct keys, so they cannot collide. But the scheme depends on an ID generator, its length grows with the ID, and IDs that increase by 1 are guessable.',
      facts: ['f19'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A URL shortener creates a shorter alias for a long URL, such as https://tinyurl.com/y7keocwj, and clicking the alias redirects to the original URL.", cite: "SDI1 p.120" },
    { id: 'f2', claim: "In SDI1's scenario, 100 million URLs are generated per day, the short URL should be as short as possible, it may use digits 0–9 and letters a–z and A–Z, and for simplicity short URLs cannot be deleted or updated.", cite: "SDI1 p.120" },
    { id: 'f3', claim: "The basic use cases are URL shortening (long URL in, much shorter URL out), URL redirecting (short URL in, redirect to the original), and high availability, scalability and fault tolerance.", cite: "SDI1 p.120" },
    { id: 'f4', claim: "SDI1's estimate: 100 million / 24 / 3600 ≈ 1,160 writes per second; assuming a 10:1 read-to-write ratio, about 11,600 reads per second; running for 10 years means 100 million × 365 × 10 = 365 billion records.", cite: "SDI1 p.120" },
    { id: 'f5', claim: "SDI1 assumes an average URL length of 100 and writes the 10-year storage requirement as \"365 billion * 100 bytes * 10 years = 365 TB\".", cite: "SDI1 p.120" },
    { id: 'f6', claim: "The design needs two REST endpoints: POST api/v1/data/shorten with the long URL as its one parameter, returning the short URL, and GET api/v1/shortUrl, returning the long URL for HTTP redirection.", cite: "SDI1 p.121" },
    { id: 'f7', claim: "A 301 redirect means the URL has moved permanently, so the browser caches the response and later requests for the same short URL go straight to the long URL server, not the shortener.", cite: "SDI1 p.122" },
    { id: 'f8', claim: "A 302 redirect means the URL has moved temporarily, so later requests for the same short URL still go to the shortening service first.", cite: "SDI1 p.122" },
    { id: 'f9', claim: "If the priority is reducing server load, 301 makes sense because only the first request for a URL reaches the shortener; if analytics matters, 302 is a better choice because it makes tracking click rate and click source easier.", cite: "SDI1 p.122" },
    { id: 'f10', claim: "The most intuitive way to implement redirecting is a hash table of <shortURL, longURL> pairs: longURL = hashTable.get(shortURL), then redirect.", cite: "SDI1 p.122" },
    { id: 'f11', claim: "SDI1 requires that each long URL hash to one hashValue and that each hashValue can be mapped back to its long URL; in SDI1's redirect flow that mapping back is a lookup of the stored pair (longURL = hashTable.get(shortURL)), not a reversal of the hash.", cite: "SDI1 pp.122–123" },
    { id: 'f12', claim: "Storing everything in a hash table is a good starting point but not feasible for real-world systems, because memory is limited and expensive; a better option is a relational table with columns id, shortURL and longURL.", cite: "SDI1 p.124" },
    { id: 'f13', claim: "The hash value uses 62 possible characters (10 + 26 + 26), so its length is the smallest n with 62^n ≥ 365 billion; 62^6 = 56,800,235,584 is too few, and 62^7 ≈ 3.5 trillion is more than enough, so the length is 7.", cite: "SDI1 pp.124–125" },
    { id: 'f14', claim: "Well-known hash functions such as CRC32, MD5 and SHA-1 give values that are too long; even the shortest, CRC32 (5cb54054 for SDI1's example URL), is more than 7 characters.", cite: "SDI1 p.125" },
    { id: 'f15', claim: "Keeping the first 7 characters of a hash can cause collisions; they can be resolved by recursively appending a predefined string until there is no collision.", cite: "SDI1 p.125" },
    { id: 'f16', claim: "This collision resolution works but checking the database for an existing short URL on every request is expensive; a Bloom filter, a space-efficient probabilistic test for set membership, can improve performance.", cite: "SDI1 p.126" },
    { id: 'f17', claim: "Base 62 conversion maps 0–9 to \"0\"–\"9\", 10–35 to \"a\"–\"z\" and 36–61 to \"A\"–\"Z\"; for example 11157 = 2 × 62² + 55 × 62 + 59, which is [2, T, X], so the short URL is https://tinyurl.com/2TX.", cite: "SDI1 pp.126–127" },
    { id: 'f18', claim: "Comparing the approaches: hash + collision resolution has a fixed short-URL length, needs no unique ID generator and must resolve collisions; SDI1 also lists the next short URL as impossible to figure out, which supports only the narrower point that the keys do not follow a sequential ID pattern.", cite: "SDI1 p.127" },
    { id: 'f19', claim: "Base 62 conversion gives a short URL whose length grows with the ID, depends on a unique ID generator, cannot collide because IDs are unique (distinct IDs give distinct keys when every key uses the same case-sensitive base 62 encoding), and makes the next short URL easy to figure out if IDs increase by 1, which can be a security concern.", cite: "SDI1 pp.126–127" },
    { id: 'f20', claim: "SDI1's shortening flow uses base 62: check whether the long URL is already in the database and, if so, return its short URL; otherwise get a new unique ID from the ID generator, convert it with base 62, and save a row with the ID, short URL and long URL.", cite: "SDI1 p.128" },
    { id: 'f21', claim: "In SDI1's example, the long URL https://en.wikipedia.org/wiki/Systems_design gets ID 2009215674938 from the generator, which converts to the short URL \"zn9edcu\".", cite: "SDI1 p.128" },
    { id: 'f22', claim: "Generating globally unique IDs in a highly distributed environment is challenging; SDI1 refers back to its unique ID generator chapter for solutions.", cite: "SDI1 pp.128–129" },
    { id: 'f23', claim: "Because there are more reads than writes, the <shortURL, longURL> mapping is stored in a cache; a click goes through the load balancer to a web server, which returns the long URL from the cache if present, otherwise from the database; if it is not in the database either, the user likely entered an invalid short URL.", cite: "SDI1 p.129" },
    { id: 'f24', claim: "Wrap-up talking points: a rate limiter helps filter out requests by IP address or other filtering rules when malicious users send an overwhelmingly large number of shortening requests; the web tier is stateless, so it scales by adding or removing servers; database replication and sharding are common scaling techniques; and analytics can answer how many people click a link and when.", cite: "SDI1 p.130" },
    { id: 'f25', claim: "SDI1's 365 billion records already cover 10 years, so its storage line counts the decade twice: 365 billion × 100 bytes = 3.65 × 10^13 bytes ≈ 36.5 TB, and that figure covers only the long-URL bytes, not short keys, IDs, row and index overhead, or replicas.", cite: "SDI1 p.120 (corrected arithmetic)" },
    { id: 'f26', claim: "The hash values SDI1 compares in Table 8-2 are hexadecimal strings (CRC32 gives 5cb54054), so each character is one of only 16 symbols; 7 hex characters give 16^7 = 268,435,456 keys, far fewer than 365 billion, so a 7-character key is enough only when each character can be any of the 62 symbols.", cite: "SDI1 pp.124–125 (corrected arithmetic)" },
    { id: 'f27', claim: "Checking whether a value such as a username is taken and then creating it is not safe under snapshot isolation when two users try at the same time; a unique constraint is a simple solution, because the second transaction that tries to register the value is aborted for violating the constraint.", cite: "DDIA p.263" },
    { id: 'f28', claim: "A Bloom filter query returns either \"possibly in set\" or \"definitely not in set\": false positives are possible, false negatives are not.", cite: "Wikipedia: Bloom filter (lead)" },
    { id: 'f29', claim: "The server SHOULD send a Location header with a 301 (Moved Permanently) or 302 (Found) response, holding the URI to go to, and the user agent MAY use it for automatic redirection; a 301 response is heuristically cacheable unless the method definition or explicit cache controls say otherwise.", cite: "RFC 9110 §15.4.2–15.4.3" },
    { id: 'f30', claim: "A cache must not store a response that carries the no-store cache directive; without explicit permission to store it (such as public, max-age or an Expires header), a cache may store a response only if its status code is defined as heuristically cacheable.", cite: "RFC 9111 §3, §5.2.2.5" },
  ],
}

export default lesson
