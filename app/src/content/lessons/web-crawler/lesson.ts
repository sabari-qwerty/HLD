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

// Host names, queue counts and server counts in the scenes are illustrative. The pipeline follows SDI1 Figure 9-4 (f16).
const site = (n: number, label: string, extra: Partial<DNode> = {}) => node(`site${n}`, 'server', label, 11, 1 + n * 3, extra)
const sites = (extra: (n: number) => Partial<DNode> = () => ({})) =>
  [site(0, 'news.example', extra(0)), site(1, 'wiki.example', extra(1)), site(2, 'shop.example', extra(2))]

// Pipeline layout shared by the "pipeline" and "dedupe" steps.
const pFrontier = (extra: Partial<DNode> = {}) => node('frontier', 'queue', 'URL Frontier', 1, 3, { sub: 'to download', ...extra })
const pSeeds = (extra: Partial<DNode> = {}) => node('seeds', 'note', 'Seed URLs', 1, 0, extra)
const pDownloader = (extra: Partial<DNode> = {}) => node('dl', 'worker', 'HTML Downloader', 4, 3, extra)
const pDns = (extra: Partial<DNode> = {}) => node('dns', 'dns', 'DNS Resolver', 4, 0, extra)
const pWeb = (extra: Partial<DNode> = {}) => node('web', 'region', 'The web', 7, 0, extra)
const pParser = (extra: Partial<DNode> = {}) => node('parser', 'service', 'Content Parser', 7, 3, { sub: 'validate HTML', ...extra })
const pContentSeen = (extra: Partial<DNode> = {}) => node('cseen', 'cache', 'Content Seen?', 10, 3, { sub: 'page hashes', ...extra })
const pStore = (extra: Partial<DNode> = {}) => node('store', 'storage', 'Content Storage', 12, 0, extra)
const pExtractor = (extra: Partial<DNode> = {}) => node('extract', 'service', 'URL Extractor', 10, 6, extra)
const pFilter = (extra: Partial<DNode> = {}) => node('filter', 'service', 'URL Filter', 7, 6, extra)
const pUrlSeen = (extra: Partial<DNode> = {}) => node('useen', 'cache', 'URL Seen?', 4, 6, { sub: 'Bloom filter', ...extra })
const pUrlStore = (extra: Partial<DNode> = {}) => node('ustore', 'database', 'URL Storage', 1, 6, { sub: 'visited URLs', ...extra })

