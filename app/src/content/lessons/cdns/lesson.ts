import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const reader: DNode = { id: 'reader', kind: 'client', label: 'Reader in Paris', x: 1, y: 6, state: 'active' }
const origin: DNode = { id: 'origin', kind: 'server', label: 'Origin', sub: 'San Francisco', x: 11, y: 2, state: 'idle' }
const edgeParis: DNode = { id: 'edge', kind: 'cdn', label: 'CDN edge', sub: 'near Paris', x: 4, y: 6, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 22,
  slug: 'cdns',
  title: 'CDNs (push vs pull)',
  summary: 'Serve a San Francisco site’s images to readers in Europe from servers near them, and choose between pulling content on demand and pushing it ahead of time.',
  level: 'Beginner',
  minutes: 11,
  prereqs: ['http-caching-reverse-proxies'],
  learn: [
    'Explain why distance alone makes a far server slow',
    'Follow a CDN miss and hit (pull)',
    'Tell pull from push distribution',
    'Weigh edge count, TTL and transfer cost',
    'Update or bypass cached files safely',
  ],
  steps: [
    {
      id: 'far-away', short: 'Readers far away', kind: 'problem', title: 'The server is on the wrong side of the world',
      body: [
        'A recipe site runs one origin server in San Francisco. Its photos, CSS and JavaScript load quickly for nearby readers. A reader in Paris waits much longer.',
        'No matter how fast the server is, a client on the other side of the world from it waits over 100 ms from network latency alone. Light can only go so fast. Long trips over the public internet also fail more often.',
      ],
      facts: ['f2', 'f3'],
      callouts: [], whatChanged: [],
      metrics: [{ id: 'rtt', label: 'Network latency alone', value: '> 100 ms', illustrative: true, facts: ['f3'] }],
      scene: {
        nodes: [reader, { ...origin, state: 'active' }],
        edges: [edge('far', 'reader', 'origin', { label: 'GET /img/cake.jpg', bidirectional: true })],
        packets: [packet('far', 'request', { durationMs: 1600 }), packet('far', 'response', { reverse: true, delayMs: 1600, durationMs: 1600 })],
        legend: ['request', 'response'],
        caption: 'Each image request from Paris travels all the way to San Francisco and back.',
      },
    },
    {
      id: 'proxy-at-home', short: 'Cache at the origin', kind: 'naive', title: 'Beginner idea: a reverse proxy cache at home',
      body: [
        'Last lesson’s fix was a shared reverse proxy cache. The team puts one in front of the origin, in San Francisco.',
        'The proxy’s cache is shared by every reader, so the origin does much less work.',
      ],
      facts: ['f20'],
      callouts: [], whatChanged: ['+ Reverse proxy cache next to the origin'], metrics: [],
      scene: {
        nodes: [reader, { id: 'proxy', kind: 'cache', label: 'Reverse proxy', sub: 'San Francisco', x: 8, y: 5, state: 'new', badge: 'hit' }, { ...origin, state: 'dimmed' }],
        edges: [edge('to-proxy', 'reader', 'proxy', { label: 'GET /img/cake.jpg', bidirectional: true }), edge('proxy-origin', 'proxy', 'origin', { active: false })],
        packets: [packet('to-proxy', 'request', { durationMs: 1500 }), packet('to-proxy', 'response', { reverse: true, delayMs: 1500, durationMs: 1500 })],
        legend: ['request', 'response'],
        caption: 'A cache beside the San Francisco origin answers this image request.',
      },
    },
    {
      id: 'still-far', short: 'Hits are still slow', kind: 'break', title: 'A cache hit across an ocean is still slow',
      body: [
        'The origin does less work. Even a cache hit still makes the long round trip between Paris and San Francisco.',
        'Serving a copy closer to the reader shortens that round trip.',
      ],
      facts: ['f2', 'f3', 'f20'],
      callouts: [{ kind: 'key-idea', body: 'Distance puts a lower bound on latency. A nearby copy can shorten the network trip.', facts: ['f2', 'f3'] }],
      whatChanged: [],
      metrics: [{ id: 'rtt', label: 'Network latency alone', value: '> 100 ms', illustrative: true, facts: ['f3'] }],
      scene: {
        nodes: [{ ...reader, state: 'slow', badge: 'still waiting' }, { id: 'proxy', kind: 'cache', label: 'Reverse proxy', sub: 'San Francisco', x: 8, y: 5, state: 'active', badge: 'hit' }, { ...origin, state: 'dimmed' }],
        edges: [edge('to-proxy', 'reader', 'proxy', { label: 'long trip', bidirectional: true, style: 'error' }), edge('proxy-origin', 'proxy', 'origin', { active: false })],
        packets: [packet('to-proxy', 'request', { durationMs: 1500 }), packet('to-proxy', 'response', { reverse: true, delayMs: 1500, durationMs: 1500 })],
        legend: ['request', 'response', 'error'],
        caption: 'Even a cache hit has to travel between Paris and San Francisco.',
      },
    },
    {
      id: 'edges-near-users', short: 'Servers near readers', kind: 'technique', title: 'A CDN puts caching servers near readers',
      body: [
        'A **CDN** is a network of caching servers (reverse proxies) spread across the world. The site’s image URLs use a domain the CDN provider gives you, so they resolve to CDN servers instead of your origin.',
        'One way to find the closest servers is **global DNS load balancing**: DNS guesses where the reader is from their IP and returns the closest clusters, also weighing congestion and cluster health.',
      ],
      facts: ['f1', 'f4', 'f5', 'f6'],
      callouts: [], whatChanged: ['+ CDN edge servers', 'Image URLs point at the CDN domain'], metrics: [],
      scene: {
        nodes: [
          reader,
          { id: 'dns', kind: 'dns', label: 'Global DNS LB', x: 1, y: 2, state: 'active', badge: '→ Paris edge' },
          { ...edgeParis, state: 'new' },
          { id: 'edge-tokyo', kind: 'cdn', label: 'CDN edge', sub: 'near Tokyo', x: 7, y: 1, state: 'dimmed' },
          { ...origin, state: 'dimmed' },
        ],
        edges: [
          edge('ask-dns', 'reader', 'dns', { label: 'cdn.example?', bidirectional: true }),
          edge('to-edge', 'reader', 'edge', { label: 'GET /img/cake.jpg' }),
        ],
        packets: [
          packet('ask-dns', 'request', { once: true }), packet('ask-dns', 'response', { reverse: true, delayMs: 700, once: true }),
          packet('to-edge', 'request', { delayMs: 1400, once: true }),
        ],
        legend: ['request', 'response'],
        caption: 'DNS sends the Paris reader to the nearby CDN edge rather than to the far origin.',
      },
    },
    {
      id: 'pull', short: 'Pull: fetch on a miss', kind: 'technique', title: 'Pull: the edge fetches a file the first time it is asked',
      body: [
        'Reader A asks the Paris edge for `cake.jpg`. The edge does not have it yet, so it fetches the file from the origin, keeps a copy for the TTL the origin sends, and returns it.',
        'Reader B asks a moment later. The TTL has not run out, so the edge answers from its cache. Only the first request paid for the long trip.',
        'This course calls this the **pull** style: you only point the CDN at your origin, and it pulls content when readers ask for it.',
      ],
      facts: ['f4', 'f5'],
      callouts: [], whatChanged: ['Edge caches cake.jpg after the first miss'],
      metrics: [
        { id: 'a', label: 'Reader A', value: 'miss', illustrative: true, facts: [] },
        { id: 'b', label: 'Reader B', value: 'hit', illustrative: true, facts: [] },
      ],
      scene: {
        nodes: [
          { id: 'ra', kind: 'client', label: 'Reader A', x: 1, y: 4, state: 'active' },
          { id: 'rb', kind: 'client', label: 'Reader B', x: 1, y: 7, state: 'active' },
          { ...edgeParis, x: 5, y: 5, state: 'active', badge: 'TTL running' },
          { ...origin, state: 'active' },
        ],
        edges: [
          edge('a-edge', 'ra', 'edge', { label: 'miss', bidirectional: true }),
          edge('edge-origin', 'edge', 'origin', { label: 'fetch once', bidirectional: true }),
          edge('b-edge', 'rb', 'edge', { label: 'hit', bidirectional: true }),
        ],
        packets: [
          packet('a-edge', 'request', { once: true }),
          packet('edge-origin', 'request', { delayMs: 900, once: true, durationMs: 1400 }),
          packet('edge-origin', 'response', { reverse: true, delayMs: 2300, once: true, durationMs: 1400 }),
          packet('a-edge', 'response', { reverse: true, delayMs: 3700, once: true }),
          packet('b-edge', 'request', { delayMs: 4800, once: true }),
          packet('b-edge', 'response', { reverse: true, delayMs: 5700, once: true }),
        ],
        legend: ['request', 'response'],
        caption: 'Reader A’s miss makes the edge fetch from the origin; Reader B is then served from the edge cache.',
      },
    },
    {
      id: 'push', short: 'Push: send it ahead', kind: 'technique', title: 'Push: your pipeline sends content to the CDN first',
      body: [
        'Some content is produced by your own system, like a newly uploaded video. In the video-sharing design from *System Design Interview*, the upload pipeline transcodes the video and then distributes it to the CDN. When a viewer presses play, it streams from the CDN.',
        'This course calls this the **push** style: your system decides what goes onto the CDN, before the first viewer asks.',
      ],
      facts: ['f16'],
      callouts: [{ kind: 'good-to-know', title: 'Naming', body: 'This lesson calls fetching on a viewer’s request “pull” and distributing content ahead of requests “push”.', facts: ['f5', 'f16'] }],
      whatChanged: ['+ Upload pipeline distributes videos to the CDN'], metrics: [],
      scene: {
        nodes: [
          { id: 'creator', kind: 'user', label: 'Creator', x: 11, y: 7, state: 'active' },
          { id: 'transcode', kind: 'worker', label: 'Transcoder', x: 11, y: 4, state: 'active' },
          { id: 'original', kind: 'storage', label: 'Original storage', x: 8, y: 7, state: 'active' },
          { id: 'store', kind: 'storage', label: 'Transcoded storage', x: 8, y: 1, state: 'active' },
          { ...edgeParis, x: 4, y: 4, state: 'new', badge: 'video ready' },
          { id: 'viewer', kind: 'client', label: 'Viewer', x: 1, y: 7, state: 'idle' },
        ],
        edges: [
          edge('up', 'creator', 'original', { label: 'upload' }),
          edge('fetch-original', 'transcode', 'original', { label: 'fetch original', bidirectional: true }),
          edge('save', 'transcode', 'store', { label: 'save' }),
          edge('push-edge', 'store', 'edge', { label: 'distribute', style: 'async' }),
          edge('play', 'viewer', 'edge', { label: 'play', active: false }),
        ],
        packets: [
          packet('up', 'request', { once: true }),
          packet('fetch-original', 'request', { delayMs: 900, once: true }),
          packet('fetch-original', 'response', { reverse: true, delayMs: 1800, once: true }),
          packet('save', 'request', { delayMs: 2700, once: true }),
          packet('push-edge', 'async', { delayMs: 3600, once: true }),
        ],
        legend: ['request', 'response', 'async'],
        caption: 'A new video is uploaded to original storage, fetched and transcoded, saved to transcoded storage, and is distributed to the CDN edge before anyone plays it.',
      },
    },
    {
      id: 'layers', short: 'Layers & fast paths', kind: 'technique', title: 'Behind the edge: more layers and a faster network',
      body: [
        'Rarely used files may be missing at the edge. A CDN can add **intermediate** caching clusters in fewer places that hold more of the content, so fewer misses go all the way to the origin.',
        'The network between those servers matters even more than the caches. Normal internet routing (BGP) picks paths mostly by hop count. The CDN picks low-latency, uncongested paths and keeps TCP connections open between its servers. That also speeds up dynamic replies that cannot be cached, and puts the CDN in front of your app to absorb DDoS traffic.',
      ],
      facts: ['f7', 'f8', 'f9', 'f10', 'f11'],
      callouts: [], whatChanged: ['+ Intermediate cache tier'], metrics: [],
      scene: {
        nodes: [
          reader,
          { ...edgeParis, state: 'active', badge: 'miss' },
          { id: 'mid', kind: 'cdn', label: 'Intermediate cache', sub: 'fewer sites, more content', x: 7, y: 4, state: 'new', badge: 'hit' },
          { ...origin, state: 'dimmed' },
        ],
        edges: [
          edge('to-edge', 'reader', 'edge', { bidirectional: true }),
          edge('edge-mid', 'edge', 'mid', { label: 'CDN network', bidirectional: true }),
          edge('mid-origin', 'mid', 'origin', { active: false, label: 'only if missing' }),
        ],
        packets: [
          packet('to-edge', 'request'),
          packet('edge-mid', 'request', { delayMs: 900 }),
          packet('edge-mid', 'response', { reverse: true, delayMs: 1800 }),
          packet('to-edge', 'response', { reverse: true, delayMs: 2700 }),
        ],
        legend: ['request', 'response'],
        caption: 'An edge miss is answered by an intermediate CDN cache over the CDN’s own network, without reaching the origin.',
      },
    },
    {
      id: 'tradeoffs', short: 'Edges, TTL, cost', kind: 'tradeoff', title: 'Every knob has a cost',
      body: [
        '**More edge clusters** reach more dispersed readers. A lower overall edge hit ratio can send more requests to the origin.',
        '**TTL**: too long and readers see old content; too short and the CDN keeps reloading from the origin.',
        '**Money**: providers charge for data moved in and out. Caching files that almost nobody requests brings little benefit.',
        '**Pull vs push**: pull sends a file to an edge only after someone asks, so a first reader pays a miss. Push puts files on the CDN before anyone asks, so you choose what to send. The video case below shows why that choice matters.',
      ],
      facts: ['f5', 'f11', 'f12', 'f13', 'f16', 'f18'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'e1', kind: 'cdn', label: 'Edge 1', x: 1, y: 1, state: 'active', badge: 'hit' },
          { id: 'e2', kind: 'cdn', label: 'Edge 2', x: 1, y: 4, state: 'slow', badge: 'miss' },
          { id: 'e3', kind: 'cdn', label: 'Edge 3', x: 1, y: 7, state: 'slow', badge: 'miss' },
          { ...origin, x: 9, y: 4, state: 'slow', badge: 'more load' },
        ],
        edges: [
          edge('e2-o', 'e2', 'origin', { label: 'refill' }),
          edge('e3-o', 'e3', 'origin', { label: 'refill' }),
          edge('e1-o', 'e1', 'origin', { active: false }),
        ],
        packets: [packet('e2-o', 'request'), packet('e3-o', 'request', { delayMs: 400 })],
        legend: ['request'],
        caption: 'Illustrative example: two edge misses send requests to the origin while another edge serves a hit.',
      },
    },
    {
      id: 'change-files', short: 'Update & fallback', kind: 'technique', title: 'Change a cached file, and survive a CDN outage',
      body: [
        'To update `cake.jpg` before its TTL ends, invalidate the cached object through the vendor API or have clients request a versioned URL, such as `cake.jpg?v=2`, that the CDN is configured to cache separately.',
        'Plan for the CDN failing too. If it has a temporary outage, clients should notice and fetch from the origin directly.',
      ],
      facts: ['f14', 'f15'],
      callouts: [], whatChanged: ['Versioned URLs', 'Clients fall back to the origin'], metrics: [],
      scene: {
        nodes: [
          reader,
          { ...edgeParis, state: 'failed', badge: 'outage' },
          { ...origin, state: 'active', badge: 'cake.jpg?v=2' },
        ],
        edges: [
          edge('to-edge', 'reader', 'edge', { style: 'error', broken: true, label: 'no answer' }),
          edge('fallback', 'reader', 'origin', { label: 'fallback to origin', bidirectional: true }),
        ],
        packets: [
          packet('to-edge', 'request', { dropAt: 0.6 }),
          packet('fallback', 'request', { delayMs: 900, durationMs: 1500 }),
          packet('fallback', 'response', { reverse: true, delayMs: 2400, durationMs: 1500 }),
        ],
        legend: ['request', 'response', 'error'],
        caption: 'The Paris edge is down, so the reader detects it and fetches from the origin instead.',
      },
    },
    {
      id: 'video-bill', short: 'Case: the video bill', kind: 'case', title: 'Case: a video site’s CDN bill',
      body: [
        'The video design estimates the CDN cost with CloudFront at $0.02 per GB. 5 million users × 5 videos a day × 0.3 GB comes to about **$150,000 per day**.',
        'Views are long-tailed: a few videos get most of the plays. So the design puts only popular videos on the CDN, serves the rest from its own storage servers, and does not send regionally popular videos to other regions.',
      ],
      facts: ['f17', 'f18'],
      callouts: [], whatChanged: ['Popular videos on the CDN, long tail from own servers'],
      metrics: [{ id: 'cost', label: 'CDN video cost', value: '$150,000 / day', illustrative: false, emphasis: true, facts: ['f17'] }],
      scene: {
        nodes: [
          { id: 'viewer', kind: 'client', label: 'Viewer', x: 1, y: 4, state: 'active' },
          { id: 'cdn', kind: 'cdn', label: 'CDN', sub: 'popular videos', x: 6, y: 1, state: 'active' },
          { id: 'vs', kind: 'server', label: 'Video servers', sub: 'long tail', x: 6, y: 7, state: 'active' },
        ],
        edges: [
          edge('pop', 'viewer', 'cdn', { label: 'popular', bidirectional: true }),
          edge('tail', 'viewer', 'vs', { label: 'rarely watched', bidirectional: true }),
        ],
        packets: [packet('pop', 'response', { reverse: true }), packet('tail', 'response', { reverse: true, delayMs: 500 })],
        legend: ['request', 'response'],
        caption: 'Popular videos stream from the CDN; rarely watched ones come from the site’s own video servers.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Move the bytes closer to the reader',
      body: [
        'Distance sets a latency floor. A CDN puts caching servers near readers and can use DNS to steer requests toward nearby, healthy clusters. Cached static files can be served at the edge.',
        'Pull fills edges on demand with a TTL. Push sends chosen content ahead of time. Either way, watch hit ratio, TTL, transfer cost and an origin fallback.',
      ],
      facts: ['f3', 'f4', 'f5', 'f6', 'f11', 'f12', 'f13', 'f14', 'f16', 'f19'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [reader, { ...edgeParis, state: 'active', badge: 'hit' }, { ...origin, state: 'dimmed' }],
        edges: [edge('to-edge', 'reader', 'edge', { bidirectional: true }), edge('edge-origin', 'edge', 'origin', { active: false, label: 'pull on miss' })],
        packets: [packet('to-edge', 'request'), packet('to-edge', 'response', { reverse: true, delayMs: 600 })],
        legend: ['request', 'response'],
        caption: 'The nearby edge serves this cache hit without contacting the origin.',
      },
    },
  ],
  wwh: {
    why: [
      'Distance puts a lower bound on network latency. Serving a copy near the user shortens the trip.',
      'The CDN’s own network routes around slow internet paths and can also shield the app from DDoS attacks.',
    ],
    when: [
      'Use a CDN for static content such as images, video, CSS and JavaScript read by users far from the origin.',
      'Use push when a pipeline should distribute selected files ahead of time, as in the video example. Use pull to fill the cache when files are requested.',
    ],
    whenNot: [
      'Skip caching files that are rarely requested; transfer costs bring little benefit for them.',
    ],
    how: [
      'Serve assets from a CDN domain. Global DNS load balancing can use reader location, congestion and cluster health to choose nearby clusters.',
      'On a miss, the edge fetches from the origin and caches the file for the TTL the origin sets.',
      'Change files by invalidating through the vendor API or by versioning the URL, and let clients fall back to the origin during an outage.',
    ],
    tradeoffs: [
      'More edge clusters reach more dispersed users. A lower overall hit ratio can increase origin load.',
      'A TTL that is too long serves stale content; one that is too short reloads from the origin often.',
      'You pay for data transfer, which can be very large for video.',
    ],
    facts: ['f1', 'f3', 'f5', 'f6', 'f7', 'f8', 'f9', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16', 'f17'],
  },
  quiz: [
    {
      q: 'A cache sits next to an origin on the other side of the world from a reader. Why is the reader still slow?',
      options: ['The cache is too small', 'The request still travels to the far side of the world', 'Caches cannot serve images'],
      answer: 1,
      explain: 'The reader still makes a long network round trip. A faster server cannot remove the travel time imposed by distance.',
      facts: ['f3'],
    },
    {
      q: 'In the pull flow shown here, the origin supplies a TTL and there is no intermediate cache. What does the edge do when the requested file is missing?',
      options: ['It returns an error', 'It fetches the file from the origin, caches it for the TTL and returns it', 'It waits for the origin to push the file'],
      answer: 1,
      explain: 'On a miss the CDN server fetches the file from the origin, caches it until the TTL expires, and returns it.',
      facts: ['f4', 'f5'],
    },
    {
      q: 'In the edge-only design shown here, what tradeoff does adding more edge clusters create for the overall cache hit ratio and origin load?',
      options: ['Hit ratio goes up, origin load goes down', 'Hit ratio goes down, origin load goes up', 'Neither changes'],
      answer: 1,
      explain: 'More edges can serve more dispersed clients. In this design, the overall hit ratio drops and more misses reach the origin.',
      facts: ['f11'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A CDN is a network of geographically dispersed servers that cache and deliver static content such as images, videos, CSS and JavaScript files.", cite: "SDI1 p.17" },
    { id: 'f2', claim: "With a CDN, the CDN server closest to the user delivers the static content, and the farther users are from CDN servers, the slower the site loads (users in Los Angeles get content from San Francisco servers faster than users in Europe).", cite: "SDI1 p.17" },
    { id: 'f3', claim: "However fast the server is, a client on the other side of the world from it sees a response time over 100 ms from network latency alone, which the speed of light limits; long distances over the public internet also raise the error rate.", cite: "UDS p.170" },
    { id: 'f4', claim: "A CDN is an overlay network of geographically distributed caching servers (reverse proxies); clients hit URLs that resolve to CDN servers, and on a miss the CDN server transparently fetches the resource from the origin server, caches it and returns it.", cite: "UDS p.169" },
    { id: 'f5', claim: "In the CDN workflow, the image URL's domain is provided by the CDN provider; on a miss the CDN requests the file from the origin (a web server or online storage like Amazon S3), the origin can return a TTL header, the CDN caches the file until the TTL expires, and later users get it from the cache while the TTL lasts.", cite: "SDI1 pp.17–18" },
    { id: 'f6', claim: "Global DNS load balancing infers the client's location from its IP and returns the geographically closest CDN clusters, also taking network congestion and cluster health into account.", cite: "UDS p.170" },
    { id: 'f7', claim: "CDN servers are also placed at internet exchange points, and the overlay network routes over paths with lower latency and congestion and keeps pools of persistent TCP connections between servers.", cite: "UDS pp.170–171" },
    { id: 'f8', claim: "The main benefit of a CDN is the underlying network, not the caching, because the internet's core routing protocol, BGP, picks paths mostly by hop count rather than latency or congestion.", cite: "UDS pp.169–170" },
    { id: 'f9', claim: "The overlay network can also speed up dynamic resources that cannot be cached; the CDN then becomes the application's frontend and shields it against DDoS attacks.", cite: "UDS p.171" },
    { id: 'f10', claim: "A CDN can have several caching layers; edge clusters form the top layer, and content that is accessed rarely may be missing at the edge, so edge servers must fetch it from the origin.", cite: "UDS p.171" },
    { id: 'f11', claim: "More edge clusters serve more dispersed clients but lower the cache hit ratio and so raise the load on the origin; intermediary caching clusters in fewer locations, holding a larger fraction of the content, ease this.", cite: "UDS pp.171–172" },
    { id: 'f12', claim: "CDN providers charge for data transferred in and out of the CDN, and caching infrequently used assets brings no significant benefit, so they can be moved out of the CDN.", cite: "SDI1 p.18" },
    { id: 'f13', claim: "The cache expiry for time-sensitive content should be neither too long (content may no longer be fresh) nor too short (content is repeatedly reloaded from the origin to the CDN).", cite: "SDI1 p.18" },
    { id: 'f14', claim: "If the CDN has a temporary outage, clients should detect the problem and request resources from the origin.", cite: "SDI1 p.18" },
    { id: 'f15', claim: "The vendor's invalidation API can remove a cached object before it expires. To serve a different version, the example adds a version parameter to the URL (image.png?v=2).", cite: "SDI1 p.18" },
    { id: 'f16', claim: "In the book's video-sharing design, creators upload to original storage. Transcoders fetch the video, save the output to transcoded storage, and the output is distributed to the CDN for playback.", cite: "SDI1 pp.225–226" },
    { id: 'f17', claim: "A CloudFront estimate at $0.02 per GB, for 5 million users watching 5 videos of 0.3 GB a day, gives $150,000 per day for video streaming.", cite: "SDI1 pp.221–222" },
    { id: 'f18', claim: "Because video views follow a long-tail distribution, the design serves only the most popular videos from the CDN and others from its own storage servers, and does not distribute regionally popular videos to other regions.", cite: "SDI1 pp.239–240" },
    { id: 'f19', claim: "With a CDN, static assets are no longer served by the web servers; they are fetched from the CDN for better performance.", cite: "SDI1 p.19" },
    { id: 'f20', claim: "Because a reverse proxy's cache is shared among clients, it decreases the server's load far more than a client-side cache could.", cite: "UDS p.166" },
  ],
}

export default lesson
