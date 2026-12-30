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

// User names, friend counts and follower counts in the scenes are illustrative. Components follow SDI1 Figures 11-2 to 11-8.
const alice = (extra: Partial<DNode> = {}) => node('alice', 'mobile', 'Alice', 0, 4, { tag: 'posts', ...extra })
const web = (extra: Partial<DNode> = {}) => node('web', 'server', 'Web servers', 3, 4, { sub: 'auth + rate limit', ...extra })
const postSvc = (extra: Partial<DNode> = {}) => node('post', 'service', 'Post service', 6, 1, extra)
const postDb = (extra: Partial<DNode> = {}) => node('postdb', 'database', 'Post DB', 9, 0, extra)
const postCache = (extra: Partial<DNode> = {}) => node('postcache', 'cache', 'Post cache', 12, 0, extra)
const fanout = (extra: Partial<DNode> = {}) => node('fanout', 'service', 'Fanout service', 6, 4, extra)
const graph = (extra: Partial<DNode> = {}) => node('graph', 'database', 'Graph DB', 6, 7, { sub: 'friend IDs', ...extra })
const userCache = (extra: Partial<DNode> = {}) => node('ucache', 'cache', 'User cache', 3, 7, { sub: 'mute settings', ...extra })
const mq = (extra: Partial<DNode> = {}) => node('mq', 'queue', 'Message queue', 9, 4, extra)
const workers = (extra: Partial<DNode> = {}) => node('workers', 'worker', 'Fanout workers', 12, 4, extra)
const feedCache = (extra: Partial<DNode> = {}) => node('feed', 'cache', 'News feed cache', 12, 7, { sub: 'post IDs per user', ...extra })