const lesson: Lesson = {
  num: 98,
  slug: 'web-crawler',
  title: 'Web crawler',
  summary: 'Design a crawler for the book’s scenario of a billion pages a month: a pipeline that skips duplicates, a URL frontier that stays polite and puts important pages first, and downloaders spread over many servers.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['message-queues', 'bloom-filters-sketches', 'sharding', 'consistent-hashing'],
  learn: [
    'The crawl loop: download, extract links, repeat',
    'Skip repeated pages and URLs with hashes and a Bloom filter',
    'Download one page at a time per host, using per-host queues',
    'Put useful and stale pages first with front queues',
    'Spread downloaders across servers and cache DNS',
  ],
  steps: [
    step({
      id: 'crawl-the-web',
      short: 'Crawl a billion pages',
      kind: 'problem',
      title: 'Crawl the web at search-engine scale',
      body: [
        'A search engine collects web pages to build a local index. A **web crawler** (also called a robot or spider) does the collecting: start from a few pages, follow their links, and keep collecting.',
        'In the book’s interview scenario the crawler fetches 1 billion HTML pages a month, must pick up new and edited pages, keeps pages for up to 5 years and ignores duplicate content.',
        'Under the book’s stated assumptions, that is about 400 pages every second, 800 at peak, and roughly 30 PB of storage if pages are kept for the full five years.',
      ],
      callouts: [
        callout('good-to-know', 'Not just search', 'Crawlers are also used to archive the web, to mine it for data such as company reports, and to monitor it for copyright and trademark infringement.', ['f2']),
      ],
      metrics: [
        metric('pages', 'Pages per month', '1 billion', ['f4'], { illustrative: true }),
        metric('qps', 'Pages per second', '~400 (peak 800)', ['f6'], { illustrative: true, emphasis: true }),
        metric('storage', 'Storage, 5 years', '30 PB', ['f6'], { illustrative: true }),
      ],
      facts: ['f1', 'f2', 'f4', 'f6'],
      scene: scene(
        'A crawler starts from seed URLs, fetches pages from websites and saves them for the search index. The three sites and their names are illustrative; the volumes are the book’s scenario.',
        [
          node('seeds', 'note', 'Seed URLs', 1, 4),
          node('crawler', 'server', 'Crawler', 5, 4, { state: 'active' }),
          node('index', 'storage', 'Page store', 5, 7, { sub: 'for the search index' }),
          ...sites(),
        ],
        [
          edge('s-c', 'seeds', 'crawler', { label: 'start here', active: true }),
          edge('c-site0', 'crawler', 'site0', { active: true, bidirectional: true }),
          edge('c-site1', 'crawler', 'site1', { active: true, bidirectional: true }),
          edge('c-site2', 'crawler', 'site2', { active: true, bidirectional: true }),
          edge('c-i', 'crawler', 'index', { style: 'async', label: 'save HTML' }),
        ],
        [
          packet('s-c'),
          packet('c-site0', { delayMs: 900 }), packet('c-site0', { style: 'response', reverse: true, delayMs: 1800 }),
          packet('c-site1', { delayMs: 1100 }), packet('c-site1', { style: 'response', reverse: true, delayMs: 2000 }),
          packet('c-site2', { delayMs: 1300 }), packet('c-site2', { style: 'response', reverse: true, delayMs: 2200 }),
          packet('c-i', { style: 'async', delayMs: 2400 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'one-loop',
      short: 'One loop, one queue',
      kind: 'naive',
      title: 'First try: one server and a FIFO queue of URLs',
      body: [
        'The basic algorithm is short. Take a URL from a list, download the page, pull out its links, add them to the list, and repeat.',
        'A beginner puts the list in one first-in, first-out queue and runs the loop on one server. Visiting pages in the order their links were found is a **breadth-first search** of the web, which crawlers commonly use: it finishes the pages one link from the seeds before the pages two links away, and so on. Depth-first is usually a poor fit because the web can be very deep.',
        'This loop has no memory yet. Every link it finds goes back on the queue, including links to pages it has already fetched. A visited check, added later, is what stops those repeats.',
      ],
      whatChanged: ['+ One FIFO queue of URLs', '+ One crawl loop'],
      facts: ['f3', 'f17'],
      scene: scene(
        'One crawler server takes URLs from a FIFO queue, downloads pages and pushes every link it finds back onto the queue, even ones it has seen before. The three sites are illustrative.',
        [
          node('queue', 'queue', 'URL queue', 1, 4, { sub: 'FIFO', state: 'active' }),
          node('crawler', 'server', 'Crawler', 5, 4, { state: 'active', sub: 'download → extract' }),
          ...sites(),
        ],
        [
          edge('q-c', 'queue', 'crawler', { label: 'next URL', active: true }),
          edge('c-site1', 'crawler', 'site1', { active: true, bidirectional: true }),
          edge('c-q', 'crawler', 'queue', { style: 'async', label: 'new links', active: true }),
        ],
        [
          packet('q-c'),
          packet('c-site1', { delayMs: 900 }),
          packet('c-site1', { style: 'response', reverse: true, delayMs: 1800 }),
          packet('c-q', { style: 'async', delayMs: 2700, count: 3 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'same-again',
      short: 'Same pages again',
      kind: 'break',
      title: 'It keeps fetching what it already has',
      body: [
        'Pages link to each other all the time, so the same URL is found again and again. Re-queuing it adds server load and can trap the crawler in a loop.',
        'Different URLs can also serve the same content. Research the book cites found that 29% of web pages are duplicated content, and without a check each copy is stored again.',
      ],
      metrics: [metric('dupes', 'Duplicated pages', '29%', ['f11'], { emphasis: true })],
      facts: ['f11', 'f15'],
      scene: scene(
        'The same URL is queued again and again, and a second copy of one page lands in storage. The counts shown are illustrative.',
        [
          node('queue', 'queue', 'URL queue', 1, 4, { sub: 'FIFO', state: 'slow', badge: '/home queued ×3' }),
          node('crawler', 'server', 'Crawler', 5, 4, { state: 'slow' }),
          node('index', 'storage', 'Page store', 5, 7, { state: 'failed', badge: 'same page twice' }),
          ...sites((n) => (n === 1 ? { state: 'active' } : { state: 'dimmed' })),
        ],
        [
          edge('q-c', 'queue', 'crawler', { label: '/home again', active: true }),
          edge('c-site1', 'crawler', 'site1', { active: true, bidirectional: true }),
          edge('c-q', 'crawler', 'queue', { style: 'error', label: 'links back to /home', active: true }),
          edge('c-i', 'crawler', 'index', { style: 'error', label: 'duplicate', active: true }),
        ],
        [
          packet('q-c', { count: 2 }),
          packet('c-site1', { delayMs: 900, count: 2 }),
          packet('c-q', { style: 'error', delayMs: 1800, count: 3 }),
          packet('c-i', { style: 'error', delayMs: 2200 }),
        ],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'flood-host',
      short: 'One host is flooded',
      kind: 'break',
      title: 'Parallel threads hammer one website',
      body: [
        'To go faster you add threads. But most links on a page point back to the same host, so a FIFO queue can hand many threads URLs from the same site at the same time.',
        'Without limits a crawler can send thousands of requests a second to one website. That is **impolite**, can overwhelm its servers, and can even look like a denial-of-service attack.',
        'Plain FIFO order has a second problem: it ignores priority, so a low-value page can be crawled before an important one.',
      ],
      metrics: [metric('rate', 'Requests to one site', 'thousands / sec', ['f19'], { emphasis: true })],
      facts: ['f18', 'f19'],
      scene: scene(
        'Three crawler threads all download from the same website, which turns red while the other sites sit idle. Thread and site counts are illustrative.',
        [
          node('queue', 'queue', 'URL queue', 1, 4, { sub: 'all wiki.example', state: 'slow' }),
          node('t1', 'worker', 'Thread 1', 5, 1, { state: 'active' }),
          node('t2', 'worker', 'Thread 2', 5, 4, { state: 'active' }),
          node('t3', 'worker', 'Thread 3', 5, 7, { state: 'active' }),
          ...sites((n) => (n === 1 ? { state: 'failed', badge: 'overwhelmed' } : { state: 'dimmed' })),
        ],
        [
          edge('q-t1', 'queue', 't1'), edge('q-t2', 'queue', 't2'), edge('q-t3', 'queue', 't3'),
          edge('t1-site1', 't1', 'site1', { style: 'error', active: true }),
          edge('t2-site1', 't2', 'site1', { style: 'error', active: true }),
          edge('t3-site1', 't3', 'site1', { style: 'error', active: true }),
        ],
        [
          packet('t1-site1', { style: 'error', count: 3 }),
          packet('t2-site1', { style: 'error', count: 3, delayMs: 200 }),
          packet('t3-site1', { style: 'error', count: 3, delayMs: 400 }),
        ],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'pipeline',
      short: 'Split into a pipeline',
      kind: 'technique',
      title: 'Split the loop into a pipeline of components',
      body: [
        'The book breaks the loop into parts. The **URL Frontier** holds URLs still to download. The **HTML Downloader** takes URLs from it, asks the **DNS Resolver** for the IP address of each URL’s hostname, and fetches the page over HTTP using the full URL.',
        'A separate **Content Parser** validates the HTML, because malformed pages cause problems and waste storage, and parsing inside the crawl server would slow it down.',
        'The **URL Extractor** pulls links out and makes them absolute. The **URL Filter** drops unwanted file types, error links and blacklisted sites. Only URLs that pass every check go back into the Frontier.',
      ],
      callouts: [
        callout('key-idea', 'Two kinds of crawl state', 'Most modern crawlers split state into “to be downloaded” (the Frontier) and “already downloaded” (URL Storage, which holds visited URLs). A URL waiting in the Frontier is only enqueued; it is not visited until its page has been downloaded. URL Seen? and Content Seen? both look up stored state before letting work through.', ['f8', 'f15', 'f16', 'f38']),
      ],
      whatChanged: ['+ URL Frontier', '+ Downloader + DNS Resolver', '+ Parser, Extractor, Filter', '+ Content Seen? and URL Seen?'],
      facts: ['f7', 'f8', 'f9', 'f10', 'f13', 'f14', 'f15', 'f16', 'f38'],
      scene: scene(
        'The crawl pipeline (SDI1 Figure 9-4): Frontier, Downloader with DNS, Parser, Content Seen? (looks up Content Storage), Extractor, Filter, URL Seen? (looks up stored URLs), and back to the Frontier.',
        [pSeeds(), pFrontier({ state: 'active' }), pDownloader({ state: 'active' }), pDns(), pWeb(), pParser(), pContentSeen(), pStore(), pExtractor(), pFilter(), pUrlSeen(), pUrlStore()],
        [
          edge('seeds-f', 'seeds', 'frontier', { label: 'seeds', active: true }),
          edge('f-dl', 'frontier', 'dl', { active: true }),
          edge('dl-dns', 'dl', 'dns', { style: 'handshake', label: 'IP?', bidirectional: true }),
          edge('dl-web', 'dl', 'web', { bidirectional: true, label: 'GET page' }),
          edge('dl-p', 'dl', 'parser', { active: true }),
          edge('p-cs', 'parser', 'cseen', { active: true }),
          edge('cs-store', 'cseen', 'store', { style: 'handshake', bidirectional: true, label: 'stored? / save new' }),
          edge('cs-x', 'cseen', 'extract', { active: true }),
          edge('x-fl', 'extract', 'filter', { active: true }),
          edge('fl-us', 'filter', 'useen', { active: true }),
          edge('us-ust', 'useen', 'ustore', { style: 'handshake', bidirectional: true, label: 'seen?' }),
          edge('us-f', 'useen', 'frontier', { label: 'unseen URLs', active: true }),
        ],
        [
          packet('f-dl'), packet('dl-dns', { style: 'handshake', delayMs: 600 }), packet('dl-web', { delayMs: 1000 }),
          packet('dl-p', { delayMs: 1800 }), packet('p-cs', { delayMs: 2600 }), packet('cs-x', { delayMs: 3400 }),
          packet('x-fl', { delayMs: 4200 }), packet('fl-us', { delayMs: 5000 }), packet('us-f', { delayMs: 5800 }),
        ],
        ['request', 'handshake', 'async'],
      ),
    }),
    step({
      id: 'dedupe',
      short: 'Seen before? Skip it',
      kind: 'technique',
      title: 'Check content and URLs before doing more work',
      body: [
        '**Content Seen?** compares a hash of each new page with hashes of pages already stored. Comparing two pages character by character is slow at this scale; comparing hashes is fast. The book treats a matching hash as a duplicate: the same content already came from a different URL, so the page is discarded.',
        'Dropping a duplicate before link extraction also drops its links. Relative links are turned into absolute URLs using the page’s own address, so a copy at a different URL could have produced different links, and a few may be missed.',
        '**URL Seen?** remembers URLs already visited or already waiting in the Frontier, so a link found many times is queued only once. A Bloom filter or a hash table is the usual way to build it (see the Bloom filter lesson). A Bloom filter can answer “seen” for a URL it has never seen (a false positive), so a few new pages may be skipped; it never answers “new” for a URL it has seen.',
      ],
      callouts: [
        callout('good-to-know', 'Storage mixes disk and memory', 'Most stored pages live on disk because the data set is too big for memory; popular content is kept in memory to cut latency.', ['f12']),
      ],
      whatChanged: ['Duplicate page dropped', 'Repeated URL dropped'],
      facts: ['f11', 'f12', 'f13', 'f15', 'f16', 'f37'],
      scene: scene(
        'A page whose hash matches a stored one is treated as a duplicate and dropped at Content Seen?, and a URL already seen is dropped before it reaches the Frontier.',
        [pFrontier(), pDownloader(), pParser({ state: 'active' }), pContentSeen({ state: 'active', badge: 'hash matches' }), pStore(), pExtractor({ state: 'active' }), pFilter({ state: 'active' }), pUrlSeen({ state: 'active', badge: 'already seen' }), pUrlStore()],
        [
          edge('f-dl', 'frontier', 'dl'),
          edge('dl-p', 'dl', 'parser', { active: true }),
          edge('p-cs', 'parser', 'cseen', { active: true, label: 'page B = page A?' }),
          edge('cs-store', 'cseen', 'store', { style: 'handshake', bidirectional: true, label: 'stored?' }),
          edge('cs-x', 'cseen', 'extract', { active: true }),
          edge('x-fl', 'extract', 'filter', { active: true }),
          edge('fl-us', 'filter', 'useen', { active: true }),
          edge('us-ust', 'useen', 'ustore', { style: 'handshake', bidirectional: true, label: 'seen?' }),
          edge('us-f', 'useen', 'frontier', { label: 'only new URLs', active: true }),
        ],
        [
          packet('dl-p'),
          packet('p-cs', { delayMs: 900, dropAt: 0.9 }),
          packet('cs-x', { delayMs: 1800 }),
          packet('x-fl', { delayMs: 2700 }),
          packet('fl-us', { delayMs: 3600, count: 2 }),
          packet('us-f', { delayMs: 4500, dropAt: 0.2 }),
        ],
        ['request', 'handshake'],
      ),
    }),
    step({
      id: 'polite-queues',
      short: 'One queue per host',
      kind: 'technique',
      title: 'Politeness: one page at a time per host',
      body: [
        'The fix for flooding is to download **one page at a time from each host**, with an optional delay between downloads.',
        'A **queue router** uses a mapping table to put each URL into the FIFO queue for its host, so every queue holds one host’s URLs. A **queue selector** ties each worker thread to one queue, and the worker downloads from it one page at a time.',
        'In the diagram, three threads (an illustrative count) still run in parallel, but each one talks to a different website.',
      ],
      whatChanged: ['+ Queue router + mapping table', '+ One FIFO queue per host', '+ Queue selector'],
      facts: ['f20'],
      scene: scene(
        'A queue router sorts URLs into per-host queues; each worker reads one queue and downloads one page at a time, with an optional delay. Host names and counts are illustrative.',
        [
          node('router', 'gateway', 'Queue router', 1, 3, { state: 'active' }),
          node('map', 'database', 'Mapping table', 1, 6, { sub: 'host → queue' }),
          node('b1', 'queue', 'b1', 4, 1, { sub: 'news.example' }),
          node('b2', 'queue', 'b2', 4, 4, { sub: 'wiki.example' }),
          node('b3', 'queue', 'b3', 4, 7, { sub: 'shop.example' }),
          node('selector', 'gateway', 'Queue selector', 7, 4),
          node('w1', 'worker', 'Worker 1', 10, 1, { state: 'active', tag: '1 page, optional delay' }),
          node('w2', 'worker', 'Worker 2', 10, 4, { state: 'active', tag: '1 page, optional delay' }),
          node('w3', 'worker', 'Worker 3', 10, 7, { state: 'active', tag: '1 page, optional delay' }),
        ],
        [
          edge('r-map', 'router', 'map', { style: 'handshake', bidirectional: true }),
          edge('r-b1', 'router', 'b1', { active: true }), edge('r-b2', 'router', 'b2', { active: true }), edge('r-b3', 'router', 'b3', { active: true }),
          edge('b1-s', 'b1', 'selector'), edge('b2-s', 'b2', 'selector'), edge('b3-s', 'b3', 'selector'),
          edge('s-w1', 'selector', 'w1', { active: true }), edge('s-w2', 'selector', 'w2', { active: true }), edge('s-w3', 'selector', 'w3', { active: true }),
        ],
        [
          packet('r-b1'), packet('r-b2', { delayMs: 300 }), packet('r-b3', { delayMs: 600 }),
          packet('s-w1', { delayMs: 1400, durationMs: 1400 }), packet('s-w2', { delayMs: 1700, durationMs: 1400 }), packet('s-w3', { delayMs: 2000, durationMs: 1400 }),
        ],
        ['request', 'handshake'],
      ),
    }),
    step({
      id: 'priority-queues',
      short: 'Important pages first',
      kind: 'technique',
      title: 'Priority: front queues decide what to crawl first',
      body: [
        'Not every page matters equally. The book’s example: a company’s home page is worth crawling before a random forum post that mentions the same keyword.',
        'A **Prioritizer** scores each URL by usefulness, for example PageRank, site traffic or how often the page changes. It puts the URL into a front queue for that priority. A selector picks among the front queues at random, but with a bias towards high priority.',
        'The finished **URL frontier** has two layers: front queues for priority, then the per-host back queues from the last step for politeness.',
      ],
      callouts: [
        callout('key-idea', 'Freshness', 'Pages are added, edited and deleted all the time, so a crawler must periodically recrawl pages it has already downloaded. Recrawling everything is expensive. The book lists options: recrawl based on each page’s update history, or recrawl important pages first and more often. Because URL Seen? blocks URLs it already knows, a recrawl needs its own path back into the frontier; the scheduler in the diagram is one way to draw that, not a component the book names.', ['f15', 'f23']),
      ],
      whatChanged: ['+ Prioritizer', '+ Front queues f1–f3 (illustrative count)', '+ Recrawl path for pages already seen', 'Back queues keep politeness'],
      facts: ['f15', 'f21', 'f22', 'f23', 'f36'],
      scene: scene(
        'New URLs and scheduled recrawls of already-downloaded pages enter the prioritizer, which sends them to high, medium and low front queues; a biased selector feeds the per-host back queues. The recrawl scheduler is a design illustration.',
        [
          node('newurls', 'note', 'New URLs', 1, 1, { sub: 'from URL Seen?' }),
          node('recrawl', 'note', 'Recrawl schedule', 1, 7, { sub: 'pages already downloaded' }),
          node('prio', 'service', 'Prioritizer', 1, 4, { state: 'active', sub: 'PageRank, traffic…' }),
          node('f1', 'queue', 'f1', 4, 1, { sub: 'high', state: 'active' }),
          node('f2', 'queue', 'f2', 4, 4, { sub: 'medium' }),
          node('f3', 'queue', 'f3', 4, 7, { sub: 'low' }),
          node('fsel', 'gateway', 'Front selector', 7, 4, { sub: 'biased random' }),
          node('back', 'queue', 'Back queues', 10, 4, { sub: 'one per host' }),
          node('workers', 'worker', 'Workers', 10, 7),
        ],
        [
          edge('n-p', 'newurls', 'prio', { active: true }),
          edge('r-p', 'recrawl', 'prio', { style: 'async', label: 'revisit' }),
          edge('p-f1', 'prio', 'f1', { active: true }), edge('p-f2', 'prio', 'f2'), edge('p-f3', 'prio', 'f3'),
          edge('f1-s', 'f1', 'fsel', { active: true, label: 'picked most' }), edge('f2-s', 'f2', 'fsel'), edge('f3-s', 'f3', 'fsel'),
          edge('s-back', 'fsel', 'back', { active: true }),
          edge('back-w', 'back', 'workers', { active: true }),
        ],
        [
          packet('n-p'), packet('r-p', { style: 'async', delayMs: 300 }),
          packet('p-f1', { delayMs: 900 }), packet('f1-s', { delayMs: 1800, count: 3 }), packet('f2-s', { delayMs: 2200 }),
          packet('s-back', { delayMs: 2700, count: 2 }), packet('back-w', { delayMs: 3600 }),
        ],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'scale-out',
      short: 'Spread the downloaders',
      kind: 'technique',
      title: 'Spread the crawl over many servers',
      body: [
        'For high performance, the book distributes crawl jobs over many servers, each running many threads. The URL space is partitioned so each downloader owns a subset of URLs (see the sharding lesson). **Consistent hashing** spreads that load and lets you add or remove downloaders.',
        'The book does not say which key to hash. Hashing the full URL could send two pages from one host to two servers at once and break the one-page-per-host rule. This design hashes the **hostname** instead, so each host is owned by one downloader and its per-host queue stays in one place.',
        'DNS can become a bottleneck: many DNS interfaces are synchronous, and a response takes from 10 to 200 ms. The book keeps its own **DNS cache** of hostname-to-IP mappings, refreshed periodically by cron jobs, to avoid calling DNS frequently. Whether each server keeps its own cache or they share one is a design choice the book leaves open. A **short timeout** stops a thread waiting on a host that never answers.',
        'The Frontier itself could hold hundreds of millions of URLs. The book keeps most of them on disk and buffers enqueues and dequeues in memory.',
      ],
      callouts: [
        callout('good-to-know', 'Survive restarts', 'Crawl state and data are saved to storage, so a disrupted crawl can be restarted by loading them back. For large crawls the book says hundreds or even thousands of download servers may be needed, and the key is to keep them stateless.', ['f29', 'f33']),
      ],
      whatChanged: ['+ Consistent hashing of hostnames over downloaders', '+ DNS cache', '+ Short timeouts', 'Frontier on disk + memory buffers'],
      metrics: [
        metric('dns', 'DNS lookup', '10–200 ms', ['f27']),
        metric('servers', 'Downloader servers', '3'),
      ],
      facts: ['f24', 'f26', 'f27', 'f28', 'f29', 'f33'],
      scene: scene(
        'The Frontier hashes each URL’s hostname to one of three downloader servers, so every host has a single owner; a downloader reads a cached IP, and a request to an unresponsive host times out. The server count, host names and the shared DNS cache are illustrative design choices.',
        [
          node('frontier', 'queue', 'URL Frontier', 1, 4, { sub: 'disk + memory buffers' }),
          node('ring', 'gateway', 'Consistent hashing', 4, 4, { state: 'active', sub: 'key: hostname' }),
          node('d1', 'worker', 'Downloader 1', 7, 1, { state: 'new' }),
          node('d2', 'worker', 'Downloader 2', 7, 4, { state: 'new' }),
          node('d3', 'worker', 'Downloader 3', 7, 7, { state: 'new' }),
          node('dnsc', 'cache', 'DNS cache', 11, 1, { sub: 'refreshed by cron' }),
          node('host', 'server', 'Website', 11, 4, { state: 'active' }),
          node('slow', 'server', 'Silent host', 11, 7, { state: 'slow', badge: 'no answer' }),
        ],
        [
          edge('f-r', 'frontier', 'ring', { active: true }),
          edge('r-d1', 'ring', 'd1', { active: true, label: 'news.example' }), edge('r-d2', 'ring', 'd2', { active: true, label: 'wiki.example' }), edge('r-d3', 'ring', 'd3', { active: true, label: 'slow.example' }),
          edge('d1-dns', 'd1', 'dnsc', { style: 'handshake', bidirectional: true, active: true, label: 'cached IP' }),
          edge('d2-host', 'd2', 'host', { bidirectional: true, active: true }),
          edge('d3-slow', 'd3', 'slow', { style: 'error', broken: true, label: 'timeout, move on' }),
        ],
        [
          packet('f-r'), packet('r-d1', { delayMs: 800 }), packet('r-d2', { delayMs: 900 }), packet('r-d3', { delayMs: 1000 }),
          packet('d1-dns', { style: 'handshake', delayMs: 1800 }),
          packet('d2-host', { delayMs: 1800 }), packet('d2-host', { style: 'response', reverse: true, delayMs: 2700 }),
          packet('d3-slow', { style: 'error', delayMs: 1800, dropAt: 0.7 }),
        ],
        ['request', 'response', 'handshake', 'error'],
      ),
    }),
    step({
      id: 'traps-and-rules',
      short: 'Traps and house rules',
      kind: 'tradeoff',
      title: 'The web fights back: rules, traps and noise',
      body: [
        'Before crawling a site, a crawler should read its **robots.txt** and follow it; the file says which pages crawlers may download. The book caches the file and fetches it again periodically.',
        'A **spider trap** is a page that loops a crawler forever, such as an endlessly deep directory path. A maximum URL length helps, but there is no one-size-fits-all fix; a person can spot trap sites by their huge page counts and exclude them or add custom filters.',
        'Ads, code snippets and spam URLs have little value and should be excluded where possible. Parsing the downloaded HTML finds the links already written in it, but some sites generate links on the fly with JavaScript or AJAX, and parsing alone misses those. When the crawl needs them, the book renders the page first (server-side, or dynamic, rendering) and then parses it.',
      ],
      callouts: [
        callout('warning', 'Every check costs something', 'Politeness means one page at a time per host, prioritization needs a score for every URL, and finding JavaScript-generated links means rendering pages before parsing them. Each one buys a better crawl with extra work or extra waiting.', ['f5', 'f20', 'f21', 'f34']),
      ],
      facts: ['f25', 'f31', 'f32', 'f34'],
      scene: scene(
        'The downloader reads robots.txt first; a trap URL with a repeating path is dropped by the URL filter.',
        [
          node('dl', 'worker', 'Downloader', 2, 4, { state: 'active' }),
          node('robots', 'cache', 'robots.txt cache', 2, 1, { sub: 'refreshed periodically' }),
          node('site', 'server', 'Website', 7, 1, { state: 'active' }),
          node('trap', 'server', 'Trap site', 7, 7, { state: 'failed', badge: '/foo/bar/foo/bar/…' }),
          node('filter', 'service', 'URL Filter', 7, 4, { sub: 'max URL length' }),
          node('frontier', 'queue', 'Frontier', 11, 4),
        ],
        [
          edge('dl-robots', 'dl', 'robots', { style: 'handshake', bidirectional: true, active: true, label: 'allowed?' }),
          edge('dl-site', 'dl', 'site', { bidirectional: true, active: true }),
          edge('trap-f', 'trap', 'filter', { style: 'error', active: true, label: 'endless links' }),
          edge('f-fr', 'filter', 'frontier', { active: true, label: 'sane URLs only' }),
        ],
        [
          packet('dl-robots', { style: 'handshake' }),
          packet('dl-site', { delayMs: 900 }),
          packet('trap-f', { style: 'error', delayMs: 600, count: 3, dropAt: 0.95 }),
          packet('f-fr', { delayMs: 1600 }),
        ],
        ['request', 'handshake', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'A crawler is a queue with good manners',
      body: [
        'The core loop is simple: download, extract links, queue the new ones. Scale is what makes it hard.',
        'Hashes and a URL Seen? check stop repeated work. Front queues choose what matters; per-host back queues keep the crawler polite. Many stateless downloaders, a DNS cache and short timeouts keep it fast, and saved crawl state lets it restart.',
      ],
      callouts: [
        callout('key-idea', 'Four goals to name in an interview', 'Scalability, robustness, politeness and extensibility. New content types are added by plugging in modules, such as a PNG downloader.', ['f5', 'f30']),
      ],
      facts: ['f3', 'f5', 'f7', 'f11', 'f15', 'f16', 'f22', 'f27', 'f28', 'f29', 'f30', 'f33'],
      scene: scene(
        'The full design: seeds feed a two-layer frontier, many downloaders fetch pages, and the pipeline returns only new URLs.',
        [
          pSeeds(),
          node('frontier', 'queue', 'URL Frontier', 1, 3, { sub: 'front + back queues', state: 'active' }),
          node('dl', 'worker', 'Downloaders', 4, 3, { state: 'active', sub: 'many servers' }),
          node('dns', 'cache', 'DNS cache', 4, 0),
          pWeb(),
          pParser(),
          pContentSeen(),
          pStore(),
          pExtractor(),
          pFilter(),
          pUrlSeen(),
          pUrlStore(),
        ],
        [
          edge('seeds-f', 'seeds', 'frontier'),
          edge('f-dl', 'frontier', 'dl', { active: true }),
          edge('dl-dns', 'dl', 'dns', { style: 'handshake', bidirectional: true }),
          edge('dl-web', 'dl', 'web', { bidirectional: true, active: true }),
          edge('dl-p', 'dl', 'parser', { active: true }),
          edge('p-cs', 'parser', 'cseen', { active: true }),
          edge('cs-store', 'cseen', 'store', { style: 'handshake', bidirectional: true, label: 'stored?' }),
          edge('cs-x', 'cseen', 'extract', { active: true }),
          edge('x-fl', 'extract', 'filter', { active: true }),
          edge('fl-us', 'filter', 'useen', { active: true }),
          edge('us-ust', 'useen', 'ustore', { style: 'handshake', bidirectional: true, label: 'seen?' }),
          edge('us-f', 'useen', 'frontier', { active: true }),
        ],
        [
          packet('f-dl'), packet('dl-web', { delayMs: 700 }), packet('dl-p', { delayMs: 1600 }), packet('p-cs', { delayMs: 2400 }),
          packet('cs-x', { delayMs: 3200 }), packet('x-fl', { delayMs: 4000 }), packet('fl-us', { delayMs: 4800 }), packet('us-f', { delayMs: 5600 }),
        ],
        ['request', 'handshake', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Search engines collect pages to build a local index; crawlers also serve web archiving, web mining and web monitoring.',
      'A naive loop re-fetches duplicates, can loop forever and can overwhelm a single website.',
    ],
    when: [
      'When you need to discover new or updated content by starting from a few pages and following their links.',
      'When the set of pages is too large for one machine, so work has to be partitioned across many downloaders.',
    ],
    whenNot: [
      'For a small job, such as a school project, you may not need all of this: the book notes such a crawler can take only a few hours to build.',
      'Do not crawl paths that a site’s robots.txt disallows.',
    ],
    how: [
      'Keep URLs still to download in a URL Frontier and pass each page through parse, dedupe, extract, filter and URL-seen stages.',
      'Use front queues for priority and one back queue per host for politeness.',
      'Partition URLs across stateless downloaders with consistent hashing (keep each host on one downloader), cache DNS, use short timeouts and save crawl state.',
    ],
    tradeoffs: [
      'Politeness limits how fast any single site can be crawled.',
      'Recrawling keeps data fresh but costs time and resources, so the book suggests recrawling by update history or importance rather than recrawling every URL equally.',
      'A frontier on disk is durable and large but slower, so memory buffers sit in front of it.',
      'Spider traps have no general fix; some still need a person to exclude them.',
    ],
    facts: ['f1', 'f2', 'f5', 'f8', 'f35', 'f15', 'f16', 'f19', 'f20', 'f21', 'f22', 'f23', 'f24', 'f25', 'f26', 'f27', 'f28', 'f29', 'f31', 'f33'],
  },
  quiz: [
    {
      q: 'Two different URLs return the same HTML. Which component stops the second copy from being stored, and how?',
      options: [
        'URL Seen?, by checking a Bloom filter of URLs',
        'Content Seen?, by comparing a hash of the page with stored hashes',
        'The URL Filter, by blocking the file extension',
        'robots.txt, by disallowing the second URL',
      ],
      answer: 1,
      explain: 'The URLs differ, so URL Seen?, which tracks URLs, would let both through. Content Seen? compares page hashes and discards a page whose content is already stored.',
      facts: ['f11', 'f15', 'f16'],
    },
    {
      q: 'How does the book’s URL frontier keep the crawler polite?',
      options: [
        'It downloads pages in strict FIFO order',
        'It sends every host’s URLs to a separate back queue, and each worker downloads one page at a time from its queue',
        'It asks the DNS resolver to slow down',
        'It only crawls seed URLs',
      ],
      answer: 1,
      explain: 'A queue router and mapping table keep each back queue to one host, and a queue selector ties each worker to one queue, so a host sees one download at a time.',
      facts: ['f20', 'f22'],
    },
    {
      q: 'Why does the book add its own DNS cache to the downloaders?',
      options: [
        'DNS lookups can block threads and take 10 to 200 ms each',
        'robots.txt requires it',
        'It removes duplicate pages',
        'It makes the Frontier durable',
      ],
      answer: 0,
      explain: 'Many DNS interfaces are synchronous, so a slow lookup can block crawler threads. Caching name-to-IP mappings avoids frequent DNS calls.',
      facts: ['f27'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A web crawler, also called a robot or spider, is widely used by search engines to discover new or updated content; it starts by collecting a few pages and then follows the links on those pages to collect new content.", cite: "SDI1 p.132" },
    { id: 'f2', claim: "Crawlers are used for search engine indexing (the most common use case, for example Googlebot), web archiving, web mining and web monitoring.", cite: "SDI1 pp.132–133" },
    { id: 'f3', claim: "The basic crawler algorithm is: given a set of URLs, download the pages they address, extract URLs from those pages, add the new URLs to the list to download, and repeat; the book says a vastly scalable crawler is far more complex than this.", cite: "SDI1 p.134" },
    { id: 'f4', claim: "In the book's interview scenario the crawler is for search engine indexing, collects 1 billion HTML pages per month, must handle newly added or edited pages, stores pages for up to 5 years, and ignores pages with duplicate content.", cite: "SDI1 p.134" },
    { id: 'f5', claim: "The book lists four characteristics of a good crawler: scalability through parallelization, robustness against traps such as bad HTML, unresponsive servers, crashes and malicious links, politeness (not too many requests to one website in a short interval), and extensibility for new content types.", cite: "SDI1 p.134" },
    { id: 'f6', claim: "The book's estimate, built on stated assumptions: 1 billion pages a month is about 400 pages per second with a peak of 800; assuming a 500k average page, that is 500 TB a month and 30 PB to keep five years of content.", cite: "SDI1 pp.134–135" },
    { id: 'f7', claim: "Seed URLs are the crawl's starting point; a good seed lets the crawler traverse as many links as possible, and one strategy is to divide the URL space by locality (country) or by topic.", cite: "SDI1 p.136" },
    { id: 'f8', claim: "Most modern crawlers split crawl state into \"to be downloaded\" and \"already downloaded\"; the URL Frontier stores the URLs to be downloaded and can be thought of as a FIFO queue.", cite: "SDI1 p.136" },
    { id: 'f9', claim: "The HTML Downloader downloads web pages from the internet using the HTTP protocol, taking their URLs from the URL Frontier; to download a page it calls a DNS Resolver to get the IP address for the URL, for example www.wikipedia.org to an IP address.", cite: "SDI1 pp.137, 145" },
    { id: 'f10', claim: "Downloaded pages must be parsed and validated because malformed pages could provoke problems and waste storage; the content parser is a separate component because running it inside a crawl server would slow crawling down.", cite: "SDI1 p.137" },
    { id: 'f11', claim: "Research cited by the book found that 29% of web pages are duplicated content; a \"Content Seen?\" component detects it, and comparing hash values of two pages is efficient where comparing them character by character is slow.", cite: "SDI1 p.137" },
    { id: 'f12', claim: "In content storage, most content is kept on disk because the data set is too big for memory, while popular content is kept in memory to reduce latency.", cite: "SDI1 p.137" },
    { id: 'f13', claim: "The URL Extractor parses links out of HTML pages and turns relative paths into absolute URLs.", cite: "SDI1 p.137" },
    { id: 'f14', claim: "The URL Filter excludes certain content types, file extensions, error links and URLs on blacklisted sites.", cite: "SDI1 p.138" },
    { id: 'f15', claim: "\"URL Seen?\" tracks URLs that were already visited or are already in the Frontier, so the same URL is not added many times, which can increase server load and cause potential infinite loops; Bloom filters and hash tables are common ways to implement it.", cite: "SDI1 p.138" },
    { id: 'f16', claim: "In the book's workflow, the Downloader takes URLs from the Frontier and gets their IP addresses from DNS; the parser checks for malformed pages; \"Content Seen?\" checks whether the page is already in storage and discards it if so, because the same content at a different URL was already processed; links are extracted, filtered and passed to \"URL Seen?\", which checks whether each URL is already in storage; and only URLs not processed before are added to the Frontier.", cite: "SDI1 p.139" },
    { id: 'f17', claim: "The web can be seen as a directed graph with pages as nodes and links as edges; DFS is usually not a good choice because the depth can be very deep, while BFS, implemented with a FIFO queue, is commonly used by crawlers.", cite: "SDI1 p.140" },
    { id: 'f18', claim: "A plain FIFO BFS has two problems: most links on a page point back to the same host, so parallel downloads can flood that host, which is \"impolite\"; and standard BFS does not take URL priority into account.", cite: "SDI1 pp.140–141" },
    { id: 'f19', claim: "A crawler should generally avoid sending too many requests to the same host in a short period, which is considered impolite or can even be treated as a denial-of-service attack; without constraints a crawler can send thousands of requests per second to one website.", cite: "SDI1 p.141" },
    { id: 'f20', claim: "To enforce politeness, the book downloads one page at a time from a host, optionally with a delay between downloads: a queue router and a host-to-queue mapping table keep each FIFO queue to one host's URLs, and a queue selector maps each worker thread to one queue.", cite: "SDI1 pp.141–142" },
    { id: 'f21', claim: "URLs can be prioritized by usefulness, measured for example by PageRank, website traffic or update frequency; a Prioritizer computes priorities, each queue f1 to fn has a priority, and a queue selector picks queues at random with a bias towards higher priority.", cite: "SDI1 pp.142–143" },
    { id: 'f22', claim: "The book's URL frontier has front queues that manage prioritization and back queues that manage politeness.", cite: "SDI1 p.143" },
    { id: 'f23', claim: "A crawler must periodically recrawl downloaded pages to stay fresh, but recrawling every URL is time-consuming and resource intensive; strategies include recrawling based on a page's update history and recrawling important pages first and more often.", cite: "SDI1 pp.144–145" },
    { id: 'f24', claim: "In real-world search-engine crawls the frontier could hold hundreds of millions of URLs; keeping it all in memory is neither durable nor scalable and keeping it all on disk is slow, so the book keeps most URLs on disk with in-memory buffers for enqueue and dequeue that are periodically written to disk.", cite: "SDI1 p.145" },
    { id: 'f25', claim: "robots.txt (the Robots Exclusion Protocol) tells crawlers which pages they are allowed to download; a crawler should check it before crawling a site and follow its rules, and the book caches the file and downloads it again periodically.", cite: "SDI1 p.145" },
    { id: 'f26', claim: "In a distributed crawl, crawl jobs are spread over multiple servers that each run multiple threads, and the URL space is partitioned so each downloader is responsible for a subset of the URLs.", cite: "SDI1 p.145" },
    { id: 'f27', claim: "The DNS Resolver can be a bottleneck because many DNS interfaces are synchronous and a DNS response takes from 10 ms to 200 ms; the book keeps its own DNS cache of domain-name-to-IP-address mappings, updated periodically by cron jobs, to avoid calling DNS frequently.", cite: "SDI1 p.146" },
    { id: 'f28', claim: "Crawl servers can be distributed geographically so they sit closer to website hosts and download faster, and a short timeout makes the crawler stop waiting for a host that does not respond within a predefined time and crawl other pages instead.", cite: "SDI1 p.146" },
    { id: 'f29', claim: "For robustness the book uses consistent hashing to spread load among downloaders and add or remove downloader servers, saves crawl states and data so a disrupted crawl can be restarted, and relies on exception handling and data validation.", cite: "SDI1 pp.146–147" },
    { id: 'f30', claim: "For extensibility, new modules can be plugged in, for example a PNG Downloader for PNG files or a Web Monitor that looks for copyright and trademark infringement.", cite: "SDI1 p.147" },
    { id: 'f31', claim: "A spider trap is a page that causes a crawler to loop forever, such as an infinitely deep directory structure; setting a maximal URL length helps, but no one-size-fits-all solution exists, and trap sites are easy to spot by their unusually large number of pages, so a person can identify them and exclude them or add custom URL filters.", cite: "SDI1 pp.147–148" },
    { id: 'f32', claim: "Content with little or no value, such as advertisements, code snippets and spam URLs, is not useful to a crawler and should be excluded if possible.", cite: "SDI1 p.148" },
    { id: 'f33', claim: "For large-scale crawls, hundreds or even thousands of servers may be needed for download tasks, and the book says the key is to keep those servers stateless.", cite: "SDI1 p.149" },
    { id: 'f34', claim: "Many websites use scripts such as JavaScript or AJAX to generate links on the fly; if pages are downloaded and parsed directly, those dynamically generated links cannot be retrieved, so the book proposes performing server-side (dynamic) rendering first before parsing a page.", cite: "SDI1 p.149" },
    { id: 'f35', claim: "How hard a crawler is to build depends on its scale: it could be a small school project that takes only a few hours, or a gigantic project that needs continuous work from a dedicated engineering team.", cite: "SDI1 p.133" },
    { id: 'f36', claim: "The book's priority example: a random forum post about Apple products carries very different weight from posts on Apple's home page, so even though both contain the keyword it is sensible to crawl the home page first.", cite: "SDI1 p.142" },
    { id: 'f37', claim: "A Bloom filter query returns either \"possibly in set\" or \"definitely not in set\": false positives are possible, false negatives are not.", cite: "Wikipedia: Bloom filter (lead)" },
    { id: 'f38', claim: "URL Storage stores already visited URLs.", cite: "SDI1 p.138" },
  ],
}

export default lesson
