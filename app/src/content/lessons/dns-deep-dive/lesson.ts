import type { DEdge, DiagramScene, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const client: DNode = { id: 'client', label: 'Browser', kind: 'client', x: 1, y: 5, state: 'idle' }
const resolver: DNode = { id: 'resolver', label: 'DNS resolver', kind: 'dns', x: 5, y: 5, state: 'idle' }
const cache: DNode = { id: 'cache', label: 'Resolver cache', kind: 'cache', x: 5, y: 1, state: 'idle' }
const root: DNode = { id: 'root', label: 'Root DNS', kind: 'dns', x: 4, y: 1, state: 'idle' }
const tld: DNode = { id: 'tld', label: '.example DNS', kind: 'dns', x: 8, y: 1, state: 'idle' }
const authority: DNode = { id: 'authority', label: 'Authoritative DNS', kind: 'dns', x: 11, y: 4, state: 'idle' }
const primary: DNode = { id: 'primary', label: 'Primary app', kind: 'server', x: 5, y: 8, state: 'failed' }
const backup: DNode = { id: 'backup', label: 'Backup app', kind: 'server', x: 9, y: 8, state: 'idle' }
const harbor: DNode = {
  ...authority, id: 'harbor', x: 9, y: 2, label: 'Harbor DNS site', badge: 'Shared DNS IP', state: 'active',
}
const inland: DNode = {
  ...authority, id: 'inland', x: 11, y: 7, label: 'Inland DNS site', badge: 'Shared DNS IP', state: 'dimmed',
}

function link(
  from: DNode,
  to: DNode,
  label: string,
  style: DEdge['style'] = 'request',
): DEdge {
  return {
    id: `${from.id}-${to.id}`, from: from.id, to: to.id, label, style,
    active: true, broken: style === 'error', bidirectional: style !== 'error',
  }
}

const ask = link(client, resolver, 'ferry.example?')
const askRoot = link(resolver, root, 'Referral to .example')
const askTld = link(resolver, tld, 'Referral to authority')
const askAuthority = link(resolver, authority, 'Address answer')
const readCache = link(resolver, cache, 'Check TTL')
const reachPrimary = link(client, primary, 'Cached primary IP', 'error')
const reachBackup = link(client, backup, 'Connect to backup')
const harborRoute = link(resolver, harbor, 'Selected route')
const inlandRoute = link(resolver, inland, 'Also announced')

function packet(
  edge: DEdge,
  style: Packet['style'],
  delayMs = 0,
  reverse = false,
): Packet {
  return { edge: edge.id, style, delayMs, reverse, durationMs: 550, once: true, count: 1 }
}

function scene(
  nodes: DNode[],
  edges: DEdge[],
  packets: Packet[],
  caption: string,
  legend: DiagramScene['legend'] = ['request', 'response'],
): DiagramScene {
  return { nodes, edges, packets, caption, legend }
}

const lesson: Lesson = {
  num: 5,
  slug: 'dns-deep-dive',
  title: 'DNS deep dive',
  summary: 'Follow a name lookup through the DNS hierarchy, then see how cached answers affect failover.',
  level: 'Beginner',
  minutes: 10,
  learn: [
    'Distinguish a recursive query from a referral',
    'Follow a cold lookup from root to authority',
    'Use TTL to reason about cache reuse',
    'Explain how anycast reaches a DNS server',
    'Predict what happens to cached addresses during failover',
  ],
  prereqs: ['request-lifecycle'],
  steps: [
    {
      id: 'move-the-site',
      short: 'A server fails',
      kind: 'problem',
      title: 'Keep the name when a server fails',
      body: ['The DNS record for `ferry.example` lists a primary app and a backup. The primary is down. How does a browser end up at the backup, under the same name?'],
      callouts: [],
      whatChanged: [],
      metrics: [],
      facts: ['f4', 'f11'],
      scene: scene(
        [{ ...client, badge: 'ferry.example' }, primary, { ...backup, state: 'active', badge: 'Ready' }],
        [],
        [],
        'One name, a failed primary app, and a healthy backup app.',
      ),
    },
    {
      id: 'assume-instant',
      short: 'Change the record',
      kind: 'naive',
      title: 'Remove the failed server’s address',
      body: ['The operator removes the primary’s address from the record, leaving only the backup’s. Suppose we expect every visitor to stop using the primary immediately.'],
      callouts: [],
      whatChanged: ['The authoritative record now lists only the backup.'],
      metrics: [],
      facts: ['f4', 'f9', 'f11'],
      scene: scene(
        [client, { ...authority, state: 'active', badge: 'Backup IP' }, primary, backup],
        [],
        [],
        'The authoritative DNS server now lists only the backup address while the primary app is down.',
      ),
    },
    {
      id: 'cached-address-break',
      short: 'Old answer sticks',
      kind: 'break',
      title: 'Some visitors still reach for the primary',
      body: ['This resolver looked up the name before the outage. Its cached answer still has time left and still lists the primary. The browser picks that address and the connection attempt fails.'],
      callouts: [],
      whatChanged: ['The cached answer and authoritative answer disagree.'],
      metrics: [],
      facts: ['f6', 'f7', 'f9', 'f11'],
      scene: scene(
        [client, { ...resolver, state: 'active', badge: 'Old list cached' }, { ...authority, badge: 'Backup IP' }, primary, backup],
        [ask, reachPrimary],
        [
          packet(ask, 'request'),
          packet(ask, 'response', 650, true),
          { ...packet(reachPrimary, 'request', 1300), dropAt: 0.8 },
        ],
        'The resolver returns the old answer and the browser fails to connect to the primary.',
        ['request', 'response', 'error'],
      ),
    },
    {
      id: 'ask-recursive',
      short: 'Ask a resolver',
      kind: 'technique',
      title: 'The resolver does the walking',
      body: ['Start a fresh lookup with an empty cache. The browser asks its recursive resolver for an answer. The resolver takes responsibility for following referrals and returns an answer or an error.'],
      callouts: [],
      whatChanged: ['The resolver checks its own cache first.'],
      metrics: [],
      facts: ['f1', 'f6'],
      scene: scene(
        [client, { ...resolver, state: 'active' }, { ...cache, badge: 'Cache miss' }],
        [ask, readCache],
        [packet(ask, 'request'), packet(readCache, 'request', 650)],
        'The browser asks the recursive resolver and the resolver finds an empty cache.',
      ),
    },
    {
      id: 'follow-root',
      short: 'Start at the root',
      kind: 'technique',
      title: 'The root points to the top-level domain',
      body: ['With no cached answer or referral, the resolver starts at the root. The root points it to the name servers for `.example`, the last part of the name in this fictional DNS hierarchy.'],
      callouts: [],
      whatChanged: ['The resolver learns where to ask about the top-level domain.'],
      metrics: [],
      facts: ['f2'],
      scene: scene(
        [client, resolver, { ...root, state: 'active' }, { ...tld, state: 'new' }],
        [{ ...ask, active: false }, askRoot],
        [packet(askRoot, 'request'), packet(askRoot, 'response', 650, true)],
        'The root replies to the resolver with a referral to the .example name servers.',
      ),
    },
    {
      id: 'follow-delegation',
      short: 'Find the authority',
      kind: 'technique',
      title: 'Follow the referral and get an address',
      body: [
        'The resolver asks the top-level domain server. It learns which name server is authoritative for `ferry.example`.',
        'The resolver asks that server and receives an A record with the backup’s IPv4 address. It passes the result back to the browser.',
      ],
      callouts: [],
      whatChanged: ['A referral leads to the server that can supply the address.'],
      metrics: [],
      facts: ['f1', 'f3', 'f4', 'f5'],
      scene: scene(
        [client, resolver, { ...root, state: 'dimmed' }, tld, { ...authority, state: 'active', badge: 'Backup IP' }],
        [askTld, askAuthority, ask],
        [
          packet(askTld, 'request'),
          packet(askTld, 'response', 650, true),
          packet(askAuthority, 'request', 1300),
          packet(askAuthority, 'response', 1950, true),
          packet(ask, 'response', 2600, true),
        ],
        'The resolver follows the top-level domain referral, gets the address from the authority, and replies to the browser.',
      ),
    },
    {
      id: 'cache-hit',
      short: 'Reuse a valid answer',
      kind: 'technique',
      title: 'TTL tells the cache how long to keep it',
      body: [
        'The resolver keeps the answer. On a second lookup, it can reply from its cache as long as the normal reuse time has not expired.',
        'Imagine the answer arrived with a TTL of 60 seconds. After 20 seconds, this copy has 40 seconds left.',
      ],
      callouts: [],
      whatChanged: ['The resolver answers without another upstream lookup.'],
      metrics: [
        { id: 'ttl', label: 'Original TTL', value: '60 s', illustrative: true, facts: [] },
        { id: 'remaining', label: 'TTL remaining', value: '40 s', illustrative: true, facts: [] },
      ],
      facts: ['f6', 'f7'],
      scene: scene(
        [client, resolver, { ...cache, state: 'active', badge: 'Backup IP' }, { ...authority, state: 'dimmed' }],
        [ask, readCache],
        [
          packet(ask, 'request'),
          packet(readCache, 'request', 650),
          packet(readCache, 'response', 1300, true),
          packet(ask, 'response', 1950, true),
        ],
        'A warm resolver reads the backup address from its cache and replies to the browser.',
      ),
    },
    {
      id: 'anycast',
      short: 'Route with anycast',
      kind: 'technique',
      title: 'One DNS server address can reach several sites',
      body: [
        'A DNS operator can announce the same name-server IP address from several sites. Network routing picks a site for the query.',
        'Here the resolver’s query reaches the harbor site. The address shared by the DNS sites is the destination for the lookup itself. The address in the DNS answer is where the browser will reach the ferry app.',
      ],
      callouts: [],
      whatChanged: ['Two DNS sites share the query destination address.'],
      metrics: [],
      facts: ['f4', 'f10'],
      scene: scene(
        [resolver, harbor, inland],
        [harborRoute, { ...inlandRoute, bidirectional: false, active: false }],
        [packet(harborRoute, 'request'), packet(harborRoute, 'response', 650, true)],
        'Both DNS sites announce the same IP. This query reaches the harbor site.',
      ),
    },
    {
      id: 'ttl-tradeoff',
      short: 'Choose a TTL',
      kind: 'tradeoff',
      title: 'Faster changes mean more lookups',
      body: [
        'A shorter TTL lets resolvers refresh an old answer sooner. Those resolvers also have to ask upstream more often.',
        'A longer TTL lets resolvers reuse answers for longer. When an app server fails, a cached address for it can stick around longer too.',
      ],
      callouts: [
        {
          kind: 'warning',
          body: 'Consider DNS availability as well. A visitor with no usable answer may be unable to reach the app if DNS cannot resolve the name.',
          facts: ['f6', 'f12'],
        },
      ],
      whatChanged: ['Fresh lookups can see the backup while old copies age out.'],
      metrics: [],
      facts: ['f7', 'f8', 'f9', 'f11', 'f12'],
      scene: scene(
        [client, resolver, { ...cache, badge: 'Old answer ages out' }, { ...authority, badge: 'Current answer', state: 'active' }],
        [readCache, { ...askAuthority, label: 'Refresh after expiry' }],
        [
          packet(readCache, 'request'),
          packet(readCache, 'response', 650, true),
          packet(askAuthority, 'request', 1300),
          packet(askAuthority, 'response', 1950, true),
        ],
        'After the old cache entry expires, the resolver needs a fresh answer from upstream.',
      ),
    },
    {
      id: 'try-again',
      short: 'Reach the backup',
      kind: 'case',
      title: 'After expiry, the browser reaches the backup',
      body: [
        'The resolver’s old answer has expired. The resolver already knows where to find the authority, so it asks there and caches the backup address.',
        'The next browser lookup gets the new answer and the browser opens a connection to the backup.',
      ],
      callouts: [],
      whatChanged: ['New connections through this resolver reach the backup.'],
      metrics: [
        { id: 'remaining', label: 'Old TTL remaining', value: '0 s', illustrative: true, facts: [] },
      ],
      facts: ['f1', 'f4', 'f6', 'f7', 'f9', 'f11', 'f13'],
      scene: scene(
        [client, { ...resolver, state: 'active' }, { ...authority, badge: 'Backup IP' }, primary, { ...backup, state: 'active' }],
        [ask, askAuthority, reachBackup],
        [
          packet(ask, 'request'),
          packet(askAuthority, 'request', 650),
          packet(askAuthority, 'response', 1300, true),
          packet(ask, 'response', 1950, true),
          packet(reachBackup, 'request', 2600),
        ],
        'The resolver refreshes its answer and the browser connects to the backup.',
      ),
    },
    {
      id: 'recap',
      short: 'Read both answers',
      kind: 'recap',
      title: 'Check what the authority says and what the client receives',
      body: [
        'A resolver can follow referrals to an authority or answer from a valid cache. Anycast helps routing pick a site for the DNS query.',
        'During a failover, check the current authoritative record and the answer a visitor actually gets. A difference can persist until a cached record expires.',
      ],
      callouts: [],
      whatChanged: ['Both answers now point to the backup in this example.'],
      metrics: [],
      facts: ['f1', 'f4', 'f6', 'f7', 'f9', 'f10', 'f11'],
      scene: scene(
        [client, { ...resolver, badge: 'Backup IP cached' }, { ...authority, badge: 'Backup IP published' }, backup],
        [ask, { ...askAuthority, active: false }, reachBackup],
        [packet(ask, 'request'), packet(ask, 'response', 650, true), packet(reachBackup, 'request', 1300)],
        'The resolver’s cached answer agrees with the authoritative record, and the client connects to the backup.',
      ),
    },
  ],
  wwh: {
    why: ['DNS lets a named service publish a new address when it moves or fails over.', 'Resolvers cache answers so repeated lookups can avoid upstream work.'],
    when: ['Use DNS to resolve service names and to publish an address change when the old destination becomes unavailable.'],
    whenNot: ['If traffic needs to switch immediately, account for the old addresses already stored in caches before relying on a DNS change.'],
    how: ['Ask a recursive resolver. It checks the cache and, if needed, follows referrals to the authority before returning the result.', 'With anycast, routing sends a query for a shared DNS server IP to a site that announces it.'],
    tradeoffs: ['Short TTLs mean more refreshes. Long TTLs reduce lookup work and can extend the period when old answers are used.'],
    facts: ['f1', 'f2', 'f3', 'f4', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11'],
  },
  quiz: [
    {
      q: 'During a cold lookup, what does the top-level domain name server usually supply in this example?',
      options: ['The ferry timetable', 'The resolver’s current cache size', 'A referral to the authoritative name server'],
      answer: 2,
      explain: 'The top-level domain server points the resolver toward the authority for the requested domain.',
      facts: ['f3', 'f4'],
    },
    {
      q: 'Why can a browser still get the old address after the DNS record changes?',
      options: ['A cache still has a usable copy of the old answer', 'The old server has to approve the change', 'Anycast puts both addresses in the reply'],
      answer: 0,
      explain: 'An unexpired cached answer can still be returned after the authoritative answer changes.',
      facts: ['f6', 'f7', 'f9'],
    },
    {
      q: 'What determines which site receives a query sent to an anycast DNS IP?',
      options: ['The address record for the ferry app', 'The network’s routing decision for the shared IP', 'The TTL of the app address'],
      answer: 1,
      explain: 'Each participating site announces the same IP address, so network routing picks the site.',
      facts: ['f10'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'A recursive DNS service resolves a query for the client and returns an answer or an error rather than a referral.', cite: 'RFC 1034 §4.3.1' },
    { id: 'f2', claim: 'On a full cache miss, a root name server can refer the resolver to the name servers for the top-level domain.', cite: 'UDS p.50' },
    { id: 'f3', claim: 'A top-level domain name server can refer the resolver to the authoritative name servers for a domain.', cite: 'UDS p.50' },
    { id: 'f4', claim: 'An authoritative server for a domain can return the address record for a host in that domain.', cite: 'UDS p.50' },
    { id: 'f5', claim: 'An A record holds a 32-bit Internet address (IPv4).', cite: 'RFC 1035 §3.4.1' },
    { id: 'f6', claim: 'A resolver can answer from its cache and avoid contacting upstream name servers for that query.', cite: 'UDS p.50' },
    { id: 'f7', claim: 'A DNS record’s time to live (TTL) tells a cache how long it may keep the answer for normal reuse.', cite: 'UDS p.51' },
    { id: 'f8', claim: 'Shorter TTLs generally increase lookup traffic because caches need to refresh more often.', cite: 'UDS p.51' },
    { id: 'f9', claim: 'Longer TTLs can delay when clients see DNS record changes.', cite: 'UDS p.51' },
    { id: 'f10', claim: 'Anycast lets multiple sites share an IP address, with network routing selecting the site that receives each packet.', cite: 'Wikipedia: Anycast' },
    { id: 'f11', claim: 'A DNS record can list several servers\' addresses, and can be reconfigured to remove the address of a failed server; the change takes time to reach clients because DNS entries are cached.', cite: 'UDS pp.192–193' },
    { id: 'f12', claim: 'Clients that cannot resolve a service name during a DNS outage may be unable to connect to the service.', cite: 'UDS p.52' },
    { id: 'f13', claim: 'A DNS resolver can cache referrals and use them to choose which servers to ask on a later lookup.', cite: 'RFC 1034 §5.3.3' },
  ],
}

export default lesson