const lesson: Lesson = {
  num: 99,
  slug: 'news-feed',
  title: 'News feed',
  summary: 'Design a home feed for the book’s 10-million-daily-user scenario: workers precompute each friend’s list of post IDs in the background when someone posts, celebrities’ posts are pulled instead, and the IDs are hydrated into full posts when the feed is read.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['caching-patterns', 'hot-partitions-the-celebrity-problem', 'message-queues', 'pub-sub-log-based-streaming'],
  learn: [
    'Split the system into publishing and reading flows',
    'Fan out on write: precompute every friend’s feed',
    'Why celebrities and idle users break pure push',
    'The hybrid: push for most, pull for celebrities',
    'Cache IDs, then hydrate posts at read time',
  ],
  steps: [
    step({
      id: 'home-feed',
      short: 'Build a home feed',
      kind: 'problem',
      title: 'Show each user their friends’ newest posts',
      body: [
        'A **news feed** is the always-updating list of stories on your home page: posts, photos, videos and likes from the people and pages you follow.',
        'In the book’s scenario, the app runs on web and mobile, has 10 million daily active users, and a user can have up to 5,000 friends. The feed is sorted newest first. Posts can include images and videos.',
        'The book calls fetching the feed fast crucial, so the read path is where speed matters most.',
      ],
      metrics: [
        metric('dau', 'Daily active users', '10 million', ['f2'], { illustrative: true }),
        metric('friends', 'Max friends', '5,000', ['f2'], { illustrative: true, emphasis: true }),
      ],
      facts: ['f1', 'f2', 'f12'],
      scene: scene(
        'Alice posts, and her friends Bob and Carol should see it at the top of their feeds. Names are illustrative.',
        [
          alice({ state: 'active' }),
          node('app', 'server', 'Feed app', 6, 4),
          node('bob', 'mobile', 'Bob', 11, 2, { tag: 'reads feed' }),
          node('carol', 'client', 'Carol', 11, 6, { tag: 'reads feed' }),
        ],
        [
          edge('a-app', 'alice', 'app', { label: 'POST "Hello"', active: true }),
          edge('app-b', 'app', 'bob', { style: 'response', label: 'in feed?', active: true }),
          edge('app-c', 'app', 'carol', { style: 'response', label: 'in feed?', active: true }),
        ],
        [packet('a-app'), packet('app-b', { style: 'response', delayMs: 900 }), packet('app-c', { style: 'response', delayMs: 1100 })],
      ),
    }),
    step({
      id: 'build-on-read',
      short: 'Build it on every load',
      kind: 'naive',
      title: 'First try: build the feed when someone opens it',
      body: [
        'Here is a naive way to build that (our illustration, not the book’s design). Store posts in a database. When Bob opens the app, look up his friends, query their recent posts, sort them newest first and return the top of the list.',
        'Nothing is computed in advance, so posting is cheap and no work is wasted on people who never log in. Building the feed on request like this is **fanout on read**, also called the pull model.',
      ],
      whatChanged: ['+ Post DB', 'Feed built per request'],
      facts: ['f3', 'f4', 'f8', 'f11'],
      scene: scene(
        'Naive illustration: when Bob loads the feed, the app looks up his friends in a table, queries their posts and sorts them newest first. The table layout is ours, not the book’s.',
        [
          node('bob', 'mobile', 'Bob', 0, 4, { state: 'active', tag: 'opens feed' }),
          node('app', 'server', 'Feed app', 4, 4, { state: 'active' }),
          node('friends', 'database', 'Friends table', 8, 1),
          node('postdb', 'database', 'Post DB', 8, 7),
          node('sort', 'note', 'sort newest first', 11, 4),
        ],
        [
          edge('b-app', 'bob', 'app', { label: 'GET /v1/me/feed', active: true }),
          edge('app-f', 'app', 'friends', { label: 'who are my friends?', active: true, bidirectional: true }),
          edge('app-p', 'app', 'postdb', { label: 'posts by each friend', active: true, bidirectional: true }),
        ],
        [packet('b-app'), packet('app-f', { delayMs: 900 }), packet('app-p', { delayMs: 1800, count: 3 }), packet('b-app', { style: 'response', reverse: true, delayMs: 3200 })],
      ),
    }),
    step({
      id: 'slow-open',
      short: 'Every open is slow',
      kind: 'break',
      title: 'Opening the feed waits on a big query every time',
      body: [
        'The feed is assembled on every open, so fetching it is slow. The scenario caps friends at 5,000, so one load can have up to 5,000 accounts whose posts might need to be gathered and ordered.',
        'The book treats a fast feed fetch as crucial, so a slow read path is exactly the wrong place to be slow.',
      ],
      metrics: [metric('fetch', 'Possible source accounts per load', 'up to 5,000', ['f2'], { illustrative: true, emphasis: true })],
      facts: ['f2', 'f3', 'f11', 'f12'],
      scene: scene(
        'Naive illustration: many users open their feeds at once, every request becomes a heavy query, and the post database slows down.',
        [
          node('bob', 'mobile', 'Bob', 0, 1, { state: 'slow' }),
          node('dan', 'client', 'Dan', 0, 4, { state: 'slow' }),
          node('eve', 'mobile', 'Eve', 0, 7, { state: 'slow' }),
          node('app', 'server', 'Feed app', 4, 4, { state: 'slow', badge: 'waiting on DB' }),
          node('postdb', 'database', 'Post DB', 9, 4, { state: 'failed', badge: 'query + sort per load' }),
        ],
        [
          edge('b-app', 'bob', 'app', { active: true }),
          edge('d-app', 'dan', 'app', { active: true }),
          edge('e-app', 'eve', 'app', { active: true }),
          edge('app-p', 'app', 'postdb', { style: 'error', label: 'thousands of friends’ posts', active: true }),
        ],
        [packet('b-app'), packet('d-app', { delayMs: 200 }), packet('e-app', { delayMs: 400 }), packet('app-p', { style: 'error', delayMs: 900, count: 3, durationMs: 1600 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'fanout-on-write',
      short: 'Fan out on write',
      kind: 'technique',
      title: 'Precompute each feed when a friend posts',
      body: [
        'Flip the work around. When Alice posts, the **post service** saves the post in the database and cache. The **fanout service** then arranges for the post’s ID to be added to each friend’s feed list in a cache. This is **fanout on write**, the push model.',
        'Fanout runs in steps. Fetch Alice’s friend IDs from a graph database. Drop friends who muted Alice or whom she left out when sharing the post. Put the friend list and post ID on a **message queue**. Fanout workers read the queue and append the post ID to each friend’s list in the **news feed cache**.',
        'Now each friend’s list of candidate post IDs is precomputed at write time. The workers run in the background behind the queue, so a list can lag slightly behind the post. The IDs still need to be turned into full posts at read time (see Hydrate on read).',
      ],
      callouts: [
        callout('good-to-know', 'The front door', 'Web servers also check the auth token and rate-limit posts, which helps stop spam and abuse.', ['f7']),
      ],
      whatChanged: ['+ Post service', '+ Fanout service + graph DB', '+ Message queue + fanout workers', '+ News feed cache'],
      facts: ['f4', 'f5', 'f9', 'f14', 'f15'],
      scene: scene(
        'Alice’s post is saved first; then the fanout service takes the saved post ID, looks up friends, queues the work, and workers append the ID to each friend’s cached list.',
        [alice({ state: 'active' }), web(), postSvc({ state: 'active' }), postDb(), postCache(), fanout({ state: 'active' }), graph(), userCache(), mq({ state: 'active' }), workers({ state: 'active' }), feedCache({ state: 'new' })],
        [
          edge('a-w', 'alice', 'web', { label: 'POST /v1/me/feed', active: true }),
          edge('w-p', 'web', 'post', { active: true }),
          edge('p-db', 'post', 'postdb', { active: true }),
          edge('p-pc', 'post', 'postcache', { style: 'async' }),
          edge('w-f', 'web', 'fanout', { active: true, label: 'saved post ID' }),
          edge('f-g', 'fanout', 'graph', { bidirectional: true, active: true, label: 'friend IDs' }),
          edge('f-u', 'fanout', 'ucache', { bidirectional: true, label: 'filter muted' }),
          edge('f-mq', 'fanout', 'mq', { style: 'async', active: true, label: 'friends + post ID' }),
          edge('mq-w', 'mq', 'workers', { style: 'async', active: true }),
          edge('w-feed', 'workers', 'feed', { style: 'async', active: true, label: 'append post ID' }),
        ],
        [
          packet('a-w'), packet('w-p', { delayMs: 900 }), packet('p-db', { delayMs: 1800 }),
          packet('w-f', { delayMs: 2700 }), packet('f-g', { delayMs: 3600 }),
          packet('f-mq', { style: 'async', delayMs: 4500 }), packet('mq-w', { style: 'async', delayMs: 5400 }), packet('w-feed', { style: 'async', delayMs: 6300, count: 3 }),
        ],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'ids-only',
      short: 'Cache only the IDs',
      kind: 'technique',
      title: 'Keep the feed cache small: IDs and a length limit',
      body: [
        'If the cache held whole user and post objects for every feed, its memory use could become very large. So each feed entry holds only IDs, and a configurable limit caps how many entries each user keeps.',
        'The limit rarely hurts. Few users scroll through thousands of posts; most only want the latest, so the book expects a low cache miss rate.',
      ],
      whatChanged: ['Feed cache stores post IDs only', '+ Per-user length limit'],
      metrics: [metric('limit', 'Feed entries kept', '500 per user')],
      facts: ['f15', 'f16'],
      scene: scene(
        'Bob’s cached feed is a short list of post IDs with a cap; older entries fall off the end. The cap of 500 is illustrative.',
        [
          workers({ x: 2, y: 4, state: 'active' }),
          node('feed', 'cache', 'News feed cache', 6, 4, { state: 'active', badge: 'Bob: [p91, p88, p72, …]', sub: 'post IDs only' }),
          node('old', 'note', 'oldest IDs dropped past the limit', 10, 7),
          node('objects', 'note', 'full posts live elsewhere', 10, 1),
        ],
        [
          edge('w-feed', 'workers', 'feed', { style: 'async', active: true, label: 'p91' }),
          edge('feed-old', 'feed', 'old', { style: 'error', label: 'trim' }),
        ],
        [packet('w-feed', { style: 'async', count: 2 }), packet('feed-old', { style: 'error', delayMs: 1200, dropAt: 0.8 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'celebrity',
      short: 'The celebrity post',
      kind: 'break',
      title: 'Push breaks for people with huge followings',
      body: [
        'Push means one feed update for every eligible friend or follower. Workers may batch those updates, but the total work still grows with the list. For a user with very many friends or followers, fetching the whole list and updating every feed is slow and time consuming. The book calls this the **hotkey problem** (the hot-partitions lesson calls it the celebrity problem).',
        'Push also does work nobody uses. Feeds are built for inactive users who rarely log in, which wastes computing resources.',
      ],
      metrics: [metric('writes', 'Feed updates for one post', '2,000,000', [], { emphasis: true })],
      facts: ['f10'],
      scene: scene(
        'One celebrity post means millions of recipient updates; the backlog grows while idle users’ feeds are filled for no one. The follower count is illustrative.',
        [
          node('celeb', 'user', 'Celebrity', 0, 4, { state: 'active', tag: '2M followers' }),
          fanout({ x: 3, state: 'slow' }),
          mq({ x: 6, state: 'failed', badge: 'millions of recipient updates' }),
          workers({ x: 9, state: 'slow' }),
          feedCache({ x: 12, y: 4, state: 'slow' }),
          node('idle', 'user', 'Idle users', 12, 7, { state: 'dimmed', tag: 'never log in' }),
        ],
        [
          edge('c-f', 'celeb', 'fanout', { active: true, label: 'one post' }),
          edge('f-mq', 'fanout', 'mq', { style: 'error', active: true }),
          edge('mq-w', 'mq', 'workers', { style: 'error', active: true }),
          edge('w-feed', 'workers', 'feed', { style: 'error', active: true, label: 'one update per follower' }),
          edge('w-idle', 'workers', 'idle', { style: 'error', label: 'wasted' }),
        ],
        [packet('c-f'), packet('f-mq', { style: 'error', delayMs: 900, count: 3 }), packet('mq-w', { style: 'error', delayMs: 1500, count: 3 }), packet('w-feed', { style: 'error', delayMs: 2200, count: 3 }), packet('w-idle', { style: 'error', delayMs: 2400 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'hybrid',
      short: 'Push most, pull celebs',
      kind: 'technique',
      title: 'Hybrid: push for most users, pull for celebrities',
      body: [
        'The book mixes the two models. Fast feed loads matter most, so posts from most users are still **pushed**.',
        'Posts from celebrities, or anyone with a huge number of friends or followers, are not fanned out. Their followers **pull** that content on demand when they load the feed. That removes the write-time fanout burst for big accounts and lowers the risk of overloading the system.',
        'When Bob opens his feed, the service combines his pushed IDs with the pulled celebrity posts into one newest-first list. The book does not spell out this merge step; it is our inference from the hybrid.',
        'The book also suggests consistent hashing to spread requests and data more evenly across servers, which softens hotkeys. Spreading helps with many keys; it does not split the traffic for one single hot key, which is why the hybrid still matters.',
      ],
      whatChanged: ['Celebrity posts skip fanout', '+ Pull and merge at read time'],
      facts: ['f3', 'f12', 'f13'],
      scene: scene(
        'Bob is one reader: Alice’s post was pushed into his cached list, and the celebrity’s post is pulled when he opens his feed; the two are combined newest first (merge is our inference).',
        [
          alice({ y: 1, state: 'active', tag: 'normal user' }),
          node('celeb', 'user', 'Celebrity', 0, 7, { tag: 'many followers' }),
          fanout({ x: 4, y: 1, state: 'active' }),
          node('postcache', 'cache', 'Post cache', 4, 7, { sub: 'celebrity posts' }),
          feedCache({ x: 8, y: 1, state: 'active' }),
          node('nfs', 'service', 'Newsfeed service', 8, 4, { state: 'active', sub: 'combine push + pull' }),
          node('bob', 'mobile', 'Bob', 12, 4, { state: 'active', tag: 'opens feed' }),
        ],
        [
          edge('a-f', 'alice', 'fanout', { active: true, label: 'push' }),
          edge('f-feed', 'fanout', 'feed', { style: 'async', active: true }),
          edge('c-pc', 'celeb', 'postcache', { label: 'post saved' }),
          edge('nfs-feed', 'nfs', 'feed', { bidirectional: true, active: true }),
          edge('nfs-pc', 'nfs', 'postcache', { bidirectional: true, active: true, label: 'pull on read' }),
          edge('b-nfs', 'bob', 'nfs', { active: true }),
        ],
        [
          packet('a-f'), packet('f-feed', { style: 'async', delayMs: 900 }), packet('c-pc', { delayMs: 300 }),
          packet('b-nfs', { delayMs: 1800 }), packet('nfs-feed', { delayMs: 2700 }), packet('nfs-pc', { delayMs: 2700 }),
          packet('b-nfs', { style: 'response', reverse: true, delayMs: 3800 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'hydrate',
      short: 'Hydrate on read',
      kind: 'technique',
      title: 'Reading the feed: turn IDs into full posts',
      body: [
        'Bob’s request goes through the load balancer to the web servers, which call the **newsfeed service**. It reads his list of post IDs from the news feed cache.',
        'A list of IDs is not a feed. The service fetches the full user and post objects (names, profile pictures, text, images) from the **user cache** and **post cache**, and returns the assembled feed as JSON.',
        'Images and videos are served from a **CDN** for fast retrieval.',
      ],
      whatChanged: ['+ Newsfeed service', '+ User and post caches', '+ CDN for media'],
      facts: ['f4', 'f6', 'f17', 'f18'],
      scene: scene(
        'Bob’s request reads post IDs from the feed cache, fills them in from the user and post caches, and media loads from the CDN.',
        [
          node('bob', 'mobile', 'Bob', 0, 4, { state: 'active' }),
          node('lb', 'loadbalancer', 'Load balancer', 3, 4),
          node('web', 'server', 'Web servers', 6, 4),
          node('nfs', 'service', 'Newsfeed service', 9, 4, { state: 'active' }),
          feedCache({ x: 12, y: 1, state: 'active' }),
          node('ucache', 'cache', 'User cache', 12, 4),
          node('postcache', 'cache', 'Post cache', 12, 7),
          node('cdn', 'cdn', 'CDN', 3, 8, { sub: 'images, video' }),
        ],
        [
          edge('b-lb', 'bob', 'lb', { label: 'GET /v1/me/feed', active: true }),
          edge('lb-w', 'lb', 'web', { active: true }),
          edge('w-n', 'web', 'nfs', { active: true }),
          edge('n-feed', 'nfs', 'feed', { bidirectional: true, active: true, label: '1. post IDs' }),
          edge('n-u', 'nfs', 'ucache', { bidirectional: true, active: true, label: '2. users' }),
          edge('n-p', 'nfs', 'postcache', { bidirectional: true, active: true, label: '2. posts' }),
          edge('b-cdn', 'bob', 'cdn', { style: 'response', label: 'media', bidirectional: true }),
        ],
        [
          packet('b-lb'), packet('lb-w', { delayMs: 700 }), packet('w-n', { delayMs: 1400 }),
          packet('n-feed', { delayMs: 2100 }), packet('n-u', { delayMs: 2900 }), packet('n-p', { delayMs: 2900 }),
          packet('b-lb', { style: 'response', reverse: true, delayMs: 4000 }), packet('b-cdn', { style: 'response', delayMs: 4600 }),
        ],
      ),
    }),
    step({
      id: 'cache-layers',
      short: 'Five cache layers',
      kind: 'case',
      title: 'The cache tier, layer by layer',
      body: [
        'The book calls the cache extremely important for a news feed and splits it into five layers, each holding one kind of data:',
        '**News feed** (post IDs per user) · **Content** (post data, with popular posts in a hot cache) · **Social graph** (who follows whom) · **Action** (did this user like or reply to a post) · **Counters** (likes, replies, followers, following).',
      ],
      facts: ['f19'],
      scene: scene(
        'The five cache layers from the book, stacked under the newsfeed service.',
        [
          node('nfs', 'service', 'Newsfeed service', 1, 4, { state: 'active' }),
          node('c1', 'cache', 'News feed', 6, 0, { sub: 'post IDs' }),
          node('c2', 'cache', 'Content', 10, 2, { sub: 'hot + normal' }),
          node('c3', 'cache', 'Social graph', 6, 4, { sub: 'followers' }),
          node('c4', 'cache', 'Action', 10, 6, { sub: 'liked? replied?' }),
          node('c5', 'cache', 'Counters', 6, 8, { sub: 'like, reply, follower' }),
        ],
        [
          edge('n-c1', 'nfs', 'c1', { active: true }), edge('n-c2', 'nfs', 'c2', { active: true }), edge('n-c3', 'nfs', 'c3'),
          edge('n-c4', 'nfs', 'c4'), edge('n-c5', 'nfs', 'c5'),
        ],
        [packet('n-c1'), packet('n-c2', { delayMs: 300 }), packet('n-c3', { delayMs: 600 }), packet('n-c4', { delayMs: 900 }), packet('n-c5', { delayMs: 1200 })],
        ['request'],
      ),
    }),
    step({
      id: 'push-vs-pull',
      short: 'Push vs pull',
      kind: 'tradeoff',
      title: 'Where to pay: at write time or at read time',
      body: [
        '**Fanout on write (push):** each friend’s list of post IDs is precomputed, so fetching the feed is fast (the IDs are still hydrated at read time, and background workers can lag a little). But fanning out a post to a huge friend list is slow, and lists are built for people who rarely log in.',
        '**Fanout on read (pull):** no wasted work on idle users and no write-time fanout burst (the book’s hotkey problem). But every feed load does the work, so loading is slow, and very popular posts can still attract heavy reads.',
        '**Hybrid:** push keeps loads fast for most users, while followers of big accounts pull those posts on demand, so neither pure model’s worst case dominates.',
      ],
      callouts: [
        callout('anti-pattern', 'One model for everyone', 'Pure push collapses on a celebrity post; pure pull makes every feed open slow. The book picks a hybrid because both pure models have real costs.', ['f10', 'f11', 'f12']),
      ],
      facts: ['f9', 'f10', 'f11', 'f12'],
      scene: scene(
        'Push does the work when Alice posts; pull does it when Bob reads; the hybrid splits users between the two.',
        [
          alice({ x: 0, y: 1, state: 'active', tag: 'writes' }),
          node('push', 'worker', 'Push', 4, 1, { state: 'active', sub: 'work at write' }),
          node('feed', 'cache', 'Precomputed IDs', 8, 1, { state: 'active', sub: 'hydrated on read' }),
          node('bob', 'mobile', 'Bob', 12, 4, { state: 'active', tag: 'reads' }),
          node('pull', 'service', 'Pull', 8, 7, { state: 'slow', sub: 'work at read' }),
          node('posts', 'database', 'Posts', 4, 7),
        ],
        [
          edge('a-push', 'alice', 'push', { active: true }),
          edge('push-feed', 'push', 'feed', { style: 'async', active: true }),
          edge('feed-b', 'feed', 'bob', { style: 'response', active: true, label: 'fast' }),
          edge('pull-posts', 'pull', 'posts', { bidirectional: true, active: true }),
          edge('pull-b', 'pull', 'bob', { style: 'response', label: 'slower' }),
        ],
        [packet('a-push'), packet('push-feed', { style: 'async', delayMs: 900 }), packet('feed-b', { style: 'response', delayMs: 1800 }), packet('pull-posts', { delayMs: 600, durationMs: 1400 }), packet('pull-b', { style: 'response', delayMs: 2200, durationMs: 1400 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Precompute for most, pull for the few',
      body: [
        'Publishing saves the post, then fans its ID out through a queue to workers that append it to friends’ cached ID lists. Reading takes the cached IDs and fills in users and posts from caches, with media from a CDN.',
        'Celebrity posts are pulled at read time instead of pushed. The feed cache keeps only IDs, with a limit per user.',
      ],
      callouts: [
        callout('good-to-know', 'If time is left', 'The book’s scaling talking points: shard the database and add read replicas, keep the web tier stateless, cache as much as you can, decouple with message queues, and monitor peak QPS and feed refresh latency.', ['f20']),
      ],
      facts: ['f3', 'f12', 'f15', 'f16', 'f17', 'f18', 'f20'],
      scene: scene(
        'The full design: the publishing path on top saves the post and fans its ID through the queue and workers into the feed cache; the reading path on the bottom hydrates IDs and pulls celebrity posts from the post cache.',
        [
          alice({ y: 1, state: 'active' }),
          node('post', 'service', 'Post service', 3, 1),
          fanout({ x: 6, y: 1, state: 'active' }),
          mq({ x: 9, y: 1 }),
          workers({ x: 12, y: 1 }),
          node('feed', 'cache', 'News feed cache', 12, 4, { state: 'active', sub: 'IDs only' }),
          node('bob', 'mobile', 'Bob', 0, 7, { state: 'active', tag: 'reads' }),
          node('nfs', 'service', 'Newsfeed service', 4, 7, { state: 'active' }),
          node('caches', 'cache', 'User + post caches', 8, 7),
          node('cdn', 'cdn', 'CDN', 0, 4, { sub: 'media' }),
        ],
        [
          edge('a-p', 'alice', 'post', { active: true }),
          edge('p-f', 'post', 'fanout', { active: true }),
          edge('f-mq', 'fanout', 'mq', { style: 'async', active: true }),
          edge('mq-w', 'mq', 'workers', { style: 'async', active: true }),
          edge('w-feed', 'workers', 'feed', { style: 'async', active: true }),
          edge('b-n', 'bob', 'nfs', { active: true }),
          edge('n-feed', 'nfs', 'feed', { bidirectional: true, active: true }),
          edge('n-c', 'nfs', 'caches', { bidirectional: true, active: true, label: 'hydrate + pull celebrity posts' }),
          edge('b-cdn', 'bob', 'cdn', { style: 'response' }),
        ],
        [packet('a-p'), packet('p-f', { delayMs: 800 }), packet('f-mq', { style: 'async', delayMs: 1600 }), packet('mq-w', { style: 'async', delayMs: 2400 }), packet('w-feed', { style: 'async', delayMs: 3200 }), packet('b-n', { delayMs: 4000 }), packet('n-feed', { delayMs: 4800 }), packet('n-c', { delayMs: 4800 })],
        ['request', 'response', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'The book treats a fast feed fetch as crucial, and building the feed on every load is slow.',
      'Precomputing feeds moves the work to write time, but pure push breaks for users with huge followings and wastes work on inactive users.',
    ],
    when: [
      'Use fanout on write when fast feed loads matter and most users have modest friend lists.',
      'Use fanout on read for celebrities or users with very many followers, and for inactive users.',
    ],
    whenNot: [
      'Pure push is a poor fit when some users have huge followings, because one post becomes a very large number of feed writes.',
      'Pure pull is a poor fit when the feed must load fast, because nothing is precomputed.',
    ],
    how: [
      'Publishing: authenticate and rate-limit, save the post to DB and cache, get friend IDs from the graph DB, filter by settings, and queue the fanout.',
      'Fanout workers append post IDs to each friend’s list in a news feed cache with a size limit.',
      'Reading: fetch post IDs from the feed cache, hydrate them from user and post caches, pull celebrity content on demand, and serve media from a CDN.',
    ],
    tradeoffs: [
      'Push precomputes ID lists so fetches are fast, at the cost of heavy fanout work for big accounts; background workers can lag behind publication.',
      'Pull avoids wasted writes at the cost of slow reads.',
      'Only the news feed cache holds IDs; reads hydrate them from the user and post caches, which keeps memory small but adds a step to every read.',
    ],
    facts: ['f2', 'f5', 'f7', 'f9', 'f10', 'f11', 'f12', 'f14', 'f15', 'f16', 'f17', 'f18'],
  },
  quiz: [
    {
      q: 'Why does the book not fan out a celebrity’s posts on write?',
      options: [
        'Celebrity posts cannot be cached',
        'Fetching a huge follower list and updating every feed is slow and can overload the system',
        'Celebrities post too rarely to matter',
        'The graph database cannot store celebrities',
      ],
      answer: 1,
      explain: 'Push means one feed update per eligible follower (even if workers batch them). For very large followings that is the hotkey problem, so followers pull those posts on demand instead.',
      facts: ['f10', 'f12'],
    },
    {
      q: 'What does the news feed cache store for each user?',
      options: [
        'Full post and user objects, ready to render',
        'Only post IDs, with a configurable limit on how many',
        'The user’s friend list',
        'Images and videos',
      ],
      answer: 1,
      explain: 'Storing whole objects could make memory use very large, so only IDs are kept. The full objects come from the user and post caches at read time.',
      facts: ['f15', 'f16', 'f18'],
    },
    {
      q: 'Which is a downside of fanout on read (pull)?',
      options: [
        'It wastes work on inactive users',
        'It suffers from the hotkey problem',
        'Fetching the feed is slow because nothing is precomputed',
        'New posts can never be shown',
      ],
      answer: 2,
      explain: 'Pull spends nothing on idle users and has no write-time fanout burst (the hotkey problem), but every feed load must do the work, so loading is slow.',
      facts: ['f11'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A news feed is the constantly updating list of stories on a user's home page, including status updates, photos, videos, links, app activity and likes from people, pages and groups the user follows; similar interview questions include the Facebook news feed, Instagram feed and Twitter timeline.", cite: "SDI1 p.166" },
    { id: 'f2', claim: "In the book's interview scenario the system is both a mobile and a web app, a user can publish a post and see friends' posts, the feed is sorted in reverse chronological order to keep things simple, a user can have up to 5,000 friends, traffic is 10 million DAU, and posts can contain images and videos.", cite: "SDI1 p.167" },
    { id: 'f3', claim: "The book divides the design into two flows: feed publishing, where a new post is written to cache and database and populated to friends' feeds, and news feed building, where friends' posts are aggregated in reverse chronological order.", cite: "SDI1 p.168" },
    { id: 'f4', claim: "The feed APIs are HTTP based: publishing is a POST to /v1/me/feed with the post content and an auth_token, and retrieval is a GET to /v1/me/feed with an auth_token.", cite: "SDI1 p.168" },
    { id: 'f5', claim: "In the publishing flow, a load balancer distributes traffic to web servers; the post service persists the post in the database and cache; the fanout service pushes new content to friends' feeds, which are stored in cache for fast retrieval; and the notification service informs friends and sends push notifications.", cite: "SDI1 p.169" },
    { id: 'f6', claim: "In the high-level feed-building flow, web servers route the request to the newsfeed service, which fetches the feed from the newsfeed cache; that cache stores the news feed IDs needed to render the feed.", cite: "SDI1 p.170" },
    { id: 'f7', claim: "Besides talking to clients, web servers enforce authentication and rate limiting: only users signed in with a valid auth_token can post, and limiting the number of posts per period is vital to prevent spam and abusive content.", cite: "SDI1 pp.171–172" },
    { id: 'f8', claim: "Fanout is the process of delivering a post to all friends; the two models are fanout on write (push model) and fanout on read (pull model), and both have pros and cons.", cite: "SDI1 p.172" },
    { id: 'f9', claim: "With fanout on write the feed is pre-computed at write time and a new post is delivered to friends' caches immediately after it is published, so the feed is generated in real time and fetching it is fast.", cite: "SDI1 p.172" },
    { id: 'f10', claim: "Fanout on write has two cons: if a user has many friends, fetching the friend list and generating feeds for all of them is slow and time consuming (the book calls it the hotkey problem); and pre-computing feeds for inactive users who rarely log in wastes computing resources.", cite: "SDI1 p.172" },
    { id: 'f11', claim: "With fanout on read, the feed is generated on demand at read time by pulling recent posts when a user loads the home page; it wastes no resources on inactive users and, because data is not pushed to friends, has no hotkey problem, but fetching the feed is slow because it is not pre-computed.", cite: "SDI1 p.172" },
    { id: 'f12', claim: "The book adopts a hybrid: because fetching the feed fast is crucial, it uses push for most users, while followers of celebrities or users with many friends or followers pull their content on demand to avoid system overload.", cite: "SDI1 p.172" },
    { id: 'f13', claim: "The book says consistent hashing is a useful technique to mitigate the hotkey problem because it helps distribute requests and data more evenly.", cite: "SDI1 p.172" },
    { id: 'f14', claim: "The fanout service fetches friend IDs from a graph database, which suits friend relationships and recommendations, then gets friends' info from the user cache and filters out friends based on user settings: a friend who has muted the author does not see the author's posts in their feed, and an author can selectively share a post with specific friends or hide it from others.", cite: "SDI1 p.173" },
    { id: 'f15', claim: "The fanout service then sends the friends list and new post ID to a message queue, and fanout workers take data from the queue and store it in the news feed cache, which can be thought of as a <post_id, user_id> mapping table.", cite: "SDI1 p.173" },
    { id: 'f16', claim: "Storing whole user and post objects in the feed cache could make memory consumption very large, so only IDs are stored and a configurable limit keeps the cache small; few users scroll through thousands of posts and most want only the latest content, so the cache miss rate is low.", cite: "SDI1 p.173" },
    { id: 'f17', claim: "In the retrieval deep dive, media content such as images and videos is stored in a CDN for fast retrieval.", cite: "SDI1 p.174" },
    { id: 'f18', claim: "To retrieve a feed, the client sends a request to /v1/me/feed, the load balancer redistributes it to web servers, and the web servers call the news feed service, which gets a list of post IDs from the news feed cache, then fetches the complete user and post objects (username, profile picture, post content, images and so on) from the user cache and post cache to build a fully hydrated feed, which is returned to the client as JSON.", cite: "SDI1 p.175" },
    { id: 'f19', claim: "The book calls cache extremely important for a news feed system and divides the cache tier into five layers: news feed (IDs), content (post data, with popular content in a hot cache), social graph (relationships), action (whether a user liked or replied to a post) and counters (likes, replies, followers, following).", cite: "SDI1 p.175" },
    { id: 'f20', claim: "The book's wrap-up says there is no perfect design and every company must fit its own constraints; scaling talking points include sharding, read replicas and consistency models, keeping the web tier stateless, caching as much as you can, loosely coupling components with message queues, and monitoring metrics such as peak QPS and feed refresh latency.", cite: "SDI1 p.176" },
  ],
}

export default lesson
