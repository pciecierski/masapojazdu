import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createWeighingApi } from './api.ts'
import { createStore } from './store.ts'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const store = createStore()
const api = createWeighingApi(store)

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
}

function insideDist(file: string): boolean {
  const root = normalize(dist)
  const resolved = normalize(file)
  return resolved === root || resolved.startsWith(root.endsWith(sep) ? root : root + sep)
}

function resolveStatic(pathname: string): string | null {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (decoded.includes('\0')) return null
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^[/\\]+/, '')
  const file = normalize(join(dist, relative))
  return insideDist(file) ? file : null
}

async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.end()
    return
  }

  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  const requested = resolveStatic(url.pathname)
  let file = requested
  let info = file ? await stat(file).catch(() => null) : null
  if (!info?.isFile()) {
    if (extname(url.pathname)) {
      res.statusCode = 404
      res.end()
      return
    }
    file = join(dist, 'index.html')
    info = await stat(file).catch(() => null)
  }
  if (!file || !info?.isFile()) {
    res.statusCode = 404
    res.end('Brak plików aplikacji. Uruchom npm run build.')
    return
  }

  const type = MIME[extname(file)] ?? 'application/octet-stream'
  res.statusCode = 200
  res.setHeader('Content-Type', type)
  res.setHeader('Cache-Control', extname(file) === '.html' ? 'no-cache' : 'public, max-age=86400')
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  createReadStream(file).pipe(res)
}

const port = Number(process.env.PORT ?? 4173)
const host = process.env.HOST ?? '0.0.0.0'

const server = createServer((req, res) => {
  api(req, res, () => {
    void serveStatic(req, res).catch((error: unknown) => {
      console.error('[waga]', error)
      if (!res.headersSent) res.statusCode = 500
      res.end()
    })
  })
})

try {
  const weighings = await store.list()
  console.log(`[waga] ${weighings.length} ważeń w ${store.filePath}`)
} catch (error) {
  console.error('[waga] Plik ważeń nie został nadpisany.', error)
  process.exit(1)
}

server.listen(port, host, () => {
  console.log(`[waga] Aplikacja: http://127.0.0.1:${port}/`)
})
