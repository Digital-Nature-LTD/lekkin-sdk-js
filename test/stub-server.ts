// A local stand-in for the API: records each request and answers with whatever
// the test queued. The tests never reach a real LEKKIN API.
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

export interface Recorded {
  method: string
  url: string
  headers: IncomingMessage['headers']
  body: string
}

export interface Reply {
  status: number
  body?: unknown
  raw?: string
}

export interface Stub {
  url: string
  requests: Recorded[]
  reply(reply: Reply): void
  close(): Promise<void>
}

export async function startStub(): Promise<Stub> {
  const requests: Recorded[] = []
  const queue: Reply[] = []
  const server: Server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      requests.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body })
      const reply = queue.shift() ?? { status: 200, body: {} }
      const text = reply.raw ?? (reply.body === undefined ? '' : JSON.stringify(reply.body))
      res.writeHead(reply.status, reply.raw ? { 'content-type': 'text/plain' } : { 'content-type': 'application/json' })
      res.end(text)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    reply: (r) => void queue.push(r),
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}
