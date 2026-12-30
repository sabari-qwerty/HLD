import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const reader: DNode = { id: 'reader', kind: 'mobile', label: 'Reader', x: 2, y: 1, state: 'active' }
const sender: DNode = { id: 'sender', kind: 'mobile', label: 'Sender', x: 2, y: 6, state: 'idle' }
const server: DNode = { id: 'server', kind: 'service', label: 'Chat service', x: 9, y: 3, state: 'active' }

function edge(from: string, to: string, label: string, options: Partial<DEdge> = {}): DEdge {
  return { id: label, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 12,
  slug: 'real-time-updates',
  title: 'Real-time updates: polling, long polling, SSE, WebSocket',
  summary: 'Follow a chat message and compare four ways the browser can learn it has arrived.',
  level: 'Beginner',
  minutes: 10,
  prereqs: ['request-lifecycle', 'api-styles'],
  learn: [
    'Spot the cost and lag of periodic polling',
    'Trace a long poll from request to reissue',
    'Use SSE for a one-way stream of updates',
    'Recognize a bidirectional WebSocket connection',
  ],
  steps: [
    {
      id: 'arrival', short: 'An incoming message', kind: 'problem', title: 'How does the reader hear about a message?',
      body: ['A sender submits “Meet at noon” to the chat service. The service has to get the message to the reader’s open chat tab.', 'The sender can use an ordinary HTTP request. The reader needs a way to learn that something arrived.'],
      facts: ['f1', 'f2'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [reader, { ...sender, state: 'active' }, { ...server, sub: 'New message' }],
        edges: [edge('sender', 'server', 'Send message')],
        packets: [packet('Send message', 'request')],
        legend: ['request'],
        caption: 'The sender sends a message to the chat service while the reader waits.',
      },
    },
    {
      id: 'short-poll', short: 'Ask on a timer', kind: 'naive', title: 'Poll the server at a fixed interval',
      body: ['The reader checks for new messages every ten seconds. On a quiet chat, many of those checks get an empty answer.'],
      facts: ['f2'],
      callouts: [], whatChanged: ['A timer repeatedly asks for messages.'],
      metrics: [{ id: 'interval', label: 'Poll interval', value: '10 s', illustrative: true, facts: [] }],
      scene: {
        nodes: [reader, { ...server, sub: 'No new messages' }],
        edges: [edge('reader', 'server', 'Any new messages?')],
        packets: [
          packet('Any new messages?', 'request'),
          packet('Any new messages?', 'response', { reverse: true, delayMs: 900 }),
        ],
        legend: ['request', 'response'],
        caption: 'A timer makes the reader ask again even when the answer is empty.',
      },
    },
    {
      id: 'between-polls', short: 'Wait for the timer', kind: 'break', title: 'A message lands just after an empty check',
      body: ['The server receives a new message just after replying “Nothing new.” The reader will wait almost a full interval before the next check.', 'Checking more often cuts that wait and sends more requests during quiet periods.'],
      facts: ['f1', 'f2'],
      callouts: [], whatChanged: ['The message is ready before the reader’s next request.'], metrics: [],
      scene: {
        nodes: [{ ...reader, state: 'slow', badge: 'Waiting for timer' }, sender, { ...server, badge: 'Message ready' }],
        edges: [edge('sender', 'server', 'Arrived after check'), edge('reader', 'server', 'Next poll pending', { active: false })],
        packets: [packet('Arrived after check', 'request')],
        legend: ['request'],
        caption: 'A message reaches the server after an empty response. No reader request is open.',
      },
    },
    {
      id: 'long-poll', short: 'Hold the request', kind: 'technique', title: 'Long polling lets the server answer when ready',
      body: ['The reader asks for messages. If the queue is empty, the server holds the request until an update arrives or the request times out.', 'When the request ends, the reader opens another one to keep listening.'],
      facts: ['f3', 'f4', 'f5'],
      callouts: [], whatChanged: ['The server can use the open request to deliver the update.'], metrics: [],
      scene: {
        nodes: [{ ...reader, sub: 'One request open' }, sender, server],
        edges: [edge('reader', 'server', 'Hold until update'), edge('sender', 'server', 'New message')],
        packets: [
          packet('Hold until update', 'request'),
          packet('New message', 'request', { delayMs: 900 }),
          packet('Hold until update', 'response', { reverse: true, delayMs: 1800 }),
          packet('Hold until update', 'request', { delayMs: 2700 }),
        ],
        legend: ['request', 'response'],
        caption: 'The response waits for a message. The reader starts another long poll after it arrives.',
      },
    },
    {
      id: 'sse', short: 'Stream events', kind: 'technique', title: 'SSE carries many updates in one response',
      body: ['The browser opens an HTTP stream with `EventSource`. The server keeps the response open and writes new events into it.', 'SSE events flow from server to browser. The chat app can still send a message with a separate HTTP request.'],
      facts: ['f1', 'f6', 'f7'],
      callouts: [], whatChanged: ['Two updates can follow one stream request.'], metrics: [],
      scene: {
        nodes: [reader, { ...sender, sub: 'Sends via HTTP' }, { ...server, badge: 'Event stream open' }],
        edges: [edge('server', 'reader', 'text/event-stream', { style: 'response' }), edge('sender', 'server', 'Send over HTTP')],
        packets: [
          packet('text/event-stream', 'request', { reverse: true, once: true }),
          packet('Send over HTTP', 'request', { delayMs: 500 }),
          packet('text/event-stream', 'response', { delayMs: 1400, count: 2 }),
        ],
        legend: ['request', 'response'],
        caption: 'The browser opens a stream and the server sends multiple updates on that stream.',
      },
    },
    {
      id: 'websocket', short: 'Open a WebSocket', kind: 'technique', title: 'Upgrade the connection for two-way messaging',
      body: ['The browser requests a WebSocket upgrade and the server accepts. After the handshake, either side can send messages on the open connection without waiting for the other side to ask.'],
      facts: ['f8', 'f9'],
      callouts: [], whatChanged: ['The same connection carries client messages and server updates.'], metrics: [],
      scene: {
        nodes: [{ ...reader, label: 'Chat browser' }, { ...server, badge: 'WebSocket open' }],
        edges: [edge('reader', 'server', 'Upgrade → WebSocket', { style: 'handshake', bidirectional: true })],
        packets: [
          packet('Upgrade → WebSocket', 'handshake', { once: true }),
          packet('Upgrade → WebSocket', 'handshake', { reverse: true, delayMs: 900, once: true }),
          packet('Upgrade → WebSocket', 'request', { delayMs: 1800 }),
          packet('Upgrade → WebSocket', 'response', { reverse: true, delayMs: 2100 }),
        ],
        legend: ['handshake', 'request', 'response'],
        caption: 'The browser and server complete the handshake and then send messages in both directions.',
      },
    },
    {
      id: 'choose-transport', short: 'Compare the costs', kind: 'tradeoff', title: 'Pick the simplest transport that fits',
      body: ['Polling can be enough if updates can wait for the next refresh. Long polling gives the server an open request to answer, but idle clients still renew timed-out requests.', 'Use SSE when updates stream toward the browser. Use WebSocket when both sides need to send messages on the same channel, and plan for the open connections on the server.'],
      facts: ['f2', 'f3', 'f5', 'f6', 'f7', 'f9', 'f10'],
      callouts: [], whatChanged: ['Update direction and tolerance for delay guide the choice.'], metrics: [],
      scene: {
        nodes: [
          { ...reader, label: 'Status dashboard' },
          { ...sender, label: 'Live chat', state: 'active' },
          { ...server, label: 'Update service' },
        ],
        edges: [edge('server', 'reader', 'SSE', { style: 'response' }), edge('sender', 'server', 'WebSocket', { bidirectional: true })],
        packets: [packet('SSE', 'response'), packet('WebSocket', 'request'), packet('WebSocket', 'response', { reverse: true, delayMs: 600 })],
        legend: ['request', 'response'],
        caption: 'The dashboard receives a one-way stream while the chat uses a two-way connection.',
      },
    },
    {
      id: 'file-notifications', short: 'Notify, then fetch', kind: 'case', title: 'A file notification can be just a signal',
      body: ['In the file sync example from the book *System Design Interview* (Vol. 1), the notification tells a client that a file changed. The client then asks the metadata API for the latest details.', 'That notification channel needs only server-to-client updates.'],
      facts: ['f11'],
      callouts: [], whatChanged: ['The update signal and the metadata fetch use separate paths.'], metrics: [],
      scene: {
        nodes: [
          { ...reader, label: 'File client', y: 3 },
          { ...server, label: 'Notification service', y: 1 },
          { id: 'metadata', kind: 'service', label: 'Metadata API', x: 9, y: 6, state: 'idle' },
        ],
        edges: [edge('server', 'reader', 'File changed', { style: 'response' }), edge('reader', 'metadata', 'Fetch details')],
        packets: [packet('File changed', 'response'), packet('Fetch details', 'request', { delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'The notification prompts the client to fetch updated metadata from a separate API.',
      },
    },
    {
      id: 'recap', short: 'Choose by direction', kind: 'recap', title: 'Ask how soon and in which direction',
      body: ['Polling checks on a timer. Long polling waits with one outstanding request. SSE streams server events to the browser. WebSocket keeps a channel open for either side to send.'],
      facts: ['f2', 'f3', 'f4', 'f6', 'f7', 'f9'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { ...reader, label: 'Polling', y: 0 },
          { ...reader, id: 'long', label: 'Long poll', y: 2.5 },
          { ...reader, id: 'sse', label: 'SSE', y: 5 },
          { ...reader, id: 'ws', label: 'WebSocket', y: 7.5 },
          { ...server, label: 'Update service', y: 4 },
        ],
        edges: [
          edge('reader', 'server', 'Timer'),
          edge('long', 'server', 'Wait for an update'),
          edge('server', 'sse', 'One-way stream', { style: 'response' }),
          edge('ws', 'server', 'Two-way channel', { bidirectional: true }),
        ],
        packets: [
          packet('Timer', 'request'),
          packet('Wait for an update', 'request', { delayMs: 500 }),
          packet('One-way stream', 'response', { delayMs: 1000 }),
          packet('Two-way channel', 'request', { delayMs: 1500 }),
          packet('Two-way channel', 'response', { reverse: true, delayMs: 2050 }),
        ],
        legend: ['request', 'response'],
        caption: 'Four clients use a timer, a held request, a one-way stream, or a two-way channel.',
      },
    },
  ],
  wwh: {
    why: ['A reader needs a way to learn that a message arrived without manually refreshing.'],
    when: ['Poll when waiting until the next check is acceptable.', 'Use long polling for a held HTTP request, SSE for ongoing server updates, and WebSocket for messages in both directions.'],
    whenNot: ['Skip the two-way channel when the only traffic is a file-change signal from server to client.'],
    how: ['Long polling sends another request when the current request ends.', 'For SSE, open an EventSource stream. For WebSocket, complete the upgrade handshake before either side sends messages.'],
    tradeoffs: ['Faster polling means more empty checks during quiet periods.', 'Long polls still time out. The server must also manage any persistent WebSocket connections.'],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11'],
  },
  quiz: [
    {
      q: 'What can end a long-poll request while the connection is healthy?',
      options: ['Only the browser tab closing', 'A new message or the request timing out', 'A WebSocket upgrade'],
      answer: 1,
      explain: 'The server holds the request until an update is available or the wait reaches its timeout.',
      facts: ['f3'],
    },
    {
      q: 'A dashboard needs a stream of events from the server. Which browser API is designed for that one-way stream?',
      options: ['A polling timer', 'A sequence of long-poll requests', 'EventSource'],
      answer: 2,
      explain: 'EventSource keeps an HTTP event stream open for updates sent from server to browser.',
      facts: ['f6', 'f7'],
    },
    {
      q: 'After a WebSocket handshake succeeds, who may start sending messages?',
      options: ['Either the browser or the server', 'Only the browser', 'Only the server'],
      answer: 0,
      explain: 'Both endpoints can send independently on the open WebSocket connection.',
      facts: ['f8', 'f9'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In a chat service, the sender can submit a message over ordinary HTTP to the service, which relays it to the intended recipient.", cite: "SDI1 p.180" },
    { id: 'f2', claim: "With short polling, the client checks for messages periodically, even when the server has nothing new to report; depending on how often it polls, this can be costly in server resources.", cite: "SDI1 p.180" },
    { id: 'f3', claim: "A long poll waits until a new message is available or the request times out.", cite: "SDI1 p.182" },
    { id: 'f4', claim: "A long-polling client sends another request after it receives an update.", cite: "SDI1 p.182" },
    { id: 'f5', claim: "Even with no new messages, long polls still generate requests after timeouts.", cite: "SDI1 p.182" },
    { id: 'f6', claim: "EventSource receives a stream of server-sent events over HTTP with the text/event-stream media type.", cite: "Wikipedia: Server-sent events (lead); MDN EventSource (introductory description)" },
    { id: 'f7', claim: "SSE events travel from the server to the browser in one direction.", cite: "Wikipedia: Server-sent events (lead); MDN EventSource (introductory description)" },
    { id: 'f8', claim: "A WebSocket starts with a handshake that upgrades an HTTP connection.", cite: "SDI1 p.183; RFC 6455 §1.3" },
    { id: 'f9', claim: "Once the WebSocket handshake succeeds, either endpoint can send a message independently.", cite: "SDI1 p.183; RFC 6455 §1.2" },
    { id: 'f10', claim: "Persistent WebSocket connections require the server to manage those open connections.", cite: "SDI1 p.183" },
    { id: 'f11', claim: "A file-change notification can be a one-way signal that prompts a client to fetch updated metadata.", cite: "SDI1 p.259" },
  ],
}

export default lesson
