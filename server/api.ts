import type { IncomingMessage, ServerResponse } from 'node:http'
import { parseImportedWeighing, parseNewWeighing } from '../shared/weighing.ts'
import type { WeighingStore } from './store.ts'

type Next = (error?: unknown) => void

function decodeJpeg(base64: string): Buffer | null {
  const bytes = Buffer.from(base64, 'base64')
  if (bytes.length < 32 || bytes.length > 4_000_000) return null
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null
  return bytes
}

function send(res: ServerResponse, status: number, body?: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(body === undefined ? '' : JSON.stringify(body))
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > 8_000_000) {
        reject(new Error('Zbyt duże żądanie.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const raw = await readBody(req)
  if (!raw.trim()) return {}
  return JSON.parse(raw) as unknown
}

export function createWeighingApi(store: WeighingStore) {
  return (req: IncomingMessage, res: ServerResponse, next: Next): void => {
    void handle(req, res, next, store)
  }
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  next: Next,
  store: WeighingStore,
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  const pathname = url.pathname.replace(/\/+$/, '') || '/'
  if (!pathname.startsWith('/api/')) {
    next()
    return
  }

  try {
    if (pathname === '/api/weighings' && req.method === 'GET') {
      send(res, 200, await store.list())
      return
    }

    if (pathname === '/api/weighings' && req.method === 'POST') {
      const parsed = parseNewWeighing(await readJson(req))
      if (!parsed.ok) {
        send(res, 400, { error: parsed.error })
        return
      }
      const photo = decodeJpeg(parsed.photo)
      if (!photo) {
        send(res, 400, { error: 'Zdjęcie jest nieczytelne albo za duże. Zrób je ponownie.' })
        return
      }
      const saved = await store.add(parsed.value, photo)
      send(res, 201, saved)
      return
    }

    if (pathname === '/api/weighings/import' && req.method === 'POST') {
      const parsed = parseImportedWeighing(await readJson(req))
      if (!parsed.ok) {
        send(res, 400, { error: parsed.error })
        return
      }
      send(res, 200, await store.importRecord(parsed.value))
      return
    }

    const photoMatch = /^\/api\/weighings\/([^/]+)\/photo$/.exec(pathname)
    if (photoMatch && req.method === 'GET') {
      const bytes = await store.readPhoto(decodeURIComponent(photoMatch[1] ?? ''))
      if (!bytes) {
        send(res, 404, { error: 'Brak zdjęcia tego pomiaru.' })
        return
      }
      res.statusCode = 200
      res.setHeader('Content-Type', 'image/jpeg')
      res.setHeader('Cache-Control', 'private, max-age=86400')
      res.end(bytes)
      return
    }

    const match = /^\/api\/weighings\/([^/]+)$/.exec(pathname)
    if (match && req.method === 'DELETE') {
      await store.remove(decodeURIComponent(match[1] ?? ''))
      send(res, 204)
      return
    }

    send(res, 404, { error: 'Nie znaleziono.' })
  } catch (error) {
    const message =
      error instanceof SyntaxError
        ? 'Niepoprawne dane ważenia.'
        : 'Nie udało się odczytać albo zapisać ważeń. Plik na dysku nie został wyczyszczony.'
    if (!(error instanceof SyntaxError)) console.error('[waga]', error)
    send(res, error instanceof SyntaxError ? 400 : 500, { error: message })
  }
}
