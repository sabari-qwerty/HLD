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
const metric = (id: string, label: string, icon: string, value: string, facts: string[] = [], emphasis = false): Metric =>
  ({ id, label, icon, value, emphasis, illustrative: facts.length === 0, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

const lesson: Lesson = {
  num: 3,
  slug: 'estimation',
  title: 'Back-of-the-envelope estimation',
  summary: 'Turn user counts into requests per second, storage and bandwidth with round numbers.',
  level: 'Beginner',
  minutes: 12,
  learn: [
    'Data units and the latency numbers to know',
    'How to turn daily users into QPS and peak QPS',
    'How to estimate storage and bandwidth',
    'Why rounding and written assumptions matter',
  ],
  prereqs: ['hld-framework', 'the-three-goals'],
  steps: [
    step({
      id: 'how-big',
      short: 'How big is it?',
      kind: 'problem',
      title: 'How many requests? How much disk?',
      body: [
        'You are asked to size a Twitter-like app. You know it has 300 million monthly users.',
        'Will one server do? Will one disk do? You need numbers before you can choose a design.',
      ],
      metrics: [metric('mau', 'Monthly users', 'Users', '300 million', ['f10'])],
      facts: ['f1', 'f10'],
      scene: scene('Users send requests to a system whose size is still unknown.', [
        node('users', 'client', 'Users', 1, 4, { badge: '300 million / month' }),
        node('server', 'server', 'Servers', 6, 4, { sub: 'how many?', state: 'active' }),
        node('db', 'database', 'Storage', 10, 4, { sub: 'how much?' }),
      ], [
        edge('u-s', 'users', 'server', { active: true }),
        edge('s-d', 'server', 'db'),
      ], [packet('u-s', { count: 3, delayMs: 200 })]),
    }),
    step({
      id: 'just-guess',
      short: 'Just guess',
      kind: 'naive',
      title: 'The first idea: guess',
      body: [
        '"One server and one big disk should be fine."',
        'It sounds reasonable, because we have no idea how large the numbers are.',
      ],
      facts: ['f10', 'f18'],
      scene: scene('A guess: one server and one six terabyte disk.', [
        node('users', 'client', 'Users', 1, 4),
        node('server', 'server', 'One server', 6, 4),
        node('db', 'database', 'One disk', 10, 4, { badge: '6 TB', sub: 'typical large disk' }),
      ], [
        edge('u-s', 'users', 'server', { active: true }),
        edge('s-d', 'server', 'db'),
      ], [packet('u-s'), packet('s-d', { delayMs: 900 })]),
    }),
    step({
      id: 'guess-breaks',
      short: 'The guess breaks',
      kind: 'break',
      title: 'The disk is full on day one',
      body: [
        'The media in this exercise adds up to **30 TB every day**. A large disk of 6 TB (the book\'s figure from its time of writing) would fill about five times a day.',
        'The guess was not a little wrong. Day one alone needs 5 such disks, and 5 years of media needs thousands.',
      ],
      metrics: [
        metric('day', 'New media per day', 'HardDrive', '30 TB', ['f13'], true),
        metric('disk', 'One large disk', 'Database', '6 TB', ['f18']),
      ],
      facts: ['f13', 'f14', 'f18'],
      scene: scene('Writes overflow the single disk and are lost.', [
        node('users', 'client', 'Users', 1, 4),
        node('server', 'server', 'One server', 6, 4, { state: 'slow' }),
        node('db', 'database', 'One disk', 10, 4, { state: 'failed', badge: 'full', sub: '30 TB a day' }),
      ], [
        edge('u-s', 'users', 'server', { active: true }),
        edge('s-d', 'server', 'db', { style: 'error', broken: true }),
      ], [packet('u-s', { count: 3, delayMs: 200 }), packet('s-d', { style: 'error', dropAt: 0.7, delayMs: 900, count: 3 })], ['request', 'error']),
    }),
    step({
      id: 'units',
      short: 'Learn the units',
      kind: 'technique',
      title: 'Tool 1: data units',
      body: [
        'A byte is 8 bits, and one plain English (ASCII) character is one byte.',
        'Think in steps of about a thousand: KB, MB, GB, TB, PB.',
      ],
      metrics: [
        metric('kb', '1 KB ≈ 2^10', 'File', 'thousand', ['f4']),
        metric('mb', '1 MB ≈ 2^20', 'Image', 'million', ['f4']),
        metric('gb', '1 GB ≈ 2^30', 'Film', 'billion', ['f4']),
        metric('tb', '1 TB ≈ 2^40', 'HardDrive', 'trillion', ['f4']),
        metric('pb', '1 PB ≈ 2^50', 'Database', 'quadrillion', ['f4']),
      ],
      facts: ['f2', 'f3', 'f4'],
      scene: scene('Data units grow by about a thousand at each step.', [
        node('kb', 'note', 'KB', 0, 4),
        node('mb', 'note', 'MB', 3, 4),
        node('gb', 'note', 'GB', 6, 4),
        node('tb', 'note', 'TB', 9, 4),
        node('pb', 'note', 'PB', 12, 4, { state: 'active' }),
      ], [
        edge('k-m', 'kb', 'mb', { label: '×1000' }),
        edge('m-g', 'mb', 'gb', { label: '×1000' }),
        edge('g-t', 'gb', 'tb', { label: '×1000' }),
        edge('t-p', 'tb', 'pb', { label: '×1000' }),
      ], [], ['request']),
    }),
    step({
      id: 'latency',
      short: 'Know the speeds',
      kind: 'technique',
      title: 'Tool 2: how slow is slow?',
      body: [
        'Reading 1 MB takes about 250 µs from memory, 10 ms from the network and 30 ms from disk. Across an ocean and back takes about 150 ms.',
        'These figures date from 2010 and some are outdated. Remember the **order**: memory is fast, disk is slow, far away is slowest to reach.',
      ],
      callouts: [
        callout('good-to-know', 'What to do with it', 'Avoid disk seeks when you can, and compress data before sending it over the internet.', ['f9']),
      ],
      metrics: [
        metric('mem', '1 MB from memory', 'Cpu', '250 µs', ['f6']),
        metric('net', '1 MB from network', 'Network', '10 ms', ['f6']),
        metric('disk', '1 MB from disk', 'HardDrive', '30 ms', ['f6'], true),
        metric('far', 'CA ↔ Netherlands', 'Globe', '150 ms', ['f7']),
      ],
      facts: ['f5', 'f6', 'f7', 'f8', 'f9'],
      scene: scene('A server reads the same data from memory, from disk and from a far datacenter.', [
        node('server', 'server', 'Server', 2, 4, { state: 'active' }),
        node('mem', 'cache', 'Memory', 7, 1, { badge: '250 µs' }),
        node('disk', 'storage', 'Disk', 7, 7, { badge: '30 ms', state: 'slow' }),
        node('far', 'service', 'Far datacenter', 11, 4, { badge: '150 ms round trip', state: 'slow' }),
      ], [
        edge('s-m', 'server', 'mem', { active: true }),
        edge('s-d', 'server', 'disk'),
        edge('s-f', 'server', 'far'),
      ], [
        packet('s-m', { durationMs: 300 }),
        packet('s-d', { durationMs: 1500 }),
        packet('s-f', { durationMs: 2400 }),
      ], ['request']),
    }),
    step({
      id: 'assumptions',
      short: 'Write assumptions',
      kind: 'technique',
      title: 'Tool 3: write down what you assume',
      body: [
        '300 million monthly users. Half use it daily. Each posts 2 times a day. 10% of posts carry media. Keep data for 5 years.',
        'These are **made-up exercise numbers**, not real Twitter data. Write them down with units, so anyone can challenge them.',
      ],
      callouts: [
        callout('warning', 'Label your units', 'A bare "5" could be 5 KB or 5 MB.', ['f16']),
      ],
      metrics: [
        metric('dau', 'Daily users', 'Users', '150 million', ['f11'], true),
        metric('posts', 'Posts per user', 'Send', '2 per day', ['f10']),
        metric('media', 'With media', 'Image', '10%', ['f10']),
      ],
      facts: ['f10', 'f11', 'f16'],
      scene: scene('Monthly users are turned into daily active users on a written assumption list.', [
        node('mau', 'client', 'Monthly users', 1, 4, { badge: '300 million' }),
        node('dau', 'user', 'Daily users', 6, 4, { badge: '150 million', state: 'new' }),
        node('list', 'note', 'Assumptions', 10, 4, { sub: '2 posts, 10% media, 5 years' }),
      ], [
        edge('m-d', 'mau', 'dau', { active: true, label: '× 50%' }),
      ], [packet('m-d')], ['request']),
    }),
    step({
      id: 'qps',
      short: 'QPS and peak',
      kind: 'technique',
      title: 'Requests per second',
      body: [
        '150 million × 2 posts = 300 million posts a day. A day has 24 × 3600 = 86,400 seconds. That gives about **3500 posts per second** (QPS).',
        'Traffic is not flat. This exercise takes the **peak** as twice the average: about 7000.',
      ],
      metrics: [
        metric('qps', 'Write QPS', 'Zap', '~3500', ['f11']),
        metric('peak', 'Peak QPS', 'TrendingUp', '~7000', ['f12'], true),
      ],
      whatChanged: ['+ Enough servers for the peak, not the average'],
      facts: ['f11', 'f12'],
      scene: scene('Posts arrive at several servers, sized for the peak rate.', [
        node('users', 'client', 'Daily users', 0, 4, { badge: '150 million' }),
        node('lb', 'loadbalancer', 'Load balancer', 4, 4, { badge: '~7000 / s peak' }),
        node('a', 'server', 'Server A', 9, 1, { state: 'new' }),
        node('b', 'server', 'Server B', 9, 4, { state: 'new' }),
        node('c', 'server', 'Server C', 9, 7, { state: 'new', sub: 'count is illustrative' }),
      ], [
        edge('u-l', 'users', 'lb', { active: true }),
        edge('l-a', 'lb', 'a', { active: true }),
        edge('l-b', 'lb', 'b', { active: true }),
        edge('l-c', 'lb', 'c', { active: true }),
      ], [packet('u-l', { count: 4, delayMs: 150 }), packet('l-a', { delayMs: 900 }), packet('l-b', { delayMs: 1100 }), packet('l-c', { delayMs: 1300 })]),
    }),
    step({
      id: 'storage',
      short: 'Storage',
      kind: 'technique',
      title: 'How much disk?',
      body: [
        '300 million posts a day × 10% with media × 1 MB = **30 TB per day**.',
        'Over 5 years: 30 TB × 365 × 5 = about **55 PB**. The exercise estimates only media storage.',
      ],
      metrics: [
        metric('day', 'Per day', 'HardDrive', '30 TB', ['f13']),
        metric('total', 'In 5 years', 'Database', '~55 PB', ['f14'], true),
      ],
      whatChanged: ['+ Separate storage for media'],
      facts: ['f13', 'f14'],
      scene: scene('Media files go to large object storage that grows every day.', [
        node('users', 'client', 'Users', 0, 4),
        node('server', 'server', 'Servers', 5, 4),
        node('media', 'storage', 'Media storage', 10, 2, { state: 'new', badge: '~55 PB in 5 years' }),
        node('db', 'database', 'Post text', 10, 6),
      ], [
        edge('u-s', 'users', 'server', { active: true }),
        edge('s-m', 'server', 'media', { active: true, label: '30 TB / day' }),
        edge('s-d', 'server', 'db'),
      ], [packet('u-s'), packet('s-m', { delayMs: 900, durationMs: 1300 }), packet('s-d', { delayMs: 900 })]),
    }),
    step({
      id: 'bandwidth',
      short: 'Bandwidth',
      kind: 'technique',
      title: 'Bytes per second on the wire',
      body: [
        '**Bandwidth** here means data moved per second: requests per second × size of each.',
        'For uploads: 30 TB a day ÷ 86,400 seconds ≈ **350 MB per second** on average, coming in. This uses decimal units: 1 TB = 10^12 bytes and 1 MB = 10^6 bytes, a rounded version of the powers of two. Reads would add to this; the exercise gives no read numbers.',
      ],
      callouts: [
        callout('key-idea', 'Same bandwidth, different system', '100,000 requests per second of 1 kB, and 3 requests per minute of 2 GB, move the same data per second. Yet they need very different designs. Estimate QPS **and** size.', ['f19']),
      ],
      metrics: [
        metric('in', 'Upload, average', 'ArrowUp', '~350 MB/s', ['f22'], true),
      ],
      facts: ['f13', 'f19', 'f22'],
      scene: scene('Uploads flow into media storage at about 350 megabytes per second.', [
        node('users', 'client', 'Users', 0, 4),
        node('server', 'server', 'Servers', 5, 4),
        node('media', 'storage', 'Media storage', 10, 4, { state: 'active' }),
      ], [
        edge('u-s', 'users', 'server', { active: true, label: '~350 MB/s' }),
        edge('s-m', 'server', 'media', { active: true }),
      ], [packet('u-s', { count: 5, delayMs: 150 }), packet('s-m', { count: 5, delayMs: 900 })], ['request']),
    }),
    step({
      id: 'round',
      short: 'Round the numbers',
      kind: 'tradeoff',
      title: 'Speed over precision',
      body: [
        'Do not solve 99987 ÷ 9.1 by hand. Use 100,000 ÷ 10.',
        'The goal is to know the **size** of the problem. An estimate is only as good as its assumptions, and it shows how you reason.',
      ],
      callouts: [
        callout('key-idea', 'A handy shortcut', 'A day is 86,400 seconds. Rounding it to 100,000 turns 300 million a day into about 3000 per second, close to 3500.', ['f15', 'f11']),
      ],
      facts: ['f1', 'f11', 'f15', 'f17'],
      scene: scene('An exact sum is replaced by a rounded one.', [
        node('exact', 'note', '99987 ÷ 9.1', 2, 4, { state: 'dimmed', sub: 'slow' }),
        node('round', 'note', '100,000 ÷ 10', 8, 4, { state: 'active', sub: 'good enough' }),
      ], [
        edge('e-r', 'exact', 'round', { active: true, label: 'round' }),
      ], [packet('e-r')], ['request']),
    }),
    step({
      id: 'file-storage',
      short: 'A file drive',
      kind: 'case',
      title: 'Try it: a file storage service',
      body: [
        'Assume 50 million users, 10 million active daily, 10 GB free each, 2 uploads a day, one read for every write.',
        'Space: 50 million × 10 GB = **500 PB**. Uploads: 10 million × 2 ÷ 86,400 ≈ 230 per second (the book writes ~240). Peak: about 480.',
      ],
      metrics: [
        metric('space', 'Allocated space', 'HardDrive', '500 PB', ['f21'], true),
        metric('qps', 'Upload QPS', 'Zap', '~240', ['f21']),
        metric('peak', 'Peak QPS', 'TrendingUp', '~480', ['f21']),
      ],
      facts: ['f20', 'f21'],
      scene: scene('Users upload and download files from a storage service.', [
        node('users', 'client', 'Users', 1, 4, { badge: '10 million daily' }),
        node('api', 'server', 'Upload API', 6, 4, { badge: '~240 / s' }),
        node('files', 'storage', 'File storage', 10, 4, { state: 'new', badge: '500 PB' }),
      ], [
        edge('u-a', 'users', 'api', { active: true, bidirectional: true }),
        edge('a-f', 'api', 'files', { active: true, bidirectional: true }),
      ], [packet('u-a'), packet('a-f', { delayMs: 900 }), packet('u-a', { style: 'response', reverse: true, delayMs: 1800 })]),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Assume, multiply, round, label',
      body: [
        '**QPS** = daily users × actions each ÷ 86,400. **Peak** = a multiple of that, here 2×. **Storage** = items per day × size × days kept. **Bandwidth** = requests per second × size.',
        'Write assumptions down, round boldly, and keep the units.',
      ],
      facts: ['f11', 'f12', 'f14', 'f15', 'f16', 'f19'],
      scene: scene('Assumptions feed QPS, storage and bandwidth estimates.', [
        node('assume', 'note', 'Assumptions', 2, 4),
        node('qps', 'note', 'QPS + peak', 8, 1),
        node('storage', 'note', 'Storage', 8, 4),
        node('bw', 'note', 'Bandwidth', 8, 7),
      ], [
        edge('a-q', 'assume', 'qps', { active: true }),
        edge('a-s', 'assume', 'storage', { active: true }),
        edge('a-b', 'assume', 'bw', { active: true }),
      ], [packet('a-q'), packet('a-s', { delayMs: 300 }), packet('a-b', { delayMs: 600 })], ['request']),
    }),
  ],
  wwh: {
    why: [
      'It shows whether a design can meet the requirements before anything is built.',
      'It reveals which part is the hard one: here, media storage.',
    ],
    when: [
      'Right after scoping, and again to check a high-level design.',
      'When choosing how many servers, how much cache or how much disk.',
    ],
    whenNot: [
      'Do not use it where you need exact figures: it only gives the rough size.',
      'Do not treat the 2010 latency numbers as current measurements.',
    ],
    how: [
      'Write assumptions and units.',
      'QPS from daily users and actions, then apply a peak factor.',
      'Storage from items per day, size and retention.',
      'Bandwidth from request rate and size. Round everything.',
    ],
    tradeoffs: [
      'Rounding is fast but loses precision.',
      'A wrong assumption gives a wrong answer, so state it where others can see it.',
    ],
    facts: ['f1', 'f8', 'f12', 'f15', 'f16', 'f17', 'f19'],
  },
  quiz: [
    {
      q: '150 million daily users each post 2 times a day. About what is the average write QPS?',
      options: ['~350', '~3500', '~35,000', '~300 million'],
      answer: 1,
      explain: '300 million posts ÷ 86,400 seconds is about 3500 per second.',
      facts: ['f11'],
    },
    {
      q: 'Which is slowest, using the book\'s 2010 figures?',
      options: ['Reading 1 MB from memory', 'A round trip inside a datacenter', 'Reading 1 MB from disk', 'A main memory reference'],
      answer: 2,
      explain: 'Disk takes about 30 ms for 1 MB, against 500 µs, 250 µs and 100 ns for the others.',
      facts: ['f5', 'f6'],
    },
    {
      q: '30 TB of media arrives per day and is kept 5 years. About how much is that in total?',
      options: ['~55 TB', '~150 TB', '~55 PB', '~500 PB'],
      answer: 2,
      explain: '30 TB × 365 × 5 is about 55 PB.',
      facts: ['f14'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'Back-of-the-envelope calculations are estimates built from thought experiments and common performance numbers, to get a feel for which designs will meet your requirements.', cite: 'SDI1 p.34' },
    { id: 'f2', claim: 'To estimate well you should know powers of two, common latency numbers and availability numbers.', cite: 'SDI1 p.34' },
    { id: 'f3', claim: 'A byte is 8 bits, and an ASCII character takes one byte.', cite: 'SDI1 p.35' },
    { id: 'f4', claim: 'Data units step by powers of two: 2^10 is about a thousand (1 KB), 2^20 a million (1 MB), 2^30 a billion (1 GB), 2^40 a trillion (1 TB) and 2^50 a quadrillion (1 PB).', cite: 'SDI1 p.35' },
    { id: 'f5', claim: 'Rounded latency figures published in 2010: a main memory reference takes 100 ns and a round trip within a datacenter 500 µs.', cite: 'SDI1 p.36' },
    { id: 'f6', claim: 'Reading 1 MB sequentially takes 250 µs from memory, 10 ms from the network and 30 ms from disk (2010 figures).', cite: 'SDI1 p.36' },
    { id: 'f7', claim: 'A packet from California to the Netherlands and back takes 150 ms (2010 figure).', cite: 'SDI1 p.36' },
    { id: 'f8', claim: 'Some of the 2010 latency numbers are outdated, but they still show which operations are fast and which are slow.', cite: 'SDI1 p.36' },
    { id: 'f9', claim: 'Takeaways: memory is fast and disk is slow, avoid disk seeks, simple compression is fast, and compress data before sending it over the internet.', cite: 'SDI1 p.37' },
    { id: 'f10', claim: 'Twitter-style exercise assumptions (not real Twitter numbers): 300 million monthly active users, 50% use it daily, 2 posts per user per day, 10% of posts contain media, data kept for 5 years.', cite: 'SDI1 p.39' },
    { id: 'f11', claim: 'Daily active users are 300 million × 50% = 150 million, so write QPS is 150 million × 2 ÷ 24 ÷ 3600, about 3500.', cite: 'SDI1 p.39' },
    { id: 'f12', claim: 'The exercise takes peak QPS as 2 × average QPS, about 7000.', cite: 'SDI1 p.39' },
    { id: 'f13', claim: 'A tweet is assumed to be a 64 byte id, 140 bytes of text and 1 MB of media; only media storage is estimated: media storage is 150 million × 2 × 10% × 1 MB = 30 TB per day.', cite: 'SDI1 p.39' },
    { id: 'f14', claim: 'Over 5 years that is 30 TB × 365 × 5, about 55 PB of media.', cite: 'SDI1 p.39' },
    { id: 'f15', claim: 'Precision is not expected: use round numbers, for example solve 99987 ÷ 9.1 as 100,000 ÷ 10.', cite: 'SDI1 p.40' },
    { id: 'f16', claim: 'Write down your assumptions and label your units, because a bare "5" could mean 5 KB or 5 MB.', cite: 'SDI1 p.40' },
    { id: 'f17', claim: 'Common estimates are QPS, peak QPS, storage, cache size and number of servers, and the process matters more than the result.', cite: 'SDI1 p.40' },
    { id: 'f18', claim: 'A typical large hard drive held 6 TB when the book was written.', cite: 'DDIA p.458' },
    { id: 'f19', claim: 'A system for 100,000 requests per second of 1 kB each looks very different from one for 3 requests per minute of 2 GB each, although both have the same data throughput.', cite: 'DDIA p.38' },
    { id: 'f20', claim: 'A file storage exercise assumes 50 million signed-up users, 10 million daily active users, 10 GB of free space each, 2 uploads per user per day, 500 KB average files and a 1:1 read to write ratio.', cite: 'SDI1 p.246' },
    { id: 'f21', claim: 'It gives 50 million × 10 GB = 500 PB of allocated space, about 240 upload QPS and about 480 at peak.', cite: 'SDI1 p.247' },
    { id: 'f22', claim: '30 TB of media per day ÷ 86,400 seconds is about 347 MB per second on average, using decimal units (1 TB = 10^12 bytes, 1 MB = 10^6 bytes).', cite: 'SDI1 p.39 (derived)' },
  ],
}

export default lesson
