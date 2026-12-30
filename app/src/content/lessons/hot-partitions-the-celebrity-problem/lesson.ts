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
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// Part 1 scene: a social app's posts table, hash-sharded by post ID. "Star" is an illustrative celebrity account.
const fans = (extra: Partial<DNode> = {}) => node('fans', 'user', 'Fans', 1, 4, { state: 'active', sub: 'many comments', ...extra })
const router = (extra: Partial<DNode> = {}) => node('router', 'gateway', 'Router', 5, 4, { sub: 'hash(key)', ...extra })
const shard = (n: number, extra: Partial<DNode> = {}) => node(`s${n}`, 'shard', `Shard ${n}`, 10, 1 + n * 2, extra)
const shards = (extra: (n: number) => Partial<DNode> = () => ({})) => [0, 1, 2, 3].map((n) => shard(n, extra(n)))
const toShard = (n: number, extra: Partial<DEdge> = {}) => edge(`r-s${n}`, 'router', `s${n}`, extra)
const toShards = (extra: (n: number) => Partial<DEdge> = () => ({})) => [0, 1, 2, 3].map((n) => toShard(n, extra(n)))
const fansToRouter = (label: string, extra: Partial<DEdge> = {}) => edge('f-r', 'fans', 'router', { label, active: true, ...extra })

// Part 2 scene: a news feed. Node names follow SDI1's feed design (f8, f9); follower counts are labelled.
const poster = (label: string, extra: Partial<DNode> = {}) => node('poster', 'user', label, 1, 2, { state: 'active', ...extra })
const fanout = (extra: Partial<DNode> = {}) => node('fanout', 'worker', 'Fan-out service', 5, 2, extra)
const feedCache = (extra: Partial<DNode> = {}) => node('feeds', 'cache', 'Feed caches', 10, 2, { sub: 'one per follower', ...extra })
const posts = (extra: Partial<DNode> = {}) => node('posts', 'database', 'Posts', 5, 6, extra)
const reader = (extra: Partial<DNode> = {}) => node('reader', 'client', 'Follower', 10, 6, { sub: 'opens feed', ...extra })

