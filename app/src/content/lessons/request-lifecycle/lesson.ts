import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson, Metric } from '@/content/schema/lesson'

const browser: DNode = { id: 'browser', kind: 'client', label: 'Browser', x: 2, y: 6, state: 'active' }
const server: DNode = { id: 'web', kind: 'server', label: 'Ferry site', x: 7, y: 6, state: 'idle' }
const resolver: DNode = { id: 'dns', kind: 'dns', label: 'DNS resolver', x: 5, y: 2, state: 'idle' }
const timetable: DNode = { id: 'table', kind: 'database', label: 'Timetable DB', x: 11, y: 6, state: 'idle' }

const lookup: DEdge = {
  id: 'lookup', from: 'browser', to: 'dns', style: 'request', bidirectional: true,
  label: 'ferry.example?', active: false, broken: false,
}
const web: DEdge = {
  id: 'web', from: 'browser', to: 'web', style: 'request', bidirectional: true,
  active: false, broken: false,
}
const query: DEdge = {
  id: 'query', from: 'web', to: 'table', style: 'request', bidirectional: true,
  label: 'Today’s sailings', active: false, broken: false,
}
const tcpSegment: DEdge = {
  ...web, id: 'tcp-loss', from: 'web', to: 'browser', label: 'TCP segment', bidirectional: false, active: true,
}
const udpDatagram: DEdge = {
  ...web, id: 'udp-loss', from: 'udp-sender', to: 'udp-receiver', style: 'error',
  label: 'UDP datagram', bidirectional: false, broken: true,
}
const legend = ['request', 'response', 'handshake'] as const

function packet(
  edge: DEdge,
  style: Packet['style'],
  reverse = false,
  delayMs = 0,
  durationMs = 650,
): Packet {
  return { edge: edge.id, style, reverse, delayMs, durationMs, count: 1, once: true }
}

function timing(
  dns: number | null = null,
  tcp: number | null = null,
  requestAndWork: number | null = null,
  download: number | null = null,
): Metric[] {
  const times = [dns, tcp, requestAndWork, download]
  const total = times.every((time) => time === null)
    ? null
    : times.reduce<number>((sum, time) => sum + (time ?? 0), 0)

  return [
    { id: 'dns', label: 'DNS lookup', value: dns === null ? null : `${dns} ms`, illustrative: true, facts: [] },
    { id: 'tcp', label: 'TCP setup', value: tcp === null ? null : `${tcp} ms`, illustrative: true, facts: [] },
    {
      id: 'work', label: 'Request + server work',
      value: requestAndWork === null ? null : `${requestAndWork} ms`, illustrative: true, facts: [],
    },
    {
      id: 'download', label: 'Download', value: download === null ? null : `${download} ms`,
      illustrative: true, facts: [],
    },
    {
      id: 'total', label: 'Elapsed so far', value: total === null ? null : `${total} ms`,
      illustrative: true, emphasis: true, facts: [],
    },
  ]
}

