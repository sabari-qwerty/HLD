import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const browser: DNode = { id: 'browser', kind: 'client', label: 'Maya’s browser', x: 2, y: 3, state: 'active' }
const api: DNode = { id: 'api', kind: 'service', label: 'Workspace API', x: 7, y: 3, state: 'active' }
const docs: DNode = { id: 'docs', kind: 'database', label: 'Documents', x: 10, y: 6, state: 'idle' }
const sessions: DNode = { id: 'sessions', kind: 'database', label: 'Session store', x: 10, y: 1, state: 'idle' }

function edge(from: string, to: string, label: string, style: DEdge['style'] = 'request'): DEdge {
  return { id: label, from, to, label, style, active: true, bidirectional: false, broken: false }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 13,
  slug: 'authentication-authorization-basics',
  title: 'Authentication & authorization basics (sessions, tokens, permissions)',
  summary: 'Follow a workspace request from proving identity to checking whether it can edit a document.',
  level: 'Beginner',
  minutes: 9,
  prereqs: ['secure-links', 'api-contracts'],
  learn: [
    'Separate identity from permission',
    'Trace a server-side browser session',
    'Use roles to describe allowed actions',
    'Compare sessions with signed tokens',
  ],
  steps: [
    {
      id: 'workspace', short: 'Who can edit?', kind: 'problem', title: 'A workspace has viewers and editors',
      body: ['Maya signs into a workspace. It lets her read the project plan. Only editors assigned to that plan may change it.', 'The API has to determine who sent each request and whether that person can take the requested action.'],
      facts: ['f1', 'f2', 'f5'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [browser, api, { ...docs, sub: 'Project plan' }],
        edges: [edge('browser', 'api', 'Open project plan'), edge('api', 'docs', 'Read plan')],
        packets: [packet('Open project plan', 'request'), packet('Read plan', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'Maya opens a project plan through the workspace API.',
      },
    },
    {
      id: 'login-only', short: 'Trust the login', kind: 'naive', title: 'Treat every signed-in user as an editor',
      body: ['The first design checks that the caller has signed in. Then the API accepts an edit from any user with a valid session.'],
      facts: ['f1', 'f2', 'f3'],
      callouts: [], whatChanged: ['The app checks identity at the door.'], metrics: [],
      scene: {
        nodes: [browser, { ...api, badge: 'Identity only' }, sessions],
        edges: [edge('browser', 'api', 'Edit project plan'), edge('api', 'sessions', 'Find signed-in user')],
        packets: [
          packet('Edit project plan', 'request'),
          packet('Find signed-in user', 'request', { delayMs: 900 }),
          packet('Find signed-in user', 'response', { reverse: true, delayMs: 1800 }),
        ],
        legend: ['request', 'response'],
        caption: 'The API checks Maya’s session but has no edit permission check.',
      },
    },
    {
      id: 'unwanted-edit', short: 'Viewer can edit', kind: 'break', title: 'The login check allows the wrong write',
      body: ['Maya is a viewer. The session correctly identifies her, yet the write still reaches the document because the API skipped the permission check.'],
      facts: ['f1', 'f2', 'f5'],
      callouts: [], whatChanged: ['The viewer’s edit reaches the document store.'], metrics: [],
      scene: {
        nodes: [{ ...browser, badge: 'Viewer' }, { ...api, sub: 'Session valid' }, { ...docs, state: 'failed', badge: 'Unexpected write' }],
        edges: [edge('browser', 'api', 'Save change'), edge('api', 'docs', 'Write change')],
        packets: [packet('Save change', 'request'), packet('Write change', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'A request from an authenticated viewer incorrectly reaches the document store as a write.',
      },
    },
    {
      id: 'session', short: 'Remember the login', kind: 'technique', title: 'Use the session cookie to recover identity',
      body: ['After verifying the login, the API stores a session and sends its ID in a cookie. On later requests the browser sends the cookie back. The server uses that ID to look up Maya’s session.'],
      facts: ['f1', 'f3'],
      callouts: [{ kind: 'good-to-know', body: 'Use `Secure` and `HttpOnly` on the session cookie. They restrict transmission to HTTPS and keep browser JavaScript from reading the cookie.', facts: ['f11'] }],
      whatChanged: ['The browser carries a reference to the server-side session.'], metrics: [],
      scene: {
        nodes: [{ ...browser, badge: 'Session cookie' }, api, { ...sessions, state: 'active', sub: 'Session ID → Maya' }],
        edges: [edge('browser', 'api', 'Send cookie'), edge('api', 'sessions', 'Look up session')],
        packets: [
          packet('Send cookie', 'request'),
          packet('Look up session', 'request', { delayMs: 900 }),
          packet('Look up session', 'response', { reverse: true, delayMs: 1800 }),
        ],
        legend: ['request', 'response'],
        caption: 'The browser sends a session cookie, and the API identifies Maya from the session store.',
      },
    },
    {
      id: 'permissions', short: 'Check the action', kind: 'technique', title: 'Check the action on this document',
      body: ['The project plan gives its Viewer role permission to read and its Editor role permission to edit. The service checks Maya’s permissions for the plan before writing.', 'A request with no valid login can get `401`. Maya has a valid login but lacks edit access to this plan, so this request gets `403`.'],
      facts: ['f2', 'f5', 'f6', 'f12', 'f13'],
      callouts: [], whatChanged: ['The denial comes before any document write.'], metrics: [],
      scene: {
        nodes: [{ ...browser, badge: 'Viewer' }, { ...api, badge: 'Plan edit denied' }, { ...docs, state: 'dimmed' }],
        edges: [edge('browser', 'api', 'Save change → 403')],
        packets: [
          packet('Save change → 403', 'request'),
          packet('Save change → 403', 'error', { reverse: true, delayMs: 900 }),
        ],
        legend: ['request', 'error'],
        caption: 'The service denies the viewer’s edit and leaves the document store untouched.',
      },
    },
    {
      id: 'token', short: 'Pass a signed token', kind: 'technique', title: 'Services can receive a verifiable identity',
      body: ['In a multi-service design, a gateway can authenticate Maya and send a signed JSON Web Token (JWT) to the workspace service.', 'The service verifies the signature, expiration time, issuer, and that the token was meant for this API. It then applies its own rules for the plan.'],
      facts: ['f2', 'f7', 'f8', 'f9'],
      callouts: [], whatChanged: ['The workspace service can verify the token and apply its document rules.'], metrics: [],
      scene: {
        nodes: [
          { ...browser, x: 1 },
          { id: 'gateway', kind: 'gateway', label: 'API gateway', x: 5, y: 3, state: 'new' },
          { ...api, x: 10, badge: 'Verify + authorize' },
        ],
        edges: [edge('browser', 'gateway', 'Workspace request'), edge('gateway', 'api', 'Request + JWT')],
        packets: [packet('Workspace request', 'request'), packet('Request + JWT', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The gateway attaches a signed token and the workspace service verifies it before checking access.',
      },
    },
    {
      id: 'revocation', short: 'Trade lookup for time', kind: 'tradeoff', title: 'Compare logout with local token validation',
      body: ['A server-side session needs a lookup. It makes logout direct because the server can delete the session from its store.', 'A self-contained signed token can be verified locally. Immediate revocation is harder when the service relies on the token alone.'],
      facts: ['f3', 'f4', 'f8', 'f10'],
      callouts: [], whatChanged: ['The choice affects both validation and revocation.'], metrics: [],
      scene: {
        nodes: [
          { ...api, x: 3, y: 1, label: 'Session API' },
          { ...sessions, x: 9, sub: 'Delete to revoke' },
          { ...api, id: 'token-api', x: 3, y: 6, label: 'Token API', sub: 'Verifies token locally' },
          { id: 'token', kind: 'note', label: 'Signed JWT', sub: 'Has an expiry', x: 9, y: 6, state: 'idle' },
        ],
        edges: [edge('api', 'sessions', 'Read or delete session'), edge('token', 'token-api', 'Present token')],
        packets: [packet('Read or delete session', 'request'), packet('Present token', 'request', { delayMs: 400 })],
        legend: ['request'],
        caption: 'The session API uses a server-side store, and the token API verifies a token locally.',
      },
    },
    {
      id: 'recap', short: 'Identity then access', kind: 'recap', title: 'Ask two questions on a protected request',
      body: ['Use the session or verified token to decide who is calling. Then check whether that caller can perform this action on this document. Only an authorized edit reaches the store.'],
      facts: ['f1', 'f2', 'f3', 'f5', 'f6', 'f8', 'f9'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [{ ...browser, label: 'Editor’s browser' }, { ...api, badge: 'Editor verified' }, { ...docs, state: 'active', badge: 'Edit applied' }],
        edges: [edge('browser', 'api', 'Authenticated edit'), edge('api', 'docs', 'Authorized write')],
        packets: [packet('Authenticated edit', 'request'), packet('Authorized write', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The API verifies the editor and authorizes the edit before writing it.',
      },
    },
  ],
  wwh: {
    why: ['The identity check names the caller. A separate permission check protects each resource and operation.'],
    when: ['Use a server-side session for a browser app that needs server-managed logout.', 'Use signed tokens when services need to verify caller information locally.'],
    whenNot: ['Avoid relying on a self-contained token alone when the service must revoke access immediately.'],
    how: ['Look up a valid session or validate the token before using its identity.', 'Apply permissions to the requested action and resource in the service that owns it.'],
    tradeoffs: ['Session validation reads server-side state. Local token validation can avoid that lookup and makes early revocation harder.'],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f13'],
  },
  quiz: [
    {
      q: 'Maya has a valid session but no edit permission for the plan. What should the service do?',
      options: ['Allow the edit because she signed in', 'Return 403 and leave the plan as it was', 'Create a new session with edit access'],
      answer: 1,
      explain: 'The session establishes identity. The permission check must still allow the edit on that plan.',
      facts: ['f2', 'f6'],
    },
    {
      q: 'In a server-side session, what does the browser cookie carry?',
      options: ['A session ID the server uses to find session state', 'The user’s password', 'A list of all documents the user can edit'],
      answer: 0,
      explain: 'The session ID points the server to the session state associated with the caller.',
      facts: ['f3'],
    },
    {
      q: 'A signed JWT passes its signature check, but names a different API as its audience. What should the workspace service do?',
      options: ['Accept it because it is signed', 'Accept it for read requests', 'Reject it because the token is meant for a different API'],
      answer: 2,
      explain: 'The intended audience is part of validation. A valid signature alone is insufficient.',
      facts: ['f9'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Authentication verifies the identity of the person or application making a request.", cite: "UDS p.223" },
    { id: 'f2', claim: "Authorization decides whether the identified caller may perform an action on a particular resource.", cite: "UDS p.223" },
    { id: 'f3', claim: "In a server-side browser session, the browser sends a session ID in a cookie and the server uses it to look up session state.", cite: "APISEC p.137" },
    { id: 'f4', claim: "A server can disable a server-side session by removing its session token from the backend store.", cite: "APISEC p.165" },
    { id: 'f5', claim: "A role bundles permissions and can be assigned to users who need them.", cite: "APISEC p.297" },
    { id: 'f6', claim: "A service can deny a resource-specific operation with HTTP 403 when the authenticated caller lacks the required permission.", cite: "APISEC pp.292–293" },
    { id: 'f7', claim: "In a gateway design, the gateway can authenticate requests while the service protects actions that depend on its domain rules.", cite: "UDS p.223" },
    { id: 'f8', claim: "After authenticating a request, an API gateway can pass a signed token to internal services; a signed JWT carries identity and role information that the receiving service can validate locally.", cite: "UDS p.224" },
    { id: 'f9', claim: "A service accepting signed JWT access tokens should validate the signature, expiry, expected issuer, and intended audience.", cite: "APISEC p.275" },
    { id: 'f10', claim: "Self-contained tokens can avoid a lookup at validation time and can be harder to revoke before they expire.", cite: "UDS p.224" },
    { id: 'f11', claim: "The Secure cookie attribute restricts transmission to HTTPS, and HttpOnly prevents JavaScript from reading the cookie.", cite: "APISEC p.143" },
    { id: 'f12', claim: "A browser API can use HTTP 401 to tell its client to return to the login page.", cite: "APISEC p.165" },
    { id: 'f13', claim: "HTTP 401 signals that the caller has not proved who they are, while 403 signals a known caller who lacks permission for the resource.", cite: "UDS p.60" },
  ],
}

export default lesson
