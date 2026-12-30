import type { DEdge, DiagramScene, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson, Metric } from '@/content/schema/lesson'

const browser: DNode = { id: 'client', kind: 'client', label: 'Rider', x: 2, y: 5, state: 'idle' }
const app: DNode = { id: 'app', kind: 'server', label: 'Ticket app', x: 8, y: 5, state: 'idle' }
const queue: DNode = { id: 'queue', kind: 'queue', label: 'Waiting requests', x: 5, y: 5, state: 'idle' }
const fares: DNode = { id: 'fares', kind: 'service', label: 'Fare service', x: 10, y: 2, state: 'active' }
const seats: DNode = { id: 'seats', kind: 'service', label: 'Seat inventory', x: 10, y: 7, state: 'slow' }

function link(from: DNode, to: DNode, label: string): DEdge {
  return {
    id: `${from.id}-${to.id}`, from: from.id, to: to.id, label, style: 'request',
    active: true, broken: false, bidirectional: true,
  }
}

const web = link(browser, app, 'Ticket search')
const enqueue = link(browser, queue, 'Enter queue')
const dequeue = link(queue, app, 'Run when free')
const priceCall = link(app, fares, 'Get fare')
const seatCall = link(app, seats, 'Find seats')

function packet(edge: DEdge, style: 'request' | 'response', delayMs = 0, durationMs = 550): Packet {
  return { edge: edge.id, style, delayMs, durationMs, reverse: style === 'response', count: 1, once: true }
}

function scene(nodes: DNode[], edges: DEdge[], packets: Packet[], caption: string): DiagramScene {
  return { nodes, edges, packets, caption, legend: ['request', 'response'] }
}

function metric(id: string, label: string, value: string, emphasis = false): Metric {
  return { id, label, value, emphasis, illustrative: true, facts: [] }
}

const throughput = metric('throughput', 'Throughput', '50 req/s')
const mean = metric('mean', 'Mean response', '63.6 ms')
const p50 = metric('p50', 'p50', '40 ms')
const p95 = metric('p95', 'p95', '200 ms')
const p99 = metric('p99', 'p99', '900 ms', true)

const fast: DNode = { id: 'fast', kind: 'note', label: '40 ms', sub: '94 requests', x: 2, y: 5, state: 'idle' }
const middle: DNode = { id: 'middle', kind: 'note', label: '200 ms', sub: '4 requests', x: 6, y: 5, state: 'idle' }
const tail: DNode = { id: 'tail', kind: 'note', label: '900 ms', sub: '2 requests', x: 10, y: 5, state: 'slow' }

