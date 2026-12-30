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

// Layout follows SDI1 Figures 14-4, 14-5 and 14-7.
const creator = (extra: Partial<DNode> = {}) => node('creator', 'client', 'Creator', 0, 2, { state: 'active', ...extra })
const viewer = (extra: Partial<DNode> = {}) => node('viewer', 'mobile', 'Viewer', 0, 7, { ...extra })
const api = (extra: Partial<DNode> = {}) => node('api', 'server', 'API servers', 3, 4, { sub: 'everything but streaming', ...extra })
const meta = (extra: Partial<DNode> = {}) => node('meta', 'database', 'Metadata DB + cache', 3, 7, { sub: 'sharded, replicated', ...extra })
const original = (extra: Partial<DNode> = {}) => node('orig', 'storage', 'Original storage', 3, 0, { sub: 'blob', ...extra })
const transcode = (extra: Partial<DNode> = {}) => node('tx', 'worker', 'Transcoding', 6, 0, { sub: 'many formats', ...extra })
const encoded = (extra: Partial<DNode> = {}) => node('enc', 'storage', 'Transcoded storage', 9, 0, { sub: 'blob', ...extra })
const done = (extra: Partial<DNode> = {}) => node('q', 'queue', 'Completion queue', 6, 4, { ...extra })
const handler = (extra: Partial<DNode> = {}) => node('h', 'worker', 'Completion handler', 6, 7, { ...extra })
const cdn = (extra: Partial<DNode> = {}) => node('cdn', 'cdn', 'CDN', 11, 4, { sub: 'nearest edge', ...extra })