const lesson: Lesson = {
  num: 4,
  slug: 'request-lifecycle',
  title: 'The life of a web request',
  summary: 'Follow a ferry timetable from the address bar through DNS, TCP, server work, and the trip back.',
  level: 'Beginner',
  minutes: 9,
  learn: [
    'Find the server address with DNS',
    'Follow a new TCP connection',
    'Trace an HTTP request and its reply',
    'Account for time on the network and at the server',
    'Explain what UDP does not do for you',
  ],
  prereqs: [],
  steps: [
    {
      id: 'open-timetable',
      short: 'Open the timetable',
      kind: 'problem',
      title: 'Where did the wait go?',
      body: [
        'You open today’s ferry timetable at `http://ferry.example/departures`. The browser has a URL and a page to fetch.',
        'Follow one visit with an empty DNS cache and no open connection. The clock values are illustrative.',
      ],
      callouts: [],
      whatChanged: [],
      metrics: timing(),
      facts: ['f1', 'f2'],
      scene: {
        nodes: [{ ...browser, x: 6, y: 4, badge: 'ferry.example/departures' }],
        edges: [],
        packets: [],
        legend: [...legend],
        caption: 'A browser starts loading the ferry timetable.',
      },
    },
    {
      id: 'send-to-name',
      short: 'Try the hostname',
      kind: 'naive',
      title: 'Try going straight to the site',
      body: ['Suppose the browser tries to send the page request using only the name `ferry.example`. What address should it send to?'],
      callouts: [],
      whatChanged: ['The browser has the hostname.'],
      metrics: timing(),
      facts: ['f1'],
      scene: {
        nodes: [browser, { ...server, state: 'dimmed', badge: 'Address unknown' }],
        edges: [{ ...web, style: 'async', label: 'Proposed path' }],
        packets: [],
        legend: [...legend],
        caption: 'The proposed path leads to a server whose address is still unknown.',
      },
    },
    {
      id: 'needs-address',
      short: 'Missing address',
      kind: 'break',
      title: 'The request cannot leave yet',
      body: ['The browser needs the site’s IP address first. The dashed path shows where the page request would go once the browser has an address.'],
      callouts: [],
      whatChanged: ['The outbound path is blocked.'],
      metrics: timing(),
      facts: ['f1'],
      scene: {
        nodes: [{ ...browser, badge: 'No destination' }, { ...server, state: 'dimmed' }],
        edges: [{ ...web, style: 'error', label: 'Missing IP address', broken: true }],
        packets: [],
        legend: ['error'],
        caption: 'With no IP address, the browser sends no packet to the site.',
      },
    },
    {
      id: 'resolve-address',
      short: 'Find the address',
      kind: 'technique',
      title: 'Ask DNS for an IP address',
      body: ['The browser asks a DNS resolver for the address for `ferry.example`. The resolver sends back an answer the browser can use to reach the ferry site.'],
      callouts: [
        {
          kind: 'good-to-know',
          body: 'A cached DNS answer can save a lookup on a later visit.',
          facts: ['f7'],
        },
      ],
      whatChanged: ['The resolver supplies an address.'],
      metrics: timing(18),
      facts: ['f1', 'f7'],
      scene: {
        nodes: [browser, { ...resolver, state: 'active', badge: 'Returns site IP' }, { ...server, state: 'dimmed' }],
        edges: [{ ...lookup, active: true }],
        packets: [packet(lookup, 'request'), packet(lookup, 'response', true, 750)],
        legend: [...legend],
        caption: 'The browser asks DNS for the hostname and receives the site address.',
      },
    },
    {
      id: 'connect',
      short: 'Open TCP',
      kind: 'technique',
      title: 'Open a TCP connection',
      body: ['The browser sends a SYN to start a new connection. The server replies, then the browser acknowledges the reply. The connection is ready for page data.'],
      callouts: [
        { kind: 'key-idea', body: 'The three white packets show TCP’s opening handshake.', facts: ['f2'] },
      ],
      whatChanged: ['The browser and web server establish a connection.'],
      metrics: timing(18, 32),
      facts: ['f2'],
      scene: {
        nodes: [browser, { ...resolver, state: 'dimmed' }, { ...server, state: 'active' }],
        edges: [{ ...web, style: 'handshake', label: 'TCP handshake', active: true }],
        packets: [
          packet(web, 'handshake'),
          packet(web, 'handshake', true, 700),
          packet(web, 'handshake', false, 1400),
        ],
        legend: [...legend],
        caption: 'The TCP handshake travels browser to server, server to browser, and browser to server.',
      },
    },
    {
      id: 'ask-for-page',
      short: 'Ask for the page',
      kind: 'technique',
      title: 'Send the HTTP request',
      body: ['In this illustrative example, the browser sends `GET /departures` over the open connection to ask the ferry site for the timetable page.'],
      callouts: [],
      whatChanged: ['The page request reaches the web server.'],
      metrics: timing(18, 32, 16),
      facts: ['f2', 'f6'],
      scene: {
        nodes: [browser, { ...resolver, state: 'dimmed' }, { ...server, state: 'active' }],
        edges: [{ ...web, label: 'GET /departures', active: true }],
        packets: [packet(web, 'request')],
        legend: [...legend],
        caption: 'The HTTP page request moves from the browser to the ferry site.',
      },
    },
    {
      id: 'read-timetable',
      short: 'Read the timetable',
      kind: 'technique',
      title: 'The server looks up today’s sailings',
      body: ['This step is an illustrative example. The web server asks its timetable database for today’s departures and waits for the rows before it can build the page.'],
      callouts: [],
      whatChanged: ['The database returns the departure rows.'],
      metrics: timing(18, 32, 50),
      facts: [],
      scene: {
        nodes: [{ ...browser, state: 'idle' }, { ...resolver, state: 'dimmed' }, server, { ...timetable, state: 'active' }],
        edges: [{ ...web, label: 'Page requested' }, { ...query, active: true }],
        packets: [packet(query, 'request'), packet(query, 'response', true, 800)],
        legend: [...legend],
        caption: 'The ferry server fetches rows from its timetable database before replying.',
      },
    },
    {
      id: 'receive-page',
      short: 'Receive the page',
      kind: 'technique',
      title: 'The page makes the trip back',
      body: ['The web server sends a response with the timetable HTML. When the browser finishes downloading it, the clock for this HTML request stops.'],
      callouts: [],
      whatChanged: ['The browser receives the HTML.'],
      metrics: timing(18, 32, 50, 24),
      facts: ['f6'],
      scene: {
        nodes: [{ ...browser, badge: 'Timetable received' }, { ...resolver, state: 'dimmed' }, server, timetable],
        edges: [{ ...web, style: 'response', label: 'Timetable HTML', active: true }, query],
        packets: [
          packet(web, 'response', true),
          packet(web, 'response', true, 180),
          packet(web, 'response', true, 360),
        ],
        legend: [...legend],
        caption: 'The timetable HTML travels from the ferry server back to the browser.',
      },
    },
    {
      id: 'tcp-or-udp',
      short: 'Compare TCP and UDP',
      kind: 'tradeoff',
      title: 'What happens when a packet goes missing?',
      body: [
        'TCP retransmits a segment when the acknowledgment fails to arrive before its timer expires. The browser can keep waiting for the page data.',
        'UDP sends datagrams without opening a connection and does not guarantee delivery. Other protocols can be built on top of it to restore only part of what TCP offers.',
      ],
      callouts: [
        { kind: 'warning', body: 'The top lane shows TCP recovering a loss. The bottom lane shows plain UDP.', facts: ['f3', 'f4', 'f5', 'f10'] },
      ],
      whatChanged: ['TCP sends another segment after the loss.'],
      metrics: [],
      facts: ['f3', 'f4', 'f5', 'f10'],
      scene: {
        nodes: [
          { ...server, x: 2, y: 2, label: 'TCP sender', state: 'active' },
          { ...browser, x: 9, y: 2, label: 'TCP receiver' },
          { ...server, id: 'udp-sender', x: 2, y: 6, label: 'UDP sender' },
          { ...browser, id: 'udp-receiver', x: 9, y: 6, label: 'UDP receiver', state: 'idle' },
        ],
        edges: [tcpSegment, udpDatagram],
        packets: [
          { ...packet(tcpSegment, 'response'), dropAt: 0.5 },
          packet(tcpSegment, 'response', false, 1050),
          { ...packet(udpDatagram, 'response'), dropAt: 0.5 },
        ],
        legend: ['response', 'error'],
        caption: 'Both initial packets are lost. Only the TCP sender retransmits.',
      },
    },
    {
      id: 'distant-browser',
      short: 'Visit from afar',
      kind: 'case',
      title: 'Same timetable, longer trips',
      body: [
        'Now run the same example from farther away. Keep the DNS lookup and the work inside the web server fixed. Here the browser spends more time opening TCP, sending the request, and receiving the HTML.',
        'Compare the timing tiles with “Receive the page” to see where the time went.',
      ],
      callouts: [],
      whatChanged: ['Network time grows while server work stays the same.'],
      metrics: timing(18, 112, 90, 64),
      facts: ['f6', 'f8', 'f9'],
      scene: {
        nodes: [{ ...browser, x: 0, badge: 'Farther away' }, { ...resolver, state: 'dimmed' }, server, timetable],
        edges: [{ ...web, label: 'Longer network trip', active: true }, query],
        packets: [packet(web, 'request', false, 0, 1250), packet(web, 'response', true, 1800, 1250)],
        legend: [...legend],
        caption: 'The same page request and reply travel over a longer simulated network path.',
      },
    },
    {
      id: 'recap',
      short: 'Trace the whole trip',
      kind: 'recap',
      title: 'Trace the request before tuning it',
      body: [
        'Start with the name lookup, then open TCP. Send the HTTP request, follow the work it triggers, and watch the response come back.',
        'If the timetable feels slow, ask which of those stages took the time.',
      ],
      callouts: [],
      whatChanged: ['Replay the original visit from DNS to HTML.'],
      metrics: timing(18, 32, 50, 24),
      facts: ['f1', 'f2', 'f6', 'f9'],
      scene: {
        nodes: [browser, resolver, server, timetable],
        edges: [{ ...lookup, active: true }, { ...web, label: 'HTTP over TCP', active: true }, { ...query, active: true }],
        packets: [
          packet(lookup, 'request'),
          packet(lookup, 'response', true, 700),
          packet(web, 'handshake', false, 1400),
          packet(web, 'handshake', true, 2100),
          packet(web, 'handshake', false, 2800),
          packet(web, 'request', false, 3500),
          packet(query, 'request', false, 4200),
          packet(query, 'response', true, 4900),
          packet(web, 'response', true, 5600),
        ],
        legend: [...legend],
        caption: 'First comes DNS, then TCP setup, the HTTP request, the database exchange, and the response.',
      },
    },
  ],
  wwh: {
    why: ['Breaking a request into stages shows whether the wait was in lookup, connection setup, application work, or transfer.'],
    when: ['Use this path to reason about an HTTP page fetch over a fresh TCP connection.'],
    whenNot: ['When DNS has a usable cached answer, account for that saved lookup. Plain UDP has its own connectionless path.'],
    how: ['Follow the browser’s hostname lookup, TCP handshake, HTTP request, and receipt of the page. Measure each stage from the client’s point of view.'],
    tradeoffs: ['TCP setup and recovery can add waiting time. Plain UDP skips connection setup and does not guarantee delivery.'],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f9', 'f10'],
  },
  quiz: [
    {
      q: 'The browser has a hostname and an empty DNS cache. What does it need from DNS?',
      options: ['The timetable HTML', 'An IP address for the host', 'The TCP acknowledgment'],
      answer: 1,
      explain: 'DNS supplies the address the browser can use to reach the web host.',
      facts: ['f1'],
    },
    {
      q: 'What establishes a fresh TCP connection in this example?',
      options: ['The database query', 'The HTML download', 'A three-way handshake'],
      answer: 2,
      explain: 'The handshake opens the connection before it carries the page exchange.',
      facts: ['f2'],
    },
    {
      q: 'What does plain UDP do when one of its datagrams is lost?',
      options: ['Nothing by itself; a protocol built on UDP may add some recovery', 'It retransmits at the same time as TCP', 'It asks DNS to resend the datagram'],
      answer: 0,
      explain: 'UDP does not acknowledge datagrams or guarantee delivery. Protocols built on top of it can add some of that back.',
      facts: ['f5', 'f10'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'A client can use DNS to look up the IP address for a web host before downloading the page.', cite: 'SDI1 p.137' },
    { id: 'f2', claim: 'TCP opens a new connection with a three-way handshake: the sender sends a SYN, the receiver answers with a SYN/ACK, and the sender replies with an ACK, which can already carry application data.', cite: 'UDS pp.36–37' },
    { id: 'f3', claim: 'TCP retransmits a segment if its acknowledgment is missing when the timer expires.', cite: 'UDS p.36' },
    { id: 'f4', claim: 'UDP sends discrete datagrams without requiring a connection.', cite: 'UDS p.41' },
    { id: 'f5', claim: 'UDP does not acknowledge datagrams or guarantee their delivery.', cite: 'UDS p.41' },
    { id: 'f6', claim: 'TCP can carry a web page as a block of data whose transfer rate adapts to available network capacity.', cite: 'DDIA pp.298–299' },
    { id: 'f7', claim: 'A DNS cache can save repeated lookups for a host by keeping the name-to-address mapping.', cite: 'SDI1 p.146' },
    { id: 'f8', claim: 'Shorter round-trip times help TCP make better use of the available network bandwidth.', cite: 'UDS p.41' },
    { id: 'f9', claim: 'The delay on a network round trip can vary.', cite: 'DDIA p.298' },
    { id: 'f10', claim: 'Some protocols are built on top of UDP to win back part of TCP\'s stability and reliability without taking all of it.', cite: 'UDS p.41' },
  ],
}

export default lesson