const lesson: Lesson = {
  num: 43,
  slug: 'hot-partitions-the-celebrity-problem',
  title: 'Hot partitions & the celebrity problem (fan-out on write vs read)',
  summary: 'Why one famous key can melt one shard even with hashing, how to split a hot key, and how feeds mix fan-out on write and on read.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['sharding'],
  learn: [
    'Why hashing cannot fix a single hot key',
    'Split a hot key with a random suffix',
    'Fan-out on write vs fan-out on read',
    'The hybrid feed used for celebrities',
    'Handle a skewed key in batch jobs',
  ],
  steps: [
    step({
      id: 'storm',
      short: 'A storm of comments',
      kind: 'problem',
      title: 'A celebrity posts, and one key gets slammed',
      body: [
        'A celebrity, call them Star, has millions of followers. Star posts once, and fans pile on with comments, all aimed at the same post.',
        'All of that activity is keyed by one ID, the ID of Star’s post. What happens to the shard that owns it?',
      ],
      facts: ['f2'],
      scene: scene(
        'Many fans send comments on the same post. The account name and shard count are illustrative.',
        [fans(), router(), ...shards()],
        [fansToRouter('comment on post:star-1')],
        [packet('f-r', { count: 4 })],
        ['request'],
      ),
    }),
    step({
      id: 'trust-the-hash',
      short: 'Trust the hash',
      kind: 'naive',
      title: 'First thought: the hash already spreads load',
      body: [
        'The posts table is sharded by a hash of the post ID. Across many different post IDs, hashing can spread writes over several shards.',
        'So the natural first thought is that hashing has already taken care of hot spots.',
      ],
      facts: ['f1'],
      scene: scene(
        'Writes for many ordinary posts hash to different shards and spread evenly.',
        [fans({ sub: 'ordinary posts', label: 'Users' }), router({ state: 'active' }), ...shards(() => ({ state: 'active' }))],
        [fansToRouter('many post IDs'), ...toShards(() => ({ active: true }))],
        [packet('f-r'), ...[0, 1, 2, 3].map((n) => packet(`r-s${n}`, { delayMs: 900 + n * 250 }))],
        ['request'],
      ),
    }),
    step({
      id: 'same-hash',
      short: 'Same key, same shard',
      kind: 'break',
      title: 'Identical keys hash to the identical shard',
      body: [
        'Hashing spreads *different* keys. Every comment on Star’s post carries the *same* ID, and the same ID always gives the same hash. All of it lands on one shard.',
        'That shard is overloaded while the others idle. This is the **celebrity problem**, also called the hotspot key problem. It gets worse if several celebrities happen to share a shard.',
      ],
      callouts: [
        callout('warning', 'Not automatic', 'Most data systems cannot detect and correct this kind of skew by themselves. Reducing it is the application’s job.', ['f5']),
      ],
      metrics: [metric('busy', 'Shards doing the work', '1 of 4', [], true)],
      facts: ['f1', 'f2', 'f3', 'f5'],
      scene: scene(
        'Every request for the same post ID goes to Shard 2, which turns red; the others are idle.',
        [fans(), router(), ...shards((n) => (n === 2 ? { state: 'failed', badge: 'hot spot', sub: 'post:star-1' } : { state: 'dimmed' }))],
        [fansToRouter('comment on post:star-1'), ...toShards((n) => ({ active: n === 2, style: n === 2 ? 'error' : 'request' }))],
        [packet('f-r', { count: 4 }), packet('r-s2', { style: 'error', delayMs: 900, count: 4 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'split-key',
      short: 'Split the hot key',
      kind: 'technique',
      title: 'Add a random suffix to the hot key',
      body: [
        'For a key you know is hot, append a random two-digit number: `post:star-1#00` up to `post:star-1#99`. That is 100 different keys, which can be distributed across multiple shards to spread out the writes.',
        'SDI1 offers a blunter option too: give each celebrity a shard of their own, and partition it further if needed.',
      ],
      whatChanged: ['Hot key → 100 sub-keys'],
      metrics: [metric('subkeys', 'Sub-keys per hot key', '100', ['f6'])],
      facts: ['f4', 'f6'],
      scene: scene(
        'In this illustration, random suffixes distribute writes to the hot post across all four shards.',
        [fans(), router({ state: 'active', sub: 'hash(key + #nn)' }), ...shards(() => ({ state: 'active', sub: 'some #nn' }))],
        [fansToRouter('post:star-1#37, #04, …'), ...toShards(() => ({ active: true }))],
        [packet('f-r', { count: 4 }), ...[0, 1, 2, 3].map((n) => packet(`r-s${n}`, { delayMs: 900 + n * 250 }))],
        ['request'],
      ),
    }),
    step({
      id: 'read-all-parts',
      short: 'Reads pay the bill',
      kind: 'tradeoff',
      title: 'Now every read has to gather 100 keys',
      body: [
        'Showing the comment count now means reading all 100 sub-keys and combining them. The write problem became read work.',
        'You also need bookkeeping: a list of which keys are split. Splitting only pays off for the few hot keys. For the vast majority of keys it would be pure overhead.',
      ],
      callouts: [
        callout('key-idea', 'Skew moves, it does not vanish', 'Splitting a hot key trades one overloaded shard for extra reads and a record of which keys are split.', ['f7']),
      ],
      metrics: [metric('reads', 'Keys read per count', '100', ['f6', 'f7'])],
      facts: ['f7'],
      scene: scene(
        'A read for the hot post fetches parts from every shard and combines them.',
        [fans({ label: 'Viewer', sub: 'how many comments?' }), router({ state: 'active', sub: 'split-key list' }), ...shards(() => ({ state: 'active' }))],
        [fansToRouter('count post:star-1'), ...toShards(() => ({ active: true, bidirectional: true }))],
        [packet('f-r'), ...[0, 1, 2, 3].map((n) => packet(`r-s${n}`, { style: 'response', reverse: true, delayMs: 900 }))],
      ),
    }),
    step({
      id: 'push-feeds',
      short: 'Fan-out on write',
      kind: 'technique',
      title: 'Feeds: deliver each post when it is written',
      body: [
        'The same skew shows up in news feeds. Delivering a post to every follower is called **fan-out**. With **fan-out on write** (push), the post is copied into each follower’s feed cache right after it is published.',
        'Reading a feed is then fast, because it was built ahead of time. Twitter switched to this because timeline reads ran almost two orders of magnitude more often than posts.',
      ],
      metrics: [
        metric('posts', 'Tweets posted (avg)', '4.6k/s', ['f13']),
        metric('reads', 'Timeline reads', '300k/s', ['f13']),
        metric('writes', 'Timeline cache writes', '345k/s', ['f14'], true),
      ],
      whatChanged: ['+ Fan-out service', '+ A feed cache per follower'],
      facts: ['f8', 'f9', 'f13', 'f14', 'f16'],
      scene: scene(
        'An ordinary user posts; the fan-out service copies the post into each follower’s feed cache; a follower reads a ready-made feed.',
        [poster('Ordinary user', { sub: 'Twitter example: ~75 recipients per tweet' }), fanout({ state: 'active' }), feedCache({ state: 'active' }), posts(), reader({ state: 'active' })],
        [
          edge('p-f', 'poster', 'fanout', { label: 'new post', active: true }),
          edge('f-c', 'fanout', 'feeds', { label: 'copy to each follower', active: true }),
          edge('rd-c', 'reader', 'feeds', { label: 'read feed', active: true, bidirectional: true }),
        ],
        [packet('p-f'), packet('f-c', { delayMs: 900, count: 3 }), packet('rd-c', { delayMs: 2000 }), packet('rd-c', { style: 'response', reverse: true, delayMs: 2900 })],
      ),
    }),
    step({
      id: 'celebrity-push',
      short: '30 million writes',
      kind: 'break',
      title: 'One celebrity post becomes millions of writes',
      body: [
        'Some users have over 30 million followers. Under fan-out on write, one post from them means over 30 million feed-cache writes. Fetching the follower list and building all those feeds is slow: the hotkey problem again.',
        'Many of those followers may rarely log in, so a lot of that pre-computed work is wasted.',
      ],
      metrics: [metric('copies', 'Feed writes for one post', '30M+', ['f14'], true)],
      facts: ['f10', 'f14'],
      scene: scene(
        'A celebrity posts and the fan-out service is overwhelmed trying to copy the post into tens of millions of feed caches.',
        [poster('Celebrity', { sub: '30M+ followers' }), fanout({ state: 'failed', badge: 'overloaded' }), feedCache({ state: 'slow' }), posts(), reader({ state: 'dimmed' })],
        [
          edge('p-f', 'poster', 'fanout', { label: 'new post', active: true }),
          edge('f-c', 'fanout', 'feeds', { label: '30M+ copies', active: true, style: 'error' }),
        ],
        [packet('p-f'), packet('f-c', { style: 'error', delayMs: 900, count: 6, durationMs: 1400 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'pull-feeds',
      short: 'Fan-out on read',
      kind: 'technique',
      title: 'The opposite: build the feed when it is read',
      body: [
        'With **fan-out on read** (pull), nothing is copied at post time. When a follower opens the app, the feed is assembled from the recent posts of everyone they follow.',
        'This avoids the burst of feed-cache writes and precomputation for inactive users. Feed reads do more work because the feed is assembled on demand. Twitter’s first version worked this way and struggled to keep up with timeline reads.',
      ],
      facts: ['f11', 'f16'],
      scene: scene(
        'The celebrity post stays in the posts store; each follower’s feed request pulls and merges recent posts at read time.',
        [poster('Celebrity', { sub: 'no feed-cache copies' }), fanout({ state: 'dimmed', sub: 'not used' }), feedCache({ state: 'dimmed' }), posts({ state: 'active' }), reader({ state: 'slow', badge: 'built on demand' })],
        [
          edge('p-db', 'poster', 'posts', { label: 'save post', active: true }),
          edge('rd-db', 'reader', 'posts', { label: 'merge followees’ posts', active: true, bidirectional: true }),
        ],
        [packet('p-db'), packet('rd-db', { delayMs: 900 }), packet('rd-db', { style: 'response', reverse: true, delayMs: 1800, durationMs: 1400 })],
      ),
    }),
    step({
      id: 'hybrid',
      short: 'Push most, pull stars',
      kind: 'technique',
      title: 'Hybrid: push for most users, pull for celebrities',
      body: [
        'Use fan-out on write for most users, so feeds stay fast. Make an exception for the few accounts with huge follower counts: their posts are not fanned out.',
        'When a follower reads their feed, the posts from celebrities they follow are fetched at that moment and merged with the pre-built feed. DDIA notes that this mix gives consistently good performance.',
      ],
      callouts: [
        callout('key-idea', 'Decide per account', 'Pulling posts from accounts with many followers avoids a burst of feed-cache writes when those accounts post.', ['f12', 'f15']),
      ],
      whatChanged: ['Celebrities skip fan-out', 'Feed read = cache + celebrity posts'],
      facts: ['f12', 'f15'],
      scene: scene(
        'Ordinary posts are pushed into feed caches; celebrity posts stay in the posts store and are merged in when a follower reads the feed.',
        [poster('Ordinary user', { sub: 'pushed' }), fanout({ state: 'active' }), feedCache({ state: 'active' }), node('star', 'user', 'Celebrity', 1, 6, { sub: 'not fanned out' }), posts({ state: 'active' }), reader({ state: 'active', badge: 'cache + merge' })],
        [
          edge('p-f', 'poster', 'fanout', { active: true }),
          edge('f-c', 'fanout', 'feeds', { active: true }),
          edge('s-db', 'star', 'posts', { label: 'save post', active: true }),
          edge('rd-c', 'reader', 'feeds', { label: 'pre-built feed', active: true, bidirectional: true }),
          edge('rd-db', 'reader', 'posts', { label: 'celebrity posts', active: true, bidirectional: true }),
        ],
        [
          packet('p-f'), packet('f-c', { delayMs: 900 }), packet('s-db', { delayMs: 300 }),
          packet('rd-c', { style: 'response', reverse: true, delayMs: 1900 }), packet('rd-db', { style: 'response', reverse: true, delayMs: 1900 }),
        ],
      ),
    }),
    step({
      id: 'batch-skew',
      short: 'Skew in batch jobs',
      kind: 'case',
      title: 'The same problem in batch jobs: linchpin objects',
      body: [
        'A batch job that groups all records by user ID sends each user’s records to one reducer. A celebrity’s disproportionately active record is a **linchpin object**. Grouping all activity for that key can give one reducer far more records than the rest, and the next job has to wait for the slowest reducer.',
        'Fix it in two stages: first send the celebrity’s records to random reducers that each produce a small partial result, then combine those partials into one value per key.',
      ],
      facts: ['f17', 'f18'],
      scene: scene(
        'Records for a skewed key go to several reducers at random in stage one, and a stage-two reducer combines their partial results. The reducer count is illustrative.',
        [
          node('input', 'storage', 'Activity log', 1, 4, { state: 'active', sub: 'celebrity-heavy' }),
          node('r1', 'worker', 'Reducer A', 6, 1, { state: 'active', sub: 'partial' }),
          node('r2', 'worker', 'Reducer B', 6, 4, { state: 'active', sub: 'partial' }),
          node('r3', 'worker', 'Reducer C', 6, 7, { state: 'active', sub: 'partial' }),
          node('combine', 'worker', 'Stage 2', 10, 4, { state: 'new', sub: 'one value per key' }),
        ],
        [
          edge('i-1', 'input', 'r1', { active: true, label: 'random' }), edge('i-2', 'input', 'r2', { active: true }), edge('i-3', 'input', 'r3', { active: true }),
          edge('1-c', 'r1', 'combine', { active: true }), edge('2-c', 'r2', 'combine', { active: true }), edge('3-c', 'r3', 'combine', { active: true }),
        ],
        [packet('i-1'), packet('i-2'), packet('i-3'), packet('1-c', { delayMs: 900 }), packet('2-c', { delayMs: 900 }), packet('3-c', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Find the hot key and spread its work',
      body: [
        'Hashing spreads many keys, not one busy key. When a single key is hot, the application has to spread it. Splitting the key into sub-keys adds read work and bookkeeping. Giving the celebrity a dedicated shard is another option.',
        'For feeds, push for ordinary users so reads are fast, and pull for celebrities so one post does not turn into millions of writes.',
      ],
      facts: ['f1', 'f4', 'f5', 'f6', 'f7', 'f9', 'f12', 'f14', 'f15'],
      scene: scene(
        'In this illustration, sub-keys for the hot post are spread across four shards.',
        [fans(), router({ state: 'active', sub: 'split hot keys' }), ...shards(() => ({ state: 'active' }))],
        [fansToRouter('hot key → sub-keys'), ...toShards(() => ({ active: true }))],
        [packet('f-r', { count: 2 }), ...[0, 1, 2, 3].map((n) => packet(`r-s${n}`, { delayMs: 900 + n * 250 }))],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Hashing cannot help when every request is for the same key: identical IDs hash to the same shard.',
      'A celebrity post can send a storm of writes to one key, and most databases will not rebalance that for you.',
    ],
    when: [
      'Split a key when you know it is hot, such as a celebrity’s ID or a viral post.',
      'Use fan-out on write when fast feed reads matter most and follower counts are modest.',
      'Use fan-out on read for accounts with huge follower counts.',
    ],
    whenNot: [
      'Do not split ordinary, low-traffic keys: it only adds read work and bookkeeping.',
      'Do not push every post to every follower when some accounts have tens of millions of followers.',
    ],
    how: [
      'Append a random number to a hot key so its writes spread across many sub-keys and shards, and keep a list of which keys are split.',
      'Or give each celebrity a dedicated shard, partitioned further if needed.',
      'For feeds, push posts for most users and merge celebrity posts in at read time.',
    ],
    tradeoffs: [
      'Split keys: even writes, but reads must gather and combine every sub-key.',
      'Fan-out on write: fast reads, but slow, costly writes for users with many followers and wasted work for inactive ones.',
      'Fan-out on read: less work when a post is written, but more work when the feed is read.',
    ],
    facts: ['f1', 'f2', 'f4', 'f5', 'f6', 'f7', 'f9', 'f10', 'f11', 'f12', 'f14', 'f15'],
  },
  quiz: [
    {
      q: 'The posts table is sharded by hash of post ID. Why does a viral post still overload one shard?',
      options: [
        'The hash function is not random enough',
        'Every request uses the same ID, and the same ID always hashes to the same shard',
        'Hash sharding puts new keys on the newest shard',
        'Replication copies the post to every shard',
      ],
      answer: 1,
      explain: 'Hashing spreads different keys. Identical keys get identical hashes, so all of the post’s traffic goes to one shard.',
      facts: ['f1', 'f2'],
    },
    {
      q: 'You append a random two-digit number to a hot key. What new cost do you take on?',
      options: [
        'Writes for that key now go to one shard',
        'Reads must fetch all 100 sub-keys and combine them, and you must track which keys are split',
        'You can no longer hash the key',
        'Every key in the system now needs a suffix',
      ],
      answer: 1,
      explain: 'Splitting spreads writes but makes each read gather all 100 keys, and you need bookkeeping for the few keys you split.',
      facts: ['f6', 'f7'],
    },
    {
      q: 'How does the hybrid feed handle a celebrity with millions of followers?',
      options: [
        'It pushes their post to every follower’s cache',
        'It gives each follower their own shard',
        'It skips fan-out for them and merges their posts in when a follower reads the feed',
        'It drops their posts from feeds',
      ],
      answer: 2,
      explain: 'Most users are pushed. Celebrity posts are fetched at read time and merged, avoiding millions of writes per post.',
      facts: ['f12', 'f14', 'f15'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Hashing the key reduces hot spots but cannot remove them: if all reads and writes are for the same key, every request still goes to the same partition.", cite: "DDIA pp.218–219" },
    { id: 'f2', claim: "A celebrity with millions of followers can cause a storm of activity, a large volume of writes to one key (such as the celebrity's user ID or the ID of the post being commented on), and hashing does not help because identical IDs hash the same.", cite: "DDIA p.219" },
    { id: 'f3', claim: "The celebrity problem, also called the hotspot key problem, is excessive access to one shard that can overload its server; if several celebrities' data end up on the same shard, that shard is overwhelmed with reads.", cite: "SDI1 p.30" },
    { id: 'f4', claim: "One fix SDI1 suggests is to give each celebrity their own shard, and a shard may even need to be partitioned further.", cite: "SDI1 p.30" },
    { id: 'f5', claim: "Most data systems cannot compensate automatically for such a highly skewed workload, so reducing the skew is the application's job.", cite: "DDIA p.219" },
    { id: 'f6', claim: "For a known hot key, a simple technique is to add a random number to the start or end of the key; a two-digit random number splits the writes evenly across 100 keys, which can live on different partitions.", cite: "DDIA p.219" },
    { id: 'f7', claim: "After splitting a key, every read must fetch all 100 keys and combine them, and you need bookkeeping to track which keys are split, since splitting is only worth it for the few hot keys.", cite: "DDIA p.219" },
    { id: 'f8', claim: "Fan-out is the process of delivering a post to all friends; the two models are fan-out on write (push) and fan-out on read (pull).", cite: "SDI1 p.172" },
    { id: 'f9', claim: "With fan-out on write, the feed is pre-computed at write time and the post is delivered to friends' caches right after publishing, so fetching the feed is fast.", cite: "SDI1 p.172" },
    { id: 'f10', claim: "With fan-out on write, a user with many friends makes fetching the friend list and generating all their feeds slow (the hotkey problem), and pre-computing feeds for inactive users wastes resources.", cite: "SDI1 p.172" },
    { id: 'f11', claim: "With fan-out on read, the feed is built on demand when a user loads the home page; this avoids the write-time fan-out hotkey problem and precomputation for inactive users, but building the feed on demand makes reads slower.", cite: "SDI1 p.172" },
    { id: 'f12', claim: "SDI1's hybrid uses push for most users and lets followers pull content on demand from celebrities or users with many followers, to avoid system overload.", cite: "SDI1 p.172" },
    { id: 'f13', claim: "In Twitter's November 2012 data, posting averaged 4.6k requests/sec (over 12k at peak) while home timeline reads were 300k requests/sec.", cite: "DDIA p.31" },
    { id: 'f14', claim: "Fanning each tweet out to followers' timeline caches turned 4.6k tweets/sec into 345k writes/sec, since a tweet reaches about 75 followers on average, but some users have over 30 million followers, so one tweet can mean over 30 million timeline writes.", cite: "DDIA pp.32–33" },
    { id: 'f15', claim: "DDIA describes Twitter moving to a hybrid: most tweets are still fanned out when posted, but tweets from a small number of users with very many followers are fetched when the timeline is read and merged in, which gives consistently good performance.", cite: "DDIA p.33" },
    { id: 'f16', claim: "Twitter's first version merged followees' tweets at read time but struggled with the load of home timeline queries, so it switched to fanning tweets out at write time, because tweets are posted at a rate almost two orders of magnitude lower than timelines are read.", cite: "DDIA p.32" },
    { id: 'f17', claim: "In batch jobs, a celebrity’s disproportionately active record is a \"linchpin object\"; collecting all activity related to it in one reducer can cause skew, and later jobs must wait for that slowest reducer.", cite: "DDIA p.417" },
    { id: 'f18', claim: "To handle a skewed key when grouping, a first stage can send its records to random reducers that each produce a compact partial result, and a second stage combines those into one value per key.", cite: "DDIA p.418" },
  ],
}

export default lesson
