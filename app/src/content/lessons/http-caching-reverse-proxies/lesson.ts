import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const browser: DNode = { id: 'browser', kind: 'client', label: 'Browser', x: 1, y: 4, state: 'active' }
const browserCache: DNode = { id: 'bcache', kind: 'cache', label: 'Browser cache', sub: 'inside the browser', x: 4, y: 4, state: 'idle' }
const server: DNode = { id: 'origin', kind: 'server', label: 'Shop server', sub: 'origin', x: 10, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 21,
  slug: 'http-caching-reverse-proxies',
  title: 'HTTP caching & reverse proxies',
  summary: 'Stop a shop server from sending the same JavaScript file on every visit, first with browser caching, then with a shared reverse proxy.',
  level: 'Beginner',
  minutes: 10,
  prereqs: ['request-lifecycle', 'caching-patterns'],
  learn: [
    'Tell static resources from dynamic ones',
    'Read Cache-Control, ETag and 304 Not Modified',
    'Ship changes with new URLs, not new contents',
    'Explain why a reverse proxy cache helps more',
    'List other jobs a reverse proxy can do',
  ],
  steps: [
    {
      id: 'same-file', short: 'Same file, every visit', kind: 'problem', title: 'The server keeps sending the same file',
      body: [
        'A shop server sends two kinds of things. A **dynamic** resource, like your cart as JSON, is built for each request. A **static** resource, like `app.js` or `style.css`, is usually the same from one request to the next.',
        'Right now the browser downloads `app.js` from the server on every page view. The file has not changed, yet each visit costs a network call and server work.',
      ],
      facts: ['f1', 'f2'],
      callouts: [], whatChanged: [],
      metrics: [{ id: 'hits', label: 'Server requests per visit', value: '3', illustrative: true, facts: [] }],
      scene: {
        nodes: [browser, { ...server, state: 'slow', badge: 'busy' }],
        edges: [
          edge('get-js', 'browser', 'origin', { label: 'GET /app.js', bidirectional: true }),
        ],
        packets: [
          packet('get-js', 'request', { count: 3 }),
          packet('get-js', 'response', { reverse: true, delayMs: 900, count: 3 }),
        ],
        legend: ['request', 'response'],
        caption: 'The browser asks the shop server for the same app.js file again and again.',
      },
    },
    {
      id: 'mark-cacheable', short: 'Mark it cacheable', kind: 'technique', title: 'The server says how long a copy may be kept',
      body: [
        'Let the browser keep a copy. On the first visit, the browser cache finds nothing, so it fetches `app.js` from the server on the browser’s behalf.',
        'The reply carries two headers. `Cache-Control` says how long the copy may be used (its TTL). `ETag` is a version id for this exact file. The cache stores both and hands the file to the page.',
        'This only works for safe methods such as GET and HEAD, which do not change anything on the server.',
      ],
      facts: ['f3', 'f4', 'f5'],
      callouts: [], whatChanged: ['+ Browser cache', 'Replies carry Cache-Control and ETag'], metrics: [],
      scene: {
        nodes: [browser, { ...browserCache, state: 'new', badge: 'miss' }, { ...server, state: 'active' }],
        edges: [
          edge('page-cache', 'browser', 'bcache', { label: 'GET /app.js' }),
          edge('cache-origin', 'bcache', 'origin', { label: 'fetch on a miss' }),
          edge('origin-cache', 'origin', 'bcache', { style: 'response', label: 'Cache-Control + ETag' }),
        ],
        packets: [
          packet('page-cache', 'request', { once: true }),
          packet('cache-origin', 'request', { delayMs: 900, once: true }),
          packet('origin-cache', 'response', { delayMs: 1800, once: true }),
          packet('page-cache', 'response', { reverse: true, delayMs: 2700, once: true }),
        ],
        legend: ['request', 'response'],
        caption: 'On a miss the browser cache fetches app.js from the server and stores it with its Cache-Control and ETag headers.',
      },
    },
    {
      id: 'fresh-hit', short: 'Fresh: no network', kind: 'technique', title: 'A fresh copy is served without a network call',
      body: [
        'On the next visit, the cache checks the TTL. The copy has not expired, so it is **fresh**, and the cache returns it at once. The server never hears about it.',
        'The catch: the server might have changed `app.js` in the meantime. While the copy is fresh, the browser will not notice. Reads are not strongly consistent.',
      ],
      facts: ['f2', 'f6'],
      callouts: [{ kind: 'key-idea', body: 'A fresh hit skips the network, even if the origin already has a newer version.', facts: ['f2', 'f6'] }],
      whatChanged: ['Repeat visits skip the server'],
      metrics: [{ id: 'hits', label: 'Server requests per visit', value: '0', illustrative: true, facts: [] }],
      scene: {
        nodes: [browser, { ...browserCache, state: 'active', badge: 'fresh hit' }, { ...server, state: 'dimmed' }],
        edges: [
          edge('page-cache', 'browser', 'bcache', { label: 'GET /app.js', bidirectional: true }),
          edge('cache-origin', 'bcache', 'origin', { active: false }),
        ],
        packets: [
          packet('page-cache', 'request'),
          packet('page-cache', 'response', { reverse: true, delayMs: 600 }),
        ],
        legend: ['request', 'response'],
        caption: 'The browser cache answers by itself; the path to the server stays idle.',
      },
    },
    {
      id: 'revalidate', short: 'Stale: ask, get 304', kind: 'technique', title: 'A stale copy is checked before downloading again',
      body: [
        'After the TTL runs out, the copy is **stale**. The cache does not throw it away. It sends a GET with `If-None-Match` and the old ETag, asking “is there anything newer?”',
        'If the file changed, the server sends the new version. If not, it replies `304 Not Modified` with no file, and the cache keeps using its copy.',
      ],
      facts: ['f7'],
      callouts: [], whatChanged: ['Stale copies are revalidated with If-None-Match'], metrics: [],
      scene: {
        nodes: [browser, { ...browserCache, state: 'slow', badge: 'stale' }, { ...server, state: 'active' }],
        edges: [
          edge('cache-origin', 'bcache', 'origin', { label: 'If-None-Match: old ETag' }),
          edge('origin-cache', 'origin', 'bcache', { style: 'response', label: '304 Not Modified' }),
        ],
        packets: [
          packet('cache-origin', 'request'),
          packet('origin-cache', 'response', { delayMs: 900 }),
        ],
        legend: ['request', 'response'],
        caption: 'The stale cache asks the server with the old ETag and gets back 304 Not Modified.',
      },
    },
    {
      id: 'cache-a-year', short: 'Cache it a year', kind: 'naive', title: 'Beginner idea: make the TTL huge',
      body: [
        'Even a 304 is a round trip. So a beginner raises the TTL on `/app.js` as far as it goes, about a year, the longest HTTP allows, and keeps the same URL.',
        'Now repeat visits almost never reach the server. What happens on release day?',
      ],
      facts: ['f6', 'f7', 'f8'],
      callouts: [], whatChanged: ['/app.js cached for a year at the same URL'], metrics: [],
      scene: {
        nodes: [browser, { ...browserCache, badge: '/app.js · 1 year' }, { ...server, state: 'dimmed' }],
        edges: [
          edge('page-cache', 'browser', 'bcache', { label: 'GET /app.js', bidirectional: true }),
          edge('cache-origin', 'bcache', 'origin', { active: false }),
        ],
        packets: [packet('page-cache', 'request'), packet('page-cache', 'response', { reverse: true, delayMs: 600 })],
        legend: ['request', 'response'],
        caption: 'The browser keeps /app.js under the same URL for a year and stops asking the server.',
      },
    },
    {
      id: 'stuck-old', short: 'Stuck on old code', kind: 'break', title: 'Fresh cached copies can delay the release',
      body: [
        'The team ships a new `app.js` and a new `style.css`. Browsers holding a fresh copy keep returning the old file, because a fresh copy is served without asking the server.',
        'Releases that change several files have a second risk: a browser mixing an old `app.js` with a new `style.css`. The fix in the next step rules that mix out.',
      ],
      facts: ['f6', 'f9'],
      callouts: [{ kind: 'warning', body: 'If the file changes, a browser can keep using the old copy for the rest of its freshness lifetime.', facts: ['f6', 'f8'] }],
      whatChanged: ['New release on the server, old copy in the browser'], metrics: [],
      scene: {
        nodes: [
          { ...browser, state: 'failed', badge: 'old JS + new CSS?' },
          { ...browserCache, state: 'failed', sub: 'app.js (old)' },
          { ...server, state: 'active', badge: 'app.js (new)' },
        ],
        edges: [
          edge('page-cache', 'browser', 'bcache', { label: 'GET /app.js', bidirectional: true }),
          edge('cache-origin', 'bcache', 'origin', { style: 'error', broken: true, label: 'never asked' }),
        ],
        packets: [packet('page-cache', 'request'), packet('page-cache', 'response', { reverse: true, delayMs: 600 })],
        legend: ['request', 'response', 'error'],
        caption: 'The server has the new app.js, but the browser keeps serving its old fresh copy.',
      },
    },
    {
      id: 'new-url', short: 'New URL per version', kind: 'technique', title: 'Never change a file; publish a new one',
      body: [
        'Treat static files as **immutable**. Each version gets its own URL, like `/app.v2.js`. A URL’s contents never change, so it is safe to cache for a year.',
        'The page’s `index.html` points at the new script and stylesheet URLs together. A browser that reads the new index fetches both new files. One that still has the old index uses both old files. It never mixes them.',
      ],
      facts: ['f8', 'f9'],
      callouts: [],
      whatChanged: ['Static files get versioned URLs', 'index.html points at the current versions'], metrics: [],
      scene: {
        nodes: [
          { ...browser, badge: 'new index.html' },
          { ...browserCache, state: 'active', sub: 'app.v1.js · app.v2.js' },
          { ...server, state: 'active' },
        ],
        edges: [
          edge('page-cache', 'browser', 'bcache', { label: 'GET /app.v2.js' }),
          edge('cache-origin', 'bcache', 'origin', { label: 'miss: new URL' }),
          edge('origin-cache', 'origin', 'bcache', { style: 'response', label: 'app.v2.js' }),
        ],
        packets: [
          packet('page-cache', 'request', { once: true }),
          packet('cache-origin', 'request', { delayMs: 900, once: true }),
          packet('origin-cache', 'response', { delayMs: 1800, once: true }),
        ],
        legend: ['request', 'response'],
        caption: 'The new URL is a cache miss, so the browser fetches version 2 while version 1 stays untouched.',
      },
    },
    {
      id: 'reverse-proxy', short: 'One shared cache', kind: 'technique', title: 'Put a shared cache in front of the server',
      body: [
        'A browser cache helps the browser that holds it. With only browser caching, a browser that lacks the file fetches it from the origin.',
        'A **reverse proxy** sits on the server side and intercepts all traffic. Clients cannot tell it from the real server. It can serve the same cached file to many clients, so it cuts server load a lot more than per-browser caches do.',
      ],
      facts: ['f4', 'f7', 'f11', 'f12'],
      callouts: [{ kind: 'key-idea', body: 'Client cache: one copy per browser. Reverse proxy cache: one copy shared by all clients.', facts: ['f12'] }],
      whatChanged: ['+ Reverse proxy in front of the shop server'], metrics: [],
      scene: {
        nodes: [
          { id: 'a', kind: 'client', label: 'Visitor A', x: 1, y: 1, state: 'active' },
          { id: 'b', kind: 'client', label: 'Visitor B', x: 1, y: 4, state: 'active' },
          { id: 'c', kind: 'mobile', label: 'Visitor C', x: 1, y: 7, state: 'active' },
          { id: 'proxy', kind: 'cache', label: 'Reverse proxy', sub: 'shared cache', x: 6, y: 4, state: 'new', badge: 'hit' },
          { ...server, state: 'dimmed' },
        ],
        edges: [
          edge('a-proxy', 'a', 'proxy', { label: 'GET /app.v2.js', bidirectional: true }),
          edge('b-proxy', 'b', 'proxy', { bidirectional: true }),
          edge('c-proxy', 'c', 'proxy', { bidirectional: true }),
          edge('proxy-origin', 'proxy', 'origin', { active: false, label: 'fetch or revalidate' }),
        ],
        packets: [
          packet('a-proxy', 'request'), packet('a-proxy', 'response', { reverse: true, delayMs: 700 }),
          packet('b-proxy', 'request', { delayMs: 300 }), packet('b-proxy', 'response', { reverse: true, delayMs: 1000 }),
          packet('c-proxy', 'request', { delayMs: 600 }), packet('c-proxy', 'response', { reverse: true, delayMs: 1300 }),
        ],
        legend: ['request', 'response'],
        caption: 'Illustrative example: three visitors get app.v2.js from the shared cache without contacting the shop server.',
      },
    },
    {
      id: 'proxy-jobs', short: 'Proxy jobs, limits', kind: 'tradeoff', title: 'A middleman can do more, but only reads are cached',
      body: [
        'Because the proxy sees every request, it can also check who is calling, compress replies, rate-limit noisy IPs or users, and spread load over several servers. NGINX and HAProxy are common choices.',
        'Caching still covers only safe reads. POST, PUT and DELETE go to the server. That split works because reads usually outnumber writes by orders of magnitude.',
        'You can run your own proxy, or rent the same job as a managed service such as a CDN, which is the next lesson.',
      ],
      facts: ['f3', 'f10', 'f11', 'f13', 'f14'],
      callouts: [], whatChanged: ['Writes bypass the cache'], metrics: [],
      scene: {
        nodes: [
          { id: 'b', kind: 'client', label: 'Visitor', x: 1, y: 4, state: 'active' },
          { id: 'proxy', kind: 'cache', label: 'Reverse proxy', sub: 'auth · compress · rate-limit', x: 6, y: 4, state: 'active' },
          { ...server, x: 11, y: 1, label: 'Shop server 1' },
          { id: 'origin2', kind: 'server', label: 'Shop server 2', sub: 'origin', x: 11, y: 7, state: 'idle' },
        ],
        edges: [
          edge('b-proxy', 'b', 'proxy', { label: 'POST /cart' }),
          edge('proxy-origin', 'proxy', 'origin', { label: 'write: forward' }),
          edge('proxy-origin2', 'proxy', 'origin2', { active: false, label: 'load-balance' }),
        ],
        packets: [packet('b-proxy', 'request'), packet('proxy-origin', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'A POST passes through the reverse proxy to a shop server instead of being served from cache.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Cache reads close to the reader',
      body: [
        'Mark static files cacheable with `Cache-Control` and `ETag`. Fresh copies need no network call. Stale copies are revalidated. If the file is unchanged, the server replies `304 Not Modified`.',
        'Give every version a new URL so long TTLs are safe. Add a reverse proxy so one cached copy serves every client.',
      ],
      facts: ['f2', 'f5', 'f6', 'f7', 'f8', 'f11', 'f12'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          browser,
          { ...browserCache, x: 4, sub: 'per browser' },
          { id: 'proxy', kind: 'cache', label: 'Reverse proxy', sub: 'shared cache', x: 7, y: 4, state: 'active' },
          { ...server, x: 11 },
        ],
        edges: [
          edge('page-cache', 'browser', 'bcache', { bidirectional: true }),
          edge('cache-proxy', 'bcache', 'proxy', { label: 'miss / revalidate', bidirectional: true }),
          edge('proxy-origin', 'proxy', 'origin', { label: 'fetch or revalidate', active: false }),
        ],
        packets: [
          packet('page-cache', 'request'),
          packet('cache-proxy', 'request', { delayMs: 900 }),
          packet('cache-proxy', 'response', { reverse: true, delayMs: 1800 }),
        ],
        legend: ['request', 'response'],
        caption: 'A fresh browser copy can answer locally. Otherwise the request can go to the reverse proxy, which contacts the origin if it needs to fetch or revalidate the file.',
      },
    },
  ],
  wwh: {
    why: [
      'Static files rarely change, so caching them avoids network calls, lowers server load and cuts response time.',
      'A shared reverse proxy cache reduces server load far more than per-browser caches.',
    ],
    when: [
      'Use HTTP caching for safe GET and HEAD requests on resources that change rarely, like scripts and stylesheets.',
      'Add a reverse proxy when many clients fetch the same static files.',
    ],
    whenNot: [
      'Do not expect caching to cover writes: POST, PUT and DELETE are not cached.',
      'Avoid long TTLs on a URL whose contents you will change, since fresh copies are not rechecked.',
    ],
    how: [
      'Send Cache-Control with a TTL and an ETag version id; revalidate stale copies with If-None-Match and answer 304 Not Modified when nothing changed.',
      'Make static files immutable and publish each version under a new URL referenced from the index file.',
      'Run a reverse proxy such as NGINX or HAProxy in front of the server, or use a managed CDN.',
    ],
    tradeoffs: [
      'Fresh cached copies can be out of date, so reads are not strongly consistent.',
      'A reverse proxy adds a component you can run yourself or use as a managed service. It can also authenticate, compress, rate-limit and load-balance.',
    ],
    facts: ['f1', 'f2', 'f3', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14'],
  },
  quiz: [
    {
      q: 'A browser holds a fresh cached copy of app.js. The server changed the file a minute ago. What does the page get?',
      options: ['The new file, because the cache always checks first', 'The old cached copy, without asking the server', 'An error until the TTL runs out'],
      answer: 1,
      explain: 'While a copy is fresh, the cache returns it at once. It does not see server changes, so reads are not strongly consistent.',
      facts: ['f6'],
    },
    {
      q: 'A cached file is stale. The cache sends If-None-Match with the old ETag, and the file has not changed. What does the server send?',
      options: ['The full file again', '304 Not Modified', 'A new ETag and an empty 200'],
      answer: 1,
      explain: 'The server replies 304 Not Modified when there is no newer version, so the cache keeps its copy.',
      facts: ['f7'],
    },
    {
      q: 'Why does a reverse proxy cache cut server load more than browser caches do?',
      options: ['It stores files on the client', 'Its cache is shared by all clients', 'It also caches POST requests'],
      answer: 1,
      explain: 'One cached copy in the reverse proxy serves every client, while each browser cache only serves its own browser.',
      facts: ['f12'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A static resource such as a JavaScript or CSS file usually stays the same between requests, while a dynamic resource such as a JSON user profile is generated by the server for each request.", cite: "UDS p.163" },
    { id: 'f2', claim: "Because static resources rarely change, a client can cache them for a while so the next access needs no network call, which lowers server load and response time.", cite: "UDS p.163" },
    { id: 'f3', claim: "HTTP caching applies only to safe request methods that do not change server state, such as GET or HEAD.", cite: "UDS p.163" },
    { id: 'f4', claim: "On a miss, the client's local cache fetches the resource from the origin server for the client.", cite: "UDS p.163" },
    { id: 'f5', claim: "The server marks a resource as cacheable with a Cache-Control header giving how long to cache it (a TTL) and an ETag header carrying a version identifier; the cache stores the resource and returns it.", cite: "UDS p.164" },
    { id: 'f6', claim: "While a cached resource has not expired (it is fresh), the cache returns it at once, even though the server may have changed it meanwhile, so reads are not strongly consistent.", cite: "UDS p.164" },
    { id: 'f7', claim: "Once a resource expires it is stale; the cache sends a GET with a conditional header such as If-None-Match holding the old version id, and the server either returns the new version or replies 304 Not Modified.", cite: "UDS pp.164–165" },
    { id: 'f8', claim: "Ideally a static resource is immutable, so clients can cache it for up to a year (the longest the HTTP specification allows); to change it, publish it under a new URL so clients must fetch it.", cite: "UDS p.165" },
    { id: 'f9', claim: "With immutable resources, a new index HTML file can point at new URLs for the JavaScript and CSS bundles, so a client sees the old site or the new one but never a mix of the two.", cite: "UDS pp.165–166" },
    { id: 'f10', claim: "HTTP caching treats the read path (GET) differently from the write path (POST, PUT, DELETE) because reads are expected to outnumber writes by orders of magnitude, an instance of the CQRS pattern.", cite: "UDS p.166" },
    { id: 'f11', claim: "A reverse proxy is a server-side proxy that intercepts all communication with clients; clients cannot tell it apart from the real server, so they don't know an intermediary is there.", cite: "UDS p.166" },
    { id: 'f12', claim: "A reverse proxy commonly caches static resources; because this cache is shared by all clients, it cuts server load far more than any client-side cache can.", cite: "UDS p.166" },
    { id: 'f13', claim: "Besides caching, a reverse proxy can authenticate requests, compress responses, rate-limit requests from specific IPs or users, and load-balance across several servers.", cite: "UDS p.167" },
    { id: 'f14', claim: "NGINX and HAProxy are widely used reverse proxies, but many reverse-proxy uses are now offered as managed services, such as a CDN.", cite: "UDS p.167" },
  ],
}

export default lesson
