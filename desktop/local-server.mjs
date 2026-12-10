import { createServer, request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const HOP_BY_HOP_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade'
]

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.gz': 'application/gzip',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]'])
const MAX_JSON_BYTES = 64 * 1024

export function normalizeOrigin(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('请填写服务器地址')
  }
  let url
  try {
    url = new URL(raw.trim())
  } catch {
    throw new Error('服务器地址格式不正确')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('服务器地址必须使用 http 或 https')
  }
  if (url.username || url.password) {
    throw new Error('服务器地址不能包含账号或密码')
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error('请填写站点根地址，不要包含路径、参数或片段')
  }
  if (url.protocol === 'http:' && !LOOPBACK_HOSTS.has(url.hostname)) {
    throw new Error('非本机服务器地址必须使用 https')
  }
  return url.origin
}

export async function readConfig(configPath) {
  try {
    const parsed = JSON.parse(await readFile(configPath, 'utf8'))
    return { origin: normalizeOrigin(parsed.origin) }
  } catch {
    return { origin: null }
  }
}

async function writeConfig(configPath, origin) {
  await mkdir(path.dirname(configPath), { recursive: true })
  await writeFile(configPath, `${JSON.stringify({ origin }, null, 2)}\n`, 'utf8')
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store'
  })
  response.end(body)
}

async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_JSON_BYTES) {
      throw new Error('请求体过大')
    }
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
}

async function serveFile(response, filePath) {
  const body = await readFile(filePath)
  response.writeHead(200, {
    'content-type': MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
    'content-length': body.length,
    'cache-control': 'no-cache'
  })
  response.end(response.req.method === 'HEAD' ? undefined : body)
}

function resolveWithin(root, relativePath) {
  const filePath = path.resolve(root, relativePath)
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    return null
  }
  return filePath
}

function safeNormalizeOrigin(raw) {
  try {
    return raw ? normalizeOrigin(raw) : null
  } catch {
    return null
  }
}

export async function startLocalServer({
  webRoot,
  setupRoot,
  configPath,
  appVersion,
  originOverride,
  defaultOrigin
}) {
  const state = {
    origin: originOverride
      ? normalizeOrigin(originOverride)
      : ((await readConfig(configPath)).origin ?? safeNormalizeOrigin(defaultOrigin))
  }
  const webRootPath = path.resolve(webRoot)
  const setupRootPath = path.resolve(setupRoot)

  function proxy(request, response, url) {
    if (!state.origin) {
      sendJson(response, 503, { error: 'backend_not_configured' })
      return
    }
    const target = new URL(`${url.pathname}${url.search}`, state.origin)
    const headers = { ...request.headers }
    for (const header of HOP_BY_HOP_HEADERS) {
      delete headers[header]
    }
    // The backend rejects any unsafe request whose Origin differs from its
    // configured public origin, so the shell presents the backend's own origin.
    headers.host = target.host
    headers.origin = state.origin
    headers.referer = `${state.origin}/`

    const client = target.protocol === 'https:' ? httpsRequest : httpRequest
    const upstream = client(
      target,
      { method: request.method, headers },
      (upstreamResponse) => {
        const responseHeaders = { ...upstreamResponse.headers }
        for (const header of HOP_BY_HOP_HEADERS) {
          delete responseHeaders[header]
        }
        response.writeHead(upstreamResponse.statusCode ?? 502, responseHeaders)
        upstreamResponse.pipe(response)
      }
    )
    upstream.on('error', (error) => {
      if (response.headersSent) {
        response.destroy()
        return
      }
      sendJson(response, 502, {
        error: 'upstream_unreachable',
        detail: error.code ?? error.message
      })
    })
    request.pipe(upstream)
  }

  async function serveStatic(request, response, url) {
    const requested = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    const filePath = resolveWithin(webRootPath, requested || 'index.html')
    if (!filePath) {
      sendJson(response, 403, { error: 'forbidden' })
      return
    }
    try {
      await serveFile(response, filePath)
      return
    } catch {
      const acceptsHtml = (request.headers.accept ?? '').includes('text/html')
      if (request.method === 'GET' && acceptsHtml) {
        try {
          await serveFile(response, path.join(webRootPath, 'index.html'))
          return
        } catch {
          /* fall through to the not-found response */
        }
      }
      sendJson(response, 404, { error: 'not_found' })
    }
  }

  async function handleConfig(request, response) {
    if (request.method === 'GET') {
      sendJson(response, 200, { origin: state.origin, appVersion })
      return
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method_not_allowed' })
      return
    }
    try {
      const body = await readJsonBody(request)
      const origin = normalizeOrigin(body.origin)
      await writeConfig(configPath, origin)
      state.origin = origin
      sendJson(response, 200, { origin })
    } catch (error) {
      sendJson(response, 400, { error: error.message })
    }
  }

  const server = createServer((request, response) => {
    const url = new URL(request.url, `http://${request.headers.host ?? '127.0.0.1'}`)
    if (url.pathname === '/__desktop/health') {
      sendJson(response, 200, { status: 'ok' })
      return
    }
    if (url.pathname === '/__desktop/config') {
      handleConfig(request, response).catch(() => sendJson(response, 500, { error: 'internal_error' }))
      return
    }
    if (url.pathname === '/__desktop/setup') {
      serveFile(response, path.join(setupRootPath, 'index.html')).catch(() =>
        sendJson(response, 500, { error: 'setup_page_missing' })
      )
      return
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      proxy(request, response, url)
      return
    }
    serveStatic(request, response, url).catch(() => sendJson(response, 500, { error: 'internal_error' }))
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  return {
    port: server.address().port,
    get origin() {
      return state.origin
    },
    close: () => new Promise((resolve) => server.close(resolve))
  }
}