const lesson: Lesson = {
  num: 6,
  slug: 'latency-throughput',
  title: 'Latency vs throughput',
  summary: 'Count completed requests, time them from the client, and find the slow tail hidden by an average.',
  level: 'Beginner',
  minutes: 9,
  learn: [
    'Distinguish completion rate from response time',
    'Read p50, p95, and p99 from sorted timings',
    'See where queueing adds to the wait',
    'Trace a slow backend call to the user',
    'Choose metrics that reveal the slow tail',
  ],
  prereqs: ['request-lifecycle'],
  steps: [
    {
      id: 'rush',
      short: 'Ticket rush',
      kind: 'problem',
      title: 'The app is busy and some riders are waiting',
      body: [
        'Ferry tickets go on sale. The app keeps answering searches, but a few riders say it feels slow.',
        'Use one illustrative sample of 100 completed searches to check both the app’s output and each rider’s wait.',
      ],
      callouts: [],
      whatChanged: [],
      metrics: [metric('completed', 'Completed searches', '100')],
      facts: ['f1', 'f2'],
      scene: scene(
        [{ ...browser, state: 'active' }, app],
        [web],
        [packet(web, 'request'), packet(web, 'response', 900)],
        'A rider sends a ticket search and waits for the app’s reply.',
      ),
    },
    {
      id: 'one-number',
      short: 'Use the average',
      kind: 'naive',
      title: 'Put the average on the dashboard',
      body: ['You average the response times and see 63.6 ms. It looks like a reasonable wait, so you mark the service as fast. Can the riders who waited longer see their experience in that one number?'],
      callouts: [],
      whatChanged: ['The dashboard compresses every wait into one value.'],
      metrics: [mean],
      facts: ['f3'],
      scene: scene(
        [{ ...browser, state: 'dimmed' }, { ...app, state: 'active', badge: 'Mean 63.6 ms' }],
        [web],
        [packet(web, 'request'), packet(web, 'response', 650)],
        'The dashboard shows only an average, which masks variation across riders.',
      ),
    },
    {
      id: 'outlier',
      short: 'Spot a slow reply',
      kind: 'break',
      title: 'One reply arrives long after the others',
      body: ['Watch the replies arrive. In the sample, most searches took 40 ms and the slowest took 900 ms. The average sits much closer to the common result than to the slowest wait.'],
      callouts: [],
      whatChanged: ['The timing of each response is visible.'],
      metrics: [mean, metric('slowest', 'Slowest response', '900 ms', true)],
      facts: ['f3'],
      scene: scene(
        [browser, { ...app, state: 'slow' }],
        [web],
        [
          packet(web, 'request'),
          packet(web, 'request', 140),
          packet(web, 'request', 280),
          packet(web, 'response', 600),
          packet(web, 'response', 790),
          packet(web, 'response', 960, 1600),
        ],
        'Three example searches leave together. The last reply takes much longer to return.',
      ),
    },
    {
      id: 'count-and-time',
      short: 'Count and time',
      kind: 'technique',
      title: 'Use a counter and a stopwatch',
      body: [
        'For throughput, count completions in a time window. This sample has 100 completions in 2 seconds, or 50 requests per second.',
        'For response time, start the clock when the browser sends a search and stop it on the reply. That whole wait is the **response time**. “Latency” is often used to mean the same, but strictly it is only the time a request waits to be handled.',
      ],
      callouts: [],
      whatChanged: ['The dashboard reports a rate and keeps the individual timings.'],
      metrics: [throughput, metric('window', 'Observation window', '2 s')],
      facts: ['f1', 'f2', 'f8', 'f11'],
      scene: scene(
        [{ ...browser, badge: 'Time each reply' }, { ...app, badge: 'Count completions' }],
        [web],
        [packet(web, 'request'), packet(web, 'response', 650)],
        'A counter tracks completed searches over a window. A stopwatch tracks each client’s wait.',
      ),
    },
    {
      id: 'sort',
      short: 'Sort the timings',
      kind: 'technique',
      title: 'Lay out the timings from fast to slow',
      body: [
        'Place all 100 response times in order. The first 94 are 40 ms, the next 4 are 200 ms, and the last 2 are 900 ms.',
        'Grouping the repeated values makes it easy to see how far the slowest searches sit from the rest.',
      ],
      callouts: [],
      whatChanged: ['The response times are grouped in ascending order.'],
      metrics: [metric('completed', 'Completed searches', '100'), mean],
      facts: ['f3', 'f4', 'f5'],
      scene: scene(
        [{ ...fast, state: 'active' }, middle, tail],
        [],
        [],
        'From left to right, 94 searches took 40 ms, 4 took 200 ms, and 2 took 900 ms.',
      ),
    },
    {
      id: 'percentile-cutoffs',
      short: 'Read the percentiles',
      kind: 'technique',
      title: 'Use the median for typical waits and p99 for the tail',
      body: [
        'The middle of the sorted sample is 40 ms, so p50 is 40 ms. The 95th search took 200 ms, so p95 is 200 ms.',
        'The 99th search took 900 ms, so p99 is 900 ms. Ties mean more than 99% of the sample can be at or below that cutoff.',
      ],
      callouts: [],
      whatChanged: ['The percentile cutoffs show both the common wait and the slow tail.'],
      metrics: [p50, p95, p99],
      facts: ['f4', 'f5'],
      scene: scene(
        [
          { ...fast, badge: 'p50', state: 'active' },
          { ...middle, badge: 'p95', state: 'active' },
          { ...tail, badge: 'p99' },
        ],
        [],
        [],
        'In the sorted sample, p50 is in the 40 ms group, p95 in the 200 ms group, and p99 in the 900 ms group.',
      ),
    },
    {
      id: 'queue-wait',
      short: 'Wait for a slot',
      kind: 'technique',
      title: 'A quick search can spend most of its time waiting',
      body: [
        'In a separate example, the server has one processing slot. An earlier search holds it while a new search waits in the queue.',
        'Ignore network time here. The new search waits 200 ms and takes 40 ms to process. The rider sees 240 ms.',
      ],
      callouts: [],
      whatChanged: ['The client’s clock keeps running while the request is queued.'],
      metrics: [
        metric('queue', 'Queue wait', '200 ms'),
        metric('service', 'Processing time', '40 ms'),
        metric('elapsed', 'Client wait', '240 ms', true),
      ],
      facts: ['f2', 'f6', 'f8'],
      scene: scene(
        [browser, { ...queue, state: 'active', badge: 'Waiting for a slot' }, { ...app, state: 'slow', badge: 'Busy' }],
        [enqueue, dequeue],
        [
          packet(enqueue, 'request'),
          packet(dequeue, 'request', 1550),
          packet(dequeue, 'response', 2350),
          packet(enqueue, 'response', 3000),
        ],
        'A new search waits behind work already in progress, then runs and returns to the rider.',
      ),
    },
    {
      id: 'report-together',
      short: 'Report both metrics',
      kind: 'tradeoff',
      title: 'Add a tail metric to the completion rate',
      body: [
        'Throughput shows how much work finished. Pair it with p50 and a tail percentile to see how long riders waited.',
        'For a combined p99 across servers, do not average their p99s. Add their histograms, then read p99 from the combined one.',
      ],
      callouts: [
        { kind: 'good-to-know', body: 'A histogram groups timings into ranges. A percentile picks a cutoff from that distribution.', facts: ['f5', 'f9', 'f10'] },
      ],
      whatChanged: ['The dashboard now shows a rate and the spread of response times.'],
      metrics: [throughput, p50, p95, p99],
      facts: ['f1', 'f3', 'f4', 'f5', 'f9', 'f10'],
      scene: scene(
        [fast, middle, tail],
        [],
        [],
        'The throughput tile summarizes completions and the three groups show the spread of response times.',
      ),
    },
    {
      id: 'parallel-wait',
      short: 'Wait for both calls',
      kind: 'case',
      title: 'The slow backend sets the pace',
      body: [
        'The ticket app asks for the fare and the seat count at the same time. This page needs both answers.',
        'The fare arrives first. The rider still waits for the seat count before the app can reply.',
      ],
      callouts: [],
      whatChanged: ['A parallel call extends the user’s wait.'],
      metrics: [],
      facts: ['f7'],
      scene: scene(
        [browser, { ...app, x: 5, state: 'active' }, fares, seats],
        [web, priceCall, seatCall],
        [
          packet(web, 'request'),
          packet(priceCall, 'request', 650),
          packet(seatCall, 'request', 650),
          packet(priceCall, 'response', 1250),
          packet(seatCall, 'response', 1900, 1100),
          packet(web, 'response', 3100),
        ],
        'The two backend calls start together. The app answers the rider after the slower seat inventory call finishes.',
      ),
    },
    {
      id: 'recap',
      short: 'Read rate and wait',
      kind: 'recap',
      title: 'Keep the rate and the waits side by side',
      body: [
        'Count completed searches for throughput. Measure each search at the browser and sort the results to see typical and tail waits.',
        'If the tail gets slower, follow a slow request and check whether it waited for a processing slot or for a backend reply.',
      ],
      callouts: [],
      whatChanged: ['The same sample answers both questions about performance.'],
      metrics: [throughput, p50, p95, p99],
      facts: ['f1', 'f2', 'f4', 'f5', 'f6', 'f7', 'f8'],
      scene: scene(
        [fast, middle, { ...tail, badge: 'Slow tail' }],
        [],
        [],
        'The 50 requests per second rate coexists with a 900 ms p99 in the sample.',
      ),
    },
  ],
  wwh: {
    why: ['A completion rate describes system output. A response-time distribution describes what users waited for.'],
    when: ['Use both during load tests or when a busy service still completes work but users report stalls.'],
    whenNot: ['A tail percentile alone cannot tell you how many requests finished or which part of a request caused a stall.'],
    how: ['Count completions over a defined interval. Measure response times at the client, then sort them or build a histogram to find the cutoffs.'],
    tradeoffs: ['One mean is easy to report. Percentiles expose more of the spread, but to combine them across servers you add histograms; averaging percentiles does not work.'],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11'],
  },
  quiz: [
    {
      q: 'The app finishes 100 searches in 2 seconds. What was its throughput?',
      options: ['50 requests per second', '2 milliseconds per request', '100 requests per second'],
      answer: 0,
      explain: 'Divide the number of completions by the length of the window. Here 100 divided by 2 is 50.',
      facts: ['f1'],
    },
    {
      q: 'What does a p99 of 900 ms say about the sample?',
      options: ['A typical request took 900 ms', 'At least 99% of the sampled requests finished in 900 ms or less', 'The app processed 900 requests per second'],
      answer: 1,
      explain: 'p99 is a cutoff in the ordered response times, even when several measurements have the same value.',
      facts: ['f5'],
    },
    {
      q: 'The same page needs the fare and seat count. Both calls start together, but seat inventory takes longer. When can the app respond?',
      options: ['When the fare arrives', 'As soon as both calls start', 'After the seat count arrives'],
      answer: 2,
      explain: 'The app needs both results, so the last required reply determines when it can answer.',
      facts: ['f7'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'Throughput measures how many requests an application processes per unit of time.', cite: 'UDS p.22' },
    { id: 'f2', claim: 'Client response time measures the elapsed time from sending a request to receiving its reply.', cite: 'UDS p.22' },
    { id: 'f3', claim: 'A mean response time can hide how slow the tail of the distribution is.', cite: 'SRE ch "Monitoring Distributed Systems" § Worrying About Your Tail' },
    { id: 'f4', claim: 'The median (p50) is the midpoint of response times ordered from fastest to slowest.', cite: 'DDIA pp.34–35' },
    { id: 'f5', claim: 'A response-time percentile gives a threshold at or below which at least that percentage of the measured requests finish.', cite: 'UDS p.321' },
    { id: 'f6', claim: 'When processing capacity is limited, slow requests can make later requests spend longer waiting in the queue.', cite: 'DDIA pp.35–36' },
    { id: 'f7', claim: 'A request that needs all of its parallel backend calls to finish has to wait for the slowest one.', cite: 'DDIA p.36' },
    { id: 'f8', claim: 'Measuring response time at the client captures waiting that a timer around server processing can miss.', cite: 'DDIA p.36' },
    { id: 'f9', claim: 'Averaging percentiles from separate machines or time windows does not give the combined percentile; combine the data by adding the histograms instead.', cite: 'DDIA p.36' },
    { id: 'f10', claim: 'A histogram records counts of requests in ranges of response times so the spread of the distribution can be seen.', cite: 'SRE ch "Monitoring Distributed Systems" § Worrying About Your Tail' },
    { id: 'f11', claim: 'The response time a client measures covers processing, network delays and queueing; in the strict sense, latency is just the part where a request sits waiting to be handled.', cite: 'DDIA p.34' },
  ],
}

export default lesson