const lesson: Lesson = {
  num: 104,
  slug: 'youtube',
  title: 'Video sharing platform',
  summary: 'Design a video sharing platform: upload once to blob storage, transcode through a DAG pipeline into many formats, stream from the CDN, and keep the CDN bill under control.',
  level: 'Advanced',
  minutes: 15,
  prereqs: ['cdns', 'blob-object-storage'],
  learn: [
    'Size storage and CDN cost for a video platform',
    'Split upload, transcoding and streaming into separate paths',
    'Model transcoding as a DAG of parallel tasks',
    'Speed up and secure uploads: chunks, nearby upload centers, pre-signed URLs',
    'Cut CDN cost using the long tail of popularity',
  ],
  steps: [
    step({
      id: 'upload-and-watch',
      short: 'Upload and watch',
      kind: 'problem',
      title: 'Creators upload, viewers press play',
      body: [
        'In the book’s scope, people upload videos and watch them on phones, browsers and smart TVs. Many viewers are international. Most resolutions and formats are accepted, and videos are up to 1 GB.',
        'The goals are fast uploads, smooth playback, a choice of quality, low infrastructure cost, and high availability.',
        'The estimate assumes 5 million daily users, each watching 5 videos, with 10% uploading one 300 MB video a day. That adds about 150 TB of original uploads every day, before any transcoded versions or replicas.',
      ],
      metrics: [
        metric('dau', 'Daily active users (assumed)', '5 million', ['f3']),
        metric('store', 'New original uploads per day', '~150 TB', ['f3'], true),
      ],
      facts: ['f1', 'f2', 'f3'],
      scene: scene(
        'A creator uploads a video and a viewer wants to watch it. The figures are the book’s assumptions.',
        [creator(), viewer({ state: 'active' }), node('svc', 'server', 'Video service', 6, 4, { sub: '?' })],
        [edge('c-s', 'creator', 'svc', { label: 'upload ≤ 1 GB', active: true }), edge('v-s', 'viewer', 'svc', { label: 'play', active: true })],
        [packet('c-s'), packet('v-s', { delayMs: 500 }), packet('v-s', { style: 'response', reverse: true, delayMs: 1400 })],
      ),
    }),
    step({
      id: 'one-server',
      short: 'One server does it all',
      kind: 'naive',
      title: 'First try: store the file and send it back',
      body: [
        'An illustrative beginner’s version: the app server saves the original upload to its disk exactly as it arrived, and sends the whole file back when someone clicks play.',
        'It works for a demo. But the original comes in whatever format the phone or camera produced, at one bitrate, and every viewer pulls it from one place.',
      ],
      whatChanged: ['+ App server with local disk'],
      facts: ['f1', 'f13'],
      scene: scene(
        'Illustrative: one server stores the original upload and serves the same file to every viewer.',
        [creator(), viewer({ state: 'active' }), node('srv', 'server', 'App server', 6, 4, { state: 'active', sub: 'disk: originals' })],
        [edge('c-s', 'creator', 'srv', { label: 'original upload', active: true }), edge('s-v', 'srv', 'viewer', { label: 'whole original file', style: 'response', active: true })],
        [packet('c-s'), packet('s-v', { style: 'response', delayMs: 900 })],
      ),
    }),
    step({
      id: 'raw-breaks',
      short: 'Raw video breaks',
      kind: 'break',
      title: 'Original files are big and may play badly',
      body: [
        'Raw video takes a lot of storage. An hour of HD at 60 frames per second can take a few hundred GB. Many devices and browsers support only certain formats, so a phone’s file may not play on a TV.',
        'One bitrate for everyone means playback can stall when that bitrate exceeds a viewer’s available throughput, and nothing can adapt when the connection changes. Downloading the whole file means waiting before playback starts. And every viewer pulls bytes from this one server instead of a nearby CDN edge.',
      ],
      callouts: [
        callout('warning', 'Download is not streaming', 'Streaming sends a little data at a time, so the player can start once it has buffered enough. Downloading copies the whole file to the device first.', ['f11']),
      ],
      metrics: [metric('raw', 'Raw HD hour at 60 fps', 'few hundred GB', ['f13'])],
      facts: ['f11', 'f12', 'f13', 'f14'],
      scene: scene(
        'Illustrative: a TV can’t decode the original’s format and a slow phone stalls on its bitrate; the one server carries all the traffic.',
        [
          creator(),
          node('srv', 'server', 'App server', 6, 4, { state: 'failed', badge: 'disk + bandwidth' }),
          node('tv', 'client', 'Smart TV', 11, 1, { state: 'failed', badge: 'format?' }),
          node('ph', 'mobile', 'Phone, slow link', 11, 7, { state: 'slow', badge: 'buffering' }),
        ],
        [edge('c-s', 'creator', 'srv', { active: true }), edge('s-tv', 'srv', 'tv', { style: 'error', active: true }), edge('s-ph', 'srv', 'ph', { style: 'error', active: true })],
        [packet('c-s'), packet('s-tv', { style: 'error', delayMs: 900, dropAt: 0.7 }), packet('s-ph', { style: 'error', delayMs: 900, dropAt: 0.5 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'cloud-building-blocks',
      short: 'Use blob + CDN',
      kind: 'technique',
      title: 'Lean on blob storage and a CDN',
      body: [
        'Building scalable blob storage or a CDN is extremely complex and costly, so the design uses existing cloud services. Even large companies don’t build everything themselves (see the blob storage and CDN lessons).',
        'The high level has three parts. The **client** plays video. The **CDN** stores and streams video. The **API servers** handle everything else: recommendations, upload URLs, metadata and sign-up.',
      ],
      whatChanged: ['+ Blob storage', '+ CDN', '+ API servers'],
      facts: ['f5', 'f6', 'f7'],
      scene: scene(
        'Clients talk to API servers for everything except video bytes, which come from the CDN.',
        [creator(), viewer({ state: 'active' }), api({ state: 'active' }), meta(), cdn({ state: 'active' })],
        [
          edge('c-a', 'creator', 'api', { label: 'metadata, upload URL', active: true }),
          edge('a-m', 'api', 'meta', { active: true }),
          edge('cdn-v', 'cdn', 'viewer', { label: 'video stream', style: 'response', active: true }),
        ],
        [packet('c-a'), packet('a-m', { delayMs: 900 }), packet('cdn-v', { style: 'response', count: 3 })],
      ),
    }),
    step({
      id: 'upload-pipeline',
      short: 'The upload pipeline',
      kind: 'technique',
      title: 'Upload, transcode, publish',
      body: [
        'The video goes to **original storage**. Transcoding servers fetch it and convert it into the formats different devices and bandwidths need. Then two things happen in parallel. Encoded files go to **transcoded storage** and on to the CDN. A transcoding-completion event goes on a **queue**, and **completion handler** workers pull it and update the metadata database and cache.',
        'Meanwhile the client sends the metadata (name, size, format) in a separate, parallel request to the API servers. Last, the API servers tell the creator the video is ready for streaming.',
      ],
      callouts: [
        callout('key-idea', 'Two flows in parallel', 'The file bytes and the metadata travel separately. The queue only carries the transcoding-completion event; the completion handler is what updates the video’s status in metadata. That event doesn’t by itself prove the CDN copy is in place, so decide what “ready for streaming” requires before announcing it.', ['f9', 'f10']),
      ],
      whatChanged: ['+ Original storage', '+ Transcoding servers', '+ Transcoded storage → CDN', '+ Completion queue + handler'],
      facts: ['f7', 'f8', 'f9', 'f10'],
      scene: scene(
        'Upload flow: original storage, transcoding, transcoded storage and CDN, plus a completion queue that updates metadata.',
        [creator(), original({ state: 'active' }), transcode({ state: 'active' }), encoded({ state: 'active' }), cdn(), done({ state: 'active' }), handler({ state: 'active' }), api(), meta()],
        [
          edge('c-o', 'creator', 'orig', { label: '1 upload', active: true }),
          edge('o-t', 'orig', 'tx', { label: '2 fetch', active: true }),
          edge('t-e', 'tx', 'enc', { label: '3a', active: true }),
          edge('e-cdn', 'enc', 'cdn', { label: 'distribute', active: true }),
          edge('t-q', 'tx', 'q', { label: '3b event', style: 'async', active: true }),
          edge('q-h', 'q', 'h', { style: 'async', active: true }),
          edge('h-m', 'h', 'meta', { label: 'update', active: true }),
          edge('c-a', 'creator', 'api', { label: 'metadata', active: true }),
          edge('a-m', 'api', 'meta'),
        ],
        [
          packet('c-o'), packet('o-t', { delayMs: 800 }), packet('t-e', { delayMs: 1600 }), packet('e-cdn', { delayMs: 2400 }),
          packet('t-q', { style: 'async', delayMs: 1600 }), packet('q-h', { style: 'async', delayMs: 2400 }), packet('h-m', { delayMs: 3200 }),
          packet('c-a', { delayMs: 300 }),
        ],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'transcoding',
      short: 'Transcode as a DAG',
      kind: 'technique',
      title: 'Transcode into many formats with a DAG',
      body: [
        'Most formats have a **container** (the box, such as .mp4) and a **codec**, a compression algorithm that aims to shrink the video while preserving quality. The most used video codecs are H.264, VP9 and HEVC. Producing several resolutions and bitrates lets fast connections get high quality and slow ones still play smoothly.',
        'Transcoding is slow and expensive, and creators want different steps, such as watermarks or custom thumbnails. So the pipeline is a **directed acyclic graph (DAG)** of tasks. The video is split into video, audio and metadata. Then stages run tasks like inspection, encoding, thumbnails and watermarks, in sequence or in parallel.',
      ],
      callouts: [
        callout('good-to-know', 'Who runs the graph', 'A preprocessor splits video into GOP-aligned chunks (in the book’s example, independently playable units usually a few seconds long) and builds the DAG from config. A DAG scheduler turns it into staged tasks. A resource manager matches the highest-priority task to the best worker. Temporary storage keeps chunks so a failed encode can retry.', ['f18', 'f19', 'f20']),
      ],
      whatChanged: ['+ Preprocessor (GOP split, DAG build)', '+ DAG scheduler + resource manager', '+ Task workers'],
      facts: ['f14', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20'],
      scene: scene(
        'Simplified, illustrative DAG: the original splits into video, audio and metadata; encoded video and audio are assembled, while the thumbnail and metadata are separate outputs. Resolutions shown are illustrative.',
        [
          node('src', 'storage', 'Original video', 0, 4, { state: 'active' }),
          node('v', 'worker', 'Video', 4, 1, { state: 'active' }),
          node('a', 'worker', 'Audio', 4, 4, { state: 'active' }),
          node('m', 'worker', 'Metadata', 4, 7, { state: 'active' }),
          node('venc', 'worker', 'Encode', 8, 0, { sub: '360p … 1080p', state: 'active' }),
          node('thumb', 'worker', 'Thumbnail', 8, 2, { state: 'active' }),
          node('aenc', 'worker', 'Audio encode', 8, 5, { state: 'active' }),
          node('out', 'storage', 'Encoded video', 12, 3, { sub: 'video + audio assembled', state: 'new' }),
        ],
        [
          edge('s-v', 'src', 'v', { active: true }), edge('s-a', 'src', 'a', { active: true }), edge('s-m', 'src', 'm', { active: true }),
          edge('v-e', 'v', 'venc', { active: true }), edge('v-t', 'v', 'thumb', { active: true }), edge('a-e', 'a', 'aenc', { active: true }),
          edge('e-o', 'venc', 'out', { active: true }), edge('ae-o', 'aenc', 'out', { active: true }),
        ],
        [
          packet('s-v'), packet('s-a'), packet('s-m'),
          packet('v-e', { delayMs: 900 }), packet('v-t', { delayMs: 900 }), packet('a-e', { delayMs: 900 }),
          packet('e-o', { delayMs: 1800 }), packet('ae-o', { delayMs: 1800 }),
        ],
        ['request'],
      ),
    }),
    step({
      id: 'stream-from-edge',
      short: 'Stream from the edge',
      kind: 'technique',
      title: 'Stream from the nearest CDN edge',
      body: [
        'Players use a streaming protocol, such as MPEG-DASH or HLS, to fetch a little at a time, so the player can start once it has buffered enough instead of after the full download. Different protocols support different encodings and players, so pick one that fits your clients.',
        'Video is streamed straight from the CDN, from the edge server closest to the viewer, which can keep delivery latency low. The video bytes do not go through the API servers.',
      ],
      whatChanged: ['Playback: CDN edge → player'],
      facts: ['f6', 'f11', 'f12'],
      scene: scene(
        'A viewer streams segments from the nearest CDN edge; in this playback request, the API servers only return video info.',
        [viewer({ state: 'active' }), api(), meta(), cdn({ state: 'active', badge: 'nearest edge' }), encoded()],
        [
          edge('v-a', 'viewer', 'api', { label: 'video info' }),
          edge('a-m', 'api', 'meta'),
          edge('cdn-v', 'cdn', 'viewer', { label: 'segments', style: 'response', active: true }),
          edge('e-cdn', 'enc', 'cdn', { style: 'async' }),
        ],
        [packet('v-a'), packet('cdn-v', { style: 'response', count: 4, delayMs: 600 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'faster-safer-uploads',
      short: 'Faster, safer uploads',
      kind: 'technique',
      title: 'Chunked uploads, nearby upload centers, pre-signed URLs',
      body: [
        'Uploading a video as one whole unit is inefficient. Split it into GOP-aligned chunks, which the client can do, and a failed upload can resume quickly. Upload centers around the world, using the CDN as upload centers, put the first hop close to the creator.',
        'Message queues between pipeline modules loosen coupling. The encoder no longer waits on the downloader in lockstep: each job still needs its input, but whenever jobs are waiting in the queue, it can execute them in parallel.',
        'Security: the client first asks the API servers for a **pre-signed URL**, then uploads with it (see the secure links lesson). The API servers decide who is authorized before issuing it, and the URL grants access only to the object it names, to whoever holds it. To protect copyrighted videos, use DRM, AES encryption with an authorization policy, or a visual watermark, an overlay that identifies the video’s owner.',
      ],
      whatChanged: ['+ Chunked, resumable uploads', '+ Upload centers via CDN', '+ Queues between modules', '+ Pre-signed upload URLs'],
      facts: ['f21', 'f22', 'f23', 'f24', 'f25'],
      scene: scene(
        'The creator gets a pre-signed URL from the API, then uploads chunks to a nearby upload center, which feeds original storage.',
        [
          creator(),
          api({ state: 'active' }),
          node('up', 'cdn', 'Upload center', 6, 2, { sub: 'near creator', state: 'active' }),
          original({ x: 10, y: 2, state: 'active' }),
          node('mq', 'queue', 'Queue', 10, 6, { sub: 'decouples modules' }),
        ],
        [
          edge('c-a', 'creator', 'api', { label: '1 get pre-signed URL', active: true, bidirectional: true }),
          edge('c-u', 'creator', 'up', { label: '2 upload chunks', active: true }),
          edge('u-o', 'up', 'orig', { active: true }),
          edge('o-q', 'orig', 'mq', { style: 'async' }),
        ],
        [packet('c-a'), packet('c-a', { style: 'response', reverse: true, delayMs: 800 }), packet('c-u', { delayMs: 1500, count: 3 }), packet('u-o', { delayMs: 2500 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'cdn-bill',
      short: 'The CDN bill',
      kind: 'tradeoff',
      title: 'Serving everything from the CDN is expensive',
      body: [
        'The book’s rough cost: if all traffic is served from the US at about $0.02 per GB, streaming 5 million users × 5 videos, assuming 0.3 GB per stream, costs about $150,000 a day.',
        'Research cited by the book finds video popularity is long-tailed: a few videos are watched frequently, and many get few or no viewers. That suggests policies to evaluate: serve only the most popular videos from the CDN and the rest from high-capacity storage video servers, keep fewer encoded versions of less popular content, encode short videos on demand, and don’t push regionally popular videos to other regions.',
        'Very large companies may build their own CDN and partner with ISPs. Whether any of this saves money depends on popularity, access patterns and video size, so analyze historical viewing patterns first.',
      ],
      callouts: [
        callout('key-idea', 'Match the CDN to observed demand', 'If your viewing data shows a long tail, the CDN may be worth it mainly for frequently watched videos, and storage video servers plus on-demand encoding may suit the rest. Measure before you split.', ['f26', 'f27', 'f28']),
      ],
      metrics: [metric('cost', 'CDN cost per day (estimate)', '~$150,000', ['f4'], true)],
      facts: ['f4', 'f26', 'f27', 'f28'],
      scene: scene(
        'One policy to evaluate: popular videos stream from the CDN; rarely watched ones stream from storage video servers.',
        [
          node('router', 'gateway', 'Pick source', 4, 4, { sub: 'by popularity', state: 'active' }),
          viewer({ x: 0, y: 4, state: 'active' }),
          node('cdnh', 'cdn', 'CDN', 9, 1, { sub: 'popular head', state: 'active' }),
          node('vs', 'storage', 'Video servers', 9, 7, { sub: 'long tail' }),
        ],
        [
          edge('v-r', 'viewer', 'router', { active: true }),
          edge('r-c', 'router', 'cdnh', { label: 'popular', active: true }),
          edge('r-s', 'router', 'vs', { label: 'rarely watched' }),
        ],
        [packet('v-r', { count: 3 }), packet('r-c', { delayMs: 800, count: 2 }), packet('r-s', { delayMs: 1400 })],
        ['request'],
      ),
    }),
    step({
      id: 'errors',
      short: 'Retry or give up',
      kind: 'case',
      title: 'Handle errors: retry, reroute, or stop',
      body: [
        'Errors are either recoverable or not. A segment that fails to transcode is retried a few times, and only then does the client get an error code. A malformed video is non-recoverable: stop its tasks and return an error right away.',
        'The playbook: retry failed uploads and transcodes. Reschedule a task if the DAG scheduler fails. Fail over to a replica if a resource-manager queue dies. Retry on a new worker if a worker dies. Send requests to another API server, which is easy because they are stateless.',
        'Live streaming reuses upload, encode and stream, but needs lower latency (possibly a different protocol), less parallelism, and faster error handling.',
      ],
      facts: ['f19', 'f20', 'f29', 'f30', 'f31'],
      scene: scene(
        'A task worker fails; the resource manager reschedules the task on a healthy worker.',
        [
          node('rm', 'service', 'Resource manager', 2, 4, { sub: 'task + worker queues', state: 'active' }),
          node('w1', 'worker', 'Worker 1', 7, 1, { state: 'failed', badge: 'down' }),
          node('w2', 'worker', 'Worker 2', 7, 6, { state: 'active', badge: 'retry here' }),
          node('tmp', 'storage', 'Temp storage', 11, 4, { sub: 'GOP chunks' }),
        ],
        [
          edge('r-1', 'rm', 'w1', { style: 'error', broken: true }),
          edge('r-2', 'rm', 'w2', { active: true, label: 'reschedule' }),
          edge('w2-t', 'w2', 'tmp', { active: true, label: 'reload chunk' }),
        ],
        [packet('r-1', { style: 'error', dropAt: 0.6 }), packet('r-2', { delayMs: 900 }), packet('w2-t', { delayMs: 1800 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Upload once, encode many, stream from the edge',
      body: [
        'Video bytes bypass the API servers. Uploads land in blob storage. A DAG pipeline transcodes them into the formats devices and bandwidths need. Transcoded files are distributed to the CDN, while a completion handler consumes the completion event and updates metadata. Viewers stream from a nearby edge, which can reduce delivery latency.',
        'Speed up uploads with resumable chunks and nearby upload centers, and secure them with pre-signed URLs. The CDN is the big cost, so use observed viewing patterns to decide what is worth putting there.',
      ],
      facts: ['f6', 'f9', 'f12', 'f16', 'f21', 'f22', 'f24', 'f26', 'f27', 'f28'],
      scene: scene(
        'The full design: upload to original storage, transcode, store, distribute to CDN, update metadata, stream to viewers.',
        [creator(), viewer({ state: 'active' }), api({ state: 'active' }), meta({ state: 'active' }), original({ state: 'active' }), transcode({ state: 'active' }), encoded({ state: 'active' }), done(), handler(), cdn({ state: 'active' })],
        [
          edge('c-o', 'creator', 'orig', { active: true }),
          edge('o-t', 'orig', 'tx', { active: true }),
          edge('t-e', 'tx', 'enc', { active: true }),
          edge('e-cdn', 'enc', 'cdn', { active: true }),
          edge('t-q', 'tx', 'q', { style: 'async' }),
          edge('q-h', 'q', 'h', { style: 'async' }),
          edge('h-m', 'h', 'meta'),
          edge('c-a', 'creator', 'api'),
          edge('a-m', 'api', 'meta'),
          edge('cdn-v', 'cdn', 'viewer', { style: 'response', active: true }),
        ],
        [packet('c-o'), packet('o-t', { delayMs: 800 }), packet('t-e', { delayMs: 1600 }), packet('e-cdn', { delayMs: 2400 }), packet('cdn-v', { style: 'response', delayMs: 3200, count: 2 })],
        ['request', 'response', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Raw video takes huge storage, and an original upload’s format may not play on many devices; transcoding produces compatible formats and several bitrates so quality can adapt to bandwidth.',
      'Streaming lets playback start after a little data is buffered, and a nearby CDN edge can reduce delivery latency.',
      'Building blob storage or a CDN yourself is extremely complex and costly.',
    ],
    when: [
      'Any platform where users upload large media that many people later play on varied devices and networks.',
      'When processing needs differ by creator (watermarks, thumbnails), so a configurable DAG pays off.',
    ],
    whenNot: [
      'Live streaming as-is: it needs lower latency, possibly a different protocol, and faster error handling.',
      'Don’t assume every video belongs on the CDN; if viewing data shows rarely watched videos, the cost may not be worth it.',
    ],
    how: [
      'Upload to blob storage (chunked, via a pre-signed URL); send metadata in parallel to the API.',
      'Transcode with a DAG of tasks scheduled onto workers; write outputs to transcoded storage and the CDN.',
      'Signal completion through a queue whose handlers update the metadata DB and cache.',
      'Stream from the nearest CDN edge using a protocol such as MPEG-DASH or HLS.',
    ],
    tradeoffs: [
      'Many encoded versions serve many devices and bandwidths; for less popular content you may not need many, and short videos can be encoded on demand.',
      'The CDN gives low latency at a high price (about $150,000/day in the book’s estimate).',
      'Queues between stages let modules work in parallel instead of waiting on each other’s output.',
    ],
    facts: ['f4', 'f5', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f16', 'f20', 'f21', 'f23', 'f24', 'f27', 'f28', 'f31'],
  },
  quiz: [
    {
      q: 'Why does the design model transcoding as a directed acyclic graph (DAG)?',
      options: [
        'So that every video is processed by exactly one worker',
        'So that tasks can be defined per creator and run in stages, sequentially or in parallel',
        'So that the CDN can cache partial videos',
        'Because codecs require a tree structure',
      ],
      answer: 1,
      explain: 'Transcoding is expensive and creators have different needs. A DAG defines tasks in stages so they can run sequentially or in parallel, which gives flexibility and parallelism.',
      facts: ['f16'],
    },
    {
      q: 'Video popularity follows a long tail. Which cost optimization follows from that?',
      options: [
        'Serve popular videos from the CDN and less popular ones from high-capacity video servers',
        'Store every video in every encoding everywhere',
        'Stream all videos from the API servers',
        'Delete videos with no views',
      ],
      answer: 0,
      explain: 'A few videos are watched frequently and many rarely or never. The book suggests serving only the most popular from the CDN and the rest from storage video servers, after analyzing historical viewing patterns to confirm it pays off.',
      facts: ['f26', 'f27', 'f28'],
    },
    {
      q: 'What does a pre-signed upload URL give you?',
      options: [
        'Faster transcoding',
        'Automatic DRM protection',
        'Permission, issued by the API servers to an authorized client, to upload to the object named in the URL',
        'A copy of the video in every region',
      ],
      answer: 2,
      explain: 'The API servers issue a pre-signed URL to an authorized client. It gives access permission to the object identified in the URL, for whoever holds it, and the client then uploads with it.',
      facts: ['f24'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In the chapter's scope, the key features are uploading and watching videos on mobile apps, web browsers and smart TVs; many users are international; most resolutions and formats are accepted; encryption is required; and the maximum video size is 1 GB.", cite: "SDI1 p.221" },
    { id: 'f2', claim: "The design goals are fast uploads, smooth streaming, the ability to change video quality, low infrastructure cost, and high availability, scalability and reliability.", cite: "SDI1 p.221" },
    { id: 'f3', claim: "The estimate assumes 5 million DAU, 5 videos watched per user per day, 10% of users uploading 1 video per day, and an average video size of 300 MB, giving 5 million × 10% × 300 MB = 150 TB of new storage per day.", cite: "SDI1 p.221" },
    { id: 'f4', claim: "Assuming all traffic is served from the United States at an average CDN cost of $0.02 per GB, streaming costs about 5 million × 5 videos × 0.3 GB × $0.02 = $150,000 per day.", cite: "SDI1 p.222" },
    { id: 'f5', claim: "The design leverages existing cloud CDN and blob storage: building scalable blob storage or a CDN is extremely complex and costly, and even large companies do not build everything themselves.", cite: "SDI1 p.223" },
    { id: 'f6', claim: "At a high level there are three components: the client; a CDN that stores videos and streams them when you press play; and API servers that handle everything else, such as feed recommendation, generating upload URLs, metadata and user signup.", cite: "SDI1 p.223" },
    { id: 'f7', claim: "In the upload design, original videos go to blob storage; the metadata DB is sharded and replicated; and video metadata and user objects are cached.", cite: "SDI1 p.224" },
    { id: 'f8', claim: "Transcoding (also called encoding) converts a video into other formats that provide the best streams for different devices and bandwidth capabilities.", cite: "SDI1 p.224" },
    { id: 'f9', claim: "Upload flow: videos go to original storage; transcoding servers fetch and transcode them; transcoded videos go to transcoded storage and are distributed to the CDN, while completion events go to a completion queue whose workers update the metadata DB and cache; API servers then tell the client the video is ready.", cite: "SDI1 pp.225–227" },
    { id: 'f10', claim: "While the file uploads, the client sends a parallel request with the video metadata (file name, size, format and so on), and API servers update the metadata cache and database.", cite: "SDI1 p.227" },
    { id: 'f11', claim: "Streaming means the device continuously receives a little data at a time so playback usually starts almost immediately and continues while more data arrives, rather than waiting for the whole video to download. Popular streaming protocols include MPEG-DASH and HLS, and different protocols support different encodings and players.", cite: "SDI1 pp.227–228" },
    { id: 'f12', claim: "Videos are streamed directly from the CDN, from the edge server closest to the viewer, so there is very little latency.", cite: "SDI1 p.228" },
    { id: 'f13', claim: "A recording device gives a video file a certain format; to play smoothly on other devices it must be encoded into compatible bitrates and formats. Raw video consumes a lot of storage: an hour-long HD video recorded at 60 frames per second can take up a few hundred GB.", cite: "SDI1 p.229" },
    { id: 'f14', claim: "Transcoding matters because many devices and browsers support only certain formats, users with high bandwidth can get higher resolution and low-bandwidth users lower resolution, and switching quality as network conditions change keeps playback smooth.", cite: "SDI1 p.229" },
    { id: 'f15', claim: "Most encoding formats have a container (the \"basket\" for video, audio and metadata, such as .mp4) and a codec, a compression algorithm that aims to reduce video size while preserving quality; the most used video codecs are H.264, VP9 and HEVC.", cite: "SDI1 p.229" },
    { id: 'f16', claim: "Transcoding is computationally expensive and time-consuming, and creators have different processing needs, so the design adopts a directed acyclic graph (DAG) model that defines tasks in stages to run sequentially or in parallel.", cite: "SDI1 p.229" },
    { id: 'f17', claim: "In the example DAG, the original video is split into video, audio and metadata; tasks include inspection, video encodings to different resolutions, codecs and bitrates, thumbnails, and watermarks.", cite: "SDI1 p.230" },
    { id: 'f18', claim: "The transcoding architecture has a preprocessor, a DAG scheduler, a resource manager, task workers, temporary storage and the encoded video output.", cite: "SDI1 p.231" },
    { id: 'f19', claim: "The preprocessor splits video into Group of Pictures (GOP) aligned chunks, which in the book's example are each an independently playable unit usually a few seconds long, generates the DAG from configuration files, and stores GOPs and metadata in temporary storage so that failed encoding can retry.", cite: "SDI1 p.232" },
    { id: 'f20', claim: "The DAG scheduler splits the DAG into stages of tasks and puts them in the resource manager's task queue; the resource manager's task scheduler picks the highest-priority task and the optimal worker, and tracks running tasks.", cite: "SDI1 pp.233–234" },
    { id: 'f21', claim: "Splitting a video into GOP-aligned chunks, which the client can do, allows fast resumable uploads when a previous upload failed.", cite: "SDI1 p.236" },
    { id: 'f22', claim: "Upload speed can also improve with multiple upload centers across the globe, using the CDN as upload centers.", cite: "SDI1 pp.236–237" },
    { id: 'f23', claim: "Message queues between modules make the system more loosely coupled: the encoding module no longer waits for the download module's output, and when events are in the queue it can execute those jobs in parallel.", cite: "SDI1 pp.237–238" },
    { id: 'f24', claim: "Pre-signed upload URLs help ensure only authorized users upload to the right location: the client fetches from the API servers a pre-signed URL, which gives access permission to the object identified in the URL, and uploads the video with it.", cite: "SDI1 pp.238–239" },
    { id: 'f25', claim: "To protect copyrighted videos, the design can use digital rights management (DRM), AES encryption with an authorization policy (decrypted on playback), or visual watermarking (an image overlay, such as a company logo, that carries identifying information for the video).", cite: "SDI1 p.239" },
    { id: 'f26', claim: "Previous research shows video streams follow a long-tail distribution: a few popular videos are accessed frequently while many others have few or no viewers.", cite: "SDI1 p.239" },
    { id: 'f27', claim: "Cost optimizations: serve only the most popular videos from the CDN and others from high-capacity storage video servers; store fewer encoded versions of less popular content and encode short videos on demand; avoid distributing regionally popular videos elsewhere; large companies may build their own CDN and partner with ISPs.", cite: "SDI1 pp.239–240" },
    { id: 'f28', claim: "These optimizations depend on content popularity, access patterns and video size, so historical viewing patterns should be analyzed first.", cite: "SDI1 p.240" },
    { id: 'f29', claim: "Recoverable errors, such as a segment failing to transcode, are retried a few times before returning an error code; non-recoverable errors, such as a malformed video format, stop the video's tasks and return an error code.", cite: "SDI1 p.240" },
    { id: 'f30', claim: "Playbook examples: retry a failed upload or transcode; reschedule a task on a DAG scheduler error; use a replica if a resource manager queue goes down; retry a task on a new worker if a worker is down; stateless API servers let requests go to another server.", cite: "SDI1 pp.240–241" },
    { id: 'f31', claim: "Live streaming shares uploading, encoding and streaming but has a higher latency requirement (it might need a different protocol), a lower need for parallelism, and different error handling.", cite: "SDI1 p.242" },
  ],
}

export default lesson
