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
  num: 1,
  slug: 'hld-framework',
  title: 'What is HLD + a 4-step framework',
  summary: 'What a high-level design is, and a repeatable way to go from a vague question to a design you can defend.',
  level: 'Beginner',
  minutes: 10,
  learn: [
    'What a high-level design is',
    'Why drawing boxes first goes wrong',
    'The four steps: scope, blueprint, deep dive, wrap up',
    'How to split your time across the steps',
    'Why every choice is a trade-off',
  ],
  prereqs: [],
  steps: [
    step({
      id: 'vague-ask',
      short: 'The vague ask',
      kind: 'problem',
      title: '"Design a news feed"',
      body: [
        'Someone asks you to design a news feed like the one in a social app. That is the whole question.',
        'It is **open-ended** on purpose. There is no single perfect answer, and nobody expects a real product in one hour.',
      ],
      facts: ['f1'],
      scene: scene('A person asks you to design a news feed and nothing else is known yet.', [
        node('asker', 'user', 'Interviewer', 2, 3, { badge: 'design a news feed' }),
        node('you', 'user', 'You', 8, 3, { tag: 'you', state: 'active' }),
        node('unknown', 'note', '??? users, features, scale', 5, 6),
      ], [
        edge('ask', 'asker', 'you', { active: true, label: 'design it' }),
      ], [packet('ask')]),
    }),
    step({
      id: 'jump-in',
      short: 'Draw boxes at once',
      kind: 'naive',
      title: 'The first instinct: start drawing',
      body: [
        'A beginner picks tools right away: an app server, a database, a cache, a queue.',
        'It feels productive. But we have not asked a single question yet.',
      ],
      facts: ['f3'],
      scene: scene('A design drawn immediately: app, server, cache, queue and database.', [
        node('app', 'client', 'App', 0, 4),
        node('server', 'server', 'Server', 4, 4, { state: 'new' }),
        node('cache', 'cache', 'Cache', 8, 1, { state: 'new' }),
        node('queue', 'queue', 'Queue', 8, 4, { state: 'new' }),
        node('db', 'database', 'Database', 8, 7, { state: 'new' }),
      ], [
        edge('a-s', 'app', 'server', { active: true }),
        edge('s-c', 'server', 'cache'),
        edge('s-q', 'server', 'queue', { style: 'async' }),
        edge('s-d', 'server', 'db'),
      ], [packet('a-s')], ['request', 'async']),
    }),
    step({
      id: 'wrong-system',
      short: 'Wrong system',
      kind: 'break',
      title: 'You designed the wrong thing',
      body: [
        'The interviewer then says: it must work on mobile **and** web, show photos and video, and serve 10 million people a day.',
        'Your drawing has no place for large media files and was never sized for that traffic. Jumping to a final design is likely to give you the wrong system.',
      ],
      callouts: [
        callout('anti-pattern', 'Over-engineering', 'Adding every box you know is not a safe default. Extra complexity has a cost that keeps growing.', ['f2']),
      ],
      facts: ['f4', 'f7'],
      scene: scene('New requirements arrive and the drawn design cannot take media or the traffic.', [
        node('app', 'mobile', 'Mobile + web', 0, 4, { badge: 'photos, video' }),
        node('server', 'server', 'Server', 4, 4, { state: 'failed', sub: 'never sized' }),
        node('cache', 'cache', 'Cache', 8, 1, { state: 'dimmed', sub: 'needed?' }),
        node('queue', 'queue', 'Queue', 8, 4, { state: 'dimmed', sub: 'needed?' }),
        node('db', 'database', 'Database', 8, 7, { state: 'failed', sub: 'media here?' }),
      ], [
        edge('a-s', 'app', 'server', { style: 'error', broken: true }),
        edge('s-c', 'server', 'cache'),
        edge('s-q', 'server', 'queue', { style: 'async' }),
        edge('s-d', 'server', 'db'),
      ], [packet('a-s', { style: 'error', dropAt: 0.7, count: 3, delayMs: 200 })], ['request', 'error']),
    }),
    step({
      id: 'step-1-scope',
      short: '1. Understand scope',
      kind: 'technique',
      title: 'Step 1: understand the problem',
      body: [
        'Slow down and ask. Which features? How many users? How fast will it grow? What technology and services do we already have?',
        'If nobody answers, make an **assumption** and write it down.',
      ],
      callouts: [
        callout('key-idea', 'For the news feed', 'Mobile and web. Post and see friends\' posts, newest first. Up to 5000 friends. 10 million daily active users. Text, images and video.', ['f7']),
      ],
      whatChanged: ['+ Written requirements', '- Guessed components'],
      metrics: [
        metric('dau', 'Daily users', 'Users', '10 million', ['f7']),
        metric('friends', 'Max friends', 'UserPlus', '5000', ['f7']),
      ],
      facts: ['f3', 'f5', 'f6', 'f7'],
      scene: scene('You ask the interviewer questions and write the answers down.', [
        node('asker', 'user', 'Interviewer', 2, 3),
        node('you', 'user', 'You', 8, 3, { tag: 'you', state: 'active' }),
        node('notes', 'note', 'Requirements list', 5, 6, { state: 'new', sub: 'features, users, growth' }),
      ], [
        edge('q', 'you', 'asker', { active: true, label: 'how many users?', bidirectional: true }),
      ], [packet('q'), packet('q', { style: 'response', reverse: true, delayMs: 900 })]),
    }),
    step({
      id: 'step-2-blueprint',
      short: '2. High-level design',
      kind: 'technique',
      title: 'Step 2: draw the blueprint and get buy-in',
      body: [
        'Now draw the **high-level design**: a box diagram of the key parts and how they connect. Ask for feedback as you go.',
        'The news feed has two flows. **Publishing**: a post is saved to cache and database and added to friends\' feeds. **Reading**: friends\' posts are gathered, newest first.',
      ],
      callouts: [
        callout('good-to-know', 'How detailed?', 'API endpoints and database tables belong here for some problems. For something as huge as a search engine they are too low level.', ['f10']),
      ],
      whatChanged: ['+ API servers', '+ Cache and database', '+ Publish and read flows'],
      facts: ['f8', 'f10', 'f11'],
      scene: scene('High-level design: the app talks to web servers, which write to cache and database and read feeds back.', [
        node('app', 'mobile', 'Mobile + web', 1, 4),
        node('web', 'server', 'Web servers', 5, 4, { state: 'new' }),
        node('cache', 'cache', 'Feed cache', 9, 2, { state: 'new' }),
        node('db', 'database', 'Post database', 9, 6, { state: 'new' }),
      ], [
        edge('a-w', 'app', 'web', { active: true, label: 'publish / read', bidirectional: true }),
        edge('w-c', 'web', 'cache', { bidirectional: true }),
        edge('w-d', 'web', 'db', { bidirectional: true }),
      ], [
        packet('a-w'),
        packet('w-d', { delayMs: 900 }),
        packet('w-c', { delayMs: 900 }),
        packet('a-w', { style: 'response', reverse: true, delayMs: 1800 }),
      ]),
    }),
    step({
      id: 'check-the-fit',
      short: 'Check it fits',
      kind: 'technique',
      title: 'Check the blueprint against the scale',
      body: [
        'Do a quick **back-of-the-envelope** calculation: does this blueprint fit the scale you wrote down in step 1?',
        'Here, 10 million daily users is the number every box must survive. Lesson 3 shows how to do the math.',
      ],
      metrics: [metric('dau', 'Daily users', 'Users', '10 million', ['f7'], true)],
      facts: ['f9', 'f7'],
      scene: scene('The blueprint is checked against ten million daily active users.', [
        node('app', 'mobile', 'Mobile + web', 1, 4, { badge: '10 million DAU' }),
        node('web', 'server', 'Web servers', 5, 4, { state: 'active', sub: 'enough of them?' }),
        node('cache', 'cache', 'Feed cache', 9, 2, { sub: 'big enough?' }),
        node('db', 'database', 'Post database', 9, 6, { sub: 'room for media?' }),
      ], [
        edge('a-w', 'app', 'web', { active: true }),
        edge('w-c', 'web', 'cache'),
        edge('w-d', 'web', 'db'),
      ], [packet('a-w', { count: 3, delayMs: 100 })]),
    }),
    step({
      id: 'step-3-deep-dive',
      short: '3. Deep dive',
      kind: 'technique',
      title: 'Step 3: go deep where it matters',
      body: [
        'You agreed on scope and on the blueprint. Now pick **which parts to dig into**, together with the interviewer.',
        'For the news feed, dig into publishing and reading the feed. For a URL shortener it would be the hash function. For chat, latency and online status.',
      ],
      callouts: [
        callout('warning', 'Do not get lost', 'Tiny details, such as the exact feed ranking formula, eat your time and do not show that you can design a system that scales.', ['f14']),
      ],
      whatChanged: ['+ Fan-out queue (deep dive on publishing)'],
      facts: ['f12', 'f13', 'f14', 'f24'],
      scene: scene('Deep dive on publishing: the web server hands the post to a queue and a worker fills friends feeds.', [
        node('app', 'mobile', 'Mobile + web', 0, 4),
        node('web', 'server', 'Web servers', 3, 4),
        node('queue', 'queue', 'Fan-out queue', 6, 4, { state: 'new', sub: 'illustrative' }),
        node('worker', 'worker', 'Fan-out worker', 9, 4, { state: 'new', sub: 'illustrative' }),
        node('cache', 'cache', 'Feed cache', 11, 1, { state: 'active' }),
        node('db', 'database', 'Post database', 3, 7),
      ], [
        edge('a-w', 'app', 'web', { active: true }),
        edge('w-d', 'web', 'db'),
        edge('w-q', 'web', 'queue', { style: 'async', active: true }),
        edge('q-k', 'queue', 'worker', { style: 'async', active: true }),
        edge('k-c', 'worker', 'cache', { active: true, label: 'add to friends\' feeds' }),
      ], [
        packet('a-w'),
        packet('w-q', { style: 'async', delayMs: 900 }),
        packet('q-k', { style: 'async', delayMs: 1800 }),
        packet('k-c', { delayMs: 2700, count: 3 }),
      ], ['request', 'async']),
    }),
    step({
      id: 'step-4-wrap-up',
      short: '4. Wrap up',
      kind: 'technique',
      title: 'Step 4: wrap up',
      body: [
        'Recap the design. Then look for weak points: bottlenecks, a server dying, a lost network, how to monitor and roll out, and what changes at the next scale, say growing from 1 million users to 10 million.',
        'Never say the design is perfect. There is always something to improve.',
      ],
      whatChanged: ['+ Failure cases', '+ Monitoring', '+ Next scale curve'],
      facts: ['f15', 'f25'],
      scene: scene('Wrap up: a web server fails and you explain how the design is monitored and improved.', [
        node('app', 'mobile', 'Mobile + web', 1, 4),
        node('web', 'server', 'Web server', 5, 4, { state: 'failed', badge: 'what if it dies?' }),
        node('cache', 'cache', 'Feed cache', 9, 2),
        node('db', 'database', 'Post database', 9, 6, { badge: 'bottleneck?' }),
        node('mon', 'service', 'Monitoring', 5, 1, { state: 'new' }),
      ], [
        edge('a-w', 'app', 'web', { style: 'error', broken: true }),
        edge('w-c', 'web', 'cache'),
        edge('w-d', 'web', 'db'),
        edge('m-w', 'mon', 'web', { style: 'async', active: true, label: 'errors, metrics' }),
      ], [packet('a-w', { style: 'error', dropAt: 0.8 }), packet('m-w', { style: 'async' })], ['request', 'async', 'error']),
    }),
    step({
      id: 'time-budget',
      short: 'Spend time wisely',
      kind: 'tradeoff',
      title: 'Breadth first, then depth',
      body: [
        'You have limited time. Draw the whole picture before polishing one box.',
        'A very rough split for 45 minutes is below. Change it to fit the problem.',
      ],
      callouts: [
        callout('key-idea', 'The first law of architecture', 'Everything is a trade-off. The second law: **why** matters more than how. So say why you chose each box.', ['f21', 'f22']),
      ],
      metrics: [
        metric('s1', '1. Scope', 'Search', '3–10 min', ['f16']),
        metric('s2', '2. Blueprint', 'PenTool', '10–15 min', ['f16']),
        metric('s3', '3. Deep dive', 'Layers', '10–25 min', ['f16'], true),
        metric('s4', '4. Wrap up', 'Flag', '3–5 min', ['f16']),
      ],
      facts: ['f16', 'f17', 'f18', 'f21', 'f22'],
      scene: scene('Four steps in order with a rough time for each.', [
        node('s1', 'note', '1. Scope', 0, 4, { tag: '3–10 min' }),
        node('s2', 'note', '2. Blueprint', 4, 4, { tag: '10–15 min' }),
        node('s3', 'note', '3. Deep dive', 8, 4, { tag: '10–25 min', state: 'active' }),
        node('s4', 'note', '4. Wrap up', 12, 4, { tag: '3–5 min' }),
      ], [
        edge('12', 's1', 's2', { active: true }),
        edge('23', 's2', 's3', { active: true }),
        edge('34', 's3', 's4', { active: true }),
      ], [packet('12'), packet('23', { delayMs: 900 }), packet('34', { delayMs: 1800 })], ['request']),
    }),
    step({
      id: 'web-crawler',
      short: 'Another example',
      kind: 'case',
      title: 'Same steps, a web crawler',
      body: [
        'A web crawler downloads pages and follows their links. Sounds simple, so start with step 1 again.',
        'The answers: it feeds a search engine, collects 1 billion pages a month, HTML only, stores them up to 5 years and skips duplicates. Each answer shapes a box.',
      ],
      metrics: [
        metric('pages', 'Pages per month', 'FileText', '1 billion', ['f23']),
        metric('keep', 'Keep for', 'Clock', '5 years', ['f23']),
      ],
      facts: ['f23'],
      scene: scene('A crawler downloads pages from the web, removes duplicates and stores HTML.', [
        node('web', 'service', 'The web', 0, 4),
        node('fetch', 'worker', 'Downloader', 4, 4, { state: 'active', sub: 'HTML only' }),
        node('dedupe', 'service', 'Duplicate check', 8, 4, { state: 'new' }),
        node('store', 'storage', 'Page storage', 12, 4, { badge: 'up to 5 years' }),
      ], [
        edge('w-f', 'web', 'fetch', { active: true, label: 'pages' }),
        edge('f-d', 'fetch', 'dedupe', { active: true }),
        edge('d-s', 'dedupe', 'store', { active: true }),
      ], [packet('w-f', { style: 'response' }), packet('f-d', { delayMs: 900 }), packet('d-s', { delayMs: 1800 })]),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Ask, sketch, dig, review',
      body: [
        '**1.** Understand the problem and fix the scope. **2.** Draw the high-level design and agree on it. **3.** Dig into the parts that matter. **4.** Wrap up with weak points and next steps.',
        'At work the same habit matters: architects and developers should talk both ways, not hand a drawing over a wall.',
      ],
      facts: ['f12', 'f15', 'f19', 'f20'],
      scene: scene('The four steps as a loop between you and your team.', [
        node('team', 'user', 'Your team', 1, 4),
        node('s1', 'note', '1. Scope', 5, 1),
        node('s2', 'note', '2. Blueprint', 9, 1),
        node('s3', 'note', '3. Deep dive', 9, 7),
        node('s4', 'note', '4. Wrap up', 5, 7),
      ], [
        edge('12', 's1', 's2', { active: true }),
        edge('23', 's2', 's3', { active: true }),
        edge('34', 's3', 's4', { active: true }),
        edge('t-1', 'team', 's1', { bidirectional: true, label: 'feedback' }),
        edge('t-4', 'team', 's4', { bidirectional: true }),
      ], [packet('12'), packet('23', { delayMs: 900 }), packet('34', { delayMs: 1800 })], ['request']),
    }),
  ],
  wwh: {
    why: [
      'Design questions are vague. A fixed order of steps stops you from solving the wrong problem.',
      'It makes your choices visible, so others can challenge them early.',
    ],
    when: [
      'A system design interview.',
      'Starting a new system or a large feature, when requirements are still open.',
    ],
    whenNot: [
      'Do not follow the time split rigidly: scope and the people you work with change it.',
      'Do not push API and schema detail into the blueprint of a very large problem.',
    ],
    how: [
      'Scope: ask about features, users, growth and existing services; write assumptions down.',
      'Blueprint: draw key components, check the numbers, get agreement.',
      'Deep dive: choose the few components that matter most.',
      'Wrap up: bottlenecks, failures, operations and the next scale step.',
    ],
    tradeoffs: [
      'Time spent on questions is time not spent drawing, but skipping them risks the wrong system.',
      'Detail on one box shows depth, but costs breadth.',
      'More components can solve more problems, but add lasting complexity.',
    ],
    facts: ['f2', 'f4', 'f5', 'f6', 'f9', 'f10', 'f12', 'f15', 'f17', 'f18', 'f19', 'f21'],
  },
  quiz: [
    {
      q: 'You are asked to "design a news feed". What should you do first?',
      options: ['Draw a cache and a database', 'Ask questions about features, users and scale', 'Pick a database', 'Explain the ranking algorithm'],
      answer: 1,
      explain: 'Step 1 is to understand the problem. Answering before that is a red flag and often designs the wrong system.',
      facts: ['f3', 'f4', 'f5'],
    },
    {
      q: 'What happens in step 2?',
      options: ['You tune one component in detail', 'You write the code', 'You propose a high-level design and get agreement on it', 'You list monitoring alerts'],
      answer: 2,
      explain: 'Step 2 is a box diagram of the key parts, checked against the scale and agreed with the interviewer.',
      facts: ['f8', 'f9'],
    },
    {
      q: 'At the end you are asked: "Is your design finished?" What is the best answer?',
      options: ['Yes, it is perfect', 'Point out bottlenecks, failure cases and what changes at the next scale', 'Start again from nothing', 'Add more components until time runs out'],
      answer: 1,
      explain: 'Never claim the design is perfect. The wrap up is where you show critical thinking.',
      facts: ['f15'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'No one expects you to design a real-world system in an hour; design problems are open-ended, ambiguous and have no perfect answer.', cite: 'SDI1 p.42' },
    { id: 'f2', claim: 'Over-engineering is a real problem: engineers who chase design purity often ignore trade-offs and the compounding cost of complex systems.', cite: 'SDI1 p.42' },
    { id: 'f3', claim: 'Answering quickly, without a thorough understanding of the requirements, is a major red flag; slow down and ask questions to clarify requirements and assumptions first.', cite: 'SDI1 p.43' },
    { id: 'f4', claim: 'Jumping straight to the final design is likely to lead you to design the wrong system.', cite: 'SDI1 p.43' },
    { id: 'f5', claim: 'Good step 1 questions cover which features to build, how many users there are, how fast the company expects to grow, and which technology and existing services you can reuse.', cite: 'SDI1 p.43' },
    { id: 'f6', claim: 'If a question is not answered for you, make an assumption and write it down.', cite: 'SDI1 p.43' },
    { id: 'f7', claim: 'In the news feed example the answers are: both mobile and web, users post and see friends\' feeds, reverse chronological order, up to 5000 friends, 10 million daily active users, and feeds with images and videos.', cite: 'SDI1 pp.43–44' },
    { id: 'f8', claim: 'Step 2 proposes a high-level design and gets agreement on it, using box diagrams of key components such as clients, APIs, web servers, data stores, cache, CDN and message queue.', cite: 'SDI1 p.44' },
    { id: 'f9', claim: 'Back-of-the-envelope calculations check whether the blueprint fits the scale constraints.', cite: 'SDI1 p.44' },
    { id: 'f10', claim: 'Whether to include API endpoints and database schema in the high-level design depends on the problem; for a very large problem such as a search engine that is too low level.', cite: 'SDI1 p.44' },
    { id: 'f11', claim: 'The news feed high-level design splits into two flows: publishing, where a post is written to cache and database and added to friends\' feeds, and feed building, which gathers friends\' posts in reverse chronological order.', cite: 'SDI1 pp.44–45' },
    { id: 'f12', claim: 'Step 3 starts once goals, scope and a high-level blueprint are agreed; you then identify and prioritize the components to dig into.', cite: 'SDI1 p.46' },
    { id: 'f13', claim: 'For a URL shortener the deep dive is the hash function; for a chat system it is latency and online/offline status.', cite: 'SDI1 p.46' },
    { id: 'f14', claim: 'Going into unnecessary detail, such as explaining Facebook\'s EdgeRank feed ranking algorithm, takes precious time and does not show that you can design a scalable system.', cite: 'SDI1 pp.46–47' },
    { id: 'f15', claim: 'Step 4 wraps up: name bottlenecks and improvements, recap the design, discuss error cases, monitoring and rollout, and the next scale curve; never claim the design is perfect.', cite: 'SDI1 p.49' },
    { id: 'f16', claim: 'A very rough time split for a 45 minute session is 3 to 10 minutes on scope, 10 to 15 on the high-level design, 10 to 25 on the deep dive and 3 to 5 on the wrap up.', cite: 'SDI1 p.50' },
    { id: 'f17', claim: 'The time split depends on the scope of the problem and the requirements.', cite: 'SDI1 p.50' },
    { id: 'f18', claim: 'Do not put too much detail into one component at the start: give the high-level design first, then drill down.', cite: 'SDI1 p.50' },
    { id: 'f19', claim: 'In the traditional view an architect extracts architecture characteristics from business requirements, picks patterns and styles and creates components, while developers create class diagrams, screens and code.', cite: 'FoSA p.19' },
    { id: 'f20', claim: 'A one-way handoff from architect to developers works badly; architects and developers need a two-way relationship on the same team.', cite: 'FoSA p.20' },
    { id: 'f21', claim: 'The First Law of Software Architecture: everything in software architecture is a trade-off.', cite: 'FoSA p.17' },
    { id: 'f22', claim: 'The Second Law of Software Architecture: why is more important than how.', cite: 'FoSA p.18' },
    { id: 'f23', claim: 'In the web crawler example the basic job is to download pages, take the links out of them and add those to the list to download; the clarifying answers are: it feeds search engine indexing, collects 1 billion pages per month, handles HTML only, stores pages for up to 5 years and ignores duplicate content.', cite: 'SDI1 p.134' },
    { id: 'f24', claim: 'In the news feed example the deep dive looks into two use cases: feed publishing and news feed retrieval.', cite: 'SDI1 p.47' },
    { id: 'f25', claim: 'The next scale curve means what has to change to grow, for example from a design that supports 1 million users to one that supports 10 million.', cite: 'SDI1 p.49' },
  ],
}

export default lesson
