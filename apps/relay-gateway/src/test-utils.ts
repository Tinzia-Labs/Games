/**
 * Test helpers: a minimal in-process CLASP relay (enough of the protocol to exercise the
 * gateway: HELLO/WELCOME + full-state snapshot like the real v4.3.1 relay, SUBSCRIBE with
 * snapshot replay, SET/PUBLISH fan-out, GET), and a raw protocol client.
 */
import type { AddressInfo } from 'node:net'
import { type Message, decode, encode } from '@clasp-to/core'
import { type RawData, WebSocket, WebSocketServer } from 'ws'

const toBuf = (d: RawData) => (Array.isArray(d) ? Buffer.concat(d) : Buffer.from(d as ArrayBuffer))

export function globMatch(pattern: string, address: string): boolean {
  const p = pattern.split('/')
  const a = address.split('/')
  for (let i = 0; i < p.length; i++) {
    if (p[i] === '**') return true
    if (i >= a.length) return false
    if (p[i] !== '*' && p[i] !== a[i]) return false
  }
  return p.length === a.length
}

export interface FakeRelay {
  url: string
  state: Map<string, unknown>
  /** Every SET/PUBLISH the relay accepted, in order. */
  writes: { type: string; address: string; value: unknown }[]
  close(): Promise<void>
}

export async function startFakeRelay(): Promise<FakeRelay> {
  const wss = new WebSocketServer({ port: 0, handleProtocols: () => 'clasp' })
  await new Promise<void>((r) => wss.once('listening', () => r()))
  const state = new Map<string, unknown>()
  const writes: FakeRelay['writes'] = []
  const subs = new Map<WebSocket, string[]>()
  let rev = 0
  const snapshot = (pattern: string) =>
    [...state]
      .filter(([a]) => globMatch(pattern, a))
      .map(([address, value]) => ({ address, value, revision: ++rev }))
  wss.on('connection', (ws) => {
    subs.set(ws, [])
    ws.on('message', (d) => {
      const m = decode(toBuf(d)) as Message
      const send = (x: Message) => ws.send(encode(x))
      if (m.type === 'HELLO') {
        send({
          type: 'WELCOME',
          version: 1,
          session: `s${Math.random()}`,
          name: 'fake',
          features: [],
          time: Date.now() * 1000,
        })
        // Like clasp-relay v4.3.1: the whole state, to every session, unfiltered.
        send({ type: 'SNAPSHOT', params: snapshot('/**') } as Message)
      } else if (m.type === 'SUBSCRIBE') {
        subs.get(ws)?.push(m.pattern)
        const params = snapshot(m.pattern)
        if (params.length) send({ type: 'SNAPSHOT', params } as Message)
      } else if (m.type === 'SET' || m.type === 'PUBLISH') {
        const value = m.type === 'SET' ? m.value : (m.value ?? m.payload ?? null)
        writes.push({ type: m.type, address: m.address, value })
        if (m.type === 'SET') state.set(m.address, value)
        for (const [peer, pats] of subs) {
          if (pats.some((p) => globMatch(p, m.address)) && peer.readyState === WebSocket.OPEN)
            peer.send(encode(m))
        }
      } else if (m.type === 'GET') {
        send({ type: 'SNAPSHOT', params: snapshot(m.address) } as Message)
      } else if (m.type === 'QUERY') {
        send({
          type: 'RESULT',
          signals: [...state.keys()].map((address) => ({ address, type: 'param' })),
        } as Message)
      }
    })
    ws.on('close', () => subs.delete(ws))
  })
  const { port } = wss.address() as AddressInfo
  return {
    url: `ws://127.0.0.1:${port}`,
    state,
    writes,
    close: () => new Promise((r) => wss.close(() => r())),
  }
}

export interface RawClient {
  ws: WebSocket
  messages: Message[]
  closed: Promise<{ code: number; reason: string }>
  send(m: Message): void
  /** Resolve with the first received message matching `pred` (past or future). */
  waitFor(pred: (m: Message) => boolean, ms?: number): Promise<Message>
  /** Wait a little and return everything received meanwhile. */
  settle(ms?: number): Promise<Message[]>
  close(): void
}

export async function rawClient(url: string, token?: string, hello = true): Promise<RawClient> {
  const ws = new WebSocket(url, 'clasp')
  const messages: Message[] = []
  const waiters: { pred: (m: Message) => boolean; resolve: (m: Message) => void }[] = []
  const closed = new Promise<{ code: number; reason: string }>((resolve) =>
    ws.on('close', (code, reason) => resolve({ code, reason: reason.toString() })),
  )
  ws.on('message', (d) => {
    const m = decode(toBuf(d)) as Message
    messages.push(m)
    for (const w of [...waiters]) {
      if (w.pred(m)) {
        waiters.splice(waiters.indexOf(w), 1)
        w.resolve(m)
      }
    }
  })
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve())
    ws.once('error', reject)
    ws.once('unexpected-response', (_req, res) => reject(new Error(`HTTP ${res.statusCode}`)))
  })
  const c: RawClient = {
    ws,
    messages,
    closed,
    send: (m) => ws.send(encode(m)),
    waitFor: (pred, ms = 2000) =>
      new Promise((resolve, reject) => {
        const hit = messages.find(pred)
        if (hit) return resolve(hit)
        const t = setTimeout(() => reject(new Error('timeout waiting for message')), ms)
        waiters.push({
          pred,
          resolve: (m) => {
            clearTimeout(t)
            resolve(m)
          },
        })
      }),
    settle: async (ms = 150) => {
      const start = messages.length
      await new Promise((r) => setTimeout(r, ms))
      return messages.slice(start)
    },
    close: () => ws.close(),
  }
  if (hello)
    c.send({
      type: 'HELLO',
      version: 1,
      name: 'test',
      features: ['param', 'event'],
      ...(token ? { token } : {}),
    })
  return c
}

export const allAddresses = (msgs: Message[]): string[] =>
  msgs.flatMap((m) =>
    m.type === 'SNAPSHOT'
      ? m.params.map((p) => p.address)
      : m.type === 'SET' || m.type === 'PUBLISH'
        ? [m.address]
        : [],
  )
