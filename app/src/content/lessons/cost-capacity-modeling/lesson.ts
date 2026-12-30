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
const metric = (id: string, label: string, value: string, facts: string[] = [], emphasis = false): Metric =>
  ({ id, label, value, emphasis, illustrative: facts.length === 0, facts })
// A number taken from a book's worked example or interview scenario: cited, but still illustrative.
const example = (id: string, label: string, value: string, facts: string[], emphasis = false): Metric =>
  ({ ...metric(id, label, value, facts, emphasis), illustrative: true })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// The video app reuses SDI1's YouTube estimate (5M DAU, 300 MB videos, $0.02/GB CDN: f4, f5).
// Those inputs are the book's interview assumptions, not real prices. Server counts, utilization
// percentages and monthly bills are illustrative.
const viewers = (extra: Partial<DNode> = {}) => node('viewers', 'user', 'Viewers', 0, 3, extra)
const cdn = (extra: Partial<DNode> = {}) => node('cdn', 'cdn', 'CDN', 4, 1, extra)
const app = (extra: Partial<DNode> = {}) => node('app', 'server', 'Video servers', 4, 5, extra)
const hot = (extra: Partial<DNode> = {}) => node('hot', 'storage', 'Hot storage', 8, 3, extra)
const cold = (extra: Partial<DNode> = {}) => node('cold', 'storage', 'Cold storage', 11, 6, extra)
const bill = (extra: Partial<DNode> = {}) => node('bill', 'note', 'Monthly bill', 11, 0, extra)

const viewersToCdn = (extra: Partial<DEdge> = {}) => edge('v-cdn', 'viewers', 'cdn', { label: 'watch', ...extra })
const viewersToApp = (extra: Partial<DEdge> = {}) => edge('v-app', 'viewers', 'app', extra)
const cdnToHot = (extra: Partial<DEdge> = {}) => edge('cdn-hot', 'cdn', 'hot', extra)
const appToHot = (extra: Partial<DEdge> = {}) => edge('app-hot', 'app', 'hot', extra)
const hotToCold = (extra: Partial<DEdge> = {}) => edge('hot-cold', 'hot', 'cold', { style: 'async', ...extra })

const lesson: Lesson = {
  num: 92,
  slug: 'cost-capacity-modeling',
  title: 'Cost & capacity modeling (FinOps, storage tiering, egress)',
  summary: 'Estimate what a design will cost before you build it, buy capacity just in time where that pays off, move cold data to cheap tiers, cut egress, and make cost something every team can see.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['estimation', 'cdns', 'blob-object-storage'],
  learn: [
    'Turn a load estimate into a cost estimate',
    'Forecast demand and buy capacity just in time',
    'Tier storage: hot, cold, de-duplicated',
    'Egress: why serving bytes can be a big bill',
    'FinOps: make cost visible and owned',
  ],
  steps: [
    step({
      id: 'surprise-bill',
      short: 'The surprise bill',
      kind: 'problem',
      title: 'The design works. Then the bill arrives.',
      body: [
        'A small video app takes off. Uploads and views grow every week, and so does the cloud bill, faster than anyone planned. Nobody can say which part of the system is costing what.',
        'Distributed systems cost real money beyond the servers you think about: gateways, firewalls, proxies and the network itself. FoSA lists “transport cost is zero” as one of the fallacies of distributed computing.',
      ],
      callouts: [
        callout('key-idea', 'Cost is a design input', 'Capacity is expensive, and how you provision it is one of the biggest levers on a service’s total cost.', ['f3']),
      ],
      metrics: [metric('bill', 'Monthly bill', '3× last quarter', [], true)],
      facts: ['f3', 'f7'],
      scene: scene(
        'Viewers stream from a CDN and video servers backed by storage, and the monthly bill keeps climbing. The growth figure is illustrative.',
        [viewers(), cdn({ state: 'active' }), app({ state: 'active' }), hot(), bill({ state: 'failed', badge: '3×' })],
        [viewersToCdn({ active: true }), viewersToApp({ active: true }), cdnToHot(), appToHot()],
        [packet('v-cdn', { style: 'response', reverse: true, count: 3 }), packet('v-app', { style: 'response', reverse: true, delayMs: 400 })],
      ),
    }),
    step({
      id: 'buy-for-peak',
      short: 'Buy big, keep all',
      kind: 'naive',
      title: 'First try: buy for the biggest peak and keep everything hot',
      body: [
        'To be safe, the team provisions servers for the largest spike they can imagine, two years out. Every video, every version, stays on fast storage forever. Every view is served from the CDN.',
        'Nothing will ever run out. Cost is a problem for later.',
      ],
      whatChanged: ['Servers sized for imagined peak', 'All data on hot storage', 'All views via CDN'],
      metrics: [metric('servers', 'Video servers', '40'), metric('util', 'Average utilization', '15%', [], true)],
      facts: ['f22'],
      scene: scene(
        'A large fleet of video servers sits mostly idle while all data stays on hot storage. Counts and utilization are illustrative.',
        [viewers(), cdn({ state: 'active', sub: 'every view' }), app({ state: 'dimmed', sub: '×40, mostly idle' }), hot({ state: 'active', sub: 'everything, forever' }), bill({ badge: 'rising' })],
        [viewersToCdn({ active: true }), viewersToApp(), cdnToHot({ active: true }), appToHot()],
        [packet('v-cdn', { style: 'response', reverse: true, count: 3 })],
      ),
    }),
    step({
      id: 'where-money-goes',
      short: 'Where the money goes',
      kind: 'break',
      title: 'Idle servers, cold bytes on hot disks, and a huge egress line',
      body: [
        'Run the numbers the way SDI1 does for its YouTube example. With 5 million daily viewers watching 5 videos of about 0.3 GB each, and an assumed CDN price of $0.02 per GB transferred out, streaming alone comes to about **$150,000 per day**.',
        'Uploads grow storage too. If 10% of those 5 million users upload one 300 MB video a day, that is 5M × 10% × 300 MB = about **150 TB** of new storage every day. Meanwhile, most of the fleet is idle and old videos nobody watches sit on the most expensive tier.',
      ],
      callouts: [
        callout('warning', 'Egress is a meter', 'A cloud CDN bills for data transferred out of it. Big customers can negotiate lower prices, but SDI1 notes the cost is still substantial.', ['f5', 'f6']),
      ],
      metrics: [
        example('cdn', 'CDN egress (SDI1 example)', '$150,000 / day', ['f5'], true),
        example('storage', 'New storage (SDI1 example)', '150 TB / day', ['f4']),
      ],
      facts: ['f4', 'f5', 'f6'],
      scene: scene(
        'Streaming egress alone comes to about $150k a day, and idle servers and full hot storage add their own lines. Cost figures follow SDI1’s interview assumptions.',
        [viewers(), cdn({ state: 'failed', badge: '$150k / day' }), app({ state: 'dimmed', sub: 'idle' }), hot({ state: 'slow', badge: '+150 TB / day' }), bill({ state: 'failed', badge: 'rising' })],
        [viewersToCdn({ active: true, label: 'GB out = $$' }), viewersToApp(), cdnToHot({ active: true }), appToHot()],
        [packet('v-cdn', { style: 'response', reverse: true, count: 4 })],
      ),
    }),
    step({
      id: 'cost-model',
      short: 'Build a cost model',
      kind: 'technique',
      title: 'Model it: load parameters × unit price',
      body: [
        'Describe the load with a few **load parameters**: requests per second, read/write ratio, average object size, cache hit rate. Pick the ones that drive *your* architecture.',
        'Next, turn the load into the units you are billed for. Streaming: 5M users × 5 videos × 0.3 GB = 7.5M **GB transferred out** per day. Storage: 150 TB of new video a day keeps adding **GB-months** for as long as you keep it. Servers: peak load ÷ what one load-tested server handles gives a server count, and count × hours gives **server-hours**.',
        'Only then multiply each quantity by its unit price. Write down every assumption and label every unit, as in back-of-the-envelope estimation. Now you can see which line dominates before you get the bill.',
      ],
      callouts: [
        callout('good-to-know', 'Process over precision', 'Round numbers are fine. The value is in exposing the assumptions and the biggest cost driver.', ['f8']),
      ],
      whatChanged: ['+ Cost model: units × unit price'],
      metrics: [example('egress', 'Streaming egress (SDI1 example)', '7.5M GB × $0.02 = $150k / day', ['f5'], true)],
      facts: ['f2', 'f4', 'f5', 'f8', 'f9'],
      scene: scene(
        'Each part of the system is labeled with its billable quantity and unit price, adding up to the bill. Traffic follows SDI1’s interview assumptions.',
        [viewers({ tag: '5M DAU' }), cdn({ state: 'active', sub: 'GB out × $/GB' }), app({ sub: 'server-hours' }), hot({ sub: 'GB-months × $/GB-month' }), bill({ state: 'active', sub: 'sum of lines' })],
        [viewersToCdn({ active: true }), viewersToApp(), cdnToHot(), appToHot(), edge('cdn-bill', 'cdn', 'bill', { style: 'async', active: true, label: 'egress line' })],
        [packet('cdn-bill', { style: 'async' })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'forecast',
      short: 'Forecast, then buy',
      kind: 'technique',
      title: 'Forecast demand and buy capacity just in time',
      body: [
        'Capacity planning means having enough capacity, with redundancy, for the demand you expect. Forecast **organic** growth (normal adoption) and **inorganic** growth (a launch or a marketing campaign), and look further ahead than it takes to get new capacity.',
        'Load-test regularly so you know how much traffic one server really handles. Then provision only when needed. The FinOps principles suggest using the cloud’s variable cost model to plan and buy capacity just in time, where that is valuable, instead of years ahead.',
      ],
      callouts: [
        callout('good-to-know', 'Lead or lag', 'Adding capacity ahead of demand is risky when demand is unpredictable. Waiting until you are full reduces waste but can lose customers.', ['f22']),
      ],
      whatChanged: ['Fleet resized to forecast', '+ Regular load tests'],
      metrics: [metric('servers', 'Video servers', '12'), metric('util', 'Average utilization', '55%', [], true)],
      facts: ['f1', 'f2', 'f3', 'f22', 'f25'],
      scene: scene(
        'The video server fleet shrinks to match the forecast, with headroom, and utilization rises. Counts and percentages are illustrative.',
        [viewers(), cdn({ state: 'active' }), app({ state: 'active', sub: '×12, sized to forecast', badge: 'load-tested' }), hot({ state: 'active' }), bill({ badge: 'compute ↓' })],
        [viewersToCdn({ active: true }), viewersToApp({ active: true }), cdnToHot(), appToHot({ active: true })],
        [packet('v-app', { count: 2 }), packet('app-hot', { delayMs: 900 })],
      ),
    }),
    step({
      id: 'tiering',
      short: 'Tier the storage',
      kind: 'technique',
      title: 'Tier storage: keep hot data hot, move the rest',
      body: [
        'SDI1’s file-storage design keeps many versions of each file across data centers, which fills storage quickly. One fix it proposes is moving data that has been inactive for months or years to **cold storage** such as Amazon S3 Glacier, which is much cheaper than standard S3.',
        'It also stores identical blocks once per account (**de-duplication**) and caps how many old versions of a file it keeps. SDI1 treats two blocks with the same hash as identical. Because different data can share a hash, a production system treats a matching hash as a likely duplicate and confirms the bytes match (or checks a strong hash) before dropping a copy. Each trick cuts the bytes you pay to store.',
      ],
      callouts: [
        callout('warning', 'Cold can mean slow', 'Glacier is a family of classes. Glacier Instant Retrieval returns data in milliseconds, while Glacier Deep Archive’s retrieval options take 12 to 48 hours. Archive a video to a slow class only if its viewers, or anyone restoring it, can wait that long.', ['f13']),
      ],
      whatChanged: ['+ Cold tier for inactive data', '+ De-duplication', '+ Version limit'],
      facts: ['f12', 'f13', 'f27'],
      scene: scene(
        'Old, rarely read videos move from hot storage to a cheaper cold tier in the background. Pick the class by how fast the data must come back.',
        [viewers(), cdn({ state: 'active' }), app({ state: 'active' }), hot({ state: 'active', sub: 'recent + popular', badge: 'dedup' }), cold({ state: 'new', sub: 'cheaper, retrieval varies' }), bill({ badge: 'storage ↓' })],
        [viewersToCdn({ active: true }), viewersToApp({ active: true }), cdnToHot(), appToHot(), hotToCold({ active: true, label: 'inactive for months' })],
        [packet('hot-cold', { style: 'async', count: 2 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'egress',
      short: 'Cut the egress',
      kind: 'technique',
      title: 'Cut egress by following the long tail',
      body: [
        'Views follow a **long tail**: a few videos get most views, many get few or none. For its YouTube design, SDI1 suggests serving only the most popular videos from the CDN and the rest from high-capacity video servers. Those servers cost money too, so compare the cost of serving from your origin before counting it as a saving.',
        'Keep videos that are popular in one region out of the others. Encode short, unpopular videos on demand instead of storing many versions. For files that are updated regularly, sync only the changed blocks and compress them. Very large companies may build their own CDN and partner with ISPs. Analyze real viewing patterns before choosing.',
      ],
      callouts: [
        callout('key-idea', 'Move fewer billable bytes', 'A byte you avoid sending saves money when it lowers what you are billed for under your pricing. For files that change, delta sync and compression can significantly cut data sent over the network.', ['f14']),
      ],
      whatChanged: ['Popular → CDN', 'Long tail → origin servers', '+ Delta sync for updated files'],
      metrics: [example('cdn', 'Share of views via CDN', 'popular only', ['f10'], true)],
      facts: ['f10', 'f11', 'f14'],
      scene: scene(
        'Following SDI1’s design, popular videos still stream from the CDN, while long-tail videos are served directly from the video servers.',
        [viewers(), cdn({ state: 'active', sub: 'popular only' }), app({ state: 'active', sub: 'long tail' }), hot({ state: 'active' }), cold({ sub: 'inactive' }), bill({ badge: 'CDN bytes ↓' })],
        [viewersToCdn({ active: true, label: 'top videos' }), viewersToApp({ active: true, label: 'long tail' }), cdnToHot(), appToHot({ active: true }), hotToCold()],
        [packet('v-cdn', { style: 'response', reverse: true, count: 2 }), packet('v-app', { style: 'response', reverse: true, delayMs: 500 })],
      ),
    }),
    step({
      id: 'utilization',
      short: 'Share and limit',
      kind: 'technique',
      title: 'Raise utilization and cap runaway usage',
      body: [
        'Dedicated, reserved resources can give latency guarantees in suitable environments, but they sit partly idle, so they cost more. **Shared** resources run fuller and cost less, at the price of variable delays. Google, for example, runs low-priority batch work on spare capacity and preempts it when production needs room.',
        '**Rate limits** protect the budget too. Limiting excess calls can mean fewer servers, and they matter most when you call paid third-party APIs that charge per call. Quotas can also enforce pricing tiers, so heavy users pay for what they use.',
      ],
      whatChanged: ['+ Batch jobs on spare capacity', '+ Rate limits and quotas'],
      facts: ['f15', 'f16', 'f17', 'f18'],
      scene: scene(
        'A rate limiter caps heavy callers, and a batch job fills spare capacity on the video servers.',
        [viewers(), node('limit', 'gateway', 'Rate limiter', 2, 5, { state: 'new', sub: 'quotas' }), cdn({ state: 'active' }), app({ state: 'active', sub: 'shared with batch' }), hot({ state: 'active' }), cold(), node('batch', 'worker', 'Batch jobs', 8, 7, { state: 'new', sub: 'low priority' }), bill({ badge: 'utilization ↑' })],
        [viewersToCdn({ active: true }), edge('v-limit', 'viewers', 'limit', { active: true }), edge('limit-app', 'limit', 'app', { active: true }), cdnToHot(), appToHot(), hotToCold(), edge('batch-app', 'batch', 'app', { style: 'async', label: 'spare capacity' })],
        [packet('v-limit', { count: 3 }), packet('limit-app', { delayMs: 900 }), packet('v-limit', { delayMs: 450, dropAt: 0.9 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'finops',
      short: 'FinOps loop',
      kind: 'technique',
      title: 'FinOps: make cost visible, owned and continuous',
      body: [
        '**FinOps** is the practice of engineering, finance and business teams working together on technology spend. The FinOps Foundation describes three repeating phases: **Inform** (see cost and usage, allocated to teams, with unit costs), **Optimize** (find savings such as rightsizing and removing unused resources) and **Operate** (make the changes, then loop back).',
        'Engineers own the cost of what they build, from design to operation. **Unit economics**, like cost per thousand views, show business impact better than one big total.',
      ],
      callouts: [
        callout('good-to-know', 'Why it exists', 'Usage-based cloud pricing can shift up-front spending to costs that scale with use, but without oversight teams end up with unused resources and hidden costs.', ['f26']),
      ],
      whatChanged: ['+ Cost per team and per unit', '+ Inform → Optimize → Operate loop'],
      metrics: [metric('unit', 'Cost per 1,000 views', '$0.40')],
      facts: ['f23', 'f24', 'f25', 'f26'],
      scene: scene(
        'Cost data flows from every component to the bill, which feeds back to the owning teams in a repeating loop. The unit cost is illustrative.',
        [viewers(), cdn({ state: 'active', tag: 'team: delivery' }), app({ state: 'active', tag: 'team: playback' }), hot({ state: 'active', tag: 'team: storage' }), cold(), bill({ state: 'active', sub: 'inform → optimize → operate' })],
        [viewersToCdn({ active: true }), viewersToApp({ active: true }), cdnToHot(), appToHot(), hotToCold(), edge('cdn-bill', 'cdn', 'bill', { style: 'async', active: true }), edge('hot-bill', 'hot', 'bill', { style: 'async', active: true }), edge('bill-app', 'bill', 'app', { style: 'response', active: true, label: 'cost per team' })],
        [packet('cdn-bill', { style: 'async' }), packet('hot-bill', { style: 'async', delayMs: 300 }), packet('bill-app', { style: 'response', delayMs: 1200 })],
        ['request', 'async', 'response'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'Cost vs reliability',
      kind: 'tradeoff',
      title: 'Every saving trades against something',
      body: [
        'Reliability costs can rise steeply. Google SRE warns that one more increment may cost 100× the last. Their example assumes every request is worth the same: for a service with $1M revenue, going from 99.9% to 99.99% adds about **$900** of revenue, so it only pays if it costs less than that.',
        'The same logic applies to architecture. In FoSA’s example, clustering and splitting a risky database would cost $20,000; the business said no, and a cheaper $8,000 split still removed most of the risk.',
      ],
      callouts: [
        callout('good-to-know', 'The other trade-offs', 'The cheapest archive classes can take hours to read. Shared capacity is cheaper but less predictable. Just-in-time capacity saves money but risks being late.', ['f13', 'f15', 'f22']),
      ],
      metrics: [example('nine', 'Added revenue, 99.9% → 99.99% (SRE example)', '$900', ['f20'], true)],
      facts: ['f19', 'f20', 'f21'],
      scene: scene(
        'The bill weighed against reliability: the cost of each extra nine can rise steeply.',
        [viewers(), cdn({ state: 'active' }), app({ state: 'active' }), hot({ state: 'active' }), cold({ sub: 'cheap, can be slow' }), bill({ state: 'active', badge: '+1 nine = ?' })],
        [viewersToCdn({ active: true }), viewersToApp({ active: true }), cdnToHot(), appToHot(), hotToCold()],
        [packet('v-cdn', { style: 'response', reverse: true }), packet('v-app', { style: 'response', reverse: true, delayMs: 400 })],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: estimate, right-size, tier, trim, own',
      body: [
        'Turn load parameters into billable units and a cost model, and find the biggest line before you build. Forecast demand and provision only when needed, just in time where that pays off. Move inactive data to a cold tier that matches how fast you need it back, de-duplicate, and, if viewing patterns support it, serve only popular content from the CDN.',
        'Then keep the loop going: show each team its cost and unit cost, optimize, act, and repeat. Spend on reliability only where it pays back.',
      ],
      facts: ['f2', 'f3', 'f9', 'f10', 'f11', 'f12', 'f13', 'f19', 'f24', 'f25'],
      scene: scene(
        'The optimized system: right-sized servers, popular videos on the CDN, cold data tiered, and cost reported back to teams.',
        [viewers(), cdn({ state: 'active', sub: 'popular only' }), app({ state: 'active', sub: 'right-sized' }), hot({ state: 'active' }), cold({ state: 'active' }), bill({ state: 'active', badge: 'owned by teams' })],
        [viewersToCdn({ active: true }), viewersToApp({ active: true }), cdnToHot(), appToHot({ active: true }), hotToCold({ active: true }), edge('cdn-bill', 'cdn', 'bill', { style: 'async', active: true })],
        [packet('v-cdn', { style: 'response', reverse: true }), packet('hot-cold', { style: 'async', delayMs: 600 }), packet('cdn-bill', { style: 'async', delayMs: 1200 })],
        ['request', 'response', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Capacity is expensive, and how you provision it is one of the biggest levers on total cost.',
      'Distributed systems cost money in places that are easy to forget, such as network transfer and extra infrastructure.',
    ],
    when: [
      'During design, so the biggest cost driver shapes the architecture instead of surprising you later.',
      'Before a launch or campaign that will cause inorganic growth.',
      'Continuously in production, as part of a FinOps loop.',
    ],
    whenNot: [
      'Do not archive data users expect instantly into a class whose retrieval takes hours, such as S3 Glacier Deep Archive.',
      'Do not buy extra reliability that is worth less than it costs.',
    ],
    how: [
      'Describe the load with a few parameters, convert it to billable units (GB transferred out, GB-months stored, server-hours), then multiply by unit prices; write down assumptions and units.',
      'Forecast organic and inorganic demand beyond your lead time, load-test, and provision only when needed, just in time where valuable.',
      'De-duplicate (verifying matches), cap versions, and move inactive data to a cold tier.',
      'Analyze viewing patterns; serve only popular content from the CDN if that costs less overall, keep regional content regional, and sync only changed blocks of updated files.',
      'Allocate cost to teams and track unit costs; cycle through inform, optimize, operate.',
    ],
    tradeoffs: [
      'Cold storage is cheaper per GB; the slowest archive classes take hours to retrieve.',
      'Shared capacity is cheaper but has less predictable latency.',
      'Just-in-time capacity reduces waste but risks running short; buying early risks waste.',
      'Each additional nine of reliability can cost much more than the last.',
    ],
    facts: ['f2', 'f3', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f19', 'f20', 'f22', 'f24', 'f25', 'f27'],
  },
  quiz: [
    {
      q: 'In SDI1’s YouTube estimate (5M daily users × 5 videos × 0.3 GB × $0.02 per GB), roughly what does CDN streaming cost?',
      options: ['$1,500 per day', '$15,000 per day', '$150,000 per day', '$1.5 million per day'],
      answer: 2,
      explain: '5,000,000 × 5 × 0.3 GB = 7.5 million GB, and at $0.02 per GB that is $150,000 per day.',
      facts: ['f5'],
    },
    {
      q: 'SDI1 suggests cutting CDN cost because video views follow a long tail. What is the idea?',
      options: [
        'Serve every video from the CDN in every region',
        'Serve only the most popular videos from the CDN and the rest from your own video servers',
        'Delete videos with few views',
        'Raise the CDN cache time for all videos',
      ],
      answer: 1,
      explain: 'A few videos get most views. Keeping those on the CDN and serving the long tail from high-capacity origin servers avoids paying CDN prices for rarely watched content. SDI1 still advises analyzing viewing patterns first, and the origin servers have costs of their own.',
      facts: ['f10', 'f11'],
    },
    {
      q: 'In Google SRE’s example, where every request has equal value, raising availability from 99.9% to 99.99% on a service with $1M revenue adds $900 of revenue. When is the improvement worth doing?',
      options: [
        'Always, because more nines are always better',
        'Only if it costs less than about $900',
        'Only if it costs more than $900',
        'Never for a $1M service',
      ],
      answer: 1,
      explain: 'Under the example’s assumption that every request is worth the same, the extra availability adds $1M × 0.0009 = $900 of revenue, so it pays off only if achieving it costs less than that.',
      facts: ['f20'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Demand forecasting and capacity planning aim to ensure there is enough capacity and redundancy to serve projected future demand with the required availability; Google SRE notes that a surprising number of teams fail to have capacity in place by the time it is needed.", cite: "SRE \"Introduction\" § Demand Forecasting and Capacity Planning" },
    { id: 'f2', claim: "Capacity planning should account for organic growth (natural adoption) and inorganic growth (launches, marketing campaigns and other business events); its steps include an organic forecast that extends beyond the lead time for acquiring capacity, and regular load testing to relate raw capacity (servers, disks) to service capacity.", cite: "SRE \"Introduction\" § Demand Forecasting and Capacity Planning" },
    { id: 'f3', claim: "Google SRE says provisioning should be done quickly and only when necessary, because capacity is expensive; resource use is a function of demand, capacity and software efficiency, and the provisioning strategy is a very big lever on a service's total cost.", cite: "SRE \"Introduction\" § Provisioning; § Efficiency and Performance" },
    { id: 'f4', claim: "In SDI1's YouTube estimate, assumptions include 5 million daily active users who watch 5 videos a day, 10% of users uploading one video a day, and an average video size of 300 MB, giving 150 TB of new storage per day.", cite: "SDI1 p.221" },
    { id: 'f5', claim: "A cloud CDN charges for data transferred out of the CDN; using CloudFront with an assumed average of $0.02 per GB and only video streaming counted, SDI1 estimates 5 million × 5 videos × 0.3 GB × $0.02 = $150,000 per day.", cite: "SDI1 p.222" },
    { id: 'f6', claim: "SDI1 concludes that serving videos from the CDN costs lots of money; cloud providers may lower CDN costs significantly for big customers, but the cost is still substantial.", cite: "SDI1 p.222" },
    { id: 'f7', claim: "FoSA's fallacy #7, \"transport cost is zero\", is about money, not latency: distributed architectures cost significantly more than monoliths, mainly because of extra hardware, servers, gateways, firewalls, subnets and proxies.", cite: "FoSA pp.105–106" },
    { id: 'f8', claim: "Back-of-the-envelope estimation is about the process: round numbers, write down your assumptions, and label your units; commonly asked estimates include QPS, peak QPS, storage, cache and number of servers.", cite: "SDI1 p.40" },
    { id: 'f9', claim: "Load can be described with a few load parameters, such as requests per second, the read/write ratio, or the cache hit rate; the best choice depends on the system's architecture.", cite: "DDIA p.31" },
    { id: 'f10', claim: "Because YouTube video streams follow a long-tail distribution (a few popular videos get most views, many get few or none), SDI1 proposes serving only the most popular videos from the CDN and the others from high-capacity video servers.", cite: "SDI1 pp.239–240" },
    { id: 'f11', claim: "SDI1's other cost optimizations: encode short, less popular videos on demand instead of storing many versions, keep regionally popular videos out of other regions, and, for very large companies, build their own CDN and partner with ISPs to cut bandwidth charges; analyze historical viewing patterns before optimizing.", cite: "SDI1 p.240" },
    { id: 'f12', claim: "To cut storage costs for file revisions, SDI1's Google Drive design de-duplicates data blocks at the account level, treating two blocks as identical if they have the same hash value; it also limits the number of stored versions, and moves data inactive for months or years to cold storage such as Amazon S3 Glacier, which is much cheaper than S3.", cite: "SDI1 p.260" },
    { id: 'f13', claim: "Amazon S3 Glacier has three storage classes for archive data: Glacier Instant Retrieval delivers millisecond retrieval for data that needs immediate access; Glacier Flexible Retrieval offers expedited retrievals in 1–5 minutes, standard in 3–5 hours and bulk in 5–12 hours; and Glacier Deep Archive, the lowest-cost class, offers retrieval options ranging from 12 to 48 hours.", cite: "Docs: AWS, \"Amazon S3 Glacier storage classes\"" },
    { id: 'f14', claim: "Delta sync (uploading only modified blocks) and compression can significantly reduce the amount of data sent over the network.", cite: "SDI1 p.255" },
    { id: 'f15', claim: "Statically reserved resources can give latency guarantees but at reduced utilization, so they are more expensive; dynamic sharing (multitenancy) gives better utilization and is cheaper, with the downside of variable delays.", cite: "DDIA p.300" },
    { id: 'f16', claim: "At Google, tasks pay for the resources they use and higher-priority processes cost more; low-priority batch work can be over-committed and preempted, which gives better machine utilization than segregating production and non-production work.", cite: "DDIA p.428" },
    { id: 'f17', claim: "Rate limiting can reduce cost: fewer servers are needed, and it matters especially when a company calls paid third-party APIs that charge per call.", cite: "SDI1 p.51" },
    { id: 'f18', claim: "Rate limiting with quotas can also enforce pricing tiers, so users who want more resources pay proportionally to their usage.", cite: "UDS p.282" },
    { id: 'f19', claim: "Google SRE says cost does not grow linearly with reliability: an incremental improvement in reliability may cost 100x more than the previous one, through redundant resources and the opportunity cost of engineers not building features.", cite: "SRE \"Embracing Risk\" § Managing Risk" },
    { id: 'f20', claim: "In SRE's example service, where each request has equal value, raising availability from 99.9% to 99.99% for a service with $1M revenue is worth $1M × 0.0009 = $900 in added revenue, so the improvement pays off only if it costs less than $900.", cite: "SRE \"Embracing Risk\" § Cost" },
    { id: 'f21', claim: "In FoSA's risk-storming example, clustering the central database and splitting it would cost $20,000; the business owner found that too high, and splitting it into two without clustering cost $8,000 while still mitigating most of the risk.", cite: "FoSA pp.245–246" },
    { id: 'f22', claim: "A lead capacity strategy adds capacity ahead of growing demand, which is risky when demand is unpredictable; a lag strategy adds capacity only once running at or beyond full capacity, reducing the risk of waste but possibly losing customers.", cite: "Wikipedia: Capacity planning" },
    { id: 'f23', claim: "The FinOps Foundation defines FinOps as an operational framework and cultural practice that maximizes the business value of technology, enables timely data-driven decisions, and creates financial accountability through collaboration between engineering, finance and business teams.", cite: "Docs: FinOps Foundation, \"What is FinOps?\"" },
    { id: 'f24', claim: "FinOps work cycles through three phases: Inform (examine cost, usage and efficiency data, including allocation and unit economics), Optimize (identify ways to improve, such as rightsizing under-used resources and removing unused ones, through usage and rate optimization) and Operate (implement the chosen changes and loop back).", cite: "Docs: FinOps Foundation, \"FinOps Phases\"" },
    { id: 'f25', claim: "FinOps principles include: everyone takes ownership of their technology usage, with engineers owning costs from architecture design to operations; unit economics show business impact better than aggregate spend; and teams should take advantage of the cloud's variable cost model, using just-in-time planning and purchasing of capacity where valuable to reduce waste.", cite: "Docs: FinOps Foundation, \"FinOps Principles\"" },
    { id: 'f26', claim: "Cloud platforms can shift up-front capital spending to an operational model where costs scale with usage, but organizations often face unused resources, inefficient configurations and hidden costs without oversight; cost management tools and frameworks like FinOps have emerged to address this.", cite: "Wikipedia: Cloud computing" },
    { id: 'f27', claim: "Many deduplication systems assume that data with an identical hash is identical, although hash collisions make this untrue in some cases; other implementations verify that data with the same identifier really is identical, for example with bit-for-bit validation, or compute a strong hash after a weak one to decide.", cite: "Wikipedia: Data deduplication" },
  ],
}

export default lesson
